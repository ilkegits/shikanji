package com.shikanji.app;

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** The phone's own voice. Android's web view has no speechSynthesis, so native.js builds one on top of this: voices(),
    speak() and cancel(), with "tts" events (start, boundary = the word being said, end, error) named by the id speak() got. */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    private TextToSpeech tts;
    private boolean ready, failed;
    private final List<PluginCall> queue = new ArrayList<>();   // calls that came before the voice engine was up

    @Override
    public void load() {
        try {
            tts = new TextToSpeech(getContext().getApplicationContext(), status -> {
                ready = status == TextToSpeech.SUCCESS; failed = !ready;
                if (ready) tts.setOnUtteranceProgressListener(listener);
                List<PluginCall> calls = new ArrayList<>(queue); queue.clear();
                for (PluginCall c : calls) { if ("voices".equals(c.getMethodName())) voices(c); else speak(c); }
            });
        } catch (Exception e) { failed = true; }
    }

    private final UtteranceProgressListener listener = new UtteranceProgressListener() {
        @Override public void onStart(String id) { send(id, "start", null); }
        @Override public void onDone(String id) { send(id, "end", null); }
        @Override public void onError(String id) { send(id, "error", "synthesis-failed"); }
        @Override public void onError(String id, int code) {
            send(id, "error", code == TextToSpeech.ERROR_NOT_INSTALLED_YET ? "language-unavailable" : code == TextToSpeech.ERROR_NETWORK || code == TextToSpeech.ERROR_NETWORK_TIMEOUT ? "network" : "synthesis-failed");
        }
        @Override public void onStop(String id, boolean interrupted) { send(id, "error", "interrupted"); }
        @Override public void onRangeStart(String id, int start, int end, int frame) {
            JSObject o = new JSObject();
            o.put("id", id); o.put("type", "boundary"); o.put("charIndex", start); o.put("charLength", end - start);
            notifyListeners("tts", o);
        }
    };

    private void send(String id, String type, String error) {
        JSObject o = new JSObject();
        o.put("id", id); o.put("type", type);
        if (error != null) o.put("error", error);
        notifyListeners("tts", o);
    }

    private boolean notReady(PluginCall call) {
        if (ready) return false;
        if (failed || tts == null) call.reject("This phone has no voice engine"); else queue.add(call);
        return true;
    }

    /** every voice that is on the phone now, or that the engine can fetch by itself: { name, lang (like zh-CN), local } */
    @PluginMethod
    public void voices(PluginCall call) {
        if (notReady(call)) return;
        JSArray list = new JSArray();
        try {
            Set<Voice> all = tts.getVoices();
            if (all != null) for (Voice v : all) {
                Set<String> f = v.getFeatures();
                if (f != null && f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                JSObject o = new JSObject();
                o.put("name", v.getName()); o.put("lang", v.getLocale().toLanguageTag()); o.put("local", !v.isNetworkConnectionRequired());
                list.put(o);
            }
        } catch (Exception ignored) {}   // some engines throw here: then there are simply no voices to choose from
        JSObject r = new JSObject();
        r.put("voices", list);
        call.resolve(r);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        if (notReady(call)) return;
        String id = call.getString("id", ""), text = call.getString("text", ""), lang = call.getString("lang", ""), name = call.getString("voice", "");
        float rate = call.getFloat("rate", 1f);
        try {
            Voice voice = null;
            if (!name.isEmpty()) { Set<Voice> all = tts.getVoices(); if (all != null) for (Voice v : all) if (name.equals(v.getName())) { voice = v; break; } }
            if (voice != null) tts.setVoice(voice);
            else if (!lang.isEmpty()) {
                int ok = tts.setLanguage(Locale.forLanguageTag(lang));
                if (ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED) { call.reject("No voice for " + lang, "NO_VOICE"); return; }
            }
            tts.setSpeechRate(Math.max(.1f, Math.min(4f, rate)));
            if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), id) != TextToSpeech.SUCCESS) { call.reject("The voice didn't start"); return; }
            call.resolve();
        } catch (Exception e) { call.reject("The voice didn't start", e); }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        try { if (ready) tts.stop(); } catch (Exception ignored) {}
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception ignored) {}
    }
}
