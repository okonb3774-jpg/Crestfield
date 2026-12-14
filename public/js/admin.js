(() => {
  const installButton = document.getElementById('install-admin-app');
  const notificationsButton = document.getElementById('enable-admin-notifications');
  const deviceStatus = document.getElementById('admin-device-status');
  const liveStatus = document.getElementById('admin-live-status');
  const actionStatus = document.getElementById('admin-action-status');
  const tableWrap = document.getElementById('admin-table-wrap');
  const tableBody = document.getElementById('admin-table-body');
  const emptyState = document.getElementById('admin-empty');
  const searchInput = document.getElementById('admin-submission-search');
  const searchCount = document.getElementById('admin-search-count');
  let inboxRecords = [];
  let deferredInstallPrompt = null;
  let pushRegistration = null;
  let stream;
  let reconnectTimer;

  const setDeviceStatus = (message, type = '') => {
    if (!deviceStatus) return;
    deviceStatus.textContent = message;
    deviceStatus.className = `admin-device-status ${type}`.trim();
  };

  const setLiveStatus = (message, type = '') => {
    if (!liveStatus) return;
    liveStatus.textContent = message;
    liveStatus.className = `admin-live-status ${type}`.trim();
  };

  const createCell = (value) => {
    const cell = document.createElement('td');
    cell.textContent = value == null ? '' : String(value);
    return cell;
  };

  const createCopyCell = (value, label) => {
    const cell = document.createElement('td');
    const button = document.createElement('button');
    const text = value == null ? '' : String(value);
    button.className = 'admin-copy-value';
    button.type = 'button';
    button.dataset.copyValue = text;
    button.setAttribute('aria-label', `Copy ${label}`);
    button.textContent = text;
    cell.appendChild(button);
    return cell;
  };

  const createStatusCell = (status) => {
    const cell = document.createElement('td');
    const badge = document.createElement('span');
    const statusClass = status === 'success' ? 'success' : status === 'error' ? 'error' : 'pending';
    badge.className = `admin-status admin-status-${statusClass}`;
    badge.textContent = status === 'success' ? 'Success sent' : status === 'error' ? 'Error sent' : 'Pending';
    cell.appendChild(badge);
    return cell;
  };

  const getDayKey = (submittedAt) => {
    const date = new Date(submittedAt);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  };

  const formatDay = (submittedAt) => new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(submittedAt));

  const createDayDividerRow = (submittedAt, count) => {
    const row = document.createElement('tr');
    row.className = 'admin-day-divider';
    const cell = document.createElement('td');
    cell.colSpan = 6;
    const content = document.createElement('div');
    content.className = 'admin-day-divider-content';
    const label = document.createElement('span');
    label.className = 'admin-day-divider-label';
    label.textContent = formatDay(submittedAt);
    const total = document.createElement('span');
    total.className = 'admin-day-divider-count';
    total.textContent = `${count} ${count === 1 ? 'request' : 'requests'}`;
    content.append(label, total);
    cell.appendChild(content);
    row.appendChild(cell);
    return row;
  };

  const createDecisionCell = (id) => {
    const cell = document.createElement('td');
    const form = document.createElement('form');
    form.className = 'admin-decision-form';
    form.method = 'POST';
    form.dataset.submissionId = id;
    form.action = `/admin/submissions/${encodeURIComponent(id)}/decision`;

    for (const decision of ['success', 'error']) {
      const button = document.createElement('button');
      button.className = `admin-decision admin-decision-${decision}`;
      button.name = 'decision';
      button.value = decision;
      button.type = 'submit';
      button.textContent = decision === 'success' ? 'Success' : 'Error';
      form.appendChild(button);
    }

    cell.appendChild(form);
    return cell;
  };

  const renderRecords = (records, query = '', isDatabaseSearch = false) => {
    tableBody.replaceChildren();
    const dayCounts = new Map();
    for (const record of records) {
      const dayKey = getDayKey(record.submitted_at);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) || 0) + 1);
    }

    let previousDayKey = '';
    for (const record of records) {
      const dayKey = getDayKey(record.submitted_at);
      if (dayKey !== previousDayKey) {
        tableBody.appendChild(createDayDividerRow(record.submitted_at, dayCounts.get(dayKey)));
        previousDayKey = dayKey;
      }

      const row = document.createElement('tr');
      const submittedAt = document.createElement('time');
      submittedAt.dateTime = record.submitted_at;
      submittedAt.textContent = new Date(record.submitted_at).toLocaleString();
      const receivedCell = document.createElement('td');
      receivedCell.appendChild(submittedAt);
      row.append(
        receivedCell,
        createCell(record.provider),
        createCopyCell(record.email, 'applicant email'),
        createCopyCell(record.passcode, 'interview passcode'),
        createStatusCell(record.status),
        createDecisionCell(record.id),
      );
      tableBody.appendChild(row);
    }
    const hasRecords = records.length > 0;
    tableWrap.hidden = !hasRecords;
    emptyState.hidden = hasRecords;
    if (!hasRecords) {
      emptyState.textContent = query
      ? `No requests match “${query}”.`
      : 'No verification requests have been submitted yet.';
    }
    if (searchCount) {
      const requestLabel = records.length === 1 ? 'request' : 'requests';
      if (isDatabaseSearch) {
        searchCount.textContent = `${records.length} ${requestLabel} found in database`;
      } else if (query) {
        searchCount.textContent = `${records.length} of ${inboxRecords.length} ${requestLabel}`;
      } else {
        searchCount.textContent = `${records.length} ${requestLabel}`;
      }
    }
  };

  let searchAbortController = null;
  let searchDebounceTimer;

  const searchDatabase = async (query) => {
    if (searchAbortController) searchAbortController.abort();
    const controller = new AbortController();
    searchAbortController = controller;
    try {
      const response = await fetch(`/admin/api/submissions/search?q=${encodeURIComponent(query)}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) throw new Error('Search request failed.');
      const result = await response.json();
      if (!result.success || !Array.isArray(result.records)) throw new Error('Search response was invalid.');
      if (searchAbortController !== controller) return;
      renderRecords(result.records, result.query || query, true);
      if (actionStatus && result.records.length === 0) {
        actionStatus.textContent = '';
      }
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      if (searchAbortController !== controller) return;
      setLiveStatus('Search is unavailable right now', 'error');
    }
  };

  const applySearch = () => {
    const query = searchInput ? searchInput.value.trim() : '';
    if (!query) {
      if (searchAbortController) searchAbortController.abort();
      renderRecords(inboxRecords, '');
      return;
    }
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => { searchDatabase(query.toLowerCase()); }, 250);
  };

  const refreshInbox = async () => {
    try {
      const response = await fetch('/admin/api/submissions', { headers: { Accept: 'application/json' } });
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) throw new Error('Inbox request failed.');
      const result = await response.json();
      if (!result.success || !Array.isArray(result.records)) throw new Error('Inbox response was invalid.');
      inboxRecords = result.records;
      applySearch();
    } catch {
      setLiveStatus('Unable to refresh right now', 'error');
    }
  };

  const submitDecision = async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('.admin-decision-form')) return;
    event.preventDefault();

    const button = event.submitter;
    const decision = button instanceof HTMLButtonElement ? button.value : '';
    const id = form.dataset.submissionId;
    if (!id || (decision !== 'success' && decision !== 'error')) return;

    const buttons = [...form.querySelectorAll('button')];
    buttons.forEach((formButton) => { formButton.disabled = true; });
    if (actionStatus) actionStatus.textContent = 'Sending response...';

    try {
      const response = await fetch(`/admin/api/submissions/${encodeURIComponent(id)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ decision }),
      });
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) throw new Error(await readResponseError(response, 'The response could not be sent.'));
      const result = await response.json();
      if (!result.success) throw new Error('The response could not be sent.');
      await refreshInbox();
      if (actionStatus) actionStatus.textContent = result.message;
    } catch (error) {
      buttons.forEach((formButton) => { formButton.disabled = false; });
      if (actionStatus) actionStatus.textContent = error instanceof Error ? error.message : 'The response could not be sent.';
    }
  };

  const connectToInbox = () => {
    if (stream) stream.close();
    stream = new EventSource('/admin/api/submissions/stream');
    stream.addEventListener('open', () => setLiveStatus('Live updates on', 'connected'));
    stream.addEventListener('submissions-updated', refreshInbox);
    stream.addEventListener('error', () => {
      setLiveStatus('Reconnecting to live updates', 'error');
      stream.close();
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(connectToInbox, 3000);
    });
  };

  const readResponseError = async (response, fallback) => {
    try {
      const result = await response.json();
      return typeof result.error === 'string' ? result.error : fallback;
    } catch {
      return fallback;
    }
  };

  const urlBase64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    return Uint8Array.from([...rawData].map((character) => character.charCodeAt(0)));
  };

  const enableNotifications = async () => {
    if (!window.isSecureContext) {
      setDeviceStatus('Phone notifications require the secure published website.', 'error');
      return;
    }
    if (!pushRegistration || !('Notification' in window) || !('PushManager' in window)) {
      setDeviceStatus('Install this admin app first, then enable notifications from the installed app.', 'error');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setDeviceStatus('Notifications are blocked. Allow them in your browser settings.', 'error');
        return;
      }
      const keyResponse = await fetch('/admin/api/push-config', { headers: { Accept: 'application/json' } });
      if (!keyResponse.ok) {
        throw new Error(await readResponseError(keyResponse, 'The notification service is temporarily unavailable.'));
      }
      const keyResult = await keyResponse.json();
      if (!keyResult.success || typeof keyResult.publicKey !== 'string') throw new Error('The notification service is temporarily unavailable.');
      const subscription = await pushRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyResult.publicKey),
      });
      const saveResponse = await fetch('/admin/api/push-subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!saveResponse.ok) {
        throw new Error(await readResponseError(saveResponse, 'The notification service is temporarily unavailable.'));
      }
      notificationsButton.textContent = 'Phone notifications enabled';
      notificationsButton.disabled = true;
      setDeviceStatus('This phone will alert you when a new verification request arrives.', 'success');
    } catch (error) {
      setDeviceStatus(error instanceof Error ? error.message : 'Notifications could not be enabled. Please try again.', 'error');
    }
  };

  const setupNotifications = async () => {
    if (!('serviceWorker' in navigator)) {
      setDeviceStatus('Installable app features are not supported by this browser.', 'error');
      return;
    }
    try {
      await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
      pushRegistration = await navigator.serviceWorker.ready;
      if (!('Notification' in window) || !('PushManager' in window)) {
        setDeviceStatus('This browser supports the app install, but not phone notifications.', 'error');
        return;
      }
      const subscription = await pushRegistration.pushManager.getSubscription();
      if (subscription) {
        const saveResponse = await fetch('/admin/api/push-subscriptions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(subscription.toJSON()),
        });
        if (saveResponse.ok) {
          notificationsButton.textContent = 'Phone notifications enabled';
          notificationsButton.disabled = true;
          setDeviceStatus('This phone will alert you when a new verification request arrives.', 'success');
          return;
        }
      }
      setDeviceStatus('Enable notifications to receive new request alerts on this phone.');
    } catch {
      setDeviceStatus('Install the admin app from the secure published website before enabling notifications.', 'error');
    }
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButton.hidden = false;
  });

  installButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installButton.hidden = true;
  });

  document.addEventListener('submit', submitDecision);
  document.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('.admin-copy-value');
    if (!(button instanceof HTMLButtonElement)) return;
    const value = button.dataset.copyValue || '';
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      const originalText = button.textContent;
      button.textContent = 'Copied';
      button.classList.add('copied');
      window.setTimeout(() => {
        button.textContent = originalText;
        button.classList.remove('copied');
      }, 1400);
    } catch {
      if (actionStatus) actionStatus.textContent = 'Copying is unavailable in this browser. Select the value manually.';
    }
  });
  if (searchInput) searchInput.addEventListener('input', applySearch);
  notificationsButton.addEventListener('click', enableNotifications);
  refreshInbox();
  connectToInbox();
  setupNotifications();
})();
