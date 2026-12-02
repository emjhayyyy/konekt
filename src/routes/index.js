// src/routes/index.js
'use strict';

const express = require('express');
const authRoutes = require('./authRoutes');
const cardRoutes = require('./cardRoutes');
const profileRoutes = require('./profileRoutes');
const adminRoutes = require('./adminRoutes');
const publicRoutes = require('./publicRoutes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/cards', cardRoutes);
router.use('/admin', adminRoutes);
router.use('/', profileRoutes);
router.use('/', publicRoutes);

module.exports = router;