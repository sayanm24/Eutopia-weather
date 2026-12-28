package app.eutopia.weather;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.spotify.android.appremote.api.ConnectionParams;
import com.spotify.android.appremote.api.Connector;
import com.spotify.android.appremote.api.SpotifyAppRemote;
import com.spotify.android.appremote.api.error.AuthenticationFailedException;
import com.spotify.android.appremote.api.error.CouldNotFindSpotifyApp;
import com.spotify.android.appremote.api.error.NotLoggedInException;
import com.spotify.android.appremote.api.error.UserNotAuthorizedException;

/**
 * Starts the listener's Spotify app hidden in the background (Spotify's App Remote SDK), so EUTOPIA can play
 * through it without switching to Spotify's screen. Only the wake-up happens here: once Spotify plays, it is
 * the listener's active Spotify Connect device and the web code drives it through the Web API as before.
 * The first time, Spotify shows its own one-off "allow EUTOPIA" screen.
 *
 * Needs the app's package name and signing fingerprint (SHA-1) registered in the Spotify developer dashboard;
 * without them connect fails and the web code falls back to opening Spotify.
 */
@CapacitorPlugin(name = "SpotifyRemote")
public class SpotifyRemotePlugin extends Plugin {
    private static final String REDIRECT_URI = "eutopia://spotify-callback";
    private SpotifyAppRemote remote;

    /** wake({ clientId, uri?, silent? }): connects to Spotify (starting it in the background) and plays `uri` if given.
     *  silent = never show the "allow" screen (connecting early, before any tap). */
    @PluginMethod
    public void wake(PluginCall call) {
        String clientId = call.getString("clientId");
        String uri = call.getString("uri");
        if (clientId == null || clientId.isEmpty()) { call.reject("No Spotify client id.", "BAD_ARGS"); return; }
        if (remote != null && remote.isConnected()) { play(call, uri); return; }
        ConnectionParams params = new ConnectionParams.Builder(clientId)
            .setRedirectUri(REDIRECT_URI)
            .showAuthView(!Boolean.TRUE.equals(call.getBoolean("silent", false)))
            .build();
        getActivity().runOnUiThread(() -> SpotifyAppRemote.connect(getActivity(), params, new Connector.ConnectionListener() {
            @Override
            public void onConnected(SpotifyAppRemote r) {
                remote = r;
                // Spotify says itself when a song starts, pauses or changes: the app shows it at that moment.
                r.getPlayerApi().subscribeToPlayerState().setEventCallback((s) -> {
                    if (s == null || s.track == null) return;
                    JSObject o = new JSObject();
                    o.put("uri", s.track.uri);
                    o.put("title", s.track.name);
                    o.put("duration", s.track.duration);
                    o.put("position", s.playbackPosition);
                    o.put("paused", s.isPaused);
                    notifyListeners("state", o);
                });
                play(call, uri);
            }

            @Override
            public void onFailure(Throwable e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Could not reach Spotify.", code(e));
            }
        }));
    }

    private void play(PluginCall call, String uri) {
        JSObject ok = new JSObject();
        if (uri == null || uri.isEmpty()) { ok.put("played", false); call.resolve(ok); return; }
        remote.getPlayerApi().play(uri)
            .setResultCallback((empty) -> { ok.put("played", true); call.resolve(ok); })
            .setErrorCallback((err) -> { ok.put("played", false); call.resolve(ok); }); // connected anyway
    }

    /** control({ action: "pause" | "resume" }): works without knowing Spotify's device id. */
    @PluginMethod
    public void control(PluginCall call) {
        if (remote == null || !remote.isConnected()) { call.reject("Not connected.", "FAILED"); return; }
        ("pause".equals(call.getString("action")) ? remote.getPlayerApi().pause() : remote.getPlayerApi().resume())
            .setResultCallback((empty) -> call.resolve())
            .setErrorCallback((err) -> call.reject("Spotify refused.", "FAILED"));
    }

    private static String code(Throwable e) {
        if (e instanceof CouldNotFindSpotifyApp) return "NOT_INSTALLED";
        if (e instanceof NotLoggedInException) return "NOT_LOGGED_IN";
        if (e instanceof UserNotAuthorizedException) return "NOT_AUTHORIZED";
        if (e instanceof AuthenticationFailedException) return "AUTH_FAILED";
        return "FAILED";
    }

    /** Spotify's guidance: stay connected only while the listener is in the app (playback carries on). */
    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        if (remote != null) { SpotifyAppRemote.disconnect(remote); remote = null; }
    }
}
