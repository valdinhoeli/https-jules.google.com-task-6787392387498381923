package com.iptv.player4k.data

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.security.SecureRandom

/**
 * Mini servidor da tela "Adicionar pelo celular": só existe enquanto a tela do QR code está aberta,
 * só escuta no endereço da rede de casa e só aceita quem tem o código secreto do QR (token).
 * Recebe uma lista e se desliga.
 */
class PhoneLinkServer(
    private val deviceName: String,
    private val newId: () -> String,
    /** Chamado (fora da tela) quando chega uma lista válida. */
    private val onPlaylist: (Playlist) -> Unit,
) {
    val token: String = randomToken()
    @Volatile private var socket: ServerSocket? = null
    @Volatile private var running = false
    private var bad = 0

    /** Liga e devolve o endereço para o QR code (null = sem rede local). */
    fun start(): String? {
        val ip = localAddress() ?: return null
        val ss = ServerSocket()
        ss.reuseAddress = true
        val port = PORTS.firstNotNullOfOrNull { p -> runCatching { ss.bind(InetSocketAddress(ip, p), 4); p }.getOrNull() }
            ?: run { ss.bind(InetSocketAddress(ip, 0), 4); ss.localPort }
        ss.soTimeout = 1000
        socket = ss
        running = true
        Thread({ loop(ss) }, "phone-link").apply { isDaemon = true }.start()
        return "http://${ip.hostAddress}:$port/$token"
    }

    fun stop() {
        running = false
        runCatching { socket?.close() }
    }

    private fun loop(ss: ServerSocket) {
        while (running) {
            val s = try { ss.accept() } catch (e: SocketTimeoutException) { continue } catch (e: Exception) { break }
            runCatching { s.use { handle(it) } }
        }
        runCatching { ss.close() }
    }

    private fun handle(s: Socket) {
        s.soTimeout = 10_000
        val input = BufferedInputStream(s.getInputStream())
        val head = readHead(input) ?: return
        val lines = head.split("\r\n")
        val parts = lines.first().split(' ')
        if (parts.size < 2) return
        val method = parts[0]
        val path = parts[1].substringBefore('?').trimEnd('/')
        if (path != "/$token") {
            // código errado: depois de muitas tentativas o servidor se desliga
            if (++bad >= MAX_BAD) stop()
            respond(s, 404, PhoneForm.done("Não encontrado", "Leia de novo o QR code mostrado na TV.", false))
            return
        }
        when (method) {
            "GET" -> respond(s, 200, PhoneForm.page(deviceName))
            "POST" -> {
                val len = lines.firstOrNull { it.startsWith("content-length:", true) }
                    ?.substringAfter(':')?.trim()?.toIntOrNull() ?: 0
                if (len <= 0 || len > PhoneForm.MAX_BODY) {
                    respond(s, 413, PhoneForm.done("Não enviado", "Os dados vieram vazios ou grandes demais.", false)); return
                }
                val body = readBody(input, len) ?: return
                when (val r = PhoneForm.toPlaylist(PhoneForm.parse(body), newId())) {
                    is PhoneForm.Result.Error -> respond(s, 400, PhoneForm.done("Falta alguma coisa", r.message, false))
                    is PhoneForm.Result.Ok -> {
                        respond(s, 200, PhoneForm.done("Lista enviada!", "\"${r.playlist.name}\" já está carregando na TV. Pode fechar esta página.", true))
                        running = false
                        onPlaylist(r.playlist)
                    }
                }
            }
            else -> respond(s, 405, PhoneForm.done("Não permitido", "", false))
        }
    }

    private fun readHead(input: InputStream): String? {
        val buf = ByteArrayOutputStream()
        var last4 = 0
        while (buf.size() < MAX_HEAD) {
            val b = input.read()
            if (b < 0) return null
            buf.write(b)
            last4 = (last4 shl 8) or b
            if (last4 == 0x0d0a0d0a) return buf.toString("ISO-8859-1")
        }
        return null
    }

    private fun readBody(input: InputStream, len: Int): String? {
        val out = ByteArray(len)
        var off = 0
        while (off < len) {
            val n = input.read(out, off, len - off)
            if (n < 0) return null
            off += n
        }
        return String(out, Charsets.UTF_8)
    }

    private fun respond(s: Socket, code: Int, html: String) {
        val body = html.toByteArray(Charsets.UTF_8)
        val reason = when (code) { 200 -> "OK"; 400 -> "Bad Request"; 404 -> "Not Found"; 405 -> "Method Not Allowed"; else -> "Error" }
        val head = "HTTP/1.1 $code $reason\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${body.size}\r\n" +
            "Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n"
        s.getOutputStream().apply { write(head.toByteArray(Charsets.ISO_8859_1)); write(body); flush() }
    }

    companion object {
        private val PORTS = listOf(8765, 8766, 8767)
        private const val MAX_HEAD = 8 * 1024
        private const val MAX_BAD = 30
        private const val ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"

        /** Código curto (fácil de digitar se a câmera não ler o QR), 8 letras ≈ 40 bits. */
        fun randomToken(): String {
            val r = SecureRandom()
            return (1..8).map { ALPHABET[r.nextInt(ALPHABET.length)] }.joinToString("")
        }

        /** IPv4 da rede de casa (Wi-Fi ou cabo). */
        fun localAddress(): InetAddress? = runCatching {
            NetworkInterface.getNetworkInterfaces().toList()
                .filter { it.isUp && !it.isLoopback }
                .sortedBy { n -> val name = n.name.lowercase(); if (name.startsWith("wlan") || name.startsWith("eth")) 0 else 1 }
                .flatMap { it.inetAddresses.toList() }
                .firstOrNull { it is Inet4Address && it.isSiteLocalAddress }
        }.getOrNull()
    }
}
