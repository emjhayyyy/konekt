// src/server.js (Clean URLs + Redirect .html -> clean URL + API + NFC routes)
'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const { pool } = require('./db/pool');
const { apiLimiter } = require('./middleware/rateLimit');
const apiRouter = require('./routes');
const { handleCardTap, handleAtUsername } = require('./controllers/publicController');

const app = express();
const rootDir = process.cwd();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));

// Redirect direct *.html requests to clean extensionless URLs
app.use((req, res, next) => {
  if (req.method === 'GET' && req.path.endsWith('.html')) {
    const cleanPath = req.path.slice(0, -5);
    const target = cleanPath === '/index' ? '/' : cleanPath;
    const qs = req.originalUrl.includes('?')
      ? req.originalUrl.slice(req.originalUrl.indexOf('?'))
      : '';
    return res.redirect(301, `${target}${qs}`);
  }
  return next();
});

// Clean page routes (no .html visible in address bar)
const cleanPages = {
  '/': 'index.html',
  '/auth': 'auth.html',
  '/dashboard': 'dashboard.html',
  '/admin': 'admin.html',
  '/activate': 'activate.html',
  '/profile': 'profile.html',
  '/about': 'about.html',
  '/contact': 'contact.html',
  '/partner': 'partner.html',
  '/privacy': 'privacy.html',
  '/terms': 'terms.html',
  '/security': 'security.html',
};

for (const [routePath, fileName] of Object.entries(cleanPages)) {
  app.get(routePath, (req, res) => {
    return res.sendFile(path.join(rootDir, fileName));
  });
}

// Serve static assets (CSS, JS, images) without auto-serving index.html on /
app.use(express.static(rootDir, { index: false }));

// NFC tap & @username profile routes
app.get('/c/:cardCode', handleCardTap);
app.get('/@:username', handleAtUsername);

// API routes
app.use('/api', apiLimiter, apiRouter);

// Health check
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.status(200).json({ status: 'ok' });
  } catch {
    return res.status(503).json({ status: 'db_unavailable' });
  }
});

// Safe error handler
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err.message);
  if (res.headersSent) return next(err);
  return res.status(err.status || 500).json({
    error: env.isProd ? 'Something went wrong. Please try again.' : err.message,
  });
});

app.listen(env.port, () => {
  console.log(`KONEKT. server running at ${env.appBaseUrl} (${env.nodeEnv})`);
});