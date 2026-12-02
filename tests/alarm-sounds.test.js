const test = require("node:test");
const assert = require("node:assert/strict");

const values = {};
global.SE = {
  store: {
    prefs: {
      get(key, fallback) { return Object.hasOwn(values, key) ? values[key] : fallback; },
      set(key, value) { values[key] = value; }
    }
  }
};
const sounds = require("../www/js/sounds.js");

test("only Adhan and a phone-call ringtone can be selected", () => {
  assert.deepEqual(sounds.SOUND_OPTIONS.map(option => option.id), ["adhan", "custom-ringtone"]);
  assert.equal(sounds.setSoundPref("custom-ringtone"), true);
  assert.equal(sounds.getSoundPref(), "custom-ringtone");
  assert.equal(sounds.setSoundPref("notification-bell"), false);
});

test("phone ringtone uses the native phone-ringtone channel without an SMS sound", () => {
  values.customRingtoneChannelId = "prayer-user-sound-test";
  sounds.setSoundPref("custom-ringtone");
  assert.equal(sounds.soundForNotification("dhuhr"), undefined);
  assert.equal(sounds.channelForNotification("dhuhr"), "prayer-user-sound-test");
});

test("Adhan is used for both Fajr and other prayers", () => {
  sounds.setSoundPref("adhan");
  assert.equal(sounds.soundForNotification("fajr"), "adhan_fajr.mp3");
  assert.equal(sounds.soundForNotification("dhuhr"), "adhan.mp3");
  assert.equal(sounds.channelForNotification("dhuhr"), "prayer-adhan-v2");
  assert.equal(sounds.setSoundPref("unknown-tone"), false);
});

test("legacy system ringtone preference migrates to phone ringtone", () => {
  values.alarmSound = "system";
  assert.equal(sounds.getSoundPref(), "custom-ringtone");
});
