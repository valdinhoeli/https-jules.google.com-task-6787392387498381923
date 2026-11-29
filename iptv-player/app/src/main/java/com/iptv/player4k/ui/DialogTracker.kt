package com.iptv.player4k.ui

import android.app.Dialog
import android.content.Context
import android.content.ContextWrapper
import androidx.appcompat.app.AlertDialog
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.LifecycleOwner

/**
 * Fecha a janela de diálogo quando a tela que a abriu é destruída (girar a tela, sair do app).
 * Sem isso o Android registra "WindowLeaked" e a janela pode ficar órfã.
 * Não mexe no OnDismissListener do diálogo (os diálogos do app usam o deles).
 */
object DialogTracker {
    fun track(dialog: Dialog) {
        val owner = ownerOf(dialog.context) ?: return
        if (owner.lifecycle.currentState == Lifecycle.State.DESTROYED) { runCatching { dialog.dismiss() }; return }
        owner.lifecycle.addObserver(object : LifecycleEventObserver {
            override fun onStateChanged(source: LifecycleOwner, event: Lifecycle.Event) {
                if (event == Lifecycle.Event.ON_DESTROY) {
                    source.lifecycle.removeObserver(this)
                    runCatching { if (dialog.isShowing) dialog.dismiss() }
                }
            }
        })
    }

    private fun ownerOf(ctx: Context?): LifecycleOwner? {
        var c = ctx
        while (c != null) {
            if (c is LifecycleOwner) return c
            c = (c as? ContextWrapper)?.baseContext
        }
        return null
    }
}

/** show() que fecha o diálogo sozinho quando a tela é destruída. */
fun AlertDialog.Builder.showTracked(): AlertDialog = show().also { DialogTracker.track(it) }
