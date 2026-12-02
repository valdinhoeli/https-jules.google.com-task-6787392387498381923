# Mantém os métodos chamados pelo JavaScript
-keepclassmembers class com.motogestao.pro.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
