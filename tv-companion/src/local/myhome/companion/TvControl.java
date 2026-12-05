package local.myhome.companion;

import android.content.*;
import android.content.pm.*;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;

/** Fixed TV actions only: the HTTP API never exposes a shell or a network target. */
final class TvControl {
    static final Pattern PACKAGE = Pattern.compile("[A-Za-z][A-Za-z0-9_]*(?:\\.[A-Za-z][A-Za-z0-9_]*)+");
    static final Pattern COMPONENT = Pattern.compile("[A-Za-z][A-Za-z0-9_.]*/[A-Za-z0-9_.$]+");
    private static final Map<String,Integer> KEYS = new HashMap<>();
    static {
        String[] names = {"up","down","left","right","select","home","back","menu","search","info","captions","play_pause","play","pause","stop","rewind","fast_forward","previous","next","delete","enter","power","volume_up","volume_down","mute","input","channel_up","channel_down","guide","red","green","yellow","blue"};
        int[] values = {19,20,21,22,23,3,4,82,84,165,175,85,126,127,86,89,90,88,87,67,66,26,24,25,164,178,166,167,172,183,184,185,186};
        for(int i=0;i<names.length;i++) KEYS.put(names[i], values[i]);
        for(int i=0;i<10;i++) KEYS.put(""+i,7+i);
    }
    final Context context;
    final android.content.SharedPreferences prefs;
    final String token;
    volatile String serial;
    volatile boolean connected;
    volatile Boolean isOn = true;
    volatile String currentApp;
    private long checked;
    private TvDiscovery discovery;
    TvControl(Context context) {
        this.context=context; prefs=context.getSharedPreferences("controller",0);
        String saved=prefs.getString("home_key",null);
        if(saved==null) { byte[] bytes=new byte[32]; new SecureRandom().nextBytes(bytes); saved=Base64.encodeToString(bytes,Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING); prefs.edit().putString("home_key",saved).apply(); }
        token=saved;
    }
    static String host() throws Exception {
        for(NetworkInterface n:Collections.list(NetworkInterface.getNetworkInterfaces()))
            if(n.isUp()&&!n.isLoopback()&&!n.getName().matches("(?:tun|ppp|wg).*")) for(InetAddress address:Collections.list(n.getInetAddresses()))
                if(address instanceof Inet4Address && address.isSiteLocalAddress()) return address.getHostAddress();
        throw new IOException("Connect this stick to your home Wi-Fi first.");
    }
    String code() throws Exception { return Base64.encodeToString(new JSONObject().put("url","http://"+host()+":8787").put("token",token).put("mode","tv").toString().getBytes(StandardCharsets.UTF_8), Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING); }
    String setupUrl() throws Exception { return "http://"+host()+":8787/#setup="+code(); }
    String adb(String... arguments) throws Exception {
        List<String> command=new ArrayList<>(); command.add(context.getApplicationInfo().nativeLibraryDir+"/libadb.so"); Collections.addAll(command,arguments);
        ProcessBuilder builder=new ProcessBuilder(command).directory(context.getFilesDir()).redirectErrorStream(true);
        // Only this child process receives an app-private home for its own ADB key.
        builder.environment().put("HOME",context.getFilesDir().getAbsolutePath());
        builder.environment().put("TMPDIR",context.getCacheDir().getAbsolutePath());
        // The local ADB server uses a socket inside this app's private directory.
        // Other TV apps cannot borrow its controller authorization via a TCP port.
        builder.environment().put("ADB_SERVER_SOCKET","localfilesystem:"+new File(context.getFilesDir(),"adb.sock").getAbsolutePath());
        Process process=builder.start(); ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        Thread reader=new Thread(()->{try(InputStream input=process.getInputStream()){byte[] b=new byte[4096];int n;while((n=input.read(b))!=-1){if(bytes.size()+n>1048576){process.destroyForcibly();break;}bytes.write(b,0,n);}}catch(IOException ignored){}}); reader.setDaemon(true); reader.start();
        if(!process.waitFor(8,TimeUnit.SECONDS)){process.destroyForcibly();throw new IOException("The stick took too long to respond. Try again.");}
        reader.join(500); String output=bytes.toString("UTF-8");
        if(process.exitValue()!=0) throw new IOException("The stick's local control connection is unavailable. Check Wireless debugging on the TV.");
        return output.trim();
    }
    synchronized void connect() throws Exception {
        String own=host();
        for(String line:adb("devices").split("\\r?\\n")) {
            String[] parts=line.trim().split("\\s+");
            if(parts.length>=2&&parts[1].equals("device")&&(parts[0].matches("127\\.0\\.0\\.1:[0-9]{1,5}")||parts[0].matches(Pattern.quote(own)+":[0-9]{1,5}"))) {serial=parts[0];verify();return;}
        }
        int port=discoverPort("_adb-tls-connect._tcp");
        if(port==0) throw new IOException("On the TV, enable Wireless debugging. If it is already on, wait a moment and tap Reconnect stick.");
        String output=adb("connect","127.0.0.1:"+port);
        if(!output.contains("connected to")) throw new IOException("Pair MyHome with this stick first using the TV's six-digit pairing code.");
        serial="127.0.0.1:"+port; verify();
    }
    private void verify() throws Exception {
        String actual=adb("-s",serial,"shell","getprop","ro.build.fingerprint");
        if(!Build.FINGERPRINT.equals(actual))throw new IOException("The local control connection did not match this stick.");
        connected=true; checked=System.currentTimeMillis();
    }
    int discoverPort(String service) throws Exception {
        if(discovery!=null){int found=discovery.port(service,2000);if(found>0)return found;}
        String own=host();
        for(String line:adb("mdns","services").split("\\r?\\n")) {
            String[] p=line.trim().split("\\s+");
            if(p.length==3&&p[1].equals(service)&&p[2].matches("(?:"+Pattern.quote(own)+"|127\\.0\\.0\\.1):[0-9]{1,5}")) return Integer.parseInt(p[2].substring(p[2].lastIndexOf(':')+1));
        }
        return 0;
    }
    void startDiscovery(){if(discovery==null){discovery=new TvDiscovery(context);discovery.start();}}
    void close(){if(discovery!=null)discovery.close();}
    synchronized void pair(String code,int requestedPort) throws Exception {
        if(!code.matches("[0-9]{6}")) throw new IOException("Enter the six digits on the TV's Wireless debugging pairing screen.");
        int port=requestedPort==0?discoverPort("_adb-tls-pairing._tcp"):requestedPort;
        if(port<1||port>65535) throw new IOException("Open Wireless debugging → Pair device with pairing code on the TV, or enter its pairing port below.");
        String output=adb("pair","127.0.0.1:"+port,code);
        if(!output.contains("Successfully paired")) {
            String detail=output.replace(code,"[code]").replaceAll("[\\r\\n]+"," ");
            throw new IOException("Pairing was not accepted. Request a new code on the TV. "+detail.substring(0,Math.min(detail.length(),180)));
        }
        prefs.edit().putBoolean("paired",true).apply(); connected=false;
        try{connect();}catch(Exception ignored){}
    }
    String shell(String command) throws Exception {
        if(!connected) connect();
        try{return adb("-s",serial,"shell",command);}catch(Exception error){connected=false;throw error;}
    }
    static String quote(String text){return "'"+text.replace("'","'\\''")+"'";}
    synchronized void key(String name,int hold) throws Exception {
        if(name.equals("settings")){start("android.settings.SETTINGS",null);return;}
        if(name.equals("sleep")||name.equals("wake")) {
            shell("input keyevent "+(name.equals("wake")?"224":"223"));
            String state=shell("dumpsys power"); isOn=state.contains("mWakefulness=Awake"); return;
        }
        Integer key=KEYS.get(name);if(key==null)throw new IOException("That remote button is not available.");
        if(hold<0||hold>1500)throw new IOException("Use a held press of up to 1500 milliseconds.");
        // Media volume is local to the stick and does not require television CEC.
        if(Arrays.asList("power","input").contains(name)&&!prefs.getBoolean("cec",false)) throw new IOException("Enable the TV's HDMI-CEC controls in Device details first.");
        shell("input keyevent "+(hold>0?"--longpress ":"")+key);
    }
    synchronized void text(String text) throws Exception {if(text.isEmpty()||text.length()>2000)throw new IOException("Enter between 1 and 2000 characters.");shell("input text "+quote(text.replace(" ","%s")));}
    synchronized void launch(String target) throws Exception {
        if(!PACKAGE.matcher(target).matches())throw new IOException("Enter an installed app's package name for this TV controller.");
        start("android.intent.action.MAIN",target);
    }
    private void start(String action,String target) throws Exception {
        String component=null;
        for(String category:new String[]{"android.intent.category.LEANBACK_LAUNCHER","android.intent.category.LAUNCHER"}) {
            String command="cmd package resolve-activity --brief --user 0 -a "+action+(target==null?"":" -c "+category+" -p "+target);
            for(String line:shell(command).split("\\r?\\n"))if(COMPONENT.matcher(line.trim()).matches()&&(target==null||line.startsWith(target+"/"))){component=line.trim();break;}
            if(component!=null||target==null)break;
        }
        if(component==null)throw new IOException("That app or Settings screen is not available on the stick.");
        String out=shell("am start --user 0 -a "+action+" -f 0x10200000 -n "+component);
        if(!out.contains("Starting: Intent")||out.matches("(?s).*(?:Error:|Exception:).*"))throw new IOException("The stick could not open that screen.");
    }
    JSONArray apps() throws Exception {
        String saved=prefs.getString("apps",null);if(saved!=null)return new JSONArray(saved);
        JSONArray result=new JSONArray();String[][] defaults={{"smarttube","SmartTube","org.smarttube.stable"},{"netflix","Netflix","com.netflix.ninja"},{"nordvpn","NordVPN","com.nordvpn.android"},{"tdt","TDTChannels","com.tdtchannels.player"},{"rbtv","RBTV+ (TV)","com.rblive.tv"},{"sportzx","SportzX","com.sportzx.live"}};
        for(String[] app:defaults)result.put(new JSONObject().put("id",app[0]).put("name",app[1]).put("target",app[2]));return result;
    }
    JSONObject snapshot() throws Exception {
        if(prefs.getBoolean("paired",false)&&System.currentTimeMillis()-checked>5000) {
            checked=System.currentTimeMillis(); try{if(!connected)connect();String p=shell("dumpsys power");isOn=p.contains("mWakefulness=Awake");Matcher top=Pattern.compile("topResumedActivity=ActivityRecord\\{[^\\n]*?\\bu0\\s+([^/\\s]+)/").matcher(shell("dumpsys activity activities"));if(top.find())currentApp=top.group(1);}catch(Exception ignored){connected=false;}
        }
        return new JSONObject().put("id","this-stick").put("kind","android_tv").put("controller_mode","tv").put("host",host()).put("name",prefs.getString("name","Living room TV")).put("room",prefs.getString("room","Living room")).put("paired",prefs.getBoolean("paired",false)).put("connected",connected).put("cec",prefs.getBoolean("cec",false)).put("is_on",isOn==null?JSONObject.NULL:isOn).put("voice_supported",false).put("current_app",currentApp==null?JSONObject.NULL:currentApp).put("volume",JSONObject.NULL).put("info",new JSONObject().put("manufacturer",Build.MANUFACTURER).put("model",Build.MODEL).put("sw_version","TV controller 1.0")).put("apps",apps());
    }
    void update(JSONObject data) throws Exception {
        if(data.has("host")&&!data.getString("host").equals(host()))throw new IOException("This controller runs on this stick. Its address follows the home Wi-Fi network.");
        android.content.SharedPreferences.Editor edit=prefs.edit();for(String key:new String[]{"name","room"})if(data.has(key)){String value=data.getString(key).trim();if(value.isEmpty()||value.length()>80)throw new IOException("Enter a short device name and room.");edit.putString(key,value);}
        if(data.has("cec"))edit.putBoolean("cec",data.getBoolean("cec"));edit.apply();
    }
}
