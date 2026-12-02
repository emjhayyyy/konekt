'use strict';

const { pool, withTransaction } = require('../db/pool');
const {
  generateCardCode,
  normalizeUsername,
  isValidUsername,
  sanitizeText,
} = require('../utils/security');

const CARD_CODE_REGEX = /^KNKT-[A-Z0-9]{3}-[A-Z0-9]{3}$/;

// POST /api/cards/activate -> user claims an unclaimed KNKT-XXX-XXX card
async function activateCard(req, res, next) {
  try {
    const rawCode = sanitizeText(req.body.cardCode || req.body.code, 13).toUpperCase();
    const desiredHandle = normalizeUsername(req.body.handle || req.body.username || '');

    if (!CARD_CODE_REGEX.test(rawCode)) {
      return res.status(400).json({
        error: 'Invalid card code format. Use KNKT-XXX-XXX (e.g., KNKT-A8F-92X).',
      });
    }

    const result = await withTransaction(async (client) => {
      const cardRes = await client.query(
        `SELECT id, card_code, edition, status, assigned_user_id, linked_username
         FROM nfc_cards WHERE card_code = $1 FOR UPDATE`,
        [rawCode]
      );
      const card = cardRes.rows[0];

      if (!card) {
        return { errorStatus: 404, error: 'Card code not found in Konekt inventory.' };
      }
      if (card.status === 'suspended') {
        return { errorStatus: 403, error: 'This card has been suspended. Contact Konekt support.' };
      }
      if (card.status === 'active' || card.assigned_user_id) {
        return { errorStatus: 409, error: 'This card has already been claimed and activated.' };
      }

      const profRes = await client.query(
        'SELECT id, username FROM profiles WHERE user_id = $1 FOR UPDATE',
        [req.user.id]
      );
      let profile = profRes.rows[0];
      const fallbackSlug =
        normalizeUsername(`${req.user.first_name}${req.user.last_name}`) ||
        `user_${req.user.id.slice(0, 8)}`;
      let targetSlug = profile ? profile.username : fallbackSlug;

      if (desiredHandle) {
        if (!isValidUsername(desiredHandle)) {
          return {
            errorStatus: 400,
            error: 'Handle must be 3–40 lowercase letters, numbers, dots, underscores, or hyphens.',
          };
        }
        const conflict = await client.query(
          'SELECT user_id FROM profiles WHERE LOWER(username) = LOWER($1) AND user_id <> $2 LIMIT 1',
          [desiredHandle, req.user.id]
        );
        if (conflict.rows[0]) {
          return { errorStatus: 409, error: `Handle "${desiredHandle}" is already taken.` };
        }
        targetSlug = desiredHandle;
      }

      if (!profile) {
        const created = await client.query(
          `INSERT INTO profiles (user_id, username, display_name, public_email)
           VALUES ($1, $2, $3, $4) RETURNING id, username`,
          [req.user.id, targetSlug, req.user.full_name, req.user.email]
        );
        profile = created.rows[0];
      } else if (profile.username !== targetSlug) {
        await client.query(
          'UPDATE profiles SET username = $1, updated_at = NOW() WHERE id = $2',
          [targetSlug, profile.id]
        );
      }

      const updatedCard = await client.query(
        `UPDATE nfc_cards
         SET status = 'active',
             assigned_user_id = $1,
             linked_username = $2,
             activated_at = NOW()
         WHERE id = $3
         RETURNING id, card_code, edition, status, linked_username, tap_count, activated_at`,
        [req.user.id, targetSlug, card.id]
      );

      return { card: updatedCard.rows[0], username: targetSlug };
    });

    if (result.error) {
      return res.status(result.errorStatus).json({ error: result.error });
    }

    return res.status(200).json({
      message: `Card ${result.card.card_code} activated and linked to konekt.ph/${result.username}!`,
      card: result.card,
      profileUrl: `/@${result.username}`,
    });
  } catch (err) {
    return next(err);
  }
}

// POST /api/admin/cards/assign -> admin manually assigns a card to a user
async function assignCardToUser(req, res, next) {
  try {
    const cardId = sanitizeText(req.body.cardId, 64);
    const userId = sanitizeText(req.body.userId, 64);
    if (!cardId || !userId) {
      return res.status(400).json({ error: 'cardId and userId are required.' });
    }

    const updated = await withTransaction(async (client) => {
      const userRes = await client.query(
        `SELECT u.id, p.username
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.id = $1 LIMIT 1`,
        [userId]
      );
      if (!userRes.rows[0]) {
        const err = new Error('Target user not found.');
        err.statusCode = 404;
        throw err;
      }

      const slug = userRes.rows[0].username || `user_${userId.slice(0, 8)}`;
      const cardRes = await client.query(
        `UPDATE nfc_cards
         SET status = 'active',
             assigned_user_id = $1,
             linked_username = $2,
             activated_at = COALESCE(activated_at, NOW())
         WHERE id = $3
         RETURNING id, card_code, edition, status, assigned_user_id, linked_username`,
        [userId, slug, cardId]
      );
      if (!cardRes.rows[0]) {
        const err = new Error('NFC card not found.');
        err.statusCode = 404;
        throw err;
      }
      return cardRes.rows[0];
    });

    return res.status(200).json({ card: updated });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return next(err);
  }
}

// POST /api/admin/cards/:id/unlink -> admin unlinks a card back to unclaimed
async function unlinkCard(req, res, next) {
  try {
    const { rows } = await pool.query(
      `UPDATE nfc_cards
       SET status = 'unclaimed',
           assigned_user_id = NULL,
           linked_username = NULL,
           activated_at = NULL
       WHERE id = $1
       RETURNING id, card_code, status`,
      [req.params.id]
    );
    if (!rows[0]) {
      return res.status(404).json({ error: 'Card not found.' });
    }
    return res.status(200).json({ card: rows[0] });
  } catch (err) {
    return next(err);
  }
}

// GET /api/admin/cards/export.csv -> admin exports card inventory CSV
async function exportCardsCsv(req, res, next) {
  try {
    const statusFilter = sanitizeText(req.query.status || '', 20).toLowerCase();
    const validStatus = ['unclaimed', 'active', 'suspended'].includes(statusFilter)
      ? statusFilter
      : null;

    const { rows } = await pool.query(
      `SELECT c.card_code, c.edition, c.amount_php, c.status,
              COALESCE(c.linked_username, '') AS linked_username,
              COALESCE(u.email, '') AS owner_email,
              c.tap_count, c.created_at, COALESCE(c.activated_at::text, '') AS activated_at
       FROM nfc_cards c
       LEFT JOIN users u ON u.id = c.assigned_user_id
       WHERE ($1::text IS NULL OR c.status = $1)
       ORDER BY c.created_at DESC`,
      [validStatus]
    );

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = [
      'card_code',
      'edition',
      'amount_php',
      'status',
      'linked_username',
      'owner_email',
      'tap_count',
      'created_at',
      'activated_at',
    ].join(',');

    const lines = rows.map((r) =>
      [
        escapeCsv(r.card_code),
        escapeCsv(r.edition),
        escapeCsv(r.amount_php),
        escapeCsv(r.status),
        escapeCsv(r.linked_username),
        escapeCsv(r.owner_email),
        escapeCsv(r.tap_count),
        escapeCsv(r.created_at),
        escapeCsv(r.activated_at),
      ].join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="konekt-nfc-cards.csv"');
    return res.status(200).send([header, ...lines].join('\r\n'));
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  activateCard,
  assignCardToUser,
  unlinkCard,
  exportCardsCsv,
  generateCardCode,
};