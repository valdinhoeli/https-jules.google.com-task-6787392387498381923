package com.motogestao.pro;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import java.util.Locale;

/**
 * Grava o percurso da viagem pelo GPS em primeiro plano (continua com a tela desligada).
 * Mostra uma notificação fixa com km e tempo e o botão "Encerrar".
 */
public class TripService extends Service {
    static final String CHANNEL_ID = "viagem";
    static final int NOTIF_ID = 4242;
    private static final long NOTIF_MIN_INTERVAL = 5000;

    private LocationManager lm;
    private LocationListener listener;
    private long lastNotif;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable ticker = new Runnable() {
        @Override
        public void run() {
            updateNotification();
            handler.postDelayed(this, 30000);
        }
    };

    static void start(Context c) {
        ContextCompat.startForegroundService(c, new Intent(c, TripService.class));
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, TripService.class));
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannel(this);
        try {
            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0;
            ServiceCompat.startForeground(this, NOTIF_ID, buildNotification(), type);
        } catch (Exception e) {
            // sem permissão ou reiniciado em segundo plano: guarda o que já foi gravado
            TripStore.finish(this, false);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!TripStore.isActive(this) || !startUpdates()) {
            TripStore.finish(this, false);
            stopSelf();
            return START_NOT_STICKY;
        }
        handler.removeCallbacks(ticker);
        handler.postDelayed(ticker, 30000);
        return START_STICKY;
    }

    @SuppressLint("MissingPermission")
    private boolean startUpdates() {
        if (listener != null) return true;
        boolean fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) return false;
        lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return false;
        String provider = null;
        if (fine && lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) provider = LocationManager.GPS_PROVIDER;
        else if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) provider = LocationManager.NETWORK_PROVIDER;
        if (provider == null) return false;
        // todos os métodos implementados: em Android < 11 eles não têm implementação padrão
        listener = new LocationListener() {
            @Override public void onLocationChanged(Location l) { onFix(l); }
            @Override public void onProviderEnabled(String p) { }
            @Override public void onProviderDisabled(String p) { }
            @Override public void onStatusChanged(String p, int status, Bundle extras) { }
        };
        try {
            lm.requestLocationUpdates(provider, 1000, 0, listener, Looper.getMainLooper());
            return true;
        } catch (Exception e) {
            listener = null;
            return false;
        }
    }

    private void onFix(Location l) {
        boolean recorded = TripStore.onFix(this, l);
        long now = System.currentTimeMillis();
        if (recorded && now - lastNotif >= NOTIF_MIN_INTERVAL) updateNotification();
    }

    private void updateNotification() {
        lastNotif = System.currentTimeMillis();
        try {
            NotificationManagerCompat.from(this).notify(NOTIF_ID, buildNotification());
        } catch (SecurityException ignored) {
            // sem permissão de notificação: a gravação continua mesmo assim
        }
    }

    private Notification buildNotification() {
        double km = TripStore.distance(this) / 1000.0;
        long min = Math.max(0, (System.currentTimeMillis() - TripStore.start(this)) / 60000);
        String time = min >= 60 ? String.format(Locale.US, "%dh%02d", min / 60, min % 60) : min + " min";
        boolean work = TripStore.isWork(this);
        String text = String.format(new Locale("pt", "BR"), "%.1f km • %s", km, time);
        if (work) text += String.format(Locale.US, " • marca acima de %d km/h", Math.round(TripStore.minSpd(this) * 3.6f));

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        Intent open = new Intent(this, MainActivity.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse("motogestao://page/rides"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 1, open, flags);
        PendingIntent stopPi = PendingIntent.getBroadcast(this, 2, new Intent(this, StopReceiver.class), flags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_route)
                .setContentTitle(work ? "Modo trabalho ativo" : "Gravando viagem")
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(false)
                .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(openPi)
                .addAction(0, "Encerrar", stopPi)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .build();
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Viagem em andamento", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Aparece enquanto o app grava o percurso da viagem");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(ticker);
        if (lm != null && listener != null) {
            try {
                lm.removeUpdates(listener);
            } catch (Exception ignored) {
            }
        }
        listener = null;
        // parado pelo sistema: guarda o percurso para o app salvar depois
        TripStore.finish(this, false);
        super.onDestroy();
    }

    /** Botão "Encerrar" da notificação. O app salva a viagem quando for aberto. */
    public static class StopReceiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            TripStore.finish(context, true);
            stop(context);
        }
    }
}
