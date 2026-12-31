import Foundation
import Photos
import Capacitor

@objc(CameraRollPlugin)
public class CameraRollPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CameraRollPlugin"
    public let jsName = "CameraRoll"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise)
    ]

    @objc func saveImage(_ call: CAPPluginCall) {
        guard let rawData = call.getString("data"), !rawData.isEmpty else {
            call.reject("Missing image data")
            return
        }

        let mimeType = (call.getString("mimeType") ?? "image/png").lowercased()
        let isJpeg = mimeType == "image/jpeg" || mimeType == "image/jpg"
        let defaultExt = isJpeg ? ".jpg" : ".png"
        let rawFilename = call.getString("filename") ?? "possum-photo\(defaultExt)"
        let safeFilename = sanitizeFilename(rawFilename, fallbackExt: defaultExt)

        let cleanBase64: String
        if let range = rawData.range(of: ";base64,", options: .caseInsensitive) {
            cleanBase64 = String(rawData[range.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines)
        } else {
            cleanBase64 = rawData.trimmingCharacters(in: .whitespacesAndNewlines)
        }

        guard let imageData = Data(base64Encoded: cleanBase64, options: .ignoreUnknownCharacters),
              !imageData.isEmpty else {
            call.reject("Invalid base64 image data")
            return
        }

        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                call.reject("Photo library permission denied")
                return
            }

            let options = PHAssetResourceCreationOptions()
            options.uniformTypeIdentifier = isJpeg ? "public.jpeg" : "public.png"
            options.originalFilename = safeFilename

            PHPhotoLibrary.shared().performChanges({
                let request = PHAssetCreationRequest.forAsset()
                request.addResource(with: .photo, data: imageData, options: options)
            }, completionHandler: { success, error in
                if success {
                    call.resolve(["saved": true])
                } else {
                    call.reject(error?.localizedDescription ?? "Failed to save image to photo library")
                }
            })
        }
    }

    private func sanitizeFilename(_ raw: String, fallbackExt: String) -> String {
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-")
        let scalars = raw.unicodeScalars.map { allowed.contains($0) ? Character($0) : "-" }
        var cleaned = String(scalars).trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        if cleaned.isEmpty {
            cleaned = "possum-photo"
        }
        let lower = cleaned.lowercased()
        if !lower.hasSuffix(".png") && !lower.hasSuffix(".jpg") && !lower.hasSuffix(".jpeg") {
            cleaned += fallbackExt
        }
        return cleaned
    }
}
