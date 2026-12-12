package com.shikanji.app;

import android.net.Uri;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Opens other websites (Support, Privacy, any outside link) in the phone's browser as a page over the app, with a
    close button to come back. The iPhone app's SystemPlugin.swift does the same with Safari, hence the method's name. */
@CapacitorPlugin(name = "System")
public class SystemPlugin extends Plugin {

    static CustomTabsIntent tab(Plugin p) {
        int paper = p.getContext().getColor(R.color.paper);
        return new CustomTabsIntent.Builder()
            .setShowTitle(true)
            .setColorScheme(CustomTabsIntent.COLOR_SCHEME_LIGHT)
            .setDefaultColorSchemeParams(new CustomTabColorSchemeParams.Builder().setToolbarColor(paper).setNavigationBarColor(paper).build())
            .build();
    }

    @PluginMethod
    public void safari(PluginCall call) {
        String url = call.getString("url", "");
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme()) && !"http".equals(uri.getScheme())) { call.reject("not a web address"); return; }
        try {
            tab(this).launchUrl(getActivity(), uri);
            call.resolve();
        } catch (Exception e) {   // a phone with no browser at all
            call.reject("no browser", e);
        }
    }
}
