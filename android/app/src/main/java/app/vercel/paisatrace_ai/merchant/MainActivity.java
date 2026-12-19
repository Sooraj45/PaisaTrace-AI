package app.vercel.paisatrace_ai.merchant;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
    private static final String HOST = "paisatrace-ai.vercel.app";
    private static final String HOME = "https://" + HOST + "/merchant";
    private WebView web;
    private LinearLayout offline;
    private String destination;

    private static boolean isMerchant(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority())
            && "/merchant".equals(uri.getEncodedPath());
    }

    private void open(Intent intent) {
        Uri uri = intent.getData();
        String fragment = isMerchant(uri) ? uri.getFragment() : null;
        destination = HOME;
        if (fragment != null && fragment.matches("pair=[a-f0-9]{64}")) {
            destination += "#" + fragment;
        }
        offline.setVisibility(View.GONE);
        web.loadUrl(destination);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        open(intent);
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
            | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        root.addView(web);
        offline = new LinearLayout(this);
        offline.setGravity(Gravity.CENTER);
        offline.setOrientation(LinearLayout.VERTICAL);
        offline.setBackgroundColor(Color.WHITE);
        TextView label = new TextView(this);
        label.setText("PaisaTrace needs an internet connection.");
        offline.addView(label);
        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setOnClickListener(v -> {
            offline.setVisibility(View.GONE);
            web.loadUrl(destination);
        });
        offline.addView(retry);
        root.addView(offline);
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " PaisaTraceMerchant/1");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isMerchant(request.getUrl());
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) offline.setVisibility(View.VISIBLE);
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse r) {
                if (request.isForMainFrame()) offline.setVisibility(View.VISIBLE);
            }
        });
        open(getIntent());
    }

    @Override protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
