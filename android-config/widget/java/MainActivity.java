package tj.qarznoma.app;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    static volatile boolean visible = false;
    private final Handler h = new Handler(Looper.getMainLooper());

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(QarzWidgetPlugin.class); // виҷети экрани асосӣ
        registerPlugin(QarzContactsPlugin.class); // контактҳои телефон
        registerPlugin(QarzCallPlugin.class); // занг дар экрани қулф
        super.onCreate(savedInstanceState);
        paintBars(this, false);
    }

    static void paintBars(android.app.Activity a, boolean light) {
        android.view.View v = a.getWindow().getDecorView();
        int c = light ? 0xFFFFFFFF : 0xFF17212B;
        a.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(c));
        v.setBackgroundColor(c);
        androidx.core.view.WindowInsetsControllerCompat w = androidx.core.view.WindowCompat.getInsetsController(a.getWindow(), v);
        w.setAppearanceLightStatusBars(light);
        w.setAppearanceLightNavigationBars(light);
    }

    // BridgeActivity инро аз onCreate низ мехонад
    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String id = i == null ? null : i.getStringExtra("qcall");
        if (id == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        i.removeExtra("qcall");
        overLock(true);
        h.removeCallbacksAndMessages(null);
        h.postDelayed(() -> overLock(false), 40000); // агар занг пайваст нашавад, барнома дар болои қулф намемонад
        QarzCall.stop(this, id);
        QarzCallPlugin.answered(id);
    }

    void inCall(boolean on) {
        h.removeCallbacksAndMessages(null);
        if (!on) overLock(false);
    }

    private void overLock(boolean on) {
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(on);
            setTurnScreenOn(on);
        } else {
            int f = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON;
            if (on) getWindow().addFlags(f);
            else getWindow().clearFlags(f);
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        visible = true;
    }

    @Override
    public void onStop() {
        super.onStop();
        visible = false;
    }
}
