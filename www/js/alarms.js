(function(g) {
  "use strict";
  const SE = g.SE = g.SE || {};

  const ALARM_TYPES = [
    { key: "fajr",       labelFa: "نماز صبح",     labelEn: "Fajr",         col: 2 },
    { key: "sunrise",    labelFa: "طلوع خورشید",  labelEn: "Sunrise",      col: 3 },
    { key: "dhuhr",      labelFa: "نماز ظهر",     labelEn: "Dhuhr",        col: 4 },
    { key: "asr",        labelFa: "نماز عصر",     labelEn: "Asr",          col: 5 },
    { key: "maghrib",    labelFa: "نماز مغرب",    labelEn: "Maghrib",      col: 6 },
    { key: "isha",       labelFa: "نماز عشا",     labelEn: "Isha",         col: 8 },
    { key: "night1",     labelFa: "یک‌سوم شب",    labelEn: "1/3 of night", col: 9 },
    { key: "night2",     labelFa: "دو‌سوم شب",    labelEn: "2/3 of night", col: 10 }
  ];

  const DEFAULT_ENABLED = {
    fajr: true, sunrise: false, dhuhr: true, asr: true,
    maghrib: true, isha: true, night1: true, night2: true
  };

  function getEnabled() {
    const prefs = SE.store && SE.store.prefs;
    const home = prefs ? prefs.get("homeEventAlarms", null) : null;
    const legacy = prefs ? prefs.get("alarms", DEFAULT_ENABLED) : DEFAULT_ENABLED;
    const result = {};
    ALARM_TYPES.forEach(type => {
      result[type.key] = home && home[type.key] && typeof home[type.key].enabled === "boolean"
        ? home[type.key].enabled : !!legacy[type.key];
    });
    return result;
  }

  // Monthly prayer notifications use the same per-event lead time selected
  // on the Home screen. Keep every scheduled lead within the 1–60 minute UI range.
  function getEventLeadMinutes(key) {
    const prefs = SE.store && SE.store.prefs;
    const map = prefs ? (prefs.get("homeEventAlarms", {}) || {}) : {};
    const configured = map[key] && map[key].minutes;
    const minutes = Number(configured);
    return Number.isFinite(minutes)
      ? Math.max(1, Math.min(60, Math.round(minutes)))
      : 5;
  }

  function getEventSound(key) {
    const prefs = SE.store && SE.store.prefs;
    const map = prefs ? (prefs.get("homeEventAlarms", {}) || {}) : {};
    const configured = map[key] && map[key].sound;
    if (configured) return configured;
    return "adhan";
  }

  function notificationSoundForEvent(key) {
    const mode = getEventSound(key);
    const sounds = SE.sounds || {};
    const tone = sounds.TONES && sounds.TONES[mode];
    if (mode === "adhan") {
      return {
        sound: key === "fajr" ? "adhan_fajr.mp3" : "adhan.mp3",
        channelId: key === "fajr" ? "prayer-adhan-fajr-v2" : "prayer-adhan-v2"
      };
    }
    if (tone) return { sound: tone.file, channelId: tone.channel };
    if (mode === "silent") return { sound: null, channelId: "prayer-silent" };
    if (mode === "custom-ringtone" || mode === "system") return {
      sound: undefined,
      channelId: prefsChannel("customRingtoneChannelId", "prayer-ringtone-v3")
    };
    return { sound: "adhan.mp3", channelId: key === "fajr" ? "prayer-adhan-fajr-v2" : "prayer-adhan-v2" };
  }

  function prefsChannel(key, fallback) {
    try { return SE.store && SE.store.prefs ? SE.store.prefs.get(key, fallback) : fallback; }
    catch (_) { return fallback; }
  }

  function setEnabled(map) {
    const prefs = SE.store && SE.store.prefs;
    if (!prefs) return;
    const current = prefs.get("homeEventAlarms", {}) || {};
    const legacy = prefs.get("alarms", DEFAULT_ENABLED) || DEFAULT_ENABLED;
    ALARM_TYPES.forEach(type => {
      current[type.key] = Object.assign({ minutes: 5, sound: "adhan" }, current[type.key] || {}, {
        enabled: Object.prototype.hasOwnProperty.call(map, type.key) ? !!map[type.key] : !!legacy[type.key]
      });
    });
    prefs.set("homeEventAlarms", current);
    prefs.set("alarms", Object.assign({}, legacy, map));
    if (typeof SE.homeAlarmScheduler === "function") {
      Promise.resolve(SE.homeAlarmScheduler()).catch(error => console.error("[YomTime] Alarm reschedule failed", error));
    }
  }

  function toggle(key, on) {
    const m = getEnabled();
    m[key] = !!on;
    setEnabled(m);
    return m;
  }

  function dateParts(date, timeZone) {
    if (timeZone) {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone, calendar: "gregory", numberingSystem: "latn",
        year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(date);
      const value = type => Number(parts.find(part => part.type === type).value);
      return { year: value("year"), month: value("month"), day: value("day") };
    }
    return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
  }

  function timeToDate(hhmm, baseDate, rollPast, timeZone) {
    if (!hhmm || typeof hhmm !== "string") return null;
    const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
    if (!match) return null;
    const h = Number(match[1]), m = Number(match[2]);
    if (h > 23 || m > 59) return null;
    const reference = baseDate || new Date();
    let day = baseDate
      ? { year: baseDate.getUTCFullYear(), month: baseDate.getUTCMonth() + 1, day: baseDate.getUTCDate() }
      : dateParts(reference, timeZone);
    const toInstant = value => {
      if (timeZone) {
        if (SE.sabtReminder && SE.sabtReminder.localDateTimeToTimestamp) {
          return new Date(SE.sabtReminder.localDateTimeToTimestamp(value.year, value.month, value.day, h, m, timeZone));
        }
        // Convert a wall-clock time in the selected timezone to an instant.
        // The targetDate supplied by the month scheduler is UTC date-only;
        // using the device's local constructor here would shift prayer times
        // whenever device and prayer-place timezones differ.
        const desired = Date.UTC(value.year, value.month - 1, value.day, h, m, 0, 0);
        let guess = desired;
        for (let i = 0; i < 3; i++) {
          const parts = new Intl.DateTimeFormat("en-US", {
            timeZone, calendar: "gregory", numberingSystem: "latn",
            year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
          }).formatToParts(new Date(guess));
          const get = type => Number(parts.find(part => part.type === type).value);
          const represented = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
          guess += desired - represented;
        }
        return new Date(guess);
      }
      return new Date(value.year, value.month - 1, value.day, h, m, 0, 0);
    };
    let instant = toInstant(day);
    if (instant.getTime() <= Date.now() - 60000) {
      if (!rollPast) return null;
      const next = new Date(Date.UTC(day.year, day.month - 1, day.day + 1));
      day = { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
      instant = toInstant(day);
    }
    return instant;
  }

  function buildNotifications(row, placeName, lang, dayNumber, targetDate, timeZone) {
    const enabled = getEnabled();
    const now = new Date();
    const list = [];
    const isFa = lang !== "en";
    const dayNum = dayNumber != null ? dayNumber : (Array.isArray(row) ? row[0] : null);
    const dayLabel = dayNum != null ? (isFa ? "روز " + dayNum : "Day " + dayNum) : "";

    ALARM_TYPES.forEach((t) => {
      if (!enabled[t.key]) return;
      const timeStr = row[t.col];
      if (!timeStr || timeStr === "—" || timeStr === null) return;
      const when = timeToDate(String(timeStr), targetDate, !targetDate, timeZone);
      if (!when) return;

      // Use the same per-event 1–60 minute lead time configured on Home.
      const leadMinutes = getEventLeadMinutes(t.key);
      const alarmAt = new Date(when.getTime() - leadMinutes * 60000);
      if (alarmAt.getTime() <= Date.now()) return;

      const title = isFa ? t.labelFa : t.labelEn;
      const body = isFa
        ? (placeName || "موقعیت شما") + (dayLabel ? " · " + dayLabel : "") + " · " + timeStr + " · " + leadMinutes + " دقیقه قبل"
        : (placeName || "Your location") + (dayLabel ? " · " + dayLabel : "") + " · " + timeStr + " · " + leadMinutes + " min before";

      const dayKey = when.toISOString().slice(0, 10).replace(/-/g, "");
      const id = Math.abs((t.key + dayKey).split("").reduce((a, c) => ((a << 5) - a) + c.charCodeAt(0), 0)) % 2000000000;

      const eventSound = notificationSoundForEvent(t.key);
      const sound = eventSound.sound;
      const channelId = eventSound.channelId;

      list.push({
        id, title, body,
        schedule: { at: alarmAt, allowWhileIdle: true },
        extra: { type: t.key, time: timeStr, place: placeName, dayNumber: dayNum, leadMinutes },
        sound: sound,
        channelId: channelId,
        smallIcon: "ic_stat_icon",
        actionTypeId: "OPEN_APP"
      });
    });
    return list;
  }

  async function scheduleForMonth(rows, placeName, lang, opts) {
    opts = opts || {};
    const p = SE.notify && SE.notify.plugin ? SE.notify.plugin() : null;
    const isNative = SE.platform && SE.platform.isNative && SE.platform.isNative();

    const notifications = [];
    (rows || []).forEach((row) => {
      const dayNumber = Array.isArray(row) ? row[0] : null;
      let targetDate = null;
      if (opts.year != null && opts.month != null && dayNumber != null) {
        let gDate = null;
        if ((opts.calendar || "j") === "j" && SE.jalali && SE.jalali.jalaliToGregorian) {
          gDate = SE.jalali.jalaliToGregorian(opts.year, opts.month, dayNumber);
        } else {
          gDate = { year: opts.year, month: opts.month, day: dayNumber };
        }
        if (gDate) targetDate = new Date(Date.UTC(gDate.year, gDate.month - 1, gDate.day, 0, 0, 0, 0));
      }
      notifications.push(...buildNotifications(row, placeName, lang, dayNumber, targetDate, opts.timeZone || null));
    });

    const prefs = SE.store && SE.store.prefs;
    const previous = prefs ? prefs.get("prayerNotificationIds", []) : [];
    if (!notifications.length) {
      try {
        if (isNative && p && p.cancel && previous.length) await p.cancel({ notifications: previous.map(id => ({ id })) });
        if (prefs) prefs.set("prayerNotificationIds", []);
        return { ok: true, count: 0 };
      } catch (e) {
        return { ok: false, error: String(e.message || e) };
      }
    }

    try {
      if (!isNative && SE.notify && SE.notify.ensurePermission) {
        const status = await SE.notify.ensurePermission();
        if (status !== "granted") return { ok: false, reason: status || "permission_required" };
      }
      if (isNative) {
        if (!p || typeof p.schedule !== "function") return { ok: false, reason: "native_notifications_unavailable" };
        if (SE.notify && SE.notify.ensurePermission) {
          const status = await SE.notify.ensurePermission();
          if (status !== "granted") return { ok: false, reason: status || "permission_required" };
        }
        await p.schedule({ notifications });
        if (previous.length && p.cancel) {
          const keep = new Set(notifications.map(n => n.id));
          const obsolete = previous.filter(id => !keep.has(id));
          if (obsolete.length) await p.cancel({ notifications: obsolete.map(id => ({ id })) });
        }
        if (prefs) prefs.set("prayerNotificationIds", notifications.map(n => n.id));
        return { ok: true, count: notifications.length, method: "native" };
      }

      let scheduled = 0;
      for (const n of notifications) {
        const delay = n.schedule.at.getTime() - Date.now();
        if (delay > 0 && delay < 24 * 60 * 60 * 1000) {
          setTimeout(() => {
            if (SE.notify && SE.notify.show) SE.notify.show(n.title, n.body, n.extra && n.extra.type, true);
            if (SE.sounds && SE.sounds.onAlarmFire) SE.sounds.onAlarmFire(n.extra && n.extra.type, n.title, n.body);
          }, delay);
          scheduled++;
        }
      }
      return { ok: true, count: scheduled, method: "web" };
    } catch (e) {
      return { ok: false, error: String(e.message || e) };
    }
  }

  async function scheduleForDay(row, placeName, lang, opts) {
    opts = opts || {};
    return scheduleForMonth([row], placeName, lang, opts);
  }

  function getLeadMinutes(value) {
    const minutes = Number(value);
    return Number.isFinite(minutes) ? Math.max(1, Math.min(60, Math.round(minutes))) : 5;
  }

  async function scheduleHomeEvents(events, placeName) {
    const p = SE.notify && SE.notify.plugin ? SE.notify.plugin() : null;
    const native = SE.platform && SE.platform.isNative && SE.platform.isNative();
    const prefs = SE.store && SE.store.prefs;
    const previous = prefs ? prefs.get("homeNightNotificationIds", []) : [];
    const now = Date.now();
    const notifications = (events || []).filter(e => e.at instanceof Date && Number.isFinite(e.at.getTime()) && e.at.getTime() - getLeadMinutes(e.minutes) * 60000 > now).map(e => {
      const lead = getLeadMinutes(e.minutes);
      const when = new Date(e.at.getTime() - lead * 60000);
      const dayKey = when.toISOString().slice(0,10).replace(/-/g,"");
      const id = Math.abs((e.key + dayKey + "home").split("").reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)) % 2000000000;
      const allowed = ["adhan", "soft-ping", "happy-chime", "notification-bell", "cheerful-piano", "custom-ringtone", "system"];
      const soundMode = allowed.includes(e.sound) ? e.sound : "adhan";
      const tones = SE.sounds && SE.sounds.TONES || {};
      const tone = tones[soundMode];
      const channelId = soundMode === "adhan" ? "home-event-adhan-v2"
        : (soundMode === "custom-ringtone" || soundMode === "system") ? prefsChannel("customRingtoneChannelId", "prayer-ringtone-v3")
        : (tone && tone.channel) || "home-event-adhan-v2";
      const sound = soundMode === "adhan" ? "adhan.mp3" : (soundMode === "custom-ringtone" || soundMode === "system") ? undefined : (tone && tone.file);
      return {id,title:e.label,body:(placeName||"موقعیت شما")+" · "+e.label+" · "+lead+" دقیقه قبل",schedule:{at:when,allowWhileIdle:true},extra:{type:e.key,homeEventAlarm:true,soundMode},channelId,sound,smallIcon:"ic_stat_icon",actionTypeId:"OPEN_APP"};
    });
    // Remove duplicate IDs from the generated set.
    const unique = Array.from(new Map(notifications.map(n => [n.id, n])).values());
    if (unique.length && SE.notify && SE.notify.ensurePermission) {
      const status = await SE.notify.ensurePermission();
      if (status !== "granted") return {ok:false,reason:status || "permission_required"};
    }
    try {
      if (native) {
        const ringing = SE.native && SE.native.plugin ? SE.native.plugin("RingingAlarm") : null;
        if (ringing && typeof ringing.schedule === "function") {
          if (previous.length && ringing.cancel) await ringing.cancel({ids:previous});
          const alarms = unique.map(n => ({id:n.id,at:n.schedule.at.getTime(),title:n.title,body:n.body,sound:n.extra.soundMode}));
          if (alarms.length) await ringing.schedule({alarms});
          if (prefs) prefs.set("homeNightNotificationIds", alarms.map(n=>n.id));
          return {ok:true,count:alarms.length,method:"native-exact-ringing"};
        }
        if (!p || typeof p.schedule !== "function") return {ok:false,reason:"native_notifications_unavailable"};
        // Cancel the tracked previous schedule first. Repeated scheduling and
        // edits must not leave old triggers behind to ring at stale times.
        if (previous.length && p.cancel) await p.cancel({notifications:Array.from(new Set(previous)).map(id=>({id}))});
        if (unique.length) await p.schedule({notifications:unique});
        if (prefs) prefs.set("homeNightNotificationIds",unique.map(n=>n.id));
        return {ok:true,count:unique.length,method:"native"};
      }
      if(previous.length && p && p.cancel) { try { await p.cancel({notifications:previous.map(id=>({id}))}); } catch(e) {} }
      let count=0;
      unique.forEach(n=>{const delay=n.schedule.at.getTime()-Date.now();if(delay>0&&delay<48*60*60*1000){setTimeout(()=>{if(SE.notify&&SE.notify.show)SE.notify.show(n.title,n.body,n.extra.type,true);if(SE.sounds&&SE.sounds.onAlarmFire)SE.sounds.onAlarmFire(n.extra.type,n.title,n.body,{soundMode:n.extra.soundMode});},delay);count++;}});
      if(prefs) prefs.set("homeNightNotificationIds",unique.map(n=>n.id));
      return {ok:true,count,method:"web"};
    } catch(e) { return {ok:false,error:String(e.message||e)}; }
  }

async function scheduleCustomReminder(settings) {
    settings = settings || {};
    const prefs = SE.store && SE.store.prefs;
    const p = SE.notify && SE.notify.plugin ? SE.notify.plugin() : null;
    const native = SE.platform && SE.platform.isNative && SE.platform.isNative();
    const previous = prefs ? prefs.get("customReminderNotificationIds", []) : [];
    try {
      if (!settings.enabled) {
        if (native && previous.length) {
          const ringing = SE.native && SE.native.plugin ? SE.native.plugin("RingingAlarm") : null;
          if (ringing && ringing.cancel) await ringing.cancel({ids:previous});
          else if (p && p.cancel) await p.cancel({ notifications: previous.map(id => ({ id })) });
        }
        if (prefs) prefs.set("customReminderNotificationIds", []);
        return { ok: true, count: 0, disabled: true };
      }
      const time = String(settings.time || "09:00").split(":").map(Number);
      if (time.length !== 2 || !Number.isInteger(time[0]) || !Number.isInteger(time[1]) || time[0] < 0 || time[0] > 23 || time[1] < 0 || time[1] > 59) return { ok:false, reason:"invalid_time" };
      const title = String(settings.text || "یادآوری دلخواه").trim().slice(0,120) || "یادآوری دلخواه";
      const allowedReminderSounds = ["adhan", "soft-ping", "happy-chime", "notification-bell", "cheerful-piano", "system", "custom-ringtone"];
      const soundMode = allowedReminderSounds.includes(settings.sound) ? settings.sound : "system";
      const tone = SE.sounds && SE.sounds.TONES ? SE.sounds.TONES[soundMode] : null;
      const reminderChannel = soundMode === "adhan" ? "custom-reminder-adhan-v2"
        : (soundMode === "system" || soundMode === "custom-ringtone") ? prefsChannel("customRingtoneChannelId", "prayer-ringtone-v3")
        : (tone && tone.channel) || "custom-reminder-ringtone-v2";
      const reminderSound = soundMode === "adhan" ? "adhan.mp3"
        : (soundMode === "system" || soundMode === "custom-ringtone") ? undefined
        : (tone && tone.file);
      const notifications = [];
      const base = new Date();
      for (let i=0;i<30;i++) {
        const when = new Date(base.getFullYear(),base.getMonth(),base.getDate()+i,time[0],time[1],0,0);
        if (when.getTime() <= Date.now()+15000) continue;
        const dayKey = when.getFullYear()*10000+(when.getMonth()+1)*100+when.getDate();
        const id = 300000000 + (dayKey % 1000000);
        notifications.push({id,title:"یادآوری دلخواه",body:title,schedule:{at:when,allowWhileIdle:true},extra:{type:"custom-reminder",soundMode},channelId:reminderChannel,sound:reminderSound,smallIcon:"ic_stat_icon",actionTypeId:"OPEN_APP"});
      }
      if (notifications.length && SE.notify && SE.notify.ensurePermission) {
        const status = await SE.notify.ensurePermission();
        if (status !== "granted") return {ok:false,reason:status};
      }
      if (native) {
        const ringing = SE.native && SE.native.plugin ? SE.native.plugin("RingingAlarm") : null;
        if (ringing && typeof ringing.schedule === "function") {
          if (previous.length && ringing.cancel) await ringing.cancel({ids:previous});
          const alarms = notifications.map(n=>({id:n.id,at:n.schedule.at.getTime(),title:n.title,body:n.body,sound:n.extra.soundMode}));
          if (alarms.length) await ringing.schedule({alarms});
          if (prefs) prefs.set("customReminderNotificationIds",alarms.map(n=>n.id));
          return {ok:true,count:alarms.length,method:"native-exact-ringing"};
        }
        if (!p || typeof p.schedule !== "function") return { ok: false, reason: "native_notifications_unavailable" };
        if (notifications.length) await p.schedule({ notifications });
        if (previous.length && p.cancel) {
          const keep = new Set(notifications.map(n => n.id));
          const obsolete = previous.filter(id => !keep.has(id));
          if (obsolete.length) await p.cancel({ notifications: obsolete.map(id => ({ id })) });
        }
        if (prefs) prefs.set("customReminderNotificationIds", notifications.map(n => n.id));
        return { ok: true, count: notifications.length, method: "native" };
      }
      if (prefs) prefs.set("customReminderNotificationIds", []);
      return { ok: false, reason: "native_required" };
    } catch(e) { return {ok:false,error:String(e.message||e)}; }
  }

  async function cancelAll() {
    try {
      const p = SE.notify && SE.notify.plugin ? SE.notify.plugin() : null;
      const prefs = SE.store && SE.store.prefs;
      const keys = ["prayerNotificationIds", "homeNightNotificationIds", "customReminderNotificationIds"];
      const ids = prefs ? keys.flatMap(key => prefs.get(key, []) || []) : [];
      if (ids.length) {
        const ringing = SE.native && SE.native.plugin ? SE.native.plugin("RingingAlarm") : null;
        if (ringing && ringing.cancel) await ringing.cancel({ids:Array.from(new Set(ids))});
        else if (p && p.cancel) await p.cancel({ notifications: Array.from(new Set(ids)).map(id => ({ id })) });
      }
      if (prefs) keys.forEach(key => prefs.set(key, []));
      return true;
    } catch (e) {
      return false;
    }
  }

  SE.alarms = {
    ALARM_TYPES, DEFAULT_ENABLED,
    getEnabled, setEnabled, toggle,
    buildNotifications, timeToDate, scheduleForDay, scheduleForMonth, scheduleHomeEvents, scheduleCustomReminder, cancelAll
  };

  if (typeof module !== "undefined" && module.exports) module.exports = SE.alarms;
})(typeof globalThis !== "undefined" ? globalThis : this);
