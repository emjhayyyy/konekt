// src/routes/cardRoutes.js
'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireJsonObject } = require('../middleware/validate');
const { activateCard } = require('../controllers/cardController');

const router = express.Router();

router.post('/activate', requireAuth, requireJsonObject, activateCard);

module.exports = router;