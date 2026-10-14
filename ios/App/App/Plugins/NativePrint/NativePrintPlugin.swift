import Capacitor
import UIKit

/// Native printing for the WKWebView build.
///
/// `window.open()` + `window.print()` (what the web/PWA path uses) are
/// silent no-ops inside Capacitor's WKWebView, so the Print button did
/// nothing on device. This hands the list's HTML to UIKit's print sheet,
/// which gives AirPrint plus the share/"Save to Files" PDF option.
///
///   printHTML({ html, jobName? }) → { completed: Bool }
@objc(NativePrintPlugin)
public class NativePrintPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativePrintPlugin"
    public let jsName = "NativePrint"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "printHTML", returnType: CAPPluginReturnPromise),
    ]

    @objc func printHTML(_ call: CAPPluginCall) {
        guard let html = call.getString("html"), !html.isEmpty else {
            call.reject("Missing 'html'")
            return
        }
        let jobName = call.getString("jobName") ?? "Snap & Shop"

        DispatchQueue.main.async {
            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = jobName

            let formatter = UIMarkupTextPrintFormatter(markupText: html)
            // ~0.5in margins
            formatter.perPageContentInsets = UIEdgeInsets(top: 36, left: 36, bottom: 36, right: 36)

            let controller = UIPrintInteractionController.shared
            controller.printInfo = info
            controller.printFormatter = formatter
            controller.present(animated: true) { _, completed, error in
                if let error {
                    call.reject("Print failed: \(error.localizedDescription)")
                } else {
                    call.resolve(["completed": completed])
                }
            }
        }
    }
}
