(function(g) {
  "use strict";
  const SE = g.SE = g.SE || {};
  const cap = () => g.Capacitor;
  const native = () => {
    try {
      return !!(cap() && cap().isNativePlatform && cap().isNativePlatform());
    } catch (e) {
      return false;
    }
  };
  let LN = null, onOpen = null, perm = "unknown";

  function plugin() {
    if (!LN) LN = SE.native && SE.native.plugin ? SE.native.plugin("LocalNotifications") : null;
    return LN;
  }


  async function ensureChannels() {
    if (!native()) return true;
    const p = plugin();
    if (!p || !p.createChannel) return false;
    const channels = [
      { id: "prayer-adhan", name: "اذان", description: "صدای اذان برای اوقات نماز", importance: 5, sound: "adhan.mp3", vibration: true },
      { id: "prayer-adhan-fajr", name: "اذان صبح", description: "صدای اذان صبح", importance: 5, sound: "adhan_fajr.mp3", vibration: true },
      { id: "prayer-ringtone", name: "زنگ گوشی برای آلارم نماز", description: "استفاده از صدای پیش‌فرض زنگ اعلان گوشی", importance: 5, vibration: true },
      { id: "prayer-silent", name: "آلارم بی‌صدا", description: "اعلان بدون صدا برای اوقات نماز", importance: 3, vibration: false },
      { id: "night-adhan", name: "اذان رویدادهای شب", description: "پخش اذان برای پایان شب و یک‌سوم و دوسوم شب", importance: 5, sound: "adhan.mp3", vibration: true },
      { id: "night-ringtone", name: "زنگ رویدادهای شب", description: "صدای زنگ پیش‌فرض گوشی برای رویدادهای شب", importance: 5, vibration: true },
      { id: "custom-reminder-adhan", name: "اذان یادآوری دلخواه", description: "پخش اذان برای یادآوری روزانه دلخواه", importance: 5, sound: "adhan.mp3", vibration: true },
      { id: "custom-reminder-ringtone", name: "زنگ یادآوری دلخواه", description: "صدای پیش‌فرض گوشی برای یادآوری روزانه دلخواه", importance: 5, vibration: true },
      { id: "home-event-adhan", name: "اذان اوقات شرعی", description: "اذان برای هشدارهای انتخابی نماز و رویدادهای شب", importance: 5, sound: "adhan.mp3", vibration: true },
      { id: "home-event-ringtone", name: "زنگ اوقات شرعی", description: "زنگ پیش‌فرض گوشی برای هشدارهای انتخابی نماز و رویدادهای شب", importance: 5, vibration: true },
      // Versioned IDs force Android to create fresh channels with the intended sound.
      { id: "prayer-adhan-v2", name: "اذان نمازها", description: "پخش فایل اذان برای اعلان نمازها", importance: 5, sound: "adhan.mp3", vibration: true },
      { id: "prayer-adhan-fajr-v2", name: "اذان نماز صبح", description: "پخش فایل اذان صبح", importance: 5, sound: "adhan_fajr.mp3", vibration: true },
      { id: "prayer-ringtone-v3", name: "زنگ تماس گوشی برای نمازها", description: "استفاده از زنگ تماس انتخاب‌شده گوشی", importance: 5, vibration: true },
      { id: "prayer-happy-chime-v3", name: "زنگ شاد", description: "ملودی شاد و کوتاه برای آلارم نماز", importance: 5, sound: "alarm_chime.wav", vibration: true },
      { id: "prayer-notification-bell-v1", name: "زنگ اعلان", description: "صدای زنگ اعلان برای یادآوری روزانه", importance: 5, sound: "alarm_notification_bell.wav", vibration: true },
      { id: "prayer-morning-bells-v3", name: "ناقوس صبحگاهی", description: "ملودی زنگی روشن برای آلارم نماز", importance: 5, sound: "alarm_morning_bells.wav", vibration: true },
      { id: "prayer-cheerful-piano-v4", name: "پیانوی شاد", description: "ملودی کوتاه پیانویی برای آلارم نماز", importance: 5, sound: "alarm_cheerful_piano.wav", vibration: true },
      { id: "prayer-cheerful-piano-v5", name: "پیانوی شاد", description: "ملودی پیانویی شاد و بلندتر برای آلارم نماز", importance: 5, sound: "alarm_cheerful_piano.wav", vibration: true },
      { id: "prayer-soft-marimba-v3", name: "ماریمبای ملایم", description: "ملودی نرم و شاد برای آلارم نماز", importance: 5, sound: "alarm_soft_marimba.wav", vibration: true },
      { id: "home-event-adhan-v2", name: "اذان آلارم‌های صفحه اصلی", description: "پخش اذان برای آلارم‌های انتخابی", importance: 5, sound: "adhan.mp3", vibration: true },
      { id: "home-event-ringtone-v3", name: "زنگ تماس آلارم‌های صفحه اصلی", description: "استفاده از زنگ تماس گوشی برای آلارم‌ها", importance: 5, vibration: true },
      { id: "custom-reminder-adhan-v2", name: "اذان یادآوری دلخواه", description: "پخش اذان برای یادآوری دلخواه", importance: 5, sound: "adhan.mp3", vibration: true },
      { id: "custom-reminder-ringtone-v2", name: "زنگ یادآوری دلخواه", description: "صدای پیش‌فرض برای یادآوری دلخواه", importance: 5, vibration: true }
    ];
    try {
      for (const channel of channels) await p.createChannel(channel);
      const ringtonePicker = SE.native && SE.native.plugin ? SE.native.plugin("RingtonePicker") : null;
      if (ringtonePicker && ringtonePicker.getSelectedRingtone && SE.store && SE.store.prefs) {
        try {
          const selected = await ringtonePicker.getSelectedRingtone();
          if (selected && selected.channelId) SE.store.prefs.set("customRingtoneChannelId", selected.channelId);
        } catch (e) {}
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  async function ensurePermission() {
    try {
      if (native()) {
        const p = plugin();
        if (!p) return perm = "unsupported";
        let r = await p.checkPermissions();
        if (r.display !== "granted") r = await p.requestPermissions();
        if (r.display !== "granted") return perm = "denied";
        const channelsReady = await ensureChannels();
        if (!channelsReady) return perm = "channel_error";
        // Android 12+ requires separate access for exact alarms.
        if (p.checkExactNotificationSetting && p.changeExactNotificationSetting) {
          try {
            let exact = await p.checkExactNotificationSetting();
            if (exact && exact.exact_alarm !== "granted") {
              await p.changeExactNotificationSetting();
              exact = await p.checkExactNotificationSetting();
            }
            if (!exact || exact.exact_alarm !== "granted") return perm = "exact_alarm_denied";
          } catch (e) {
            // Do not silently report permission as granted when exact-alarm
            // access could not be verified; scheduling may otherwise be late.
            return perm = "exact_alarm_check_failed";
          }
        }
        return perm = "granted";
      }
      if (typeof Notification === "undefined") return perm = "unsupported";
      if (Notification.permission === "default") await Notification.requestPermission();
      return perm = Notification.permission === "granted" ? "granted" : "denied";
    } catch (e) {
      return perm = "unsupported";
    }
  }

  const appHidden = () => !!(g.document && document.visibilityState === "hidden");

  async function show(title, body, recId, force) {
    if (!force && !appHidden()) return false;
    try {
      if (native()) {
        const p = plugin();
        if (!p || (perm !== "granted" && perm !== "unknown")) return false;
        await p.schedule({
          notifications: [{
            id: Math.floor(Math.random() * 2e9),
            title,
            body,
            extra: { recId }
          }]
        });
        return true;
      }
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
      const opts = { body, tag: String(recId || ""), lang: "fa", dir: "rtl", icon: "icons/icon-192.png" };
      try {
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
        if (reg && reg.showNotification) {
          await reg.showNotification(title, Object.assign({ data: { recId } }, opts));
          return true;
        }
      } catch (e) {}
      const n = new Notification(title, opts);
      n.onclick = () => {
        try { g.focus(); } catch (e) {}
        if (onOpen) onOpen(recId);
        n.close();
      };
      return true;
    } catch (e) {
      return false;
    }
  }

  function init(onOpenRecord) {
    onOpen = onOpenRecord;
    const p = plugin();
    if (p && p.addListener) {
      p.addListener("localNotificationActionPerformed", (ev) => {
        const id = ev && ev.notification && ev.notification.extra && (ev.notification.extra.recId || ev.notification.extra.type);
        if (id && onOpen) onOpen(id);
      });
    }
    if (g.navigator && navigator.serviceWorker && navigator.serviceWorker.addEventListener) {
      navigator.serviceWorker.addEventListener("message", (e) => {
        if (e.data && e.data.recId && onOpen) onOpen(e.data.recId);
      });
    }
  }

  const ready = (title, rec, force) => show(SE.i18n ? SE.i18n.t("notif_ready") : "جدول آماده شد", title, rec && rec.id, force);
  const failed = (title, rec, force) => show(SE.i18n ? SE.i18n.t("notif_failed") : "ساخت جدول ناموفق بود", title, rec && rec.id, force);

  SE.notify = {
    init,
    ensurePermission,
    show,
    ready,
    failed,
    plugin,
    status: () => perm
  };

  if (typeof module !== "undefined" && module.exports) module.exports = SE.notify;
})(typeof globalThis !== "undefined" ? globalThis : this);
