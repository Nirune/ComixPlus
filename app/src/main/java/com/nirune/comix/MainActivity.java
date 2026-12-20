package com.nirune.comix;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.webkit.WebViewCompat;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends Activity {

    private static final String HOME_URL = "https://comix.ws/home?mode=pwa";
    private static final String BG_COLOR = "#121212";
    private static final int REQ_FILE_CHOOSER = 1001;
    private static final String SHIELD_ASSET = "comix_shield.js";

    /** Hosts belonging to ad networks, trackers and sponsors (suffix match). */
    private static final Set<String> BLOCKED_HOSTS = new HashSet<>(Arrays.asList(
            // site sponsor banners
            "gotaku.to", "asiafilm.org",
            // ad networks / trackers
            "doubleclick.net", "googleadservices.com", "googlesyndication.com",
            "adsterra.com", "adsterra.org", "highperformanceformat.com", "profitableroi.com",
            "propellerads.com", "propellerclick.com", "onclickads.net",
            "popads.net", "popcash.net", "popmyads.com",
            "exoclick.com", "juicyads.com", "hilltopads.net",
            "adcash.com", "clickadu.com", "clickaine.com",
            "admaven.com", "ad-maven.com", "monetag.com",
            "mgid.com", "outbrain.com", "taboola.com", "revcontent.com",
            "adnxs.com", "criteo.com", "pubmatic.com", "rubiconproject.com", "openx.net",
            "amazon-adsystem.com", "adform.net", "smartadserver.com", "adriver.ru",
            "trafficstars.com", "trafficjunky.com", "ero-advertising.com",
            "adspyglass.com", "adskeeper.com", "bidgear.com"
    ));

    /** Share destinations are allowed to open in the external browser. */
    private static final Set<String> SHARE_HOSTS = new HashSet<>(Arrays.asList(
            "twitter.com", "x.com", "facebook.com", "api.whatsapp.com", "wa.me",
            "t.me", "telegram.me", "reddit.com", "pinterest.com", "tumblr.com"
    ));

    /** OAuth / auth hosts that must stay inside the WebView so login works. */
    private static final Set<String> OAUTH_HOSTS = new HashSet<>(Arrays.asList(
            "accounts.google.com", "accounts.youtube.com",
            "google.com", "www.google.com",
            "gstatic.com", "www.gstatic.com",
            "googleusercontent.com", "apis.google.com",
            "challenges.cloudflare.com"
    ));

    private WebView webView;
    private ValueCallback<Uri[]> pendingFileCallback;
    private boolean pageFailed = false;
    private String shieldScript = "";
    private Uri pendingExternalUri;

    @SuppressLint({"SetJavaScriptEnabled"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        shieldScript = readAsset(SHIELD_ASSET);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(BG_COLOR));
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor(BG_COLOR));
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(webView);
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        // Strip WebView markers ("; wv", "Version/4.0") so the site and
        // Cloudflare see a normal mobile Chrome user agent. The Chrome
        // version stays in sync with the system WebView.
        String ua = settings.getUserAgentString();
        if (ua != null) {
            ua = ua.replace("; wv", "").replace("Version/4.0 ", "");
            settings.setUserAgentString(ua);
        }

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        registerShield(webView);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl(), request.hasGesture(), request.isRedirect());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && uri.getHost() != null && hostMatches(BLOCKED_HOSTS, uri.getHost())) {
                    return emptyResponse();
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pendingExternalUri = null;
                if (!pageFailed && !shieldScript.isEmpty()) {
                    // Fallback for WebViews without document-start script support;
                    // the shield is idempotent, so a second run is harmless.
                    view.evaluateJavascript(shieldScript, null);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                if (request.isForMainFrame()) {
                    pageFailed = true;
                    showOfflinePage();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // No camera, mic or notification permissions needed.
                request.deny();
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                // For OAuth (Google login), always load directly in main WebView
                // instead of a popup. Waydroid WebView popups are flaky.
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                WebView popup = new WebView(MainActivity.this);
                WebSettings ps = popup.getSettings();
                ps.setJavaScriptEnabled(true);
                ps.setDomStorageEnabled(true);
                ps.setDatabaseEnabled(true);
                ps.setLoadsImagesAutomatically(true);
                ps.setJavaScriptCanOpenWindowsAutomatically(true);
                ps.setSupportMultipleWindows(true);
                ps.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
                String ua = view.getSettings().getUserAgentString();
                if (ua != null) ps.setUserAgentString(ua);
                android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(popup, true);

                popup.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        Uri u = req.getUrl();
                        if (u == null) return false;
                        String h = u.getHost();
                        if (h == null) return false;
                        h = h.toLowerCase(java.util.Locale.US);
                        if (isSiteHost(h)) {
                            if (webView != null) {
                                pageFailed = false;
                                webView.loadUrl(u.toString());
                            }
                            v.stopLoading();
                            v.destroy();
                            return true;
                        }
                        if (hostMatches(OAUTH_HOSTS, h)) {
                            // keep Google flow inside popup until it redirects back
                            return false;
                        }
                        return handleUrl(u, req.hasGesture(), req.isRedirect());
                    }
                    @Override
                    public void onPageStarted(WebView v, String url, android.graphics.Bitmap favicon) {
                        if (url == null) return;
                        Uri u = Uri.parse(url);
                        String h = u.getHost();
                        if (h == null) return;
                        h = h.toLowerCase(java.util.Locale.US);
                        if (isSiteHost(h)) {
                            if (webView != null) {
                                pageFailed = false;
                                webView.loadUrl(url);
                            }
                            v.stopLoading();
                            try { v.destroy(); } catch (Exception ignored) {}
                        }
                    }
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                        Uri uri = req.getUrl();
                        if (uri != null && uri.getHost() != null && hostMatches(BLOCKED_HOSTS, uri.getHost())) {
                            return emptyResponse();
                        }
                        return null;
                    }
                });
                popup.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public boolean onCreateWindow(WebView vw, boolean isDlg, boolean isUserGest, android.os.Message msg) {
                        // chained popups: same logic
                        return MainActivity.this.webView.getWebChromeClient().onCreateWindow(vw, isDlg, isUserGest, msg);
                    }
                });
                transport.setWebView(popup);
                resultMsg.sendToTarget();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
                if (pendingFileCallback != null) {
                    pendingFileCallback.onReceiveValue(null);
                }
                pendingFileCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    pendingFileCallback = null;
                    Toast.makeText(MainActivity.this, "File picker unavailable", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });

        String deepLink = resolveDeepLink(getIntent());
        applyDeepLink(deepLink);
        if (deepLink != null) {
            webView.loadUrl(deepLink);
        } else if (savedInstanceState != null && webView.restoreState(savedInstanceState) != null) {
            // restored
        } else {
            webView.loadUrl(HOME_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String deepLink = resolveDeepLink(intent);
        applyDeepLink(deepLink);
        if (deepLink != null && webView != null) {
            pageFailed = false;
            webView.loadUrl(deepLink);
        }
    }

    private static boolean isSiteHost(String host) {
        if (host == null) {
            return false;
        }
        host = host.toLowerCase(Locale.US);
        return host.equals("comix.ws") || host.endsWith(".comix.ws")
                || host.equals("comix.to") || host.endsWith(".comix.to");
    }

    private static String normalizeSiteUrl(Uri uri) {
        String host = uri.getHost();
        if (host == null) {
            return null;
        }
        host = host.toLowerCase(Locale.US);
        String newHost;
        if (host.equals("comix.to")) {
            newHost = "comix.ws";
        } else if (host.endsWith(".comix.to")) {
            newHost = host.substring(0, host.length() - ".comix.to".length()) + ".comix.ws";
        } else {
            newHost = host;
        }
        return uri.buildUpon().scheme("https").authority(newHost).build().toString();
    }

    private static String resolveDeepLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return null;
        }
        Uri uri = intent.getData();
        if (uri == null || uri.getScheme() == null
                || !uri.getScheme().equalsIgnoreCase("https")) {
            return null;
        }
        String host = uri.getHost();
        if (host == null || hostMatches(BLOCKED_HOSTS, host)) {
            return null;
        }
        if (isSiteHost(host)) {
            return normalizeSiteUrl(uri);
        }
        return uri.toString();
    }

    private void applyDeepLink(String url) {
        pendingExternalUri = null;
        if (url != null) {
            Uri parsed = Uri.parse(url);
            if (!isSiteHost(parsed.getHost())) {
                pendingExternalUri = parsed;
            }
        }
    }

    private void registerShield(WebView view) {
        if (shieldScript.isEmpty()) {
            return;
        }
        try {
            Set<String> rules = new HashSet<>(Arrays.asList(
                    "https://comix.ws", "https://*.comix.ws",
                    "https://comix.to", "https://*.comix.to"));
            WebViewCompat.addDocumentStartJavaScript(view, shieldScript, rules);
        } catch (Exception ignored) {
            // Older WebView: onPageFinished injection covers it.
        }
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean hostMatches(Set<String> set, String host) {
        if (host == null) {
            return false;
        }
        host = host.toLowerCase(Locale.US);
        while (true) {
            if (set.contains(host)) {
                return true;
            }
            int dot = host.indexOf('.');
            if (dot < 0) {
                return false;
            }
            host = host.substring(dot + 1);
        }
    }

    private static WebResourceResponse emptyResponse() {
        return new WebResourceResponse(
                "text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
    }

    private boolean handleUrl(Uri uri, boolean hasGesture, boolean isRedirect) {
        if (uri == null) {
            return false;
        }
        String scheme = uri.getScheme();
        if (scheme == null) {
            return false;
        }
        scheme = scheme.toLowerCase(Locale.US);
        if (scheme.equals("http") || scheme.equals("https")) {
            String host = uri.getHost();
            if (host == null) {
                return true;
            }
            host = host.toLowerCase(Locale.US);
            if (isSiteHost(host)) {
                if (host.equals("comix.to") || host.endsWith(".comix.to")) {
                    String normalized = normalizeSiteUrl(uri);
                    if (normalized != null && webView != null) {
                        pageFailed = false;
                        webView.loadUrl(normalized);
                    }
                    return true;
                }
                pageFailed = false;
                return false; // keep in the WebView
            }
            if (hostMatches(BLOCKED_HOSTS, host)) {
                return true; // ad / sponsor link: block silently
            }
            if (hostMatches(OAUTH_HOSTS, host)) {
                pageFailed = false;
                return false; // OAuth / captcha: must stay in WebView
            }
            if (hostMatches(SHARE_HOSTS, host)) {
                openExternal(uri);
                return true;
            }
            if (!hasGesture && pendingExternalUri != null) {
                pageFailed = false;
                return false; // initial load (and its redirects) for a link the user picked this app for
            }
            // Only real clicks go to the browser. Automatic redirects and
            // popunders to unknown hosts are dropped.
            if (hasGesture && !isRedirect) {
                openExternal(uri);
            }
            return true;
        }
        if (scheme.equals("javascript") || scheme.equals("about")
                || scheme.equals("data") || scheme.equals("blob")) {
            return false;
        }
        // mailto:, tel:, intent:, etc. only from a real user click.
        if (hasGesture) {
            openExternal(uri);
        }
        return true;
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show();
        }
    }

    private void showOfflinePage() {
        String html = "<!doctype html><html><head><meta charset='utf-8'>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>html,body{height:100%;margin:0;background:#121212;color:#e6e6e6;"
                + "font-family:sans-serif;display:flex;align-items:center;justify-content:center}"
                + "div{text-align:center;padding:24px}p{color:#9a9a9a;margin:12px 0 24px}"
                + "a{display:inline-block;padding:12px 28px;border-radius:24px;background:#4fd1e0;"
                + "color:#0b1418;text-decoration:none;font-weight:600}</style></head><body><div>"
                + "<h2 style='margin:0'>Koneksi terputus</h2>"
                + "<p>Halaman Comix gagal dimuat. Cek internet lu.</p>"
                + "<a href='" + HOME_URL + "'>Coba lagi</a></div></body></html>";
        webView.loadDataWithBaseURL(HOME_URL, html, "text/html", "utf-8", HOME_URL);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            if (pendingFileCallback == null) {
                super.onActivityResult(requestCode, resultCode, data);
                return;
            }
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            pendingFileCallback.onReceiveValue(results);
            pendingFileCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            try {
                webView.evaluateJavascript(
                        "(window.__comixCloseMobileSearch ? window.__comixCloseMobileSearch() : false)",
                        result -> {
                            if (!"true".equals(result)) {
                                if (webView.canGoBack()) {
                                    webView.goBack();
                                } else {
                                    finish();
                                }
                            }
                        });
                return;
            } catch (Exception ignored) {
            }
        }
        super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) {
            webView.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.setWebChromeClient(null);
            webView.setWebViewClient(new WebViewClient());
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
