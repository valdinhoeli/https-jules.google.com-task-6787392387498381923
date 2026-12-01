package com.iptv.player4k.ui

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.fragment.app.Fragment
import androidx.fragment.app.activityViewModels
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.LinearLayoutManager
import com.iptv.player4k.R
import com.iptv.player4k.data.PlaybackQueue
import com.iptv.player4k.databinding.FragmentLiveBinding
import com.iptv.player4k.player.PlayerActivity
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Aba "Ao vivo": grupos + canais com o que está passando agora. */
class LiveFragment : Fragment(R.layout.fragment_live) {
    private val vm: MainViewModel by activityViewModels()
    private var b: FragmentLiveBinding? = null
    private lateinit var groupAdapter: GroupAdapter
    private lateinit var channelAdapter: ChannelAdapter
    private var lastGroup: String? = null
    private var lastQuery: String? = null

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        val b = FragmentLiveBinding.bind(view).also { this.b = it }
        val wide = resources.getBoolean(R.bool.wide_layout)
        groupAdapter = GroupAdapter(vertical = wide) { vm.selectGroup(it) }
        b.rvGroups.layoutManager = FocusLinearLayoutManager(
            requireContext(), if (wide) LinearLayoutManager.VERTICAL else LinearLayoutManager.HORIZONTAL,
        )
        b.rvGroups.adapter = groupAdapter
        b.rvGroups.itemAnimator = null

        channelAdapter = ChannelAdapter(
            // soltar o OK depois de segurá-lo (favoritar) não pode abrir o canal
            onClick = { pos -> if (android.os.SystemClock.uptimeMillis() >= ignoreClickUntil) play(pos) },
            onLongClick = { ch ->
                ignoreClickUntil = android.os.SystemClock.uptimeMillis() + 1_500
                val pos = channelAdapter.items.indexOf(ch)
                val added = vm.toggleFavorite(ch)
                Toast.makeText(requireContext(), if (added) R.string.fav_added else R.string.fav_removed, Toast.LENGTH_SHORT).show()
                // a lista é redesenhada: o foco volta ao mesmo canal (antes pulava para a lupa da barra)
                pendingFocus = pos
                this.b?.rvChannels?.postDelayed({ if (pendingFocus >= 0) { focusChannel(pendingFocus); pendingFocus = -1 } }, 600)
            },
        )
        val widthDp = resources.configuration.screenWidthDp
        val span = if (wide) ((widthDp - 260) / 420).coerceIn(1, 3) else 1
        b.rvChannels.layoutManager = FocusGridLayoutManager(requireContext(), span)
        b.rvChannels.adapter = channelAdapter
        b.rvChannels.setHasFixedSize(true)
        b.rvChannels.itemAnimator = null
        // controle: ◀ dos canais volta para o grupo SELECIONADO (não para o vizinho na mesma altura)
        b.rvGroups.viewTreeObserver.addOnGlobalFocusChangeListener(focusBack)

        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch { vm.state.collect(::render) }
                launch { vm.epg.collect { channelAdapter.setEpg(it.data) } }
                launch {
                    while (true) {
                        delay(30_000)
                        channelAdapter.tick()
                    }
                }
            }
        }
    }

    private val focusBack = android.view.ViewTreeObserver.OnGlobalFocusChangeListener { old, new ->
        val b = b ?: return@OnGlobalFocusChangeListener
        if (old == null || new == null) return@OnGlobalFocusChangeListener
        if (!isInside(old, b.rvChannels) || !isInside(new, b.rvGroups)) return@OnGlobalFocusChangeListener
        val sel = groupAdapter.indexOfSelected().takeIf { it >= 0 } ?: return@OnGlobalFocusChangeListener
        val holder = b.rvGroups.findViewHolderForAdapterPosition(sel)
        if (holder != null) { if (holder.itemView !== new) holder.itemView.requestFocus() }
        else { b.rvGroups.scrollToPosition(sel); b.rvGroups.post { b.rvGroups.findViewHolderForAdapterPosition(sel)?.itemView?.requestFocus() } }
    }

    private fun isInside(v: View, parent: View): Boolean {
        var p: android.view.ViewParent? = v.parent
        while (p != null) { if (p === parent) return true; p = p.parent }
        return false
    }

    private var ignoreClickUntil = 0L

    /** canal que deve receber o foco depois do próximo redesenho (favoritar) */
    private var pendingFocus = -1

    private fun focusChannel(pos: Int) {
        val rv = b?.rvChannels ?: return
        val n = channelAdapter.itemCount
        if (n == 0) return
        val p = pos.coerceIn(0, n - 1)
        rv.findViewHolderForAdapterPosition(p)?.itemView?.requestFocus()
            ?: run { rv.scrollToPosition(p); rv.post { rv.findViewHolderForAdapterPosition(p)?.itemView?.requestFocus() } }
    }

    override fun onDestroyView() {
        b?.rvGroups?.viewTreeObserver?.removeOnGlobalFocusChangeListener(focusBack)
        super.onDestroyView()
        b = null
    }

    /** escondida atrás de outra tela: não redesenha (redesenha ao aparecer) */
    private var pendingRender = false

    override fun onHiddenChanged(hidden: Boolean) {
        super.onHiddenChanged(hidden)
        if (!hidden && pendingRender) { pendingRender = false; render(vm.state.value) }
    }

    private fun render(s: UiState) {
        if (isHidden) { pendingRender = true; return }
        val b = b ?: return
        groupAdapter.submit(s.groups, s.selectedGroup)
        channelAdapter.submit(s.channels, s.favorites)
        if (pendingFocus >= 0) {
            val p = pendingFocus
            pendingFocus = -1
            b.rvChannels.post { focusChannel(p) }
        }
        // lista vazia (Favoritos 0) não recebe o foco "invisível" do controle
        b.rvChannels.isFocusable = s.channels.isNotEmpty()
        b.rvChannels.descendantFocusability = if (s.channels.isEmpty()) ViewGroup.FOCUS_BLOCK_DESCENDANTS else ViewGroup.FOCUS_AFTER_DESCENDANTS
        b.tvCount.text = resources.getQuantityString(R.plurals.channel_count, s.channels.size, s.channels.size)
        if (lastGroup != s.selectedGroup || lastQuery != s.query) {
            lastGroup = s.selectedGroup
            lastQuery = s.query
            b.rvChannels.scrollToPosition(0)
        }
    }

    private fun play(position: Int) {
        val list = channelAdapter.items
        if (position !in list.indices) return
        PlaybackQueue.set(vm.state.value.playlist, list)
        vm.addRecent(list[position])
        startActivity(Intent(requireContext(), PlayerActivity::class.java).putExtra(PlayerActivity.EXTRA_INDEX, position))
    }
}
