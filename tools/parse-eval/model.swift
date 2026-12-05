// Runs the app's on-device image parse on the Mac (same model, same
// @Generable types, same instructions). Reads pre-processed OCR lines.
// usage: model <image> <prompts.json> <ocr-lines.json> [--px 1024]
import Foundation
import FoundationModels
import ImageIO

let a = CommandLine.arguments
func arg(_ n: String, _ d: String) -> String { a.firstIndex(of: n).map { a[$0 + 1] } ?? d }
let prompts = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[2]))) as! [String: String]
let lines = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[3]))) as! [String]
let px = Int(arg("--px", "1024"))!

let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil)!
let img = CGImageSourceCreateThumbnailAtIndex(src, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: px] as CFDictionary)!
let jpg = FileManager.default.temporaryDirectory.appendingPathComponent("parse-eval-\(UUID()).jpg")
let dest = CGImageDestinationCreateWithURL(jpg as CFURL, "public.jpeg" as CFString, 1, nil)!
CGImageDestinationAddImage(dest, img, nil); CGImageDestinationFinalize(dest)

// Same prompt the app builds in parseImageOnDevice()
var prompt = "Read this photo of a shopping list or meal plan and produce the full shopping list."
if !lines.isEmpty {
    prompt += "\n\nText detected on the photo by OCR (\(lines.count) lines; may contain misreadings and template/decoration text):\n"
        + lines.enumerated().map { "\($0.offset + 1). \($0.element)" }.joined(separator: "\n")
}
let session = LanguageModelSession(instructions: { prompts["IMAGE_INSTRUCTIONS"]! })
let attachment = Attachment(imageURL: jpg)
let t = Date()
let r = try await session.respond(generating: ParsedGroceryList.self, options: GenerationOptions(samplingMode: .greedy, maximumResponseTokens: 2048)) {
    prompt
    attachment
}
FileHandle.standardError.write("model: \(r.content.items.count) items in \(String(format: "%.1f", Date().timeIntervalSince(t)))s\n".data(using: .utf8)!)
let out = r.content.items.map { ["name": $0.name, "quantity": $0.quantity, "section": $0.section.displayName, "forDishes": $0.forDishes, "needsClarification": $0.needsClarification] as [String: Any] }
print(String(data: try JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
