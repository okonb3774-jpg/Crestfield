require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const path = require('path');
const helmet = require('helmet');

const db = require('./lib/db');
const submissions = require('./lib/submissions');
const adminStreams = require('./lib/admin-streams');
const pushNotifications = require('./lib/push-notifications');

submissions.bootstrapAdmin();

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_COOKIE = 'crestfield_admin';
const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
const adminSessionSecret = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const APPLICATION_PROVIDERS = new Set(['Outlook', 'Office 365', 'Yahoo Mail', 'AOL', 'Gmail', 'Other Mail']);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(express.json({ limit: '10kb' }));
app.use(helmet({ contentSecurityPolicy: false }));

function getAdminCookie(req) {
  const cookies = (req.headers.cookie || '').split(';');
  for (const cookie of cookies) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== ADMIN_COOKIE) continue;
    return decodeURIComponent(cookie.slice(separator + 1).trim());
  }
  return '';
}

function getPublicOrigin(req) {
  return `${req.protocol}://${req.get('host')}`;
}

function isAdminAuthenticated(req) {
  const [expiresText, signature, ...rest] = getAdminCookie(req).split('.');
  if (rest.length || !/^\d+$/.test(expiresText || '') || !signature) return false;

  const expiresAt = Number(expiresText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return false;

  const expected = crypto.createHmac('sha256', adminSessionSecret).update(expiresText).digest();
  const supplied = Buffer.from(signature, 'hex');
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

function setAdminCookie(req, res) {
  const expiresAt = String(Date.now() + ADMIN_SESSION_SECONDS * 1000);
  const signature = crypto.createHmac('sha256', adminSessionSecret).update(expiresAt).digest('hex');
  const secure = req.secure ? '; Secure' : '';
  res.set(
    'Set-Cookie',
    `${ADMIN_COOKIE}=${expiresAt}.${signature}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${ADMIN_SESSION_SECONDS}${secure}`
  );
}

function clearAdminCookie(req, res) {
  const secure = req.secure ? '; Secure' : '';
  res.set('Set-Cookie', `${ADMIN_COOKIE}=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0${secure}`);
}

async function renderAdmin(req, res, options) {
  const data = await db.getSettings();
  const authed = isAdminAuthenticated(req);
  let submissionPage = { records: [], loadError: false };
  if (authed) {
    try {
      submissionPage.records = await submissions.listSubmissions(process.env.ADMIN_PASSWORD);
    } catch (error) {
      console.error('[admin] Could not load submissions:', error.message);
      submissionPage.loadError = true;
    }
  }
  res.set('Cache-Control', 'no-store');
  res.render('admin', {
    data,
    publicOrigin: getPublicOrigin(req),
    authed,
    submissionPage,
    error: options && options.error,
    success: options && options.success,
  });
}

function matchesSecret(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string') return false;
  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  return candidateBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(candidateBuffer, expectedBuffer);
}

async function renderPage(req, res, view, extra) {
  const data = await db.getSettings();
  res.render(view, { data, publicOrigin: getPublicOrigin(req), ...extra });
}

app.get('/', (req, res, next) => renderPage(req, res, 'index').catch(next));
app.get('/highlights', (req, res, next) => renderPage(req, res, 'highlights').catch(next));

app.get('/admin', (req, res, next) => renderAdmin(req, res).catch(next));

app.get('/admin/api/submissions', async (req, res, next) => {
  if (!isAdminAuthenticated(req)) return res.status(401).json({ success: false, error: 'Admin session required.' });
  try {
    const records = await submissions.listSubmissions(process.env.ADMIN_PASSWORD);
    res.json({ success: true, records });
  } catch (error) {
    next(error);
  }
});

app.get('/admin/api/submissions/search', async (req, res, next) => {
  if (!isAdminAuthenticated(req)) return res.status(401).json({ success: false, error: 'Admin session required.' });
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > 200) {
    return res.status(400).json({ success: false, error: 'Enter an email or interview passcode to search.' });
  }
  try {
    const records = await submissions.searchSubmissions(process.env.ADMIN_PASSWORD, query);
    res.json({ success: true, records, query });
  } catch (error) {
    next(error);
  }
});

app.get('/admin/api/submissions/stream', (req, res) => {
  if (!isAdminAuthenticated(req)) return res.status(401).end();
  res.set({
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'Content-Type': 'text/event-stream',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  adminStreams.addStream(res);
});

app.get('/admin/api/push-config', async (req, res, next) => {
  if (!isAdminAuthenticated(req)) return res.status(401).json({ success: false, error: 'Admin session required.' });
  try {
    const publicKey = await pushNotifications.getPublicKey();
    res.json({ success: true, publicKey });
  } catch (error) {
    console.error('[push] Could not prepare notification service:', error.message);
    res.status(503).json({ success: false, error: 'The notification service is temporarily unavailable.' });
  }
});

app.post('/admin/api/push-subscriptions', async (req, res, next) => {
  if (!isAdminAuthenticated(req)) return res.status(401).json({ success: false, error: 'Admin session required.' });
  try {
    await pushNotifications.saveSubscription(req.body, req.get('user-agent'));
    res.status(201).json({ success: true });
  } catch (error) {
    if (error.message === 'Invalid push subscription.') {
      return res.status(400).json({ success: false, error: 'Invalid notification subscription.' });
    }
    console.error('[push] Could not save notification subscription:', error.message);
    res.status(503).json({ success: false, error: 'The notification service is temporarily unavailable.' });
  }
});

app.post('/api/applications', async (req, res, next) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const passcode = typeof req.body.passcode === 'string' ? req.body.passcode.trim() : '';
  const provider = typeof req.body.provider === 'string' ? req.body.provider.trim() : '';

  if (!APPLICATION_PROVIDERS.has(provider)) {
    return res.status(400).json({ success: false, error: 'Select a valid email provider.' });
  }
  if (email.length > 254 || !emailPattern.test(email)) {
    return res.status(400).json({ success: false, error: 'Enter a valid email address.' });
  }
  if (!passcode || passcode.length > 200) {
    return res.status(400).json({ success: false, error: 'Enter your interview passcode.' });
  }

  try {
    const record = await submissions.createSubmission({ email, passcode, provider });
    adminStreams.broadcast('submissions-updated');
    void pushNotifications.notifyNewSubmission({ email, provider }).catch((error) => {
      console.error('[push] Could not notify admin devices:', error.message);
    });
    res.status(201).json({
      success: true,
      id: record.id,
      message: 'Your details have been sent to the Crestfield Global admin team for verification.',
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/applications/:id', async (req, res, next) => {
  const id = req.params.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return res.status(400).json({ success: false, error: 'Invalid submission.' });
  }
  try {
    const record = await submissions.getSubmissionStatus(id);
    if (!record) return res.status(404).json({ success: false, error: 'Submission not found.' });

    if (record.status === 'success') {
      return res.json({ success: true, status: 'success', accessToken: record.access_token });
    }
    if (record.status === 'error') {
      return res.json({
        success: true,
        status: 'error',
        error: 'Your email or interview passcode is incorrect. Please check your details and try again.',
      });
    }
    res.json({ success: true, status: 'pending' });
  } catch (error) {
    next(error);
  }
});

app.post('/admin/login', (req, res, next) => {
  if (!process.env.ADMIN_PASSWORD) {
    res.status(503);
    return renderAdmin(req, res, { error: 'Admin access is not configured. Set ADMIN_PASSWORD in the server environment.' })
      .catch(next);
  }
  if (!matchesSecret(req.body.password, process.env.ADMIN_PASSWORD)) {
    res.status(401);
    return renderAdmin(req, res, { error: 'Incorrect password.' }).catch(next);
  }
  setAdminCookie(req, res);
  res.redirect(303, '/admin');
});

app.post('/admin/logout', (req, res) => {
  clearAdminCookie(req, res);
  res.redirect(303, '/admin');
});

app.post('/admin/api/submissions/:id/decision', async (req, res, next) => {
  if (!isAdminAuthenticated(req)) return res.status(401).json({ success: false, error: 'Admin session required.' });

  const id = req.params.id;
  const decision = req.body.decision;
  if (!/^[0-9a-f-]{36}$/i.test(id) || (decision !== 'success' && decision !== 'error')) {
    return res.status(400).json({ success: false, error: 'Invalid submission decision.' });
  }

  try {
    await submissions.decideSubmission(id, decision, process.env.ADMIN_PASSWORD);
    adminStreams.broadcast('submissions-updated');
    const message = decision === 'success'
      ? 'Success response sent. The applicant can now open their interview letter.'
      : 'Error response sent. The applicant will be asked to check their details.';
    res.json({ success: true, message });
  } catch (error) {
    next(error);
  }
});

app.post('/admin/submissions/:id/decision', async (req, res, next) => {
  if (!isAdminAuthenticated(req)) return res.redirect(303, '/admin');

  const id = req.params.id;
  const decision = req.body.decision;
  if (!/^[0-9a-f-]{36}$/i.test(id) || (decision !== 'success' && decision !== 'error')) {
    return renderAdmin(req, res, { error: 'Invalid submission decision.' }).catch(next);
  }

  try {
    await submissions.decideSubmission(id, decision, process.env.ADMIN_PASSWORD);
    adminStreams.broadcast('submissions-updated');
    const message = decision === 'success'
      ? 'Success response sent. That applicant can now open their interview letter.'
      : 'Error response sent. That applicant will be asked to check their details.';
    await renderAdmin(req, res, { success: message });
  } catch (error) {
    next(error);
  }
});

app.post('/admin/save', async (req, res, next) => {
  if (!isAdminAuthenticated(req)) return res.redirect(303, '/admin');

  const fields = {
    siteTitle: 120,
    heading: 160,
    description: 1500,
    countdownTarget: 40,
    eventDate: 100,
    eventTime: 100,
    eventVenue: 200,
    buttonText: 80,
  };
  const settings = {};

  for (const [field, maxLength] of Object.entries(fields)) {
    const value = req.body[field];
    if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
      return renderAdmin(req, res, { error: `Enter a valid value for ${field}.` }).catch(next);
    }
    settings[field] = value.trim();
  }

  if (!Number.isFinite(Date.parse(settings.countdownTarget))) {
    return renderAdmin(req, res, { error: 'Enter a valid countdown date and time.' }).catch(next);
  }

  try {
    await db.saveSettings(settings);
    await renderAdmin(req, res, { success: 'Changes saved. The main page now shows the updated details.' });
  } catch (error) {
    next(error);
  }
});

app.get('/interview', async (req, res, next) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  if (!/^[0-9a-f]{48}$/.test(token)) return res.redirect(303, '/highlights');

  try {
    const record = await submissions.getInterviewByToken(token);
    if (!record) return res.redirect(303, '/highlights');
    await renderPage(req, res, 'interview', { email: record.email, verificationId: record.id });
  } catch (error) {
    next(error);
  }
});

app.all(
  [
    '/api/submit',
    '/api/verify-code',
    '/api/telegram/webhook',
    '/api/telegram/status',
    '/api/status/:sessionId',
    '/api/session-state/:sessionId',
    '/api/session-clear/:sessionId',
    '/mailing',
    '/mailing/*',
  ],
  (req, res) => {
    res.status(410).json({ success: false, error: 'This endpoint has been retired.' });
  }
);

app.use((req, res, next) => {
  renderPage(req, res.status(404), 'index').catch(next);
});

app.use((error, req, res, next) => {
  console.error('[server] Request failed:', error.message);
  if (res.headersSent) return next(error);
  res.status(500).send('An unexpected server error occurred.');
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
