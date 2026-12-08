package com.iptv.player4k.record

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.iptv.player4k.R
import com.iptv.player4k.data.Http
import java.util.concurrent.ConcurrentHashMap

/**
 * Serviço de gravação: continua gravando com o player fechado, a tela apagada ou outro canal
 * na tela. Cada gravação roda numa thread própria; o aviso fixo mostra o que está gravando.
 */
class RecordService : Service() {
    private val recorders = ConcurrentHashMap<String, StreamRecorder>()
    private val main = Handler(Looper.getMainLooper())
    private var wake: PowerManager.WakeLock? = null
    private var wifi: android.net.wifi.WifiManager.WifiLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            // startForegroundService exige o aviso em até 5 s, mesmo se a gravação não começar
            ACTION_START -> { goForeground(); start(intent) }
            ACTION_STOP -> {
                val id = intent.getStringExtra(EXTRA_ID)
                if (id == null) recorders.values.forEach { it.stop() } else recorders[id]?.stop()
            }
        }
        if (recorders.isEmpty()) stopIfIdle()
        return START_NOT_STICKY
    }

    private fun start(i: Intent) {
        val url = i.getStringExtra(EXTRA_URL) ?: return
        val name = i.getStringExtra(EXTRA_NAME) ?: ""
        val title = i.getStringExtra(EXTRA_TITLE) ?: ""
        val dest = i.getStringExtra(EXTRA_DEST) ?: ""
        val stopAt = i.getLongExtra(EXTRA_STOP_AT, 0L)
        val keyUrl = i.getStringExtra(EXTRA_CHANNEL_URL) ?: url
        @Suppress("UNCHECKED_CAST", "DEPRECATION")
        val headers = (i.getSerializableExtra(EXTRA_HEADERS) as? HashMap<String, String>) ?: hashMapOf()
        val ua = i.getStringExtra(EXTRA_UA)?.takeIf { it.isNotBlank() } ?: Http.DEFAULT_USER_AGENT
        if (Recordings.recordingOf(keyUrl) != null) return
        val id = System.nanoTime().toString()
        val now = System.currentTimeMillis()
        val d = Recordings.current(this, dest)
        val fileName = Recordings.fileName(name, title.ifBlank { null }, now)
        val rec = StreamRecorder(Http.client, url, headers, ua)
        recorders[id] = rec
        Recordings.update {
            it + Recordings.Active(id, keyUrl, name, title, fileName, d.label, now, stopAt)
        }
        acquireLocks()
        Thread({
            var error: String? = null
            try {
                val (out, _) = Recordings.create(this, d.key, fileName)
                out.use { rec.record(it, if (stopAt > 0) stopAt else Long.MAX_VALUE) }
            } catch (e: Exception) {
                error = e.message ?: e.javaClass.simpleName
            }
            main.post {
                recorders.remove(id)
                Recordings.update { list -> list.filter { it.id != id } }
                if (error != null) {
                    Recordings.lastError = getString(R.string.rec_failed, name, error)
                    android.widget.Toast.makeText(this, Recordings.lastError, android.widget.Toast.LENGTH_LONG).show()
                } else {
                    android.widget.Toast.makeText(this, getString(R.string.rec_done, name, Recordings.size(rec.bytes)), android.widget.Toast.LENGTH_LONG).show()
                }
                stopIfIdle()
            }
        }, "gravacao-$id").start()
        main.removeCallbacks(ticker)
        main.post(ticker)
    }

    /** a cada 5 s: tamanho gravado no aviso e na tela de gravações */
    private val ticker = object : Runnable {
        override fun run() {
            if (recorders.isEmpty()) return
            Recordings.update { list -> list.map { a -> recorders[a.id]?.let { r -> copyWithBytes(a, r.bytes) } ?: a } }
            runCatching { ContextCompat.getSystemService(this@RecordService, NotificationManager::class.java)?.notify(NOTIF_ID, notification()) }
            main.postDelayed(this, 5_000L)
        }
    }

    private fun copyWithBytes(a: Recordings.Active, b: Long) =
        Recordings.Active(a.id, a.channelUrl, a.channelName, a.title, a.fileName, a.destLabel, a.startedAt, a.stopAt, b)

    private fun goForeground() {
        createChannel(this)
        val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
        ServiceCompat.startForeground(this, NOTIF_ID, notification(), type)
    }

    private fun notification(): Notification {
        val list = Recordings.active.value
        val text = when (list.size) {
            0 -> getString(R.string.rec_notif_starting)
            1 -> list[0].let { "${it.channelName} · ${minutes(it)} · ${Recordings.size(it.bytes)}" }
            else -> list.joinToString(" · ") { it.channelName }
        }
        val stop = PendingIntent.getService(
            this, 1, Intent(this, RecordService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0),
        )
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
            PendingIntent.getActivity(this, 2, it, if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
        }
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_record)
            .setContentTitle(resources.getQuantityString(R.plurals.rec_notif_title, list.size.coerceAtLeast(1), list.size.coerceAtLeast(1)))
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(open)
            .addAction(0, getString(R.string.rec_stop_all), stop)
            .build()
    }

    private fun minutes(a: Recordings.Active): String =
        com.iptv.player4k.util.Fmt.duration(((System.currentTimeMillis() - a.startedAt) / 60_000L).toInt().coerceAtLeast(1))

    @Suppress("DEPRECATION")
    private fun acquireLocks() {
        if (wake == null) runCatching {
            wake = (getSystemService(Context.POWER_SERVICE) as PowerManager)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "EliPlayer:gravacao").apply { setReferenceCounted(false); acquire(12 * 60 * 60_000L) }
        }
        if (wifi == null) runCatching {
            val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as android.net.wifi.WifiManager
            wifi = wm.createWifiLock(android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "EliPlayer:gravacao").apply { setReferenceCounted(false); acquire() }
        }
    }

    private fun releaseLocks() {
        runCatching { wake?.release() }; wake = null
        runCatching { wifi?.release() }; wifi = null
    }

    private fun stopIfIdle() {
        if (recorders.isNotEmpty()) return
        main.removeCallbacks(ticker)
        releaseLocks()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    /** Android 15: serviço de transferência passou do limite diário (6 h). Fecha os arquivos direito. */
    override fun onTimeout(startId: Int, fgsType: Int) {
        Recordings.lastError = getString(R.string.rec_timeout)
        recorders.values.forEach { it.stop() }
    }

    override fun onDestroy() {
        recorders.values.forEach { it.stop() }
        main.removeCallbacks(ticker)
        releaseLocks()
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "com.iptv.player4k.record.START"
        const val ACTION_STOP = "com.iptv.player4k.record.STOP"
        const val EXTRA_URL = "url"
        const val EXTRA_CHANNEL_URL = "channel_url"
        const val EXTRA_NAME = "name"
        const val EXTRA_TITLE = "title"
        const val EXTRA_DEST = "dest"
        const val EXTRA_STOP_AT = "stop_at"
        const val EXTRA_HEADERS = "headers"
        const val EXTRA_UA = "ua"
        const val EXTRA_ID = "id"
        private const val CHANNEL = "gravacoes"
        private const val NOTIF_ID = 4201

        private fun createChannel(ctx: Context) {
            if (Build.VERSION.SDK_INT < 26) return
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
            if (nm.getNotificationChannel(CHANNEL) != null) return
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL, ctx.getString(R.string.rec_channel), NotificationManager.IMPORTANCE_LOW)
            )
        }

        fun stop(ctx: Context, id: String?) {
            ctx.startService(Intent(ctx, RecordService::class.java).setAction(ACTION_STOP).apply { if (id != null) putExtra(EXTRA_ID, id) })
        }
    }
}
