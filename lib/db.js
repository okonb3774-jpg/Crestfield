const fs = require('fs/promises');
const path = require('path');

const settingsPath = path.join(__dirname, '..', 'data', 'db.json');

async function getSettings() {
  const contents = await fs.readFile(settingsPath, 'utf8');
  return JSON.parse(contents);
}

async function saveSettings(settings) {
  const temporaryPath = `${settingsPath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temporaryPath, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
  await fs.rename(temporaryPath, settingsPath);
  return settings;
}

module.exports = { getSettings, saveSettings };
