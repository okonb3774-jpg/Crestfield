const fs = require('fs/promises');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const legacySettingsPath = path.join(__dirname, '..', 'data', 'db.json');
const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: false } }
);

function databaseError(operation, error) {
  const message = error && error.message ? error.message : 'Settings storage request failed.';
  const wrapped = new Error(`[${operation}] ${message}`);
  wrapped.operation = operation;
  return wrapped;
}

function toSettings(row) {
  return {
    siteTitle: row.site_title,
    heading: row.heading,
    description: row.description,
    countdownTarget: row.countdown_target,
    eventDate: row.event_date,
    eventTime: row.event_time,
    eventVenue: row.event_venue,
    buttonText: row.button_text,
  };
}

async function readStoredSettings() {
  const { data, error } = await supabase.rpc('get_site_settings');
  if (error) throw databaseError('read_site_settings', error);
  return data && data[0] ? toSettings(data[0]) : null;
}

async function saveStoredSettings(settings) {
  const { data, error } = await supabase.rpc('admin_save_site_settings', {
    p_site_title: settings.siteTitle,
    p_heading: settings.heading,
    p_description: settings.description,
    p_countdown_target: settings.countdownTarget,
    p_event_date: settings.eventDate,
    p_event_time: settings.eventTime,
    p_event_venue: settings.eventVenue,
    p_button_text: settings.buttonText,
    p_password: process.env.ADMIN_PASSWORD,
  });
  if (error) throw databaseError('save_site_settings', error);
  if (!data || !data[0]) throw databaseError('save_site_settings');
  return toSettings(data[0]);
}

async function readLegacySettings() {
  const contents = await fs.readFile(legacySettingsPath, 'utf8');
  return JSON.parse(contents);
}

async function getSettings() {
  try {
    const storedSettings = await readStoredSettings();
    if (storedSettings) return storedSettings;
    return saveStoredSettings(await readLegacySettings());
  } catch (error) {
    console.error('[db] Settings service unavailable; using local settings fallback:', error.message);
    return readLegacySettings();
  }
}

async function saveSettings(settings) {
  return saveStoredSettings(settings);
}

module.exports = { getSettings, saveSettings };
