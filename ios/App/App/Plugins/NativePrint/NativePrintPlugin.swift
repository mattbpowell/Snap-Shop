import Capacitor
import UIKit
import WebKit

/// Native printing for the WKWebView build.
///
/// `window.open()` + `window.print()` (what the web/PWA path uses) are
/// silent no-ops inside Capacitor's WKWebView. We render the list's HTML in
/// an off-screen WKWebView and print its `viewPrintFormatter()` — real
/// WebKit layout (flex rows, two columns, checkboxes), unlike
/// UIMarkupTextPrintFormatter, which ignored the CSS and ran text into the
/// printer's unprintable edge.
///
/// Margins: `perPageContentInsets` is applied INSIDE the printer's own
/// printable area, so content never lands in the clipped border.
///
///   printHTML({ html, jobName? }) → { completed: Bool }
@objc(NativePrintPlugin)
public class NativePrintPlugin: CAPPlugin, CAPBridgedPlugin, WKNavigationDelegate {
    public let identifier = "NativePrintPlugin"
    public let jsName = "NativePrint"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "printHTML", returnType: CAPPluginReturnPromise),
    ]

    // Kept alive until the print sheet finishes.
    private var printWebView: WKWebView?
    private var pendingCall: CAPPluginCall?
    private var pendingJobName = "Snap & Shop"

    /// ~0.6 in on every side, on top of the printer's hardware margin.
    private let contentInset: CGFloat = 43

    @objc func printHTML(_ call: CAPPluginCall) {
        guard let html = call.getString("html"), !html.isEmpty else {
            call.reject("Missing 'html'")
            return
        }
        DispatchQueue.main.async {
            self.pendingCall = call
            self.pendingJobName = call.getString("jobName") ?? "Snap & Shop"
            // US Letter in points; WebKit reflows to the real paper size.
            let webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 612, height: 792))
            webView.navigationDelegate = self
            webView.isOpaque = false
            self.printWebView = webView
            webView.loadHTMLString(html, baseURL: nil)
        }
    }

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === printWebView, let call = pendingCall else { return }

        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = pendingJobName

        let formatter = webView.viewPrintFormatter()
        formatter.perPageContentInsets = UIEdgeInsets(
            top: contentInset, left: contentInset, bottom: contentInset, right: contentInset
        )

        let controller = UIPrintInteractionController.shared
        controller.printInfo = info
        controller.printFormatter = formatter
        controller.present(animated: true) { [weak self] _, completed, error in
            if let error {
                call.reject("Print failed: \(error.localizedDescription)")
            } else {
                call.resolve(["completed": completed])
            }
            self?.printWebView = nil
            self?.pendingCall = nil
        }
    }

    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        pendingCall?.reject("Print failed: \(error.localizedDescription)")
        printWebView = nil
        pendingCall = nil
    }
}
