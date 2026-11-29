(function () {
  let provider = '';
  let busy = false;

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  async function submitApplication(email, passcode) {
    const response = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: provider, email: email, passcode: passcode })
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Your details could not be submitted. Please try again.');
    }
    return result;
  }

  async function pollForDecision(id, onSuccess, onError, delay) {
    try {
      const response = await fetch('/api/applications/' + id, { cache: 'no-store' });
      if (!response.ok) throw new Error('Poll failed');
      const result = await response.json();

      if (result.status === 'success') {
        window.location.href = '/interview?token=' + encodeURIComponent(result.accessToken);
        return;
      }
      if (result.status === 'error') {
        onError(result.error || 'Your email or passcode is incorrect. Please try again.');
        return;
      }
      setTimeout(pollForDecision, delay, id, onSuccess, onError, delay);
    } catch (error) {
      setTimeout(pollForDecision, 4000, id, onSuccess, onError, delay);
    }
  }

  /* ── Compact modal: Outlook, Office 365, Yahoo Mail, AOL, Other Mail ── */
  const compactModal = document.getElementById('application-modal');
  const compactForm = document.getElementById('application-lookup-form');

  if (compactModal && compactForm) {
    const compactProviderInput = document.getElementById('application-provider');
    const compactProviderLabel = document.getElementById('application-modal-provider');
    const compactEmailInput = document.getElementById('application-email');
    const compactPasscodeInput = document.getElementById('application-passcode');
    const compactStatus = document.getElementById('application-lookup-status');
    const compactSubmit = compactForm.querySelector('button[type="submit"]');
    const compactLogo = document.getElementById('application-modal-logo');

    function closeCompact() {
      compactModal.hidden = true;
      document.body.classList.remove('modal-open');
      compactStatus.textContent = '';
      busy = false;
    }

    document.querySelectorAll('[data-provider]').forEach(function (button) {
      button.addEventListener('click', function () {
        provider = button.dataset.provider;
        if (provider === 'Gmail') {
          openGmail();
          return;
        }
        compactProviderLabel.textContent = provider;
        compactProviderInput.value = provider;
        const sourceLogo = button.querySelector('.provider-logo svg');
        compactLogo.innerHTML = '';
        if (sourceLogo) compactLogo.appendChild(sourceLogo.cloneNode(true));
        compactModal.hidden = false;
        document.body.classList.add('modal-open');
        compactEmailInput.focus();
      });
    });

    document.getElementById('application-modal-close').addEventListener('click', closeCompact);
    document.getElementById('application-modal-cancel').addEventListener('click', closeCompact);
    compactModal.addEventListener('click', function (event) {
      if (event.target === compactModal) closeCompact();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !compactModal.hidden && !busy) closeCompact();
    });

    compactForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      const email = compactEmailInput.value.trim();
      const passcode = compactPasscodeInput.value;

      if (!email || !emailPattern.test(email)) {
        compactStatus.textContent = 'Enter a valid email address.';
        return;
      }
      if (!passcode) {
        compactStatus.textContent = 'Enter your interview passcode to continue.';
        return;
      }

      busy = true;
      compactStatus.textContent = 'Submitting your details for verification...';
      compactSubmit.disabled = true;

      try {
        const result = await submitApplication(email, passcode);
        compactStatus.textContent = 'Your details have been submitted. The admin team is verifying them, please wait...';
        pollForDecision(result.id, function () {}, function (message) {
          compactStatus.textContent = message;
          compactSubmit.disabled = false;
          busy = false;
        }, 2500);
      } catch (error) {
        compactStatus.textContent = error.message;
        compactSubmit.disabled = false;
        busy = false;
      }
    });
  }

  /* ── Full-screen Gmail modal ── */
  const gmailModal = document.getElementById('gmail-modal');

  function openGmail() {
    if (!gmailModal) return;
    gmailModal.hidden = false;
    document.body.classList.add('modal-open');
    showStep('email');
  }

  if (gmailModal) {
    const stepEmail = document.getElementById('application-step-email');
    const stepPasscode = document.getElementById('application-step-passcode');
    const spinner = document.getElementById('application-modal-spinner');
    const spinnerText = document.getElementById('application-modal-spinner-text');
    const gmailProviderLabel = document.getElementById('gmail-modal-provider');
    const gmailProviderLabel2 = document.getElementById('gmail-modal-provider-2');
    const emailChip = document.getElementById('gmail-email-chip');
    const gmailEmailInput = document.getElementById('gmail-email');
    const gmailPasscodeInput = document.getElementById('gmail-passcode');
    const gmailStatusEmail = document.getElementById('gmail-status-email');
    const gmailStatus = document.getElementById('gmail-status');

    function show(element) {
      element.hidden = false;
    }
    function hide(element) {
      element.hidden = true;
    }

    function showSpinner(message) {
      spinnerText.textContent = message;
      show(spinner);
      hide(stepEmail);
      hide(stepPasscode);
    }

    function showStep(step) {
      hide(spinner);
      if (step === 'email') {
        show(stepEmail);
        hide(stepPasscode);
        gmailEmailInput.focus();
      } else {
        hide(stepEmail);
        show(stepPasscode);
        gmailPasscodeInput.focus();
      }
    }

    function resetGmail() {
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      busy = false;
      stepEmail.reset();
      stepPasscode.reset();
      gmailStatus.textContent = '';
      gmailStatusEmail.textContent = '';
      showStep('email');
    }

    function closeGmail() {
      gmailModal.hidden = true;
      document.body.classList.remove('modal-open');
      resetGmail();
    }

    let pollTimer = null;

    document.getElementById('gmail-modal-close').addEventListener('click', closeGmail);
    document.getElementById('gmail-modal-cancel').addEventListener('click', closeGmail);
    gmailModal.addEventListener('click', function (event) {
      if (event.target === gmailModal) closeGmail();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !gmailModal.hidden && !busy) closeGmail();
    });

    stepEmail.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      const email = gmailEmailInput.value.trim();
      if (!email || !emailPattern.test(email)) {
        gmailStatusEmail.textContent = 'Enter a valid email address to continue.';
        return;
      }
      busy = true;
      gmailStatusEmail.textContent = '';
      emailChip.textContent = email;
      showSpinner('Checking your email...');
      await sleep(1600);
      busy = false;
      showStep('passcode');
    });

    document.getElementById('gmail-modal-back').addEventListener('click', function () {
      gmailStatus.textContent = '';
      showStep('email');
    });

    stepPasscode.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      const passcode = gmailPasscodeInput.value;
      if (!passcode) {
        gmailStatus.textContent = 'Enter your interview passcode to continue.';
        return;
      }
      busy = true;
      gmailStatus.textContent = '';
      gmailPasscodeInput.readOnly = true;
      showSpinner('Verifying your details...');
      try {
        const result = await submitApplication(gmailEmailInput.value.trim(), passcode);
        showSpinner('Your details have been submitted. The admin team is verifying them, please wait...');
        pollTimer = setTimeout(pollForDecision, 2500, result.id, function () {}, function (message) {
          showStep('passcode');
          gmailStatus.textContent = message;
        }, 2500);
      } catch (error) {
        showStep('passcode');
        gmailStatus.textContent = error.message;
      } finally {
        gmailPasscodeInput.readOnly = false;
        busy = false;
      }
    });
  }
})();
