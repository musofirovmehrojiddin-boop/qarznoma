package tj.qarznoma.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Тугмаи «Рад кардан» дар огоҳии занг */
public class QarzCallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String id = i.getStringExtra("qid"), key = i.getStringExtra("qkey");
        QarzCall.stop(c, id);
        PendingResult r = goAsync();
        new Thread(() -> {
            QarzCall.decline(id, key);
            r.finish();
        }).start();
    }
}
