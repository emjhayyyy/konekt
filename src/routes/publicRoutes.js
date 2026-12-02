// src/routes/publicRoutes.js
'use strict';

const express = require('express');
const { publicFormLimiter } = require('../middleware/rateLimit');
const {
  getPublicProfile,
  trackLinkClick,
  downloadVcard,
  submitContact,
  subscribeNewsletter,
} = require('../controllers/publicController');

const router = express.Router();

router.get('/public/profile/:username', getPublicProfile);
router.post('/public/links/:linkId/click', trackLinkClick);
router.get('/profiles/:username/vcard', downloadVcard);
router.post('/contact', publicFormLimiter, submitContact);
router.post('/subscribe', publicFormLimiter, subscribeNewsletter);

module.exports = router;