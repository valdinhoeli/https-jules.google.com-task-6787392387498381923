/* =====================================================
   TOMTOM: trânsito ao vivo e rota com trânsito (opcional)
   Só funciona com a chave (API key) grátis do próprio usuário, em Configurações.
   Sem chave, chave recusada ou limite do dia: o app usa a rota grátis (OSRM/OpenStreetMap).
   ===================================================== */
const TT_BASE = 'https://api.tomtom.com';
const TRAFFIC_KEY = 'mg5_traffic';
let ttFail = { until: 0, why: '' }; // pausa depois de chave recusada (403) ou limite (429)
let ttTileErr = 0, ttTileOk = 0, ttTileWarned = false;

function ttKey() { return String(APP.settings.tomtomKey || '').trim(); }
function ttUsable() { return !!ttKey() && Date.now() > ttFail.until; }
function ttMark(status) {
  if (status === 401 || status === 403) { ttFail = { until: Date.now() + 10 * 60000, why: 'key' }; showToast('🚦 A TomTom recusou a chave: usando a rota grátis. Confira a chave em Configurações.', 'warning'); }
  else if (status === 429) { ttFail = { until: Date.now() + 30 * 60000, why: 'limit' }; showToast('🚦 Limite grátis da TomTom atingido: usando a rota grátis por enquanto.', 'warning'); }
}
async function ttFetch(url, ms = 12000) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
  try { return await fetch(url, ctl ? { signal: ctl.signal } : {}); } finally { clearTimeout(t); }
}

/* ---------- camada de trânsito no mapa ---------- */
function trafficWanted() { try { return localStorage.getItem(TRAFFIC_KEY) === '1'; } catch (e) { return false; } }
function toggleTraffic() {
  if (!ttKey()) {
    closeLayerMenu();
    showToast('🚦 Para ver o trânsito, cadastre a sua chave grátis da TomTom em Configurações', 'info');
    navigateTo('settings');
    setTimeout(() => { const el = $('setTomtomKey'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 150);
    return;
  }
  const on = !trafficWanted();
  try { if (on) localStorage.setItem(TRAFFIC_KEY, '1'); else localStorage.removeItem(TRAFFIC_KEY); } catch (e) {}
  applyTraffic();
  showToast(on ? '🚦 Trânsito ligado: verde livre, amarelo/laranja lento, vermelho parado' : '🚦 Trânsito desligado', 'info');
}
function applyTraffic() {
  const on = trafficWanted() && !!ttKey(), btn = $('gmTrafficBtn');
  if (btn) { btn.classList.toggle('active', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (typeof tm === 'undefined' || !tm.map) return;
  if (tm.traffic) { tm.traffic.remove(); tm.traffic = null; }
  if (!on) return;
  if (!tm.map.getPane('gmTraffic')) { const pn = tm.map.createPane('gmTraffic'); pn.style.zIndex = 360; pn.style.pointerEvents = 'none'; }
  const style = tm.layer === 'escuro' ? 'relative0-dark' : 'relative0';
  ttTileErr = 0; ttTileOk = 0;
  tm.traffic = L.tileLayer(`${TT_BASE}/traffic/map/4/tile/flow/${style}/{z}/{x}/{y}.png?key=${encodeURIComponent(ttKey())}&thickness=8&tileSize=256`, { pane: 'gmTraffic', maxZoom: 20, maxNativeZoom: 18, attribution: 'Trânsito © TomTom' })
    .on('tileload', () => { ttTileOk++; })
    .on('tileerror', () => {
      ttTileErr++;
      if (!ttTileOk && ttTileErr >= 3 && !ttTileWarned) { ttTileWarned = true; showToast('🚦 O trânsito não carregou (sem internet, chave inválida ou limite do dia)', 'warning'); }
    })
    .addTo(tm.map);
}

/* ---------- rota com trânsito ---------- */
function ttIcon(m) {
  m = m || '';
  if (/^ARRIVE/.test(m)) return '🏁';
  if (m === 'DEPART') return vehInfo().icon;
  if (/ROUNDABOUT/.test(m)) return '🔄';
  if (/UTURN/.test(m)) return '↩️';
  if (/(SHARP|TURN)_LEFT/.test(m)) return '⬅️';
  if (/(SHARP|TURN)_RIGHT/.test(m)) return '➡️';
  if (/LEFT/.test(m)) return '↖️';
  if (/RIGHT/.test(m)) return '↗️';
  return '⬆️';
}
/* Rota da TomTom no mesmo formato da rota do OSRM (pontos codificados + passo a passo) */
async function ttRoute(d, from, vias) {
  const ll = p => `${(p.lat != null ? p.lat : p[0]).toFixed(6)},${(p.lng != null ? p.lng : p[1]).toFixed(6)}`;
  const url = `${TT_BASE}/routing/1/calculateRoute/${[from, ...vias, d].map(ll).join(':')}/json?key=${encodeURIComponent(ttKey())}`
    + `&traffic=true&routeType=fastest&travelMode=${isCar() ? 'car' : 'motorcycle'}&instructionsType=text&language=pt-BR&computeTravelTimeFor=all`;
  const res = await ttFetch(url);
  if (!res.ok) {
    ttMark(res.status);
    const e = new Error('tomtom ' + res.status);
    e.noRoute = res.status === 400 || res.status === 404; // sem rota possível: a rota grátis também tenta
    throw e;
  }
  const j = await res.json(), r = j && j.routes && j.routes[0];
  if (!r || !r.legs) throw new Error('tomtom sem rota');
  const pts = [];
  r.legs.forEach(leg => (leg.points || []).forEach(p => pts.push([p.latitude, p.longitude])));
  if (pts.length < 2) throw new Error('tomtom sem pontos');
  // passo a passo: pontos de passagem não são manobras (a distância vai para a manobra anterior)
  const ins = ((r.guidance && r.guidance.instructions) || []).filter(i => i && i.point);
  const steps = [];
  ins.forEach((it, i) => {
    const dist = i + 1 < ins.length ? Math.max(0, ins[i + 1].routeOffsetInMeters - it.routeOffsetInMeters) : 0;
    if (/^WAYPOINT/.test(it.maneuver || '')) { if (steps.length) steps[steps.length - 1].dist += dist; return; }
    steps.push({ text: it.message || (/^ARRIVE/.test(it.maneuver || '') ? 'Você chegou ao destino' : 'Siga a rota'), icon: ttIcon(it.maneuver), lat: it.point.latitude, lng: it.point.longitude, dist });
  });
  const s = r.summary || {};
  const street = [...ins].reverse().find(i => i.street && !/^ARRIVE/.test(i.maneuver || ''));
  return {
    geometry: encodeRoute(pts), dist: s.lengthInMeters || 0, dur: s.travelTimeInSeconds || 0, steps, src: 'tomtom',
    wpName: street ? street.street : '',
    traffic: { delay: s.trafficDelayInSeconds || 0, free: s.noTrafficTravelTimeInSeconds || null, at: Date.now() }
  };
}
/* Texto do trânsito no painel da rota */
function trafficLine(p) {
  if (!p || !p.traffic) return '';
  const d = p.traffic.delay || 0;
  return d >= 60 ? `<div class="gm-traffic warn">🚦 +${fmtDur(d)} de trânsito no caminho</div>` : '<div class="gm-traffic ok">🚦 Trânsito livre no caminho</div>';
}

/* ---------- Configurações: testar a chave ---------- */
async function testTomtomKey() {
  const key = ($('setTomtomKey').value || '').trim(), st = $('ttStatus');
  if (!key) { st.textContent = 'Cole a chave primeiro.'; return; }
  st.textContent = '⏳ Testando...';
  const at = typeof tm !== 'undefined' && tm.pos ? tm.pos : { lat: -23.5505, lng: -46.6333 };
  try {
    const res = await ttFetch(`${TT_BASE}/traffic/services/4/flowSegmentData/absolute/10/json?point=${at.lat.toFixed(5)},${at.lng.toFixed(5)}&unit=KMPH&key=${encodeURIComponent(key)}`, 10000);
    if (res.ok || res.status === 400) { st.textContent = '✅ Chave funcionando. Toque em Salvar Configurações.'; st.className = 'hint tt-ok'; }
    else if (res.status === 401 || res.status === 403) { st.textContent = '❌ A TomTom recusou essa chave. Confira se copiou a chave inteira.'; st.className = 'hint tt-bad'; }
    else if (res.status === 429) { st.textContent = '⚠️ A chave funciona, mas o limite grátis do dia acabou.'; st.className = 'hint tt-bad'; }
    else { st.textContent = '⚠️ A TomTom respondeu com erro ' + res.status + '. Tente de novo mais tarde.'; st.className = 'hint tt-bad'; }
  } catch (e) { st.textContent = '📶 Sem conexão com a TomTom agora. Confira a internet.'; st.className = 'hint tt-bad'; }
}
