const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const nativeDir = path.join(__dirname, "..", "native", "android");
const service = fs.readFileSync(path.join(nativeDir, "AlarmRingingService.java"), "utf8");
const stopReceiver = fs.readFileSync(path.join(nativeDir, "AlarmStopReceiver.java"), "utf8");

test("ringing notification exposes a stop action handled by the native receiver", () => {
  assert.match(service, /new Intent\(this, AlarmStopReceiver\.class\)/);
  assert.match(service, /addAction\([\s\S]*?"توقف زنگ"/);
  assert.match(stopReceiver, /stopService\\(new Intent\\(c,\\s*AlarmRingingService\\.class\\)\\)/);
});

test("stopping the ringing service releases audio and removes its foreground notification", () => {
  assert.match(service, /private void stopSound\(\)/);
  assert.match(service, /if \(player != null\)[\s\S]*?player\.stop\(\)[\s\S]*?player\.release\(\)/);
  assert.match(service, /if \(ringtone != null\)[\s\S]*?ringtone\.stop\(\)/);
  assert.match(service, /stopForeground\(true\)/);
});
