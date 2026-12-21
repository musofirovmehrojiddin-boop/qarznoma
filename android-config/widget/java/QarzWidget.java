package tj.qarznoma.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

// Виҷети экрани асосӣ: «Ба ман қарздоранд», «Ман қарздорам», «Мӯҳлат гузашт».
public class QarzWidget extends AppWidgetProvider {
    static final String PREFS = "qarz_widget";
    static final String[] KEYS = {"title", "l1", "v1", "l2", "v2", "l3", "v3", "up"};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(c));
    }

    static RemoteViews views(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.qarz_widget);
        v.setTextViewText(R.id.w_title, p.getString("title", "Қарзнома"));
        v.setTextViewText(R.id.w_l1, p.getString("l1", "Ба ман қарздоранд"));
        v.setTextViewText(R.id.w_v1, p.getString("v1", "—"));
        v.setTextViewText(R.id.w_l2, p.getString("l2", "Ман қарздорам"));
        v.setTextViewText(R.id.w_v2, p.getString("v2", "—"));
        v.setTextViewText(R.id.w_l3, p.getString("l3", "Мӯҳлат гузашт"));
        v.setTextViewText(R.id.w_v3, p.getString("v3", "0"));
        v.setTextViewText(R.id.w_up, p.getString("up", "Барномаро кушоед"));
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        return v;
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, QarzWidget.class));
        for (int id : ids) m.updateAppWidget(id, views(c));
    }
}
