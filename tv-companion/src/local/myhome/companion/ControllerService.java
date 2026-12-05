package local.myhome.companion;
import android.app.*;
import android.content.*;
import android.os.*;
public final class ControllerService extends Service {
    private LocalServer server;
    private PowerManager.WakeLock awake;
    public static volatile String status = "Starting controller…";
    @Override public void onCreate() {
        super.onCreate();
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel("controller", "MyHome controller", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, SetupActivity.class), PendingIntent.FLAG_IMMUTABLE);
        startForeground(1, new Notification.Builder(this, "controller").setSmallIcon(android.R.drawable.ic_menu_manage)
            .setContentTitle("MyHome controller").setContentText("Ready for your iPhone on home Wi-Fi").setContentIntent(open).setOngoing(true).build());
        awake = ((PowerManager)getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MyHome:controller");
        awake.acquire();
        try { server = new LocalServer(this); server.start(); status = "Controller is running on this stick"; }
        catch (Exception error) { status = "Controller could not start: " + error.getMessage(); stopSelf(); }
    }
    @Override public int onStartCommand(Intent intent, int flags, int id) { return START_STICKY; }
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public void onDestroy() { if (server != null) server.close(); if (awake != null && awake.isHeld()) awake.release(); super.onDestroy(); }
}
