package com.shikanji.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** The page's side of the home-screen widgets (WordWidget.java, StreakWidget.java). The page hands over today's word as a
    picture once it is uncovered, and a week of streak pictures; it hears "open" with what: "word" or "streak" when a widget
    was tapped, also when that tap is what started the app. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    @Override
    public void load() { tapped(getActivity().getIntent()); }

    @Override
    protected void handleOnNewIntent(Intent intent) { tapped(intent); }

    private void tapped(Intent intent) {
        String a = intent == null ? null : intent.getAction();
        String what = WordWidget.OPEN.equals(a) ? "word" : StreakWidget.OPEN.equals(a) ? "streak" : null;
        if (what == null) return;
        intent.setAction(Intent.ACTION_MAIN);   // once: the same tap must not open it again when the page is rebuilt
        JSObject o = new JSObject();
        o.put("what", what);
        notifyListeners("open", o, true);   // kept until the page listens
    }

    /** days: [{ day, h, p, e, lv, rev, png }]: today's word and the days ahead (the day as the page names it, the word, its
        pinyin, meanings and level, whether it is uncovered in the app, its picture as base64 PNG). They replace every word
        kept so far; none at all puts the widget back to plain gold */
    @PluginMethod
    public void set(PluginCall call) {
        Context ctx = getContext();
        File dir = ctx.getFilesDir();
        JSONObject keep = new JSONObject();
        try {
            JSONArray days = call.getArray("days", new JSArray());
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.getJSONObject(i);
                String day = d.getString("day");
                if (!day.matches("\\d{4}-\\d{1,2}-\\d{1,2}")) throw new java.io.IOException("not a day: " + day);   // it becomes part of a file name
                File art = WordWidget.art(ctx, day), half = new File(dir, art.getName() + ".new");
                try (FileOutputStream out = new FileOutputStream(half)) { out.write(Base64.decode(d.getString("png"), Base64.DEFAULT)); }
                if (!half.renameTo(art)) throw new java.io.IOException("could not put the picture in place");   // written beside it and then swapped in, so the widget never reads half a picture
                keep.put(day, new JSONObject().put("h", d.optString("h")).put("p", d.optString("p")).put("e", d.optString("e")).put("lv", d.optInt("lv")).put("rev", d.optBoolean("rev")));
            }
        } catch (Exception e) {
            call.reject("the widget's pictures were not saved", e);
            return;
        }
        ctx.getSharedPreferences(WordWidget.PREFS, Context.MODE_PRIVATE).edit().putString("days", keep.toString()).commit();
        String[] old = dir.list((d, name) -> name.startsWith("widget-word") && !(name.startsWith(WordWidget.ART) && name.endsWith(".png") && keep.has(name.substring(WordWidget.ART.length(), name.length() - 4))));
        if (old != null) for (String name : old) new File(dir, name).delete();   // days gone by, and widget-word.png from before 3.45.206
        JSObject r = new JSObject();
        r.put("widgets", WordWidget.refresh(ctx));
        call.resolve(r);
    }

    /** the word last scratched off the widget on the home screen: { day, h, p, e, lv }, or nothing (ScratchActivity.java) */
    @PluginMethod
    public void seen(PluginCall call) {
        JSONObject s = WordWidget.seen(getContext());
        JSObject r = new JSObject();
        if (s != null) for (String k : new String[] { "day", "h", "p", "e" }) r.put(k, s.optString(k));
        if (s != null) r.put("lv", s.optInt("lv"));
        call.resolve(r);
    }

    /** days: [{ day, small, wide }]: the day as the page names it and its two streak pictures (WebP, base64). They replace
        every streak picture kept so far; none at all puts the widgets back to their empty picture */
    @PluginMethod
    public void setStreak(PluginCall call) {
        Context ctx = getContext();
        File dir = ctx.getFilesDir();
        Set<String> keep = new HashSet<>();
        try {
            JSONArray days = call.getArray("days", new JSArray());
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.getJSONObject(i);
                String day = d.getString("day");
                if (!day.matches("\\d{4}-\\d{1,2}-\\d{1,2}")) throw new java.io.IOException("not a day: " + day);   // it becomes part of a file name
                for (char size : new char[] { 's', 'w' }) {
                    String name = StreakWidget.file(size, day);
                    File half = new File(dir, name + ".new");   // written beside it and then swapped in, so a widget never reads half a picture
                    try (FileOutputStream out = new FileOutputStream(half)) { out.write(Base64.decode(d.getString(size == 's' ? "small" : "wide"), Base64.DEFAULT)); }
                    if (!half.renameTo(new File(dir, name))) throw new java.io.IOException("could not put the picture in place");
                    keep.add(name);
                }
            }
        } catch (Exception e) {
            call.reject("the streak widgets' pictures were not saved", e);
            return;
        }
        String[] old = dir.list((d, name) -> name.startsWith(StreakWidget.FILE) && !keep.contains(name));
        if (old != null) for (String name : old) new File(dir, name).delete();
        JSObject r = new JSObject();
        r.put("widgets", StreakWidget.refresh(ctx));
        call.resolve(r);
    }

    /** asks the home screen to add a widget (it shows its own "Add to home screen" question); false when it can't.
        which: "word" (when left out), "streakSmall" or "streakWide" */
    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        String which = call.getString("which", "word");
        Class<?> widget = "streakSmall".equals(which) ? StreakWidget.Small.class : "streakWide".equals(which) ? StreakWidget.Wide.class : WordWidget.class;
        JSObject r = new JSObject();
        boolean asked = false;
        // Android asks only for an app on the screen: from the background it throws, which would close the whole app
        try { asked = m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(getContext(), widget), null, null); }
        catch (IllegalStateException e) { asked = false; }
        r.put("asked", asked);
        call.resolve(r);
    }
}
