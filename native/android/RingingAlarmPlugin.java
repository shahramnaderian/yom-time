package app.yomtime.owghat;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "RingingAlarm")
public class RingingAlarmPlugin extends Plugin {
    private boolean ensureExactAlarmAccess(PluginCall call, AlarmManager manager) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()) {
            return true;
        }
        try {
            Intent settings = new Intent(
                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:" + getContext().getPackageName())
            );
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(settings);
        } catch (Exception e) {
            android.util.Log.e("YomTimeAlarm", "Could not open exact-alarm settings", e);
        }
        call.reject("برای فعال شدن آلارم، دسترسی «Alarms & reminders» را در تنظیمات اندروید فعال کنید؛ پس از بازگشت، آلارم‌ها دوباره ثبت می‌شوند.");
        return false;
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        try {
            JSONArray alarms = call.getArray("alarms");
            if (alarms == null) {
                call.reject("alarms required");
                return;
            }
            AlarmManager manager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (!ensureExactAlarmAccess(call, manager)) return;

            JSONArray saved = new JSONArray();
            for (int i = 0; i < alarms.length(); i++) {
                JSONObject alarm = alarms.getJSONObject(i);
                int id = alarm.getInt("id");
                long at = alarm.getLong("at");
                if (at <= System.currentTimeMillis()) continue;

                Intent intent = new Intent(getContext(), AlarmReceiver.class)
                    .setAction("app.yomtime.FIRE")
                    .putExtra("id", id)
                    .putExtra("title", alarm.optString("title", "وقت نماز"))
                    .putExtra("body", alarm.optString("body", "زمان آلارم فرا رسیده است"))
                    .putExtra("sound", alarm.optString("sound", "adhan"));
                PendingIntent pending = PendingIntent.getBroadcast(
                    getContext(), id, intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                manager.setAlarmClock(new AlarmManager.AlarmClockInfo(at, pending), pending);
                saved.put(alarm);
            }

            android.content.SharedPreferences prefs = getContext().getSharedPreferences("yom_native_alarm", 0);
            JSONArray merged = new JSONArray();
            JSONArray old = new JSONArray(prefs.getString("alarms", "[]"));
            for (int x = 0; x < old.length(); x++) {
                JSONObject prior = old.getJSONObject(x);
                boolean replaced = false;
                for (int y = 0; y < saved.length(); y++) {
                    if (prior.optInt("id") == saved.getJSONObject(y).optInt("id")) replaced = true;
                }
                if (!replaced) merged.put(prior);
            }
            for (int x = 0; x < saved.length(); x++) merged.put(saved.getJSONObject(x));
            prefs.edit().putString("alarms", merged.toString()).apply();

            JSObject result = new JSObject();
            result.put("count", saved.length());
            result.put("exactAlarmAccess", true);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Exact alarm scheduling failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void canScheduleExactAlarms(PluginCall call) {
        AlarmManager manager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        JSObject result = new JSObject();
        result.put("granted", Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms());
        call.resolve(result);
    }

    @PluginMethod
    public void isRinging(PluginCall call) {
        JSObject result = new JSObject();
        result.put("ringing", AlarmRingingService.isRinging);
        call.resolve(result);
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        boolean stopped = getContext().stopService(
            new Intent(getContext(), AlarmRingingService.class)
        );
        JSObject result = new JSObject();
        result.put("stopped", stopped);
        call.resolve(result);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        try {
            JSONArray ids = call.getArray("ids");
            AlarmManager manager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (ids != null) {
                for (int i = 0; i < ids.length(); i++) {
                    int id = ids.getInt(i);
                    Intent intent = new Intent(getContext(), AlarmReceiver.class).setAction("app.yomtime.FIRE");
                    PendingIntent pending = PendingIntent.getBroadcast(
                        getContext(), id, intent,
                        PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                    );
                    if (pending != null) {
                        manager.cancel(pending);
                        pending.cancel();
                    }
                }
            }

            android.content.SharedPreferences prefs = getContext().getSharedPreferences("yom_native_alarm", 0);
            if (ids == null) {
                prefs.edit().remove("alarms").apply();
            } else {
                JSONArray old = new JSONArray(prefs.getString("alarms", "[]"));
                JSONArray keep = new JSONArray();
                for (int x = 0; x < old.length(); x++) {
                    JSONObject item = old.getJSONObject(x);
                    boolean remove = false;
                    for (int y = 0; y < ids.length(); y++) {
                        if (item.optInt("id") == ids.optInt(y)) remove = true;
                    }
                    if (!remove) keep.put(item);
                }
                prefs.edit().putString("alarms", keep.toString()).apply();
            }
            JSObject result = new JSObject();
            result.put("ok", true);
            call.resolve(result);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }
}