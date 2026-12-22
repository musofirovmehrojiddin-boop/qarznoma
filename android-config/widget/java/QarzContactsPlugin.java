package tj.qarznoma.app;

import android.Manifest;
import android.database.Cursor;
import android.provider.ContactsContract;
import android.provider.ContactsContract.CommonDataKinds.Email;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

// Контактҳои телефон: QarzContacts.list() → {granted, list:[{n, e:[email], p:[рақам]}]}.
// Рӯйхат танҳо дар экран нишон дода мешавад ва ба ҳеҷ сервер фиристода намешавад.
@CapacitorPlugin(name = "QarzContacts", permissions = { @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS }) })
public class QarzContactsPlugin extends Plugin {
    private static final int MAX = 5000;

    private static class Item {
        String name;
        final Set<String> emails = new LinkedHashSet<>();
        final Set<String> phones = new LinkedHashSet<>();
    }

    @PluginMethod
    public void list(PluginCall call) {
        if (getPermissionState("contacts") == PermissionState.GRANTED) read(call);
        else requestPermissionForAlias("contacts", call, "onPermission");
    }

    @PermissionCallback
    private void onPermission(PluginCall call) {
        if (getPermissionState("contacts") == PermissionState.GRANTED) {
            // ҷавоби иҷозат дар риштаи асосӣ меояд; хондан экранро боздошта наметавонад
            new Thread(() -> read(call)).start();
            return;
        }
        JSObject o = new JSObject();
        o.put("granted", false);
        o.put("list", new JSArray());
        call.resolve(o);
    }

    private void read(PluginCall call) {
        Map<Long, Item> all = new LinkedHashMap<>();
        String[] cols = {
            ContactsContract.Data.CONTACT_ID, ContactsContract.Data.DISPLAY_NAME_PRIMARY, ContactsContract.Data.MIMETYPE, ContactsContract.Data.DATA1
        };
        String where = ContactsContract.Data.MIMETYPE + " IN (?,?)";
        String[] args = { Email.CONTENT_ITEM_TYPE, Phone.CONTENT_ITEM_TYPE };
        String sort = ContactsContract.Data.DISPLAY_NAME_PRIMARY + " COLLATE LOCALIZED ASC";
        try (Cursor c = getContext().getContentResolver().query(ContactsContract.Data.CONTENT_URI, cols, where, args, sort)) {
            while (c != null && c.moveToNext()) {
                String v = c.getString(3);
                if (v == null || v.trim().isEmpty()) continue;
                long id = c.getLong(0);
                Item it = all.get(id);
                if (it == null) {
                    if (all.size() >= MAX) continue;
                    it = new Item();
                    it.name = c.getString(1);
                    all.put(id, it);
                }
                (Email.CONTENT_ITEM_TYPE.equals(c.getString(2)) ? it.emails : it.phones).add(v.trim());
            }
        } catch (Exception e) {
            call.reject("contacts: " + e.getMessage());
            return;
        }
        JSArray list = new JSArray();
        for (Item it : all.values()) {
            JSArray em = new JSArray(), ph = new JSArray();
            for (String x : it.emails) em.put(x);
            for (String x : it.phones) ph.put(x);
            JSObject o = new JSObject();
            o.put("n", it.name == null ? "" : it.name);
            o.put("e", em);
            o.put("p", ph);
            list.put(o);
        }
        JSObject r = new JSObject();
        r.put("granted", true);
        r.put("list", list);
        call.resolve(r);
    }
}
