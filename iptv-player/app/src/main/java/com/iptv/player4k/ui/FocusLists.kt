package com.iptv.player4k.ui

import android.content.Context
import android.view.View
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

/**
 * Listas longas no controle remoto: quando o próximo item ainda não foi desenhado (está fora
 * da tela), o Android procura o item "mais perto" em outra área e o foco pula para fora da lista
 * antes do fim (grupos → canais, canais → aba "Ao vivo"). Aqui o foco anda item a item até o
 * fim da lista: rola até o próximo e só então foca nele.
 */
private fun interceptFocus(
    lm: RecyclerView.LayoutManager, focused: View, direction: Int, vertical: Boolean, step: Int,
): View? {
    val forwardDir = if (vertical) View.FOCUS_DOWN else View.FOCUS_RIGHT
    val backwardDir = if (vertical) View.FOCUS_UP else View.FOCUS_LEFT
    if (direction != forwardDir && direction != backwardDir) return null
    val item = lm.findContainingItemView(focused) ?: return null
    val pos = lm.getPosition(item)
    val count = lm.itemCount
    if (pos == RecyclerView.NO_POSITION || count == 0) return null
    var target = if (direction == forwardDir) pos + step else pos - step
    if (direction == forwardDir && target >= count) {
        // última linha: fica no lugar (não sai da lista para baixo/para o lado)
        if (pos / step == (count - 1) / step) return focused
        target = count - 1
    }
    // no começo da lista, para cima/esquerda: deixa sair (abas, coluna de grupos…)
    if (target < 0) return null
    lm.findViewByPosition(target)?.let { if (it.isAttachedToWindow && it.isShown) return it }
    lm.scrollToPosition(target)
    focused.post { lm.findViewByPosition(target)?.requestFocus() }
    return focused
}

@android.annotation.SuppressLint("WrongConstant") // orientation vem de LinearLayoutManager.VERTICAL/HORIZONTAL
class FocusLinearLayoutManager(ctx: Context, @RecyclerView.Orientation orientation: Int = VERTICAL) :
    LinearLayoutManager(ctx, orientation, false) {
    override fun onInterceptFocusSearch(focused: View, direction: Int): View? =
        interceptFocus(this, focused, direction, orientation == VERTICAL, 1)
            ?: super.onInterceptFocusSearch(focused, direction)
}

class FocusGridLayoutManager(ctx: Context, span: Int) : GridLayoutManager(ctx, span) {
    override fun onInterceptFocusSearch(focused: View, direction: Int): View? =
        interceptFocus(this, focused, direction, true, spanCount)
            ?: super.onInterceptFocusSearch(focused, direction)
}

/** O item focado está numa lista vertical que ainda tem itens acima dele? */
fun canMoveUpInList(focused: View): Boolean {
    var v: View? = focused
    var child: View? = null
    while (v != null) {
        if (v is RecyclerView) {
            val lm = v.layoutManager as? LinearLayoutManager ?: return false
            if (lm.orientation != LinearLayoutManager.VERTICAL || child == null) return false
            val pos = lm.getPosition(child)
            val step = (lm as? GridLayoutManager)?.spanCount ?: 1
            return pos >= step
        }
        child = v
        v = v.parent as? View
    }
    return false
}
