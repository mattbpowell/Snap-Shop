import Capacitor
import UIKit

/// Real Liquid Glass tab bar (List · Snap · Shop) drawn natively above the
/// web view, so it follows the system Liquid Glass appearance (Clear /
/// Tinted), Reduce Transparency, and gets true refraction + morphing —
/// none of which CSS backdrop-filter can do.
///
/// JS owns the state; native just renders it:
///   configure({ visible, screen, hasList, collapsed })
///   event "tap" → { target: "review" | "upload" | "store" }
///
/// Collapsed: the bar sinks away and the glass shutter glides to the
/// bottom-left (both live in a UIGlassContainerEffect, so they merge and
/// separate like system glass).
@objc(NativeDockPlugin)
public class NativeDockPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeDockPlugin"
    public let jsName = "NativeDock"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
    ]

    private var dock: DockView?

    @objc func configure(_ call: CAPPluginCall) {
        let state = DockView.State(
            visible: call.getBool("visible") ?? true,
            screen: call.getString("screen") ?? "upload",
            hasList: call.getBool("hasList") ?? false,
            collapsed: call.getBool("collapsed") ?? false
        )
        DispatchQueue.main.async {
            guard #available(iOS 26.0, *) else {
                call.reject("Liquid Glass requires iOS 26")
                return
            }
            if self.dock == nil {
                guard let host = self.bridge?.viewController?.view else {
                    call.reject("No host view")
                    return
                }
                let dock = DockView(frame: host.bounds)
                dock.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                dock.onTap = { [weak self] target in
                    self?.notifyListeners("tap", data: ["target": target])
                }
                host.addSubview(dock)
                self.dock = dock
            }
            self.dock?.apply(state, animated: true)
            call.resolve()
        }
    }
}

/// Full-screen overlay that only intercepts touches on its glass controls.
final class DockView: UIView {
    struct State: Equatable {
        var visible: Bool
        var screen: String
        var hasList: Bool
        var collapsed: Bool
    }

    var onTap: ((String) -> Void)?

    private var state = State(visible: false, screen: "upload", hasList: false, collapsed: false)
    private let container = PassthroughEffectView(effect: nil)
    private let bar = UIVisualEffectView(effect: nil)
    private let shutter = UIVisualEffectView(effect: nil)
    private let shutterDisc = UIView()
    private let shutterRing = UIView()
    // Rainbow ring: a conic gradient masked to a stroke, slowly turning —
    // the same AI spectrum the app uses for "the model is working".
    private let ringGradient = CAGradientLayer()
    private let ringMask = CAShapeLayer()
    private let ringWidth: CGFloat = 3.5
    private let shutterIcon = UIImageView()
    private let listButton = UIButton(type: .system)
    private let shopButton = UIButton(type: .system)
    private let snapLabel = UILabel()

    private let barHeight: CGFloat = 68
    private let shutterSize: CGFloat = 62
    private let sideMargin: CGFloat = 16
    private let bottomGap: CGFloat = 10

    private let ink = UIColor(red: 10/255, green: 11/255, blue: 15/255, alpha: 1)
    private let inkMuted = UIColor(red: 138/255, green: 144/255, blue: 156/255, alpha: 1)
    private let brand = UIColor(red: 20/255, green: 176/255, blue: 98/255, alpha: 1)

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        // The app's palette is light-only; keep the glass in step with it.
        overrideUserInterfaceStyle = .light
        alpha = 0

        if #available(iOS 26.0, *) {
            let containerEffect = UIGlassContainerEffect()
            containerEffect.spacing = 18
            container.effect = containerEffect
            bar.effect = UIGlassEffect(style: .regular)
            let shutterGlass = UIGlassEffect(style: .regular)
            shutterGlass.isInteractive = true
            shutter.effect = shutterGlass
            bar.cornerConfiguration = .capsule()
            shutter.cornerConfiguration = .capsule()
        }

        container.frame = bounds
        container.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(container)
        container.contentView.addSubview(bar)
        container.contentView.addSubview(shutter)

        configureTab(listButton, title: "List", symbol: "checklist", target: "review")
        configureTab(shopButton, title: "Shop", symbol: "cart", target: "store")
        bar.contentView.addSubview(listButton)
        bar.contentView.addSubview(shopButton)

        snapLabel.text = "Snap"
        snapLabel.font = .systemFont(ofSize: 11, weight: .semibold)
        snapLabel.textAlignment = .center
        bar.contentView.addSubview(snapLabel)

        // Shutter: ink ring + ink disc with the aperture glyph, on glass.
        shutterRing.isUserInteractionEnabled = false
        ringGradient.type = .conic
        ringGradient.startPoint = CGPoint(x: 0.5, y: 0.5)
        ringGradient.endPoint = CGPoint(x: 0.5, y: 0)
        ringGradient.colors = [
            UIColor(red: 139/255, green: 92/255, blue: 246/255, alpha: 1),  // violet
            UIColor(red: 236/255, green: 72/255, blue: 153/255, alpha: 1),  // pink
            UIColor(red: 251/255, green: 146/255, blue: 60/255, alpha: 1),  // orange
            UIColor(red: 250/255, green: 204/255, blue: 21/255, alpha: 1),  // yellow
            UIColor(red: 34/255, green: 211/255, blue: 238/255, alpha: 1),  // cyan
            UIColor(red: 139/255, green: 92/255, blue: 246/255, alpha: 1),  // back to violet
        ].map(\.cgColor)
        ringMask.fillColor = UIColor.clear.cgColor
        ringMask.strokeColor = UIColor.black.cgColor
        ringMask.lineWidth = ringWidth
        ringGradient.mask = ringMask
        shutterRing.layer.addSublayer(ringGradient)
        if !UIAccessibility.isReduceMotionEnabled {
            let spin = CABasicAnimation(keyPath: "transform.rotation.z")
            spin.fromValue = 0
            spin.toValue = Double.pi * 2
            spin.duration = 8
            spin.repeatCount = .infinity
            spin.isRemovedOnCompletion = false
            ringGradient.add(spin, forKey: "spin")
        }
        shutterDisc.isUserInteractionEnabled = false
        shutterIcon.image = UIImage(systemName: "camera.aperture",
                                    withConfiguration: UIImage.SymbolConfiguration(pointSize: 21, weight: .medium))
        shutterIcon.tintColor = .white
        shutterIcon.contentMode = .center
        shutter.contentView.addSubview(shutterRing)
        shutter.contentView.addSubview(shutterDisc)
        shutterDisc.addSubview(shutterIcon)
        let tap = UITapGestureRecognizer(target: self, action: #selector(snapTapped))
        shutter.addGestureRecognizer(tap)
        shutter.accessibilityLabel = "Snap a list"
        shutter.isAccessibilityElement = true
        shutter.accessibilityTraits = .button

        let snapSlotTap = UITapGestureRecognizer(target: self, action: #selector(snapTapped))
        snapLabel.isUserInteractionEnabled = true
        snapLabel.addGestureRecognizer(snapSlotTap)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    private func configureTab(_ button: UIButton, title: String, symbol: String, target: String) {
        var config = UIButton.Configuration.plain()
        config.image = UIImage(systemName: symbol,
                               withConfiguration: UIImage.SymbolConfiguration(pointSize: 19, weight: .semibold))
        config.imagePlacement = .top
        config.imagePadding = 3
        var attrs = AttributeContainer()
        attrs.font = UIFont.systemFont(ofSize: 11, weight: .semibold)
        config.attributedTitle = AttributedString(title, attributes: attrs)
        config.contentInsets = .zero
        button.configuration = config
        button.addAction(UIAction { [weak self] _ in self?.onTap?(target) }, for: .primaryActionTriggered)
        button.accessibilityLabel = title
    }

    @objc private func snapTapped() {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        onTap?("upload")
    }

    // Only the glass controls take touches; everything else falls through
    // to the web view underneath.
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard state.visible, alpha > 0.01 else { return nil }
        let hit = super.hitTest(point, with: event)
        if hit === self || hit === container || hit === container.contentView { return nil }
        return hit
    }

    func apply(_ next: State, animated: Bool) {
        let previous = state
        state = next
        updateStyling()
        let changes = {
            self.alpha = next.visible ? 1 : 0
            self.layoutDock()
        }
        if animated && previous != next {
            UIView.animate(withDuration: 0.5, delay: 0, usingSpringWithDamping: 0.82,
                           initialSpringVelocity: 0, options: [.beginFromCurrentState, .allowUserInteraction],
                           animations: changes)
        } else {
            changes()
        }
    }

    private func updateStyling() {
        let onUpload = state.screen == "upload"
        style(listButton, active: state.screen == "review", enabled: state.hasList)
        style(shopButton, active: state.screen == "store", enabled: state.hasList)
        snapLabel.textColor = onUpload ? ink : inkMuted
        shutterDisc.backgroundColor = onUpload ? brand : ink
    }

    private func style(_ button: UIButton, active: Bool, enabled: Bool) {
        button.isEnabled = enabled
        button.alpha = enabled ? 1 : 0.3
        button.tintColor = active ? ink : inkMuted
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        layoutDock()
    }

    private func layoutDock() {
        let safeBottom = safeAreaInsets.bottom
        let width = min(bounds.width - sideMargin * 2, 448)
        let barX = (bounds.width - width) / 2
        let barY = bounds.height - safeBottom - bottomGap - barHeight

        bar.bounds = CGRect(x: 0, y: 0, width: width, height: barHeight)
        bar.center = CGPoint(x: barX + width / 2, y: barY + barHeight / 2)
        bar.alpha = state.collapsed ? 0 : 1
        bar.transform = state.collapsed
            ? CGAffineTransform(translationX: 0, y: barHeight + safeBottom + 20)
            : .identity

        let third = width / 3
        listButton.frame = CGRect(x: 0, y: 0, width: third, height: barHeight)
        shopButton.frame = CGRect(x: third * 2, y: 0, width: third, height: barHeight)
        snapLabel.frame = CGRect(x: third, y: barHeight - 26, width: third, height: 16)

        // Shutter: rises from the bar's center slot, or parks bottom-left.
        let expandedCenter = CGPoint(x: bounds.midX, y: barY + 34 - shutterSize / 2 + 6)
        let collapsedCenter = CGPoint(x: sideMargin + shutterSize / 2,
                                      y: bounds.height - safeBottom - bottomGap - shutterSize / 2)
        shutter.bounds = CGRect(x: 0, y: 0, width: shutterSize, height: shutterSize)
        shutter.center = state.collapsed ? collapsedCenter : expandedCenter

        shutterRing.frame = shutter.bounds.insetBy(dx: 3, dy: 3)
        ringGradient.frame = shutterRing.bounds
        ringMask.frame = shutterRing.bounds
        ringMask.path = UIBezierPath(ovalIn: shutterRing.bounds.insetBy(dx: ringWidth / 2, dy: ringWidth / 2)).cgPath
        shutterDisc.frame = shutter.bounds.insetBy(dx: 8, dy: 8)
        shutterDisc.layer.cornerRadius = shutterDisc.bounds.width / 2
        shutterIcon.frame = shutterDisc.bounds
    }
}

/// UIVisualEffectView that lets touches through its own empty area.
final class PassthroughEffectView: UIVisualEffectView {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let hit = super.hitTest(point, with: event)
        return (hit === self || hit === contentView) ? nil : hit
    }
}
