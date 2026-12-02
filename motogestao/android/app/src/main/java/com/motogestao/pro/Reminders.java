package com.motogestao.pro;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lembretes de manutenção, documentos e equipamentos.
 * O app web calcula as datas e envia a lista (JSON) pela ponte; aqui as datas
 * viram alarmes do sistema que mostram uma notificação às 9h do dia previsto.
 * A lista fica salva para ser reagendada depois de reiniciar o aparelho.
 */
public final class Reminders {

    static final String CHANNEL_ID = "lembretes";
    private static final String PREFS = "reminders";
    private static final String KEY_JSON = "json";
    private static final String KEY_COUNT = "count";
    private static final int BASE_REQUEST = 1000;
    private static final int MAX = 60;

    private Reminders() {}

    /** Substitui todos os lembretes agendados pelos da lista recebida. */
    static synchronized int schedule(Context ctx, String json) {
        Context app = ctx.getApplicationContext();
        SharedPreferences prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;

        int previous = prefs.getInt(KEY_COUNT, 0);
        for (int i = 0; i < previous; i++) am.cancel(pending(app, i, null, null));

        int scheduled = 0;
        long now = System.currentTimeMillis();
        try {
            JSONArray arr = new JSONArray(json == null || json.isEmpty() ? "[]" : json);
            for (int i = 0; i < arr.length() && scheduled < MAX; i++) {
                JSONObject o = arr.getJSONObject(i);
                long at = o.optLong("at", 0);
                if (at <= now) continue;
                PendingIntent pi = pending(app, scheduled, o.optString("title", "MotoGestão"), o.optString("text", ""));
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, at, pi);
                }
                scheduled++;
            }
        } catch (Exception ignored) {
            // JSON inválido: mantém tudo cancelado
        }
        prefs.edit().putString(KEY_JSON, json).putInt(KEY_COUNT, scheduled).apply();
        return scheduled;
    }

    /** Reagenda a última lista salva (após reiniciar o aparelho ou atualizar o app). */
    static void reschedule(Context ctx) {
        String json = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_JSON, "[]");
        schedule(ctx, json);
    }

    private static PendingIntent pending(Context ctx, int index, String title, String text) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.setAction("com.motogestao.pro.REMINDER");
        if (title != null) i.putExtra("title", title);
        if (text != null) i.putExtra("text", text);
        i.putExtra("id", BASE_REQUEST + index);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, BASE_REQUEST + index, i, flags);
    }

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Lembretes da moto", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("Manutenções previstas, vencimento de documentos, multas e equipamentos");
                nm.createNotificationChannel(ch);
            }
        }
    }

    /** Mostra a notificação quando o alarme dispara. */
    public static class ReminderReceiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context ctx, Intent intent) {
            ensureChannel(ctx);
            Intent open = new Intent(ctx, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent content = PendingIntent.getActivity(ctx, 0, open, flags);
            String text = intent.getStringExtra("text");
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_stat_wrench)
                    .setContentTitle(intent.getStringExtra("title"))
                    .setContentText(text)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                    .setContentIntent(content)
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT);
            try {
                NotificationManagerCompat.from(ctx).notify(intent.getIntExtra("id", BASE_REQUEST), b.build());
            } catch (SecurityException ignored) {
                // permissão de notificação negada pelo usuário
            }
        }
    }

    /** Reagenda os lembretes depois de reiniciar o aparelho ou atualizar o app. */
    public static class BootReceiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context ctx, Intent intent) {
            String a = intent.getAction();
            if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
                reschedule(ctx);
            }
        }
    }
}
