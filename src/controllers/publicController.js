'use strict';

const path = require('path');
const env = require('../config/env');
const { pool } = require('../db/pool');
const { normalizeUsername, sanitizeText } = require('../utils/security');
const { buildVcardContent } = require('../utils/vcard');
const { sendContactNotification, sendNewsletterWelcome } = require('../utils/mailer');

const CARD_CODE_REGEX = /^KNKT-[A-Z0-9]{3}-[A-Z0-9]{3}$/;

// GET /c/:cardCode -> atomic tap increment + redirect or activate page
async function handleCardTap(req, res, next) {
  try {
    const code = String(req.params.cardCode || '').trim().toUpperCase();
    if (!CARD_CODE_REGEX.test(code)) {
      return res.status(400).send('Invalid Konekt card code.');
    }

    const { rows } = await pool.query(
      `UPDATE nfc_cards
       SET tap_count = tap_count + 1
       WHERE card_code = $1
       RETURNING card_code, status, linked_username`,
      [code]
    );
    const card = rows[0];
    if (!card) {
      return res.status(404).redirect(`/activate.html?code=${encodeURIComponent(code)}`);
    }
    if (card.status === 'suspended') {
      return res.status(403).send('This Konekt NFC card is currently suspended.');
    }
    if (card.status === 'unclaimed' || !card.linked_username) {
      return res.redirect(`/activate.html?code=${encodeURIComponent(card.card_code)}`);
    }

    return res.redirect(`/@${encodeURIComponent(card.linked_username)}`);
  } catch (err) {
    return next(err);
  }
}

// GET /@:username -> increments views and serves profile.html
async function handleAtUsername(req, res, next) {
  try {
    const slug = normalizeUsername(req.params.username || '');
    if (!slug) {
      return res.status(404).send('Profile not found.');
    }

    await pool.query(
      `UPDATE profiles SET profile_views = profile_views + 1
       WHERE LOWER(username) = LOWER($1) AND is_public = TRUE`,
      [slug]
    );

    return res.sendFile(path.join(process.cwd(), 'profile.html'));
  } catch (err) {
    return next(err);
  }
}

// GET /api/public/profile/:username
async function getPublicProfile(req, res, next) {
  try {
    const slug = normalizeUsername(req.params.username || '');
    const profRes = await pool.query(
      `SELECT p.id, p.username, p.display_name, p.role_title, p.company, p.bio,
              p.avatar_url, p.cover_url, p.accent_color, p.is_public, p.lead_capture_enabled,
              p.public_email, p.phone, p.website_url, p.location, p.gcash_info, p.maya_info, p.bank_info,
              p.profile_views, p.vcard_saves,
              u.account_status, u.plan_tier
       FROM profiles p
       JOIN users u ON u.id = p.user_id
       WHERE LOWER(p.username) = LOWER($1) LIMIT 1`,
      [slug]
    );
    const profile = profRes.rows[0];
    if (!profile || !profile.is_public || profile.account_status === 'suspended') {
      return res.status(404).json({ error: 'Public profile not found.' });
    }

    const [linksRes, galleryRes] = await Promise.all([
      pool.query(
        `SELECT id, platform_key, platform_name, category, link_value, sort_order, click_count
         FROM profile_links WHERE profile_id = $1 AND is_visible = TRUE ORDER BY sort_order ASC`,
        [profile.id]
      ),
      pool.query(
        `SELECT id, image_url, caption, sort_order
         FROM profile_gallery WHERE profile_id = $1 ORDER BY sort_order ASC`,
        [profile.id]
      ),
    ]);

    return res.status(200).json({
      profile,
      links: linksRes.rows,
      gallery: galleryRes.rows,
    });
  } catch (err) {
    return next(err);
  }
}

// POST /api/public/links/:linkId/click
async function trackLinkClick(req, res, next) {
  try {
    const { rows } = await pool.query(
      `UPDATE profile_links SET click_count = click_count + 1
       WHERE id = $1 RETURNING id, click_count`,
      [req.params.linkId]
    );
    if (!rows[0]) {
      return res.status(404).json({ error: 'Link not found.' });
    }
    return res.status(200).json({ link: rows[0] });
  } catch (err) {
    return next(err);
  }
}

// GET /api/profiles/:username/vcard
async function downloadVcard(req, res, next) {
  try {
    const slug = normalizeUsername(req.params.username || '');
    const { rows } = await pool.query(
      `UPDATE profiles
       SET vcard_saves = vcard_saves + 1
       WHERE LOWER(username) = LOWER($1) AND is_public = TRUE
       RETURNING username, display_name, role_title, company, bio, public_email, phone, website_url, location`,
      [slug]
    );
    const profile = rows[0];
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found.' });
    }

    const profileUrl = `${env.appBaseUrl}/@${profile.username}`;
    const vcf = buildVcardContent(profile, profileUrl);

    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${profile.username}.vcf"`);
    return res.status(200).send(vcf);
  } catch (err) {
    return next(err);
  }
}

// POST /api/contact
async function submitContact(req, res, next) {
  try {
    const senderName = sanitizeText(req.body.name || req.body.senderName, 120);
    const senderEmail = sanitizeText(req.body.email || req.body.senderEmail, 255).toLowerCase();
    const subject = sanitizeText(req.body.subject || 'Konekt. Website Inquiry', 180);
    const message = sanitizeText(req.body.message, 4000);

    if (!senderName || !senderEmail || !message) {
      return res.status(400).json({ error: 'Name, email, and message are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    await pool.query(
      `INSERT INTO contact_messages (sender_name, sender_email, subject, message)
       VALUES ($1, $2, $3, $4)`,
      [senderName, senderEmail, subject, message]
    );

    try {
      await sendContactNotification({ senderName, senderEmail, subject, message });
    } catch (mailErr) {
      console.error('Contact notification email failed:', mailErr.message);
    }

    return res.status(201).json({
      message: 'Thank you! Your message has been sent to the Konekt. team.',
    });
  } catch (err) {
    return next(err);
  }
}

// POST /api/subscribe
async function subscribeNewsletter(req, res, next) {
  try {
    const email = sanitizeText(req.body.email, 255).toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const existing = await pool.query(
      'SELECT id, is_active FROM newsletter_subscribers WHERE LOWER(email) = LOWER($1) LIMIT 1',
      [email]
    );

    if (existing.rows[0]) {
      if (!existing.rows[0].is_active) {
        await pool.query(
          'UPDATE newsletter_subscribers SET is_active = TRUE WHERE id = $1',
          [existing.rows[0].id]
        );
      }
      return res.status(200).json({
        message: 'You are already subscribed to Konekt. updates!',
      });
    }

    await pool.query(
      'INSERT INTO newsletter_subscribers (email, is_active) VALUES ($1, TRUE)',
      [email]
    );

    try {
      await sendNewsletterWelcome(email);
    } catch (mailErr) {
      console.error('Welcome email failed:', mailErr.message);
    }

    return res.status(201).json({
      message: 'Welcome to Konekt! Subscribed to product updates.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  handleCardTap,
  handleAtUsername,
  getPublicProfile,
  trackLinkClick,
  downloadVcard,
  submitContact,
  subscribeNewsletter,
};