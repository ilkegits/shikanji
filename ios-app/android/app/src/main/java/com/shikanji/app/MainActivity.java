package com.shikanji.app;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SignInPlugin.class);
        registerPlugin(SystemPlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // the pages are drawn at one text size, as on the iPhone: Android would otherwise blow the words up by the phone's
        // font-size setting while the boxes around them stay as they are
        if (bridge != null && bridge.getWebView() != null) bridge.getWebView().getSettings().setTextZoom(100);
        // phones stay upright, tablets turn every way (res/values*/bools.xml)
        if (getResources().getBoolean(R.bool.upright_only)) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);

        // the phone's Back: one page back inside ShiKanji (the page closes its own pop-ups on that, as in a browser);
        // on the first page it leaves the app, which stays open in the background
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = bridge == null ? null : bridge.getWebView();
                if (web != null && web.canGoBack()) web.goBack();
                else moveTaskToBack(true);
            }
        });
    }

    // Android builds this screen anew while the app is open when something changes that the app can't take in its stride
    // (new wallpaper colours, a new font size). The old screen's page must end with it: Capacitor leaves it running, unseen,
    // beside the new one, and the two then save and sync the same progress over each other
    @Override
    public void onDestroy() {
        WebView web = bridge == null ? null : bridge.getWebView();
        super.onDestroy();
        if (web == null) return;
        if (web.getParent() instanceof ViewGroup) ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
    }
}
