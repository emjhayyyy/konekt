'use strict';

const nodemailer = require('nodemailer');
const env = require('../config/env');

let smtpTransporter = null;

function getSmtpTransporter() {
  if (!smtpTransporter && env.smtp.host) {
    smtpTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user
        ? { user: env.smtp.user, pass: env.smtp.pass }
        : undefined,
    });
  }
  return smtpTransporter;
}

async function sendMail({ to, subject, text, html }) {
  if (env.mailProvider === 'resend' && env.resendApiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.mailFrom,
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Resend API error (${res.status}): ${errBody}`);
    }
    return;
  }

  const transporter = getSmtpTransporter();
  if (!transporter) {
    // Fallback log in non-production if SMTP is not configured yet
    if (!env.isProd) {
      console.log(`[DEV MAIL] To: ${to} | Subject: ${subject}\n${text}`);
      return;
    }
    throw new Error('Email transporter is not configured.');
  }

  await transporter.sendMail({
    from: env.mailFrom,
    to,
    subject,
    text,
    html,
  });
}

async function sendOtpEmail(toEmail, otpCode, purpose) {
  const actionLabel = purpose === 'register' ? 'account registration' : 'sign-in';
  await sendMail({
    to: toEmail,
    subject: `Your Konekt. 6-Digit Verification Code: ${otpCode}`,
    text: `Use code ${otpCode} to complete your Konekt. ${actionLabel}. This code expires in 10 minutes.`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#111;color:#fff;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#D8F36A;">Konekt. Verification Code</h2>
        <p style="color:#ccc;margin:0 0 18px;">Enter this 6-digit code to finish your ${actionLabel}:</p>
        <div style="font-size:28px;font-weight:700;letter-spacing:8px;background:#1c1c1c;padding:14px 20px;border-radius:8px;text-align:center;color:#D8F36A;">
          ${otpCode}
        </div>
        <p style="color:#999;font-size:12px;margin:18px 0 0;">Expires in 10 minutes. Never share this code with anyone.</p>
      </div>
    `,
  });
}

async function sendContactNotification({ senderName, senderEmail, subject, message }) {
  await sendMail({
    to: env.adminNotifyEmail,
    subject: `[Konekt Contact] ${subject}`,
    text: `From: ${senderName} <${senderEmail}>\nSubject: ${subject}\n\n${message}`,
    html: `
      <h3>New Konekt. Contact Inquiry</h3>
      <p><strong>Name:</strong> ${senderName}</p>
      <p><strong>Email:</strong> ${senderEmail}</p>
      <p><strong>Subject:</strong> ${subject}</p>
      <p><strong>Message:</strong><br/>${message.replace(/\n/g, '<br/>')}</p>
    `,
  });
}

async function sendNewsletterWelcome(toEmail) {
  await sendMail({
    to: toEmail,
    subject: 'Welcome to Konekt. Updates',
    text: 'Thanks for subscribing to Konekt. updates on smart NFC cards, new hardware drops, and cloud features.',
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#111;color:#fff;border-radius:12px;">
        <h2 style="margin:0 0 10px;color:#D8F36A;">Welcome to Konekt.</h2>
        <p style="color:#ddd;line-height:1.5;">You're now subscribed to product releases, NFC hardware drops, and feature updates from Konekt.</p>
      </div>
    `,
  });
}

module.exports = {
  sendOtpEmail,
  sendContactNotification,
  sendNewsletterWelcome,
};