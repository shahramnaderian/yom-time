package app.yomtime.owghat;
import android.app.*;import android.content.*;import android.os.Build;import org.json.*;
public class AlarmBootReceiver extends BroadcastReceiver{
 @Override public void onReceive(Context c,Intent i){
  if(!Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())&&!Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction()))return;
  try{JSONArray a=new JSONArray(c.getSharedPreferences("yom_native_alarm",0).getString("alarms","[]"));AlarmManager m=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.S&&!m.canScheduleExactAlarms())return;long now=System.currentTimeMillis();for(int x=0;x<a.length();x++){JSONObject o=a.getJSONObject(x);long at=o.optLong("at");if(at<=now)continue;int id=o.optInt("id");Intent in=new Intent(c,AlarmReceiver.class).setAction("app.yomtime.FIRE").putExtra("id",id).putExtra("title",o.optString("title","وقت نماز")).putExtra("body",o.optString("body","زمان آلارم فرا رسیده است")).putExtra("sound",o.optString("sound","adhan"));PendingIntent pi=PendingIntent.getBroadcast(c,id,in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);m.setAlarmClock(new AlarmManager.AlarmClockInfo(at,pi),pi);}}catch(Exception ignored){}
 }
}