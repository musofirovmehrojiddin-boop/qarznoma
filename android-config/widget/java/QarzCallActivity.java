package tj.qarznoma.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.lang.ref.WeakReference;

/** Экрани занг дар болои қулф */
public class QarzCallActivity extends Activity {
    private static WeakReference<QarzCallActivity> cur = new WeakReference<>(null);
    private final Handler h = new Handler(Looper.getMainLooper());
    private String id = "", key = "";

    static void close() {
        QarzCallActivity a = cur.get();
        if (a != null) a.runOnUiThread(a::finishAndRemoveTask);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        cur = new WeakReference<>(this);
        show(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        show(i);
    }

    private void show(Intent i) {
        id = str(i, "qid");
        key = str(i, "qkey");
        if (id.isEmpty() || !QarzCall.live(this, id)) { // занг аллакай тамом шуд
            finishAndRemoveTask();
            return;
        }
        h.removeCallbacksAndMessages(null);
        h.postDelayed(this::finishAndRemoveTask, QarzCall.RING_MS);
        String name = str(i, "qname");
        if (name.isEmpty()) name = "Қарзнома";
        boolean video = i.getBooleanExtra("qvideo", false), ru = QarzCall.ru(this);

        LinearLayout v = col();
        v.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { 0xFF16235F, 0xFF0B1240, 0xFF070B28 }));
        v.setPadding(dp(24), dp(110), dp(24), dp(72));
        TextView av = text(new String(Character.toChars(name.codePointAt(0))).toUpperCase(), 46, true);
        av.setGravity(Gravity.CENTER);
        av.setBackground(round(0xFF2F6FD8));
        v.addView(av, new LinearLayout.LayoutParams(dp(120), dp(120)));
        TextView nm = text(name, 28, true);
        nm.setPadding(0, dp(22), 0, dp(6));
        nm.setMaxLines(2);
        v.addView(nm);
        v.addView(text("Қарзнома · " + QarzCall.label(this, video), 16, false));
        v.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1));
        LinearLayout r = new LinearLayout(this);
        r.addView(btn(0xFFD93636, ru ? "Отклонить" : "Рад кардан", true, x -> {
            QarzCall.stop(this, id);
            String i0 = id, k0 = key;
            new Thread(() -> QarzCall.decline(i0, k0)).start();
        }), new LinearLayout.LayoutParams(0, -2, 1));
        r.addView(btn(0xFF138A55, ru ? "Ответить" : "Ҷавоб додан", false, x -> {
            startActivity(QarzCall.answer(this, id));
            QarzCall.stop(this, id);
        }), new LinearLayout.LayoutParams(0, -2, 1));
        v.addView(r, new LinearLayout.LayoutParams(-1, -2));
        setContentView(v);
    }

    private static String str(Intent i, String k) {
        String s = i == null ? null : i.getStringExtra(k);
        return s == null ? "" : s;
    }

    private int dp(int x) {
        return Math.round(x * getResources().getDisplayMetrics().density);
    }

    private LinearLayout col() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        return l;
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private GradientDrawable round(int color) {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(color);
        return g;
    }

    private View btn(int color, String label, boolean down, View.OnClickListener f) {
        LinearLayout l = col();
        ImageView i = new ImageView(this);
        i.setImageResource(R.drawable.qarz_phone);
        i.setPadding(dp(21), dp(21), dp(21), dp(21));
        i.setBackground(round(color));
        if (down) i.setRotation(135);
        l.addView(i, new LinearLayout.LayoutParams(dp(76), dp(76)));
        TextView t = text(label, 15, true);
        t.setPadding(0, dp(10), 0, 0);
        l.addView(t);
        l.setContentDescription(label);
        l.setOnClickListener(f);
        return l;
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (cur.get() == this) cur.clear();
        super.onDestroy();
    }
}
