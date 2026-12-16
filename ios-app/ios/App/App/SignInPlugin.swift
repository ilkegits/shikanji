import AuthenticationServices
import Capacitor
import CryptoKit

/// The app's own screen: Capacitor's, plus the sign-in plugin below and SystemPlugin.swift.
class AppViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SignInPlugin())
        bridge?.registerPluginInstance(SystemPlugin())
        bridge?.registerPluginInstance(WidgetPlugin())
    }
}

/// The two sign-ins that have to be native. JavaScript side: ios-app/native.js.
/// - apple: the system's Sign in with Apple pop-up. Gives { token, nonce, name, code }. code: Apple's one-time code, which the
///   server function apple-token trades for a refresh token so Delete account can revoke it (App Review 5.1.1(v)).
/// - web: opens a sign-in page (Google refuses to run inside an app's own web view) and gives { url } it came back with.
/// Both reject with the code "CANCELLED" when the person closes them.
class SignInPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "SignInPlugin"
    let jsName = "SignIn"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "apple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "web", returnType: CAPPluginReturnPromise)
    ]
    private var appleCall: CAPPluginCall?
    private var nonce = ""
    private var session: ASWebAuthenticationSession?

    @objc func apple(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.appleCall == nil else { call.reject("Already signing in"); return }
            // Apple signs the hash, Supabase is given the original: a stolen token can't be replayed
            self.nonce = SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) }.map { String(format: "%02x", $0) }.joined()
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.fullName, .email]
            request.nonce = SHA256.hash(data: Data(self.nonce.utf8)).map { String(format: "%02x", $0) }.joined()
            self.appleCall = call
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    @objc func web(_ call: CAPPluginCall) {
        guard let text = call.getString("url"), let url = URL(string: text), url.scheme == "https",
              let scheme = call.getString("scheme") else { call.reject("Bad address"); return }
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { back, error in
                self.session = nil
                if let back = back { call.resolve(["url": back.absoluteString]); return }
                let closed = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                call.reject(error?.localizedDescription ?? "Sign-in failed", closed ? "CANCELLED" : nil)
            }
            session.presentationContextProvider = self
            self.session = session
            if !session.start() { self.session = nil; call.reject("Couldn't open the sign-in page") }
        }
    }
}

extension SignInPlugin: ASAuthorizationControllerDelegate {
    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        defer { appleCall = nil }
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = credential.identityToken, let token = String(data: data, encoding: .utf8) else {
            appleCall?.reject("Apple sent no sign-in token"); return
        }
        // Apple gives the name only the very first time
        let name = credential.fullName.map { PersonNameComponentsFormatter().string(from: $0) } ?? ""
        let code = credential.authorizationCode.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        appleCall?.resolve(["token": token, "nonce": nonce, "name": name, "code": code])
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let closed = (error as? ASAuthorizationError)?.code == .canceled
        appleCall?.reject(error.localizedDescription, closed ? "CANCELLED" : nil)
        appleCall = nil
    }
}

extension SignInPlugin: ASAuthorizationControllerPresentationContextProviding, ASWebAuthenticationPresentationContextProviding {
    private var window: ASPresentationAnchor { bridge?.viewController?.view.window ?? ASPresentationAnchor() }
    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window }
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }
}
