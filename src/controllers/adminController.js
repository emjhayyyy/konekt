'use strict';

const { pool, withTransaction } = require('../db/pool');
const { generateCardCode, sanitizeText } = require('../utils/security');

async function getOverview(req, res, next) {
  try {
    const [usersCountRes, cardsStatsRes, ordersRes, messagesRes, subsRes] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total_users FROM users'),
      pool.query(`
        SELECT
          COUNT(*)::int AS total_cards,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active_cards,
          COUNT(*) FILTER (WHERE status = 'unclaimed')::int AS unclaimed_cards,
          COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended_cards,
          COALESCE(SUM(tap_count), 0)::bigint AS total_taps,
          COALESCE(SUM(amount_php) FILTER (WHERE status <> 'unclaimed'), 0)::bigint AS revenue_php
        FROM nfc_cards
      `),
      pool.query(`
        SELECT
          c.id, c.card_code, c.edition, c.amount_php, c.status, c.linked_username, c.tap_count, c.created_at,
          u.id AS user_id, u.full_name, u.email, u.role, u.plan_tier, u.account_status
        FROM nfc_cards c
        LEFT JOIN users u ON u.id = c.assigned_user_id
        ORDER BY c.created_at DESC
        LIMIT 250
      `),
      pool.query(`
        SELECT id, sender_name, sender_email, subject, message, is_read, created_at
        FROM contact_messages ORDER BY created_at DESC LIMIT 100
      `),
      pool.query(`
        SELECT id, email, is_active, subscribed_at
        FROM newsletter_subscribers ORDER BY subscribed_at DESC LIMIT 200
      `),
    ]);

    const stats = cardsStatsRes.rows[0];
    return res.status(200).json({
      registeredUsers: usersCountRes.rows[0].total_users,
      stats: {
        totalUsers: usersCountRes.rows[0].total_users,
        totalCards: stats.total_cards,
        activeCards: stats.active_cards,
        unclaimedCards: stats.unclaimed_cards,
        suspendedCards: stats.suspended_cards,
        totalTaps: Number(stats.total_taps),
        revenuePhp: Number(stats.revenue_php),
      },
      orders: ordersRes.rows.map((r) => ({ ...r, handle: r.linked_username || '' })),
      contactMessages: messagesRes.rows,
      subscribers: subsRes.rows,
    });
  } catch (err) {
    return next(err);
  }
}

async function generateCards(req, res, next) {
  try {
    const count = Math.min(100, Math.max(1, Number(req.body.count) || 1));
    const edition = sanitizeText(req.body.edition || 'Matte Obsidian PVC', 60);
    const amountPhp = Math.max(0, Number(req.body.amountPhp ?? req.body.amount_php ?? 1299) || 0);

    const created = await withTransaction(async (client) => {
      const insertedRows = [];
      for (let i = 0; i < count; i += 1) {
        let inserted = null;
        for (let attempt = 0; attempt < 15; attempt += 1) {
          const code = generateCardCode();
          try {
            const q = await client.query(
              `INSERT INTO nfc_cards (card_code, edition, amount_php, status)
               VALUES ($1, $2, $3, 'unclaimed')
               RETURNING id, card_code, edition, amount_php, status, tap_count, created_at`,
              [code, edition, amountPhp]
            );
            inserted = q.rows[0];
            break;
          } catch (e) {
            if (e.code !== '23505') throw e;
          }
        }
        if (!inserted) throw new Error('Could not generate a unique KNKT card code.');
        insertedRows.push(inserted);
      }
      return insertedRows;
    });

    return res.status(201).json({ generatedCount: created.length, cards: created });
  } catch (err) {
    return next(err);
  }
}

async function updateCardStatus(req, res, next) {
  try {
    const status = req.body.status;
    if (!['unclaimed', 'active', 'suspended'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    const { rows } = await pool.query(
      `UPDATE nfc_cards
       SET status = $1,
           assigned_user_id = CASE WHEN $1 = 'unclaimed' THEN NULL ELSE assigned_user_id END,
           linked_username = CASE WHEN $1 = 'unclaimed' THEN NULL ELSE linked_username END
       WHERE id = $2
       RETURNING id, card_code, status, assigned_user_id, linked_username`,
      [status, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Card not found.' });
    return res.status(200).json({ card: rows[0] });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const q = sanitizeText(req.query.q || '', 100).toLowerCase();
    const { rows } = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.plan_tier, u.account_status, u.created_at,
              p.username,
              COALESCE(SUM(c.tap_count), 0)::bigint AS total_taps,
              COUNT(c.id)::int AS card_count
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       LEFT JOIN nfc_cards c ON c.assigned_user_id = u.id
       WHERE ($1 = '' OR LOWER(u.full_name) LIKE '%' || $1 || '%'
              OR LOWER(u.email) LIKE '%' || $1 || '%'
              OR LOWER(COALESCE(p.username, '')) LIKE '%' || $1 || '%')
       GROUP BY u.id, p.username
       ORDER BY u.created_at DESC`,
      [q]
    );
    return res.status(200).json({ users: rows });
  } catch (err) {
    return next(err);
  }
}

async function updateUserAdmin(req, res, next) {
  try {
    const role = req.body.role;
    const accountStatus = req.body.accountStatus ?? req.body.account_status;
    const planTier = req.body.planTier ?? req.body.plan_tier;

    if (role && !['user', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    if (accountStatus && !['active', 'suspended'].includes(accountStatus)) {
      return res.status(400).json({ error: 'Invalid account status.' });
    }
    if (planTier && !['basic', 'pro', 'business'].includes(planTier)) {
      return res.status(400).json({ error: 'Invalid plan tier.' });
    }

    const { rows } = await pool.query(
      `UPDATE users
       SET role = COALESCE($1, role),
           account_status = COALESCE($2, account_status),
           plan_tier = COALESCE($3, plan_tier),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, full_name, email, role, plan_tier, account_status`,
      [role || null, accountStatus || null, planTier || null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found.' });
    return res.status(200).json({ user: rows[0] });
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/admin/users/:id -> prevents self-deletion, unlinks cards, deletes user
async function deleteUserAdmin(req, res, next) {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own admin account.' });
    }

    const deleted = await withTransaction(async (client) => {
      await client.query(
        `UPDATE nfc_cards
         SET status = 'unclaimed', assigned_user_id = NULL, linked_username = NULL
         WHERE assigned_user_id = $1`,
        [req.params.id]
      );
      const delRes = await client.query(
        'DELETE FROM users WHERE id = $1 RETURNING id, email',
        [req.params.id]
      );
      return delRes.rows[0] || null;
    });

    if (!deleted) return res.status(404).json({ error: 'User not found.' });
    return res.status(200).json({ deleted });
  } catch (err) {
    return next(err);
  }
}

async function markMessageRead(req, res, next) {
  try {
    const { rows } = await pool.query(
      'UPDATE contact_messages SET is_read = TRUE WHERE id = $1 RETURNING id, is_read',
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Message not found.' });
    return res.status(200).json({ message: rows[0] });
  } catch (err) {
    return next(err);
  }
}

// GET /api/admin/subscribers/export.csv
async function exportSubscribersCsv(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT email, is_active, subscribed_at
       FROM newsletter_subscribers
       ORDER BY subscribed_at DESC`
    );
    const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = 'email,is_active,subscribed_at';
    const body = rows.map((r) =>
      [escapeCsv(r.email), escapeCsv(r.is_active), escapeCsv(r.subscribed_at)].join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="konekt-subscribers.csv"');
    return res.status(200).send([header, ...body].join('\r\n'));
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOverview,
  generateCards,
  updateCardStatus,
  listUsers,
  updateUserAdmin,
  deleteUserAdmin,
  markMessageRead,
  exportSubscribersCsv,
};