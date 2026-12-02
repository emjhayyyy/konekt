/**
 * Konekt — Smart NFC Digital Business Cards & Networking Platform
 * Modular Vanilla JavaScript Controllers
 */

(() => {
  'use strict';

  /* ==========================================================================
     1. TOAST NOTIFICATION CONTROLLER
     ========================================================================== */
  const ToastController = (() => {
    const toastEl = document.getElementById('toast');
    const toastTextEl = document.getElementById('toastText');
    let hideTimer = null;

    function show(message) {
      if (!toastEl || !toastTextEl) return;
      toastTextEl.textContent = message;
      toastEl.classList.add('show');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        toastEl.classList.remove('show');
      }, 3200);
    }

    function initTriggers() {
      document.querySelectorAll('[data-toast]').forEach((trigger) => {
        trigger.addEventListener('click', () => {
          const msg = trigger.getAttribute('data-toast');
          if (msg) show(msg);
        });
      });
    }

    return { show, initTriggers };
  })();

  /* ==========================================================================
     2. MOBILE NAVIGATION DRAWER CONTROLLER
     ========================================================================== */
  const NavigationController = (() => {
    const hamburgerBtn = document.getElementById('hamburgerBtn');
    const mobileDrawer = document.getElementById('mobileDrawer');

    function close() {
      if (!hamburgerBtn || !mobileDrawer) return;
      hamburgerBtn.classList.remove('active');
      mobileDrawer.classList.remove('open');
      hamburgerBtn.setAttribute('aria-expanded', 'false');
    }

    function toggle() {
      if (!hamburgerBtn || !mobileDrawer) return;
      const isOpen = mobileDrawer.classList.toggle('open');
      hamburgerBtn.classList.toggle('active', isOpen);
      hamburgerBtn.setAttribute('aria-expanded', String(isOpen));
    }

    function init() {
      if (hamburgerBtn) {
        hamburgerBtn.addEventListener('click', toggle);
      }

      document.querySelectorAll('[data-close-drawer]').forEach((el) => {
        el.addEventListener('click', close);
      });
    }

    return { init, close };
  })();

  /* ==========================================================================
     3. HERO 3D CARD TILT, NFC TAP PULSE, PHONE THEME & VCARD DEMO
     ========================================================================== */
  const HeroStageController = (() => {
    const heroStage = document.getElementById('heroStage');
    const heroNfcCard = document.getElementById('heroNfcCard');
    const phoneFrame = document.getElementById('phoneFrame');
    const phoneThemeToggle = document.getElementById('phoneThemeToggle');
    const simulateTapBtn = document.getElementById('simulateTapBtn');
    const saveVcfBtn = document.getElementById('saveVcfBtn');

    function handleMouseMove(e) {
      if (!heroStage || !heroNfcCard || window.innerWidth <= 400) return;
      const rect = heroStage.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      heroNfcCard.style.transform = `perspective(900px) rotateX(${-y * 24}deg) rotateY(${x * 24}deg) scale(1.03)`;
    }

    function handleMouseLeave() {
      if (!heroNfcCard) return;
      heroNfcCard.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) scale(1)';
    }

    function simulateNfcTap() {
      if (!heroNfcCard || !phoneFrame) return;
      heroNfcCard.classList.remove('pulse-wave');
      void heroNfcCard.offsetWidth; // Force reflow for repeated animation
      heroNfcCard.classList.add('pulse-wave');
      phoneFrame.classList.add('tap-active');
      ToastController.show('NFC Tap Detected! Your profile loaded in 0.2s.');
      setTimeout(() => phoneFrame.classList.remove('tap-active'), 1600);
    }

    function togglePhoneTheme() {
      if (!phoneFrame) return;
      const isLight = phoneFrame.classList.toggle('light-theme');
      ToastController.show(`Phone profile switched to ${isLight ? 'Light' : 'Dark'} theme.`);
    }

    function init() {
      if (heroStage) {
        heroStage.addEventListener('mousemove', handleMouseMove);
        heroStage.addEventListener('mouseleave', handleMouseLeave);
      }

      if (simulateTapBtn) {
        simulateTapBtn.addEventListener('click', simulateNfcTap);
      }

      if (phoneThemeToggle) {
        phoneThemeToggle.addEventListener('click', togglePhoneTheme);
      }

      if (saveVcfBtn) {
        saveVcfBtn.addEventListener('click', () => {
          ToastController.show('Saved to your contacts!');
        });
      }
    }

    return { init };
  })();

  /* ==========================================================================
     6. FAQ ACCORDION & NEWSLETTER CONTROLLER
     ========================================================================== */
  const FaqAndFooterController = (() => {
    const faqBoxes = document.querySelectorAll('.faq-box');
    const newsletterForm = document.getElementById('newsletterForm');

    function initFaq() {
      faqBoxes.forEach((box) => {
        const trigger = box.querySelector('.faq-trigger');
        if (!trigger) return;

        trigger.addEventListener('click', () => {
          const wasOpen = box.classList.contains('open');
          faqBoxes.forEach((other) => {
            other.classList.remove('open');
            const otherTrigger = other.querySelector('.faq-trigger');
            if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
          });

          if (!wasOpen) {
            box.classList.add('open');
            trigger.setAttribute('aria-expanded', 'true');
          }
        });
      });
    }

    function initNewsletter() {
      if (!newsletterForm) return;
      newsletterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        newsletterForm.reset();
        ToastController.show('Welcome to Konekt! Subscribed to product updates.');
      });
    }

    function init() {
      initFaq();
      initNewsletter();
    }

    return { init };
  })();

  /* ==========================================================================
     7. DASHBOARD SOCIAL MEDIA, ESPORTS & ACTION LINK BUILDER CONTROLLER
     ========================================================================== */
  const ProfilePlatformController = (() => {
    const activeLinksList = document.getElementById('activeLinksList');
    const previewLinksContainer = document.getElementById('previewLinksContainer');
    const platformModal = document.getElementById('platformModal');
    const openModalBtn = document.getElementById('openPlatformModalBtn');
    const closeModalBtn = document.getElementById('closePlatformModalBtn');
    const catalogGrid = document.getElementById('platformCatalogGrid');
    const searchInput = document.getElementById('platformSearchInput');
    const categoryTabs = document.getElementById('platformCategoryTabs');
    const profileForm = document.getElementById('profileEditorForm');

    // Live profile text inputs for real-time phone mockup sync
    const profNameInput = document.getElementById('profName');
    const profRoleInput = document.getElementById('profRole');
    const profCompanyInput = document.getElementById('profCompany');
    const profBioInput = document.getElementById('profBio');
    const profEmailInput = document.getElementById('profEmail');

    // Complete Platform Directory: Social Media, Esports & Gaming, Messaging, Creator/Business
    const PLATFORM_CATALOG = [
      // Social Media
      { id: 'facebook', name: 'Facebook', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://facebook.com/yourpage' },
      { id: 'instagram', name: 'Instagram', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://instagram.com/username' },
      { id: 'tiktok', name: 'TikTok', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://tiktok.com/@username' },
      { id: 'youtube', name: 'YouTube', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://youtube.com/@channel' },
      { id: 'linkedin', name: 'LinkedIn', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://linkedin.com/in/username' },
      { id: 'x', name: 'X (Twitter)', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://x.com/username' },
      { id: 'threads', name: 'Threads', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://threads.net/@username' },
      { id: 'snapchat', name: 'Snapchat', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://snapchat.com/add/username' },
      { id: 'reddit', name: 'Reddit', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://reddit.com/u/username' },
      { id: 'pinterest', name: 'Pinterest', category: 'social', catLabel: 'Social Media', inputType: 'url', placeholder: 'https://pinterest.com/username' },

      // Esports & Gaming Integrations
      { id: 'valorant', name: 'Valorant (Riot ID)', category: 'esports', catLabel: 'Esports / IGN', inputType: 'text', placeholder: 'e.g. Emjhay#MNL' },
      { id: 'mlbb', name: 'Mobile Legends (MLBB)', category: 'esports', catLabel: 'Esports / ID', inputType: 'text', placeholder: 'e.g. IGN • 12345678 (3012)' },
      { id: 'codm', name: 'Call of Duty: Mobile', category: 'esports', catLabel: 'Esports / UID', inputType: 'text', placeholder: 'e.g. IGN • UID 6742910482' },
      { id: 'roblox', name: 'Roblox', category: 'esports', catLabel: 'Gaming Profile', inputType: 'text', placeholder: 'https://roblox.com/users/profile or @user' },
      { id: 'discord', name: 'Discord', category: 'esports', catLabel: 'Gaming / Server', inputType: 'text', placeholder: 'Username or discord.gg/invite' },
      { id: 'twitch', name: 'Twitch', category: 'esports', catLabel: 'Esports Stream', inputType: 'url', placeholder: 'https://twitch.tv/channel' },
      { id: 'kick', name: 'Kick', category: 'esports', catLabel: 'Esports Stream', inputType: 'url', placeholder: 'https://kick.com/channel' },
      { id: 'steam', name: 'Steam', category: 'esports', catLabel: 'PC Gaming', inputType: 'url', placeholder: 'https://steamcommunity.com/id/username' },
      { id: 'dota2', name: 'Dota 2 (Friend ID)', category: 'esports', catLabel: 'Esports / ID', inputType: 'text', placeholder: 'e.g. Friend ID: 109482715' },
      { id: 'lol', name: 'League of Legends', category: 'esports', catLabel: 'Esports / Riot ID', inputType: 'text', placeholder: 'e.g. Summoner#PH2' },
      { id: 'faceit', name: 'FACEIT / Liquipedia', category: 'esports', catLabel: 'Esports Pro', inputType: 'url', placeholder: 'https://faceit.com/en/players/username' },

      // Messaging & Direct Chat
      { id: 'messenger', name: 'Messenger', category: 'messaging', catLabel: 'Messaging', inputType: 'url', placeholder: 'https://m.me/username' },
      { id: 'viber', name: 'Viber', category: 'messaging', catLabel: 'Messaging', inputType: 'text', placeholder: '+63 917 000 0000' },
      { id: 'whatsapp', name: 'WhatsApp', category: 'messaging', catLabel: 'Messaging', inputType: 'url', placeholder: 'https://wa.me/639170000000' },
      { id: 'telegram', name: 'Telegram', category: 'messaging', catLabel: 'Messaging', inputType: 'url', placeholder: 'https://t.me/username' },

      // Creator, Portfolio & Business
      { id: 'portfolio', name: 'Portfolio / Website', category: 'creator', catLabel: 'Website', inputType: 'url', placeholder: 'https://yourwebsite.com' },
      { id: 'calendly', name: 'Calendly', category: 'creator', catLabel: 'Booking', inputType: 'url', placeholder: 'https://calendly.com/your-link' },
      { id: 'github', name: 'GitHub', category: 'creator', catLabel: 'Developer', inputType: 'url', placeholder: 'https://github.com/username' },
      { id: 'behance', name: 'Behance', category: 'creator', catLabel: 'Design', inputType: 'url', placeholder: 'https://behance.net/username' },
      { id: 'spotify', name: 'Spotify', category: 'creator', catLabel: 'Music / Podcast', inputType: 'url', placeholder: 'https://open.spotify.com/user/...' },
      { id: 'shopee', name: 'Shopee / TikTok Shop', category: 'creator', catLabel: 'Storefront', inputType: 'url', placeholder: 'https://shopee.ph/yourshop' },
      { id: 'gcash', name: 'GCash / Maya QR Link', category: 'creator', catLabel: 'Payments', inputType: 'text', placeholder: 'Account Name or Payment Link' }
    ];

    // Default active links loaded on the user's dashboard
    let userLinks = [
      { id: 'linkedin', value: 'https://linkedin.com/in/emjhayyy', visible: true },
      { id: 'portfolio', value: 'https://konekt.ph/emjhayyy', visible: true },
      { id: 'instagram', value: 'https://instagram.com/emjhayyy', visible: true },
      { id: 'valorant', value: 'Emjhay#KNEKT', visible: true },
      { id: 'calendly', value: '', visible: false }
    ];

    let activeCategory = 'all';
    let searchQuery = '';

    function getPlatformMeta(id) {
      return PLATFORM_CATALOG.find((item) => item.id === id);
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderEditorLinks() {
      if (!activeLinksList) return;

      if (userLinks.length === 0) {
        activeLinksList.innerHTML = `
          <div class="empty-links-state">
            No platforms added yet. Click <strong>+ Add Platform</strong> above to display your Social Media or Esports profiles.
          </div>
        `;
        renderLivePreview();
        return;
      }

      activeLinksList.innerHTML = userLinks
        .map((link, index) => {
          const meta = getPlatformMeta(link.id);
          if (!meta) return '';
          return `
            <div class="social-link-row" data-index="${index}">
              <div class="platform-pill-label">
                <span class="platform-pill-name">${escapeHtml(meta.name)}</span>
                <span class="platform-pill-cat ${meta.category}">${escapeHtml(meta.catLabel)}</span>
              </div>
              <input
                type="${meta.inputType}"
                class="input-field link-value-input"
                data-index="${index}"
                value="${escapeHtml(link.value)}"
                placeholder="${escapeHtml(meta.placeholder)}"
              />
              <label class="switch-label" title="Show on public NFC profile">
                <input type="checkbox" class="link-toggle-input" data-index="${index}" ${link.visible ? 'checked' : ''} />
                <span>Show</span>
              </label>
              <button type="button" class="remove-link-btn" data-remove-index="${index}" title="Remove ${escapeHtml(meta.name)}" aria-label="Remove ${escapeHtml(meta.name)}">&times;</button>
            </div>
          `;
        })
        .join('');

      renderLivePreview();
    }

    function renderLivePreview() {
      if (!previewLinksContainer) return;

      const visibleLinks = userLinks.filter((l) => l.visible && l.value.trim() !== '');
      const emailVal = profEmailInput ? profEmailInput.value.trim() : '';

      let html = visibleLinks
        .map((link) => {
          const meta = getPlatformMeta(link.id);
          if (!meta) return '';
          const isEsports = meta.category === 'esports';
          return `
            <div class="phone-link-item">
              <div class="phone-link-meta">
                <span class="phone-link-title">${escapeHtml(meta.name)}</span>
                ${isEsports ? `<span class="phone-link-sub">${escapeHtml(link.value)}</span>` : ''}
              </div>
              ${isEsports ? `<span class="phone-link-tag">IGN</span>` : `<span>&nearr;</span>`}
            </div>
          `;
        })
        .join('');

      if (emailVal) {
        html += `
          <div class="phone-link-item">
            <div class="phone-link-meta">
              <span class="phone-link-title">${escapeHtml(emailVal)}</span>
            </div>
            <span>&nearr;</span>
          </div>
        `;
      }

      previewLinksContainer.innerHTML = html;
    }

    function syncProfileHeaderPreview() {
      const nameEl = document.getElementById('previewName');
      const roleEl = document.getElementById('previewRole');
      const bioEl = document.getElementById('previewBio');
      const avatarEl = document.getElementById('previewAvatar');

      if (profNameInput && nameEl) {
        const name = profNameInput.value.trim() || 'Your Name';
        nameEl.textContent = name;
        if (avatarEl) {
          const initials = name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0].toUpperCase())
            .join('');
          avatarEl.textContent = initials || 'K';
        }
      }

      if (roleEl && profRoleInput && profCompanyInput) {
        const role = profRoleInput.value.trim();
        const company = profCompanyInput.value.trim();
        roleEl.textContent = [role, company].filter(Boolean).join(' • ');
      }

      if (bioEl && profBioInput) {
        bioEl.textContent = profBioInput.value.trim();
      }

      renderLivePreview();
    }

    function renderCatalogModal() {
      if (!catalogGrid) return;

      const filtered = PLATFORM_CATALOG.filter((item) => {
        const matchesCat = activeCategory === 'all' || item.category === activeCategory;
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.catLabel.toLowerCase().includes(q);
        return matchesCat && matchesSearch;
      });

      if (filtered.length === 0) {
        catalogGrid.innerHTML = `<p style="grid-column: 1 / -1; color: var(--text-secondary); font-size: 0.85rem; text-align: center; padding: 20px;">No matching platforms found.</p>`;
        return;
      }

      catalogGrid.innerHTML = filtered
        .map((item) => {
          const alreadyAdded = userLinks.some((l) => l.id === item.id);
          return `
            <button
              type="button"
              class="catalog-item-btn"
              data-add-id="${item.id}"
              ${alreadyAdded ? 'disabled' : ''}
            >
              <div class="catalog-item-info">
                <span class="catalog-item-name">${escapeHtml(item.name)}</span>
                <span class="catalog-item-tag">${escapeHtml(item.catLabel)}</span>
              </div>
              <span class="catalog-item-action">${alreadyAdded ? 'Added' : '+ Add'}</span>
            </button>
          `;
        })
        .join('');
    }

    function openModal() {
      if (!platformModal) return;
      platformModal.hidden = false;
      renderCatalogModal();
      if (searchInput) {
        searchInput.value = '';
        searchQuery = '';
        searchInput.focus();
      }
    }

    function closeModal() {
      if (!platformModal) return;
      platformModal.hidden = true;
    }

    function addPlatform(id) {
      if (userLinks.some((l) => l.id === id)) return;
      const meta = getPlatformMeta(id);
      if (!meta) return;

      userLinks.push({ id, value: '', visible: true });
      renderEditorLinks();
      renderCatalogModal();
      closeModal();
      ToastController.show(`${meta.name} added to your profile editor.`);

      // Focus the newly added input field
      const inputs = activeLinksList.querySelectorAll('.link-value-input');
      if (inputs.length > 0) {
        inputs[inputs.length - 1].focus();
      }
    }

    function init() {
      if (!activeLinksList) return;

      renderEditorLinks();

      if (openModalBtn) openModalBtn.addEventListener('click', openModal);
      if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);

      if (platformModal) {
        platformModal.addEventListener('click', (e) => {
          if (e.target === platformModal) closeModal();
        });
      }

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && platformModal && !platformModal.hidden) {
          closeModal();
        }
      });

      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          searchQuery = e.target.value.trim();
          renderCatalogModal();
        });
      }

      if (categoryTabs) {
        categoryTabs.addEventListener('click', (e) => {
          const tab = e.target.closest('.cat-tab');
          if (!tab) return;
          categoryTabs.querySelectorAll('.cat-tab').forEach((btn) => btn.classList.remove('active'));
          tab.classList.add('active');
          activeCategory = tab.getAttribute('data-category') || 'all';
          renderCatalogModal();
        });
      }

      if (catalogGrid) {
        catalogGrid.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-add-id]');
          if (!btn || btn.disabled) return;
          addPlatform(btn.getAttribute('data-add-id'));
        });
      }

      // Handle typing, visibility toggles, and removal inside the editor list
      activeLinksList.addEventListener('input', (e) => {
        if (!e.target.classList.contains('link-value-input')) return;
        const idx = Number(e.target.getAttribute('data-index'));
        if (userLinks[idx]) {
          userLinks[idx].value = e.target.value;
          renderLivePreview();
        }
      });

      activeLinksList.addEventListener('change', (e) => {
        if (!e.target.classList.contains('link-toggle-input')) return;
        const idx = Number(e.target.getAttribute('data-index'));
        if (userLinks[idx]) {
          userLinks[idx].visible = e.target.checked;
          renderLivePreview();
        }
      });

      activeLinksList.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('[data-remove-index]');
        if (!removeBtn) return;
        const idx = Number(removeBtn.getAttribute('data-remove-index'));
        const removed = getPlatformMeta(userLinks[idx]?.id);
        userLinks.splice(idx, 1);
        renderEditorLinks();
        if (removed) ToastController.show(`${removed.name} removed.`);
      });

      // Sync basic profile text inputs to phone preview
      [profNameInput, profRoleInput, profCompanyInput, profBioInput, profEmailInput].forEach((el) => {
        if (el) el.addEventListener('input', syncProfileHeaderPreview);
      });

      if (profileForm) {
        profileForm.addEventListener('submit', (e) => {
          e.preventDefault();
          ToastController.show('Public NFC profile saved and published!');
        });
      }
    }

    return { init };
  })();

  /* ==========================================================================
     8. FLOATING ACCOUNT SYSTEM & AUTH POPUP CONTROLLER
     ========================================================================== */
  const FloatingAccountController = (() => {
    const STORAGE_KEY = 'konekt_user';

    const widget = document.getElementById('floatingAccountWidget');
    const triggerBtn = document.getElementById('floatingAccountTrigger');
    const menu = document.getElementById('floatingAccountMenu');

    // Trigger elements
    const guestIcon = document.getElementById('floatingGuestIcon');
    const userInitials = document.getElementById('floatingUserInitials');
    const statusDot = document.getElementById('floatingStatusDot');
    const pillTitle = document.getElementById('floatingPillTitle');
    const pillSub = document.getElementById('floatingPillSub');
    const chevron = document.getElementById('floatingChevron');

    // Menu elements
    const menuName = document.getElementById('floatingMenuName');
    const menuHandle = document.getElementById('floatingMenuHandle');
    const liveCardLink = document.getElementById('floatingLiveCardLink');
    const logoutBtn = document.getElementById('floatingLogoutBtn');

    // Top Navbar slot (syncs navbar with login state too)
    const navActionsSlot = document.getElementById('navActionsSlot');

    // Auth Modal elements
    const authModal = document.getElementById('authPromptModal');
    const closeAuthModalBtn = document.getElementById('closeAuthPromptBtn');
    const demoInstantLoginBtn = document.getElementById('demoInstantLoginBtn');

    function getCurrentUser() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }

    function getInitials(name) {
      return String(name || 'K')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('');
    }

    function openAuthModal() {
      if (!authModal) return;
      authModal.hidden = false;
      document.body.style.overflow = 'hidden';
    }

    function closeAuthModal() {
      if (!authModal) return;
      authModal.hidden = true;
      document.body.style.overflow = '';
    }

    function closeMenu() {
      if (!menu || !triggerBtn) return;
      menu.hidden = true;
      triggerBtn.setAttribute('aria-expanded', 'false');
    }

    function toggleMenu() {
      if (!menu || !triggerBtn) return;
      const isHidden = menu.hidden;
      menu.hidden = !isHidden;
      triggerBtn.setAttribute('aria-expanded', String(isHidden));
    }

    // Updates both the floating bottom-right pill and top navbar
    function syncAccountUI() {
      const user = getCurrentUser();
      closeMenu();

      if (user && user.name) {
        // LOGGED-IN STATE
        triggerBtn.classList.add('is-logged-in');
        if (guestIcon) guestIcon.hidden = true;
        if (userInitials) {
          userInitials.textContent = getInitials(user.name);
          userInitials.hidden = false;
        }
        if (statusDot) statusDot.hidden = false;
        if (pillTitle) pillTitle.textContent = user.name;
        if (pillSub) pillSub.textContent = user.plan || 'Pro Account';
        if (chevron) chevron.style.display = 'block';

        if (menuName) menuName.textContent = user.name;
        if (menuHandle) menuHandle.textContent = user.handle || 'konekt.ph/profile';
        if (liveCardLink && user.handle) {
          liveCardLink.href = `https://${user.handle.replace(/^https?:\/\//, '')}`;
        }

        // Sync top desktop navbar
        if (navActionsSlot) {
          navActionsSlot.innerHTML = `
            <a href="dashboard.html" class="btn btn-secondary">Dashboard</a>
          `;
        }
      } else {
        // LOGGED-OUT / GUEST STATE
        triggerBtn.classList.remove('is-logged-in');
        if (guestIcon) guestIcon.hidden = false;
        if (userInitials) userInitials.hidden = true;
        if (statusDot) statusDot.hidden = true;
        if (pillTitle) pillTitle.textContent = 'My Account';
        if (pillSub) pillSub.textContent = 'Log in / Register';
        if (chevron) chevron.style.display = 'none';

        if (navActionsSlot) {
          navActionsSlot.innerHTML = `
            <a href="auth.html" class="btn btn-ghost">Log In</a>
            <a href="#pricing" class="btn btn-primary">Get Your Card</a>
          `;
        }
      }
    }

    function loginUser(userData) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
      syncAccountUI();
    }

    function logoutUser() {
      localStorage.removeItem(STORAGE_KEY);
      syncAccountUI();
      ToastController.show('Logged out of Konekt Cloud.');
    }

    function init() {
      if (!widget || !triggerBtn) return;

      // Render initial state on page load
      syncAccountUI();

      // Clicking the floating bottom-right pill
      triggerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const user = getCurrentUser();
        if (!user) {
          // Not logged in or registered -> show required popup
          openAuthModal();
        } else {
          // Logged in -> toggle account menu
          toggleMenu();
        }
      });

      // Modal close actions
      if (closeAuthModalBtn) {
        closeAuthModalBtn.addEventListener('click', closeAuthModal);
      }

      if (authModal) {
        authModal.addEventListener('click', (e) => {
          if (e.target === authModal) closeAuthModal();
        });
      }

      // Demo instant login button inside modal
      if (demoInstantLoginBtn) {
        demoInstantLoginBtn.addEventListener('click', () => {
          closeAuthModal();
          loginUser({
            name: 'Mark Jerome',
            handle: 'konekt.ph/emjhayyy',
            plan: 'Pro Account'
          });
          ToastController.show('Logged in as Mark Jerome!');
        });
      }

      // Log Out button inside floating menu
      if (logoutBtn) {
        logoutBtn.addEventListener('click', logoutUser);
      }

      // Close menu on outside click
      document.addEventListener('click', (e) => {
        if (!widget.contains(e.target)) {
          closeMenu();
        }
      });

      // Close menu or modal on Escape key
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          closeMenu();
          closeAuthModal();
        }
      });

      // Listen for login/logout changes across browser tabs
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) syncAccountUI();
      });
    }

    return { init, loginUser, logoutUser, syncAccountUI };
  })();

  const MarqueeController = (() => {
  function init() {
    const marquee = document.querySelector('.konekt-marquee');
    const track = marquee?.querySelector('.marquee-track');
    const baseGroup = track?.querySelector('.marquee-group');
    if (!marquee || !track || !baseGroup) return;

    // Remove extra clones before recalculating (e.g., on window resize)
    track.querySelectorAll('.marquee-group.is-clone').forEach((el) => el.remove());

    // Ensure one full set of items is wider than the screen before looping
    const minWidth = marquee.clientWidth + 200;
    while (baseGroup.scrollWidth < minWidth) {
      Array.from(baseGroup.children).forEach((child) => {
        baseGroup.appendChild(child.cloneNode(true));
      });
    }

    const clone = baseGroup.cloneNode(true);
    clone.classList.add('is-clone');
    clone.setAttribute('aria-hidden', 'true');
    track.appendChild(clone);

    const gap = parseFloat(getComputedStyle(track).gap) || 0;
    const distance = baseGroup.getBoundingClientRect().width + gap;

    track.style.setProperty('--marquee-distance', `-${distance}px`);
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", () => {
  const loader = document.getElementById("konekt-loader");
  const progressBar = document.getElementById("loader-bar");
  const termsModal = document.getElementById("konekt-terms-modal");
  const acceptCheckbox = document.getElementById("accept-terms-checkbox");
  const acceptBtn = document.getElementById("accept-terms-btn");

  // Lock & blur the entire main website right away on every page load/refresh
  document.body.classList.add("gate-locked");

  // Show the Terms popup right after the preloader finishes
  function showTermsModal() {
    if (!termsModal) {
      document.body.classList.remove("gate-locked");
      return;
    }

    termsModal.removeAttribute("hidden");
    requestAnimationFrame(() => {
      termsModal.classList.add("is-visible");
    });
  }

  // Enable/disable button based on checkbox state
  if (acceptCheckbox && acceptBtn) {
    acceptCheckbox.checked = false; // Ensure checkbox resets on refresh
    acceptBtn.disabled = true;

    acceptCheckbox.addEventListener("change", () => {
      acceptBtn.disabled = !acceptCheckbox.checked;
    });

    acceptBtn.addEventListener("click", () => {
      if (!acceptCheckbox.checked) return;

      // Hide modal and unblur/unlock the main website
      termsModal.classList.remove("is-visible");
      document.body.classList.remove("gate-locked");

      setTimeout(() => {
        termsModal.remove();
      }, 350);
    });
  }

  // Preloader progress animation
  if (!loader || !progressBar) {
    showTermsModal();
    return;
  }

  let progress = 0;
  const minDisplayTime = 1600;
  const startTime = Date.now();
  let pageLoaded = false;

  window.addEventListener("load", () => {
    pageLoaded = true;
  });

  const interval = setInterval(() => {
    const elapsed = Date.now() - startTime;

    if (progress < 85) {
      progress += Math.random() * 12;
      if (progress > 85) progress = 85;
    } else if (pageLoaded && elapsed >= minDisplayTime) {
      progress = 100;
    }

    progressBar.style.width = `${Math.floor(progress)}%`;

    if (progress >= 100) {
      clearInterval(interval);

      setTimeout(() => {
        loader.classList.add("loader-hidden");

        // Always show the Terms popup as the loader curtain lifts
        showTermsModal();

        setTimeout(() => {
          loader.remove();
        }, 800);
      }, 250);
    }
  }, 90);
});

  /* ==========================================================================
     BOOTSTRAP APPLICATION ON DOM CONTENT LOADED
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    ToastController.initTriggers();
    NavigationController.init();
    HeroStageController.init();
    FaqAndFooterController.init();
    MarqueeController.init();
    FloatingAccountController.init();
    ProfilePlatformController.init();
  });
})();