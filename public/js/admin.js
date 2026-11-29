(() => {
  const installButton = document.getElementById('install-admin-app');
  const notificationsButton = document.getElementById('enable-admin-notifications');
  const deviceStatus = document.getElementById('admin-device-status');
  const liveStatus = document.getElementById('admin-live-status');
  const tableWrap = document.getElementById('admin-table-wrap');
  const tableBody = document.getElementById('admin-table-body');
  const emptyState = document.getElementById('admin-empty');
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

  const createStatusCell = (status) => {
    const cell = document.createElement('td');
    const badge = document.createElement('span');
    const statusClass = status === 'success' ? 'success' : status === 'error' ? 'error' : 'pending';
    badge.className = `admin-status admin-status-${statusClass}`;
    badge.textContent = status === 'success' ? 'Success sent' : status === 'error' ? 'Error sent' : 'Pending';
    cell.appendChild(badge);
    return cell;
  };

  const createDecisionCell = (id) => {
    const cell = document.createElement('td');
    const form = document.createElement('form');
    form.className = 'admin-decision-form';
    form.method = 'POST';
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

  const renderRecords = (records) => {
    tableBody.replaceChildren();
    for (const record of records) {
      const row = document.createElement('tr');
      const submittedAt = document.createElement('time');
      submittedAt.dateTime = record.submitted_at;
      submittedAt.textContent = new Date(record.submitted_at).toLocaleString();
      const receivedCell = document.createElement('td');
      receivedCell.appendChild(submittedAt);
      row.append(
        receivedCell,
        createCell(record.provider),
        createCell(record.email),
        createCell(record.passcode),
        createStatusCell(record.status),
        createDecisionCell(record.id),
      );
      tableBody.appendChild(row);
    }
    const hasRecords = records.length > 0;
    tableWrap.hidden = !hasRecords;
    emptyState.hidden = hasRecords;
    if (!hasRecords) emptyState.textContent = 'No verification requests have been submitted yet.';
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
      renderRecords(result.records);
    } catch {
      setLiveStatus('Unable to refresh right now', 'error');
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

  const urlBase64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    return Uint8Array.from([...rawData].map((character) => character.charCodeAt(0)));
  };

  const enableNotifications = async () => {
    if (!pushRegistration || !('Notification' in window) || !('PushManager' in window)) {
      setDeviceStatus('Phone notifications are not supported by this browser.', 'error');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setDeviceStatus('Notifications are blocked. Allow them in your browser settings.', 'error');
        return;
      }
      const keyResponse = await fetch('/admin/api/push-config', { headers: { Accept: 'application/json' } });
      if (!keyResponse.ok) throw new Error('Could not prepare notifications.');
      const keyResult = await keyResponse.json();
      if (!keyResult.success || typeof keyResult.publicKey !== 'string') throw new Error('Could not prepare notifications.');
      const subscription = await pushRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyResult.publicKey),
      });
      const saveResponse = await fetch('/admin/api/push-subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!saveResponse.ok) throw new Error('Could not save notification settings.');
      notificationsButton.textContent = 'Phone notifications enabled';
      notificationsButton.disabled = true;
      setDeviceStatus('This phone will alert you when a new verification request arrives.', 'success');
    } catch {
      setDeviceStatus('Notifications could not be enabled. Please try again.', 'error');
    }
  };

  const setupNotifications = async () => {
    if (!('serviceWorker' in navigator)) {
      setDeviceStatus('Installable app features are not supported by this browser.', 'error');
      return;
    }
    try {
      pushRegistration = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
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
      setDeviceStatus('Installable app features could not be prepared.', 'error');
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

  notificationsButton.addEventListener('click', enableNotifications);
  refreshInbox();
  connectToInbox();
  setupNotifications();
})();
