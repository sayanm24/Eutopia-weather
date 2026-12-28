package app.eutopia.weather;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.common.GoogleApiAvailabilityLight;
import com.google.firebase.installations.FirebaseInstallations;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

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
    public void token(PluginCall call) { token(call, 1); }

    /** Google's push service can fail for a moment on a real phone, so it gets three tries with a growing pause. */
    private void token(PluginCall call, int attempt) {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
            if (t.isSuccessful() && t.getResult() != null) { call.resolve(new JSObject().put("token", t.getResult())); return; }
            String why = reason(t.getException());
            Log.w("SkyAlerts", "push address, try " + attempt + ": " + why, t.getException());
            if (attempt >= 3) { call.reject(why, code(why)); return; }
            Runnable again = () -> new Handler(Looper.getMainLooper()).postDelayed(() -> token(call, attempt + 1), 1500L * attempt);
            // A refused or broken installation id is remembered by the phone: throw it away, so the next try starts clean.
            if (why.contains("FIS") || why.contains("Installations") || why.contains("AUTHENTICATION")) FirebaseInstallations.getInstance().delete().addOnCompleteListener(d -> again.run());
            else again.run();
        });
    }

    /** The deepest cause: Google wraps the real one in "ExecutionException". */
    private static String reason(Throwable e) {
        if (e == null) return "No push address";
        while (e.getCause() != null && e.getCause() != e) e = e.getCause();
        return e.getClass().getSimpleName() + " " + e.getMessage();
    }

    /** A short code people can read out: SERVICE_NOT_AVAILABLE, FIS_AUTH_ERROR, NO_PLAY_SERVICES_9 (Google Play services missing, off or too old) … */
    private String code(String why) {
        int play = GoogleApiAvailabilityLight.getInstance().isGooglePlayServicesAvailable(getContext());
        if (play != 0) return "NO_PLAY_SERVICES_" + play;
        Matcher m = Pattern.compile("[A-Z]+(?:_[A-Z]+)+").matcher(why);
        if (m.find()) return m.group();
        String plain = why.replaceAll("[^A-Za-z0-9 ]", "").trim().replace(' ', '_');
        return "NO_TOKEN_" + plain.substring(0, Math.min(60, plain.length()));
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
