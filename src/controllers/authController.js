'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool, withTransaction } = require('../db/pool');
const {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
  generateSixDigitOtp,
  hashOtp,
  verifyOtpHash,
  normalizeUsername,
  isValidUsername,
  sanitizeText,
} = require('../utils/security');
const { sendOtpEmail } = require('../utils/mailer');

function signSessionToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function setSessionCookie(res, token) {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

async function createAndSendOtp(client, userId, email, purpose) {
  // Enforce 60-second resend cooldown
  const recent = await client.query(
    `SELECT created_at FROM email_otps
     WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [userId, purpose]
  );
  if (recent.rows[0]) {
    const elapsedMs = Date.now() - new Date(recent.rows[0].created_at).getTime();
    if (elapsedMs < 60 * 1000) {
      const waitSec = Math.ceil((60 * 1000 - elapsedMs) / 1000);
      const err = new Error(`Please wait ${waitSec}s before requesting another OTP.`);
      err.statusCode = 429;
      throw err;
    }
  }

  const rawOtp = generateSixDigitOtp();
  const otpHash = hashOtp(rawOtp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await client.query(
    `INSERT INTO email_otps (user_id, purpose, otp_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, purpose, otpHash, expiresAt]
  );

  await sendOtpEmail(email, rawOtp, purpose);
}

// POST /api/auth/register -> creates account + sends 6-digit OTP
async function register(req, res, next) {
  try {
    const firstName = sanitizeText(req.body.firstName, 80);
    const lastName = sanitizeText(req.body.lastName, 80);
    const email = sanitizeText(req.body.email, 255).toLowerCase();
    const password = req.body.password || '';
    const handleInput = normalizeUsername(req.body.handle || `${firstName}${lastName}`);

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ error: 'First name, last name, email, and password are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    const pwdError = validatePasswordStrength(password);
    if (pwdError) {
      return res.status(400).json({ error: pwdError });
    }

    const chosenHandle = isValidUsername(handleInput)
      ? handleInput
      : `user_${Date.now().toString(36)}`;

    const existingUser = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    );
    if (existingUser.rows[0]) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const existingHandle = await pool.query(
      'SELECT id FROM profiles WHERE LOWER(username) = LOWER($1) LIMIT 1',
      [chosenHandle]
    );
    if (existingHandle.rows[0]) {
      return res.status(409).json({ error: `Handle "${chosenHandle}" is already taken.` });
    }

    const passwordHash = await hashPassword(password);

    const user = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO users (first_name, last_name, email, password_hash, role, plan_tier, email_verified)
         VALUES ($1, $2, $3, $4, 'user', 'basic', FALSE)
         RETURNING id, email, full_name, role, plan_tier`,
        [firstName, lastName, email, passwordHash]
      );
      const createdUser = inserted.rows[0];

      await client.query(
        `INSERT INTO profiles (user_id, username, display_name, public_email)
         VALUES ($1, $2, $3, $4)`,
        [createdUser.id, chosenHandle, `${firstName} ${lastName}`, email]
      );

      await createAndSendOtp(client, createdUser.id, email, 'register');
      return createdUser;
    });

    return res.status(201).json({
      requiresOtp: true,
      purpose: 'register',
      email: user.email,
      message: 'Registration started. Check your email for the 6-digit OTP code.',
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

// POST /api/auth/login -> verifies email + password, then sends 6-digit OTP
async function login(req, res, next) {
  try {
    const email = sanitizeText(req.body.email, 255).toLowerCase();
    const password = req.body.password || '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const { rows } = await pool.query(
      `SELECT id, email, full_name, password_hash, role, plan_tier, account_status
       FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email]
    );
    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.account_status === 'suspended') {
      return res.status(403).json({ error: 'This account is suspended.' });
    }

    const validPwd = await verifyPassword(password, user.password_hash);
    if (!validPwd) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await withTransaction(async (client) => {
      await createAndSendOtp(client, user.id, user.email, 'login');
    });

    return res.status(200).json({
      requiresOtp: true,
      purpose: 'login',
      email: user.email,
      message: 'Credentials verified. A 6-digit OTP has been sent to your email.',
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

// POST /api/auth/verify-otp -> validates 6-digit OTP and issues JWT + cookie
async function verifyOtp(req, res, next) {
  try {
    const email = sanitizeText(req.body.email, 255).toLowerCase();
    const otpCode = String(req.body.otp || '').trim();
    const purpose = req.body.purpose === 'register' ? 'register' : 'login';

    if (!email || !/^\d{6}$/.test(otpCode)) {
      return res.status(400).json({ error: 'Valid email and 6-digit OTP code are required.' });
    }

    const userRes = await pool.query(
      `SELECT u.id, u.email, u.full_name, u.role, u.plan_tier, u.account_status, p.username
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE LOWER(u.email) = LOWER($1) LIMIT 1`,
      [email]
    );
    const user = userRes.rows[0];
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    if (user.account_status === 'suspended') {
      return res.status(403).json({ error: 'This account is suspended.' });
    }

    const otpRes = await pool.query(
      `SELECT id, otp_hash, attempts, max_attempts, expires_at
       FROM email_otps
       WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [user.id, purpose]
    );
    const otpRecord = otpRes.rows[0];

    if (!otpRecord) {
      return res.status(400).json({ error: 'No active OTP found. Please request a new code.' });
    }
    if (new Date(otpRecord.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'OTP has expired. Please request a new code.' });
    }
    if (otpRecord.attempts >= otpRecord.max_attempts) {
      return res.status(429).json({ error: 'Maximum OTP attempts exceeded. Request a new code.' });
    }

    const isMatch = verifyOtpHash(otpCode, otpRecord.otp_hash);
    if (!isMatch) {
      await pool.query(
        'UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1',
        [otpRecord.id]
      );
      const remaining = Math.max(0, otpRecord.max_attempts - (otpRecord.attempts + 1));
      return res.status(400).json({
        error: `Invalid 6-digit code. ${remaining} attempt(s) remaining.`,
      });
    }

    await withTransaction(async (client) => {
      await client.query(
        'UPDATE email_otps SET consumed_at = NOW() WHERE id = $1',
        [otpRecord.id]
      );
      await client.query(
        'UPDATE users SET email_verified = TRUE, updated_at = NOW() WHERE id = $1',
        [user.id]
      );
    });

    const token = signSessionToken(user);
    setSessionCookie(res, token);

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        name: user.full_name,
        email: user.email,
        role: user.role,
        planTier: user.plan_tier,
        handle: `konekt.ph/${user.username || 'member'}`,
        username: user.username || 'member',
      },
    });
  } catch (err) {
    return next(err);
  }
}

// POST /api/auth/resend-otp
async function resendOtp(req, res, next) {
  try {
    const email = sanitizeText(req.body.email, 255).toLowerCase();
    const purpose = req.body.purpose === 'register' ? 'register' : 'login';

    const userRes = await pool.query(
      'SELECT id, email, account_status FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    );
    const user = userRes.rows[0];
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    if (user.account_status === 'suspended') {
      return res.status(403).json({ error: 'Account is suspended.' });
    }

    await withTransaction(async (client) => {
      await createAndSendOtp(client, user.id, user.email, purpose);
    });

    return res.status(200).json({ message: 'A new 6-digit OTP code has been sent.' });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
}

function logout(req, res) {
  res.clearCookie(env.cookieName, { path: '/' });
  return res.status(200).json({ message: 'Signed out successfully.' });
}

module.exports = { register, login, verifyOtp, resendOtp, logout };