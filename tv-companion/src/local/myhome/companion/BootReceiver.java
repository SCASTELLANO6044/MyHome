package local.myhome.companion;
import android.content.*;
public final class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()))
            context.startForegroundService(new Intent(context, ControllerService.class));
    }
}
