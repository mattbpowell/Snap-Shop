import Capacitor
import MultipeerConnectivity
import UIKit

/// Phone-to-phone link for "Shop together", over Multipeer Connectivity
/// (Bluetooth + peer-to-peer Wi-Fi). No internet, no server, no account —
/// works with zero bars inside a store. Encrypted (encryptionPreference
/// .required). JS owns all session logic; this plugin is just the radio.
///
/// Methods
///   start({ displayName, advertise, browse, info })   info → discoveryInfo
///   invite({ key, context })                          ask a found host to connect
///   respond({ key, accept })                          answer an incoming request
///   send({ data })                                    reliable, to all connected
///   stop()
/// Events
///   peerFound { key, name, info }   peerLost { key }
///   invitation { key, name, context }
///   peerState { key, name, state: "connecting" | "connected" | "notConnected" }
///   message { key, name, data }
@objc(ShopTogetherPlugin)
public class ShopTogetherPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ShopTogetherPlugin"
    public let jsName = "ShopTogether"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "invite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "respond", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    static let serviceType = "snapshop" // Info.plist NSBonjourServices: _snapshop._tcp/_udp

    private let link = PeerLink()

    override public func load() {
        link.emit = { [weak self] event, data in
            self?.notifyListeners(event, data: data)
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        let name = call.getString("displayName").flatMap { $0.isEmpty ? nil : $0 } ?? UIDevice.current.name
        let info = (call.getObject("info") ?? [:]).compactMapValues { "\($0)" }
        link.start(
            displayName: String(name.prefix(60)),
            advertise: call.getBool("advertise") ?? false,
            browse: call.getBool("browse") ?? false,
            info: info
        )
        call.resolve()
    }

    @objc func invite(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { call.reject("Missing key"); return }
        let context = call.getObject("context").flatMap { try? JSONSerialization.data(withJSONObject: $0) }
        link.invite(key: key, context: context) ? call.resolve() : call.reject("Peer not found")
    }

    @objc func respond(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { call.reject("Missing key"); return }
        link.respond(key: key, accept: call.getBool("accept") ?? false)
        call.resolve()
    }

    @objc func send(_ call: CAPPluginCall) {
        guard let data = call.getString("data") else { call.reject("Missing data"); return }
        do {
            try link.send(data)
            call.resolve()
        } catch {
            call.reject("Send failed: \(error.localizedDescription)")
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        link.stop()
        call.resolve()
    }
}

/// The Multipeer machinery. Peers are referenced from JS by an opaque key.
final class PeerLink: NSObject, MCSessionDelegate, MCNearbyServiceAdvertiserDelegate, MCNearbyServiceBrowserDelegate {
    var emit: ((String, [String: Any]) -> Void)?

    private var peerID: MCPeerID?
    private var session: MCSession?
    private var advertiser: MCNearbyServiceAdvertiser?
    private var browser: MCNearbyServiceBrowser?

    private let lock = NSLock()
    private var keys: [MCPeerID: String] = [:]
    private var peers: [String: MCPeerID] = [:]
    private var pendingInvitations: [String: (Bool, MCSession?) -> Void] = [:]
    private var counter = 0

    private func key(for peer: MCPeerID) -> String {
        lock.lock(); defer { lock.unlock() }
        if let k = keys[peer] { return k }
        counter += 1
        let k = "p\(counter)"
        keys[peer] = k
        peers[k] = peer
        return k
    }

    private func peer(for key: String) -> MCPeerID? {
        lock.lock(); defer { lock.unlock() }
        return peers[key]
    }

    func start(displayName: String, advertise: Bool, browse: Bool, info: [String: String]) {
        stop()
        let me = MCPeerID(displayName: displayName)
        let session = MCSession(peer: me, securityIdentity: nil, encryptionPreference: .required)
        session.delegate = self
        self.peerID = me
        self.session = session
        if advertise {
            let adv = MCNearbyServiceAdvertiser(peer: me, discoveryInfo: info, serviceType: ShopTogetherPlugin.serviceType)
            adv.delegate = self
            adv.startAdvertisingPeer()
            advertiser = adv
        }
        if browse {
            let br = MCNearbyServiceBrowser(peer: me, serviceType: ShopTogetherPlugin.serviceType)
            br.delegate = self
            br.startBrowsingForPeers()
            browser = br
        }
    }

    func stop() {
        advertiser?.stopAdvertisingPeer()
        browser?.stopBrowsingForPeers()
        session?.disconnect()
        advertiser = nil
        browser = nil
        session = nil
        lock.lock()
        pendingInvitations.removeAll()
        keys.removeAll()
        peers.removeAll()
        lock.unlock()
    }

    func invite(key: String, context: Data?) -> Bool {
        guard let peer = peer(for: key), let session, let browser else { return false }
        browser.invitePeer(peer, to: session, withContext: context, timeout: 30)
        return true
    }

    func respond(key: String, accept: Bool) {
        lock.lock()
        let handler = pendingInvitations.removeValue(forKey: key)
        lock.unlock()
        handler?(accept, accept ? session : nil)
    }

    func send(_ text: String) throws {
        guard let session, !session.connectedPeers.isEmpty else { return }
        try session.send(Data(text.utf8), toPeers: session.connectedPeers, with: .reliable)
    }

    // MARK: Browser
    func browser(_ browser: MCNearbyServiceBrowser, foundPeer peerID: MCPeerID, withDiscoveryInfo info: [String: String]?) {
        emit?("peerFound", ["key": key(for: peerID), "name": peerID.displayName, "info": info ?? [:]])
    }

    func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID) {
        emit?("peerLost", ["key": key(for: peerID)])
    }

    func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: Error) {
        emit?("error", ["message": "Browsing failed: \(error.localizedDescription)"])
    }

    // MARK: Advertiser
    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didReceiveInvitationFromPeer peerID: MCPeerID, withContext context: Data?, invitationHandler: @escaping (Bool, MCSession?) -> Void) {
        let k = key(for: peerID)
        lock.lock(); pendingInvitations[k] = invitationHandler; lock.unlock()
        let ctx = context.flatMap { try? JSONSerialization.jsonObject(with: $0) } ?? [:]
        emit?("invitation", ["key": k, "name": peerID.displayName, "context": ctx])
    }

    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: Error) {
        emit?("error", ["message": "Advertising failed: \(error.localizedDescription)"])
    }

    // MARK: Session
    func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState) {
        let s: String
        switch state {
        case .connected: s = "connected"
        case .connecting: s = "connecting"
        default: s = "notConnected"
        }
        emit?("peerState", ["key": key(for: peerID), "name": peerID.displayName, "state": s])
    }

    func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID) {
        guard let text = String(data: data, encoding: .utf8) else { return }
        emit?("message", ["key": key(for: peerID), "name": peerID.displayName, "data": text])
    }

    func session(_ session: MCSession, didReceive stream: InputStream, withName streamName: String, fromPeer peerID: MCPeerID) {}
    func session(_ session: MCSession, didStartReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, with progress: Progress) {}
    func session(_ session: MCSession, didFinishReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, at localURL: URL?, withError error: Error?) {}
}
