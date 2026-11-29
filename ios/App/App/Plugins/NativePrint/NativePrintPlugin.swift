import Capacitor
import UIKit

/// Native printing for the WKWebView build.
///
/// `window.print()` is a no-op in Capacitor's WKWebView, and printing HTML
/// through UIKit's formatters paginated badly (columns sliced at the page
/// bottom, text auto-scaled). So we DRAW the list into a PDF ourselves with
/// exact layout control, then hand that PDF to the iOS print sheet:
///   • fixed 0.75in margins — well inside any printer's unprintable edge
///   • two columns that flow column → column → page
///   • an item never splits across a boundary; a section heading never
///     sits alone at the bottom of a column
///
///   printList({ title, subtitle, groups: [{ name, items: [{ name, quantity?, note?, checked }] }] })
///     → { completed: Bool }
@objc(NativePrintPlugin)
public class NativePrintPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativePrintPlugin"
    public let jsName = "NativePrint"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "printList", returnType: CAPPluginReturnPromise),
    ]

    @objc func printList(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? "Snap & Shop"
        let subtitle = call.getString("subtitle") ?? ""
        let groups: [ListPDF.Group] = (call.getArray("groups", JSObject.self) ?? []).map { g in
            ListPDF.Group(
                name: (g["name"] as? String) ?? "",
                items: ((g["items"] as? [JSObject]) ?? []).map { i in
                    ListPDF.Item(
                        name: (i["name"] as? String) ?? "",
                        quantity: (i["quantity"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                        note: (i["note"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                        checked: (i["checked"] as? Bool) ?? false
                    )
                }
            )
        }.filter { !$0.items.isEmpty }
        guard !groups.isEmpty else {
            call.reject("Nothing to print")
            return
        }

        DispatchQueue.main.async {
            let pdf = ListPDF(title: title, subtitle: subtitle, groups: groups).render()
            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = title
            let controller = UIPrintInteractionController.shared
            controller.printInfo = info
            controller.printingItem = pdf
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

/// Draws the shopping list as a paginated, two-column PDF.
struct ListPDF {
    struct Item { let name: String; let quantity: String?; let note: String?; let checked: Bool }
    struct Group { let name: String; let items: [Item] }

    let title: String
    let subtitle: String
    let groups: [Group]

    // US Letter for US-region users, A4 elsewhere.
    private var pageSize: CGSize {
        let region: String?
        if #available(iOS 16, *) { region = Locale.current.region?.identifier } else { region = Locale.current.regionCode }
        return region == "US" ? CGSize(width: 612, height: 792) : CGSize(width: 595, height: 842)
    }
    private let margin: CGFloat = 54          // 0.75 in
    private let columnGap: CGFloat = 26
    private let footerHeight: CGFloat = 18

    private let ink = UIColor(white: 0.07, alpha: 1)
    private let muted = UIColor(white: 0.45, alpha: 1)
    private let faint = UIColor(white: 0.75, alpha: 1)

    private var titleFont: UIFont { .systemFont(ofSize: 18, weight: .bold) }
    private var metaFont: UIFont { .systemFont(ofSize: 9, weight: .regular) }
    private var sectionFont: UIFont { .systemFont(ofSize: 8.5, weight: .bold) }
    private var itemFont: UIFont { .systemFont(ofSize: 10.5, weight: .regular) }
    private var qtyFont: UIFont { .monospacedDigitSystemFont(ofSize: 9, weight: .medium) }
    private var noteFont: UIFont { .italicSystemFont(ofSize: 8.5) }

    private let box: CGFloat = 9
    private let boxGap: CGFloat = 6
    private let itemSpacing: CGFloat = 4.5
    private let sectionSpacing: CGFloat = 12

    func render() -> Data {
        let size = pageSize
        let bounds = CGRect(origin: .zero, size: size)
        let renderer = UIGraphicsPDFRenderer(bounds: bounds)
        let colWidth = (size.width - margin * 2 - columnGap) / 2
        let contentBottom = size.height - margin - footerHeight

        return renderer.pdfData { ctx in
            var page = 0
            var column = 0
            var y: CGFloat = 0
            var columnTop: CGFloat = 0

            func startPage() {
                ctx.beginPage()
                page += 1
                column = 0
                columnTop = page == 1 ? drawHeader(width: size.width) : margin
                y = columnTop
                drawFooter(page: page, size: size)
                drawColumnRule(top: columnTop, bottom: contentBottom, size: size)
            }
            func x() -> CGFloat { margin + CGFloat(column) * (colWidth + columnGap) }
            func ensure(_ height: CGFloat) {
                if y + height <= contentBottom { return }
                if column == 0 { column = 1; y = columnTop } else { startPage() }
            }

            startPage()
            for group in groups {
                let headerH = sectionHeaderHeight()
                let firstItemH = itemHeight(group.items[0], width: colWidth)
                // Keep a heading with at least its first item.
                ensure(headerH + firstItemH)
                drawSectionHeader(group, at: CGPoint(x: x(), y: y), width: colWidth)
                y += headerH
                for item in group.items {
                    let h = itemHeight(item, width: colWidth)
                    if y + h > contentBottom {
                        // Section spills into the next column/page: repeat its
                        // heading there so the items keep their aisle.
                        ensure(headerH + h)
                        drawSectionHeader(group, at: CGPoint(x: x(), y: y), width: colWidth, continued: true)
                        y += headerH
                    }
                    drawItem(item, at: CGPoint(x: x(), y: y), width: colWidth)
                    y += h
                }
                y += sectionSpacing
            }
        }
    }

    // MARK: Header / footer

    /// Returns the y where columns start.
    private func drawHeader(width: CGFloat) -> CGFloat {
        let top = margin
        let titleAttr = NSAttributedString(string: title, attributes: [.font: titleFont, .foregroundColor: ink])
        titleAttr.draw(at: CGPoint(x: margin, y: top))
        let metaAttr = NSAttributedString(string: subtitle, attributes: [.font: metaFont, .foregroundColor: muted])
        let metaSize = metaAttr.size()
        metaAttr.draw(at: CGPoint(x: width - margin - metaSize.width, y: top + titleAttr.size().height - metaSize.height - 2))
        let ruleY = top + titleAttr.size().height + 6
        line(from: CGPoint(x: margin, y: ruleY), to: CGPoint(x: width - margin, y: ruleY), color: ink, width: 1.25)
        return ruleY + 14
    }

    private func drawFooter(page: Int, size: CGSize) {
        let text = NSAttributedString(
            string: "snap & shop  ·  page \(page)",
            attributes: [.font: UIFont.systemFont(ofSize: 7.5), .foregroundColor: faint]
        )
        let s = text.size()
        text.draw(at: CGPoint(x: (size.width - s.width) / 2, y: size.height - margin - s.height))
    }

    private func drawColumnRule(top: CGFloat, bottom: CGFloat, size: CGSize) {
        let x = size.width / 2
        let path = UIBezierPath()
        path.move(to: CGPoint(x: x, y: top))
        path.addLine(to: CGPoint(x: x, y: bottom))
        path.lineWidth = 0.5
        path.setLineDash([1.5, 2.5], count: 2, phase: 0)
        faint.setStroke()
        path.stroke()
    }

    // MARK: Sections

    private func sectionHeaderHeight() -> CGFloat {
        sectionFont.lineHeight + 4 + 6
    }

    private func drawSectionHeader(_ group: Group, at p: CGPoint, width: CGFloat, continued: Bool = false) {
        let label = group.name.uppercased() + (continued ? " (CONT.)" : "")
        let name = NSAttributedString(string: label, attributes: [
            .font: sectionFont, .foregroundColor: ink, .kern: 0.6,
        ])
        name.draw(at: p)
        let count = NSAttributedString(string: "\(group.items.count)", attributes: [.font: sectionFont, .foregroundColor: muted])
        count.draw(at: CGPoint(x: p.x + width - count.size().width, y: p.y))
        let ruleY = p.y + sectionFont.lineHeight + 2
        line(from: CGPoint(x: p.x, y: ruleY), to: CGPoint(x: p.x + width, y: ruleY), color: faint, width: 0.5)
    }

    // MARK: Items

    private func textWidth(_ width: CGFloat) -> CGFloat { width - box - boxGap }

    private func nameString(_ item: Item) -> NSAttributedString {
        let s = NSMutableAttributedString(string: item.name, attributes: [
            .font: itemFont,
            .foregroundColor: item.checked ? muted : ink,
            .strikethroughStyle: item.checked ? NSUnderlineStyle.single.rawValue : 0,
        ])
        if let q = item.quantity {
            s.append(NSAttributedString(string: "  \(q)", attributes: [.font: qtyFont, .foregroundColor: muted]))
        }
        return s
    }

    private func noteString(_ item: Item) -> NSAttributedString? {
        guard let note = item.note else { return nil }
        return NSAttributedString(string: note, attributes: [.font: noteFont, .foregroundColor: muted])
    }

    private func height(of s: NSAttributedString, width: CGFloat) -> CGFloat {
        ceil(s.boundingRect(with: CGSize(width: width, height: .greatestFiniteMagnitude),
                            options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil).height)
    }

    private func itemHeight(_ item: Item, width: CGFloat) -> CGFloat {
        let w = textWidth(width)
        var h = max(height(of: nameString(item), width: w), box + 2)
        if let note = noteString(item) { h += 1 + height(of: note, width: w) }
        return h + itemSpacing
    }

    private func drawItem(_ item: Item, at p: CGPoint, width: CGFloat) {
        let w = textWidth(width)
        // Checkbox, vertically aligned with the first text line.
        let boxRect = CGRect(x: p.x, y: p.y + (itemFont.lineHeight - box) / 2 + 0.5, width: box, height: box)
        let boxPath = UIBezierPath(roundedRect: boxRect, cornerRadius: 1.5)
        boxPath.lineWidth = 0.9
        if item.checked { ink.setFill(); boxPath.fill() }
        ink.setStroke(); boxPath.stroke()

        let textX = p.x + box + boxGap
        let name = nameString(item)
        let nameH = height(of: name, width: w)
        name.draw(with: CGRect(x: textX, y: p.y, width: w, height: nameH), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
        if let note = noteString(item) {
            let noteH = height(of: note, width: w)
            note.draw(with: CGRect(x: textX, y: p.y + nameH + 1, width: w, height: noteH), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
        }
    }

    private func line(from a: CGPoint, to b: CGPoint, color: UIColor, width: CGFloat) {
        let path = UIBezierPath()
        path.move(to: a)
        path.addLine(to: b)
        path.lineWidth = width
        color.setStroke()
        path.stroke()
    }
}
