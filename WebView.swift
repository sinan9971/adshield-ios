import SwiftUI
import UIKit
import WebKit

struct WebView: UIViewRepresentable {
    let url: URL

    private static let darkBackground = UIColor(
        red: 15.0 / 255.0,
        green: 15.0 / 255.0,
        blue: 15.0 / 255.0,
        alpha: 1.0
    )

    private static let safariUserAgent =
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1"

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let contentController = WKUserContentController()
        if let adblockScript = loadAdBlockScript() {
            let userScript = WKUserScript(
                source: adblockScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: false
            )
            contentController.addUserScript(userScript)
        }

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = contentController
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.allowsAirPlayForMediaPlayback = true
        configuration.allowsPictureInPictureMediaPlayback = true
        configuration.websiteDataStore = .default()

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.customUserAgent = Self.safariUserAgent
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = Self.darkBackground
        webView.scrollView.backgroundColor = Self.darkBackground
        webView.scrollView.indicatorStyle = .white
        webView.scrollView.contentInsetAdjustmentBehavior = .never

        context.coordinator.attach(webView: webView)
        webView.load(URLRequest(url: url))

        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Navigation is managed by the WKWebView instance once loaded.
    }

    private func loadAdBlockScript() -> String? {
        guard let scriptURL = Bundle.main.url(forResource: "adblock", withExtension: "js") else {
            print("AdShield: Could not locate adblock.js in main bundle.")
            return nil
        }

        do {
            return try String(contentsOf: scriptURL, encoding: .utf8)
        } catch {
            print("AdShield: Failed to read adblock.js: \(error.localizedDescription)")
            return nil
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        private weak var webView: WKWebView?
        private var backgroundObserver: NSObjectProtocol?

        func attach(webView: WKWebView) {
            self.webView = webView

            if let existing = backgroundObserver {
                NotificationCenter.default.removeObserver(existing)
            }

            backgroundObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.didEnterBackgroundNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                self?.resumePlaybackIfNeeded()
            }
        }

        deinit {
            if let observer = backgroundObserver {
                NotificationCenter.default.removeObserver(observer)
            }
        }

        private func resumePlaybackIfNeeded() {
            guard let webView else { return }
            let js = "if (window.__adshieldResumeIfInterrupted) { window.__adshieldResumeIfInterrupted(); }"
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak webView] in
                webView?.evaluateJavaScript(js, completionHandler: nil)
            }
        }

        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if navigationAction.targetFrame == nil {
                webView.load(navigationAction.request)
            }
            return nil
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            decisionHandler(.allow)
        }
    }
}
