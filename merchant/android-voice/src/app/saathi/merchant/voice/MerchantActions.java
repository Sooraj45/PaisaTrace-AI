package app.saathi.merchant.voice;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.webkit.ValueCallback;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;
import java.util.UUID;

/** One message channel per trusted Merchant document. No JavaScript interface is exposed to frames. */
public final class MerchantActions {
    private static final Uri ORIGIN = Uri.parse("https://saathi-merchant.netlify.app");
    private static final int LANGUAGE = 211, EXPORT = 212;
    private static final int MAX_EXPORT = 16 * 1024 * 1024;
    private static final String[] LANGUAGES = {"en", "hi", "ta", "kn", "gu", "mr", "bn", "te", "pa"};

    private final Activity activity;
    private final WebView web;
    private WebMessagePort port;
    private int languageId, exportId, expectedBytes;
    private ByteArrayOutputStream export;
    private TextToSpeech tts;
    private boolean ready;
    private int voiceListId;
    private JSONObject pendingSpeech;

    public MerchantActions(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    private boolean trusted() {
        String url = web.getUrl();
        if (url == null || activity.isFinishing() || activity.isDestroyed()) return false;
        Uri page = Uri.parse(url);
        return ORIGIN.getScheme().equals(page.getScheme()) &&
                ORIGIN.getEncodedAuthority().equals(page.getEncodedAuthority());
    }

    public void attach() {
        if (!trusted() || port != null) return;
        String nonce = UUID.randomUUID().toString();
        String script;
        try (InputStream in = activity.getAssets().open("merchant-actions.js")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] part = new byte[4096];
            int count;
            while ((count = in.read(part)) != -1) bytes.write(part, 0, count);
            script = new String(bytes.toByteArray(), StandardCharsets.UTF_8).replace("__SAATHI_NONCE__", nonce);
        } catch (IOException unavailable) { return; }

        WebMessagePort[] channel = web.createWebMessageChannel();
        port = channel[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort source, WebMessage message) {
                if (source != port || !trusted()) return;
                String json = message.getData();
                if (json == null || json.length() > 65536) return;
                int id = 0;
                try {
                    JSONObject request = new JSONObject(json);
                    id = request.getInt("id");
                    if (id > 0) handle(id, request);
                } catch (JSONException | RuntimeException e) {
                    if (id > 0) reply(id, false, "Action unavailable");
                }
            }
        });
        web.evaluateJavascript(script, new ValueCallback<String>() {
            @Override public void onReceiveValue(String ignored) {
                if (port != channel[0] || !trusted()) {
                    channel[1].close();
                    return;
                }
                web.postWebMessage(new WebMessage(nonce, new WebMessagePort[]{channel[1]}), ORIGIN);
            }
        });
    }

    private void reply(int id, boolean ok, Object value) {
        if (id <= 0 || port == null || !trusted()) return;
        try {
            JSONObject response = new JSONObject().put("id", id).put("ok", ok).put("value", value);
            port.postMessage(new WebMessage(response.toString()));
        } catch (JSONException | IllegalStateException ignored) { /* A navigation may have closed the port. */ }
    }

    private void handle(int id, JSONObject request) throws JSONException {
        switch (request.getString("action")) {
            case "share":
                String text = request.getString("text");
                if (text.isEmpty() || text.length() > 32768) break;
                Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                activity.startActivity(Intent.createChooser(share, "Share from Saathi"));
                reply(id, true, "");
                return;
            case "listen":
                String route = Uri.parse(web.getUrl()).getFragment();
                if (languageId != 0 || route == null || !route.matches("/language([/?].*)?")) break;
                Intent listen = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
                        .putExtra(RecognizerIntent.EXTRA_PROMPT, "Say a language name");
                activity.startActivityForResult(listen, LANGUAGE);
                languageId = id;
                return;
            case "voices":
                voiceListId = id;
                prepareVoice();
                return;
            case "speak":
                if (request.getString("text").length() > TextToSpeech.getMaxSpeechInputLength()) break;
                stopSpeaking();
                pendingSpeech = request;
                prepareVoice();
                return;
            case "stopSpeaking":
                stopSpeaking();
                reply(id, true, "");
                return;
            case "beginExport":
                int size = request.getInt("size");
                if (size < 1 || size > MAX_EXPORT || export != null) break;
                expectedBytes = size;
                export = new ByteArrayOutputStream(size);
                reply(id, true, "");
                return;
            case "exportChunk":
                if (export == null || exportId != 0) break;
                byte[] bytes = Base64.decode(request.getString("data"), Base64.NO_WRAP);
                if (bytes.length > 32768 || export.size() + bytes.length > expectedBytes) break;
                export.write(bytes, 0, bytes.length);
                reply(id, true, "");
                return;
            case "saveExport":
                if (export == null || exportId != 0 || export.size() != expectedBytes) break;
                Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, "saathi.json");
                activity.startActivityForResult(create, EXPORT);
                exportId = id;
                return;
            case "discardExport":
                if (exportId != 0) break;
                export = null;
                reply(id, true, "");
                return;
        }
        reply(id, false, "Action unavailable");
    }

    private void prepareVoice() {
        if (ready) { serviceVoiceRequests(); return; }
        if (tts == null) {
            tts = new TextToSpeech(activity.getApplicationContext(), new TextToSpeech.OnInitListener() {
                @Override public void onInit(int status) {
                    web.post(new Runnable() {
                        @Override public void run() {
                            if (tts == null) return;
                            ready = status == TextToSpeech.SUCCESS;
                            if (!ready) { tts.shutdown(); tts = null; }
                            serviceVoiceRequests();
                        }
                    });
                }
            });
        }
    }

    private void serviceVoiceRequests() {
        if (voiceListId != 0) {
            JSONArray voices = new JSONArray();
            if (ready) for (String code : LANGUAGES) {
                Locale locale = new Locale(code, "IN");
                if (tts.isLanguageAvailable(locale) >= TextToSpeech.LANG_AVAILABLE) voices.put(locale.toLanguageTag());
            }
            reply(voiceListId, true, voices);
            voiceListId = 0;
        }
        JSONObject item = pendingSpeech;
        pendingSpeech = null;
        if (item == null) return;
        int id = item.optInt("id");
        Locale locale = Locale.forLanguageTag(item.optString("lang").replace('_', '-'));
        boolean ok = ready && !locale.getLanguage().isEmpty() &&
                tts.setLanguage(locale) >= TextToSpeech.LANG_AVAILABLE;
        if (ok) {
            double rate = item.optDouble("rate", 1);
            tts.setSpeechRate((float) Math.max(0.5, Math.min(2, rate)));
            ok = tts.speak(item.optString("text"), TextToSpeech.QUEUE_FLUSH, null, "saathi-" + id)
                    == TextToSpeech.SUCCESS;
        }
        reply(id, ok, "");
    }

    public void stopSpeaking() {
        if (pendingSpeech != null) reply(pendingSpeech.optInt("id"), true, "");
        pendingSpeech = null;
        if (ready) tts.stop();
    }

    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        boolean accepted = resultCode == Activity.RESULT_OK && data != null;
        if (requestCode == LANGUAGE && languageId != 0) {
            ArrayList<String> words = accepted ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            boolean ok = words != null && !words.isEmpty();
            reply(languageId, ok, ok ? words.get(0) : "");
            languageId = 0;
        } else if (requestCode == EXPORT && exportId != 0) {
            int id = exportId;
            ByteArrayOutputStream file = export;
            exportId = 0;
            export = null;
            Uri uri = accepted ? data.getData() : null;
            if (uri == null || !"content".equals(uri.getScheme()) || file == null) {
                reply(id, false, "");
                return;
            }
            WebMessagePort owner = port;
            new Thread(new Runnable() {
                @Override public void run() {
                    boolean ok = false;
                    try (OutputStream out = activity.getContentResolver().openOutputStream(uri, "w")) {
                        if (out != null) { file.writeTo(out); ok = true; }
                    } catch (IOException | RuntimeException e) { ok = false; }
                    final boolean saved = ok;
                    activity.runOnUiThread(new Runnable() {
                        @Override public void run() {
                            if (port != owner || !trusted()) return;
                            reply(id, saved, "");
                            Toast.makeText(activity, saved ? "Export saved" : "Could not save export", Toast.LENGTH_SHORT).show();
                        }
                    });
                }
            }, "Saathi export").start();
        }
    }

    public void disconnect() {
        if (port != null) { port.close(); port = null; }
        languageId = exportId = voiceListId = 0;
        export = null;
        stopSpeaking();
    }

    public void close() {
        disconnect();
        if (tts != null) { tts.shutdown(); tts = null; }
        ready = false;
    }
}
