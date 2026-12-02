'use strict';

const { pool, withTransaction } = require('../db/pool');
const {
  normalizeUsername,
  isValidUsername,
  sanitizeHttpUrl,
  sanitizeText,
} = require('../utils/security');

async function getUserDashboardData(user) {
  const profRes = await pool.query(
    `SELECT id, user_id, username, display_name, role_title, company, bio,
            avatar_url, cover_url, accent_color, is_public, lead_capture_enabled,
            public_email, phone, website_url, location, gcash_info, maya_info, bank_info,
            profile_views, vcard_saves, updated_at
     FROM profiles WHERE user_id = $1 LIMIT 1`,
    [user.id]
  );
  const profile = profRes.rows[0] || null;

  const cardsRes = await pool.query(
    `SELECT id, card_code, edition, status, linked_username, tap_count, activated_at
     FROM nfc_cards
     WHERE assigned_user_id = $1
     ORDER BY activated_at DESC NULLS LAST, created_at DESC`,
    [user.id]
  );
  const cards = cardsRes.rows;
  const activeCard = cards.find((c) => c.status === 'active') || cards[0] || null;

  let links = [];
  let gallery = [];
  if (profile) {
    const [linksRes, galleryRes] = await Promise.all([
      pool.query(
        `SELECT id, platform_key, platform_name, category, link_value, is_visible, sort_order, click_count
         FROM profile_links WHERE profile_id = $1 ORDER BY sort_order ASC`,
        [profile.id]
      ),
      pool.query(
        `SELECT id, image_url, caption, sort_order
         FROM profile_gallery WHERE profile_id = $1 ORDER BY sort_order ASC`,
        [profile.id]
      ),
    ]);
    links = linksRes.rows;
    gallery = galleryRes.rows;
  }

  const totalTaps = cards.reduce((sum, c) => sum + Number(c.tap_count || 0), 0);
  const totalLinkClicks = links.reduce((sum, l) => sum + Number(l.click_count || 0), 0);

  return {
    user: {
      id: user.id,
      name: user.full_name,
      email: user.email,
      role: user.role,
      planTier: user.plan_tier,
      handle: `konekt.ph/${profile ? profile.username : 'member'}`,
      username: profile ? profile.username : 'member',
    },
    hasCard: Boolean(activeCard && activeCard.status === 'active'),
    activeCard,
    cards,
    profile,
    links,
    gallery,
    analytics: {
      totalTaps,
      profileViews: Number(profile ? profile.profile_views : 0),
      vcardSaves: Number(profile ? profile.vcard_saves : 0),
      totalLinkClicks,
    },
  };
}

async function getMe(req, res, next) {
  try {
    const payload = await getUserDashboardData(req.user);
    return res.status(200).json(payload);
  } catch (err) {
    return next(err);
  }
}

async function checkUsername(req, res, next) {
  try {
    const slug = normalizeUsername(req.query.username || '');
    if (!isValidUsername(slug)) {
      return res.status(400).json({ available: false, error: 'Invalid username format.' });
    }
    const { rows } = await pool.query(
      'SELECT user_id FROM profiles WHERE LOWER(username) = LOWER($1) LIMIT 1',
      [slug]
    );
    const ownerId = rows[0] ? rows[0].user_id : null;
    const available = !ownerId || ownerId === req.user.id;
    return res.status(200).json({ available, username: slug });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    if (req.user.role !== 'admin') {
      const cardCheck = await pool.query(
        `SELECT id FROM nfc_cards WHERE assigned_user_id = $1 AND status = 'active' LIMIT 1`,
        [req.user.id]
      );
      if (!cardCheck.rows[0]) {
        return res.status(403).json({
          error: 'Activate a physical KNKT-XXX-XXX card before editing or publishing your profile.',
        });
      }
    }

    const displayName = sanitizeText(
      req.body.displayName || req.body.display_name || req.user.full_name,
      120
    );
    const requestedSlug = normalizeUsername(req.body.handle || req.body.username || '');
    const roleTitle = sanitizeText(req.body.roleTitle ?? req.body.role_title ?? '', 120);
    const company = sanitizeText(req.body.company ?? '', 120);
    const bio = sanitizeText(req.body.bio ?? '', 1000);
    const publicEmail = sanitizeText(req.body.publicEmail ?? req.body.public_email ?? '', 255);
    const phone = sanitizeText(req.body.phone ?? '', 50);
    const location = sanitizeText(req.body.location ?? '', 150);
    const gcashInfo = sanitizeText(req.body.gcashInfo ?? req.body.gcash_info ?? '', 80);
    const mayaInfo = sanitizeText(req.body.mayaInfo ?? req.body.maya_info ?? '', 80);
    const bankInfo = sanitizeText(req.body.bankInfo ?? req.body.bank_info ?? '', 80);
    const accentColor = /^#[0-9A-Fa-f]{6}$/.test(req.body.accentColor || '')
      ? req.body.accentColor
      : '#D8F36A';
    const isPublic = req.body.isPublic !== undefined ? Boolean(req.body.isPublic) : true;
    const leadCaptureEnabled =
      req.body.leadCaptureEnabled !== undefined ? Boolean(req.body.leadCaptureEnabled) : true;

    const rawAvatar = sanitizeText(req.body.avatarUrl ?? req.body.avatar_url ?? '', 2500);
    const rawCover = sanitizeText(req.body.coverUrl ?? req.body.cover_url ?? '', 2500);
    const avatarUrl = rawAvatar.startsWith('data:image/') ? rawAvatar : sanitizeHttpUrl(rawAvatar);
    const coverUrl = rawCover.startsWith('data:image/') ? rawCover : sanitizeHttpUrl(rawCover);

    const isProOrBusiness = ['pro', 'business'].includes(req.user.plan_tier) || req.user.role === 'admin';
    const galleryInput = Array.isArray(req.body.gallery) ? req.body.gallery : [];
    const maxSlides = isProOrBusiness ? 12 : 3;

    if (coverUrl && !isProOrBusiness) {
      return res.status(403).json({
        error: 'Custom cover banners require a Pro or Business plan tier.',
      });
    }

    if (!displayName) {
      return res.status(400).json({ error: 'Display name is required.' });
    }

    const updatedSlug = await withTransaction(async (client) => {
      const existingProfRes = await client.query(
        'SELECT id, username FROM profiles WHERE user_id = $1 FOR UPDATE',
        [req.user.id]
      );
      let prof = existingProfRes.rows[0];
      const nextSlug = isValidUsername(requestedSlug)
        ? requestedSlug
        : (prof ? prof.username : `user_${req.user.id.slice(0, 8)}`);

      const slugConflict = await client.query(
        'SELECT user_id FROM profiles WHERE LOWER(username) = LOWER($1) AND user_id <> $2 LIMIT 1',
        [nextSlug, req.user.id]
      );
      if (slugConflict.rows[0]) {
        const err = new Error(`Handle "${nextSlug}" is already taken.`);
        err.statusCode = 409;
        throw err;
      }

      if (!prof) {
        const ins = await client.query(
          `INSERT INTO profiles (
            user_id, username, display_name, role_title, company, bio,
            avatar_url, cover_url, accent_color, is_public, lead_capture_enabled,
            public_email, phone, location, gcash_info, maya_info, bank_info
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
          RETURNING id, username`,
          [
            req.user.id, nextSlug, displayName, roleTitle, company, bio,
            avatarUrl, coverUrl, accentColor, isPublic, leadCaptureEnabled,
            publicEmail, phone, location, gcashInfo, mayaInfo, bankInfo,
          ]
        );
        prof = ins.rows[0];
      } else {
        await client.query(
          `UPDATE profiles SET
            username = $1,
            display_name = $2,
            role_title = $3,
            company = $4,
            bio = $5,
            avatar_url = CASE WHEN $6 <> '' THEN $6 ELSE avatar_url END,
            cover_url = $7,
            accent_color = $8,
            is_public = $9,
            lead_capture_enabled = $10,
            public_email = $11,
            phone = $12,
            location = $13,
            gcash_info = $14,
            maya_info = $15,
            bank_info = $16,
            updated_at = NOW()
          WHERE id = $17`,
          [
            nextSlug, displayName, roleTitle, company, bio,
            avatarUrl, coverUrl, accentColor, isPublic, leadCaptureEnabled,
            publicEmail, phone, location, gcashInfo, mayaInfo, bankInfo,
            prof.id,
          ]
        );
      }

      await client.query(
        'UPDATE nfc_cards SET linked_username = $1 WHERE assigned_user_id = $2',
        [nextSlug, req.user.id]
      );

      if (Array.isArray(req.body.links)) {
        await client.query('DELETE FROM profile_links WHERE profile_id = $1', [prof.id]);
        for (let i = 0; i < req.body.links.length; i += 1) {
          const item = req.body.links[i] || {};
          const category = ['social', 'esports', 'messaging', 'creator'].includes(item.category)
            ? item.category
            : 'social';
          const rawVal = sanitizeText(item.value ?? item.link_value ?? '', 500);
          const safeVal = category === 'esports' ? rawVal : (sanitizeHttpUrl(rawVal) || rawVal);

          await client.query(
            `INSERT INTO profile_links
              (profile_id, platform_key, platform_name, category, link_value, is_visible, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              prof.id,
              sanitizeText(item.id || item.platform_key || `link_${i}`, 40),
              sanitizeText(item.name || item.platform_name || 'Link', 80),
              category,
              safeVal,
              item.visible !== undefined ? Boolean(item.visible) : true,
              i,
            ]
          );
        }
      }

      if (Array.isArray(req.body.gallery)) {
        const sliced = galleryInput.slice(0, maxSlides);
        await client.query('DELETE FROM profile_gallery WHERE profile_id = $1', [prof.id]);
        for (let i = 0; i < sliced.length; i += 1) {
          const slide = sliced[i] || {};
          const rawImg = sanitizeText(slide.imageUrl || slide.image_url || '', 2500);
          const safeImg = rawImg.startsWith('data:image/') ? rawImg : sanitizeHttpUrl(rawImg);
          if (!safeImg) continue;

          await client.query(
            `INSERT INTO profile_gallery (profile_id, image_url, caption, sort_order)
             VALUES ($1, $2, $3, $4)`,
            [prof.id, safeImg, sanitizeText(slide.caption || '', 160), i]
          );
        }
      }

      return nextSlug;
    });

    const freshData = await getUserDashboardData(req.user);
    return res.status(200).json({
      message: `Profile published at konekt.ph/${updatedSlug}!`,
      ...freshData,
    });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return next(err);
  }
}

// DELETE /api/profile/gallery/:slideId -> ownership-checked gallery deletion
async function deleteGallerySlide(req, res, next) {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM profile_gallery g
       USING profiles p
       WHERE g.id = $1 AND g.profile_id = p.id AND p.user_id = $2`,
      [req.params.slideId, req.user.id]
    );
    if (!rowCount) {
      return res.status(404).json({ error: 'Gallery slide not found.' });
    }
    return res.status(200).json({ deleted: true });
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/profile/links/:linkId -> ownership-checked link deletion
async function deleteProfileLink(req, res, next) {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM profile_links l
       USING profiles p
       WHERE l.id = $1 AND l.profile_id = p.id AND p.user_id = $2`,
      [req.params.linkId, req.user.id]
    );
    if (!rowCount) {
      return res.status(404).json({ error: 'Link not found.' });
    }
    return res.status(200).json({ deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMe,
  checkUsername,
  updateProfile,
  deleteGallerySlide,
  deleteProfileLink,
};