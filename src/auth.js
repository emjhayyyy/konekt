(() => {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const authTabs = document.querySelector('.auth-tabs');
    const tabLogin = document.getElementById('tabLogin');
    const tabRegister = document.getElementById('tabRegister');
    const panelLogin = document.getElementById('panelLogin');
    const panelRegister = document.getElementById('panelRegister');
    const panelOtp = document.getElementById('panelOtp');

    const toastEl = document.getElementById('authToast');
    const toastTextEl = document.getElementById('authToastText');
    let toastTimer = null;

    // OTP state & cooldown timer
    let pendingOtp = { email: '', purpose: 'login' };
    let cooldownInterval = null;

    function showToast(message) {
      if (!toastEl || !toastTextEl) return;
      toastTextEl.textContent = message;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3400);
    }

    /* ----------------------------------------------------------------------
       1. TAB SWITCHER (LOGIN <-> REGISTER)
       ---------------------------------------------------------------------- */
    function switchMode(mode) {
      const isRegister = mode === 'register';

      if (panelOtp) {
        panelOtp.hidden = true;
        panelOtp.classList.remove('active');
      }
      if (authTabs) authTabs.hidden = false;

      tabLogin.classList.toggle('active', !isRegister);
      tabLogin.setAttribute('aria-selected', String(!isRegister));
      panelLogin.classList.toggle('active', !isRegister);
      panelLogin.hidden = isRegister;

      tabRegister.classList.toggle('active', isRegister);
      tabRegister.setAttribute('aria-selected', String(isRegister));
      panelRegister.classList.toggle('active', isRegister);
      panelRegister.hidden = !isRegister;
    }

    tabLogin.addEventListener('click', () => switchMode('login'));
    tabRegister.addEventListener('click', () => switchMode('register'));

    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'register') {
      switchMode('register');
    }

    /* ----------------------------------------------------------------------
       2. SHOW / HIDE PASSWORD & PASSWORD STRENGTH METER
       ---------------------------------------------------------------------- */
    document.querySelectorAll('.toggle-password').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.getAttribute('data-target'));
        if (!input) return;
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        btn.textContent = isPassword ? 'Hide' : 'Show';
      });
    });

    const regFirstName = document.getElementById('regFirstName');
    const regLastName = document.getElementById('regLastName');
    const regHandle = document.getElementById('regHandle');
    const regPassword = document.getElementById('regPassword');
    const strengthFill = document.getElementById('strengthFill');

    if (regPassword && strengthFill) {
      regPassword.addEventListener('input', () => {
        const val = regPassword.value;
        let score = 0;
        if (val.length >= 8) score += 30;
        if (/[A-Z]/.test(val)) score += 25;
        if (/[a-z]/.test(val)) score += 15;
        if (/[0-9]/.test(val)) score += 15;
        if (/[^A-Za-z0-9]/.test(val)) score += 15;

        strengthFill.style.width = `${Math.min(100, score)}%`;
        strengthFill.style.backgroundColor =
          score < 50 ? '#f87171' : score < 80 ? '#facc15' : '#D8F36A';
      });
    }

    /* ----------------------------------------------------------------------
       3. 6-DIGIT OTP BOX INPUT UX (AUTO-ADVANCE, BACKSPACE, PASTE, COOLDOWN)
       ---------------------------------------------------------------------- */
    const digitInputs = Array.from(document.querySelectorAll('.otp-digit-input'));
    const otpCombinedInput = document.getElementById('otpCodeInput');
    const resendOtpBtn = document.getElementById('resendOtpBtn');
    const backToAuthBtn = document.getElementById('backToAuthBtn');

    function syncCombinedOtp() {
      const code = digitInputs.map((el) => el.value.replace(/\D/g, '')).join('');
      if (otpCombinedInput) otpCombinedInput.value = code;
      return code;
    }

    function clearOtpBoxes() {
      digitInputs.forEach((el) => {
        el.value = '';
      });
      syncCombinedOtp();
      if (digitInputs[0]) digitInputs[0].focus();
    }

    digitInputs.forEach((input, idx) => {
      input.addEventListener('input', (e) => {
        const cleaned = e.target.value.replace(/\D/g, '');
        if (cleaned.length > 1) {
          // Handle autofill or multi-char input
          cleaned.slice(0, 6).split('').forEach((ch, offset) => {
            if (digitInputs[offset]) digitInputs[offset].value = ch;
          });
          syncCombinedOtp();
          const nextFocus = digitInputs[Math.min(cleaned.length, 5)];
          if (nextFocus) nextFocus.focus();
          return;
        }

        e.target.value = cleaned;
        syncCombinedOtp();
        if (cleaned && idx < digitInputs.length - 1) {
          digitInputs[idx + 1].focus();
        }
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !input.value && idx > 0) {
          digitInputs[idx - 1].focus();
          digitInputs[idx - 1].value = '';
          syncCombinedOtp();
        }
      });

      input.addEventListener('paste', (e) => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData)
          .getData('text')
          .replace(/\D/g, '')
          .slice(0, 6);
        if (!pasted) return;
        pasted.split('').forEach((ch, i) => {
          if (digitInputs[i]) digitInputs[i].value = ch;
        });
        syncCombinedOtp();
        const target = digitInputs[Math.min(pasted.length, 5)];
        if (target) target.focus();
      });
    });

    function startResendCooldown(seconds = 60) {
      if (!resendOtpBtn) return;
      clearInterval(cooldownInterval);
      let remaining = seconds;
      resendOtpBtn.disabled = true;
      resendOtpBtn.innerHTML = `Resend code in <span id="otpCooldownTimer">${remaining}</span>s`;

      cooldownInterval = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(cooldownInterval);
          resendOtpBtn.disabled = false;
          resendOtpBtn.textContent = 'Resend 6-digit code';
          return;
        }
        const span = document.getElementById('otpCooldownTimer');
        if (span) span.textContent = String(remaining);
      }, 1000);
    }

    function openOtpConfirmation(email, purpose) {
      pendingOtp = { email, purpose };

      if (authTabs) authTabs.hidden = true;
      panelLogin.classList.remove('active');
      panelLogin.hidden = true;
      panelRegister.classList.remove('active');
      panelRegister.hidden = true;

      if (panelOtp) {
        panelOtp.hidden = false;
        panelOtp.classList.add('active');
      }

      const badgeEl = document.getElementById('otpPurposeBadge');
      const titleEl = document.getElementById('otpPanelTitle');
      const targetEmailEl = document.getElementById('otpTargetEmail');

      if (badgeEl) {
        badgeEl.textContent =
          purpose === 'register' ? 'VERIFY NEW ACCOUNT' : '2-STEP SIGN-IN VERIFICATION';
      }
      if (titleEl) {
        titleEl.textContent =
          purpose === 'register' ? 'Confirm your email' : 'Confirm sign-in code';
      }
      if (targetEmailEl) targetEmailEl.textContent = email;

      clearOtpBoxes();
      startResendCooldown(60);
    }

    if (backToAuthBtn) {
      backToAuthBtn.addEventListener('click', () => {
        clearInterval(cooldownInterval);
        switchMode(pendingOtp.purpose === 'register' ? 'register' : 'login');
      });
    }

    /* ----------------------------------------------------------------------
       4. LOGIN FORM -> REQUESTS 6-DIGIT LOGIN OTP
       ---------------------------------------------------------------------- */
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = loginForm.querySelector('button[type="submit"]');
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (!email || !password) {
          showToast('Please enter both your email and password.');
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        try {
          const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password }),
          });
          const data = await res.json();

          if (!res.ok) {
            showToast(data.error || 'Invalid email or password.');
            return;
          }

          showToast(data.message || '6-digit verification code sent!');
          openOtpConfirmation(data.email || email, 'login');
        } catch {
          showToast('Network error. Please try again.');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    /* ----------------------------------------------------------------------
       5. REGISTER FORM -> CREATES ACCOUNT & REQUESTS 6-DIGIT REGISTER OTP
       ---------------------------------------------------------------------- */
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = registerForm.querySelector('button[type="submit"]');
        const firstName = regFirstName.value.trim();
        const lastName = regLastName.value.trim();
        const handle = regHandle ? regHandle.value.trim() : '';
        const email = document.getElementById('regEmail').value.trim();
        const password = regPassword.value;
        const agreed = document.getElementById('agreeTerms').checked;

        if (!firstName || !lastName || !email || password.length < 8) {
          showToast('Please complete all required fields.');
          return;
        }
        if (!agreed) {
          showToast('Please agree to the Terms & Privacy Policy.');
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        try {
          const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ firstName, lastName, handle, email, password }),
          });
          const data = await res.json();

          if (!res.ok) {
            showToast(data.error || 'Could not create account.');
            return;
          }

          showToast(data.message || 'Account created! Enter the 6-digit OTP sent to your email.');
          openOtpConfirmation(data.email || email, 'register');
        } catch {
          showToast('Network error. Please try again.');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    /* ----------------------------------------------------------------------
       6. VERIFY 6-DIGIT OTP FORM -> COMPLETES REGISTER OR LOGIN
       ---------------------------------------------------------------------- */
    const verifyOtpForm = document.getElementById('verifyOtpForm');
    if (verifyOtpForm) {
      verifyOtpForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const verifyBtn = document.getElementById('verifyOtpSubmitBtn');
        const otp = syncCombinedOtp();

        if (!/^\d{6}$/.test(otp)) {
          showToast('Please enter the full 6-digit verification code.');
          return;
        }

        if (verifyBtn) verifyBtn.disabled = true;
        try {
          const res = await fetch('/api/auth/verify-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              email: pendingOtp.email,
              purpose: pendingOtp.purpose,
              otp,
            }),
          });
          const data = await res.json();

          if (!res.ok) {
            showToast(data.error || 'Invalid or expired 6-digit code.');
            return;
          }

          clearInterval(cooldownInterval);
          if (data.token) localStorage.setItem('konekt_token', data.token);
          if (data.user) localStorage.setItem('konekt_user', JSON.stringify(data.user));

          showToast(
            pendingOtp.purpose === 'register'
              ? 'Email verified! Welcome to Konekt Cloud.'
              : 'Verified! Redirecting to your workspace...'
          );

          const pendingActivate = params.get('activate');
          const destination = pendingActivate
            ? `activate.html?code=${encodeURIComponent(pendingActivate)}`
            : data.user && data.user.role === 'admin'
              ? 'admin.html'
              : 'dashboard.html';

          setTimeout(() => {
            window.location.href = destination;
          }, 750);
        } catch {
          showToast('Network error while verifying OTP.');
        } finally {
          if (verifyBtn) verifyBtn.disabled = false;
        }
      });
    }

    /* ----------------------------------------------------------------------
       7. RESEND 6-DIGIT OTP HANDLER
       ---------------------------------------------------------------------- */
    if (resendOtpBtn) {
      resendOtpBtn.addEventListener('click', async () => {
        if (resendOtpBtn.disabled || !pendingOtp.email) return;
        resendOtpBtn.disabled = true;
        try {
          const res = await fetch('/api/auth/resend-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              email: pendingOtp.email,
              purpose: pendingOtp.purpose,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            showToast(data.error || 'Please wait before resending.');
            resendOtpBtn.disabled = false;
            return;
          }
          clearOtpBoxes();
          startResendCooldown(60);
          showToast(data.message || 'A new 6-digit code has been sent.');
        } catch {
          resendOtpBtn.disabled = false;
          showToast('Network error. Could not resend OTP.');
        }
      });
    }
  });
})();