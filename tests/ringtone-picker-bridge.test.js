const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const homeDashboard = fs.readFileSync(path.join(root, "www", "js", "home-dashboard-core.js"), "utf8");
const settingsUi = fs.readFileSync(path.join(root, "www", "js", "settings-ui.js"), "utf8");
const nativePicker = fs.readFileSync(path.join(root, "native", "android", "RingtonePickerPlugin.java"), "utf8");

test("Home and Settings call the method exported by the native phone ringtone picker", () => {
  assert.match(nativePicker, /public void pickPhoneRingtone\(PluginCall call\)/);
  assert.match(homeDashboard, /picker\.pickPhoneRingtone\(\)/);
  assert.match(settingsUi, /nativePlugin\.pickPhoneRingtone\(\)/);
  assert.doesNotMatch(homeDashboard, /pickNotificationRingtone/);
});
