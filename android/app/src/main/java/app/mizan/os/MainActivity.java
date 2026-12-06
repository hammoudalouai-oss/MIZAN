package app.mizan.os;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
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
    private static final String VIRTUAL_HOST = "mizan.local";
    private static final String START_URL = "https://" + VIRTUAL_HOST + "/";
    private static final int REQ_FILE_CHOOSER = 1001;
    private static final int REQ_LOCATION = 1002;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private String pendingDeepLinkUrl;
    private boolean webViewReady = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#0B0F14"));
        window.setNavigationBarColor(Color.parseColor("#070A0E"));

        FrameLayout container = new FrameLayout(this);
        container.setBackgroundColor(Color.parseColor("#070A0E"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#070A0E"));
        webView.addJavascriptInterface(new MizanRetentionBridge(), "MizanRetentionBridge");
        container.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        container.setOnApplyWindowInsetsListener((v, windowInsets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets insets = windowInsets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsets.CONSUMED;
            } else {
                @SuppressWarnings("deprecation")
                int left = windowInsets.getSystemWindowInsetLeft();
                @SuppressWarnings("deprecation")
                int top = windowInsets.getSystemWindowInsetTop();
                @SuppressWarnings("deprecation")
                int right = windowInsets.getSystemWindowInsetRight();
                @SuppressWarnings("deprecation")
                int bottom = windowInsets.getSystemWindowInsetBottom();
                v.setPadding(left, top, right, bottom);
                @SuppressWarnings("deprecation")
                WindowInsets consumed = windowInsets.consumeSystemWindowInsets();
                return consumed;
            }
        });

        setContentView(container);
        container.requestApplyInsets();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(
                        0,
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                );
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            View decor = window.getDecorView();
            decor.setSystemUiVisibility(0);
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        final AssetManager assets = getAssets();
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(
                    WebView view,
                    WebResourceRequest request
            ) {
                Uri url = request.getUrl();
                if (url == null || !VIRTUAL_HOST.equalsIgnoreCase(url.getHost())) {
                    return super.shouldInterceptRequest(view, request);
                }

                String rawPath = url.getPath();
                if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) {
                    rawPath = "/index.html";
                }

                if (rawPath.startsWith("/api/")) {
                    byte[] body = "{\"offline\":true,\"message\":\"Local APK mode\"}"
                            .getBytes(StandardCharsets.UTF_8);
                    return new WebResourceResponse(
                            "application/json",
                            "UTF-8",
                            503,
                            "Service Unavailable",
                            corsHeaders(),
                            new ByteArrayInputStream(body)
                    );
                }

                String cleanPath = rawPath.startsWith("/") ? rawPath.substring(1) : rawPath;
                if (cleanPath.contains("..")) {
                    return null;
                }

                InputStream stream = openPublicAsset(assets, cleanPath);
                String resolvedPath = cleanPath;
                if (stream == null && !cleanPath.contains(".")) {
                    resolvedPath = "index.html";
                    stream = openPublicAsset(assets, resolvedPath);
                }
                if (stream == null) {
                    return super.shouldInterceptRequest(view, request);
                }

                String mime = guessMimeType(resolvedPath);
                String encoding = isTextMime(mime) ? "UTF-8" : null;
                return new WebResourceResponse(mime, encoding, 200, "OK", corsHeaders(), stream);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String host = uri.getHost();
                if (VIRTUAL_HOST.equalsIgnoreCase(host)) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                } catch (Exception ignored) {
                    return true;
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                webViewReady = true;
                flushPendingDeepLink();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(
                    String origin,
                    GeolocationPermissions.Callback callback
            ) {
                if (!isAllowedLocalOrigin(origin)) {
                    callback.invoke(origin, false, false);
                    return;
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                                != PackageManager.PERMISSION_GRANTED
                        && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                                != PackageManager.PERMISSION_GRANTED) {
                    pendingGeoCallback = callback;
                    pendingGeoOrigin = origin;
                    requestPermissions(
                            new String[]{
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                            },
                            REQ_LOCATION
                    );
                } else {
                    callback.invoke(origin, true, false);
                }
            }

            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams fileChooserParams
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = fileChooserParams.createIntent();
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    new OnBackInvokedCallback() {
                        @Override
                        public void onBackInvoked() {
                            if (webView != null && webView.canGoBack()) {
                                webView.goBack();
                            } else {
                                finish();
                            }
                        }
                    }
            );
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
        captureIntentDeepLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureIntentDeepLink(intent);
    }

    private void captureIntentDeepLink(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        String url = data.toString();
        if (!url.startsWith("mizan://")) return;
        pendingDeepLinkUrl = url;
        if (webViewReady) {
            flushPendingDeepLink();
        }
    }

    private void flushPendingDeepLink() {
        if (webView == null || pendingDeepLinkUrl == null) return;
        String url = pendingDeepLinkUrl;
        pendingDeepLinkUrl = null;
        String escaped = org.json.JSONObject.quote(url);
        String js = "window.__MIZAN_PENDING_DEEPLINK__=" + escaped
                + ";window.dispatchEvent(new CustomEvent('mizan:deeplink',{detail:" + escaped + "}));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            if (filePathCallback != null) {
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode,
            String[] permissions,
            int[] grantResults
    ) {
        if (requestCode == REQ_LOCATION && pendingGeoCallback != null) {
            boolean granted = false;
            for (int res : grantResults) {
                if (res == PackageManager.PERMISSION_GRANTED) {
                    granted = true;
                    break;
                }
            }
            pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    private static InputStream openPublicAsset(AssetManager assets, String relativePath) {
        try {
            return assets.open("public/" + relativePath);
        } catch (IOException ignored) {
            return null;
        }
    }

    private static boolean isAllowedLocalOrigin(String originOrUrl) {
        if (originOrUrl == null) return false;
        Uri parsed = Uri.parse(originOrUrl);
        return "https".equalsIgnoreCase(parsed.getScheme())
                && VIRTUAL_HOST.equalsIgnoreCase(parsed.getHost());
    }

    private static Map<String, String> corsHeaders() {
        return new HashMap<>();
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    private static boolean isTextMime(String mime) {
        return mime.startsWith("text/")
                || "application/javascript".equals(mime)
                || "application/json".equals(mime)
                || "image/svg+xml".equals(mime);
    }

    private boolean isWebViewOnTrustedLocalOrigin() {
        if (webView == null) return false;
        final String[] holder = new String[1];
        final Object lock = new Object();
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            return isAllowedLocalOrigin(webView.getUrl());
        }
        synchronized (lock) {
            webView.post(() -> {
                synchronized (lock) {
                    holder[0] = webView.getUrl();
                    lock.notifyAll();
                }
            });
            try {
                lock.wait(300);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
        return isAllowedLocalOrigin(holder[0]);
    }

    private class MizanRetentionBridge {
        @JavascriptInterface
        public void setOptIn(boolean enabled) {
            if (!isWebViewOnTrustedLocalOrigin()) return;
            WifiReminderJobService.syncSchedule(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public String getRingerMode() {
            if (!isWebViewOnTrustedLocalOrigin()) return "normal";
            return WifiReminderJobService.readRingerMode(MainActivity.this);
        }
    }
}
