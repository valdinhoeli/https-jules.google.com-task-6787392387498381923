package com.iptv.player4k.security

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.view.WindowManager
import com.iptv.player4k.data.PlaylistStore

/**
 * Aplica a opção "Tela segura" (FLAG_SECURE) em todas as telas do app: bloqueia prints,
 * gravação de tela, espelhamento e a miniatura nos apps recentes.
 */
object SecureScreen : Application.ActivityLifecycleCallbacks {
    fun apply(activity: Activity) {
        if (PlaylistStore(activity).secureScreen) {
            activity.window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        } else {
            activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
        apply(activity)
        profileGate(activity)
    }

    /**
     * Tela recriada depois que o sistema matou o app (Ajustes, Detalhes, Player…) não pode abrir
     * um perfil com senha sem pedir a senha: volta para a tela inicial, que pede.
     */
    private fun profileGate(activity: Activity) {
        if (activity is com.iptv.player4k.ui.MainActivity || activity is com.iptv.player4k.ui.profiles.ProfilesActivity ||
            // aberta só pela tela de perfis, depois do PIN dos pais
            activity is com.iptv.player4k.ui.profiles.ProfileAccessActivity) return
        val store = PlaylistStore(activity)
        val cur = store.currentProfileId
        if (store.profileLocked(cur) && com.iptv.player4k.data.Session.unlockedProfileId != cur) {
            activity.startActivity(
                android.content.Intent(activity, com.iptv.player4k.ui.MainActivity::class.java)
                    .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_CLEAR_TASK)
            )
            activity.finish()
        }
    }
    override fun onActivityResumed(activity: Activity) = apply(activity)
    override fun onActivityStarted(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivityStopped(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
    override fun onActivityDestroyed(activity: Activity) = Unit
}
