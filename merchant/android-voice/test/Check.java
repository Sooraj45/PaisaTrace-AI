package app.saathi.merchant.voice;

import java.util.Arrays;
import android.app.Activity;
import android.net.Uri;
import android.webkit.PermissionRequest;
import static android.webkit.PermissionRequest.*;
import static android.content.pm.PackageManager.*;
import static android.Manifest.permission.RECORD_AUDIO;

public final class Check {
    static final String HOME = "https://saathi-merchant.netlify.app";
    static final String CHAT = HOME + "/dist/index.html?preview#/saathi";
    static final String MIC = RESOURCE_AUDIO_CAPTURE;
    static final int CODE = 51;
    static int checks;
    static void expect(boolean ok, String reason) {
        if (!ok) throw new AssertionError("Check " + (checks+1) + ": " + reason);
        checks++;
    }
    static class Host extends Activity {
        int prompts;
        boolean granted;
        boolean fail;
        public int checkSelfPermission(String permission) {
            expect(RECORD_AUDIO.equals(permission), "Android must check only RECORD_AUDIO");
            return granted ? PERMISSION_GRANTED : PERMISSION_DENIED;
        }
        public void requestPermissions(String[] permissions, int code) {
            expect(code == CODE && Arrays.equals(permissions, new String[]{RECORD_AUDIO}), "wrong permission request");
            prompts++;
            if (fail) throw new IllegalStateException();
        }
    }
    static class Request extends PermissionRequest {
        Uri origin;
        String[] resources;
        boolean denied, allowed;
        Request(String url, String... requested) {
            origin = url == null ? null : Uri.parse(url);
            resources = requested;
        }
        Request() { this(HOME, MIC); }
        public Uri getOrigin() {return origin;}
        public String[] getResources() {return resources;}
        public void grant(String[] grants) {
            expect(!allowed && !denied && Arrays.equals(grants,new String[]{MIC}), "duplicate callback or unexpected resource");
            allowed=true;
        }
        public void deny() { expect(!allowed && !denied, "duplicate denial"); denied=true; }
        void untouched() {expect(!allowed && !denied, "unexpected callback");}
        void rejected() {expect(!allowed && denied, "missing denial");}
        void accepted() {expect(allowed && !denied, "not granted");}
    }
    static void origins() {
        Host host = new Host();
        VoicePermissions p = new VoicePermissions(host);
        for (String url : new String[]{HOME, CHAT, HOME + "/voice#/saathi", HOME + ":443/a", "HTTPS://SAATHI-MERCHANT.NETLIFY.APP/"})
            expect(VoicePermissions.trusted(url), "valid origin " + url);
        for (String other : new String[]{null, "", "http://saathi-merchant.netlify.app", "https://saathi-operations.netlify.app",
            HOME + ":8080", HOME + ".example.org", HOME + "@example.org", "https://user@saathi-merchant.netlify.app",
            "data:text/plain,test", "file:///a", "about:blank", "https://bad host"}) {
            expect(!VoicePermissions.trusted(other), "untrusted " + other);
            Request frame = new Request(other,MIC);
            p.request(frame,CHAT); frame.rejected();
            Request page = new Request(); p.request(page,other); page.rejected();
        }
        for (String[] resources : new String[][]{null,{}, {RESOURCE_VIDEO_CAPTURE}, {RESOURCE_MIDI_SYSEX}, {RESOURCE_PROTECTED_MEDIA_ID}, {"unknown"}}) {
            Request r = new Request(HOME,resources); p.request(r,CHAT); r.rejected();
        }
        expect(host.prompts==0, "untrusted requests never open prompts");
        System.out.println("PASS origin, transport and non-audio resource checks");
    }
    static void consents() {
        Host host=new Host();
        VoicePermissions p=new VoicePermissions(host);
        Request r=new Request(HOME,RESOURCE_VIDEO_CAPTURE,MIC);
        p.request(r,CHAT); r.untouched();
        expect(host.prompts==1,"one Android prompt");
        Request next=new Request(); p.request(next,CHAT); next.rejected();
        expect(host.prompts==1,"concurrent request blocked");
        host.granted=true;
        p.result(99,new int[]{0},CHAT); r.untouched();
        p.result(CODE,new int[]{0},CHAT); r.accepted();
        p.result(CODE,new int[]{0},CHAT); r.accepted();
        Request later=new Request(HOME,MIC,RESOURCE_MIDI_SYSEX,RESOURCE_VIDEO_CAPTURE);
        p.request(later,CHAT); later.accepted();
        expect(host.prompts==1,"grant remembered without reprompt");
        host.granted=false;
        for (int[] result : new int[][]{null,{}, {0,0}, {-1}, {0}}) {
            Request denied=new Request(); p.request(denied,CHAT);
            denied.untouched(); p.result(CODE,result,CHAT); denied.rejected();
        }
        host.fail=true; Request failure=new Request(); p.request(failure,CHAT); failure.rejected();
        host.fail=false; Request retry=new Request(); p.request(retry,CHAT); retry.untouched();
        host.granted=true; p.result(CODE,new int[]{0},CHAT); retry.accepted();
        System.out.println("PASS Android prompt, audio-only consent, stale or missing results, denial and retry");
    }
    static void lifecycle() {
        Host host=new Host();
        VoicePermissions p=new VoicePermissions(host);
        Request cancelled=new Request(); p.request(cancelled,CHAT);
        p.cancel(cancelled); host.granted=true;
        Request blocked=new Request(); p.request(blocked,CHAT); blocked.rejected();
        p.result(CODE,new int[]{0},CHAT); cancelled.untouched();
        host.granted=false;
        Request navigated=new Request(); p.request(navigated,CHAT);
        host.granted=true; p.result(CODE,new int[]{0},"https://example.org"); navigated.rejected();
        host.granted=false;
        Request cleared=new Request(); p.request(cleared,CHAT);
        p.clear(); cleared.rejected(); p.clear();
        host.granted=true; p.result(CODE,new int[]{0},CHAT); cleared.rejected();
        host.granted=false;
        Request keep=new Request(); p.request(keep,CHAT);
        p.cancel(new Request()); host.granted=true; p.result(CODE,new int[]{0},CHAT); keep.accepted();
        System.out.println("PASS cancellation, navigation and cleanup checks");
    }
    public static void main(String[] args) {
        origins(); consents(); lifecycle();
        System.out.println("PASS " + checks + " JVM assertions on SDK-compiled VoicePermissions");
    }
}
