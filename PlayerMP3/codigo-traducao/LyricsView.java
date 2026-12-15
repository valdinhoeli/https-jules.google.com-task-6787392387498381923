package com.exemplo.playermp3;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Looper;
import android.os.SystemClock;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.View;
import android.widget.Toast;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** Mostra a letra sincronizada (karaokê) e, se ativada, a tradução abaixo de cada linha. */
public class LyricsView extends View {

    private static final List<WeakReference<LyricsView>> ALL = new ArrayList<>();
    private static long lastErrorToast;

    int align;
    float fadeEdge = -1f;
    int normalColor = 0xCCFFFFFF;
    int highlightColor = 0xFFFFD54F;
    int shadowColor = 0x99000000;

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint hiPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint trPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final GestureDetector gestures;

    private Lyrics lyrics;          // letra exibida (pode ter tempos estimados)
    private Lyrics source;          // letra como veio do arquivo/internet
    private boolean estimated;      // tempos calculados pelo app
    private String estKey;
    private long estDuration = -1;
    private String message = "";
    private String[] trans;
    private boolean translating;
    private int transRequest;

    private final List<List<String>> rows = new ArrayList<>();
    private final List<List<String>> trRows = new ArrayList<>();
    private final List<Float> lineTop = new ArrayList<>();
    private final List<Float> lineH = new ArrayList<>();
    private float rowH, trRowH, gap, totalH;
    private int wrappedWidth = -1;

    private float scroll = Float.NaN;
    private float userScroll;
    private long userScrollUntil;
    private long position, positionAt;
    private boolean playing;

    public LyricsView(Context c) {
        super(c);
        setTextSizePx(c.getResources().getDisplayMetrics().scaledDensity * 17f);
        paint.setTextAlign(Paint.Align.LEFT);
        hiPaint.setTypeface(Typeface.DEFAULT_BOLD);
        trPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.ITALIC));
        gestures = new GestureDetector(c, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onDown(MotionEvent e) {
                return true;
            }

            @Override
            public boolean onSingleTapConfirmed(MotionEvent e) {
                performClick();
                return true;
            }

            @Override
            public boolean onDoubleTap(MotionEvent e) {
                syncToLineAt(e.getY());
                return true;
            }

            @Override
            public void onLongPress(MotionEvent e) {
                performLongClick();
            }

            @Override
            public boolean onScroll(MotionEvent a, MotionEvent b, float dx, float dy) {
                if (Math.abs(dy) < Math.abs(dx)) return false;
                getParent().requestDisallowInterceptTouchEvent(true);
                userScroll += dy;
                userScrollUntil = SystemClock.uptimeMillis() + 2500;
                invalidate();
                return true;
            }
        });
        synchronized (ALL) {
            for (Iterator<WeakReference<LyricsView>> it = ALL.iterator(); it.hasNext(); ) {
                if (it.next().get() == null) it.remove();
            }
            ALL.add(new WeakReference<>(this));
        }
    }

    /** Recarrega a tradução de todas as letras visíveis (após trocar o idioma). */
    public static void refreshAllTranslations() {
        List<LyricsView> views = new ArrayList<>();
        synchronized (ALL) {
            for (WeakReference<LyricsView> r : ALL) {
                LyricsView v = r.get();
                if (v != null) views.add(v);
            }
        }
        for (LyricsView v : views) v.requestTranslation();
    }

    public void setTextSizePx(float px) {
        paint.setTextSize(px);
        hiPaint.setTextSize(px);
        trPaint.setTextSize(px * 0.78f);
        wrappedWidth = -1;
        invalidate();
    }

    public void setColors(int normal, int highlight, int shadow) {
        normalColor = normal;
        highlightColor = highlight;
        shadowColor = shadow;
        invalidate();
    }

    public void setLyrics(Lyrics l, String emptyMessage) {
        source = (l == null || l.isEmpty()) ? null : l;
        lyrics = source;
        estimated = false;
        estKey = null;
        estDuration = -1;
        message = emptyMessage == null ? "" : emptyMessage;
        wrappedWidth = -1;
        scroll = Float.NaN;
        userScroll = 0f;
        requestTranslation();
        invalidate();
    }

    public boolean hasLyrics() {
        return lyrics != null;
    }

    public void setPosition(long ms, boolean isPlaying) {
        position = ms;
        positionAt = SystemClock.uptimeMillis();
        playing = isPlaying;
        invalidate();
    }

    // ---------------------------------------------------------------- tempos estimados

    private long durationMs() {
        PlayerActivity a = findPlayer(getContext());
        return a == null ? 0 : a.lyricsDurationMs();
    }

    /** Letra sem tempos: calcula os tempos para o karaokê correr junto com a música. */
    private void ensureEstimate() {
        if (source == null || source.synced) return;
        long d = durationMs();
        if (d <= 0 || Math.abs(d - estDuration) < 1000) return;
        rebuildEstimate(d);
    }

    private void rebuildEstimate(long d) {
        if (estKey == null) estKey = LyricsTiming.key(source);
        Lyrics e = LyricsTiming.estimate(getContext(), source, d, estKey);
        estDuration = d;
        if (e != null) {
            lyrics = e;
            estimated = true;
            wrappedWidth = -1;
        }
    }

    /** Para o menu: a letra estimada visível que tem versos fixados, ou null. */
    static LyricsView withPins(Context c) {
        synchronized (ALL) {
            for (WeakReference<LyricsView> r : ALL) {
                LyricsView v = r.get();
                if (v != null && v.estimated && v.estKey != null && LyricsTiming.hasAnchors(c, v.estKey)) return v;
            }
        }
        return null;
    }

    void clearPins() {
        if (estKey == null) return;
        LyricsTiming.clear(getContext(), estKey);
        if (estDuration > 0) rebuildEstimate(estDuration);
        invalidate();
    }

    // ---------------------------------------------------------------- sincronia

    /** Toque duplo num verso: esse verso passa a ser o que está tocando agora. */
    private void syncToLineAt(float y) {
        if (lyrics == null) return;
        if (!lyrics.synced) {
            Toast.makeText(getContext(),
                    "A música ainda está carregando. Tente de novo em instantes.",
                    Toast.LENGTH_SHORT).show();
            return;
        }
        if (wrappedWidth != getWidth() || Float.isNaN(scroll)) return;
        int hit = -1;
        for (int i = 0; i < lineTop.size(); i++) {
            float top = lineTop.get(i) - scroll - gap / 2f;
            if (y >= top && y < top + lineH.get(i) + gap) {
                hit = i;
                break;
            }
        }
        if (hit < 0) return;
        if (estimated) {
            // Fixa este verso no tempo atual; os outros se reorganizam em volta dele.
            long t = now();
            LyricsTiming.pin(getContext(), estKey, hit, t);
            rebuildEstimate(estDuration);
            userScroll = 0f;
            userScrollUntil = 0;
            Toast.makeText(getContext(), "Verso fixado em " + (t / 60000) + ":"
                    + String.format(java.util.Locale.ROOT, "%02d", (t / 1000) % 60)
                    + ". Fixe outros versos para acertar mais.", Toast.LENGTH_SHORT).show();
            invalidate();
            return;
        }
        long delta = lyrics.lines.get(hit).time + 30 - now();
        if (Math.abs(delta) < 100) return;
        PlayerActivity a = findPlayer(getContext());
        if (a == null) return;
        position += delta;          // resposta imediata, antes do próximo ciclo do player
        userScroll = 0f;
        userScrollUntil = 0;
        a.syncLyricsBy(delta);      // salva o ajuste para esta música
        invalidate();
    }

    private static PlayerActivity findPlayer(Context c) {
        while (c instanceof ContextWrapper) {
            if (c instanceof PlayerActivity) return (PlayerActivity) c;
            if (c instanceof Activity) return null;
            c = ((ContextWrapper) c).getBaseContext();
        }
        return null;
    }

    // ---------------------------------------------------------------- tradução

    void requestTranslation() {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            post(this::requestTranslation);
            return;
        }
        final int req = ++transRequest;
        final Lyrics l = source;
        final Context app = getContext().getApplicationContext();
        final String lang = LyricsTranslator.target(app);
        trans = null;
        translating = false;
        wrappedWidth = -1;
        invalidate();
        if (l == null || lang.isEmpty()) return;
        translating = true;
        LyricsTranslator.EXEC.execute(() -> {
            String[] res = null;
            boolean failed = false;
            try {
                res = LyricsTranslator.translate(app, l, lang);
            } catch (Exception e) {
                failed = true;
            }
            final String[] result = res;
            final boolean error = failed;
            post(() -> {
                if (req != transRequest) return;
                translating = false;
                trans = result;
                wrappedWidth = -1;
                invalidate();
                long now = SystemClock.uptimeMillis();
                if (error && now - lastErrorToast > 15000) {
                    lastErrorToast = now;
                    Toast.makeText(getContext(),
                            "Não foi possível traduzir a letra. Verifique a internet.",
                            Toast.LENGTH_SHORT).show();
                }
            });
        });
    }

    // ---------------------------------------------------------------- desenho

    private long now() {
        return playing ? position + (SystemClock.uptimeMillis() - positionAt) : position;
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        return gestures.onTouchEvent(e) || super.onTouchEvent(e);
    }

    @Override
    public boolean performClick() {
        return super.performClick();
    }

    private static List<String> breakLines(String text, Paint p, int avail) {
        List<String> r = new ArrayList<>();
        int start = 0;
        while (start < text.length()) {
            int n = p.breakText(text, start, text.length(), true, avail, null);
            if (n <= 0) n = 1;
            int end = start + n;
            if (end < text.length()) {
                int sp = text.lastIndexOf(' ', end);
                if (sp > start) end = sp + 1;
            }
            r.add(text.substring(start, end).trim());
            start = end;
        }
        return r;
    }

    private void wrap(int width) {
        rows.clear();
        trRows.clear();
        lineTop.clear();
        lineH.clear();
        rowH = paint.getTextSize() * 1.35f;
        trRowH = trPaint.getTextSize() * 1.3f;
        gap = paint.getTextSize() * 0.75f;
        float y = 0f;
        int avail = Math.max(1, width - getPaddingLeft() - getPaddingRight());
        String[] tr = trans;
        for (int i = 0; i < lyrics.lines.size(); i++) {
            Lyrics.Line line = lyrics.lines.get(i);
            String text = line.text.isEmpty() ? "♪" : line.text;
            List<String> r = breakLines(text, hiPaint, avail);
            List<String> t = (tr != null && i < tr.length && tr[i] != null)
                    ? breakLines(tr[i], trPaint, avail) : new ArrayList<String>();
            float h = r.size() * rowH + t.size() * trRowH;
            rows.add(r);
            trRows.add(t);
            lineTop.add(y);
            lineH.add(h);
            y += h + gap;
        }
        totalH = y;
        wrappedWidth = width;
    }

    private float xFor(int w, float textW) {
        if (align < 0) return getPaddingLeft();
        if (align > 0) return w - getPaddingRight() - textW;
        return (w - textW) / 2f;
    }

    @Override
    protected void onDraw(Canvas c) {
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;
        paint.setShadowLayer(3f, 1f, 1f, shadowColor);

        if (lyrics == null) {
            paint.setColor(normalColor);
            paint.setTextAlign(Paint.Align.CENTER);
            String[] msg = message.split("\n");
            float y = h / 2f - (msg.length - 1) * rowHeight() / 2f;
            for (String m : msg) {
                c.drawText(m, w / 2f, y, paint);
                y += rowHeight();
            }
            paint.setTextAlign(Paint.Align.LEFT);
            return;
        }

        ensureEstimate();
        if (wrappedWidth != w) wrap(w);

        long t = now();
        int cur = lyrics.synced ? lyrics.indexAt(t) : -1;
        float target;
        if (cur >= 0) {
            target = lineTop.get(cur) + lineH.get(cur) / 2f - h * 0.42f;
        } else if (lyrics.synced) {
            target = -h * 0.42f + rowH / 2f;
        } else {
            target = -rowH;
        }
        if (SystemClock.uptimeMillis() > userScrollUntil) {
            userScroll *= 0.85f;
            if (Math.abs(userScroll) < 1f) userScroll = 0f;
        }
        target += userScroll;
        if (!lyrics.synced) {
            target = Math.max(-h * 0.3f, Math.min(target, totalH - h * 0.6f));
        }
        if (Float.isNaN(scroll)) scroll = target;
        scroll += (target - scroll) * 0.18f;
        boolean animating = Math.abs(target - scroll) > 0.5f || userScroll != 0f;
        if (!animating) scroll = target;

        float edge = fadeEdge >= 0f ? fadeEdge : h * 0.18f;
        Paint.FontMetrics fm = paint.getFontMetrics();
        Paint.FontMetrics tfm = trPaint.getFontMetrics();

        for (int i = 0; i < rows.size(); i++) {
            float top = lineTop.get(i) - scroll;
            if (top + lineH.get(i) < 0f || top > h) continue;
            List<String> r = rows.get(i);
            boolean isCur = i == cur;
            float progress = isCur ? lineProgress(i, t) : 0f;
            Paint p = isCur ? hiPaint : paint;

            float[] rowW = new float[r.size()];
            float lineW = 0f;
            for (int k = 0; k < r.size(); k++) {
                rowW[k] = p.measureText(r.get(k));
                lineW += rowW[k];
            }
            float filled = progress * lineW;

            float rowTop = top;
            for (int k = 0; k < r.size(); k++) {
                float baseline = rowTop + (rowH - (fm.descent - fm.ascent)) / 2f - fm.ascent;
                float x = xFor(w, rowW[k]);
                float a = fade(rowTop + rowH / 2f, h, edge);
                if (!isCur && lyrics.synced) a *= 0.75f;
                p.setColor(withAlpha(normalColor, a));
                p.setShadowLayer(3f, 1f, 1f, withAlpha(shadowColor, a));
                c.drawText(r.get(k), x, baseline, p);
                if (isCur && filled > 0f) {
                    float fw = Math.min(rowW[k], filled);
                    filled -= fw;
                    c.save();
                    c.clipRect(x - 2f, rowTop, x + fw, rowTop + rowH);
                    hiPaint.setColor(withAlpha(highlightColor, a));
                    hiPaint.setShadowLayer(10f, 0f, 0f, withAlpha(highlightColor, 0.7f * a));
                    c.drawText(r.get(k), x, baseline, hiPaint);
                    c.restore();
                    hiPaint.setShadowLayer(3f, 1f, 1f, shadowColor);
                }
                rowTop += rowH;
            }

            // Tradução, logo abaixo da linha original.
            List<String> tr = trRows.get(i);
            for (int k = 0; k < tr.size(); k++) {
                String s = tr.get(k);
                float baseline = rowTop + (trRowH - (tfm.descent - tfm.ascent)) / 2f - tfm.ascent;
                float x = xFor(w, trPaint.measureText(s));
                float a = fade(rowTop + trRowH / 2f, h, edge);
                int color;
                if (isCur) {
                    color = withAlpha(highlightColor, a * 0.85f);
                } else {
                    color = withAlpha(normalColor, a * (lyrics.synced ? 0.55f : 0.7f));
                }
                trPaint.setColor(color);
                trPaint.setShadowLayer(3f, 1f, 1f, withAlpha(shadowColor, a));
                c.drawText(s, x, baseline, trPaint);
                rowTop += trRowH;
            }
        }

        if (translating) {
            trPaint.setColor(withAlpha(normalColor, 0.8f));
            trPaint.setShadowLayer(3f, 1f, 1f, shadowColor);
            String s = "Traduzindo…";
            c.drawText(s, (w - trPaint.measureText(s)) / 2f, getPaddingTop() - tfm.ascent + 4f, trPaint);
        }

        if (estimated || !lyrics.synced) {
            String s = estimated
                    ? "Tempo estimado · toque 2x no verso cantado para acertar"
                    : "Letra sem marcação de tempo";
            if (trPaint.measureText(s) > w - 8) s = estimated ? "Tempo estimado · toque 2x p/ acertar" : "Letra sem tempo";
            trPaint.setColor(withAlpha(normalColor, 0.7f));
            trPaint.setShadowLayer(3f, 1f, 1f, shadowColor);
            c.drawText(s, (w - trPaint.measureText(s)) / 2f, h - getPaddingBottom() - tfm.descent - 4f, trPaint);
        }

        if (animating || (playing && cur >= 0)) postInvalidateOnAnimation();
    }

    private static float fade(float cy, int h, float edge) {
        return Math.max(0f, Math.min(1f, Math.min(cy, h - cy) / Math.max(1f, edge)));
    }

    private float rowHeight() {
        return paint.getTextSize() * 1.35f;
    }

    private float lineProgress(int i, long t) {
        Lyrics.Line line = lyrics.lines.get(i);
        long next = i + 1 < lyrics.lines.size() ? lyrics.lines.get(i + 1).time : line.time + 5000;
        if (!line.words.isEmpty()) {
            float total = 0f, done = 0f;
            for (Lyrics.Word wd : line.words) total += hiPaint.measureText(wd.text);
            for (int k = 0; k < line.words.size(); k++) {
                Lyrics.Word wd = line.words.get(k);
                long end = k + 1 < line.words.size() ? line.words.get(k + 1).time : next;
                float ww = hiPaint.measureText(wd.text);
                if (t >= end) {
                    done += ww;
                } else {
                    if (t >= wd.time) done += (t - wd.time) * ww / Math.max(1L, end - wd.time);
                    break;
                }
            }
            return total > 0f ? Math.min(1f, done / total) : 1f;
        }
        long dur = next - line.time;
        long spoken = Math.max(1200L, line.text.length() * 110L);
        if (dur > 2 * spoken) dur = spoken;
        if (dur <= 0) return 1f;
        return Math.max(0f, Math.min(1f, (float) (t - line.time) / dur));
    }

    private static int withAlpha(int color, float a) {
        int alpha = Math.round(((color >>> 24) & 255) * a);
        return (alpha << 24) | (color & 0xFFFFFF);
    }
}
