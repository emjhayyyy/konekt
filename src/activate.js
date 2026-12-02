(() => {
  'use strict';

  const USER_STORAGE_KEY = 'konekt_user';
  const ACTIVATED_CODES_KEY = 'konekt_activated_codes';

  // Official Tier Prefix Map (1st Character after KNKT-)
  const TIER_MAP = {
    S: { name: 'Konekt Starter', short: 'STARTER' },
    P: { name: 'Konekt Pro', short: 'PRO' },
    B: { name: 'Konekt Business', short: 'BUSINESS' }
  };

  // Pre-issued valid KNKT-XXX-XXX product keys + algorithmic check
  const VALID_BATCH_CODES = new Set([
    'KNKT-S14-09O',
    'KNKT-P87-21S',
    'KNKT-B59-04S',
    'KNKT-P21-18M',
    'KNKT-S46-62S',
    'KNKT-B93-50R'
  ]);

  // DOM Elements
  const form = document.getElementById('cardActivationForm');
  const codeInput = document.getElementById('activationCodeInput');
  const codeWrapper = document.getElementById('codeInputWrapper');
  const codeStatusBadge = document.getElementById('codeStatusBadge');
  const codeFeedback = document.getElementById('codeFeedback');

  const handleSetupBox = document.getElementById('handleSetupBox');
  const customHandleInput = document.getElementById('customHandleInput');

  const successBox = document.getElementById('activationSuccessBox');
  const successMessageText = document.getElementById('successMessageText');
  const receiptCode = document.getElementById('receiptCode');
  const receiptTier = document.getElementById('receiptTier');
  const receiptOwner = document.getElementById('receiptOwner');
  const receiptUrl = document.getElementById('receiptUrl');
  const activateAnotherBtn = document.getElementById('activateAnotherBtn');

  // Card Hardware Preview Elements
  const nfcCard = document.getElementById('activationNfcCard');
  const previewCardTier = document.getElementById('previewCardTier');
  const previewCardOwner = document.getElementById('previewCardOwner');
  const previewCardSerial = document.getElementById('previewCardSerial');
  const previewChipStatus = document.getElementById('previewChipStatus');

  // Session & Step Elements
  const sessionPill = document.getElementById('activateSessionPill');
  const sessionText = document.getElementById('activateSessionText');
  const stepItems = document.querySelectorAll('.act-step');
  const authPromptModal = document.getElementById('authPromptModal');
  const modalLoginLink = document.getElementById('modalLoginLink');
  const modalRegisterLink = document.getElementById('modalRegisterLink');

  let validatedProduct = null;

  /* ==========================================================================
     1. STORAGE HELPERS
     ========================================================================== */
  function getCurrentUser() {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function getActivatedRegistry() {
    try {
      const raw = localStorage.getItem(ACTIVATED_CODES_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveActivatedCode(code, record) {
    const registry = getActivatedRegistry();
    registry[code] = record;
    localStorage.setItem(ACTIVATED_CODES_KEY, JSON.stringify(registry));
  }

  function showNotification(msg) {
    const toastEl = document.getElementById('toast');
    const toastText = document.getElementById('toastText');
    if (!toastEl || !toastText) return;
    toastText.textContent = msg;
    toastEl.classList.add('show');
    setTimeout(() => toastEl.classList.remove('show'), 3200);
  }

  /* ==========================================================================
     2. KNKT-XXX-XXX KEY FORMATTER & VALIDATOR
     ========================================================================== */
  function extractSixKeyPart(raw) {
    let clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.startsWith('KNKT')) {
      clean = clean.slice(4);
    }
    return clean.slice(0, 6);
  }

  function formatProductCode(sixKey) {
    if (sixKey.length === 0) return '';
    if (sixKey.length <= 3) return `KNKT-${sixKey}`;
    return `KNKT-${sixKey.slice(0, 3)}-${sixKey.slice(3, 6)}`;
  }

  function validateProductCode(formattedCode) {
    // Must match KNKT-[S|P|B][0-9]{2}-[0-9]{2}[A-Z] (KNKT-XXX-XXX)
    const pattern = /^KNKT-(S|P|B)(\d{2})-(\d{2})([A-Z])$/;
    const match = formattedCode.match(pattern);

    if (!match) {
      return {
        valid: false,
        reason: 'Invalid format. Enter the 6-character key on your card (e.g. KNKT-P87-21S).'
      };
    }

    const [, tierPrefix, firstDigits, secondDigits, checkChar] = match;
    const serialDigits = `${firstDigits}${secondDigits}`;

    // Verify either in official batch list OR passes digit checksum
    const numericSum =
      Number(serialDigits[0]) +
      Number(serialDigits[1]) +
      Number(serialDigits[2]) +
      Number(serialDigits[3]);
    const expectedLetter = String.fromCharCode(65 + (numericSum % 26));
    const passesChecksum = VALID_BATCH_CODES.has(formattedCode) || checkChar === expectedLetter;

    if (!passesChecksum) {
      return {
        valid: false,
        reason: 'Unrecognized product key. Please double-check the characters on your packaging.'
      };
    }

    // Prevent duplicate activation of the same key
    const registry = getActivatedRegistry();
    if (registry[formattedCode]) {
      return {
        valid: false,
        reason: `This card (${formattedCode}) has already been activated and linked to an account.`
      };
    }

    return {
      valid: true,
      code: formattedCode,
      tierCode: tierPrefix,
      tierInfo: TIER_MAP[tierPrefix]
    };
  }

  /* ==========================================================================
     3. UI & STEP STATE UPDATES
     ========================================================================== */
  function setActiveStep(stepNumber) {
    stepItems.forEach((item) => {
      const s = Number(item.getAttribute('data-step'));
      item.classList.remove('active', 'done');
      if (s < stepNumber) item.classList.add('done');
      if (s === stepNumber) item.classList.add('active');
    });
  }

  function syncSessionBanner() {
    const user = getCurrentUser();
    if (!sessionPill || !sessionText) return;

    if (user && user.name) {
      sessionPill.classList.add('logged-in');
      sessionText.textContent = `Signed in as ${user.name}`;
      if (previewCardOwner) previewCardOwner.textContent = user.name;

      if (customHandleInput && user.handle && !customHandleInput.value) {
        customHandleInput.value = user.handle.replace(/^konekt\.ph\//, '');
      }
    } else {
      sessionPill.classList.remove('logged-in');
      sessionText.textContent = 'Guest Mode • Log in required to bind card';
      if (previewCardOwner) previewCardOwner.textContent = 'Your Name Here';
    }
  }

  function handleCodeTyping(e) {
    if (!codeInput) return;

    // Allow users to backspace cleanly past "KNKT" or trailing hyphen
    if (e && e.inputType === 'deleteContentBackward') {
      if (codeInput.value === 'KNKT') {
        codeInput.value = '';
      } else if (codeInput.value.endsWith('-')) {
        codeInput.value = codeInput.value.slice(0, -1);
      }
    }

    const sixKey = extractSixKeyPart(codeInput.value);
    const formatted = formatProductCode(sixKey);
    codeInput.value = formatted;

    if (previewCardSerial) {
      previewCardSerial.textContent = `KEY: ${formatted || 'KNKT-XXX-XXX'}`;
    }

    // Still typing (less than 6 key characters after KNKT-)
    if (sixKey.length < 6) {
      validatedProduct = null;
      codeWrapper.classList.remove('is-valid', 'is-invalid');
      codeStatusBadge.textContent = `${sixKey.length}/6`;
      codeFeedback.textContent = '';
      codeFeedback.className = 'code-feedback';
      handleSetupBox.hidden = true;
      previewCardTier.textContent = 'UNACTIVATED';
      setActiveStep(1);
      return;
    }

    // All 6 key characters entered -> run validation
    const result = validateProductCode(formatted);

    if (result.valid) {
      validatedProduct = result;
      codeWrapper.classList.remove('is-invalid');
      codeWrapper.classList.add('is-valid');
      codeStatusBadge.textContent = `${result.tierInfo.short} VERIFIED`;
      codeFeedback.textContent = `Authentic ${result.tierInfo.name} hardware detected! Ready to link.`;
      codeFeedback.className = 'code-feedback success';
      previewCardTier.textContent = result.tierInfo.short;

      handleSetupBox.hidden = false;
      setActiveStep(2);
    } else {
      validatedProduct = null;
      codeWrapper.classList.remove('is-valid');
      codeWrapper.classList.add('is-invalid');
      codeStatusBadge.textContent = 'INVALID';
      codeFeedback.textContent = result.reason;
      codeFeedback.className = 'code-feedback error';
      handleSetupBox.hidden = true;
      previewCardTier.textContent = 'UNACTIVATED';
      setActiveStep(1);
    }
  }

  /* ==========================================================================
     4. COMPLETE ACTIVATION SUBMISSION
     ========================================================================== */
  function completeActivation(e) {
    e.preventDefault();

    if (!validatedProduct) {
      handleCodeTyping();
      codeInput.focus();
      showNotification('Please enter a valid KNKT-XXX-XXX activation key.');
      return;
    }

    const user = getCurrentUser();

    if (!user) {
      const pendingCode = encodeURIComponent(validatedProduct.code);
      if (modalLoginLink) modalLoginLink.href = `auth.html?activate=${pendingCode}`;
      if (modalRegisterLink) modalRegisterLink.href = `auth.html?mode=register&activate=${pendingCode}`;

      if (authPromptModal) {
        authPromptModal.hidden = false;
        document.body.style.overflow = 'hidden';
      }
      showNotification('Please log in or create an account to finish activating your card.');
      return;
    }

    const rawHandle = (customHandleInput.value || user.handle || user.name)
      .toLowerCase()
      .replace(/^konekt\.ph\//, '')
      .replace(/[^a-z0-9._-]/g, '');

    const finalHandle = rawHandle || 'member';
    const fullUrl = `konekt.ph/${finalHandle}`;

    saveActivatedCode(validatedProduct.code, {
      owner: user.name,
      handle: fullUrl,
      tier: validatedProduct.tierInfo.name,
      activatedAt: new Date().toISOString()
    });

    const updatedUser = {
      ...user,
      handle: fullUrl,
      plan: `${validatedProduct.tierInfo.name} (Active)`,
      activatedCardCode: validatedProduct.code
    };
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updatedUser));

    if (nfcCard) nfcCard.classList.add('card-activated');
    if (previewCardOwner) previewCardOwner.textContent = user.name;
    if (previewCardTier) previewCardTier.textContent = `${validatedProduct.tierInfo.short} • LIVE`;
    if (previewChipStatus) previewChipStatus.textContent = 'ACTIVE';

    receiptCode.textContent = validatedProduct.code;
    receiptTier.textContent = validatedProduct.tierInfo.name;
    receiptOwner.textContent = user.name;
    receiptUrl.textContent = fullUrl;
    successMessageText.textContent = `Your ${validatedProduct.tierInfo.name} card is now bound to ${user.name} and live at ${fullUrl}.`;

    form.hidden = true;
    successBox.hidden = false;
    setActiveStep(3);

    window.dispatchEvent(new Event('storage'));
    showNotification('Card successfully activated!');
  }

  function resetForAnotherCard() {
    validatedProduct = null;
    form.reset();
    form.hidden = false;
    successBox.hidden = true;
    handleSetupBox.hidden = true;
    codeWrapper.classList.remove('is-valid', 'is-invalid');
    codeStatusBadge.textContent = '0/6';
    codeFeedback.textContent = '';
    if (nfcCard) nfcCard.classList.remove('card-activated');
    if (previewChipStatus) previewChipStatus.textContent = 'LOCKED';
    if (previewCardTier) previewCardTier.textContent = 'UNACTIVATED';
    if (previewCardSerial) previewCardSerial.textContent = 'KEY: KNKT-XXX-XXX';
    setActiveStep(1);
    syncSessionBanner();
    codeInput.focus();
  }

  /* ==========================================================================
     5. INITIALIZATION
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    if (!form || !codeInput) return;

    syncSessionBanner();

    codeInput.addEventListener('input', handleCodeTyping);
    form.addEventListener('submit', completeActivation);

    if (activateAnotherBtn) {
      activateAnotherBtn.addEventListener('click', resetForAnotherCard);
    }

    document.querySelectorAll('[data-sample-code]').forEach((chip) => {
      chip.addEventListener('click', () => {
        codeInput.value = chip.getAttribute('data-sample-code') || '';
        handleCodeTyping();
      });
    });

    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('code');
    if (urlCode) {
      codeInput.value = urlCode;
      handleCodeTyping();
    }

    const demoLoginBtn = document.getElementById('demoInstantLoginBtn');
    if (demoLoginBtn) {
      demoLoginBtn.addEventListener('click', () => {
        setTimeout(syncSessionBanner, 50);
      });
    }
  });
})();