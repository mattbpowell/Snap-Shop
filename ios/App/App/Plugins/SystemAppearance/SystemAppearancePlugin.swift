import Capacitor
import UIKit

/// Exposes iOS accessibility appearance settings the web layer can't read
/// reliably on its own (WKWebView doesn't honor `prefers-reduced-transparency`).
///
///   get() → { reduceTransparency: Bool }
///   event "change" → same shape, fired when the user flips the setting
@objc(SystemAppearancePlugin)
public class SystemAppearancePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SystemAppearancePlugin"
    public let jsName = "SystemAppearance"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
    ]

    override public func load() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(changed),
            name: UIAccessibility.reduceTransparencyStatusDidChangeNotification,
            object: nil
        )
    }

    private func snapshot() -> [String: Any] {
        ["reduceTransparency": UIAccessibility.isReduceTransparencyEnabled]
    }

    @objc func get(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.snapshot()) }
    }

    @objc private func changed() {
        DispatchQueue.main.async { self.notifyListeners("change", data: self.snapshot()) }
    }
}
