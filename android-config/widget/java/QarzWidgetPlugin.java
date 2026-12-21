package tj.qarznoma.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Барнома ҷамъҳоро ба ин ҷо мефиристад: QarzWidget.set({title, l1, v1, l2, v2, l3, v3, up})
@CapacitorPlugin(name = "QarzWidget")
public class QarzWidgetPlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        Context c = getContext();
        SharedPreferences.Editor e = c.getSharedPreferences(QarzWidget.PREFS, Context.MODE_PRIVATE).edit();
        for (String k : QarzWidget.KEYS) {
            String v = call.getString(k);
            if (v != null) e.putString(k, v);
        }
        e.apply();
        QarzWidget.updateAll(c);
        call.resolve();
    }
}
