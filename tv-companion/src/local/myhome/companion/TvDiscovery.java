package local.myhome.companion;
import android.content.Context;
import android.net.nsd.*;
import java.net.NetworkInterface;
import java.util.*;
import java.util.concurrent.*;

/** Platform mDNS discovers only this device's own debugging service ports. */
final class TvDiscovery {
    private final NsdManager nsd;
    private final Map<String,Integer> ports=new ConcurrentHashMap<>();
    private final Map<String,String> names=new ConcurrentHashMap<>();
    private final List<NsdManager.DiscoveryListener> listeners=new ArrayList<>();
    private final ExecutorService resolver=Executors.newSingleThreadExecutor();
    private volatile boolean closed;
    TvDiscovery(Context context){nsd=(NsdManager)context.getSystemService(Context.NSD_SERVICE);}
    void start(){for(String type:new String[]{"_adb-tls-connect._tcp","_adb-tls-pairing._tcp"}){
        NsdManager.DiscoveryListener listener=new NsdManager.DiscoveryListener(){
            public void onDiscoveryStarted(String t){}
            public void onDiscoveryStopped(String t){}
            public void onStartDiscoveryFailed(String t,int e){}
            public void onStopDiscoveryFailed(String t,int e){}
            public void onServiceLost(NsdServiceInfo info){if(info.getServiceName().equals(names.get(type))){ports.remove(type);names.remove(type);}}
            public void onServiceFound(NsdServiceInfo info){if(closed)return;try{resolver.execute(()->resolve(type,info));}catch(RejectedExecutionException ignored){}}
        };
        listeners.add(listener);try{nsd.discoverServices(type+".",NsdManager.PROTOCOL_DNS_SD,listener);}catch(Exception ignored){}
    }}
    private void resolve(String type,NsdServiceInfo info){
        CountDownLatch completed=new CountDownLatch(1);
        try{nsd.resolveService(info,new NsdManager.ResolveListener(){
            public void onResolveFailed(NsdServiceInfo i,int e){completed.countDown();}
            public void onServiceResolved(NsdServiceInfo i){try{if(!closed&&i.getHost()!=null&&(i.getHost().isLoopbackAddress()||NetworkInterface.getByInetAddress(i.getHost())!=null)&&i.getPort()>0&&i.getPort()<65536){ports.put(type,i.getPort());names.put(type,i.getServiceName());}}catch(Exception ignored){}finally{completed.countDown();}}
        });completed.await(3,TimeUnit.SECONDS);}catch(Exception ignored){}
    }
    int port(String type,long wait) throws InterruptedException {long end=System.currentTimeMillis()+wait;do{Integer value=ports.get(type);if(value!=null)return value;Thread.sleep(100);}while(!closed&&System.currentTimeMillis()<end);return 0;}
    void close(){closed=true;for(NsdManager.DiscoveryListener listener:listeners)try{nsd.stopServiceDiscovery(listener);}catch(Exception ignored){}resolver.shutdownNow();}
}
