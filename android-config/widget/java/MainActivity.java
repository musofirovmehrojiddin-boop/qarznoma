package tj.qarznoma.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(QarzWidgetPlugin.class); // виҷети экрани асосӣ
        registerPlugin(QarzContactsPlugin.class); // контактҳои телефон
        super.onCreate(savedInstanceState);
    }
}
