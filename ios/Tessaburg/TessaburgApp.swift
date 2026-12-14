// Tessaburg for iPhone and iPad: the web game (bundled in www/) in a
// full-screen WebKit view. The game runs offline; online regions need a
// Tessaburg server, which the player picks in the game's Region panel.
import SwiftUI
import WebKit

@main
struct TessaburgApp: App {
    @Environment(\.scenePhase) private var phase
    private let game = GameModel()

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color.black.ignoresSafeArea()
                GameView(model: game)
            }
            .statusBarHidden(true)
            .persistentSystemOverlays(.hidden)
            .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        }
        .onChange(of: phase) { newPhase in
            // save the city before iOS may stop the app
            if newPhase != .active { game.save() }
        }
    }
}

final class GameModel {
    weak var web: WKWebView?

    func save() {
        web?.evaluateJavaScript("window.gridhaven && window.gridhaven.save && window.gridhaven.save(false)", completionHandler: nil)
    }
}

struct GameView: UIViewRepresentable {
    let model: GameModel

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default() // saved cities live in localStorage

        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.56, green: 0.82, blue: 1.0, alpha: 1)
        web.scrollView.backgroundColor = web.backgroundColor
        web.scrollView.isScrollEnabled = false // the game moves its own camera
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.delegate = context.coordinator
        web.navigationDelegate = context.coordinator
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif

        if let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www") {
            web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }
        model.web = web
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, UIScrollViewDelegate {
        // no page zoom: pinch belongs to the game's camera
        func viewForZooming(in scrollView: UIScrollView) -> UIView? { nil }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.cancel) }
            if url.isFileURL || url.scheme == "about" { return decisionHandler(.allow) }
            // a link in the game opens in Safari
            if action.navigationType == .linkActivated { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }

        // iOS may end the page's process under memory pressure: start it again
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.reload()
        }
    }
}
