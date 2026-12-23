package site.adityadarma.harianku;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.GeneralSecurityException;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Mengganti halaman aplikasi tanpa memasang APK lagi.
 *
 * Paketnya (tampilan.zip) diunduh dari rilis GitHub dan hanya diterima kalau ditandatangani dengan kunci yang sama
 * dengan APK ini. Halaman baru dianggap percobaan sampai ia sendiri memanggil berhasil(). Kalau tidak, aplikasi
 * kembali ke halaman sebelumnya. Jadwal tidak tersentuh karena alamat halamannya tetap sama.
 */
@CapacitorPlugin(name = "Pembaruan")
public class PembaruanPlugin extends Plugin {

    private static final String RELEASES = "https://github.com/AdityaDarmaKesuma/aplikasi-harianku/releases/";
    private static final String VERSION = "\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}";
    private static final int MAX_BYTES = 10 * 1024 * 1024;
    private static final int TRIAL_MS = 20_000;
    private static final int MAX_TRIALS = 2;

    // Isi catatan. Versi kosong berarti halaman bawaan APK.
    private static final String ACTIVE = "aktif";
    private static final String PREVIOUS = "sebelum";
    private static final String READY = "siap";
    private static final String REFUSED = "ditolak";
    private static final String TRIAL = "percobaan"; // berapa kali dibuka tanpa kabar berhasil, 0 = sudah terbukti
    private static final String APK = "apk";

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable deadline = this::giveUp;

    // ---------- Saat aplikasi dibuka ----------

    /** Folder halaman yang harus dipakai, atau null untuk halaman bawaan APK. Dipanggil sebelum halaman dimuat. */
    static String folderToOpen(Context context) {
        SharedPreferences notes = notes(context);
        long apk = PackageInfoCompat.getLongVersionCode(packageInfo(context, 0));
        if (notes.getLong(APK, -1) != apk) {
            // APK baru dipasang: halaman bawaannya yang paling cocok, unduhan lama tidak dipakai lagi.
            deleteAll(root(context));
            notes.edit().clear().putLong(APK, apk).commit();
            return null;
        }
        int trial = notes.getInt(TRIAL, 0);
        if (trial >= MAX_TRIALS) revert(notes);
        else if (trial > 0) notes.edit().putInt(TRIAL, trial + 1).commit();
        return activeFolder(context);
    }

    private static String activeFolder(Context context) {
        String version = notes(context).getString(ACTIVE, "");
        if (version.isEmpty()) return null;
        File folder = new File(root(context), version);
        if (new File(folder, "index.html").isFile()) return folder.getPath();
        notes(context).edit().remove(ACTIVE).remove(PREVIOUS).remove(READY).putInt(TRIAL, 0).commit();
        return null;
    }

    private static void revert(SharedPreferences notes) {
        notes.edit()
            .putString(REFUSED, notes.getString(ACTIVE, ""))
            .putString(ACTIVE, notes.getString(PREVIOUS, ""))
            .remove(PREVIOUS)
            .remove(READY)
            .putInt(TRIAL, 0)
            .commit();
    }

    @Override
    public void load() {
        if (notes().getInt(TRIAL, 0) > 0) main.postDelayed(deadline, TRIAL_MS);
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacks(deadline);
        worker.shutdown();
    }

    private void giveUp() {
        if (notes().getInt(TRIAL, 0) == 0) return;
        if (!getBridge().getApp().isActive()) { // di latar belakang halaman bisa ditahan Android, jadi jangan dinilai dulu
            main.postDelayed(deadline, TRIAL_MS);
            return;
        }
        revert(notes());
        show();
    }

    private void show() {
        String folder = activeFolder(getContext());
        if (folder == null) getBridge().setServerAssetPath("public");
        else getBridge().setServerBasePath(folder);
    }

    // ---------- Dipanggil dari halaman ----------

    @PluginMethod
    public void info(PluginCall call) {
        String active = notes().getString(ACTIVE, "");
        JSObject result = new JSObject();
        result.put("versi", active.isEmpty() ? packageInfo(getContext(), 0).versionName : active);
        result.put("mesin", engine());
        call.resolve(result);
    }

    /**
     * Nomor versi rilis terakhir, dibaca dari alamat tujuan halaman "latest". Tidak lewat API GitHub, karena API itu
     * dibatasi 60 kali per jam untuk satu alamat internet, sedangkan pengguna data seluler sering berbagi alamat.
     */
    @PluginMethod
    public void terbaru(PluginCall call) {
        worker.execute(() -> {
            try {
                HttpURLConnection connection = open(RELEASES + "latest");
                try {
                    connection.setInstanceFollowRedirects(false);
                    connection.setRequestMethod("HEAD");
                    Matcher tag = Pattern.compile("/releases/tag/v(" + VERSION + ")$").matcher(String.valueOf(connection.getHeaderField("Location")));
                    if (!tag.find()) throw new IOException("Jawaban " + connection.getResponseCode());
                    JSObject result = new JSObject();
                    result.put("versi", tag.group(1));
                    call.resolve(result);
                } finally {
                    connection.disconnect();
                }
            } catch (IOException e) {
                call.reject("Versi terbaru belum bisa dibaca: " + e.getMessage(), e);
            }
        });
    }

    /** Mengunduh dan memeriksa. Hasil siap=false berarti versi ini harus dipasang lewat APK. Gagal jaringan = ditolak (reject). */
    @PluginMethod
    public void siapkan(PluginCall call) {
        String version = call.getString("versi", "");
        if (!version.matches(VERSION)) {
            call.reject("Nomor versi tidak dikenali");
            return;
        }
        String address = RELEASES + "download/v" + version + "/";
        boolean debug = (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        String from = debug ? call.getString("alamat", address) : address; // alamat lain hanya untuk pengujian
        worker.execute(() -> {
            try {
                String reason = prepare(version, from);
                JSObject result = new JSObject();
                result.put("siap", reason == null);
                result.put("alasan", reason);
                call.resolve(result);
            } catch (IOException e) {
                call.reject("Pembaruan belum bisa diunduh", e);
            }
        });
    }

    @PluginMethod
    public void pasang(PluginCall call) {
        String version = call.getString("versi", "");
        if (version.isEmpty() || !version.equals(notes().getString(READY, "")) || !new File(root(getContext()), version).isDirectory()) {
            call.reject("Pembaruan belum siap");
            return;
        }
        notes().edit()
            .putString(PREVIOUS, notes().getString(ACTIVE, ""))
            .putString(ACTIVE, version)
            .remove(READY)
            .putInt(TRIAL, 1)
            .commit();
        call.resolve();
        main.removeCallbacks(deadline);
        main.postDelayed(deadline, TRIAL_MS);
        main.post(this::show);
    }

    /** Halaman mengabarkan bahwa ia berjalan normal. baru=true kalau ini pertama kalinya setelah diperbarui. */
    @PluginMethod
    public void berhasil(PluginCall call) {
        main.removeCallbacks(deadline);
        boolean fresh = notes().getInt(TRIAL, 0) > 0;
        if (fresh) {
            notes().edit().putInt(TRIAL, 0).remove(PREVIOUS).commit();
            String active = notes().getString(ACTIVE, "");
            File[] folders = root(getContext()).listFiles();
            if (folders != null) for (File f : folders) if (!f.getName().equals(active)) deleteAll(f);
        }
        JSObject result = new JSObject();
        result.put("baru", fresh);
        call.resolve(result);
    }

    // ---------- Mengunduh dan memeriksa ----------

    /** Mengembalikan null kalau siap dipasang, atau alasan kenapa tidak bisa. */
    private String prepare(String version, String address) throws IOException {
        File folder = new File(root(getContext()), version);
        if (version.equals(notes().getString(READY, "")) && folder.isDirectory()) return null;
        if (version.equals(notes().getString(ACTIVE, ""))) return "sudah dipakai";
        if (version.equals(notes().getString(REFUSED, ""))) return "pernah ditolak";
        byte[] zip = download(address + "tampilan.zip");
        byte[] signature = zip == null ? null : download(address + "tampilan.zip.sig");
        if (zip == null || signature == null) return refuse(version, "tidak ada paketnya");
        if (!signedByUs(zip, signature)) return refuse(version, "tanda tangan salah");

        File temp = new File(root(getContext()), "sementara");
        deleteAll(temp);
        try {
            unzip(zip, temp);
            JSONObject about = new JSONObject(new String(Files.readAllBytes(new File(temp, "pembaruan.json").toPath()), StandardCharsets.UTF_8));
            // Versinya ikut ditandatangani, jadi paket lama tidak bisa menyamar sebagai yang baru.
            if (!version.equals(about.getString("versi"))) return refuse(version, "versi tidak cocok");
            if (!engine().equals(about.getString("mesin"))) return refuse(version, "perlu APK baru");
            if (!new File(temp, "index.html").isFile()) return refuse(version, "isinya tidak lengkap");
        } catch (JSONException e) {
            return refuse(version, "isinya tidak lengkap");
        }
        deleteAll(folder);
        if (!temp.renameTo(folder)) throw new IOException("Folder pembaruan tidak bisa dibuat");
        notes().edit().putString(READY, version).commit();
        return null;
    }

    private String refuse(String version, String reason) {
        deleteAll(new File(root(getContext()), "sementara"));
        notes().edit().putString(REFUSED, version).commit();
        return reason;
    }

    private static HttpURLConnection open(String address) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(20_000);
        return connection;
    }

    /** Isi berkas, atau null kalau berkasnya memang tidak ada di sana. */
    private static byte[] download(String address) throws IOException {
        HttpURLConnection connection = open(address);
        try {
            int status = connection.getResponseCode();
            if (status == 404) return null;
            if (status != 200) throw new IOException("Jawaban " + status);
            try (InputStream in = connection.getInputStream()) {
                return read(in, MAX_BYTES);
            }
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] read(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        for (int n; (n = in.read(buffer)) > 0;) {
            if (out.size() + n > limit) throw new IOException("Terlalu besar");
            out.write(buffer, 0, n);
        }
        return out.toByteArray();
    }

    private static void unzip(byte[] zip, File target) throws IOException {
        String base = target.getCanonicalPath() + File.separator;
        int left = MAX_BYTES;
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(zip))) {
            for (ZipEntry entry; (entry = in.getNextEntry()) != null;) {
                File file = new File(target, entry.getName());
                if (!(file.getCanonicalPath() + File.separator).startsWith(base)) throw new IOException("Nama berkas tidak wajar");
                if (entry.isDirectory()) continue;
                byte[] content = read(in, left);
                left -= content.length;
                File parent = file.getParentFile();
                if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("Folder tidak bisa dibuat");
                try (OutputStream out = new FileOutputStream(file)) {
                    out.write(content);
                }
            }
        }
    }

    private boolean signedByUs(byte[] data, byte[] signature) {
        try {
            java.security.Signature check = java.security.Signature.getInstance("SHA256withRSA");
            check.initVerify(ourKey(getContext()));
            check.update(data);
            return check.verify(signature);
        } catch (GeneralSecurityException | RuntimeException e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    @SuppressLint("PackageManagerGetSignatures")
    private static PublicKey ourKey(Context context) throws GeneralSecurityException {
        Signature[] signers = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? packageInfo(context, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo.getApkContentsSigners()
            : packageInfo(context, PackageManager.GET_SIGNATURES).signatures;
        return CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(signers[0].toByteArray())).getPublicKey();
    }

    // ---------- Pembantu ----------

    /** Sidik bagian Android di APK ini. Paket halaman hanya cocok dengan APK yang sidiknya sama. */
    private String engine() {
        return String.valueOf(packageInfo(getContext(), PackageManager.GET_META_DATA).applicationInfo.metaData.getString("mesin"));
    }

    private static PackageInfo packageInfo(Context context, int flags) {
        try {
            return context.getPackageManager().getPackageInfo(context.getPackageName(), flags);
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    private SharedPreferences notes() {
        return notes(getContext());
    }

    private static SharedPreferences notes(Context context) {
        return context.getSharedPreferences("pembaruan", Context.MODE_PRIVATE);
    }

    /** Tidak ikut backup Google, jadi di HP baru aplikasi mulai dari halaman bawaan. */
    private static File root(Context context) {
        return new File(context.getNoBackupFilesDir(), "halaman");
    }

    private static void deleteAll(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteAll(child);
        file.delete();
    }
}
