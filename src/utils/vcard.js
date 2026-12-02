'use strict';

function escapeVcardValue(val) {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function buildVcardContent(profile, profileUrl) {
  const parts = String(profile.display_name || 'Konekt User').trim().split(/\s+/);
  const firstName = escapeVcardValue(parts[0] || '');
  const lastName = escapeVcardValue(parts.slice(1).join(' '));
  const fullName = escapeVcardValue(profile.display_name || 'Konekt User');
  const org = escapeVcardValue(profile.company || 'Konekt.');
  const title = escapeVcardValue(profile.role_title || '');
  const phone = String(profile.phone || '').replace(/[^+\d]/g, '');
  const email = escapeVcardValue(profile.public_email || '');
  const adr = escapeVcardValue(profile.location || '');
  const note = escapeVcardValue(profile.bio || '');
  const url = escapeVcardValue(profile.website_url || profileUrl);

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${lastName};${firstName};;;`,
    `FN:${fullName}`,
  ];

  if (org) lines.push(`ORG:${org}`);
  if (title) lines.push(`TITLE:${title}`);
  if (phone) lines.push(`TEL;TYPE=CELL,VOICE:${phone}`);
  if (email) lines.push(`EMAIL;TYPE=INTERNET:${email}`);
  if (url) lines.push(`URL:${url}`);
  if (adr) lines.push(`ADR;TYPE=WORK:;;${adr};;;;`);
  if (note) lines.push(`NOTE:${note}`);

  lines.push('END:VCARD');
  return lines.join('\r\n');
}

module.exports = { buildVcardContent };