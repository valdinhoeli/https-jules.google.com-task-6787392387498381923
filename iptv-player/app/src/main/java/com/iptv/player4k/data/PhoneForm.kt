package com.iptv.player4k.data

import java.net.URLDecoder

/**
 * Página que o celular abre ao ler o QR code da TV, e a leitura do que foi enviado.
 * Código puro (sem Android) para poder ser testado.
 */
object PhoneForm {
    /** Corpo "application/x-www-form-urlencoded" -> campos. Campo repetido: fica o primeiro. */
    fun parse(body: String): Map<String, String> {
        val out = LinkedHashMap<String, String>()
        for (pair in body.split('&')) {
            if (pair.isEmpty()) continue
            val i = pair.indexOf('=')
            val k = dec(if (i < 0) pair else pair.substring(0, i))
            val v = if (i < 0) "" else dec(pair.substring(i + 1))
            if (k.isNotEmpty() && k !in out) out[k] = v.take(MAX_FIELD)
        }
        return out
    }

    private fun dec(s: String): String = runCatching { URLDecoder.decode(s, "UTF-8") }.getOrDefault("")

    /** Resultado: a lista pronta ou o erro para mostrar no celular. */
    sealed class Result {
        data class Ok(val playlist: Playlist) : Result()
        data class Error(val message: String) : Result()
    }

    /** Monta a lista com as mesmas regras da janela "Adicionar lista" da TV. */
    fun toPlaylist(f: Map<String, String>, id: String): Result {
        var name = f["name"].orEmpty().trim()
        val epg = f["epg"].orEmpty().trim()
        return when (f["type"]) {
            "xtream" -> {
                val server = f["server"].orEmpty().trim()
                val user = f["user"].orEmpty().trim()
                val pass = f["pass"].orEmpty().trim()
                if (server.isEmpty() || user.isEmpty() || pass.isEmpty()) return Result.Error("Preencha servidor, usuário e senha.")
                if (name.isEmpty()) name = hostOf(Playlist.normalizeServer(server)) ?: "Xtream"
                val output = if (f["output"] == "m3u8") "m3u8" else "ts"
                Result.Ok(Playlist(id, name, PlaylistType.XTREAM, server = server, username = user, password = pass, output = output, epgUrl = epg))
            }
            else -> {
                val url = f["url"].orEmpty().trim()
                val host = hostOf(url)
                if (!url.startsWith("http://", true) && !url.startsWith("https://", true) || host == null) {
                    return Result.Error("Link inválido. Ele deve começar com http:// ou https://")
                }
                if (name.isEmpty()) name = host
                Result.Ok(Playlist(id, name, PlaylistType.URL, url = url, epgUrl = epg))
            }
        }
    }

    private fun hostOf(url: String): String? =
        runCatching { java.net.URI(url.replace(" ", "%20")).host }.getOrNull()?.takeIf { it.isNotBlank() }

    fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    /** Formulário (sem nada externo: funciona sem internet, só na rede de casa). */
    fun page(deviceName: String): String = """<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Eli Player 4K · Adicionar lista</title>
<style>
:root{color-scheme:dark}
body{margin:0;font:16px/1.4 system-ui,-apple-system,Roboto,sans-serif;background:#0f1020;color:#eef}
main{max-width:520px;margin:0 auto;padding:20px 16px 40px}
h1{font-size:22px;margin:4px 0 2px}p{color:#aab;margin:0 0 16px}
.tabs{display:flex;gap:8px;margin:12px 0 16px}
.tabs label{flex:1;text-align:center;padding:12px;border:1px solid #556;border-radius:12px;cursor:pointer}
.tabs input{display:none}
.tabs input:checked+span{color:#fff;font-weight:600}
.tabs label:has(input:checked){background:#5b4bdb;border-color:#5b4bdb}
label.f{display:block;font-size:14px;color:#bbc;margin:12px 0 4px}
input[type=text],input[type=password]{box-sizing:border-box;width:100%;padding:13px;border-radius:10px;border:1px solid #445;background:#1b1c33;color:#fff;font-size:16px}
.row{display:flex;gap:16px;margin-top:8px;color:#ccd}
button{margin-top:22px;width:100%;padding:15px;border:0;border-radius:12px;background:#22c3e6;color:#002;font-size:17px;font-weight:700}
small{display:block;color:#889;margin-top:18px}
.x{display:none}
</style></head><body><main>
<h1>Adicionar lista na TV</h1>
<p>Vai para: <b>${esc(deviceName)}</b></p>
<form method="post" autocomplete="off">
<div class="tabs">
<label><input type="radio" name="type" value="url" checked onchange="sw()"><span>Link M3U</span></label>
<label><input type="radio" name="type" value="xtream" onchange="sw()"><span>Xtream</span></label>
</div>
<label class="f">Nome da lista (opcional)</label><input type="text" name="name" maxlength="80">
<div id="u"><label class="f">Link da lista (http://…)</label><input type="text" name="url" inputmode="url" autocapitalize="off" placeholder="http://servidor/lista.m3u"></div>
<div id="x" class="x">
<label class="f">Servidor</label><input type="text" name="server" inputmode="url" autocapitalize="off" placeholder="http://servidor:porta">
<label class="f">Usuário</label><input type="text" name="user" autocapitalize="off">
<label class="f">Senha</label><input type="password" name="pass">
<div class="row"><label><input type="radio" name="output" value="ts" checked> MPEG-TS</label><label><input type="radio" name="output" value="m3u8"> HLS</label></div>
</div>
<label class="f">Link do guia EPG (opcional)</label><input type="text" name="epg" inputmode="url" autocapitalize="off">
<button type="submit">Enviar para a TV</button>
</form>
<small>Os dados vão direto do celular para a TV pela rede da sua casa. Nada passa por servidores de fora.</small>
</main>
<script>function sw(){var x=document.querySelector('input[name=type]:checked').value=='xtream';document.getElementById('x').style.display=x?'block':'none';document.getElementById('u').style.display=x?'none':'block'}</script>
</body></html>"""

    fun done(title: String, msg: String, ok: Boolean): String = """<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Eli Player 4K</title><style>:root{color-scheme:dark}body{margin:0;font:17px/1.5 system-ui,Roboto,sans-serif;background:#0f1020;color:#eef;text-align:center}
main{max-width:480px;margin:0 auto;padding:60px 20px}h1{font-size:26px;color:${if (ok) "#3ddc84" else "#ff7a7a"}}a{color:#22c3e6}</style></head>
<body><main><h1>${esc(title)}</h1><p>${esc(msg)}</p>${if (ok) "" else "<p><a href=\"javascript:history.back()\">Voltar e corrigir</a></p>"}</main></body></html>"""

    const val MAX_FIELD = 2048
    const val MAX_BODY = 16 * 1024
}
