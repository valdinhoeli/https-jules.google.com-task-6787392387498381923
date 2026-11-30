package com.iptv.player4k.qa

import android.content.Context
import android.content.ContextWrapper
import android.content.SharedPreferences
import com.iptv.player4k.data.Channel
import com.iptv.player4k.data.ContentKind
import com.iptv.player4k.data.Kids
import com.iptv.player4k.data.Library
import com.iptv.player4k.data.VodItem
import com.iptv.player4k.security.AgeRating
import com.iptv.player4k.security.ParentalRules
import com.iptv.player4k.security.Pin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.net.URL
import java.net.URLClassLoader

/**
 * QA — Dra. Helena (auditoria de controle dos pais, perfis e senhas).
 *
 * Matriz combinatória: perfil (Principal/criado/KIDS) × PIN (não/sim/sim+desbloqueado) × faixa etária
 * (nenhuma,10,12,14,16,18) × bloqueio de adultos (sim/não) × "sem classificação" (sim/não) × grupos
 * bloqueados (sim/não) × classificação do título (L,10,12,14,16,18,nenhuma,"[16]" no nome) × adulto
 * (não, "Adultos +18", "XXX", "Hot", "+18" no nome) × tipo (ao vivo/filme) × momento (lista/play).
 *
 * As regras REAIS (ParentalPolicy.rules com PlaylistStore) são obtidas num "sandbox": um class loader
 * que carrega as classes do app com um org.json mínimo e um android.os.SystemClock controlável (os do
 * android.jar de teste só lançam "not mocked"). O resultado esperado sai das regras de negócio
 * (README/CONTEXTO), e é comparado com o que o app faz em cada ponto (listas = isBlocked(age, grupo);
 * play de filme = isBlockedAtPlay(age ?: fromTitle(nome), grupo); play de canal ao vivo = sem
 * verificação, só a lista — PlayerActivity.playCurrent).
 */
class HelenaParentalTest {

    // ------------------------------------------------------------------ dublês Android

    class FakePrefs : SharedPreferences {
        val data = LinkedHashMap<String, Any?>()
        override fun getAll(): MutableMap<String, *> = LinkedHashMap(data)
        override fun getString(key: String?, defValue: String?): String? = data[key] as? String ?: defValue
        @Suppress("UNCHECKED_CAST")
        override fun getStringSet(key: String?, defValues: MutableSet<String>?): MutableSet<String>? =
            (data[key] as? Set<String>)?.toMutableSet() ?: defValues
        override fun getInt(key: String?, defValue: Int): Int = data[key] as? Int ?: defValue
        override fun getLong(key: String?, defValue: Long): Long = data[key] as? Long ?: defValue
        override fun getFloat(key: String?, defValue: Float): Float = data[key] as? Float ?: defValue
        override fun getBoolean(key: String?, defValue: Boolean): Boolean = data[key] as? Boolean ?: defValue
        override fun contains(key: String?): Boolean = data.containsKey(key)
        override fun registerOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener?) = Unit
        override fun unregisterOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener?) = Unit
        override fun edit(): SharedPreferences.Editor = Ed()

        inner class Ed : SharedPreferences.Editor {
            private val puts = LinkedHashMap<String, Any?>()
            private val removes = HashSet<String>()
            private var clear = false
            override fun putString(key: String?, value: String?) = apply { puts[key!!] = value }
            override fun putStringSet(key: String?, values: MutableSet<String>?) = apply { puts[key!!] = values?.toSet() }
            override fun putInt(key: String?, value: Int) = apply { puts[key!!] = value }
            override fun putLong(key: String?, value: Long) = apply { puts[key!!] = value }
            override fun putFloat(key: String?, value: Float) = apply { puts[key!!] = value }
            override fun putBoolean(key: String?, value: Boolean) = apply { puts[key!!] = value }
            override fun remove(key: String?) = apply { removes += key!! }
            override fun clear() = apply { clear = true }
            override fun commit(): Boolean { apply(); return true }
            override fun apply() {
                if (clear) data.clear()
                removes.forEach { data.remove(it) }
                puts.forEach { (k, v) -> if (v == null) data.remove(k) else data[k] = v }
            }
        }
    }

    class FakeContext(private val prefs: FakePrefs) : ContextWrapper(null) {
        private val others = HashMap<String, FakePrefs>()
        override fun getApplicationContext(): Context = this
        override fun getSharedPreferences(name: String?, mode: Int): SharedPreferences =
            if (name == "iptv_store") prefs else others.getOrPut(name.orEmpty()) { FakePrefs() }
    }

    // ------------------------------------------------------------------ sandbox (classes reais do app)

    class Sandbox(private val loader: ClassLoader) {
        private val storeCls = loader.loadClass("com.iptv.player4k.data.PlaylistStore")
        private val policyCls = loader.loadClass("com.iptv.player4k.security.ParentalPolicy")
        private val sessionCls = loader.loadClass("com.iptv.player4k.security.ParentalSession")
        private val clockCls = loader.loadClass("android.os.SystemClock")

        var clock: Long
            get() = clockCls.getField("now").getLong(null)
            set(v) = clockCls.getField("now").setLong(null, v)

        fun store(prefs: FakePrefs): Any = storeCls.getConstructor(Context::class.java).newInstance(FakeContext(prefs))

        fun call(target: Any, name: String, vararg args: Any?): Any? {
            val m = target.javaClass.methods.first { it.name == name && it.parameterCount == args.size }
            return try { m.invoke(target, *args) } catch (e: java.lang.reflect.InvocationTargetException) { throw e.targetException }
        }

        fun rules(store: Any, playlistId: String): ParentalRules {
            val inst = policyCls.getField("INSTANCE").get(null)
            val r = policyCls.getMethod("rules", storeCls, String::class.java).invoke(inst, store, playlistId)
            val c = r.javaClass
            @Suppress("UNCHECKED_CAST")
            return ParentalRules(
                c.getMethod("getEnabled").invoke(r) as Boolean,
                c.getMethod("getMaxAge").invoke(r) as Int,
                c.getMethod("getAutoLockAdult").invoke(r) as Boolean,
                c.getMethod("getLockedGroups").invoke(r) as Set<String>,
                c.getMethod("getBlockUnrated").invoke(r) as Boolean,
            )
        }

        fun unlock(on: Boolean) {
            val inst = sessionCls.getField("INSTANCE").get(null)
            if (on) sessionCls.getMethod("unlock", Int::class.javaPrimitiveType).invoke(inst, 30)
            else sessionCls.getMethod("lock").invoke(inst)
        }
    }

    private class ChildFirst(urls: Array<URL>, parent: ClassLoader) : URLClassLoader(urls, parent) {
        override fun loadClass(name: String, resolve: Boolean): Class<*> = synchronized(this) {
            val c = findLoadedClass(name) ?: run {
                val mine = (name.startsWith("com.iptv.player4k.") && !name.startsWith("com.iptv.player4k.qa.")) ||
                    name.startsWith("org.json.") || name == "android.os.SystemClock"
                if (mine) try { findClass(name) } catch (e: ClassNotFoundException) { super.loadClass(name, false) }
                else super.loadClass(name, false)
            }
            if (resolve) resolveClass(c)
            c
        }
    }

    companion object {
        const val PL = "pl1"
        val PIN_HASH: String by lazy { Pin.hash("1234") }

        private val SOURCES = mapOf(
            "android/os/SystemClock.java" to """
                package android.os;
                public final class SystemClock {
                  public static long now = 10_000_000L;
                  public static long elapsedRealtime() { return now; }
                  public static long uptimeMillis() { return now; }
                }
            """,
            "org/json/JSONException.java" to """
                package org.json;
                public class JSONException extends RuntimeException { public JSONException(String m) { super(m); } }
            """,
            "org/json/JsonP.java" to """
                package org.json;
                import java.util.*;
                class JsonP {
                  final String s; int i = 0;
                  JsonP(String s) { this.s = s; }
                  void ws() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }
                  Object value() {
                    ws(); if (i >= s.length()) throw new JSONException("fim");
                    char c = s.charAt(i);
                    if (c == '{') { i++; Map<String,Object> m = new LinkedHashMap<>(); ws();
                      if (s.charAt(i) == '}') { i++; return new JSONObject(m); }
                      while (true) { ws(); String k = str(); ws(); i++; Object v = value(); m.put(k, v); ws(); char d = s.charAt(i++); if (d == '}') break; }
                      return new JSONObject(m); }
                    if (c == '[') { i++; List<Object> l = new ArrayList<>(); ws();
                      if (s.charAt(i) == ']') { i++; return new JSONArray(l); }
                      while (true) { l.add(value()); ws(); char d = s.charAt(i++); if (d == ']') break; }
                      return new JSONArray(l); }
                    if (c == '"') return str();
                    if (s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
                    if (s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
                    if (s.startsWith("null", i)) { i += 4; return JSONObject.NULL; }
                    int st = i; while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
                    String n = s.substring(st, i); if (n.isEmpty()) throw new JSONException("json invalido");
                    if (n.contains(".") || n.contains("e") || n.contains("E")) return Double.valueOf(n);
                    return Long.valueOf(n);
                  }
                  String str() { i++; StringBuilder b = new StringBuilder();
                    while (true) { char c = s.charAt(i++); if (c == '"') break;
                      if (c == '\\') { char e = s.charAt(i++);
                        if (e == 'n') b.append('\n'); else if (e == 't') b.append('\t');
                        else if (e == 'u') { b.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; }
                        else b.append(e);
                      } else b.append(c); }
                    return b.toString(); }
                }
            """,
            "org/json/JSONArray.java" to """
                package org.json;
                import java.util.*;
                public class JSONArray {
                  final List<Object> list;
                  public JSONArray() { list = new ArrayList<>(); }
                  JSONArray(List<Object> l) { list = l; }
                  public JSONArray(String s) { Object o = new JsonP(s).value(); if (!(o instanceof JSONArray)) throw new JSONException("nao e array"); list = ((JSONArray) o).list; }
                  public int length() { return list.size(); }
                  public Object get(int i) { return list.get(i); }
                  public JSONObject getJSONObject(int i) { Object o = list.get(i); if (o instanceof JSONObject) return (JSONObject) o; throw new JSONException("nao e objeto"); }
                  public JSONObject optJSONObject(int i) { Object o = i < list.size() ? list.get(i) : null; return o instanceof JSONObject ? (JSONObject) o : null; }
                  public String getString(int i) { return String.valueOf(list.get(i)); }
                  public String optString(int i) { return i < list.size() ? String.valueOf(list.get(i)) : ""; }
                  public JSONArray put(Object o) { list.add(o); return this; }
                  public JSONArray put(int v) { list.add(v); return this; }
                  public JSONArray put(long v) { list.add(v); return this; }
                  public JSONArray put(boolean v) { list.add(v); return this; }
                  public String toString() { StringBuilder b = new StringBuilder("["); for (int i = 0; i < list.size(); i++) { if (i > 0) b.append(','); b.append(JSONObject.q(list.get(i))); } return b.append(']').toString(); }
                }
            """,
            "org/json/JSONObject.java" to """
                package org.json;
                import java.util.*;
                public class JSONObject {
                  public static final Object NULL = new Object();
                  final Map<String,Object> m;
                  public JSONObject() { m = new LinkedHashMap<>(); }
                  JSONObject(Map<String,Object> m) { this.m = m; }
                  public JSONObject(String s) { Object o = new JsonP(s).value(); if (!(o instanceof JSONObject)) throw new JSONException("nao e objeto"); m = ((JSONObject) o).m; }
                  public boolean has(String k) { return m.containsKey(k); }
                  public Object opt(String k) { return m.get(k); }
                  public String optString(String k) { return optString(k, ""); }
                  public String optString(String k, String d) { Object o = m.get(k); return o == null || o == NULL ? d : String.valueOf(o); }
                  public String getString(String k) { Object o = m.get(k); if (o == null) throw new JSONException(k); return String.valueOf(o); }
                  public int optInt(String k) { return optInt(k, 0); }
                  public int optInt(String k, int d) { Object o = m.get(k); if (o instanceof Number) return ((Number) o).intValue(); try { return Integer.parseInt(String.valueOf(o)); } catch (Exception e) { return d; } }
                  public long optLong(String k) { return optLong(k, 0L); }
                  public long optLong(String k, long d) { Object o = m.get(k); if (o instanceof Number) return ((Number) o).longValue(); try { return Long.parseLong(String.valueOf(o)); } catch (Exception e) { return d; } }
                  public boolean optBoolean(String k) { return optBoolean(k, false); }
                  public boolean optBoolean(String k, boolean d) { Object o = m.get(k); if (o instanceof Boolean) return (Boolean) o; if (o instanceof String) return Boolean.parseBoolean((String) o); return d; }
                  public JSONObject put(String k, Object v) { m.put(k, v); return this; }
                  public JSONObject put(String k, int v) { m.put(k, v); return this; }
                  public JSONObject put(String k, long v) { m.put(k, v); return this; }
                  public JSONObject put(String k, boolean v) { m.put(k, v); return this; }
                  public JSONObject put(String k, double v) { m.put(k, v); return this; }
                  static String q(Object o) { if (o instanceof String) return "\"" + ((String) o).replace("\\", "\\\\").replace("\"", "\\\"") + "\""; return String.valueOf(o); }
                  public String toString() { StringBuilder b = new StringBuilder("{"); boolean f = true; for (Map.Entry<String,Object> e : m.entrySet()) { if (!f) b.append(','); f = false; b.append(q(e.getKey())).append(':').append(q(e.getValue())); } return b.append('}').toString(); }
                }
            """,
        )

        /** null = sem compilador Java no ambiente de teste (os testes do sandbox são pulados). */
        val sandbox: Sandbox? by lazy {
            runCatching {
                // javax.tools não está no android.jar de compilação: chamado por reflexão (existe no JDK do teste)
                val javac = Class.forName("javax.tools.ToolProvider").getMethod("getSystemJavaCompiler").invoke(null)
                    ?: return@runCatching null
                val dir = File(System.getProperty("java.io.tmpdir"), "helena-sandbox-" + System.nanoTime()).apply { mkdirs() }
                val files = SOURCES.map { (path, src) -> File(dir, path).apply { parentFile!!.mkdirs(); writeText(src.trimIndent()) } }
                val args: Array<String> = (listOf("-nowarn", "-d", dir.path) + files.map { it.path }).toTypedArray()
                val run = Class.forName("javax.tools.Tool").getMethod(
                    "run", java.io.InputStream::class.java, java.io.OutputStream::class.java, java.io.OutputStream::class.java, Array<String>::class.java,
                )
                val rc = run.invoke(javac, null, null, null, args) as Int
                if (rc != 0) return@runCatching null
                val appClasses = com.iptv.player4k.security.ParentalPolicy::class.java.protectionDomain.codeSource.location
                Sandbox(ChildFirst(arrayOf(dir.toURI().toURL(), appClasses), HelenaParentalTest::class.java.classLoader))
            }.getOrNull()
        }

        fun needSandbox(): Sandbox {
            val s = sandbox
            assumeTrue("sem javax.tools no JVM de teste: sandbox indisponível", s != null)
            return s!!
        }
    }

    // ------------------------------------------------------------------ modelo da matriz

    enum class Prof(val id: String) { PRINCIPAL(""), CRIADO("ana"), KIDS("kid") }
    enum class PinState { SEM_PIN, COM_PIN, COM_PIN_DESBLOQUEADO }
    enum class Rating(val raw: String?, val tag: String?, val value: Int?) {
        L("L", null, 0), R10("10", null, 10), R12("12", null, 12), R14("14", null, 14), R16("16", null, 16), R18("18", null, 18),
        NENHUMA(null, null, null), SO_NO_TITULO(null, "[16]", null),
    }
    enum class Adult(val group: String?, val suffix: String?) {
        NAO(null, null), GRUPO_ADULTOS("Adultos +18", null), GRUPO_XXX("XXX", null), GRUPO_HOT("Hot", null), NOME_MAIS18(null, "+18"),
    }
    enum class Kind { AO_VIVO, FILME }
    enum class Moment { LISTA, PLAY }

    data class Cfg(
        val prof: Prof, val pin: PinState, val maxAge: Int?, val adultLock: Boolean, val unrated: Boolean, val groupsLocked: Boolean,
    )
    data class Title(val rating: Rating, val adult: Adult) {
        val group = adult.group ?: "Infantil"
        val name = "Kids Show" + (rating.tag?.let { " $it" } ?: "") + (adult.suffix?.let { " $it" } ?: "")
        /** idade como o app a lê da lista (tvg-rating / campos do painel) */
        val listAge: Int? = AgeRating.parse(rating.raw)
    }

    private val allGroups = setOf("Infantil", "Adultos +18", "XXX", "Hot")

    private fun prefsFor(c: Cfg): FakePrefs {
        val p = FakePrefs()
        p.data["profiles"] = """[{"id":"","n":"Principal","c":1,"k":false},{"id":"ana","n":"Ana","c":2,"k":false},{"id":"kid","n":"KIDS","c":3,"k":true}]"""
        p.data["profile_cur"] = c.prof.id
        if (c.pin != PinState.SEM_PIN) p.data["pin_s"] = PIN_HASH
        fun k(b: String) = if (c.prof.id.isEmpty()) b else "$b~${c.prof.id}"
        c.maxAge?.let { p.data[k("par_max_age")] = it }
        p.data[k("par_adult")] = c.adultLock
        p.data[k("par_unrated")] = c.unrated
        if (c.groupsLocked) p.data[k("lock_$PL")] = allGroups
        return p
    }

    /** Resultado ESPERADO pelas regras de negócio (README / CONTEXTO). true = bloqueado / não visível. */
    private fun expected(c: Cfg, t: Title, kind: Kind, moment: Moment): Boolean {
        val kids = c.prof == Prof.KIDS
        val hasPin = c.pin != PinState.SEM_PIN
        if (!kids && c.pin == PinState.COM_PIN_DESBLOQUEADO) return false // PIN libera tudo por 30 min, menos no KIDS
        val cfgAge = c.maxAge ?: 18
        val maxAge = if (kids) minOf(cfgAge, 10) else cfgAge
        val adultLock = when {
            kids -> true
            c.prof == Prof.PRINCIPAL && !hasPin -> false // Principal sem PIN: adulto só com PIN
            else -> c.adultLock
        }
        val unrated = if (kids) true else c.unrated
        val isAdult = t.adult != Adult.NAO
        val tagAge = when { t.rating.tag != null -> AgeRating.fromTitle(t.name); t.adult == Adult.NOME_MAIS18 -> 18; else -> null }
        // classificação informada pelo servidor manda; sem ela, grupo/nome adulto = 18; senão a do nome ("[16]")
        val age = t.rating.value ?: if (isAdult) 18 else tagAge
        var blocked = c.groupsLocked || (adultLock && isAdult) || (age != null && age > maxAge)
        if (kind == Kind.FILME && moment == Moment.PLAY && unrated && maxAge < 18 && age == null) blocked = true
        return blocked
    }

    /** O que o APP faz (mesmas chamadas dos pontos de uso). */
    private fun actual(rules: ParentalRules, kids: Boolean, t: Title, kind: Kind, moment: Moment): Boolean {
        // listas: MainViewModel.applyParental (ao vivo, + Kids.isKidsChannel no KIDS) / recomputeKids / VodRows.visible
        // (ajustado pelo agente principal ao novo comportamento do app: Channel/VodItem.age já inclui a idade
        // escrita no nome, e listas/player mandam o nome para as regras; o canal ao vivo é conferido no play)
        val effAge = t.listAge ?: AgeRating.fromTitle(t.name)
        var listBlocked = rules.isBlocked(effAge, t.group, t.name)
        if (kids) listBlocked = listBlocked || when (kind) {
            Kind.AO_VIVO -> !Kids.isKidsChannel(Channel(t.name, "u", group = t.group, age = t.listAge))
            Kind.FILME -> !Kids.isKidsMovie(VodItem("1", t.name, "u", null, t.group, age = t.listAge))
        }
        if (moment == Moment.LISTA) return listBlocked
        // ao vivo: PlayerActivity.liveBlocked confere as mesmas regras (e o canal infantil no KIDS) no play
        if (kind == Kind.AO_VIVO) return listBlocked
        // filme: PlayerActivity.resolveAge (idade da lista ?: do nome) + isBlockedAtPlay com o nome
        return listBlocked || rules.isBlockedAtPlay(effAge, t.group, t.name)
    }

    private fun cause(t: Title, kind: Kind, moment: Moment): String = when {
        t.adult == Adult.GRUPO_HOT -> "D-ADULTO-HOT"
        t.adult == Adult.NOME_MAIS18 -> "D-ADULTO-NOME"
        t.rating == Rating.SO_NO_TITULO -> "D-CLASSIF-NO-TITULO"
        else -> "OUTRO"
    }

    class Divergence(val cfg: Cfg, val title: Title, val kind: Kind, val moment: Moment, val expected: Boolean, val actual: Boolean, val cause: String)

    private fun runMatrix(): Pair<Int, List<Divergence>> {
        val sb = needSandbox()
        val ages = listOf<Int?>(null, 10, 12, 14, 16, 18)
        val titles = Rating.values().flatMap { r -> Adult.values().map { a -> Title(r, a) } }
        var total = 0
        val out = ArrayList<Divergence>()
        val csv = StringBuilder("perfil;pin;faixa;bloqAdulto;semClassif;grupoBloq;classif;adulto;tipo;momento;esperado;obtido;causa\n")
        for (prof in Prof.values()) for (pin in PinState.values()) for (age in ages) for (adult in listOf(true, false))
            for (unr in listOf(true, false)) for (gl in listOf(true, false)) {
                val cfg = Cfg(prof, pin, age, adult, unr, gl)
                val store = sb.store(prefsFor(cfg))
                sb.unlock(pin == PinState.COM_PIN_DESBLOQUEADO)
                val rules = try { sb.rules(store, PL) } finally { sb.unlock(false) }
                for (t in titles) for (k in Kind.values()) for (m in Moment.values()) {
                    total++
                    val e = expected(cfg, t, k, m)
                    val a = actual(rules, prof == Prof.KIDS, t, k, m)
                    if (e != a) {
                        val d = Divergence(cfg, t, k, m, e, a, cause(t, k, m))
                        out += d
                        csv.append(listOf(prof, pin, age ?: "nenhuma", adult, unr, gl, t.rating, t.adult, k, m,
                            if (e) "BLOQ" else "LIVRE", if (a) "BLOQ" else "LIVRE", d.cause).joinToString(";")).append('\n')
                    }
                }
            }
        runCatching {
            val dir = File("build/qa-helena").apply { mkdirs() }
            File(dir, "matriz-divergencias.csv").writeText(csv.toString())
            File(dir, "matriz-resumo.txt").writeText(summary(total, out))
        }
        return total to out
    }

    private fun summary(total: Int, out: List<Divergence>): String = buildString {
        append("casos=$total divergencias=${out.size}\n")
        out.groupBy { it.cause }.forEach { (c, l) ->
            append("  $c: ${l.size}  (perfis=${l.map { it.cfg.prof }.distinct()}, tipos=${l.map { it.kind }.distinct()}, momentos=${l.map { it.moment }.distinct()}, ")
            append("liberado-indevidamente=${l.count { it.expected && !it.actual }}, bloqueado-indevidamente=${l.count { !it.expected && it.actual }})\n")
        }
        out.filter { it.expected && !it.actual }.groupBy { it.cause }.forEach { (_, l) ->
            l.take(3).forEach { d ->
                append("  ex: ${d.cfg} | ${d.title.name} / grupo=${d.title.group} classif=${d.title.rating} | ${d.kind} ${d.moment} | esperado BLOQ, obtido LIVRE\n")
            }
        }
    }

    // ------------------------------------------------------------------ Parte 1: matriz

    /** HP-M01: a matriz completa (69.120 casos). FALHA = há caminhos em que o app libera o que devia bloquear. */
    @Test
    fun matrizCombinatoria_completa_confereComRegrasDeNegocio() {
        val (total, div) = runMatrix()
        assertEquals(69_120, total)
        assertTrue("Divergências entre regras de negócio e o app:\n" + summary(total, div), div.isEmpty())
    }

    /** HP-M02: fora dos 3 defeitos conhecidos (Hot, adulto pelo nome, classificação no título), tudo confere. */
    @Test
    fun matrizCombinatoria_semOsDefeitosConhecidos_confere() {
        val (total, div) = runMatrix()
        val others = div.filter { it.cause == "OUTRO" }
        assertTrue("Divergências inesperadas:\n" + summary(total, others), others.isEmpty())
        // nunca bloqueia a mais: toda divergência é conteúdo liberado indevidamente
        assertTrue(div.none { !it.expected && it.actual })
    }

    /** HP-M03: forma das regras devolvidas por ParentalPolicy para cada perfil (spec). */
    @Test
    fun politica_formaDasRegrasPorPerfil() {
        val sb = needSandbox()
        fun r(c: Cfg, unlocked: Boolean = false): ParentalRules {
            val st = sb.store(prefsFor(c)); sb.unlock(unlocked)
            return try { sb.rules(st, PL) } finally { sb.unlock(false) }
        }
        // KIDS: sempre restrito, mesmo desbloqueado, mesmo com faixa 18 e adulto desligado
        val k = r(Cfg(Prof.KIDS, PinState.COM_PIN, 18, adultLock = false, unrated = false, groupsLocked = false), unlocked = true)
        assertTrue(k.enabled); assertEquals(10, k.maxAge); assertTrue(k.autoLockAdult); assertTrue(k.blockUnrated)
        assertEquals(0, r(Cfg(Prof.KIDS, PinState.SEM_PIN, 0, true, true, false)).maxAge)
        // criado sem PIN: regras do perfil valem
        val a = r(Cfg(Prof.CRIADO, PinState.SEM_PIN, 12, true, true, true))
        assertTrue(a.enabled); assertEquals(12, a.maxAge); assertTrue(a.autoLockAdult); assertEquals(allGroups, a.lockedGroups)
        // criado com PIN desbloqueado: tudo liberado
        assertFalse(r(Cfg(Prof.CRIADO, PinState.COM_PIN, 12, true, true, true), unlocked = true).enabled)
        // Principal sem PIN e sem nada configurado: aberto
        assertFalse(r(Cfg(Prof.PRINCIPAL, PinState.SEM_PIN, null, true, true, false)).enabled)
        // Principal sem PIN com faixa: faixa vale, adulto não
        val p = r(Cfg(Prof.PRINCIPAL, PinState.SEM_PIN, 14, true, true, false))
        assertTrue(p.enabled); assertEquals(14, p.maxAge); assertFalse(p.autoLockAdult)
        // Principal com PIN: adulto vale
        assertTrue(r(Cfg(Prof.PRINCIPAL, PinState.COM_PIN, null, true, false, false)).autoLockAdult)
    }

    // ------------------------------------------------------------------ defeitos isolados (cada falha = um defeito)

    /** HP-D01: canal/filme adulto pelo NOME (grupo comum) passa no perfil com "bloquear adultos" ligado. */
    @Test
    fun defeito_adultoPeloNome_naoEBloqueado() {
        val rules = ParentalRules(enabled = true, maxAge = 18, autoLockAdult = true, lockedGroups = emptySet(), blockUnrated = true)
        val ch = Channel("Brasileirinhas XXX HD", "u1", group = "Variedades")
        assertTrue("o nome é adulto", AgeRating.isAdult(ch.name))
        // lista (MainViewModel.applyParental) e play (canal ao vivo não confere nada)
        // (ajustado pelo agente principal: as listas e o player passam a enviar o nome para as regras)
        assertTrue("canal adulto pelo nome deveria sumir da lista do perfil com bloqueio de adultos",
            rules.isBlocked(ch.age, ch.group, ch.name))
    }

    /** HP-D01b: mesmo com faixa 10 anos, canal "Sexy Hot +18" num grupo comum aparece e toca (ao vivo). */
    @Test
    fun defeito_adultoPeloNome_perfilCrianca10Anos_aoVivo() {
        val rules = ParentalRules(true, 10, true, emptySet(), blockUnrated = true)
        val ch = Channel("Canal Erótico +18", "u2", group = "Filmes 24h")
        assertTrue(AgeRating.isAdult(ch.name)); assertEquals(18, AgeRating.fromTitle(ch.name))
        assertTrue("canal +18 (pelo nome) aparece no perfil de 10 anos e toca sem PIN", rules.isBlocked(ch.age, ch.group, ch.name))
    }

    /** HP-D02: grupos "Hot" (muito usados para adulto nas listas BR) não são reconhecidos como adultos. */
    @Test
    fun defeito_gruposAdultosComunsNaoReconhecidos() {
        val positivos = listOf("Adultos", "XXX", "+18", "18+", "Filmes +18", "ERÓTICOS", "Adultos +18", "Sexy", "Playboy")
        positivos.forEach { assertTrue("controle: $it", AgeRating.isAdult(it)) }
        val faltando = listOf("Hot", "Canais Hot", "HOT 24H", "Privê", "Brasileirinhas").filter { !AgeRating.isAdult(it) }
        assertTrue("grupos adultos não reconhecidos: $faltando", faltando.isEmpty())
    }

    /** HP-D03: classificação só no nome ("[16]") é ignorada nas listas — e no ao vivo também no play. */
    @Test
    fun defeito_classificacaoNoTitulo_ignoradaNasListasEAoVivo() {
        val rules = ParentalRules(true, 12, true, emptySet(), blockUnrated = false)
        val filme = VodItem("9", "O Exorcismo [16]", "u", null, "Terror")
        val canal = Channel("Cine Terror (18)", "u3", group = "Filmes 24h")
        assertEquals(16, AgeRating.fromTitle(filme.name)); assertEquals(18, AgeRating.fromTitle(canal.name))
        // no play do filme o app lê o nome (PlayerActivity.resolveAge) — ok
        assertTrue(rules.isBlockedAtPlay(filme.age ?: AgeRating.fromTitle(filme.name), filme.category))
        val falhas = listOfNotNull(
            "filme [16] visível nas listas do perfil de 12 anos".takeIf { !rules.isBlocked(filme.age, filme.category) },
            "canal (18) visível e tocável no perfil de 12 anos".takeIf { !rules.isBlocked(canal.age, canal.group) },
        )
        assertTrue(falhas.joinToString("; "), falhas.isEmpty())
    }

    /** HP-D04: KIDS mostra capa/nome de título 18 anos quando a classificação está no nome (e o canal toca). */
    @Test
    fun defeito_kids_mostraTituloComClassificacao18NoNome() {
        val kidsRules = ParentalRules(true, 10, true, emptySet(), blockUnrated = true) // = ParentalPolicy p/ KIDS
        val lib = Library(
            listOf(VodItem("1", "Festa da Salsicha [18]", "u", "capa.jpg", "Animação"), VodItem("2", "Toy Story", "u2", null, "Animação")),
            listOf("Animação"), emptyList(), emptyList(),
        )
        val live = listOf(Channel("Desenhos Adultos 24h [18]", "c1", group = "Infantil"), Channel("Gloob", "c2", group = "Infantil"))
        val k = Kids.extract(live, lib)
        // mesmo filtro do MainViewModel.recomputeKids
        val movies = k.movies.filter { !kidsRules.isBlocked(it.age, it.category) }.map { it.name }
        val channels = k.channels.filter { !kidsRules.isBlocked(it.age, it.group) }.map { it.name }
        val vazou = movies.filter { AgeRating.fromTitle(it) == 18 } + channels.filter { AgeRating.fromTitle(it) == 18 }
        assertTrue("KIDS mostra títulos 18 anos: $vazou", vazou.isEmpty())
    }

    /** HP-D05: dados de perfil ilegíveis (falha do Keystore) => perfil KIDS cai no Principal sem restrição (falha aberta). */
    @Test
    fun defeito_perfisIlegiveis_kidsViraPrincipalAberto() {
        val sb = needSandbox()
        val p = prefsFor(Cfg(Prof.KIDS, PinState.SEM_PIN, null, true, true, false))
        p.data["profiles"] = "enc1:AAAAAAAAAAAAAAAAAAAAAAAAAAAA" // cifrado que não decifra (chave perdida/corrompida)
        val r = sb.rules(sb.store(p), PL)
        assertTrue("o app estava no perfil KIDS e passou a não restringir nada (enabled=${r.enabled}, maxAge=${r.maxAge})",
            r.enabled && r.maxAge <= 10)
    }

    // ------------------------------------------------------------------ KIDS (caminho feliz) e rótulos

    @Test
    fun kids_extracaoBloqueiaAdultoEAcimaDe12() {
        assertFalse(Kids.isKidsChannel(Channel("Kids XXX", "1", group = "Infantil")))
        assertFalse(Kids.isKidsChannel(Channel("Cartoon +18", "2", group = "Desenhos")))
        assertFalse(Kids.isKidsChannel(Channel("Disney Channel", "3", group = "Adultos")))
        assertFalse(Kids.isKidsMovie(VodItem("1", "Desenho", "u", null, "Animação", age = 14)))
        assertFalse(Kids.isKidsMovie(VodItem("2", "Rick and Morty", "u", null, "Animação")))
        assertTrue(Kids.isKidsMovie(VodItem("3", "Moana", "u", null, "Lançamentos")))
        // 12 entra na extração, mas o KIDS (10 anos) bloqueia
        assertTrue(Kids.isKidsMovie(VodItem("4", "Aventura", "u", null, "Infantil", age = 12)))
        assertTrue(ParentalRules(true, 10, true, emptySet(), true).isBlocked(12, "Infantil"))
    }

    @Test
    fun classificacao_leituraDosFormatos() {
        val casos = mapOf("L" to 0, "Livre" to 0, "10" to 10, "12 anos" to 12, "14" to 14, "16+" to 16, "18" to 18, "+18" to 18,
            "PG-13" to 14, "TV-MA" to 16, "NC-17" to 18, "R" to 16, "13" to 14, "17" to 18, "A12" to 12, "M/18" to 18)
        casos.forEach { (raw, v) -> assertEquals("parse($raw)", v, AgeRating.parse(raw)) }
        assertEquals(null, AgeRating.parse("NR"))
        assertEquals(16, AgeRating.fromTitle("Filme [16]")); assertEquals(18, AgeRating.fromTitle("Canal +18"))
        assertEquals(14, AgeRating.fromTitle("Série (14+)")); assertEquals(null, AgeRating.fromTitle("Apollo 13"))
    }

    // ------------------------------------------------------------------ PIN

    @Test
    fun pin_hashComSalEVerificacao() {
        val h1 = Pin.hash("1234"); val h2 = Pin.hash("1234")
        assertNotEquals("sal aleatório", h1, h2)
        assertFalse("hash não contém o PIN", h1.contains("1234"))
        assertTrue(Pin.verify("1234", h1)); assertTrue(Pin.verify("1234", h2))
        assertFalse(Pin.verify("1235", h1)); assertFalse(Pin.verify("", h1)); assertFalse(Pin.verify("1234", "")); assertFalse(Pin.verify("1234", "lixo"))
        assertFalse(Pin.verify("8888", h1))
        listOf("0000", "1234", "12345678").forEach { assertTrue(it, Pin.isValid(it)) }
        listOf("123", "123456789", "12a4", "", "12 4").forEach { assertFalse(it, Pin.isValid(it)) }
    }

    private fun pinStore(sb: Sandbox, profilePin: String? = null): Pair<FakePrefs, Any> {
        val p = FakePrefs()
        p.data["pin_s"] = PIN_HASH
        if (profilePin != null) p.data["ppin~ana"] = Pin.hash(profilePin)
        return p to sb.store(p)
    }

    @Test
    fun pin_bloqueioPorTentativas_eRecuperacao() {
        val sb = needSandbox()
        sb.clock = 50_000_000L
        val (prefs, st) = pinStore(sb)
        assertTrue(sb.call(st, "getHasPin") as Boolean)
        repeat(4) { assertFalse(sb.call(st, "checkPin", "0000") as Boolean) }
        assertEquals(0L, sb.call(st, "pinLockRemainingMs"))
        assertFalse(sb.call(st, "checkPin", "0000") as Boolean) // 5º erro
        val wait = sb.call(st, "pinLockRemainingMs") as Long
        assertTrue("bloqueio de ~30 s após 5 erros (foi $wait)", wait in 29_000L..30_000L)
        assertFalse("PIN certo recusado durante o bloqueio", sb.call(st, "checkPin", "1234") as Boolean)
        // reabrir o app (nova instância) mantém o bloqueio
        assertTrue((sb.call(sb.store(prefs), "pinLockRemainingMs") as Long) > 0)
        // 8888 não libera conteúdo, só remover/trocar
        assertFalse(sb.call(st, "checkPin", "8888") as Boolean)
        sb.clock += 31_000L
        assertFalse(sb.call(st, "checkPin", "0000") as Boolean) // 6º erro → 60 s
        assertTrue((sb.call(st, "pinLockRemainingMs") as Long) in 59_000L..60_000L)
        sb.clock += 61_000L
        assertTrue(sb.call(st, "checkPin", "1234") as Boolean)
        assertEquals(0L, sb.call(st, "pinLockRemainingMs"))
        assertFalse(prefs.data.containsKey("pin_fails"))
        // recuperação: só no fluxo de remover/trocar
        assertTrue(sb.call(st, "checkPinForRemoval", "8888") as Boolean)
        assertTrue(sb.call(st, "checkPinForRemoval", "1234") as Boolean)
        assertFalse(sb.call(st, "checkPinForRemoval", "4321") as Boolean)
    }

    @Test
    fun pin_bloqueioCresceAte15min_eSobreviveAReinicioDoAparelho() {
        val sb = needSandbox()
        sb.clock = 80_000_000L
        val (prefs, st) = pinStore(sb)
        repeat(5) { sb.call(st, "checkPin", "0000") }
        var last = 0L
        repeat(8) {
            sb.clock += 16 * 60_000L
            sb.call(st, "checkPin", "0000")
            last = sb.call(st, "pinLockRemainingMs") as Long
        }
        assertTrue("teto de 15 min (foi $last)", last in 14 * 60_000L..15 * 60_000L)
        // "reinício" do aparelho: relógio monotônico volta a zero → usa o relógio de parede (ainda bloqueado)
        sb.clock = 5_000L
        assertTrue((sb.call(sb.store(prefs), "pinLockRemainingMs") as Long) > 10 * 60_000L)
    }

    @Test
    fun senhaDoPerfil_independenteDoPin_eSemRecuperacao() {
        val sb = needSandbox()
        sb.clock = 90_000_000L
        val (_, st) = pinStore(sb, profilePin = "5678")
        assertTrue(sb.call(st, "profileLocked", "ana") as Boolean)
        assertFalse(sb.call(st, "profileLocked", "") as Boolean)
        assertFalse("8888 não abre perfil", sb.call(st, "checkProfilePin", "ana", "8888") as Boolean)
        assertFalse("PIN dos pais não é a senha do perfil", sb.call(st, "checkProfilePin", "ana", "1234") as Boolean)
        sb.call(st, "checkProfilePin", "ana", "0000") // 3º erro (8888 e 1234 acima também contam)
        // 5 erros no perfil bloqueiam o perfil, não o PIN dos pais
        assertEquals(0L, sb.call(st, "profilePinLockRemainingMs", "ana"))
        assertEquals(0L, sb.call(st, "pinLockRemainingMs"))
        assertTrue(sb.call(st, "checkProfilePin", "ana", "5678") as Boolean)
        repeat(5) { sb.call(st, "checkProfilePin", "ana", "0000") }
        assertTrue((sb.call(st, "profilePinLockRemainingMs", "ana") as Long) > 0)
        assertEquals(0L, sb.call(st, "pinLockRemainingMs"))
        assertTrue(sb.call(st, "checkPin", "1234") as Boolean)
        assertFalse("senha certa recusada durante o bloqueio", sb.call(st, "checkProfilePin", "ana", "5678") as Boolean)
    }

    @Test
    fun pinGuardadoSemTextoPuro() {
        val sb = needSandbox()
        val (prefs, _) = pinStore(sb, profilePin = "5678")
        assertTrue(prefs.data.values.none { it is String && (it.contains("1234") || it.contains("5678")) })
    }

    @Test
    fun sessaoDesbloqueada_expiraELocka() {
        val sb = needSandbox()
        val c = Cfg(Prof.PRINCIPAL, PinState.COM_PIN, 12, true, true, false)
        val st = sb.store(prefsFor(c))
        sb.unlock(true); assertFalse(sb.rules(st, PL).enabled)
        sb.unlock(false); assertTrue(sb.rules(st, PL).enabled)
    }

    @Suppress("unused") private val keepKind = ContentKind.LIVE
}
