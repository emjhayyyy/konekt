(() => {
  'use strict';

  document.addEventListener('DOMContentLoaded', async () => {
    const pathMatch = window.location.pathname.match(/^\/@([^/]+)/);
    const params = new URLSearchParams(window.location.search);
    const handle = (pathMatch ? pathMatch[1] : params.get('u') || 'emjhayyy')
      .replace(/^@/, '')
      .toLowerCase();

    const toastEl = document.getElementById('pubToast');
    function showPubToast(msg) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      setTimeout(() => toastEl.classList.remove('show'), 2500);
    }

    // Download .vcf from backend endpoint
    const vcardBtn = document.getElementById('downloadVcardBtn');
    if (vcardBtn) {
      vcardBtn.addEventListener('click', () => {
        window.location.href = `/api/profiles/${encodeURIComponent(handle)}/vcard`;
        showPubToast('Downloading vCard contact...');
      });
    }

    // Payment pill tap-to-copy
    document.querySelectorAll('.payment-pill[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const val = btn.getAttribute('data-copy') || '';
        try {
          await navigator.clipboard.writeText(val);
        } catch (_) {}
        showPubToast(`Copied: ${val}`);
      });
    });

    // Hydrate from PostgreSQL
    try {
      const res = await fetch(`/api/public/profile/${encodeURIComponent(handle)}`);
      if (!res.ok) return;
      const data = await res.json();
      const { profile, links, gallery } = data;

      document.title = `${profile.display_name} (@${profile.username}) — Konekt Digital Profile`;
      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el && val) el.textContent = val;
      };

      setText('pubTopHandle', `konekt.ph/${profile.username}`);
      setText('pubName', profile.display_name);
      setText('pubLocation', profile.location);
      setText('pubBio', profile.bio);
      setText('pubPhone', profile.phone);
      setText('pubEmail', profile.public_email);
      setText('pubOffice', profile.location);
      setText('qrModalHandle', `konekt.ph/${profile.username}`);
      setText('qrModalName', profile.display_name);
      setText('exchangeTargetName', profile.display_name);

      const initials = String(profile.display_name || 'K')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join('');
      setText('pubAvatar', initials);

      const roleLine = document.getElementById('pubRoleLine');
      if (roleLine) {
        roleLine.innerHTML = `${profile.role_title || ''}${profile.company ? ` &bull; <strong>${profile.company}</strong>` : ''}`;
      }

      const phoneTile = document.getElementById('pubPhoneTile');
      if (phoneTile && profile.phone) {
        phoneTile.href = `tel:${profile.phone.replace(/[^+\d]/g, '')}`;
      }
      const emailTile = document.getElementById('pubEmailTile');
      if (emailTile && profile.public_email) {
        emailTile.href = `mailto:${profile.public_email}`;
      }

      const linksStack = document.getElementById('pubLinksStack');
      const gamingGrid = document.getElementById('pubGamingGrid');
      const socialLinks = (links || []).filter((l) => l.category !== 'esports');
      const gamingLinks = (links || []).filter((l) => l.category === 'esports');

      if (linksStack && socialLinks.length) {
        linksStack.innerHTML = socialLinks
          .map((l) => {
            const safeHref = /^https?:\/\//i.test(l.link_value) ? l.link_value : '#';
            return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="link-card" data-link-id="${l.id}"><span>${l.platform_name}</span><span>&rarr;</span></a>`;
          })
          .join('');
      }

      if (gamingGrid && gamingLinks.length) {
        gamingGrid.innerHTML = gamingLinks
          .map(
            (g) => `<button type="button" class="gaming-card" data-link-id="${g.id}" data-copy="${g.link_value}"><span>${g.platform_name}</span><strong>${g.link_value}</strong></button>`
          )
          .join('');
      }

      document.querySelectorAll('[data-link-id]').forEach((el) => {
        el.addEventListener('click', () => {
          const id = el.getAttribute('data-link-id');
          fetch(`/api/public/links/${id}/click`, { method: 'POST' }).catch(() => {});
          const copyVal = el.getAttribute('data-copy');
          if (copyVal && navigator.clipboard) {
            navigator.clipboard.writeText(copyVal).catch(() => {});
            showPubToast(`Copied ${copyVal}`);
          }
        });
      });

      const track = document.getElementById('pubCarouselTrack');
      const counter = document.getElementById('carouselCounter');
      if (track && Array.isArray(gallery) && gallery.length) {
        track.innerHTML = gallery
          .map(
            (s) => `<div class="carousel-slide"><img src="${s.image_url}" alt="${s.caption || 'Showcase'}" /><p>${s.caption || ''}</p></div>`
          )
          .join('');
        if (counter) counter.textContent = `1 / ${gallery.length}`;
      }
    } catch (_) {
      // Keep default static content if offline
    }
  });
})();