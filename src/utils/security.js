'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 12;

function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

function verifyPassword(plainPassword, passwordHash) {
  return bcrypt.compare(plainPassword, passwordHash);
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Password must be 8–128 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one symbol.';
  }
  return null;
}

function generateSixDigitOtp() {
  const num = crypto.randomInt(0, 1000000);
  return String(num).padStart(6, '0');
}

function hashOtp(otpCode) {
  return crypto.createHash('sha256').update(String(otpCode).trim()).digest('hex');
}

function verifyOtpHash(otpCode, storedHash) {
  const candidate = Buffer.from(hashOtp(otpCode), 'hex');
  const expected = Buffer.from(String(storedHash), 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

// Strict KNKT-XXX-XXX uppercase alphanumeric generator
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCardCode() {
  const part = (len) => {
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    }
    return out;
  };
  return `KNKT-${part(3)}-${part(3)}`;
}

function normalizeUsername(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/^konekt\.ph\//, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 40);
}

function isValidUsername(username) {
  return /^[a-z0-9._-]{3,40}$/.test(username);
}

// Allow only http: or https: URLs (blocks javascript:, data:, vbscript:, etc.)
function sanitizeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function sanitizeText(input, maxLen = 500) {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

module.exports = {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
  generateSixDigitOtp,
  hashOtp,
  verifyOtpHash,
  generateCardCode,
  normalizeUsername,
  isValidUsername,
  sanitizeHttpUrl,
  sanitizeText,
};