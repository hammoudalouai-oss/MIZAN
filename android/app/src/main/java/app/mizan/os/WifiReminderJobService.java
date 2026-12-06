package app.mizan.os;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.RouteInfo;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;

import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Calendar;
import java.util.List;

/**
 * Periodic JobScheduler worker inspired by Duolingo's Wi-Fi Reminder Worker.
 * Strictly opt-in via SharedPreferences ("mizan_retention_opt_in").
 */
public class WifiReminderJobService extends JobService {
    public static final int JOB_ID = 4101;
    public static final String PREFS_NAME = "mizan_retention";
    public static final String KEY_OPT_IN = "mizan_retention_opt_in";
    private static final String CHANNEL_ID = "mizan_smart_nudges";

    private static final int[] PITCH_STRING_IDS = new int[]{
            R.string.friend_streak,
            R.string.streak_freeze,
            R.string.streak_extended,
            R.string.leaderboard,
            R.string.progress_loss
    };

    public static void syncSchedule(Context context, boolean optIn) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_OPT_IN, optIn).apply();

        JobScheduler scheduler = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (scheduler == null) return;

        if (!optIn) {
            scheduler.cancel(JOB_ID);
            return;
        }

        ComponentName component = new ComponentName(context, WifiReminderJobService.class);
        JobInfo job = new JobInfo.Builder(JOB_ID, component)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
                .setPeriodic(6L * 60L * 60L * 1000L)
                .setPersisted(true)
                .build();
        scheduler.schedule(job);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_OPT_IN, false)) {
            jobFinished(params, false);
            return false;
        }

        String fingerprint = computeNetworkFingerprint();
        if (fingerprint == null) {
            jobFinished(params, false);
            return false;
        }

        long epochDay = System.currentTimeMillis() / 86_400_000L;
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        boolean isNight = (hour >= 21 || hour <= 5);

        String prefix = "wifi_" + fingerprint + "_";
        long firstDay = prefs.getLong(prefix + "first", epochDay);
        long lastDay = prefs.getLong(prefix + "last", -1L);
        int daysSeen = prefs.getInt(prefix + "days", 0);
        if (lastDay != epochDay) {
            daysSeen += 1;
        }
        boolean seenAtNight = prefs.getBoolean(prefix + "night", false) || isNight;
        boolean isHome = daysSeen > 3 && seenAtNight;

        prefs.edit()
                .putLong(prefix + "first", firstDay)
                .putLong(prefix + "last", epochDay)
                .putInt(prefix + "days", daysSeen)
                .putBoolean(prefix + "night", seenAtNight)
                .putBoolean(prefix + "home", isHome)
                .apply();

        String ringerMode = readRingerMode(this);
        prefs.edit().putString("last_ringer_mode", ringerMode).apply();

        if (isHome && !"silent".equals(ringerMode)) {
            postRotatingNudge(prefs);
        }

        jobFinished(params, false);
        return false;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }

    public static String readRingerMode(Context context) {
        AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audio == null) return "unknown";
        int mode = audio.getRingerMode();
        if (mode == AudioManager.RINGER_MODE_SILENT) return "silent";
        if (mode == AudioManager.RINGER_MODE_VIBRATE) return "vibrate";
        if (mode == AudioManager.RINGER_MODE_NORMAL) return "normal";
        return "unknown";
    }

    private String computeNetworkFingerprint() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return null;
            Network active = cm.getActiveNetwork();
            if (active == null) return null;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            if (caps == null || !caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                return null;
            }
            LinkProperties lp = cm.getLinkProperties(active);
            StringBuilder gateway = new StringBuilder();
            StringBuilder dns = new StringBuilder();
            if (lp != null) {
                for (RouteInfo route : lp.getRoutes()) {
                    if (route.isDefaultRoute() && route.getGateway() != null) {
                        gateway.append(route.getGateway().getHostAddress());
                    }
                }
                List<InetAddress> dnsServers = lp.getDnsServers();
                for (InetAddress addr : dnsServers) {
                    dns.append(addr.getHostAddress()).append(",");
                }
            }

            String bssid = "";
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                WifiInfo info = wm.getConnectionInfo();
                if (info != null && info.getBSSID() != null) {
                    bssid = info.getBSSID();
                }
            }

            String raw = gateway + "|" + dns + "|" + bssid;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString().substring(0, 24);
        } catch (Exception ignored) {
            return null;
        }
    }

    private void postRotatingNudge(SharedPreferences prefs) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "تذكيرات ميزان الذكية",
                    NotificationManager.IMPORTANCE_DEFAULT
            );
            nm.createNotificationChannel(ch);
        }

        int idx = prefs.getInt("pitch_rotate_idx", 0) % PITCH_STRING_IDS.length;
        String message = getString(PITCH_STRING_IDS[idx]);
        prefs.edit().putInt("pitch_rotate_idx", idx + 1).apply();

        Intent launch = new Intent(this, MainActivity.class);
        launch.putExtra("open_source", "notification");
        PendingIntent pi = PendingIntent.getActivity(
                this,
                0,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        Notification notif = builder
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(getString(R.string.app_name))
                .setContentText(message)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();

        nm.notify(4102, notif);
    }
}
