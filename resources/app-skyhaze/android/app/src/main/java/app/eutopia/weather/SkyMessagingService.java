package app.eutopia.weather;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/** Receives weather alerts, also while the app is closed. The server sends { title, body, kind, serious, expires } (server/alerts.js). */
public class SkyMessagingService extends FirebaseMessagingService {
    private static final String WEATHER = "weather";
    private static final String SERIOUS = "serious";

    @Override
    public void onMessageReceived(RemoteMessage message) {
        Map<String, String> d = message.getData();
        try {
            long expires = Long.parseLong(String.valueOf(d.get("expires")));
            if (expires > 0 && System.currentTimeMillis() > expires) return; // the rain has come and gone
        } catch (NumberFormatException e) { /* no end time: show it */ }
        show(this, d.get("title"), d.get("body"), d.get("kind"), "1".equals(d.get("serious")));
    }

    static void show(Context c, String title, String body, String kind, boolean serious) {
        if (title == null || title.isEmpty() || body == null || body.isEmpty()) return;
        NotificationManager m = c.getSystemService(NotificationManager.class);
        // Two switches in the phone's settings, so jokes can be silenced without losing storm warnings.
        m.createNotificationChannel(new NotificationChannel(WEATHER, "Weather alerts", NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel(SERIOUS, "Serious weather", NotificationManager.IMPORTANCE_HIGH));
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        m.notify("sky-" + kind, 1, new NotificationCompat.Builder(c, serious ? SERIOUS : WEATHER)
            .setSmallIcon(R.drawable.ic_alert)
            .setColor(0xFF4F7BD9)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(serious ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .build());
    }
}
