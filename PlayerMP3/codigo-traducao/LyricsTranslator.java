package com.exemplo.playermp3;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Tradução das letras: escolhe o idioma, traduz pela internet e guarda em cache
 * para que a tradução continue disponível sem conexão.
 */
public final class LyricsTranslator {

    static final String[] CODES = {"", "pt", "en", "es", "fr", "it", "de", "ja", "ko", "zh-CN"};
    static final String[] NAMES = {"Desligada", "Português", "Inglês", "Espanhol", "Francês",
            "Italiano", "Alemão", "Japonês", "Coreano", "Chinês"};

    private static final String PREFS = "lyrics";
    private static final String KEY_LANG = "trans_lang";
    private static final int TIMEOUT = 15000;
    private static final String UA = "Mozilla/5.0 (Linux; Android) PlayerMP3/1.0";

    static final ExecutorService EXEC = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "lyrics-translate");
        t.setDaemon(true);
        return t;
    });

    private LyricsTranslator() {
    }

    // ---------------------------------------------------------------- preferências

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, 0);
    }

    /** Idioma de destino escolhido, ou "" quando a tradução está desligada. */
    public static String target(Context c) {
        String v = prefs(c).getString(KEY_LANG, "");
        return v == null ? "" : v;
    }

    public static void setTarget(Context c, String lang) {
        prefs(c).edit().putString(KEY_LANG, lang == null ? "" : lang).apply();
    }

    static String nameOf(String code) {
        for (int i = 0; i < CODES.length; i++) {
            if (CODES[i].equals(code)) return NAMES[i];
        }
        return code;
    }

    // ---------------------------------------------------------------- menu

    /** Chamado pelo menu da letra (segurar sobre a letra) para incluir a opção de tradução. */
    public static void addMenuItem(final Activity a, List<String> labels, List<Runnable> acts) {
        labels.add("Tradução da letra: " + nameOf(target(a)));
        acts.add(() -> showDialog(a));
        final LyricsView pinned = LyricsView.withPins(a);
        if (pinned != null) {
            labels.add("Apagar versos fixados desta letra");
            acts.add(pinned::clearPins);
        }
        labels.add("Como sincronizar a letra");
        acts.add(() -> new AlertDialog.Builder(a, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Sincronizar a letra")
                .setMessage("Se a letra estiver adiantada ou atrasada, toque duas vezes no verso que "
                        + "está sendo cantado agora. A letra se ajusta na hora e o ajuste fica salvo "
                        + "para esta música.\n\nLetras sem marcação de tempo (\"Tempo estimado\") "
                        + "correm sozinhas, num ritmo calculado pela duração da música. Para deixar "
                        + "exato, toque duas vezes em alguns versos no momento em que são cantados "
                        + "(por exemplo, um no começo, um no meio e um no fim).\n\nSe a letra for "
                        + "de outra versão da música, use \"Buscar de novo na internet\".")
                .setPositiveButton("OK", null)
                .show());
    }

    static void showDialog(final Activity a) {
        String cur = target(a);
        int checked = 0;
        for (int i = 0; i < CODES.length; i++) {
            if (CODES[i].equals(cur)) checked = i;
        }
        new AlertDialog.Builder(a, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Traduzir a letra para")
                .setSingleChoiceItems(NAMES, checked, (DialogInterface d, int which) -> {
                    setTarget(a, CODES[which]);
                    d.dismiss();
                    LyricsView.refreshAllTranslations();
                })
                .setNegativeButton("Cancelar", null)
                .show();
    }

    // ---------------------------------------------------------------- tradução

    /**
     * Traduz as linhas da letra (bloqueante; use fora da thread principal).
     * Devolve um vetor do mesmo tamanho de {@code l.lines}; a posição fica nula quando
     * a linha não tem tradução (vazia, só símbolos ou já no idioma escolhido).
     */
    static String[] translate(Context c, Lyrics l, String lang) throws IOException {
        int n = l.lines.size();
        String[] texts = new String[n];
        StringBuilder all = new StringBuilder(lang).append('\u0001');
        for (int i = 0; i < n; i++) {
            String t = l.lines.get(i).text;
            texts[i] = t == null ? "" : t.trim();
            all.append(texts[i]).append('\n');
        }

        File cache = new File(cacheDir(c), sha1(all.toString()) + ".txt");
        String[] cached = readCache(cache, n);
        if (cached != null) return cached;

        LinkedHashSet<String> unique = new LinkedHashSet<>();
        for (String t : texts) {
            if (hasLetters(t)) unique.add(t);
        }
        List<String> src = new ArrayList<>(unique);
        Map<String, String> map;
        try {
            map = translateAll(src, lang, true);
        } catch (IOException e) {
            map = translateAll(src, lang, false); // serviço alternativo
        }

        String[] out = new String[n];
        for (int i = 0; i < n; i++) {
            String tr = map.get(texts[i]);
            if (tr == null) continue;
            tr = tr.trim();
            if (tr.isEmpty() || same(tr, texts[i])) continue;
            out[i] = tr;
        }
        writeCache(cache, out);
        return out;
    }

    private static Map<String, String> translateAll(List<String> src, String lang, boolean google)
            throws IOException {
        Map<String, String> map = new HashMap<>();
        int maxChars = google ? 1500 : 450;
        List<String> batch = new ArrayList<>();
        int size = 0;
        for (String s : src) {
            if (!batch.isEmpty() && size + s.length() + 1 > maxChars) {
                translateBatch(batch, lang, google, map);
                batch.clear();
                size = 0;
            }
            batch.add(s);
            size += s.length() + 1;
        }
        if (!batch.isEmpty()) translateBatch(batch, lang, google, map);
        return map;
    }

    private static void translateBatch(List<String> batch, String lang, boolean google,
                                       Map<String, String> map) throws IOException {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < batch.size(); i++) {
            if (i > 0) sb.append('\n');
            sb.append(batch.get(i));
        }
        String joined = request(sb.toString(), lang, google);
        String[] parts = joined.split("\n", -1);
        List<String> clean = new ArrayList<>();
        for (String p : parts) {
            if (!p.trim().isEmpty()) clean.add(p.trim());
        }
        if (clean.size() == batch.size()) {
            for (int i = 0; i < batch.size(); i++) map.put(batch.get(i), clean.get(i));
            return;
        }
        // O serviço juntou ou quebrou linhas: traduz uma a uma.
        for (String s : batch) {
            map.put(s, request(s, lang, google).replace('\n', ' ').trim());
        }
    }

    private static String request(String text, String lang, boolean google) throws IOException {
        try {
            if (google) {
                String url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl="
                        + enc(lang) + "&dt=t&q=" + enc(text);
                JSONArray root = new JSONArray(get(url));
                JSONArray segs = root.getJSONArray(0);
                StringBuilder out = new StringBuilder();
                for (int i = 0; i < segs.length(); i++) {
                    JSONArray seg = segs.optJSONArray(i);
                    if (seg != null && !seg.isNull(0)) out.append(seg.optString(0, ""));
                }
                return out.toString();
            } else {
                String url = "https://api.mymemory.translated.net/get?q=" + enc(text)
                        + "&langpair=" + enc("Autodetect|" + lang);
                JSONObject o = new JSONObject(get(url));
                String status = o.optString("responseStatus", "");
                String t = o.getJSONObject("responseData").optString("translatedText", "");
                if (!"200".equals(status) || t.startsWith("MYMEMORY WARNING")) {
                    throw new IOException("Limite do serviço de tradução");
                }
                return unescape(t);
            }
        } catch (IOException e) {
            throw e;
        } catch (Exception e) {
            throw new IOException("Resposta inválida do tradutor", e);
        }
    }

    // ---------------------------------------------------------------- utilidades

    private static String get(String url) throws IOException {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        try {
            con.setConnectTimeout(TIMEOUT);
            con.setReadTimeout(TIMEOUT);
            con.setInstanceFollowRedirects(false);
            con.setRequestProperty("User-Agent", UA);
            int code = con.getResponseCode();
            if (code != 200) throw new IOException("HTTP " + code);
            InputStream in = con.getInputStream();
            try {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int r;
                while ((r = in.read(buf)) > 0) {
                    out.write(buf, 0, r);
                    if (out.size() > 2 * 1024 * 1024) throw new IOException("Resposta grande demais");
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } finally {
                in.close();
            }
        } finally {
            con.disconnect();
        }
    }

    private static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean hasLetters(String s) {
        for (int i = 0; i < s.length(); i++) {
            if (Character.isLetter(s.charAt(i))) return true;
        }
        return false;
    }

    private static boolean same(String a, String b) {
        return simplify(a).equals(simplify(b));
    }

    private static String simplify(String s) {
        return s.toLowerCase(Locale.ROOT).replaceAll("[\\p{P}\\s]+", "");
    }

    private static String unescape(String s) {
        return s.replace("&#39;", "'").replace("&quot;", "\"").replace("&lt;", "<")
                .replace("&gt;", ">").replace("&amp;", "&");
    }

    private static File cacheDir(Context c) {
        File d = new File(c.getFilesDir(), "lyrics-trans");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static String sha1(String s) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : h) sb.append(String.format(Locale.ROOT, "%02x", b & 255));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(s.hashCode());
        }
    }

    private static String[] readCache(File f, int n) {
        if (!f.exists()) return null;
        try {
            InputStream in = new FileInputStream(f);
            try {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int r;
                while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
                String[] parts = new String(out.toByteArray(), StandardCharsets.UTF_8).split("\n", -1);
                if (parts.length < n) return null;
                String[] res = new String[n];
                for (int i = 0; i < n; i++) res[i] = parts[i].isEmpty() ? null : parts[i];
                return res;
            } finally {
                in.close();
            }
        } catch (IOException e) {
            return null;
        }
    }

    private static void writeCache(File f, String[] lines) {
        StringBuilder sb = new StringBuilder();
        for (String s : lines) {
            sb.append(s == null ? "" : s.replace('\n', ' ')).append('\n');
        }
        try {
            FileOutputStream out = new FileOutputStream(f);
            try {
                out.write(sb.toString().getBytes(StandardCharsets.UTF_8));
            } finally {
                out.close();
            }
        } catch (IOException ignored) {
        }
    }
}
