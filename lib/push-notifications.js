const { createClient } = require('@supabase/supabase-js');
const webpush = require('web-push');

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: false } }
);

const configColumns = 'id, public_key, private_key, subject';

function pushError(operation, error) {
  const message = error && error.message ? error.message : 'Push notification request failed.';
  const wrapped = new Error(`[${operation}] ${message}`);
  wrapped.operation = operation;
  return wrapped;
}

async function getConfig() {
  const { data, error } = await supabase
    .from('admin_push_config')
    .select(configColumns)
    .eq('id', true)
    .maybeSingle();
  if (error) throw pushError('read_push_config', error);
  if (data) return data;

  const keys = webpush.generateVAPIDKeys();
  const { data: created, error: createError } = await supabase
    .from('admin_push_config')
    .insert({
      id: true,
      public_key: keys.publicKey,
      private_key: keys.privateKey,
      subject: 'mailto:notifications@crestfield.global',
    })
    .select(configColumns)
    .maybeSingle();
  if (!createError && created) return created;
  if (createError && !/duplicate key|already exists/i.test(createError.message)) {
    throw pushError('create_push_config', createError);
  }

  const { data: existing, error: readError } = await supabase
    .from('admin_push_config')
    .select(configColumns)
    .eq('id', true)
    .maybeSingle();
  if (readError || !existing) throw pushError('read_created_push_config', readError);
  return existing;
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

  const { error } = await supabase
    .from('admin_push_subscriptions')
    .upsert({
      ...validated,
      user_agent: typeof userAgent === 'string' ? userAgent.slice(0, 500) : null,
      last_seen_at: new Date().toISOString(),
    }, { onConflict: 'endpoint' });
  if (error) throw pushError('save_push_subscription', error);
}

async function removeSubscription(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return;
  const { error } = await supabase
    .from('admin_push_subscriptions')
    .delete()
    .eq('endpoint', endpoint);
  if (error) throw pushError('remove_push_subscription', error);
}

async function notifyNewSubmission({ email, provider }) {
  const config = await getConfig();
  webpush.setVapidDetails(config.subject, config.public_key, config.private_key);

  const { data: subscriptions, error } = await supabase
    .from('admin_push_subscriptions')
    .select('endpoint, p256dh, auth');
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
