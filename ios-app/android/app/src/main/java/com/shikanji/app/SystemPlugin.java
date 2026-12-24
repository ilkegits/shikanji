package com.shikanji.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.time.Period;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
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

    // ---------- ShiKanji Plus through Google Play ----------

    private BillingClient billing;
    private PluginCall buying;   // the buy() that Google's pay sheet is open for

    @Override
    public void load() {
        // CLOSED TEST ONLY: testers get everything free, so Play installs don't sell. Put "fromPlay() || " back before the public release.
        boolean sells = getContext().getResources().getBoolean(R.bool.sells_anyway);
        // asked by native.js before the app draws, so it can't be a plugin method (those answer later)
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @JavascriptInterface public boolean sells() { return sells; }
        }, "ShiPlay");
        billing = BillingClient.newBuilder(getContext())
            .setListener(this::bought)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    private boolean fromPlay() {
        try {
            String name = getContext().getPackageName(), by = Build.VERSION.SDK_INT >= 30
                ? getContext().getPackageManager().getInstallSourceInfo(name).getInstallingPackageName()
                : getContext().getPackageManager().getInstallerPackageName(name);
            return "com.android.vending".equals(by);
        } catch (Exception e) { return false; }
    }

    // runs `then` once Google Play is connected; a phone without it rejects the call
    private void connected(PluginCall call, Runnable then) {
        if (billing.isReady()) { then.run(); return; }
        billing.startConnection(new BillingClientStateListener() {
            private boolean done;
            @Override public void onBillingSetupFinished(BillingResult r) {
                if (done) return;
                done = true;
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) then.run();
                else call.reject(r.getDebugMessage(), "NO_PLAY");
            }
            @Override public void onBillingServiceDisconnected() {}
        });
    }

    // what this Google account owns now. An error is passed on as an error, never as "owns nothing"
    private void readOwned(Consumer<JSObject> ok, Consumer<String> failed) {
        billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(), (r, list) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) { failed.accept(r.getDebugMessage()); return; }
            JSArray ids = new JSArray();
            for (Purchase p : list) {
                if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                acknowledge(p);
                for (String id : p.getProducts()) ids.put(id);
            }
            ok.accept(new JSObject().put("ids", ids));
        });
    }

    // Google's rule: a purchase not acknowledged within three days is refunded
    private void acknowledge(Purchase p) {
        if (p.isAcknowledged()) return;
        billing.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), r -> {});
    }

    private void bought(BillingResult r, List<Purchase> list) {
        PluginCall call = buying;
        buying = null;
        int code = r.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) { if (call != null) call.reject("Cancelled", "CANCELLED"); return; }
        if (code != BillingClient.BillingResponseCode.OK && code != BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            if (call != null) call.reject(r.getDebugMessage());
            return;
        }
        if (list != null) for (Purchase p : list) if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
            if (call != null) call.reject("Waiting for approval", "PENDING");
            return;
        }
        readOwned(ids -> { notifyListeners("owned", ids); if (call != null) call.resolve(ids); },
                  why -> { if (call != null) call.reject(why); });
    }

    @Override
    protected void handleOnResume() {   // back from Google Play, where a plan can be cancelled or restarted
        if (billing != null && billing.isReady()) readOwned(ids -> notifyListeners("owned", ids), why -> {});
    }

    @Override
    protected void handleOnDestroy() {
        if (billing != null) billing.endConnection();
    }

    @PluginMethod
    public void owned(PluginCall call) {
        connected(call, () -> readOwned(call::resolve, call::reject));
    }

    @PluginMethod
    public void restore(PluginCall call) { owned(call); }

    private void details(PluginCall call, List<String> ids, Consumer<List<ProductDetails>> then) {
        List<QueryProductDetailsParams.Product> ask = new ArrayList<>();
        for (String id : ids) ask.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.SUBS).build());
        connected(call, () -> billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(ask).build(), (r, result) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) call.reject(r.getDebugMessage());
            else then.accept(result.getProductDetailsList());
        }));
    }

    // Google only hands over the offers this account can still get: the one with a free phase if there is one
    private static ProductDetails.SubscriptionOfferDetails offer(ProductDetails p) {
        List<ProductDetails.SubscriptionOfferDetails> all = p.getSubscriptionOfferDetails();
        if (all == null || all.isEmpty()) return null;
        for (ProductDetails.SubscriptionOfferDetails o : all)
            for (ProductDetails.PricingPhase ph : o.getPricingPhases().getPricingPhaseList())
                if (ph.getPriceAmountMicros() == 0) return o;
        return all.get(0);
    }

    @PluginMethod
    public void products(PluginCall call) {
        List<String> ids;
        try { ids = call.getArray("ids").toList(); } catch (Exception e) { call.reject("No products"); return; }
        details(call, ids, found -> {
            JSArray list = new JSArray();
            for (ProductDetails p : found) {
                ProductDetails.SubscriptionOfferDetails o = offer(p);
                if (o == null) continue;
                List<ProductDetails.PricingPhase> phases = o.getPricingPhases().getPricingPhaseList();
                ProductDetails.PricingPhase paid = phases.get(phases.size() - 1);
                int trial = 0;
                for (ProductDetails.PricingPhase ph : phases) if (ph.getPriceAmountMicros() == 0) trial = days(ph.getBillingPeriod());
                list.put(new JSObject()
                    .put("id", p.getProductId())
                    .put("price", paid.getFormattedPrice())
                    .put("value", paid.getPriceAmountMicros() / 1e6)
                    .put("currency", paid.getPriceCurrencyCode())
                    .put("period", Period.parse(paid.getBillingPeriod()).getYears() > 0 ? "year" : "month")
                    .put("trial", trial));
            }
            call.resolve(new JSObject().put("list", list));
        });
    }

    private static int days(String iso) {   // "P1W", "P7D", "P1M"
        Period d = Period.parse(iso);
        return d.getYears() * 365 + d.getMonths() * 30 + d.getDays();
    }

    @PluginMethod
    public void buy(PluginCall call) {
        String id = call.getString("id");
        if (id == null) { call.reject("No product"); return; }
        List<String> one = new ArrayList<>();
        one.add(id);
        details(call, one, found -> {
            ProductDetails.SubscriptionOfferDetails o = found.isEmpty() ? null : offer(found.get(0));
            if (o == null) { call.reject("Not in Google Play yet", "MISSING"); return; }
            List<BillingFlowParams.ProductDetailsParams> items = new ArrayList<>();
            items.add(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(found.get(0)).setOfferToken(o.getOfferToken()).build());
            getActivity().runOnUiThread(() -> {
                buying = call;
                BillingResult r = billing.launchBillingFlow(getActivity(), BillingFlowParams.newBuilder().setProductDetailsParamsList(items).build());
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) bought(r, null);
            });
        });
    }

    // A button's buzz, also with the phone on silent: the web view (Chrome's engine) drops navigator.vibrate then. Marked as
    // media, as the web view marks it, so a phone with "touch feedback" switched off still buzzes
    @PluginMethod
    public void buzz(PluginCall call) {
        Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
        int ms = call.getInt("ms", 0);
        if (ms <= 0) v.cancel();
        else {
            VibrationEffect pulse = VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE);
            if (Build.VERSION.SDK_INT >= 33) v.vibrate(pulse, new VibrationAttributes.Builder().setUsage(VibrationAttributes.USAGE_MEDIA).build());
            else v.vibrate(pulse, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build());
        }
        call.resolve();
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
