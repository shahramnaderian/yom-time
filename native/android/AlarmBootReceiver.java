package app.yomtime.owghat;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

public class AlarmBootReceiver extends BroadcastReceiver {
    private static final String ACTION_EXACT_ALARM_PERMISSION_CHANGED =
        "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;

        String action = intent.getAction();
        boolean shouldRestore =
            Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || ACTION_EXACT_ALARM_PERMISSION_CHANGED.equals(action);
        if (!shouldRestore) return;

        try {
            AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (manager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !manager.canScheduleExactAlarms()) {
                return;
            }

            JSONArray alarms = new JSONArray(
                context.getSharedPreferences("yom_native_alarm", Context.MODE_PRIVATE)
                    .getString("alarms", "[]")
            );
            long now = System.currentTimeMillis();

            for (int index = 0; index < alarms.length(); index++) {
                JSONObject alarm = alarms.getJSONObject(index);
                long at = alarm.optLong("at", 0L);
                if (at <= now) continue;

                int id = alarm.optInt("id");
                Intent alarmIntent = new Intent(context, AlarmReceiver.class)
                    .setAction("app.yomtime.FIRE")
                    .putExtra("id", id)
                    .putExtra("title", alarm.optString("title", "وقت نماز"))
                    .putExtra("body", alarm.optString("body", "زمان آلارم فرا رسیده است"))
                    .putExtra("sound", alarm.optString("sound", "adhan"));

                PendingIntent pendingIntent = PendingIntent.getBroadcast(
                    context,
                    id,
                    alarmIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                manager.setAlarmClock(
                    new AlarmManager.AlarmClockInfo(at, pendingIntent),
                    pendingIntent
                );
            }
        } catch (Exception error) {
            android.util.Log.e("YomTimeAlarm", "Could not restore scheduled alarms", error);
        }
    }
}
