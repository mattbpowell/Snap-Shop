// Vision OCR with the app's settings (VisionOCRPlugin): accurate, language
// correction, English only, grocery lexicon as customWords.
// Prints [{ text, confidence, x, y, width, height }] (normalized, origin bottom-left).
// usage: ocr <image> [--lexicon lexicon.json]
import Foundation
import Vision
import ImageIO

let args = CommandLine.arguments
let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: args[1]) as CFURL, nil)!
// The app OCRs a ≤2048px JPEG; match that.
let img = CGImageSourceCreateThumbnailAtIndex(src, 0, [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: 2048,
] as CFDictionary)!

let req = VNRecognizeTextRequest()
req.recognitionLevel = .accurate
req.usesLanguageCorrection = true
req.recognitionLanguages = ["en-US"]
req.automaticallyDetectsLanguage = false
if let i = args.firstIndex(of: "--lexicon") {
    req.customWords = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: args[i + 1]))) as! [String]
}
try VNImageRequestHandler(cgImage: img).perform([req])

let out: [[String: Any]] = (req.results ?? []).compactMap { o in
    guard let c = o.topCandidates(1).first else { return nil }
    let b = o.boundingBox
    return ["text": c.string, "confidence": c.confidence, "x": b.minX, "y": b.minY, "width": b.width, "height": b.height]
}
print(String(data: try JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
