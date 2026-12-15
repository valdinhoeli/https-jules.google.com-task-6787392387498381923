package com.exemplo.playermp3;

import android.content.Context;
import android.content.SharedPreferences;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/**
 * Karaokê para letras sem marcação de tempo: distribui os versos ao longo da música
 * (proporcional ao tamanho de cada verso) e usa os versos "fixados" pelo usuário
 * (toque duplo) como pontos exatos, interpolando os demais entre eles.
 */
final class LyricsTiming {

    private static final String PREFS = "lyrics";

    private LyricsTiming() {
    }

    /** Identifica a letra pelo conteúdo (independe do arquivo ou da busca). */
    static String key(Lyrics l) {
        StringBuilder sb = new StringBuilder();
        for (Lyrics.Line line : l.lines) sb.append(line.text).append('\n');
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (int i = 0; i < 10; i++) hex.append(String.format(Locale.ROOT, "%02x", h[i] & 255));
            return hex.toString();
        } catch (Exception e) {
            return Integer.toHexString(sb.toString().hashCode());
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, 0);
    }

    static TreeMap<Integer, Long> anchors(Context c, String key) {
        TreeMap<Integer, Long> m = new TreeMap<>();
        String v = prefs(c).getString("pin_" + key, "");
        if (v == null || v.isEmpty()) return m;
        for (String part : v.split(",")) {
            int colon = part.indexOf(':');
            if (colon <= 0) continue;
            try {
                m.put(Integer.parseInt(part.substring(0, colon)), Long.parseLong(part.substring(colon + 1)));
            } catch (NumberFormatException ignored) {
            }
        }
        return m;
    }

    private static void save(Context c, String key, TreeMap<Integer, Long> m) {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<Integer, Long> e : m.entrySet()) {
            if (sb.length() > 0) sb.append(',');
            sb.append(e.getKey()).append(':').append(e.getValue());
        }
        if (sb.length() == 0) prefs(c).edit().remove("pin_" + key).apply();
        else prefs(c).edit().putString("pin_" + key, sb.toString()).apply();
    }

    /** Fixa o verso {@code idx} no tempo {@code t}; remove fixações que ficariam fora de ordem. */
    static void pin(Context c, String key, int idx, long t) {
        TreeMap<Integer, Long> m = anchors(c, key);
        m.put(idx, t);
        List<Integer> drop = new ArrayList<>();
        for (Map.Entry<Integer, Long> e : m.entrySet()) {
            int i = e.getKey();
            if ((i < idx && e.getValue() >= t) || (i > idx && e.getValue() <= t)) drop.add(i);
        }
        for (Integer i : drop) m.remove(i);
        save(c, key, m);
    }

    static boolean hasAnchors(Context c, String key) {
        return !anchors(c, key).isEmpty();
    }

    static void clear(Context c, String key) {
        prefs(c).edit().remove("pin_" + key).apply();
    }

    /** Gera uma letra "sincronizada" com tempos estimados; null se não der. */
    static Lyrics estimate(Context c, Lyrics src, long durMs, String key) {
        int n = src.lines.size();
        if (n == 0 || durMs <= 0) return null;

        // Peso de cada verso: quantidade de letras + uma pausa fixa entre versos.
        double[] w = new double[n];
        double[] pos = new double[n];
        double total = 0;
        for (int i = 0; i < n; i++) {
            String t = src.lines.get(i).text;
            int letters = 0;
            for (int k = 0; k < t.length(); k++) {
                if (Character.isLetterOrDigit(t.charAt(k))) letters++;
            }
            w[i] = Math.max(4, letters) + 8;
            pos[i] = total;
            total += w[i];
        }

        double margin = Math.max(4000, Math.min(20000, durMs * 0.07));
        double start = margin;
        double end = durMs - margin;
        if (end - start < n * 500.0) {
            start = 0;
            end = durMs;
        }

        // Pontos de controle (posição no texto -> tempo): início, versos fixados e fim.
        List<double[]> knots = new ArrayList<>();
        TreeMap<Integer, Long> pins = anchors(c, key);
        boolean firstPinned = false;
        for (Map.Entry<Integer, Long> e : pins.entrySet()) {
            int i = e.getKey();
            if (i < 0 || i >= n) continue;
            double t = e.getValue();
            if (!knots.isEmpty()) {
                double[] last = knots.get(knots.size() - 1);
                if (pos[i] <= last[0] || t <= last[1]) continue;
            }
            knots.add(new double[]{pos[i], t});
            firstPinned = true;
        }
        if (!firstPinned) {
            knots.add(new double[]{0, start});
        } else {
            double[] f = knots.get(0);
            if (f[0] > 0 && f[1] > start + 1000) knots.add(0, new double[]{0, start});
        }
        double[] last = knots.get(knots.size() - 1);
        if (total > last[0] && end > last[1] + 1000) knots.add(new double[]{total, end});

        double defRate = (end - start) / total;
        StringBuilder lrc = new StringBuilder();
        long prev = -1;
        for (int i = 0; i < n; i++) {
            double t = timeAt(pos[i], knots, defRate);
            long ms = Math.max(0, Math.min(durMs, Math.round(t)));
            if (ms <= prev) ms = prev + 1;
            prev = ms;
            lrc.append(String.format(Locale.ROOT, "[%02d:%02d.%03d]", ms / 60000, (ms / 1000) % 60, ms % 1000))
                    .append(src.lines.get(i).text).append('\n');
        }
        Lyrics out = Lyrics.parse(lrc.toString(), "estimado");
        return out != null && out.lines.size() == n ? out : null;
    }

    private static double timeAt(double p, List<double[]> k, double defRate) {
        if (k.size() == 1) return k.get(0)[1] + (p - k.get(0)[0]) * defRate;
        for (int s = 0; s < k.size() - 1; s++) {
            double[] a = k.get(s), b = k.get(s + 1);
            boolean firstSeg = s == 0 && p < a[0];
            boolean lastSeg = s == k.size() - 2 && p > b[0];
            if ((p >= a[0] && p <= b[0]) || firstSeg || lastSeg) {
                double rate = (b[1] - a[1]) / (b[0] - a[0]);
                return a[1] + (p - a[0]) * rate;
            }
        }
        return k.get(0)[1];
    }
}
