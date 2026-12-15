package com.exemplo.playermp3;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Busca de letras no LRCLIB com escolha mais rigorosa da versão: prefere a gravação
 * com a mesma duração (diferença de poucos segundos), o mesmo artista e o mesmo título,
 * para que a letra sincronizada acompanhe o áudio.
 */
public final class LyricsFetcher {

    private static final String API = "https://lrclib.net/api/search?";
    private static final double MAX_DIFF = 45.0;   // segundos; acima disso é outra gravação
    private static final double GOOD_DIFF = 3.0;   // já é um bom resultado, não precisa buscar mais

    private static final Pattern TRACK_NO = Pattern.compile("^\\s*\\d{1,3}\\s*[-._)]\\s*");
    private static final Pattern JUNK = Pattern.compile(
            "\\s*[\\(\\[][^\\)\\]]*(official|oficial|video|vídeo|clipe|clip|lyric|letra|audio|áudio|"
                    + "visualizer|hd|hq|4k|mv)[^\\)\\]]*[\\)\\]]", Pattern.CASE_INSENSITIVE);
    private static final Pattern FEAT = Pattern.compile(
            "\\s*[\\(\\[]?\\s*(feat\\.?|ft\\.?|featuring|part\\.?|participação)\\s+[^\\)\\]]*[\\)\\]]?",
            Pattern.CASE_INSENSITIVE);

    private LyricsFetcher() {
    }

    private static final class Best {
        String synced, plain;
        double syncedScore = Double.MAX_VALUE, plainScore = Double.MAX_VALUE, syncedDiff = Double.MAX_VALUE;
        final Set<Long> seen = new HashSet<>();
    }

    /** Devolve o texto LRC (sincronizado, se houver) ou null. */
    public static String fetch(Song s) {
        try {
            String artist = s.artist;
            boolean unknownArtist = artist == null || artist.trim().isEmpty()
                    || artist.toLowerCase(Locale.ROOT).contains("desconhecido")
                    || artist.toLowerCase(Locale.ROOT).contains("<unknown>");
            String title = cleanTitle(s.title != null ? s.title : "");
            if (title.isEmpty() && s.fileName != null) title = cleanTitle(stripExt(s.fileName));
            if (unknownArtist) {
                // "Artista - Música" no título ou no nome do arquivo
                String src = title.contains(" - ") ? title
                        : (s.fileName != null ? cleanTitle(stripExt(s.fileName)) : "");
                int dash = src.indexOf(" - ");
                if (dash > 0) {
                    artist = src.substring(0, dash).trim();
                    title = cleanTitle(src.substring(dash + 3));
                    unknownArtist = artist.isEmpty();
                }
            }
            if (title.isEmpty()) return null;

            double dur = s.durationMs > 0 ? s.durationMs / 1000.0 : 0;
            Best best = new Best();

            String q1 = API + "track_name=" + Net.enc(title)
                    + (unknownArtist ? "" : "&artist_name=" + Net.enc(artist));
            search(q1, title, unknownArtist ? null : artist, s.album, dur, best);

            if (best.synced == null || best.syncedDiff > GOOD_DIFF) {
                String q2 = API + "q=" + Net.enc(unknownArtist ? title : artist + " " + title);
                search(q2, title, unknownArtist ? null : artist, s.album, dur, best);
            }
            return best.synced != null ? best.synced : best.plain;
        } catch (Exception e) {
            return null;
        }
    }

    private static void search(String url, String title, String artist, String album, double dur, Best best) {
        String body;
        try {
            body = Net.get(url, 12000);
        } catch (Exception e) {
            return;
        }
        if (body == null) return;
        try {
            JSONArray arr = new JSONArray(body);
            String nTitle = norm(title);
            String nArtist = artist == null ? null : norm(artist);
            String nAlbum = album == null ? "" : norm(album);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (!best.seen.add(o.optLong("id", -1 - i))) continue;
                if (o.optBoolean("instrumental", false)) continue;

                String rTitle = norm(cleanTitle(o.optString("trackName", "")));
                String rArtist = norm(o.optString("artistName", ""));
                String rAlbum = norm(o.optString("albumName", ""));
                boolean titleOk = !rTitle.isEmpty() && !nTitle.isEmpty() && (rTitle.equals(nTitle)
                        || rTitle.contains(nTitle) || nTitle.contains(rTitle));
                if (!titleOk) continue; // outra música
                boolean artistOk = nArtist == null || nArtist.isEmpty() || (!rArtist.isEmpty()
                        && (rArtist.contains(nArtist) || nArtist.contains(rArtist)));

                double d = o.optDouble("duration", 0);
                double diff = (dur <= 0 || d <= 0) ? 5.0 : Math.abs(d - dur);
                // Letra sincronizada: duração parecida (dá para acertar com toque duplo).
                boolean syncedOk = artistOk ? diff <= MAX_DIFF : diff <= 3.0;
                // Letra simples: o tempo é estimado pelo app, a duração importa pouco.
                boolean plainOk = artistOk || diff <= 15.0;

                double score = diff
                        + (artistOk ? 0 : 20)
                        + (rTitle.equals(nTitle) ? 0 : 2)
                        + (!nAlbum.isEmpty() && nAlbum.equals(rAlbum) ? -0.5 : 0);

                String synced = o.isNull("syncedLyrics") ? null : o.optString("syncedLyrics", null);
                String plain = o.isNull("plainLyrics") ? null : o.optString("plainLyrics", null);
                if (syncedOk && synced != null && !synced.trim().isEmpty() && score < best.syncedScore) {
                    best.syncedScore = score;
                    best.syncedDiff = diff;
                    best.synced = synced;
                }
                if (plainOk && plain != null && !plain.trim().isEmpty() && score < best.plainScore) {
                    best.plainScore = score;
                    best.plain = plain;
                }
            }
        } catch (Exception ignored) {
        }
    }

    static String cleanTitle(String t) {
        String s = TRACK_NO.matcher(t).replaceFirst("");
        s = JUNK.matcher(s).replaceAll("");
        Matcher m = FEAT.matcher(s);
        s = m.replaceAll("");
        s = s.replace('_', ' ').replaceAll("\\s+", " ").trim();
        return s;
    }

    private static String stripExt(String n) {
        int dot = n.lastIndexOf('.');
        return dot > 0 ? n.substring(0, dot) : n;
    }

    /** Normaliza mantendo letras de qualquer alfabeto (japonês, coreano, etc.). */
    private static String norm(String s) {
        if (s == null) return "";
        String n = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        n = n.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
        return n.isEmpty() ? "" : " " + n + " ";
    }
}
