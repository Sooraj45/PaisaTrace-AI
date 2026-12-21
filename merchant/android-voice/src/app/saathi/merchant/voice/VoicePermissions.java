package app.saathi.merchant.voice;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.webkit.PermissionRequest;
import java.net.URI;
import java.util.Arrays;

/** WebView and Android both require consent. Only the Merchant origin can receive audio. */
final class VoicePermissions {
    static final String ORIGIN = "https://saathi-merchant.netlify.app";
    static final int MIC_REQUEST = 51;
    private final Activity activity;
    private PermissionRequest pending;
    private boolean waitingForAndroid;

    VoicePermissions(Activity activity) {
        this.activity = activity;
    }

    static boolean trusted(String url) {
        if (url == null) return false;
        try {
            URI uri = URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme())
                && ("saathi-merchant.netlify.app".equalsIgnoreCase(uri.getRawAuthority())
                    || "saathi-merchant.netlify.app:443".equalsIgnoreCase(uri.getRawAuthority()));
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    private boolean allowed() {
        return activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void grantAudio(PermissionRequest request) {
        request.grant(new String[]{ PermissionRequest.RESOURCE_AUDIO_CAPTURE });
    }

    void request(PermissionRequest request, String currentUrl) {
        if (waitingForAndroid || !trusted(currentUrl) || request.getOrigin() == null
                || !trusted(request.getOrigin().toString()) || request.getResources() == null
                || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
            request.deny();
            return;
        }
        if (allowed()) {
            grantAudio(request);
            return;
        }
        pending = request;
        waitingForAndroid = true;
        try {
            activity.requestPermissions(new String[]{ Manifest.permission.RECORD_AUDIO }, MIC_REQUEST);
        } catch (RuntimeException unavailable) {
            waitingForAndroid = false;
            clear();
        }
    }

    void result(int requestCode, int[] results, String currentUrl) {
        if (requestCode != MIC_REQUEST) return;
        waitingForAndroid = false;
        PermissionRequest request = pending;
        pending = null;
        if (request == null) return;
        if (results != null && results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED
                && trusted(currentUrl) && allowed()) {
            grantAudio(request);
        } else {
            request.deny();
        }
    }

    void cancel(PermissionRequest request) {
        if (pending == request) pending = null;
    }

    void clear() {
        PermissionRequest request = pending;
        pending = null;
        if (request != null) request.deny();
    }
}
