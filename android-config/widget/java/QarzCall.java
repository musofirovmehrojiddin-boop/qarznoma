package tj.qarznoma.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/** Занги воридшаванда вақте барнома пӯшида ё телефон қулф аст: огоҳии CallStyle, оҳанги такроршаванда, экрани пурра. */
final class QarzCall {
    static final String CH = "qarz_ring", API = "https://qarznoma-push.qarznoma.workers.dev/decline";
    static final int NID = 7701;
    static final long RING_MS = 45000;
    static volatile String ringing = "";

    private QarzCall() {}

    static boolean ru(Context c) {
        return "ru".equals(c.getSharedPreferences("qarzcall", Context.MODE_PRIVATE).getString("lang", "tg"));
    }

    static NotificationManager nm(Context c) {
        return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    static void channel(Context c) {
        NotificationChannel ch = new NotificationChannel(CH, ru(c) ? "Входящие звонки" : "Зангҳои воридшаванда", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(
            Uri.parse("android.resource://" + c.getPackageName() + "/raw/qarz_call"),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        );
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] { 0, 700, 500, 700, 1300 });
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm(c).createNotificationChannel(ch);
    }

    static Intent fill(Intent i, String id, String name, boolean video, String key) {
        return i.putExtra("qid", id).putExtra("qname", name).putExtra("qvideo", video).putExtra("qkey", key);
    }

    static Intent answer(Context c, String id) {
        return new Intent(c, MainActivity.class).setAction("tj.qarznoma.ANSWER").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("qcall", id);
    }

    static void ring(Context c, String id, String name, boolean video, String key) {
        channel(c);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent full = PendingIntent.getActivity(c, 1, fill(new Intent(c, QarzCallActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), id, name, video, key), f);
        PendingIntent yes = PendingIntent.getActivity(c, 2, answer(c, id), f);
        PendingIntent no = PendingIntent.getBroadcast(c, 3, fill(new Intent(c, QarzCallReceiver.class), id, name, video, key), f);
        Person p = new Person.Builder().setName(name.isEmpty() ? "Қарзнома" : name).setImportant(true).build();
        Notification n = new NotificationCompat.Builder(c, CH)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(name)
            .setContentText(label(c, video))
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setTimeoutAfter(RING_MS)
            .setContentIntent(full)
            .setFullScreenIntent(full, true)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(p, no, yes).setIsVideo(video))
            .build();
        n.flags |= Notification.FLAG_INSISTENT; // оҳанг то ҷавоб ё рад такрор мешавад
        ringing = id;
        nm(c).notify(NID, n);
    }

    static String label(Context c, boolean video) {
        return ru(c) ? (video ? "Видеозвонок" : "Аудиозвонок") : (video ? "Занги видео" : "Занги овозӣ");
    }

    /** id == null — ҳар занге, ки ҳоло садо медиҳад */
    static void stop(Context c, String id) {
        if (id != null && !ringing.isEmpty() && !ringing.equals(id)) return;
        ringing = "";
        nm(c).cancel(NID);
        QarzCallActivity.close();
    }

    /** Рад кардан бе кушодани барнома: Worker калиди якдафъаинаро месанҷад */
    static void decline(String id, String key) {
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(API).openConnection();
            h.setConnectTimeout(6000);
            h.setReadTimeout(6000);
            h.setRequestMethod("POST");
            h.setRequestProperty("Content-Type", "application/json");
            h.setDoOutput(true);
            try (OutputStream o = h.getOutputStream()) {
                o.write(new JSONObject().put("k", id).put("x", key).toString().getBytes("UTF-8"));
            }
            h.getResponseCode();
            h.disconnect();
        } catch (Exception e) {
            android.util.Log.w("QarzCall", "decline: " + e);
        }
    }

    /** Занг ҳоло ҳам садо медиҳад (процесс метавонад дар ин миён аз нав оғоз шуда бошад) */
    static boolean live(Context c, String id) {
        if (!ringing.isEmpty()) return ringing.equals(id);
        for (android.service.notification.StatusBarNotification n : nm(c).getActiveNotifications()) if (n.getId() == NID) return true;
        return false;
    }

    static boolean canFull(Context c) {
        return Build.VERSION.SDK_INT < 34 || nm(c).canUseFullScreenIntent();
    }
}
