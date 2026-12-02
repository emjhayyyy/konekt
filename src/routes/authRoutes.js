// src/routes/authRoutes.js
'use strict';

const express = require('express');
const { register, login, verifyOtp, resendOtp, logout } = require('../controllers/authController');
const { authLimiter, otpLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/verify-otp', otpLimiter, verifyOtp);
router.post('/resend-otp', otpLimiter, resendOtp);
router.post('/logout', logout);

module.exports = router;