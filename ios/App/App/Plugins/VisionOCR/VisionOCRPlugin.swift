import Capacitor
import Vision
import UIKit

@objc(VisionOCRPlugin)
public class VisionOCRPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VisionOCRPlugin"
    public let jsName = "VisionOCR"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise)
    ]

    @objc func recognize(_ call: CAPPluginCall) {
        guard let base64 = call.getString("imageBase64"),
              let imageData = Data(base64Encoded: base64),
              let uiImage = UIImage(data: imageData),
              let cgImage = uiImage.cgImage else {
            call.reject("Invalid image data")
            return
        }

        DispatchQueue.global(qos: .userInitiated).async {
            let request = VNRecognizeTextRequest { req, error in
                if let error = error {
                    call.reject("OCR failed: \(error.localizedDescription)")
                    return
                }
                let observations = req.results as? [VNRecognizedTextObservation] ?? []
                let lines: [[String: Any]] = observations.compactMap { obs in
                    guard let candidate = obs.topCandidates(1).first else { return nil }
                    let box = obs.boundingBox
                    return [
                        "text": candidate.string,
                        "confidence": candidate.confidence,
                        "x": box.origin.x,
                        "y": box.origin.y,
                        "width": box.size.width,
                        "height": box.size.height
                    ]
                }
                call.resolve(["lines": lines])
            }

            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            // English only: with auto-detection, messy handwriting was being
            // read as Cyrillic / Vietnamese ("popcorn" → "родаті").
            request.recognitionLanguages = ["en-US"]
            if #available(iOS 16.0, *) {
                request.automaticallyDetectsLanguage = false
            }
            // Bias toward grocery vocabulary: the JS side passes its lexicon
            // (src/data/groceryLexicon.js); a few rarer words are added here.
            let extra = (call.getArray("customWords", String.self) ?? [])
            request.customWords = Array(Set(extra + [
                "romaine", "prosciutto", "broccolini", "kombucha",
                "tempeh", "tahini", "mozzarella", "shiitake"
            ]))

            let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
            do {
                try handler.perform([request])
            } catch {
                call.reject("Vision request failed: \(error.localizedDescription)")
            }
        }
    }
}
