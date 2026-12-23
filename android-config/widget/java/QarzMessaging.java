package tj.qarznoma.app;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/** Паёми занг (танҳо data) → занги воқеӣ; ҳамаи дигар огоҳиҳо мисли пештара ба плагин мераванд. */
public class QarzMessaging extends MessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage m) {
        Map<String, String> d = m.getData();
        String t = d.get("t"), id = d.get("id");
        if (!"call".equals(d.get("k")) || t == null || id == null) {
            super.onMessageReceived(m);
            return;
        }
        if ("stop".equals(t)) QarzCall.stop(this, id);
        else if ("ring".equals(t) && !MainActivity.visible) { // дар барномаи кушода худи саҳифа занг мезанад
            String n = d.get("n"), x = d.get("x");
            QarzCall.ring(this, id, n == null ? "" : n, "1".equals(d.get("v")), x == null ? "" : x);
        }
    }
}
