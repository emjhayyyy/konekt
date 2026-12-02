'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../db/pool');

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies[env.cookieName]) {
    return req.cookies[env.cookieName];
  }
  return null;
}

async function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const { rows } = await pool.query(
      `SELECT id, first_name, last_name, full_name, email, role, plan_tier, account_status, email_verified
       FROM users WHERE id = $1 LIMIT 1`,
      [payload.sub]
    );
    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    if (user.account_status === 'suspended') {
      return res.status(403).json({ error: 'Your account has been suspended.' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions.' });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };