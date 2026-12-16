import Capacitor
import SafariServices
import StoreKit

/// What only the system can do. JavaScript side: ios-app/native.js.
/// - safari: shows a web page in Safari's own page over the app, with Done to come back.
/// - restore: asks the App Store for what this Apple Account bought. Gives { ids }; rejects with "CANCELLED" when the
///   person closes Apple's sign-in.
/// - products: ShiKanji Plus as the App Store sells it here: { list: [{ id, price, value, currency, period, trial }] } in
///   the shop's own currency. trial: the free days this Apple Account can still get (0 when it had them already).
/// - buy: Apple's own pay sheet for one of them. Gives { ids } (what the account owns afterwards); rejects with
///   "CANCELLED" when closed, "PENDING" when it waits for someone's OK (Ask to Buy).
/// - owned: what the account owns now, without asking anything ({ ids }). Quick, for every start of the app.
/// - event "owned": { ids } whenever that changes while the app runs (a renewal, a refund, a purchase on another device).
class SystemPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "SystemPlugin"
    let jsName = "System"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "safari", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "owned", returnType: CAPPluginReturnPromise)
    ]
    private var updates: Task<Void, Never>?

    override func load() {
        // Apple's rule: listen for purchases from the very start, or one made outside the app (or approved later) is lost
        updates = Task.detached { [weak self] in
            for await result in StoreKit.Transaction.updates {
                if case .verified(let t) = result { await t.finish() }
                await self?.tellOwned()
            }
        }
    }
    deinit { updates?.cancel() }

    @objc func safari(_ call: CAPPluginCall) {
        // SFSafariViewController crashes the app on any other kind of address
        guard let text = call.getString("url"), let url = URL(string: text),
              ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { call.reject("Bad address"); return }
        DispatchQueue.main.async {
            guard var top = self.bridge?.viewController else { call.reject("No screen"); return }
            while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
            if top is SFSafariViewController { call.resolve(); return }   // a double tap
            let page = SFSafariViewController(url: url)
            // the whole screen: no strip of the app left above it to tap by accident, only Done leads back
            page.modalPresentationStyle = .overFullScreen
            top.present(page, animated: true) { call.resolve() }
        }
    }

    private func ownedIds() async -> [String] {
        var ids: [String] = []
        for await result in StoreKit.Transaction.currentEntitlements {
            if case .verified(let t) = result, t.revocationDate == nil { ids.append(t.productID) }
        }
        return ids
    }
    private func tellOwned() async { notifyListeners("owned", data: ["ids": await ownedIds()]) }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve(["ids": await ownedIds()])
            } catch StoreKitError.userCancelled {
                call.reject("Cancelled", "CANCELLED")
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func owned(_ call: CAPPluginCall) {
        Task { call.resolve(["ids": await ownedIds()]) }
    }

    private static func unitName(_ u: Product.SubscriptionPeriod.Unit) -> (String, Int) {
        switch u {
        case .day: return ("day", 1)
        case .week: return ("week", 7)
        case .month: return ("month", 30)
        case .year: return ("year", 365)
        @unknown default: return ("month", 30)
        }
    }

    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                var list: [[String: Any]] = []
                for p in try await Product.products(for: ids) {
                    var item: [String: Any] = ["id": p.id, "price": p.displayPrice,
                                               "value": NSDecimalNumber(decimal: p.price).doubleValue,
                                               "currency": p.priceFormatStyle.currencyCode]
                    if let sub = p.subscription {
                        let (name, _) = SystemPlugin.unitName(sub.subscriptionPeriod.unit)
                        let n = sub.subscriptionPeriod.value
                        item["period"] = n == 1 ? name : "\(n) \(name)"
                        var trial = 0
                        if let o = sub.introductoryOffer, o.paymentMode == .freeTrial, await sub.isEligibleForIntroOffer {
                            trial = o.period.value * SystemPlugin.unitName(o.period.unit).1
                        }
                        item["trial"] = trial
                    }
                    list.append(item)
                }
                call.resolve(["list": list])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func buy(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("No product"); return }
        Task {
            do {
                guard let p = try await Product.products(for: [id]).first else {
                    call.reject("Not in the App Store yet", "MISSING"); return
                }
                switch try await p.purchase() {
                case .success(let result):
                    guard case .verified(let t) = result else {
                        call.reject("Apple could not confirm this purchase", "UNVERIFIED"); return
                    }
                    await t.finish()
                    call.resolve(["ids": await ownedIds()])
                case .userCancelled:
                    call.reject("Cancelled", "CANCELLED")
                case .pending:
                    call.reject("Waiting for approval", "PENDING")
                @unknown default:
                    call.reject("Unknown result")
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }
}
