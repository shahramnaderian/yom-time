package app.yomtime.owghat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

public class AlarmRingingService extends Service {
    public static volatile boolean isRinging = false;
    private static final String CHANNEL = "yomtime-ringing-v1";
    private static final String RINGTONE_PREFS = "yom_time_ringtone";
    private static final String RINGTONE_URI_KEY = "notification_uri";
    private static final int NOTIFICATION_ID = 889;

    private MediaPlayer player;
    private Ringtone ringtone;

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL,
                "Yom Time · زنگ آلارم",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setSound(null, null);
            channel.enableVibration(true);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;

        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String sound = intent.getStringExtra("sound");

        Intent stopIntent = new Intent(this, AlarmStopReceiver.class);
        PendingIntent stopPendingIntent = PendingIntent.getBroadcast(
            this,
            NOTIFICATION_ID,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notification = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(title == null ? "وقت نماز" : title)
            .setContentText(body == null ? "زمان آلارم فرا رسیده است" : body)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .addAction(android.R.drawable.ic_media_pause, "توقف زنگ", stopPendingIntent)
            .build();

        startForeground(NOTIFICATION_ID, notification);
        isRinging = true;
        play(sound == null ? "adhan" : sound);
        return START_NOT_STICKY;
    }

    private Uri selectedPhoneRingtoneUri() {
        SharedPreferences preferences = getSharedPreferences(RINGTONE_PREFS, Context.MODE_PRIVATE);
        String selectedUri = preferences.getString(RINGTONE_URI_KEY, "");
        if (selectedUri != null && !selectedUri.trim().isEmpty()) {
            try {
                return Uri.parse(selectedUri);
            } catch (Exception error) {
                android.util.Log.w("YomTimeAlarm", "Saved phone ringtone URI is invalid", error);
            }
        }
        return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
    }

    private void play(String mode) {
        stopSound();
        try {
            if ("system".equals(mode) || "custom-ringtone".equals(mode)) {
                Uri uri = selectedPhoneRingtoneUri();
                ringtone = uri == null ? null : RingtoneManager.getRingtone(this, uri);
                if (ringtone == null) {
                    Uri fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                    ringtone = fallback == null ? null : RingtoneManager.getRingtone(this, fallback);
                }
                if (ringtone != null) {
                    ringtone.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ringtone.setLooping(true);
                    }
                    ringtone.play();
                    return;
                }
                mode = "adhan";
            }

            String file = "adhan".equals(mode) ? "adhan"
                : "soft-ping".equals(mode) ? "soft_ping"
                : "happy-chime".equals(mode) ? "alarm_chime"
                : "notification-bell".equals(mode) ? "alarm_notification_bell"
                : "cheerful-piano".equals(mode) ? "alarm_cheerful_piano"
                : "adhan";

            int resourceId = getResources().getIdentifier(file, "raw", getPackageName());
            if (resourceId == 0) {
                resourceId = getResources().getIdentifier("adhan", "raw", getPackageName());
            }
            if (resourceId == 0) return;

            player = MediaPlayer.create(this, resourceId);
            if (player != null) {
                player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
                player.setLooping(true);
                player.start();
            }
        } catch (Exception error) {
            android.util.Log.e("YomTimeAlarm", "Audio playback failed for mode=" + mode, error);
        }
    }

    private void stopSound() {
        try {
            if (player != null) {
                player.stop();
                player.release();
                player = null;
            }
        } catch (Exception ignored) { }

        try {
            if (ringtone != null) {
                ringtone.stop();
                ringtone = null;
            }
        } catch (Exception ignored) { }
    }

    @Override
    public void onDestroy() {
        stopSound();
        stopForeground(true);
        isRinging = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
