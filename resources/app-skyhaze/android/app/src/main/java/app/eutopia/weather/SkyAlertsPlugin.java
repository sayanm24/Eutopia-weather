package app.eutopia.weather;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.messaging.FirebaseMessaging;

/** Weather alerts in the app: permission, this phone's push address, and a first notification (src/alerts/client.js). */
@CapacitorPlugin(name = "SkyAlerts", permissions = @Permission(alias = "alerts", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class SkyAlertsPlugin extends Plugin {

    /** 'granted' | 'prompt' (Android will still ask) | 'denied' (only the phone's settings can change it). */
    private String permission() {
        if (NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) return "granted";
        if (Build.VERSION.SDK_INT < 33) return "denied";
        PermissionState s = getPermissionState("alerts");
        return s == PermissionState.PROMPT || s == PermissionState.PROMPT_WITH_RATIONALE ? "prompt" : "denied";
    }

    private void answer(PluginCall call) {
        call.resolve(new JSObject().put("permission", permission()));
    }

    @PluginMethod
    public void state(PluginCall call) { answer(call); }

    @PluginMethod
    public void ask(PluginCall call) {
        if ("prompt".equals(permission())) requestPermissionForAlias("alerts", call, "asked");
        else answer(call);
    }

    @PermissionCallback
    private void asked(PluginCall call) { answer(call); }

    @PluginMethod
    public void token(PluginCall call) {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
            if (t.isSuccessful() && t.getResult() != null) call.resolve(new JSObject().put("token", t.getResult()));
            else call.reject(t.getException() == null ? "No push address." : String.valueOf(t.getException().getMessage()), "NO_TOKEN");
        });
    }

    @PluginMethod
    public void forget(PluginCall call) {
        FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener(t -> call.resolve());
    }

    @PluginMethod
    public void show(PluginCall call) {
        SkyMessagingService.show(getContext(), call.getString("title"), call.getString("body"), call.getString("kind", "example"), false);
        call.resolve();
    }

    /** The phone's own notification page for this app. */
    @PluginMethod
    public void settings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        i.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }
}
