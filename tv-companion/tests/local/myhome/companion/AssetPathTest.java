package local.myhome.companion;
public final class AssetPathTest {
    public static void main(String[] args) {
        String font="/assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf";
        check(font,"www"+font);
        check(font.replace("@expo","%40expo"),"www"+font);
        check(font+"?v=1","www"+font);
        check("/","www/index.html");
        check("/myhome-icon.png","www/myhome-icon.png");
        for(String invalid:new String[]{"/../controller.xml","/%2e%2e/controller.xml","/%252e%252e/controller.xml","/assets/%5csecret","/assets/%00font.ttf","/assets/%zz","https://other.example/file","/assets/../../controller.xml"})check(invalid,null);
        System.out.println("PASS: original/encoded Expo scoped fonts load; traversal, malformed encodings and nonlocal paths are rejected.");
    }
    private static void check(String path,String expected){String actual=AssetPath.fromRequest(path);if(!java.util.Objects.equals(actual,expected))throw new AssertionError(path+" => "+actual);}
}
