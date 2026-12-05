package local.myhome.companion;
import java.net.URLDecoder;

/** Canonicalize bundled asset URLs, including Expo's @-scoped font directories. */
final class AssetPath {
    static String fromRequest(String request) {
        try {
            String path=URLDecoder.decode(request.split("\\?",2)[0],"UTF-8");
            if(path.equals("/"))path="/index.html";
            if(path.contains("..")||path.contains("\\")||!path.matches("/[A-Za-z0-9_@./-]+"))return null;
            return "www"+path;
        }catch(Exception invalid){return null;}
    }
}
