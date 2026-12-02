// src/routes/adminRoutes.js
'use strict';

const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { requireJsonObject, validateUuidParam } = require('../middleware/validate');
const {
  getOverview,
  generateCards,
  updateCardStatus,
  listUsers,
  updateUserAdmin,
  deleteUserAdmin,
  markMessageRead,
  exportSubscribersCsv,
} = require('../controllers/adminController');
const {
  assignCardToUser,
  unlinkCard,
  exportCardsCsv,
} = require('../controllers/cardController');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/overview', getOverview);
router.post('/cards/generate', requireJsonObject, generateCards);
router.post('/cards/assign', requireJsonObject, assignCardToUser);
router.post('/cards/:id/unlink', validateUuidParam('id'), unlinkCard);
router.patch('/cards/:id/status', validateUuidParam('id'), requireJsonObject, updateCardStatus);
router.get('/cards/export.csv', exportCardsCsv);

router.get('/users', listUsers);
router.patch('/users/:id', validateUuidParam('id'), requireJsonObject, updateUserAdmin);
router.delete('/users/:id', validateUuidParam('id'), deleteUserAdmin);

router.patch('/messages/:id/read', validateUuidParam('id'), markMessageRead);
router.get('/subscribers/export.csv', exportSubscribersCsv);

module.exports = router;