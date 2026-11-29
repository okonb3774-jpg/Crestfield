const { createClient } = require('@supabase/supabase-js');
const webpush = require('web-push');

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: false } }
);

function pushError(operation, error) {
  const message = error && error.message ? error.message : 'Push notification request failed.';
  const wrapped = new Error(`[${operation}] ${message}`);
  wrapped.operation = operation;
  return wrapped;
}

function getAdminPassword() {
  if (!process.env.ADMIN_PASSWORD) throw new Error('Admin password is not configured.');
  return process.env.ADMIN_PASSWORD;
}

async function readConfig(password) {
  const { data, error } = await supabase.rpc('admin_get_push_config', { p_password: password });
  if (error) throw pushError('read_push_config', error);
  return data && data[0] ? data[0] : null;
}

async function getConfig() {
  const password = getAdminPassword();
  const existing = await readConfig(password);
  if (existing) return existing;

  const keys = webpush.generateVAPIDKeys();
  const { error } = await supabase.rpc('admin_create_push_config', {
    p_public_key: keys.publicKey,
    p_private_key: keys.privateKey,
    p_subject: 'mailto:notifications@crestfield.global',
    p_password: password,
  });
  if (error) throw pushError('create_push_config', error);

  const created = await readConfig(password);
  if (!created) throw pushError('read_created_push_config');
  return created;
}

function validateSubscription(subscription) {
  if (!subscription || typeof subscription !== 'object') return null;
  if (typeof subscription.endpoint !== 'string' || subscription.endpoint.length > 2048) return null;
  try {
    if (new URL(subscription.endpoint).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  if (!subscription.keys || typeof subscription.keys.p256dh !== 'string' || typeof subscription.keys.auth !== 'string') {
    return null;
  }
  if (subscription.keys.p256dh.length > 512 || subscription.keys.auth.length > 512) return null;
  return {
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
  };
}

async function getPublicKey() {
  const config = await getConfig();
  return config.public_key;
}

async function saveSubscription(subscription, userAgent) {
  const validated = validateSubscription(subscription);
  if (!validated) throw new Error('Invalid push subscription.');

  const { error } = await supabase.rpc('admin_upsert_push_subscription', {
    p_endpoint: validated.endpoint,
    p_p256dh: validated.p256dh,
    p_auth: validated.auth,
    p_user_agent: typeof userAgent === 'string' ? userAgent.slice(0, 500) : null,
    p_password: getAdminPassword(),
  });
  if (error) throw pushError('save_push_subscription', error);
}

async function removeSubscription(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return;
  const { error } = await supabase.rpc('admin_delete_push_subscription', {
    p_endpoint: endpoint,
    p_password: getAdminPassword(),
  });
  if (error) throw pushError('remove_push_subscription', error);
}

async function notifyNewSubmission({ email, provider }) {
  const config = await getConfig();
  webpush.setVapidDetails(config.subject, config.public_key, config.private_key);

  const { data: subscriptions, error } = await supabase.rpc('admin_list_push_subscriptions', {
    p_password: getAdminPassword(),
  });
  if (error) throw pushError('list_push_subscriptions', error);

  const payload = JSON.stringify({
    title: 'New verification request',
    body: `${email} submitted through ${provider}. Open the admin inbox to review it.`,
    url: '/admin',
  });

  await Promise.allSettled((subscriptions || []).map(async (subscription) => {
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, payload);
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await removeSubscription(subscription.endpoint);
        return;
      }
      throw error;
    }
  }));
}

module.exports = {
  getPublicKey,
  saveSubscription,
  removeSubscription,
  notifyNewSubmission,
};
