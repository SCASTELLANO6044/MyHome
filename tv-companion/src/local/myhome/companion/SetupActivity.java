package local.myhome.companion;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import com.google.zxing.*;
import com.google.zxing.common.BitMatrix;
import java.util.*;

public final class SetupActivity extends Activity {
    private TextView status;
    private TextView pairingInfo;
    private Button pairingButton;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable update=new Runnable(){public void run(){if(status!=null)status.setText(ControllerService.status);boolean paired=getSharedPreferences("controller",0).getBoolean("paired",false);if(pairingInfo!=null)pairingInfo.setText(paired?"Pairing is already saved on this stick. Scan the QR to install MyHome on your iPhone. Keep the stick powered and on home Wi-Fi; your PC can be off.":"First setup: open Wireless debugging on this TV, choose Pair device with pairing code, then enter that code in MyHome on your phone. The companion creates its own local control key.");if(pairingButton!=null)pairingButton.setText(paired?"Connection settings":"Open TV pairing settings");handler.postDelayed(this,2000);}};
    @Override public void onCreate(Bundle state){super.onCreate(state);startForegroundService(new Intent(this,ControllerService.class));render();}
    @Override protected void onResume(){super.onResume();handler.post(update);}
    @Override protected void onPause(){handler.removeCallbacks(update);super.onPause();}
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView copy(String text,int size,int color){TextView view=new TextView(this);view.setText(text);view.setTextColor(color);view.setTextSize(size);view.setPadding(0,0,0,dp(14));return view;}
    private void render(){
        int foreground=Color.rgb(243,244,246),secondary=Color.rgb(176,179,186);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(Color.rgb(7,7,8));LinearLayout page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setPadding(dp(44),dp(28),dp(44),dp(28));scroll.addView(page);setContentView(scroll);
        page.addView(copy("MyHome on your iPhone",30,foreground));
        page.addView(copy("This stick runs your home controller. The PC can be off.",18,secondary));
        LinearLayout row=new LinearLayout(this);row.setGravity(Gravity.CENTER_VERTICAL);row.setOrientation(LinearLayout.HORIZONTAL);page.addView(row,new LinearLayout.LayoutParams(-1,-2));
        ImageView qr=new ImageView(this);qr.setContentDescription("Private connection QR for MyHome on your iPhone");LinearLayout.LayoutParams qrParams=new LinearLayout.LayoutParams(dp(220),dp(220));qrParams.setMargins(0,0,dp(32),0);row.addView(qr,qrParams);
        LinearLayout steps=new LinearLayout(this);steps.setOrientation(LinearLayout.VERTICAL);row.addView(steps,new LinearLayout.LayoutParams(0,-2,1));
        steps.addView(copy("1. Scan this QR with your iPhone camera.\n2. In Safari, tap Share → Add to Home Screen.\n3. Open MyHome from its new icon.",19,foreground));
        pairingInfo=copy("",16,secondary);steps.addView(pairingInfo);
        pairingButton=new Button(this);pairingButton.setText("Connection settings");pairingButton.setAllCaps(false);pairingButton.setMinHeight(dp(48));pairingButton.setOnClickListener(v->{try{startActivity(new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS));}catch(Exception error){new android.app.AlertDialog.Builder(this).setMessage("Open Settings → System → Developer options → Wireless debugging.").setPositiveButton("OK",null).show();}});steps.addView(pairingButton,new LinearLayout.LayoutParams(-1,-2));
        status=copy(ControllerService.status,14,secondary);status.setPadding(0,dp(20),0,0);page.addView(status);
        try{
            TvControl tv=new TvControl(this);Map<EncodeHintType,Object> hints=new HashMap<>();hints.put(EncodeHintType.MARGIN,2);BitMatrix matrix=new MultiFormatWriter().encode(tv.setupUrl(),BarcodeFormat.QR_CODE,660,660,hints);Bitmap bitmap=Bitmap.createBitmap(660,660,Bitmap.Config.ARGB_8888);for(int y=0;y<660;y++)for(int x=0;x<660;x++)bitmap.setPixel(x,y,matrix.get(x,y)?Color.BLACK:Color.WHITE);qr.setImageBitmap(bitmap);
            page.addView(copy("Home address: http://"+TvControl.host()+":8787 · Keep this QR private.",14,secondary));
        }catch(Exception error){steps.addView(copy("Connect this stick to home Wi-Fi, then reopen MyHome Controller.",18,foreground));}
    }
}
