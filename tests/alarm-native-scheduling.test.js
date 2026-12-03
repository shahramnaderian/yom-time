const test = require("node:test");
const assert = require("node:assert/strict");

function createHarness(options = {}) {
  const values = new Map([["homeNightNotificationIds", [101, 102]]]);
  const calls = { scheduled: [], cancelled: [] };
  const plugin = options.pluginAvailable === false ? null : {
    async cancel(payload) {
      calls.cancelled.push(payload);
      return { ok: true };
    },
    async schedule(payload) {
      calls.scheduled.push(payload);
      if (options.scheduleError) throw new Error("native schedule failed");
      return { count: payload.alarms.length };
    }
  };

  global.SE = {
    store: {
      prefs: {
        get(key, fallback) {
          return values.has(key) ? values.get(key) : fallback;
        },
        set(key, value) {
          values.set(key, value);
        }
      }
    },
    notify: {
      async ensurePermission() { return "granted"; },
      plugin() { return null; }
    },
    platform: { isNative: () => true },
    native: {
      plugin(name) {
        assert.equal(name, "RingingAlarm");
        return plugin;
      }
    }
  };

  delete require.cache[require.resolve("../www/js/alarms.js")];
  const alarms = require("../www/js/alarms.js");
  return { alarms, calls, values };
}

test("Android home alarms use the native exact-alarm service and selected ringtone mode", async () => {
  const { alarms, calls, values } = createHarness();
  const result = await alarms.scheduleHomeEvents([{
    key: "fajr",
    label: "نماز صبح",
    at: new Date(Date.now() + 60 * 60 * 1000),
    minutes: 5,
    sound: "custom-ringtone"
  }], "Berlin");

  assert.equal(result.ok, true);
  assert.equal(result.method, "native-exact-ringing");
  assert.equal(result.count, 1);
  assert.deepEqual(calls.cancelled, [{ ids: [101, 102] }]);
  assert.equal(calls.scheduled.length, 1);
  assert.equal(calls.scheduled[0].alarms[0].sound, "custom-ringtone");
  assert.deepEqual(values.get("homeNightNotificationIds"), [calls.scheduled[0].alarms[0].id]);
});

test("disabling every Android home alarm cancels the previous native schedule", async () => {
  const { alarms, calls, values } = createHarness();
  const result = await alarms.scheduleHomeEvents([], "Berlin");

  assert.equal(result.ok, true);
  assert.equal(result.count, 0);
  assert.deepEqual(calls.cancelled, [{ ids: [101, 102] }]);
  assert.equal(calls.scheduled.length, 0);
  assert.deepEqual(values.get("homeNightNotificationIds"), []);
});

test("native scheduling errors are returned instead of falling back to JavaScript timers", async () => {
  const { alarms, calls } = createHarness({ scheduleError: true });
  const result = await alarms.scheduleHomeEvents([{
    key: "dhuhr",
    label: "نماز ظهر",
    at: new Date(Date.now() + 60 * 60 * 1000),
    minutes: 5,
    sound: "adhan"
  }], "Berlin");

  assert.deepEqual(result, { ok: false, error: "native schedule failed" });
  assert.equal(calls.scheduled.length, 1);
});

test("Android alarms fail clearly when the native exact-alarm plugin is unavailable", async () => {
  const { alarms, calls } = createHarness({ pluginAvailable: false });
  const result = await alarms.scheduleHomeEvents([{
    key: "asr",
    label: "نماز عصر",
    at: new Date(Date.now() + 60 * 60 * 1000),
    minutes: 5,
    sound: "adhan"
  }], "Berlin");

  assert.deepEqual(result, { ok: false, reason: "native_notifications_unavailable" });
  assert.equal(calls.scheduled.length, 0);
});
