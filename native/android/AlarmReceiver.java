package app.yomtime.owghat;
import android.content.*;import android.os.*;
public class AlarmReceiver extends BroadcastReceiver{@Override public void onReceive(Context c,Intent i){Intent s=new Intent(c,AlarmRingingService.class);if(i.getExtras()!=null)s.putExtras(i.getExtras());if(Build.VERSION.SDK_INT>=26)c.startForegroundService(s);else c.startService(s);}}