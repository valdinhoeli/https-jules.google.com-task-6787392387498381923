/* =====================================================
   SATÉLITE: data da foto e foto do Google (opcional)
   - Esri (padrão, grátis): mostra de quando é a foto do lugar que você está vendo (consulta o
     catálogo de imagens da Esri no centro do mapa, com zoom de rua, no máximo a cada 2,5 s).
     Se a foto tiver mais de 2 anos, avisa e oferece usar a do Google.
   - Google (só com a chave de quem usa o app, Map Tiles API): satélite com nomes de ruas,
     normalmente mais recente nas cidades. A chave fica no aparelho; a sessão do Google (vale cerca
     de 2 semanas) é guardada sem a chave. Créditos "Google Maps" + direitos das imagens no mapa.
     Se o Google recusar, volta sozinho para a Esri.
   ===================================================== */
const GSAT_BASE = 'https://tile.googleapis.com';
const GSAT_SESSION_KEY = 'mg5_gsat';
const SAT_OLD_DAYS = 730;
const SAT_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const satInfo = { timer: null, last: 0, cell: '', seq: 0, text: '', old: false, gCell: '', gAttr: '', gBadKey: '', gRetried: false };

function gsatKey() { return String(APP.settings.googleKey || '').trim(); }
function satHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function satUsesGoogle() { const k = gsatKey(); return !!k && satInfo.gBadKey !== satHash(k); }

/* ---------- sessão do Google ---------- */
function gsatCached(key) {
  try {
    const c = JSON.parse(localStorage.getItem(GSAT_SESSION_KEY) || 'null');
    if (c && c.k === satHash(key) && c.s && +c.exp - 3600 > Date.now() / 1000) return c.s;
  } catch (e) {}
  return null;
}
function gsatClear() { try { localStorage.removeItem(GSAT_SESSION_KEY); } catch (e) {} }
async function gsatCreate(key, ms = 10000) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), ms) : null;
  try {
    const res = await fetch(`${GSAT_BASE}/v1/createSession?key=${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined,
      // satélite com a camada de ruas e nomes por cima (igual ao "híbrido")
      body: JSON.stringify({ mapType: 'satellite', language: 'pt-BR', region: 'BR', layerTypes: ['layerRoadmap'] })
    });
    if (!res.ok) { const e = new Error('google ' + res.status); e.status = res.status; throw e; }
    const j = await res.json();
    if (!j || !j.session) throw new Error('google sem sessão');
    return j;
  } finally { if (t) clearTimeout(t); }
}
async function gsatSession() {
  const key = gsatKey();
  const c = gsatCached(key);
  if (c) return c;
  const j = await gsatCreate(key);
  try { localStorage.setItem(GSAT_SESSION_KEY, JSON.stringify({ k: satHash(key), s: j.session, exp: +j.expiry || Date.now() / 1000 + 86400 })); } catch (e) {}
  return j.session;
}
function gsatErrMsg(e) {
  const s = e && e.status;
  if (s === 400 || s === 401 || s === 403) return 'O Google recusou a chave do satélite (confira se a "Map Tiles API" está ativada). Usando a foto da Esri.';
  if (s === 429) return 'Limite do satélite do Google atingido por hoje. Usando a foto da Esri.';
  return 'Sem conexão com o satélite do Google agora. Usando a foto da Esri.';
}

/* chamado por setMapLayer no tipo Satélite */
function addSatelliteBase(seq, cfg) {
  satInfo.text = ''; satInfo.old = false; satInfo.cell = ''; satInfo.gCell = ''; satInfo.gAttr = '';
  if (!satUsesGoogle()) { addRasterBase(cfg.raster); satUpdateAttr(); satSchedule(300); return; }
  const key = gsatKey();
  gsatSession().then(session => {
    if (seq !== tm.layerSeq || !tm.map) return;
    tm.base = L.tileLayer(`${GSAT_BASE}/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(key)}`, { maxZoom: 21, maxNativeZoom: 20, attribution: '' }).addTo(tm.map);
    tm.base._gsat = true;
    let errs = 0, oks = 0;
    tm.base.on('tileload', () => { oks++; });
    // muitas falhas seguidas com internet: sessão vencida ou chave bloqueada → renova uma vez
    tm.base.on('tileerror', () => {
      if (++errs < 6 || oks > 0 || seq !== tm.layerSeq || satInfo.gRetried || navigator.onLine === false) return;
      satInfo.gRetried = true;
      gsatClear();
      setMapLayer('satelite', true);
    });
    satUpdateAttr();
    satSchedule(200);
  }).catch(e => {
    if (seq !== tm.layerSeq || !tm.map) return;
    if (e && (e.status === 400 || e.status === 401 || e.status === 403)) satInfo.gBadKey = satHash(key);
    showToast('🛰️ ' + gsatErrMsg(e), 'warning');
    addRasterBase(cfg.raster);
    satUpdateAttr();
    satSchedule(300);
  });
}

/* ---------- créditos e data da foto ---------- */
function satUpdateAttr() {
  if (!tm.map || !tm.map.attributionControl || tm.layer !== 'satelite') return;
  const ac = tm.map.attributionControl;
  if (satInfo.attrShown) ac.removeAttribution(satInfo.attrShown);
  let html = '';
  if (tm.base && tm.base._gsat) html = '<span class="gsat-logo">Google Maps</span>' + (satInfo.gAttr ? ' ' + escapeHtml(satInfo.gAttr) : '');
  else if (satInfo.text) html = `<a href="#" class="sat-date${satInfo.old ? ' old' : ''}" onclick="satDateTap();return false" title="Data da foto de satélite">🛰️ Foto de ${escapeHtml(satInfo.text)}${satInfo.old ? ' (antiga)' : ''}</a>`;
  satInfo.attrShown = html || null;
  if (html) ac.addAttribution(html);
}
function satSchedule(ms) {
  clearTimeout(satInfo.timer);
  satInfo.timer = setTimeout(satLookup, ms == null ? 1200 : ms);
}
function satOnMove() { if (tm.layer === 'satelite') satSchedule(); }
function satFmtDate(a) {
  let y, m;
  const d8 = String(a['DATE (YYYYMMDD)'] || '');
  if (/^\d{8}$/.test(d8)) { y = +d8.slice(0, 4); m = +d8.slice(4, 6); }
  else { const p = String(a.SRC_DATE2 || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (p) { m = +p[1]; y = +p[3]; } }
  if (!y || !m || m > 12) return null;
  return { text: `${SAT_MONTHS[m - 1]}/${y}`, date: new Date(y, m - 1, 15) };
}
async function satLookup() {
  if (!tm.map || tm.layer !== 'satelite') return;
  const z = tm.map.getZoom(), c = tm.map.getCenter();
  if (tm.base && tm.base._gsat) { gsatViewport(z); return; }
  if (z < 12) { if (satInfo.text) { satInfo.text = ''; satInfo.cell = ''; satUpdateAttr(); } return; } // longe: foto de baixa resolução sem data
  const cell = (c.lat / 0.01).toFixed(0) + ',' + (c.lng / 0.01).toFixed(0);
  if (cell === satInfo.cell) return;
  const wait = 2500 - (Date.now() - satInfo.last);
  if (wait > 0) { satSchedule(wait); return; }
  satInfo.last = Date.now();
  const seq = ++satInfo.seq, b = tm.map.getBounds(), sz = tm.map.getSize();
  const url = ESRI + 'World_Imagery/MapServer/identify?geometry=' + c.lng.toFixed(5) + ',' + c.lat.toFixed(5) +
    '&geometryType=esriGeometryPoint&sr=4326&layers=all:0&tolerance=0&mapExtent=' +
    [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(v => v.toFixed(5)).join(',') +
    '&imageDisplay=' + sz.x + ',' + sz.y + ',96&returnGeometry=false&f=json';
  try {
    const res = await fetch(url);
    const j = await res.json();
    if (seq !== satInfo.seq || tm.layer !== 'satelite') return;
    const r = (j.results || []).find(x => x.attributes);
    const d = r ? satFmtDate(r.attributes) : null;
    satInfo.cell = cell;
    satInfo.text = d ? d.text : '';
    satInfo.old = !!d && (Date.now() - d.date) / 86400000 > SAT_OLD_DAYS;
    satInfo.src = r ? String(r.attributes.SOURCE || '') : '';
    satUpdateAttr();
  } catch (e) { /* sem internet: fica sem a data */ }
}
async function gsatViewport(z) {
  const b = tm.map.getBounds(), key = gsatKey(), session = gsatCached(key);
  if (!session) return;
  const cell = z + ':' + (b.getCenter().lat / 0.05).toFixed(0) + ',' + (b.getCenter().lng / 0.05).toFixed(0);
  if (cell === satInfo.gCell) return;
  satInfo.gCell = cell;
  try {
    const q = `session=${encodeURIComponent(session)}&key=${encodeURIComponent(key)}&zoom=${Math.min(22, Math.round(z))}&north=${b.getNorth().toFixed(5)}&south=${b.getSouth().toFixed(5)}&east=${b.getEast().toFixed(5)}&west=${b.getWest().toFixed(5)}`;
    const res = await fetch(`${GSAT_BASE}/tile/v1/viewport?${q}`);
    if (!res.ok) return;
    const j = await res.json();
    satInfo.gAttr = String(j.copyright || '').slice(0, 160);
    satUpdateAttr();
  } catch (e) {}
}
function satDateTap() {
  const t = satInfo.text ? `A foto de satélite deste lugar é de ${satInfo.text}${satInfo.src ? ' (' + satInfo.src + ')' : ''}.` : '';
  if (satInfo.old && !gsatKey()) {
    if (confirm(`${t}\n\nA Esri ainda não tem uma foto mais nova daqui. Quer usar a foto de satélite do Google, que costuma ser mais recente? Precisa de uma chave grátis do Google (veja em Configurações).`)) openGsatSettings();
  } else showToast('🛰️ ' + (t || 'Sem data para esta foto.') + (satInfo.old ? ' É a mais recente que a Esri tem daqui.' : ''), 'info');
}
function openGsatSettings() {
  navigateTo('settings');
  setTimeout(() => { const el = $('setGoogleKey'); if (el) { const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ block: 'center' }); el.focus(); } }, 150);
}

/* ---------- configurações ---------- */
async function testGoogleKey() {
  const key = ($('setGoogleKey').value || '').trim(), st = $('gsatStatus');
  if (!key) { st.textContent = 'Cole a chave primeiro.'; st.className = 'hint'; return; }
  st.textContent = '⏳ Testando...'; st.className = 'hint';
  try {
    await gsatCreate(key);
    st.textContent = '✅ Chave funcionando. Toque em Salvar Configurações e escolha "Satélite" no mapa.'; st.className = 'hint tt-ok';
  } catch (e) {
    const s = e && e.status;
    st.textContent = s === 400 || s === 401 || s === 403 ? '❌ O Google recusou essa chave. Confira se copiou a chave inteira e se a "Map Tiles API" está ativada no projeto.'
      : s === 429 ? '⚠️ A chave funciona, mas o limite do dia acabou.'
      : s ? '⚠️ O Google respondeu com erro ' + s + '. Tente de novo mais tarde.' : '📶 Sem conexão com o Google agora. Confira a internet.';
    st.className = 'hint tt-bad';
  }
}
/* depois de salvar: chave nova → sessão nova e mapa refeito */
function applySatelliteSettings(oldKey) {
  if (oldKey === gsatKey()) return;
  gsatClear();
  satInfo.gBadKey = ''; satInfo.gRetried = false;
  if (tm.map && tm.layer === 'satelite') setMapLayer('satelite', true);
}
