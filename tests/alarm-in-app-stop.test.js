const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function loadAlarms(options = {}) {
  const calls = { stop: 0 };
  const plugin = options.plugin || {
    async isRinging() { return { ringing: true }; },
    async stopRinging() { calls.stop += 1; return { stopped: true }; }
  };
  global.SE = {
    platform: { isNative: () => !!options.native },
    native: { plugin: () => plugin },
    sounds: { stopAdhan() { calls.stop += 1; } }
  };
  delete require.cache[require.resolve("../www/js/alarms.js")];
  return { alarms: require("../www/js/alarms.js"), calls };
}

test("native alarm status is read from the foreground ringing service", async () => {
  const { alarms } = loadAlarms({ native: true });
  assert.deepEqual(await alarms.isRinging(), {
    ok: true, ringing: true, method: "native"
  });
});

test("native in-app stop calls the RingingAlarm plugin", async () => {
  const { alarms, calls } = loadAlarms({ native: true });
  assert.deepEqual(await alarms.stopRinging(), {
    ok: true, stopped: true, method: "native"
  });
  assert.equal(calls.stop, 1);
});

test("web stop falls back to stopping the JavaScript Adhan player", async () => {
  const { alarms, calls } = loadAlarms({ native: false });
  assert.deepEqual(await alarms.stopRinging(), {
    ok: true, stopped: true, method: "web"
  });
  assert.equal(calls.stop, 1);
});

test("native stop controls are connected to the home screen and service", () => {
  const root = path.join(__dirname, "..");
  const plugin = fs.readFileSync(path.join(root, "native/android/RingingAlarmPlugin.java"), "utf8");
  const service = fs.readFileSync(path.join(root, "native/android/AlarmRingingService.java"), "utf8");
  const home = fs.readFileSync(path.join(root, "www/js/home-dashboard-core.js"), "utf8");

  assert.match(plugin, /public void isRinging\(PluginCall call\)/);
  assert.match(plugin, /public void stopRinging\(PluginCall call\)/);
  assert.match(service, /public static volatile boolean isRinging/);
  assert.match(home, /id="home-stop-ringing"/);
  assert.match(home, /SE\.alarms\.stopRinging\(\)/);
});
