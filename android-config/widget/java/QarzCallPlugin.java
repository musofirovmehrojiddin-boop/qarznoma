package tj.qarznoma.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Пайванди занги Android бо саҳифа: ҳодисаи «answer», забон, иҷозати экрани пурра. */
@CapacitorPlugin(name = "QarzCall")
public class QarzCallPlugin extends Plugin {
    private static QarzCallPlugin me;
    private static String pending = "";

    @Override
    public void load() {
        me = this;
        flush();
    }

    static void answered(String id) {
        pending = id;
        flush();
    }

    private static void flush() {
        if (me == null || pending.isEmpty()) return;
        me.notifyListeners("answer", new JSObject().put("id", pending), true);
        pending = "";
    }

    @PluginMethod
    public void setup(PluginCall call) {
        getContext().getSharedPreferences("qarzcall", Context.MODE_PRIVATE).edit().putString("lang", call.getString("lang", "tg")).apply();
        QarzCall.channel(getContext());
        call.resolve(new JSObject().put("full", QarzCall.canFull(getContext())));
    }

    /** Android 14+: танзимоти «Огоҳиҳо дар экрани пурра» */
    @PluginMethod
    public void openFull(PluginCall call) {
        if (Build.VERSION.SDK_INT < 34) {
            openApp(call);
            return;
        }
        getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    /** Рахи болои телефон ва паси саҳифа ба ранги барнома */
    @PluginMethod
    public void bars(PluginCall call) {
        boolean light = call.getBoolean("light", false);
        getActivity().runOnUiThread(() -> {
            MainActivity.paintBars(getActivity(), light);
            call.resolve();
        });
    }

    /** Танзимоти барнома: огоҳиҳо, автозапуск, батарея */
    @PluginMethod
    public void openApp(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    /** Занг дар саҳифа оғоз ё тамом шуд: садои огоҳӣ хомӯш, ва баъди занг барнома боз паси қулф меравад */
    @PluginMethod
    public void state(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        QarzCall.stop(getContext(), null);
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).inCall(on));
        call.resolve();
    }
}
