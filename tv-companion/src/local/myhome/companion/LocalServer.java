package local.myhome.companion;

import android.content.Context;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;

/** Local authenticated API and bundled phone UI. No external servers or telemetry. */
final class LocalServer {
    final Context context;
    final TvControl tv;
    final ServerSocket listener;
    final ThreadPoolExecutor clients=new ThreadPoolExecutor(2,4,30,TimeUnit.SECONDS,new ArrayBlockingQueue<>(8));
    volatile boolean stopped;
    LocalServer(Context context) throws Exception {this.context=context;tv=new TvControl(context);listener=new ServerSocket();listener.setReuseAddress(true);listener.bind(new InetSocketAddress("0.0.0.0",8787));tv.startDiscovery();}
    void start(){new Thread(()->{while(!stopped)try{Socket socket=listener.accept();try{clients.execute(()->handle(socket));}catch(RejectedExecutionException full){socket.close();}}catch(IOException error){if(!stopped)ControllerService.status="Network listener stopped";}},"MyHome-HTTP").start();}
    void close(){stopped=true;try{listener.close();}catch(IOException ignored){}clients.shutdownNow();tv.close();}
    private static String line(InputStream input) throws IOException {
        ByteArrayOutputStream result=new ByteArrayOutputStream();int c;
        while((c=input.read())!=-1&&c!='\n'){if(result.size()>8192)throw new IOException("Header too large");if(c!='\r')result.write(c);}
        if(c==-1&&result.size()==0)return null;return result.toString("ISO-8859-1");
    }
    private void handle(Socket socket) {
        try(Socket client=socket){
            client.setSoTimeout(15000);
            if(!client.getInetAddress().isLoopbackAddress()&&!client.getInetAddress().isSiteLocalAddress()){reply(client,403,"application/json",jsonError("Use MyHome on your private home Wi-Fi."));return;}
            InputStream input=new BufferedInputStream(client.getInputStream());String request=line(input);if(request==null)return;
            String[] parts=request.split(" ");if(parts.length!=3){reply(client,400,"application/json",jsonError("Invalid request"));return;}
            String method=parts[0],path=parts[1];Map<String,String> headers=new HashMap<>();String header;
            int count=0;while((header=line(input))!=null&&!header.isEmpty()){if(++count>40)throw new IOException("Too many headers");int colon=header.indexOf(':');if(colon>0)headers.put(header.substring(0,colon).toLowerCase(Locale.ROOT),header.substring(colon+1).trim());}
            if(headers.containsKey("transfer-encoding")){reply(client,400,"application/json",jsonError("Unsupported request encoding"));return;}
            String origin=headers.get("origin"),own="http://"+headers.get("host");
            if(origin!=null&&!origin.equals(own)){reply(client,403,"application/json",jsonError("Open MyHome from its own home-network address."));return;}
            if(path.startsWith("/api/")){
                String authorization=headers.getOrDefault("authorization","");
                if(!MessageDigest.isEqual(authorization.getBytes(StandardCharsets.UTF_8),("Bearer "+tv.token).getBytes(StandardCharsets.UTF_8))){reply(client,401,"application/json",jsonError("The home key is incorrect. Scan the TV's MyHome QR again."));return;}
                int length=Integer.parseInt(headers.getOrDefault("content-length","0"));if(length<0||length>32768){reply(client,413,"application/json",jsonError("Request too large"));return;}
                byte[] body=new byte[length];int offset=0,n;while(offset<length&&(n=input.read(body,offset,length-offset))!=-1)offset+=n;if(offset!=length)throw new IOException("Incomplete request");
                JSONObject data=length==0?new JSONObject():new JSONObject(new String(body,StandardCharsets.UTF_8));
                synchronized(tv){try{reply(client,200,"application/json",api(method,path,data).toString().getBytes(StandardCharsets.UTF_8));}catch(Exception error){reply(client,409,"application/json",jsonError(safeMessage(error)));}}return;
            }
            if(!method.equals("GET")&&!method.equals("HEAD")){reply(client,405,"application/json",jsonError("Method not allowed"));return;}
            if(path.equals("/health")){reply(client,200,"application/json","{\"service\":\"MyHome\",\"version\":1,\"controller\":\"tv\"}".getBytes(StandardCharsets.UTF_8));return;}
            String asset=AssetPath.fromRequest(path);
            if(asset==null){reply(client,404,"application/json",jsonError("Not found"));return;}
            try(InputStream file=context.getAssets().open(asset)){reply(client,200,mime(asset),read(file,5*1024*1024));}
            catch(FileNotFoundException missing){reply(client,404,"application/json",jsonError("Not found"));}
        }catch(Exception ignored){/* Never log connection codes, tokens, pairing codes or user text. */}
    }
    private Object api(String method,String path,JSONObject data) throws Exception {
        if(method.equals("GET")&&path.equals("/api/devices"))return new JSONArray().put(tv.snapshot());
        if(method.equals("GET")&&path.equals("/api/discover"))return new JSONArray();
        String prefix="/api/devices/this-stick";
        if(path.equals(prefix)){
            if(method.equals("GET"))return tv.snapshot();
            if(method.equals("PATCH")){tv.update(data);return tv.snapshot();}
        }
        if(method.equals("POST")){
            switch(path.substring(path.startsWith(prefix+"/")?prefix.length():path.length())){
                case "/connect":tv.connect();break;
                case "/pair/start":tv.prefs.edit().putBoolean("paired",false).apply();tv.connected=false;return tv.snapshot();
                case "/pair/finish":tv.pair(data.getString("code"),data.optInt("port",0));break;
                case "/key":tv.key(data.getString("key"),data.optInt("hold_ms",0));break;
                case "/text":tv.text(data.getString("text"));break;
                case "/launch":{
                    JSONArray apps=tv.apps();JSONObject selected=null;for(int i=0;i<apps.length();i++)if(apps.getJSONObject(i).getString("id").equals(data.optString("app_id")))selected=apps.getJSONObject(i);
                    if(selected==null)throw new IOException("That shortcut was removed.");tv.launch(selected.getString("target"));break;}
                case "/apps":{
                    String target=data.getString("target"),name=data.getString("name").trim();JSONArray apps=tv.apps();if(!TvControl.PACKAGE.matcher(target).matches()||name.isEmpty()||name.length()>80||apps.length()>=60)throw new IOException("Enter a short app name and an installed app package.");
                    JSONObject app=new JSONObject().put("id",UUID.randomUUID().toString()).put("name",name).put("target",target);apps.put(app);tv.prefs.edit().putString("apps",apps.toString()).apply();return app;}
                default:throw new IOException("This TV controller supports its own stick. Use Settings to switch home connections.");
            }
            return tv.snapshot();
        }
        if(method.equals("DELETE")&&path.startsWith(prefix+"/apps/")){
            String id=path.substring((prefix+"/apps/").length());JSONArray apps=tv.apps(),keep=new JSONArray();for(int i=0;i<apps.length();i++)if(!apps.getJSONObject(i).getString("id").equals(id))keep.put(apps.getJSONObject(i));tv.prefs.edit().putString("apps",keep.toString()).apply();return new JSONObject().put("ok",true);
        }
        throw new IOException("That action is not available on this TV controller.");
    }
    private static String safeMessage(Exception error){return error instanceof IOException?error.getMessage():"The TV controller could not complete that action. Check the connection and try again.";}
    private static byte[] jsonError(String error){try{return new JSONObject().put("error",error).toString().getBytes(StandardCharsets.UTF_8);}catch(Exception ignored){return new byte[0];}}
    private static String mime(String path){if(path.endsWith(".html"))return "text/html; charset=utf-8";if(path.endsWith(".js"))return "text/javascript";if(path.endsWith(".json")||path.endsWith(".webmanifest"))return "application/manifest+json";if(path.endsWith(".png"))return "image/png";if(path.endsWith(".webp"))return "image/webp";if(path.endsWith(".ttf"))return "font/ttf";if(path.endsWith(".ico"))return "image/x-icon";if(path.endsWith(".css"))return "text/css";return "application/octet-stream";}
    private static byte[] read(InputStream input,int limit) throws IOException{ByteArrayOutputStream result=new ByteArrayOutputStream();byte[] bytes=new byte[8192];int n;while((n=input.read(bytes))!=-1){if(result.size()+n>limit)throw new IOException("Asset too large");result.write(bytes,0,n);}return result.toByteArray();}
    private static void reply(Socket socket,int status,String type,byte[] body) throws IOException {
        OutputStream output=socket.getOutputStream();String reason=status==200?"OK":status==401?"Unauthorized":status==404?"Not Found":"Request Error";
        String headers="HTTP/1.1 "+status+" "+reason+"\r\nContent-Type: "+type+"\r\nContent-Length: "+body.length+"\r\nConnection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\n\r\n";
        output.write(headers.getBytes(StandardCharsets.ISO_8859_1));output.write(body);output.flush();
    }
}
