package com.motogestao.pro;

import android.content.Context;
import android.content.SharedPreferences;
import android.location.Location;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.FileWriter;
import java.util.Locale;

/**
 * Estado da viagem em gravação. Os pontos vão para um arquivo (um por linha) assim que chegam,
 * para não se perderem se o Android encerrar o app. Usado pelo TripService (grava) e pela
 * ponte JavaScript (consulta, encerra). O filtro é o mesmo do app web (tripAcceptFix em app.js).
 */
final class TripStore {
    static final float MAX_ACC = 35f;    // ignora posições com precisão pior (metros)
    static final float MIN_STEP = 10f;   // novo ponto a cada 10 m (ou a precisão, se maior)
    static final float MAX_SPEED = 70f;  // m/s (252 km/h): acima disso é salto do GPS

    private static final String PREFS = "trip";
    private static final String FILE = "trip_points.csv";

    private TripStore() {
    }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static File file(Context c) {
        return new File(c.getApplicationContext().getFilesDir(), FILE);
    }

    private static double getDouble(SharedPreferences p, String k) {
        return Double.longBitsToDouble(p.getLong(k, Double.doubleToRawLongBits(0)));
    }

    static synchronized boolean isActive(Context c) {
        return prefs(c).getBoolean("active", false);
    }

    /**
     * Começa a gravar. Modo trabalho ("work"): não encerra sozinho e só marca o percurso
     * quando a moto está acima de "minSpd" (m/s); parado ou devagar, nada é gravado.
     */
    static synchronized void begin(Context c, boolean work, float minSpd) {
        //noinspection ResultOfMethodCallIgnored
        file(c).delete();
        prefs(c).edit().clear()
                .putBoolean("active", true)
                .putLong("start", System.currentTimeMillis())
                .putBoolean("work", work)
                .putFloat("minSpd", work ? Math.max(0f, minSpd) : 0f)
                .commit();
    }

    static synchronized boolean isWork(Context c) {
        return prefs(c).getBoolean("work", false);
    }

    static synchronized float minSpd(Context c) {
        return prefs(c).getFloat("minSpd", 0f);
    }

    /** Recebe uma posição do GPS. Retorna true se virou um ponto do percurso. */
    static synchronized boolean onFix(Context c, Location l) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("active", false)) return false;
        long t = System.currentTimeMillis();
        float acc = l.hasAccuracy() ? l.getAccuracy() : 999f;
        float spd = l.hasSpeed() ? l.getSpeed() : -1f;
        SharedPreferences.Editor e = p.edit().putLong("lastFix", t).putFloat("acc", acc).putFloat("curSpd", spd);
        // velocidade do GPS ou, sem ela, calculada pela posição anterior
        float moving = spd;
        long rt = p.getLong("rt", 0);
        if (moving < 0 && rt > 0 && t > rt) {
            float[] r = new float[1];
            Location.distanceBetween(getDouble(p, "rlat"), getDouble(p, "rlng"), l.getLatitude(), l.getLongitude(), r);
            moving = r[0] / ((t - rt) / 1000f);
        }
        e.putLong("rlat", Double.doubleToRawLongBits(l.getLatitude()))
                .putLong("rlng", Double.doubleToRawLongBits(l.getLongitude()))
                .putLong("rt", t);
        boolean slow = p.getBoolean("work", false) && (moving < 0 || moving < p.getFloat("minSpd", 0f));
        boolean recorded = false;
        if (acc <= MAX_ACC && !slow) {
            int count = p.getInt("count", 0);
            double d = 0;
            boolean accept = true;
            if (count > 0) {
                float[] r = new float[1];
                Location.distanceBetween(getDouble(p, "lat"), getDouble(p, "lng"), l.getLatitude(), l.getLongitude(), r);
                d = r[0];
                double dt = (t - p.getLong("t", t)) / 1000.0;
                if (d < Math.max(MIN_STEP, acc)) accept = false;
                else if (dt > 0 && d / dt > MAX_SPEED) accept = false;
            }
            if (accept) {
                try (FileWriter w = new FileWriter(file(c), true)) {
                    w.write(String.format(Locale.US, "%d,%.6f,%.6f,%.0f,%.1f\n",
                            t, l.getLatitude(), l.getLongitude(), acc, spd));
                } catch (Exception ignored) {
                }
                e.putInt("count", count + 1)
                        .putLong("lat", Double.doubleToRawLongBits(l.getLatitude()))
                        .putLong("lng", Double.doubleToRawLongBits(l.getLongitude()))
                        .putLong("t", t)
                        .putLong("dist", Double.doubleToRawLongBits(getDouble(p, "dist") + d));
                if (spd >= 0 && spd <= MAX_SPEED && spd > p.getFloat("maxSpd", 0)) e.putFloat("maxSpd", spd);
                recorded = true;
            }
        }
        e.apply();
        return recorded;
    }

    /**
     * Encerrada fora do app: fica aguardando o app salvar. "byUser" = botão Encerrar da notificação;
     * senão foi o Android que parou o serviço (o modo trabalho é religado pelo app).
     */
    static synchronized void finish(Context c, boolean byUser) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("active", false)) return;
        p.edit().putBoolean("active", false).putBoolean("pending", true).putBoolean("byUser", byUser)
                .putLong("end", System.currentTimeMillis()).commit();
    }

    static synchronized double distance(Context c) {
        return getDouble(prefs(c), "dist");
    }

    static synchronized long start(Context c) {
        return prefs(c).getLong("start", System.currentTimeMillis());
    }

    static synchronized JSONObject status(Context c) {
        SharedPreferences p = prefs(c);
        JSONObject o = new JSONObject();
        try {
            o.put("active", p.getBoolean("active", false));
            o.put("pending", p.getBoolean("pending", false));
            o.put("start", p.getLong("start", 0));
            o.put("end", p.getLong("end", 0));
            o.put("dist", getDouble(p, "dist"));
            o.put("count", p.getInt("count", 0));
            o.put("maxSpd", p.getFloat("maxSpd", 0));
            float cur = p.getFloat("curSpd", -1);
            if (cur >= 0) o.put("curSpd", cur);
            o.put("lastFix", p.getLong("lastFix", 0));
            o.put("acc", p.getFloat("acc", 0));
            o.put("work", p.getBoolean("work", false));
            o.put("minSpd", p.getFloat("minSpd", 0));
            o.put("byUser", p.getBoolean("byUser", false));
        } catch (Exception ignored) {
        }
        return o;
    }

    /** Pontos já gravados a partir do índice "from" (para o mini mapa ao vivo), em JSON. */
    static synchronized String points(Context c, int from) {
        StringBuilder sb = new StringBuilder("[");
        File f = file(c);
        if (f.exists()) {
            try (BufferedReader r = new BufferedReader(new FileReader(f))) {
                String line;
                int i = 0;
                boolean first = true;
                while ((line = r.readLine()) != null) {
                    line = line.trim();
                    if (!line.matches("[0-9.,eE+-]+")) continue;
                    if (i++ < from) continue;
                    if (!first) sb.append(',');
                    sb.append('[').append(line).append(']');
                    first = false;
                }
            } catch (Exception ignored) {
            }
        }
        return sb.append(']').toString();
    }

    /** Entrega a viagem (início, fim e pontos) em JSON e limpa o estado. */
    static synchronized String take(Context c) {
        SharedPreferences p = prefs(c);
        boolean active = p.getBoolean("active", false), pending = p.getBoolean("pending", false);
        if (!active && !pending) return "{\"empty\":true}";
        long start = p.getLong("start", 0);
        long end = pending ? p.getLong("end", System.currentTimeMillis()) : System.currentTimeMillis();
        StringBuilder sb = new StringBuilder();
        sb.append("{\"start\":").append(start).append(",\"end\":").append(end)
                .append(",\"work\":").append(p.getBoolean("work", false))
                .append(",\"byUser\":").append(p.getBoolean("byUser", true))
                .append(",\"points\":[");
        boolean first = true;
        File f = file(c);
        if (f.exists()) {
            try (BufferedReader r = new BufferedReader(new FileReader(f))) {
                String line;
                while ((line = r.readLine()) != null) {
                    line = line.trim();
                    if (!line.matches("[0-9.,eE+-]+")) continue;
                    if (!first) sb.append(',');
                    sb.append('[').append(line).append(']');
                    first = false;
                }
            } catch (Exception ignored) {
            }
        }
        sb.append("]}");
        clear(c);
        return sb.toString();
    }

    static synchronized void clear(Context c) {
        //noinspection ResultOfMethodCallIgnored
        file(c).delete();
        prefs(c).edit().clear().commit();
    }
}
