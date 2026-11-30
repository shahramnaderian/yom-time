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

test("only the three requested alarm sound options are selectable", () => {
  assert.deepEqual(sounds.SOUND_OPTIONS.map(option => option.id), [
    "adhan", "happy-chime", "notification-bell", "cheerful-piano", "system"
  ]);
  assert.equal(sounds.TONES["cheerful-piano"].file, "alarm_cheerful_piano.wav");
  assert.equal(sounds.TONES["cheerful-piano"].channel, "prayer-cheerful-piano-v5");
  assert.equal(sounds.TONES["cheerful-piano"].notes.length, 10);
  assert.equal(sounds.TONES["happy-chime"].file, "alarm_chime.wav");
  assert.equal(sounds.TONES["notification-bell"].file, "alarm_notification_bell.wav");
});

test("selected cheerful piano maps to its bundled Android notification sound and refreshed channel", () => {
  assert.equal(sounds.setSoundPref("cheerful-piano"), true);
  assert.equal(sounds.soundForNotification("dhuhr"), "alarm_cheerful_piano.wav");
  assert.equal(sounds.channelForNotification("dhuhr"), "prayer-cheerful-piano-v5");
});

test("phone ringtone uses the native ringtone channel instead of notification default", () => {
  values.customRingtoneChannelId = "prayer-user-sound-test";
  sounds.setSoundPref("system");
  assert.equal(sounds.soundForNotification("dhuhr"), undefined);
  assert.equal(sounds.channelForNotification("dhuhr"), "prayer-user-sound-test");
});

test("adhan and legacy silent preferences retain expected behavior", () => {
  sounds.setSoundPref("adhan");
  assert.equal(sounds.soundForNotification("fajr"), "adhan_fajr.mp3");
  assert.equal(sounds.soundForNotification("dhuhr"), "adhan.mp3");
  values.alarmSound = "silent";
  assert.equal(sounds.soundForNotification("dhuhr"), null);
  assert.equal(sounds.channelForNotification("dhuhr"), "prayer-silent");
  assert.equal(sounds.setSoundPref("unknown-tone"), false);
});
