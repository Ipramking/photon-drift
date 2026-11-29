package com.photondrift.game;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String ASSET_PREFIX = "/assets/";
    private static final String START_URL = "https://" + ASSET_HOST + "/assets/www/index.html";

    private WebView webView;
    private Vibrator vibrator;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        // Cooler phones (owner, 2026-11-28): ask for a 60 Hz display so a 90/120 Hz screen does not
        // make the GPU draw twice as often, and use sustained-performance mode where the phone has it
        // (steady clocks instead of a hot burst followed by throttling).
        WindowManager.LayoutParams rate = window.getAttributes();
        rate.preferredRefreshRate = 60f;
        window.setAttributes(rate);
        android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null && pm.isSustainedPerformanceModeSupported()) {
            window.setSustainedPerformanceMode(true);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            if (vm != null) {
                vibrator = vm.getDefaultVibrator();
            }
        } else {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#050312"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);
        webView.setLongClickable(false);
        webView.setOnLongClickListener(v -> true);
        webView.setHapticFeedbackEnabled(false);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new AndroidNativeBridge(), "AndroidBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new OfflineAssetWebViewClient());

        setContentView(webView);
        applyImmersiveMode();
        registerBackHandler();

        webView.loadUrl(START_URL);
    }

    private void registerBackHandler() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                new OnBackInvokedCallback() {
                    @Override
                    public void onBackInvoked() {
                        handleHardwareBack();
                    }
                }
            );
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleHardwareBack();
    }

    private void handleHardwareBack() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
            "(function(){ return !!(window.PhotonAndroidBridge && window.PhotonAndroidBridge.onBackPressed()); })()",
            value -> {
                if (!"true".equals(value)) {
                    finish();
                }
            }
        );
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.evaluateJavascript(
                "(function(){ if (window.PhotonAndroidBridge) window.PhotonAndroidBridge.onPauseLifecycle(); })()",
                null
            );
            webView.onPause();
            webView.pauseTimers(); // stop JS timers while backgrounded (AUDIT M8)
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.resumeTimers();
            webView.onResume();
        }
        applyImmersiveMode();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            View decorView = getWindow().getDecorView();
            decorView.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
            );
        }
    }

    private final class AndroidNativeBridge {
        /** Hell 2.0: fights turn the screen to landscape, runs and menus stay portrait. */
        @JavascriptInterface
        public void setOrientation(final String kind) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    setRequestedOrientation("landscape".equals(kind)
                            ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                            : ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
                }
            });
        }

        /** Plays a multi-pulse pattern "on,off,on,..." in ms (AUDIT B9). */
        @JavascriptInterface
        public void vibratePattern(String csv) {
            if (vibrator == null || !vibrator.hasVibrator() || csv == null) return;
            try {
                String[] parts = csv.split(",");
                int n = Math.min(parts.length, 12);
                long[] timings = new long[n + 1];
                timings[0] = 0; // no initial delay; then alternating on/off
                for (int i = 0; i < n; i++) {
                    timings[i + 1] = Math.max(1, Math.min(300, Long.parseLong(parts[i].trim())));
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, -1));
                } else {
                    vibrator.vibrate(timings, -1);
                }
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public void vibrate(int durationMs) {
            if (vibrator == null || !vibrator.hasVibrator()) return;
            int clamped = Math.max(5, Math.min(200, durationMs));
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    @SuppressWarnings("deprecation")
                    long ms = clamped;
                    vibrator.vibrate(ms);
                }
            } catch (Throwable ignored) {
            }
        }

        /**
         * Photo mode and run clips (M8): saves a picture to Pictures/PhotonDrift or a clip to
         * Movies/PhotonDrift. Returns "saved", "saved-app" (older phones: the app's own folder)
         * or "error".
         */
        @JavascriptInterface
        public String saveMedia(String base64, String mime, String name) {
            Uri uri = writeMedia(base64, mime, name);
            if (uri == null) return "error";
            return Build.VERSION.SDK_INT >= 29 ? "saved" : "saved-app";
        }

        /** Saves the file, then opens the Android share sheet for it. */
        @JavascriptInterface
        public String shareMedia(String base64, String mime, String name, String text) {
            final Uri uri = writeMedia(base64, mime, name);
            if (uri == null) return "error";
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT < 29) {
                        // older phones only have a file:// path for the app folder
                        android.os.StrictMode.setVmPolicy(new android.os.StrictMode.VmPolicy.Builder().build());
                    }
                    android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
                    send.setType(mime);
                    send.putExtra(android.content.Intent.EXTRA_STREAM, uri);
                    if (text != null && !text.isEmpty()) send.putExtra(android.content.Intent.EXTRA_TEXT, text);
                    send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(android.content.Intent.createChooser(send, "Share"));
                } catch (Throwable ignored) {
                }
            });
            return "shared";
        }
    }

    private Uri writeMedia(String base64, String mime, String name) {
        try {
            byte[] data = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
            boolean video = mime != null && mime.startsWith("video/");
            if (Build.VERSION.SDK_INT >= 29) {
                android.content.ContentValues values = new android.content.ContentValues();
                values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                values.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH,
                        (video ? android.os.Environment.DIRECTORY_MOVIES : android.os.Environment.DIRECTORY_PICTURES) + "/PhotonDrift");
                Uri collection = video
                        ? android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                        : android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                Uri uri = getContentResolver().insert(collection, values);
                if (uri == null) return null;
                try (java.io.OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) return null;
                    out.write(data);
                }
                return uri;
            }
            java.io.File dir = new java.io.File(getExternalFilesDir(video ? android.os.Environment.DIRECTORY_MOVIES : android.os.Environment.DIRECTORY_PICTURES), "PhotonDrift");
            if (!dir.exists() && !dir.mkdirs()) return null;
            java.io.File file = new java.io.File(dir, name);
            try (java.io.FileOutputStream out = new java.io.FileOutputStream(file)) {
                out.write(data);
            }
            return Uri.fromFile(file);
        } catch (Throwable e) {
            return null;
        }
    }

    /**
     * Serves bundled offline APK assets over https://appassets.androidplatform.net/assets/...
     * so ES modules, localStorage, Canvas 2D, and Web Audio run natively with zero CORS blocks.
     */
    private final class OfflineAssetWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri != null && ASSET_HOST.equalsIgnoreCase(uri.getHost())) {
                return false;
            }
            return true; // Block external navigation
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !ASSET_HOST.equalsIgnoreCase(uri.getHost())) {
                return new WebResourceResponse(
                    "text/plain",
                    "utf-8",
                    403,
                    "Forbidden",
                    null,
                    new ByteArrayInputStream("Offline game".getBytes(StandardCharsets.UTF_8))
                );
            }

            String path = uri.getPath();
            if (path == null || !path.startsWith(ASSET_PREFIX)) {
                return notFound();
            }

            String assetPath = path.substring(ASSET_PREFIX.length());
            if (assetPath.contains("..") || assetPath.startsWith("/")) {
                return notFound();
            }
            if (assetPath.endsWith("/")) {
                assetPath = assetPath + "index.html";
            }

            try {
                InputStream stream = getAssets().open(assetPath);
                String mime = guessMimeType(assetPath);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache");
                return new WebResourceResponse(mime, "utf-8", 200, "OK", headers, stream);
            } catch (IOException e) {
                return notFound();
            }
        }

        private WebResourceResponse notFound() {
            return new WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                null,
                new ByteArrayInputStream("Not Found".getBytes(StandardCharsets.UTF_8))
            );
        }

        private String guessMimeType(String path) {
            String lower = path.toLowerCase(Locale.US);
            if (lower.endsWith(".html")) return "text/html";
            if (lower.endsWith(".css")) return "text/css";
            if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "text/javascript";
            if (lower.endsWith(".json")) return "application/json";
            if (lower.endsWith(".svg")) return "image/svg+xml";
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".ico")) return "image/x-icon";
            return "application/octet-stream";
        }
    }
}
