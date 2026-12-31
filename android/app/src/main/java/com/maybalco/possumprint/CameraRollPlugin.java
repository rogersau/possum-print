package com.maybalco.possumprint;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "CameraRoll",
    permissions = {
        @Permission(
            alias = "storage",
            strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }
        )
    }
)
public class CameraRollPlugin extends Plugin {

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    @Override
    protected void handleOnDestroy() {
        ioExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void saveImage(PluginCall call) {
        String rawData = call.getString("data");
        if (rawData == null || rawData.trim().isEmpty()) {
            call.reject("Missing image data");
            return;
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            if (getPermissionState("storage") != PermissionState.GRANTED) {
                requestPermissionForAlias("storage", call, "storagePermsCallback");
                return;
            }
        }

        saveImageAsync(call);
    }

    @PermissionCallback
    private void storagePermsCallback(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            saveImageAsync(call);
        } else {
            call.reject("Storage permission denied");
        }
    }

    private void saveImageAsync(PluginCall call) {
        final String rawData = call.getString("data", "");
        final String mimeType = sanitizeMimeType(call.getString("mimeType", "image/png"));
        final String ext = "image/jpeg".equals(mimeType) ? ".jpg" : ".png";
        final String filename = sanitizeFilename(call.getString("filename", "possum-photo" + ext), ext);
        final String album = sanitizeAlbum(call.getString("album", "Possum Print"));

        ioExecutor.execute(() -> {
            try {
                String cleanBase64 = rawData.replaceFirst("^data:image/[^;]+;base64,", "").trim();
                byte[] imageBytes = Base64.decode(cleanBase64, Base64.DEFAULT);
                if (imageBytes == null || imageBytes.length == 0) {
                    call.reject("Empty image data");
                    return;
                }

                String savedUri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? writeWithMediaStore(imageBytes, filename, mimeType, album)
                    : writeLegacyPublicPictures(imageBytes, filename, mimeType, album);

                JSObject result = new JSObject();
                result.put("saved", true);
                if (savedUri != null) {
                    result.put("uri", savedUri);
                }
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Failed to save image to camera roll: " + e.getMessage(), e);
            }
        });
    }

    private String writeWithMediaStore(byte[] bytes, String filename, String mimeType, String album) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, filename);
        values.put(MediaStore.Images.Media.MIME_TYPE, mimeType);
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + File.separator + album);
        values.put(MediaStore.Images.Media.IS_PENDING, 1);

        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (uri == null) {
            throw new IllegalStateException("MediaStore insert returned null");
        }

        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) {
                throw new IllegalStateException("Unable to open MediaStore output stream");
            }
            out.write(bytes);
            out.flush();
        } catch (Exception e) {
            resolver.delete(uri, null, null);
            throw e;
        }

        ContentValues ready = new ContentValues();
        ready.put(MediaStore.Images.Media.IS_PENDING, 0);
        resolver.update(uri, ready, null, null);
        return uri.toString();
    }

    @SuppressWarnings("deprecation")
    private String writeLegacyPublicPictures(byte[] bytes, String filename, String mimeType, String album) throws Exception {
        File picturesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
        File albumDir = new File(picturesDir, album);
        if (!albumDir.exists() && !albumDir.mkdirs()) {
            throw new IllegalStateException("Could not create Pictures album directory");
        }

        File outFile = new File(albumDir, filename);
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            fos.write(bytes);
            fos.flush();
        }

        MediaScannerConnection.scanFile(
            getContext(),
            new String[] { outFile.getAbsolutePath() },
            new String[] { mimeType },
            null
        );
        return Uri.fromFile(outFile).toString();
    }

    private static String sanitizeMimeType(String raw) {
        if (raw != null && (raw.equalsIgnoreCase("image/jpeg") || raw.equalsIgnoreCase("image/jpg"))) {
            return "image/jpeg";
        }
        return "image/png";
    }

    private static String sanitizeFilename(String raw, String fallbackExt) {
        String cleaned = raw == null ? "" : raw.replaceAll("[^a-zA-Z0-9._-]+", "-").replaceAll("^-+|-+$", "");
        if (cleaned.isEmpty()) {
            cleaned = "possum-photo-" + System.currentTimeMillis();
        }
        String lower = cleaned.toLowerCase();
        if (!lower.endsWith(".png") && !lower.endsWith(".jpg") && !lower.endsWith(".jpeg")) {
            cleaned = cleaned + fallbackExt;
        }
        return cleaned;
    }

    private static String sanitizeAlbum(String raw) {
        String cleaned = raw == null ? "" : raw.replaceAll("[^a-zA-Z0-9 _-]+", "").trim();
        return cleaned.isEmpty() ? "Possum Print" : cleaned;
    }
}
