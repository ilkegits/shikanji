package com.shikanji.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Google's sign-in page in the phone's own browser, shown over the app (Google refuses to run inside an app's web view).
    Google sends the person back to com.shikanji.app://auth?code=…, which Android hands to MainActivity (AndroidManifest.xml);
    that address is the answer. Closing the page without signing in rejects with the code CANCELLED, as on iPhone. */
@CapacitorPlugin(name = "SignIn")
public class SignInPlugin extends Plugin {

    private PluginCall waiting;
    private String scheme = "";
    private boolean left;   // the browser page really came up over the app
    private final Handler main = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void web(PluginCall call) {
        String url = call.getString("url", "");
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme())) { call.reject("not a web address"); return; }
        if (waiting != null) waiting.reject("Another sign-in started", "CANCELLED");
        waiting = call; scheme = call.getString("scheme", ""); left = false;
        try {
            SystemPlugin.tab(this).launchUrl(getActivity(), uri);
        } catch (Exception e) {
            waiting = null;
            call.reject("no browser", e);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        Uri back = intent == null ? null : intent.getData();
        if (back == null || waiting == null || !scheme.equalsIgnoreCase(back.getScheme())) return;
        PluginCall call = waiting; waiting = null;
        JSObject r = new JSObject();
        r.put("url", back.toString());
        call.resolve(r);
    }

    @Override
    protected void handleOnPause() { if (waiting != null) left = true; }

    // back in the app with no answer: the person closed the page. The answer, when there is one, arrives just before
    // this, so a short wait is only for phones that deliver it late
    @Override
    protected void handleOnResume() {
        if (waiting == null || !left) return;
        final PluginCall call = waiting;
        main.postDelayed(() -> {
            if (waiting != call) return;
            waiting = null;
            call.reject("Sign-in was closed", "CANCELLED");
        }, 700);
    }
}
