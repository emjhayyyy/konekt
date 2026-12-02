// src/routes/profileRoutes.js
'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireJsonObject, validateUuidParam } = require('../middleware/validate');
const {
  getMe,
  checkUsername,
  updateProfile,
  deleteGallerySlide,
  deleteProfileLink,
} = require('../controllers/profileController');

const router = express.Router();

router.get('/user/me', requireAuth, getMe);
router.get('/profiles/check-username', requireAuth, checkUsername);
router.put('/profile', requireAuth, requireJsonObject, updateProfile);
router.delete('/profile/gallery/:slideId', requireAuth, validateUuidParam('slideId'), deleteGallerySlide);
router.delete('/profile/links/:linkId', requireAuth, validateUuidParam('linkId'), deleteProfileLink);

module.exports = router;