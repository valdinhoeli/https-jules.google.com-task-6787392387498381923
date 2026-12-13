/* =====================================================
   NAVEGAÇÃO POR VOZ (português do Brasil)
   - App Android: leitor de voz do próprio Android (AndroidBridge.speak), que abaixa a música
     enquanto fala. No navegador: speechSynthesis com voz pt-BR.
   - Fala só navegando (rota + viagem gravando): início, avisos antes de cada manobra (um mais longe,
     outro perto; a distância depende da velocidade), saiu da rota, rota recalculada, radar e chegada.
   - A tela fica ligada durante a navegação (a voz depende do app aberto).
   ===================================================== */
const voice = { plan: null, dest: null, said: new Set(), off: false, offPending: false, arrived: false, radar: null, log: [], screen: false, wake: null };

function voiceOn() { return APP.settings.voiceNav !== false; }
function voiceClean(t) {
  return String(t || '').replace(/\p{Extended_Pictographic}|️|‍/gu, '').replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
}
const lowerFirst = t => t ? t.charAt(0).toLowerCase() + t.slice(1) : t;
const upperFirst = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;

/* Distância falada: "300 metros", "1,5 quilômetro", "2 quilômetros" */
function spokenDist(m) {
  if (m >= 950) {
    const km = Math.round(m / 100) / 10;
    return `${String(km).replace('.', ',')} quilômetro${km >= 2 ? 's' : ''}`;
  }
  const r = m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50;
  return `${r} metros`;
}
/* Tempo falado: "25 minutos", "1 hora e 10 minutos" */
function spokenDur(sec) {
  const min = Math.max(1, Math.round(sec / 60)), h = Math.floor(min / 60), m = min % 60;
  const hs = h ? `${h} hora${h > 1 ? 's' : ''}` : '', ms = m ? `${m} minuto${m > 1 ? 's' : ''}` : '';
  return [hs, ms].filter(Boolean).join(' e ');
}

let ptVoiceCache = null;
function ptVoice() {
  if (ptVoiceCache || typeof speechSynthesis === 'undefined') return ptVoiceCache;
  const vs = speechSynthesis.getVoices() || [];
  ptVoiceCache = vs.find(v => /^pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null;
  return ptVoiceCache;
}
/* Fala (sempre respeitando a opção do usuário) */
function speak(text, flush = true, force = false) {
  if (!voiceOn() && !force) return false;
  text = voiceClean(text);
  if (!text) return false;
  voice.log.push(text);
  if (voice.log.length > 30) voice.log.shift();
  if (window.AndroidBridge && window.AndroidBridge.speak) { try { window.AndroidBridge.speak(text, !!flush); } catch (e) {} return true; }
  if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR'; u.rate = 1; u.pitch = 1;
      const v = ptVoice(); if (v) u.voice = v;
      if (flush) speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) {}
    return true;
  }
  return false;
}
function stopSpeaking() {
  if (window.AndroidBridge && window.AndroidBridge.stopSpeaking) { try { window.AndroidBridge.stopSpeaking(); } catch (e) {} }
  else if (typeof speechSynthesis !== 'undefined') { try { speechSynthesis.cancel(); } catch (e) {} }
}

/* ---------- a cada atualização da navegação ---------- */
function voiceTick(p, prog, next, off, arrived) {
  if (!voiceOn() || !p || !prog) return;
  if (voice.plan !== p.at) { // rota nova: começo, recálculo depois de sair da rota, ou atualização do trânsito
    const newDest = voice.dest !== p.dest.name || voice.plan == null;
    const recalc = voice.offPending;
    voice.plan = p.at; voice.said = new Set(); voice.arrived = false; voice.off = false; voice.offPending = false;
    voice.dest = p.dest.name;
    if (newDest) { speak(`Iniciando a rota até ${p.dest.name}. Chegada em cerca de ${spokenDur(p.dur * (prog.remain / (prog.total || 1)))}.`); voiceCheckAndroid(); }
    else if (recalc) speak('Rota recalculada.');
    // primeiro trecho longo: "Siga por 2 quilômetros"
    if (next && !arrived) {
      const d = next.at - prog.along;
      if (d > voiceFar()) { speak(`Siga por ${spokenDist(d)}.`, false); voice.said.add(p.steps.indexOf(next) + ':s'); }
    }
  }
  if (arrived) {
    if (!voice.arrived) { voice.arrived = true; speak(`Você chegou ao destino, ${p.dest.name}.`); }
    return;
  }
  if (off) {
    if (!voice.off) { voice.off = true; voice.offPending = true; speak('Você saiu da rota. Volte para a rota ou aguarde o recálculo.'); }
    return;
  }
  if (voice.off) { voice.off = false; voice.offPending = false; } // voltou para a rota sozinho
  if (!next) return;
  const i = p.steps.indexOf(next), d = next.at - prog.along, far = voiceFar(), near = voiceNear();
  const isArrive = /chegou|chega ao destino/i.test(next.text) || next.icon === '🏁';
  const txt = voiceClean(next.text);
  if (d <= near) {
    if (!voice.said.has(i + ':n')) {
      voice.said.add(i + ':n'); voice.said.add(i + ':f');
      speak(isArrive ? 'O destino está logo à frente.' : upperFirst(txt) + '.');
    }
  } else if (d <= far && d > near * 1.6 && !voice.said.has(i + ':f')) {
    voice.said.add(i + ':f');
    speak(isArrive ? `Em ${spokenDist(d)}, você chega ao destino.` : `Em ${spokenDist(d)}, ${lowerFirst(txt)}.`, false);
  }
}
/* Distâncias dos avisos pela velocidade: mais rápido, avisa antes */
function voiceSpeedKmh() { return tm.pos && tm.pos.spd != null ? tm.pos.spd * 3.6 : 40; }
function voiceFar() { const v = voiceSpeedKmh(); return v > 70 ? 1500 : v > 45 ? 800 : 400; }
function voiceNear() { const v = voiceSpeedKmh(); return v > 70 ? 300 : v > 45 ? 160 : 90; }

/* Radar: fala uma vez por radar (e de novo se estiver acima do limite) */
function voiceRadar(r, d, over) {
  if (!voiceOn() || !(tm.plan && tripRecorder().status().active)) return;
  const key = r.id + (over ? ':o' : '');
  if (voice.radar === key) return;
  const first = !voice.radar || !voice.radar.startsWith(r.id);
  voice.radar = key;
  if (over) speak(r.max ? `Reduza! Radar com limite de ${r.max} quilômetros por hora.` : 'Reduza! Radar à frente.');
  else if (first) speak(r.max ? `Radar em ${spokenDist(d)}. Limite de ${r.max} quilômetros por hora.` : `Fiscalização eletrônica em ${spokenDist(d)}.`, false);
}

/* Tela ligada enquanto navega (a voz depende do app aberto) */
function navScreenOn(on) {
  if (voice.screen === on) return;
  voice.screen = on;
  if (window.AndroidBridge && window.AndroidBridge.keepScreenOn) { try { window.AndroidBridge.keepScreenOn(on); } catch (e) {} return; }
  try {
    if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { voice.wake = w; }).catch(() => {});
    else if (!on && voice.wake) { voice.wake.release(); voice.wake = null; }
  } catch (e) {}
}
/* Navegação terminou (rota cancelada ou viagem encerrada): zera o estado da voz */
function voiceReset() {
  voice.plan = null; voice.dest = null; voice.said = new Set(); voice.off = false; voice.offPending = false; voice.arrived = false; voice.radar = null;
}

/* ---------- botão do mapa e Configurações ---------- */
function toggleVoice() {
  APP.settings.voiceNav = !voiceOn();
  persist();
  renderVoiceBtn();
  if (voiceOn()) { speak('Navegação por voz ligada.'); voiceCheckAndroid(); }
  else { stopSpeaking(); showToast('🔇 Navegação por voz desligada', 'info'); }
  if ($('setVoiceNav')) $('setVoiceNav').checked = voiceOn();
}
function renderVoiceBtn() {
  const b = $('gmVoiceBtn');
  if (!b) return;
  b.classList.toggle('hidden', !tm.plan);
  b.textContent = voiceOn() ? '🔊' : '🔇';
  b.setAttribute('aria-label', voiceOn() ? 'Desligar a voz' : 'Ligar a voz');
  b.setAttribute('aria-pressed', voiceOn() ? 'true' : 'false');
}
function testVoice() {
  const ok = speak('Em 300 metros, vire à direita na Avenida Paulista.', true, true);
  if (!ok) showToast('Este navegador não tem voz. No app Android, a voz funciona.', 'warning');
  voiceCheckAndroid(true);
}
/* No Android, avisa se falta a voz em português (e leva às configurações de voz) */
function voiceCheckAndroid(fromTest) {
  const el = $('voiceStatus');
  if (!(window.AndroidBridge && window.AndroidBridge.ttsStatus)) { if (el) el.textContent = ''; return; }
  const check = (tries) => {
    let st = 'none';
    try { st = window.AndroidBridge.ttsStatus(); } catch (e) {}
    if (st === 'init' && tries > 0) { setTimeout(() => check(tries - 1), 500); return; }
    const msg = st === 'ok' ? (fromTest ? '✅ Voz em português funcionando.' : '')
      : st === 'missing' ? '⚠️ Falta a voz em português no celular. Toque em "Instalar voz".'
      : st === 'none' ? '⚠️ O celular não tem leitor de voz. Instale o "Speech Services by Google" na Play Store.' : '';
    if (el) { el.innerHTML = msg + (st === 'missing' || st === 'none' ? ' <button type="button" class="btn btn-sm btn-secondary" onclick="AndroidBridge.openTtsSettings()">Instalar voz</button>' : ''); }
    if ((st === 'missing' || st === 'none') && !fromTest) showToast(msg, 'warning');
  };
  check(6);
}
