package site.adityadarma.harianku;

import android.annotation.SuppressLint;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Membuka pengaturan HP yang menentukan apakah pengingat boleh jalan di latar belakang. */
@CapacitorPlugin(name = "Perangkat")
public class PerangkatPlugin extends Plugin {

    /** Halaman "Mulai otomatis" di beberapa merek. Yang tidak ada akan dilewati. */
    private static final String[][] AUTOSTART = {
        { "com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity" },
        { "com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity" },
        { "com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity" },
        { "com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity" },
        { "com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity" },
    };

    @PluginMethod
    public void info(PluginCall call) {
        PowerManager power = getContext().getSystemService(PowerManager.class);
        JSObject result = new JSObject();
        result.put("merek", Build.MANUFACTURER);
        result.put("bebasBaterai", power.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(result);
    }

    @SuppressLint("BatteryLife")
    @PluginMethod
    public void izinkanBaterai(PluginCall call) {
        finish(call, open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, packageUri())) || openAppInfo());
    }

    @PluginMethod
    public void mulaiOtomatis(PluginCall call) {
        for (String[] page : AUTOSTART) {
            if (open(new Intent().setComponent(new ComponentName(page[0], page[1])))) {
                finish(call, true);
                return;
            }
        }
        finish(call, openAppInfo());
    }

    @PluginMethod
    public void infoAplikasi(PluginCall call) {
        finish(call, openAppInfo());
    }

    private boolean openAppInfo() {
        return open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri()));
    }

    private Uri packageUri() {
        return Uri.parse("package:" + getContext().getPackageName());
    }

    private boolean open(Intent intent) {
        try {
            getActivity().startActivity(intent);
            return true;
        } catch (RuntimeException e) { // halaman tidak ada, atau tidak boleh dibuka aplikasi lain
            return false;
        }
    }

    private static void finish(PluginCall call, boolean ok) {
        if (ok) call.resolve();
        else call.reject("Pengaturan tidak bisa dibuka");
    }
}
