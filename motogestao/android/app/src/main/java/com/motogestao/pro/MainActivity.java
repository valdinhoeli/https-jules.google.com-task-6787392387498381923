package com.motogestao.pro;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.location.LocationManagerCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * MotoGestão PRO - app Android.
 * Carrega o app web (assets/index.html) numa WebView e oferece uma ponte
 * (window.AndroidBridge) para recursos nativos: salvar/compartilhar arquivos,
 * imprimir/salvar PDF, lembretes com notificação, GPS dos postos, vibrar e abrir links externos.
 */
public class MainActivity extends AppCompatActivity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/assets/index.html";

    private WebView webView;
    // Navegação por voz: leitor de voz do Android em português do Brasil
    private TextToSpeech tts;
    private int ttsState = 0; // 0 iniciando, 1 pronto, -1 sem voz em português, -2 sem leitor de voz
    private String ttsPending;
    private boolean ttsPendingFlush = true;
    private AudioFocusRequest focusRequest;
    private FrameLayout root;
    private WebView printWebView;
    private ValueCallback<Uri[]> filePathCallback;
    private ActivityResultLauncher<String[]> filePicker;
    private ActivityResultLauncher<String> imagePicker;
    private ActivityResultLauncher<Uri> photoTaker;
    private Uri photoUri;
    private ActivityResultLauncher<String> micPermission;
    private PermissionRequest micRequest;
    private ActivityResultLauncher<String> notificationPermission;
    private ActivityResultLauncher<String[]> locationPermission;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;

    // Localização nativa (GPS + rede) para marcar postos: mais confiável que o GPS da WebView
    private static final long GEO_TIMEOUT_MS = 30000;   // tempo máximo esperando o sinal
    private static final long GEO_SETTLE_MS = 6000;     // após a 1ª posição, espera uma mais precisa
    private static final float GEO_GOOD_ACCURACY = 50f; // precisão boa o suficiente (metros)
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final List<String> geoPending = new ArrayList<>();
    private long geoMaxAge;
    private boolean geoWaitingPermission;
    private String tripPendingId;
    private boolean tripPendingWork;
    private float tripPendingMinSpd;

    // Localização contínua para o mapa da tela de Viagens (só com o app aberto nessa tela)
    private boolean watchWanted;
    private boolean watchWaitingPermission;
    private LocationListener watchListener;
    private long watchLastGoodFix;
    private boolean geoActive;
    private Location geoBest;
    private Location geoLast;
    private LocationListener geoListener;
    private final Runnable geoTimeoutTask = this::onGeoTimeout;
    private final Runnable geoSettleTask = () -> { if (geoBest != null) deliverLocation(geoBest); };
    private String pendingPage;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Desenha atrás das barras do sistema e aplica os recuos como padding
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        applyNativeTheme("light");

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setGeolocationEnabled(true);
        // identifica o app nos pedidos de mapa (exigência do OpenStreetMap)
        s.setUserAgentString(s.getUserAgentString() + " MotoGestaoPRO/" + appVersion());

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (HOST.equals(uri.getHost())) return false;
                openExternal(uri.toString());
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (pendingPage != null) {
                    goToPage(pendingPage);
                    pendingPage = null;
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                // fotos (tela de Socorro): câmera quando a página pede "capture", senão a galeria
                boolean image = false;
                for (String t : params.getAcceptTypes()) if (t != null && t.startsWith("image/")) image = true;
                if (image) {
                    try {
                        if (params.isCaptureEnabled()) {
                            File dir = new File(getCacheDir(), "photos");
                            if (!dir.exists()) dir.mkdirs();
                            File f = new File(dir, "foto_" + System.currentTimeMillis() + ".jpg");
                            photoUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
                            photoTaker.launch(photoUri);
                        } else {
                            imagePicker.launch("image/*");
                        }
                        return true;
                    } catch (Exception e) {
                        filePathCallback.onReceiveValue(null);
                        filePathCallback = null;
                        return false;
                    }
                }
                try {
                    filePicker.launch(new String[]{"application/json", "text/plain", "application/octet-stream", "*/*"});
                } catch (ActivityNotFoundException e) {
                    filePathCallback.onReceiveValue(null);
                    filePathCallback = null;
                    return false;
                }
                return true;
            }

            /** Microfone para "Ouvir o motor": pede a permissão do Android se preciso. */
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                boolean audio = false;
                for (String r : request.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
                if (!audio) { request.deny(); return; }
                runOnUiThread(() -> {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        if (micRequest != null) micRequest.deny();
                        micRequest = request;
                        micPermission.launch(Manifest.permission.RECORD_AUDIO);
                    }
                });
            }

            /** GPS para marcar o posto de combustível: pede a permissão do Android se preciso. */
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                    return;
                }
                geoOrigin = origin;
                geoCallback = callback;
                locationPermission.launch(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION});
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle(R.string.app_name)
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle(R.string.app_name)
                        .setMessage(message)
                        .setPositiveButton("Sim", (d, w) -> result.confirm())
                        .setNegativeButton("Cancelar", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, JsPromptResult result) {
                final EditText input = new EditText(MainActivity.this);
                input.setText(defaultValue);
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle(R.string.app_name)
                        .setMessage(message)
                        .setView(input)
                        .setPositiveButton("OK", (d, w) -> result.confirm(input.getText().toString()))
                        .setNegativeButton("Cancelar", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }
        });

        filePicker = registerForActivityResult(new ActivityResultContracts.OpenDocument(), uri -> {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
                filePathCallback = null;
            }
        });

        imagePicker = registerForActivityResult(new ActivityResultContracts.GetContent(), uri -> {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
                filePathCallback = null;
            }
        });
        photoTaker = registerForActivityResult(new ActivityResultContracts.TakePicture(), ok -> {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(ok != null && ok && photoUri != null ? new Uri[]{photoUri} : null);
                filePathCallback = null;
            }
        });
        micPermission = registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            if (micRequest == null) return;
            if (granted) micRequest.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else {
                micRequest.deny();
                Toast.makeText(this, "Permita o microfone para o app ouvir o motor", Toast.LENGTH_LONG).show();
            }
            micRequest = null;
        });

        notificationPermission = registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
            if (!granted) Toast.makeText(this, "Ative as notificações nas configurações para receber lembretes", Toast.LENGTH_LONG).show();
        });
        locationPermission = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), result -> {
            boolean granted = hasLocationPermission();
            if (geoCallback != null) {
                geoCallback.invoke(geoOrigin, granted, false);
                geoCallback = null;
                geoOrigin = null;
            }
            if (geoWaitingPermission) {
                geoWaitingPermission = false;
                if (granted) beginLocation();
                else deliverGeoError(deniedCode());
            }
            if (watchWaitingPermission) {
                watchWaitingPermission = false;
                if (granted) startLocationWatch();
                else sendWatch("{\"error\":\"" + deniedCode() + "\"}");
            }
            if (tripPendingId != null) {
                String id = tripPendingId;
                tripPendingId = null;
                if (granted) beginTrip(id, tripPendingWork, tripPendingMinSpd);
                else sendJsResult(id, "{\"error\":\"" + deniedCode() + "\"}");
            }
        });
        Reminders.ensureChannel(this);

        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");

        // Botão voltar: fecha modal/menu ou volta ao Painel antes de sair
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript(
                        "(window.handleAndroidBack && window.handleAndroidBack()) ? '1' : '0'",
                        value -> {
                            if (!"\"1\"".equals(value)) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                                setEnabled(true);
                            }
                        });
            }
        });

        pendingPage = pageFromIntent(getIntent());
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String page = pageFromIntent(intent);
        if (page != null) goToPage(page);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (watchWanted) startLocationWatch();
    }

    @Override
    protected void onPause() {
        super.onPause();
        stopLocationWatch(); // sem GPS contínuo com o app em segundo plano (economiza bateria)
        // garante que os dados sejam gravados ao sair do app
        webView.evaluateJavascript("try{if(typeof APP!=='undefined'&&APP.user)persist();}catch(e){}", null);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
        stopLocationUpdates();
        stopLocationWatch();
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidBridge");
            webView.destroy();
        }
        super.onDestroy();
    }

    private String pageFromIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return null;
        Uri data = intent.getData();
        if (!"motogestao".equals(data.getScheme())) return null;
        String page = data.getLastPathSegment();
        return page != null && page.matches("[a-z]+") ? page : null;
    }

    private void goToPage(String page) {
        webView.evaluateJavascript("try{if(typeof APP!=='undefined'&&APP.user)navigateTo('" + page + "')}catch(e){}", null);
    }

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasFineLocation() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    /** Pedido de localização vindo do JS. Pedidos simultâneos recebem a mesma posição. */
    private void requestNativeLocation(String id, long maxAgeMs) {
        if (geoPending.isEmpty()) geoMaxAge = maxAgeMs;
        else geoMaxAge = Math.min(geoMaxAge, maxAgeMs);
        geoPending.add(id);
        if (geoActive || geoWaitingPermission) return;
        if (!hasLocationPermission()) {
            geoWaitingPermission = true;
            locationPermission.launch(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION});
            return;
        }
        beginLocation();
    }

    @SuppressLint("MissingPermission")
    private void beginLocation() {
        LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) { deliverGeoError("unavailable"); return; }
        if (!hasLocationPermission()) { deliverGeoError("denied"); return; }
        if (!LocationManagerCompat.isLocationEnabled(lm)) { deliverGeoError("off"); return; }

        // Última posição conhecida de qualquer fonte (serve de resposta rápida ou de reserva)
        geoLast = null;
        for (String p : lm.getAllProviders()) {
            try {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (geoLast == null || l.getTime() > geoLast.getTime())) geoLast = l;
            } catch (Exception ignored) {
            }
        }
        if (geoLast != null && geoMaxAge > 0 && ageMs(geoLast) <= geoMaxAge) {
            deliverLocation(geoLast);
            return;
        }

        List<String> providers = new ArrayList<>();
        if (hasFineLocation() && lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) providers.add(LocationManager.GPS_PROVIDER);
        if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) providers.add(LocationManager.NETWORK_PROVIDER);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && lm.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
            providers.add(LocationManager.FUSED_PROVIDER);
        }
        if (providers.isEmpty()) {
            if (geoLast != null && ageMs(geoLast) <= 10 * 60000) deliverLocation(geoLast);
            else deliverGeoError("off");
            return;
        }

        geoActive = true;
        geoBest = null;
        // todos os métodos implementados: em Android < 11 eles não têm implementação padrão
        geoListener = new LocationListener() {
            @Override public void onLocationChanged(Location l) { onGeoFix(l); }
            @Override public void onProviderEnabled(String provider) { }
            @Override public void onProviderDisabled(String provider) { }
            @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
        };
        int started = 0;
        for (String p : providers) {
            try {
                lm.requestLocationUpdates(p, 1000, 0, geoListener, Looper.getMainLooper());
                started++;
            } catch (Exception ignored) {
            }
        }
        if (started == 0) {
            stopLocationUpdates();
            deliverGeoError("unavailable");
            return;
        }
        mainHandler.postDelayed(geoTimeoutTask, GEO_TIMEOUT_MS);
    }

    private void onGeoFix(Location l) {
        if (!geoActive || l == null) return;
        boolean first = geoBest == null;
        if (first || l.getAccuracy() < geoBest.getAccuracy()) geoBest = l;
        if (geoBest.hasAccuracy() && geoBest.getAccuracy() <= GEO_GOOD_ACCURACY) {
            deliverLocation(geoBest);
        } else if (first) {
            mainHandler.postDelayed(geoSettleTask, GEO_SETTLE_MS);
        }
    }

    private void onGeoTimeout() {
        if (!geoActive) return;
        if (geoBest != null) deliverLocation(geoBest);
        else if (geoLast != null && ageMs(geoLast) <= 30 * 60000) deliverLocation(geoLast);
        else deliverGeoError("timeout");
    }

    private static long ageMs(Location l) {
        return Math.max(0, System.currentTimeMillis() - l.getTime());
    }

    private void stopLocationUpdates() {
        mainHandler.removeCallbacks(geoTimeoutTask);
        mainHandler.removeCallbacks(geoSettleTask);
        if (geoListener != null) {
            LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            try {
                if (lm != null) lm.removeUpdates(geoListener);
            } catch (Exception ignored) {
            }
            geoListener = null;
        }
        geoActive = false;
    }

    private void deliverLocation(Location l) {
        try {
            JSONObject o = new JSONObject();
            o.put("lat", l.getLatitude());
            o.put("lng", l.getLongitude());
            o.put("acc", l.hasAccuracy() ? l.getAccuracy() : 0);
            o.put("age", ageMs(l));
            o.put("provider", l.getProvider());
            o.put("approx", !hasFineLocation());
            sendGeoResult(o.toString());
        } catch (Exception e) {
            deliverGeoError("unavailable");
        }
    }

    private void deliverGeoError(String code) {
        sendGeoResult("{\"error\":\"" + code + "\"}");
    }

    private void sendGeoResult(String json) {
        stopLocationUpdates();
        for (String id : geoPending) sendJsResult(id, json);
        geoPending.clear();
    }

    private void sendJsResult(String id, String json) {
        webView.evaluateJavascript("window.__nativeGeoResult&&window.__nativeGeoResult('" + id + "'," + JSONObject.quote(json) + ")", null);
    }

    /** Permissão negada; sem o pedido de justificativa = "não perguntar de novo": só pelas configurações. */
    private String deniedCode() {
        boolean permanent = !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION)
                && !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION);
        return permanent ? "denied_forever" : "denied";
    }

    /* ---------- Localização contínua (mapa ao vivo) ---------- */

    @SuppressLint("MissingPermission")
    private void startLocationWatch() {
        if (watchListener != null) return;
        if (!hasLocationPermission()) {
            if (!watchWaitingPermission) {
                watchWaitingPermission = true;
                locationPermission.launch(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION});
            }
            return;
        }
        LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) { sendWatch("{\"error\":\"unavailable\"}"); return; }
        if (!LocationManagerCompat.isLocationEnabled(lm)) { sendWatch("{\"error\":\"off\"}"); return; }
        // começa com a última posição conhecida (até 2 min), para o mapa abrir já no lugar certo
        Location last = null;
        for (String p : lm.getAllProviders()) {
            try {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (last == null || l.getTime() > last.getTime())) last = l;
            } catch (Exception ignored) {
            }
        }
        if (last != null && ageMs(last) <= 120000) sendWatchFix(last);
        watchListener = new LocationListener() {
            @Override public void onLocationChanged(Location l) { onWatchFix(l); }
            @Override public void onProviderEnabled(String provider) { }
            @Override public void onProviderDisabled(String provider) { }
            @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
        };
        int started = 0;
        try {
            if (hasFineLocation() && lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, watchListener, Looper.getMainLooper());
                started++;
            }
        } catch (Exception ignored) {
        }
        try {
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 3000, 0, watchListener, Looper.getMainLooper());
                started++;
            }
        } catch (Exception ignored) {
        }
        if (started == 0) {
            watchListener = null;
            sendWatch("{\"error\":\"off\"}");
        }
    }

    private void onWatchFix(Location l) {
        boolean gps = LocationManager.GPS_PROVIDER.equals(l.getProvider());
        // com GPS bom recente, ignora a posição pela rede (menos precisa)
        if (!gps && System.currentTimeMillis() - watchLastGoodFix < 10000) return;
        if (gps && l.hasAccuracy() && l.getAccuracy() <= 50) watchLastGoodFix = System.currentTimeMillis();
        sendWatchFix(l);
    }

    private void sendWatchFix(Location l) {
        try {
            JSONObject o = new JSONObject();
            o.put("lat", l.getLatitude());
            o.put("lng", l.getLongitude());
            o.put("acc", l.hasAccuracy() ? l.getAccuracy() : 0);
            if (l.hasSpeed()) o.put("spd", l.getSpeed());
            if (l.hasBearing()) o.put("brg", l.getBearing());
            o.put("age", ageMs(l));
            o.put("approx", !hasFineLocation());
            sendWatch(o.toString());
        } catch (Exception ignored) {
        }
    }

    private void sendWatch(String json) {
        webView.evaluateJavascript("window.__nativeLocWatch&&window.__nativeLocWatch(" + JSONObject.quote(json) + ")", null);
    }

    private void stopLocationWatch() {
        if (watchListener != null) {
            LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            try {
                if (lm != null) lm.removeUpdates(watchListener);
            } catch (Exception ignored) {
            }
            watchListener = null;
        }
    }

    /* ---------- Gravação de viagem ---------- */

    private void requestTripStart(String id, boolean work, float minSpd) {
        if (TripStore.isActive(this)) {
            sendJsResult(id, "{\"ok\":true}");
            return;
        }
        if (!hasLocationPermission()) {
            tripPendingId = id;
            tripPendingWork = work;
            tripPendingMinSpd = minSpd;
            locationPermission.launch(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION});
            return;
        }
        beginTrip(id, work, minSpd);
    }

    private void beginTrip(String id, boolean work, float minSpd) {
        LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) { sendJsResult(id, "{\"error\":\"unavailable\"}"); return; }
        if (!LocationManagerCompat.isLocationEnabled(lm)) { sendJsResult(id, "{\"error\":\"off\"}"); return; }
        TripStore.begin(this, work, minSpd);
        try {
            TripService.start(this);
        } catch (Exception e) {
            TripStore.clear(this);
            sendJsResult(id, "{\"error\":\"unavailable\"}");
            return;
        }
        // Android 13+: sem esta permissão a notificação "Gravando viagem" fica escondida
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS);
        }
        sendJsResult(id, "{\"ok\":true,\"approx\":" + !hasFineLocation() + "}");
    }

    private boolean batteryOptimized() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName());
    }

    @SuppressLint("BatteryLife")
    private void openBatteryOptimization() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            openSettingsScreen(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        }
    }

    private String appVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    private void openSettingsScreen(Intent i) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Não foi possível abrir as configurações", Toast.LENGTH_SHORT).show();
        }
    }

    private void openExternal(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Nenhum app para abrir este link", Toast.LENGTH_SHORT).show();
        }
    }

    private void applyNativeTheme(String theme) {
        int color;
        boolean light;
        switch (theme == null ? "" : theme) {
            case "dark": color = Color.parseColor("#151A28"); light = false; break;
            case "night": color = Color.parseColor("#0A0A0A"); light = false; break;
            default: color = Color.WHITE; light = true; break;
        }
        root.setBackgroundColor(color);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setAppearanceLightStatusBars(light);
        c.setAppearanceLightNavigationBars(light);
    }

    private static String safeName(String name) {
        String n = name == null ? "arquivo" : name.replaceAll("[\\\\/:*?\"<>|]", "_");
        return n.isEmpty() ? "arquivo" : n;
    }

    /* ---------- voz (TextToSpeech) ---------- */
    private void ensureTts() {
        if (tts != null) return;
        ttsState = 0;
        tts = new TextToSpeech(this, status -> runOnUiThread(() -> {
            if (status != TextToSpeech.SUCCESS || tts == null) { ttsState = -2; return; }
            int r = tts.setLanguage(new Locale("pt", "BR"));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                r = tts.setLanguage(new Locale("pt"));
            }
            ttsState = (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) ? -1 : 1;
            tts.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { if (tts != null && !tts.isSpeaking()) releaseAudioFocus(); }
                @Override public void onError(String id) { releaseAudioFocus(); }
            });
            if (ttsState == 1 && ttsPending != null) { speakNow(ttsPending, ttsPendingFlush); ttsPending = null; }
        }));
    }

    private void speakNow(String text, boolean flush) {
        if (tts == null || ttsState != 1) return;
        requestAudioFocus(); // abaixa a música enquanto fala
        Bundle params = new Bundle();
        params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
        tts.speak(text, flush ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, params, "mg" + System.nanoTime());
    }

    private void requestAudioFocus() {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (focusRequest == null) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                        .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                        .build();
            }
            am.requestAudioFocus(focusRequest);
        } else {
            am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        }
    }

    private void releaseAudioFocus() {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) { if (focusRequest != null) am.abandonAudioFocusRequest(focusRequest); }
        else am.abandonAudioFocus(null);
    }

    /* ---------- impressão digital (BiometricPrompt) ---------- */
    private static final int BIO_AUTH = BiometricManager.Authenticators.BIOMETRIC_WEAK;

    private String bioStatusNow() {
        switch (BiometricManager.from(this).canAuthenticate(BIO_AUTH)) {
            case BiometricManager.BIOMETRIC_SUCCESS: return "ok";
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED: return "unenrolled";
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE: return "none";
            default: return "unavailable";
        }
    }

    private void sendBioResult(String id, String res) {
        webView.evaluateJavascript("window.__bioResult&&window.__bioResult(" + JSONObject.quote(id) + "," + JSONObject.quote(res) + ")", null);
    }

    private void startBioPrompt(String id, String title, String subtitle) {
        BiometricPrompt prompt = new BiometricPrompt(this, ContextCompat.getMainExecutor(this), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { sendBioResult(id, "ok"); }
            @Override public void onAuthenticationError(int code, CharSequence msg) {
                String res;
                if (code == BiometricPrompt.ERROR_NEGATIVE_BUTTON) res = "fallback";           // "Usar senha"
                else if (code == BiometricPrompt.ERROR_USER_CANCELED || code == BiometricPrompt.ERROR_CANCELED) res = "cancel";
                else if (code == BiometricPrompt.ERROR_LOCKOUT || code == BiometricPrompt.ERROR_LOCKOUT_PERMANENT) res = "lockout";
                else res = "error";
                sendBioResult(id, res);
            }
            // dedo não reconhecido: o próprio aviso do Android pede para tentar de novo
            @Override public void onAuthenticationFailed() {}
        });
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title == null || title.isEmpty() ? getString(R.string.app_name) : title)
                .setSubtitle(subtitle == null ? "" : subtitle)
                .setNegativeButtonText("Usar senha")
                .setAllowedAuthenticators(BIO_AUTH)
                .setConfirmationRequired(false)
                .build();
        prompt.authenticate(info);
    }

    /** Métodos expostos ao JavaScript como window.AndroidBridge */
    public class Bridge {

        /** Salva em Downloads/MotoGestao. Retorna o local ou "ERRO: ...". */
        @JavascriptInterface
        public String saveFile(String name, String mime, String content) {
            String fileName = safeName(name);
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Downloads.MIME_TYPE, mime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MotoGestao");
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return "ERRO: não foi possível criar o arquivo";
                    try (OutputStream os = resolver.openOutputStream(uri)) {
                        if (os == null) return "ERRO: não foi possível gravar";
                        os.write(bytes);
                    }
                    return "Downloads/MotoGestao/" + fileName;
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "MotoGestao");
                    if (!dir.exists() && !dir.mkdirs()) return "ERRO: pasta indisponível";
                    File f = new File(dir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(f)) {
                        fos.write(bytes);
                    }
                    return f.getAbsolutePath();
                }
            } catch (Exception e) {
                return "ERRO: " + e.getMessage();
            }
        }

        /** Abre a folha de compartilhamento (Drive, WhatsApp, e-mail...) com o arquivo. */
        @JavascriptInterface
        public void shareFile(String name, String mime, String content, String title) {
            try {
                File dir = new File(getCacheDir(), "shared");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, safeName(name));
                try (FileOutputStream fos = new FileOutputStream(f)) {
                    fos.write(content.getBytes(StandardCharsets.UTF_8));
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.putExtra(Intent.EXTRA_SUBJECT, title);
                send.putExtra(Intent.EXTRA_TITLE, title);
                send.setClipData(ClipData.newRawUri(title, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(send, title)));
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Erro ao compartilhar: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }

        /** Compartilha um arquivo binário (foto da peça) recebido em Base64. */
        @JavascriptInterface
        public void shareFileBase64(String name, String mime, String base64) {
            try {
                File dir = new File(getCacheDir(), "shared");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, safeName(name));
                try (FileOutputStream fos = new FileOutputStream(f)) {
                    fos.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT));
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(ClipData.newRawUri(name, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(send, getString(R.string.app_name))));
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Erro ao compartilhar: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }

        @JavascriptInterface
        public void shareText(String text) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> startActivity(Intent.createChooser(send, getString(R.string.app_name))));
        }

        /** Abre a tela de impressão do Android (permite "Salvar como PDF"). */
        @JavascriptInterface
        public void printHtml(String html, String jobName) {
            runOnUiThread(() -> {
                printWebView = new WebView(MainActivity.this);
                printWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                        String job = safeName(jobName);
                        pm.print(job, view.createPrintDocumentAdapter(job),
                                new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                    }
                });
                printWebView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            });
        }

        /** "ok", "unenrolled" (sem digital cadastrada), "none" (sem leitor) ou "unavailable" */
        @JavascriptInterface
        public String bioStatus() { return bioStatusNow(); }

        /** Pede a digital; responde em window.__bioResult(id, "ok"|"fallback"|"cancel"|"lockout"|"error"|"unavailable") */
        @JavascriptInterface
        public void bioAuth(String id, String title, String subtitle) {
            runOnUiThread(() -> {
                if (!"ok".equals(bioStatusNow())) { sendBioResult(id, "unavailable"); return; }
                try { startBioPrompt(id, title, subtitle); } catch (Exception e) { sendBioResult(id, "error"); }
            });
        }

        /** Mapa maior: esconde as barras do Android (deslizar da borda mostra de novo) */
        @JavascriptInterface
        public void setFullscreen(boolean on) {
            runOnUiThread(() -> {
                WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                if (on) {
                    c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    c.hide(WindowInsetsCompat.Type.systemBars());
                } else {
                    c.show(WindowInsetsCompat.Type.systemBars());
                }
            });
        }

        /** Fecha o app (depois de a pessoa confirmar); a gravação da viagem continua no serviço */
        @JavascriptInterface
        public void exitApp() { runOnUiThread(() -> finish()); }

        /** Fala o texto em português (navegação por voz). flush = interrompe o que estiver falando. */
        @JavascriptInterface
        public void speak(String text, boolean flush) {
            if (text == null || text.trim().isEmpty()) return;
            runOnUiThread(() -> {
                ensureTts();
                if (ttsState == 1) speakNow(text, flush);
                else if (ttsState == 0) { ttsPending = text; ttsPendingFlush = flush; }
            });
        }

        @JavascriptInterface
        public void stopSpeaking() { runOnUiThread(() -> { if (tts != null) tts.stop(); releaseAudioFocus(); }); }

        /** "ok", "init", "missing" (sem voz em português) ou "none" (sem leitor de voz) */
        @JavascriptInterface
        public String ttsStatus() {
            runOnUiThread(MainActivity.this::ensureTts);
            return ttsState == 1 ? "ok" : ttsState == 0 ? "init" : ttsState == -1 ? "missing" : "none";
        }

        /** Abre as configurações de "Conversão de texto em voz" para instalar a voz em português */
        @JavascriptInterface
        public void openTtsSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent("com.android.settings.TTS_SETTINGS");
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (ActivityNotFoundException e) {
                    try {
                        Intent i = new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA);
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (ActivityNotFoundException e2) {
                        Toast.makeText(MainActivity.this, "Abra Configurações > Idioma > Conversão de texto em voz", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** Padrão no formato do navigator.vibrate: "50" ou "50,50,50" (vibra, pausa, vibra...). */
        @JavascriptInterface
        public void vibrate(String pattern) {
            try {
                String[] parts = pattern.split(",");
                long[] timings = new long[parts.length + 1];
                timings[0] = 0;
                for (int i = 0; i < parts.length; i++) timings[i + 1] = Long.parseLong(parts[i].trim());
                Vibrator v;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    v = vm.getDefaultVibrator();
                } else {
                    v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                }
                if (v == null || !v.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createWaveform(timings, -1));
                } else {
                    v.vibrate(timings, -1);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void openUrl(String url) {
            runOnUiThread(() -> openExternal(url));
        }

        /** Abre o link num app específico (ex.: OsmAnd), tentando os pacotes na ordem; senão, o Android escolhe. */
        @JavascriptInterface
        public void openInApp(String url, String packages) {
            runOnUiThread(() -> {
                for (String pkg : (packages == null ? "" : packages).split(",")) {
                    if (pkg.trim().isEmpty()) continue;
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        i.setPackage(pkg.trim());
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                        return;
                    } catch (ActivityNotFoundException e) { /* app não instalado: tenta o próximo */ }
                }
                openExternal(url);
            });
        }

        @JavascriptInterface
        public void setTheme(String theme) {
            runOnUiThread(() -> applyNativeTheme(theme));
        }

        @JavascriptInterface
        public String getVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        /** Recebe a lista de lembretes [{at, title, text}] calculada pelo app web. */
        @JavascriptInterface
        public int scheduleReminders(String json) {
            return Reminders.schedule(MainActivity.this, json);
        }

        /** Localização para os postos. A resposta chega em window.__nativeGeoResult(id, json). */
        @JavascriptInterface
        public void getLocation(String id, int maxAgeMs) {
            if (id == null || !id.matches("[A-Za-z0-9_]{1,32}")) return;
            runOnUiThread(() -> requestNativeLocation(id, Math.max(0, maxAgeMs)));
        }

        @JavascriptInterface
        public void openLocationSettings() {
            runOnUiThread(() -> openSettingsScreen(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)));
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> openSettingsScreen(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getPackageName(), null))));
        }

        /** Liga/desliga a localização contínua do mapa. As posições chegam em window.__nativeLocWatch(json). */
        @JavascriptInterface
        public void locWatch(boolean on) {
            runOnUiThread(() -> {
                watchWanted = on;
                if (on) startLocationWatch();
                else stopLocationWatch();
            });
        }

        /** Começa a gravar a viagem. A resposta chega em window.__nativeGeoResult(id, json). */
        @JavascriptInterface
        public void tripStart(String id) {
            if (id == null || !id.matches("[A-Za-z0-9_]{1,32}")) return;
            runOnUiThread(() -> requestTripStart(id, false, 0f));
        }

        /** Modo trabalho: grava o dia todo, marcando o percurso só acima de minKmh (km/h). */
        @JavascriptInterface
        public void tripStartWork(String id, double minKmh) {
            if (id == null || !id.matches("[A-Za-z0-9_]{1,32}")) return;
            float min = (float) (Math.max(1, Math.min(60, minKmh)) / 3.6);
            runOnUiThread(() -> requestTripStart(id, true, min));
        }

        /** Situação da gravação: ativa, km, velocidade, sinal do GPS... */
        @JavascriptInterface
        public String tripStatus() {
            JSONObject o = TripStore.status(MainActivity.this);
            try {
                o.put("approx", hasLocationPermission() && !hasFineLocation());
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        /** Pontos gravados a partir do índice "from" (mini mapa durante a viagem). */
        @JavascriptInterface
        public String tripPoints(int from) {
            return TripStore.points(MainActivity.this, Math.max(0, from));
        }

        /** Encerra e devolve {start, end, points:[[t, lat, lng, precisão, velocidade]...]}. */
        @JavascriptInterface
        public String tripStop() {
            String r = TripStore.take(MainActivity.this);
            TripService.stop(MainActivity.this);
            return r;
        }

        @JavascriptInterface
        public void tripDiscard() {
            TripStore.clear(MainActivity.this);
            TripService.stop(MainActivity.this);
        }

        /** true = o Android pode pausar a gravação com a tela desligada (economia de bateria). */
        @JavascriptInterface
        public boolean batteryOptimized() {
            return MainActivity.this.batteryOptimized();
        }

        @JavascriptInterface
        public void openBatterySettings() {
            runOnUiThread(MainActivity.this::openBatteryOptimization);
        }

        /** Android 13+: pede a permissão de notificações (uma vez). */
        @JavascriptInterface
        public void requestNotificationPermission() {
            if (Build.VERSION.SDK_INT < 33) return;
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED) return;
            runOnUiThread(() -> notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS));
        }
    }
}
