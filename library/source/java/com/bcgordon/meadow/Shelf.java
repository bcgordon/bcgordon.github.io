package com.bcgordon.meadow;

import android.content.res.AssetManager;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Where pages and pictures are kept. Each address has a copy from the last time it was fetched, and
 * before that the copy packed in the APK, so the library always opens at once, and without the internet.
 */
final class Shelf {
    private static final int LARGEST = 12 * 1024 * 1024;
    private final File folder;
    private final AssetManager packed;

    Shelf(File folder, AssetManager packed) {
        this.folder = folder;
        this.packed = packed;
        folder.mkdirs();
    }

    /** The copy on hand, or null. */
    byte[] get(String address) {
        try {
            return all(new FileInputStream(file(address)));
        } catch (IOException e) {
            try {
                return all(packed.open("site/" + plain(address)));
            } catch (IOException none) {
                return null;
            }
        }
    }

    /** Asks the site whether the address has changed. Null if it hasn't; the new copy is not kept yet. */
    Fetched fetch(String address) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            File mark = new File(file(address).getPath() + ".etag");
            if (mark.exists() && file(address).exists()) {
                c.setRequestProperty("If-None-Match", new String(all(new FileInputStream(mark)), StandardCharsets.UTF_8));
            }
            int code = c.getResponseCode();
            if (code == HttpURLConnection.HTTP_NOT_MODIFIED) return null;
            if (code != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + code);
            return new Fetched(address, all(c.getInputStream()), c.getHeaderField("ETag"));
        } finally {
            c.disconnect();
        }
    }

    void keep(Fetched f) throws IOException {
        File mark = new File(file(f.address).getPath() + ".etag");
        mark.delete();
        write(file(f.address), f.bytes);
        if (f.etag != null) write(mark, f.etag.getBytes(StandardCharsets.UTF_8));
    }

    static final class Fetched {
        final String address, etag;
        final byte[] bytes;

        Fetched(String address, byte[] bytes, String etag) {
            this.address = address; this.bytes = bytes; this.etag = etag;
        }
    }

    /** Written beside and then moved, so a copy is never half there. */
    private void write(File to, byte[] bytes) throws IOException {
        File beside = new File(to.getPath() + ".new");
        FileOutputStream out = new FileOutputStream(beside);
        try {
            out.write(bytes);
        } finally {
            out.close();
        }
        if (!beside.renameTo(to)) throw new IOException("could not keep " + to.getName());
    }

    private File file(String address) {
        return new File(folder, plain(address));
    }

    /** An address as a file name; build.sh names the packed copies the same way. */
    static String plain(String address) {
        return address.replaceFirst("^https://", "").replaceAll("[^A-Za-z0-9.]+", "_");
    }

    private static byte[] all(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] some = new byte[16384];
            for (int n; (n = in.read(some)) > 0; ) {
                out.write(some, 0, n);
                if (out.size() > LARGEST) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }
}
