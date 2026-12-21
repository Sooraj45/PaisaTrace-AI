package app.saathi.merchant.voice;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

/** Standalone Merchant client. All AI credentials and synthesis stay on the server. */
public final class MerchantActivity extends Activity {
    private static final String ENTRY = VoicePermissions.ORIGIN + "/dist/index.html?preview&android=1.1.0#/intro";
    private WebView web;
    private MerchantActions actions;
    private VoicePermissions permissions;
    private LinearLayout error;
    private boolean foreground;
    private boolean failed;

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(243, 248, 252));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(243, 248, 252));
        permissions = new VoicePermissions(this);
        actions = new MerchantActions(this, web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Gemini can answer several seconds after the original tap.
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new Navigation());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (foreground && !failed) permissions.request(request, web.getUrl());
                else request.deny();
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                permissions.cancel(request);
            }
        });
        root.addView(web);
        error = connectionError();
        root.addView(error);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        web.loadUrl(ENTRY);
    }

    private LinearLayout connectionError() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setPadding(40, 40, 40, 40);
        panel.setBackgroundColor(Color.rgb(243, 248, 252));
        panel.setVisibility(View.GONE);
        TextView label = new TextView(this);
        label.setTextColor(Color.rgb(8, 40, 76));
        label.setTextSize(18);
        label.setGravity(Gravity.CENTER);
        label.setText("Couldn’t open Saathi. Check your internet connection and try again.");
        panel.addView(label);
        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setOnClickListener(v -> web.loadUrl(ENTRY));
        panel.addView(retry);
        return panel;
    }

    private void showError() {
        failed = true;
        permissions.clear();
        actions.disconnect();
        error.setVisibility(View.VISIBLE);
    }

    private final class Navigation extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (VoicePermissions.trusted(uri.toString())) return false;
            if (request.isForMainFrame() && request.hasGesture() &&
                    ("https".equalsIgnoreCase(uri.getScheme()) || "tel".equalsIgnoreCase(uri.getScheme())
                    || "mailto".equalsIgnoreCase(uri.getScheme()) || "upi".equalsIgnoreCase(uri.getScheme()))) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException | SecurityException ignored) {
                    Toast.makeText(MerchantActivity.this, "No app can open this link.", Toast.LENGTH_SHORT).show();
                }
            }
            return true;
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
            permissions.clear();
            actions.disconnect();
            if (!VoicePermissions.trusted(url)) {
                view.stopLoading();
                showError();
                return;
            }
            failed = false;
            error.setVisibility(View.GONE);
        }
        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError reason) {
            if (request.isForMainFrame()) showError();
        }
        @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (request.isForMainFrame()) showError();
        }
        @Override public void onPageFinished(WebView view, String url) {
            if (!failed && VoicePermissions.trusted(url) && VoicePermissions.trusted(view.getUrl())) actions.attach();
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        permissions.result(code, results, web.getUrl());
        if (code == VoicePermissions.MIC_REQUEST && results.length == 1
                && results[0] == PackageManager.PERMISSION_DENIED
                && !shouldShowRequestPermissionRationale(android.Manifest.permission.RECORD_AUDIO)
                && !isFinishing() && !isDestroyed()) {
            new AlertDialog.Builder(this).setTitle("Microphone access is off")
                .setMessage("To ask Saathi by voice, open Permissions in App settings and allow Microphone. You can also type your question.")
                .setNegativeButton("Keep typing", null)
                .setPositiveButton("App settings", (dialog, which) -> startActivity(
                    new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))))
                .show();
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        actions.onActivityResult(request, result, data);
    }
    private void back() {
        if (!failed && web.canGoBack()) web.goBack();
        else finish();
    }
    @Override public void onBackPressed() { back(); }
    @Override protected void onStart() {
        super.onStart();
        foreground = true;
        web.onResume();
    }
    @Override protected void onStop() {
        foreground = false;
        permissions.clear();
        actions.stopSpeaking();
        web.onPause();
        super.onStop();
    }
    @Override protected void onDestroy() {
        permissions.clear();
        actions.close();
        web.destroy();
        super.onDestroy();
    }
}
