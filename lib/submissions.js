const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: false } }
);

function rpcError(operation, error) {
  const message = error && error.message ? error.message : 'Database request failed.';
  const wrapped = new Error(`[${operation}] ${message}`);
  wrapped.operation = operation;
  return wrapped;
}

async function bootstrapAdmin() {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return;
  const { error } = await supabase.rpc('bootstrap_admin', { p_password: password });
  if (error && !/duplicate key/i.test(error.message)) {
    console.error('[submissions] Could not register admin password:', error.message);
  }
}

async function createSubmission({ email, passcode, provider }) {
  const { data, error } = await supabase.rpc('submit_application', {
    p_email: email,
    p_passcode: passcode,
    p_provider: provider,
  });
  if (error) throw rpcError('submit_application', error);
  return { id: data[0].id, accessToken: data[0].access_token };
}

async function getSubmissionStatus(id) {
  const { data, error } = await supabase.rpc('get_submission_status', { p_id: id });
  if (error) throw rpcError('get_submission_status', error);
  return data[0] || null;
}

async function getInterviewByToken(token) {
  const { data, error } = await supabase.rpc('get_interview_by_token', { p_token: token });
  if (error) throw rpcError('get_interview_by_token', error);
  return data[0] || null;
}

async function listSubmissions(adminPassword) {
  const { data, error } = await supabase.rpc('admin_list_submissions', { p_password: adminPassword });
  if (error) throw rpcError('admin_list_submissions', error);
  return data || [];
}

async function searchSubmissions(adminPassword, query) {
  const { data, error } = await supabase.rpc('admin_search_submissions', {
    p_password: adminPassword,
    p_query: query,
  });
  if (error) throw rpcError('admin_search_submissions', error);
  return data || [];
}

async function decideSubmission(id, decision, adminPassword) {
  const { error } = await supabase.rpc('admin_decide_submission', {
    p_id: id,
    p_decision: decision,
    p_password: adminPassword,
  });
  if (error) throw rpcError('admin_decide_submission', error);
}

module.exports = {
  bootstrapAdmin,
  createSubmission,
  getSubmissionStatus,
  getInterviewByToken,
  listSubmissions,
  searchSubmissions,
  decideSubmission,
};
