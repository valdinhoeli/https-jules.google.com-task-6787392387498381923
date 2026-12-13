/* =====================================================
   AUTOCOMPLETAR DA BUSCA (sugestões enquanto você digita)
   - Photon (komoot, dados do OpenStreetMap): grátis, feito para "busca enquanto digita".
     O servidor público pede uso moderado: só pedimos quando a pessoa para de digitar
     (450 ms), a partir de 3 letras, no máximo 1 por segundo, e guardamos as respostas.
   - Com a chave da TomTom: sugestões da TomTom (typeahead); se falhar, volta para o Photon.
   - O Nominatim NÃO é usado aqui: a política dele proíbe autocompletar. Ele continua na busca
     completa (Enter / "Buscar").
   ===================================================== */
const PHOTON_URL = 'https://photon.komoot.io/api/';
const AC_MIN = 3, AC_DELAY = 450, AC_GAP = 1000;
const BR_BBOX = '-74,-34,-28.6,5.3';
const acCache = new Map();
let acTimer = 0, acSeq = 0, acLast = 0, acCtl = null;

function acCancel() {
  clearTimeout(acTimer);
  acSeq++;
  if (acCtl) { try { acCtl.abort(); } catch (e) {} acCtl = null; }
}
/* Chamada a cada letra digitada: espera a pessoa parar de digitar */
function acSchedule(q) {
  acCancel();
  q = String(q || '').trim();
  if (q.length < AC_MIN) { if (tm.acShown) closeResults(); return; }
  const seq = acSeq;
  acTimer = setTimeout(() => acRun(q, seq), AC_DELAY);
}
const acPosKey = () => tm.pos ? tm.pos.lat.toFixed(2) + ',' + tm.pos.lng.toFixed(2) : '-';
async function acRun(q, seq) {
  if (navigator.onLine === false) return;
  const useTT = typeof ttUsable === 'function' && ttUsable();
  const key = (useTT ? 'tt|' : 'ph|') + normTxt(q) + '|' + acPosKey();
  let res = acCache.get(key);
  if (!res) {
    const wait = acLast + AC_GAP - Date.now();
    if (wait > 0) await sleep(wait);
    if (seq !== acSeq) return;
    acLast = Date.now();
    try {
      res = useTT ? await acTomTom(q).catch(() => null) : null;
      if (!res) res = await acPhoton(q);
    } catch (e) { return; } // sem sugestão: a busca completa (Enter) continua funcionando
    acCache.set(key, res);
    if (acCache.size > 40) acCache.delete(acCache.keys().next().value);
  }
  if (seq !== acSeq || $('tmQuery').value.trim() !== q) return;
  renderSearchResults(q, res.list, false, res.src);
  tm.acShown = true;
}
async function acFetchJson(url) {
  acCtl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => acCtl && acCtl.abort(), 8000);
  try {
    const r = await fetch(url, acCtl ? { signal: acCtl.signal } : {});
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return await r.json();
  } finally { clearTimeout(t); }
}
/* Posição só aproximada (~1 km) para priorizar o que está perto, sem mandar o ponto exato */
function acBias() {
  if (!tm.pos) return { lat: null, lng: null, br: true };
  return { lat: +tm.pos.lat.toFixed(2), lng: +tm.pos.lng.toFixed(2), br: inBrazil(tm.pos) };
}

/* ---------- Photon ---------- */
async function acPhoton(q) {
  const b = acBias();
  const url = `${PHOTON_URL}?q=${encodeURIComponent(q)}&limit=8${b.lat != null ? `&lat=${b.lat}&lon=${b.lng}&location_bias_scale=0.3` : ''}${b.br ? '&bbox=' + BR_BBOX : ''}`;
  const j = await acFetchJson(url);
  const fs = (j && j.features) || [];
  return { src: 'photon', list: fs.map((f, i) => photonToPlace(f, i, fs.length)).filter(Boolean) };
}
/* Resultado do Photon no mesmo formato do Nominatim (para usar a mesma nota, ícone e endereço) */
function photonToPlace(f, i, n) {
  const p = f.properties || {}, c = f.geometry && f.geometry.coordinates;
  if (!c || !isFinite(c[0]) || !isFinite(c[1])) return null;
  const t = p.type || '';
  const at = t === 'city' ? 'city' : t === 'state' ? 'state' : t === 'district' || t === 'locality' ? 'suburb' : t === 'street' ? 'road' : '';
  return {
    osm_type: p.osm_type || 'ph', osm_id: p.osm_id || i, lat: String(c[1]), lon: String(c[0]),
    name: p.name || (p.street ? p.street + (p.housenumber ? ', ' + p.housenumber : '') : ''),
    category: t === 'street' ? 'highway' : p.osm_key || '', type: p.osm_value || '', addresstype: at,
    place_rank: t === 'state' ? 8 : t === 'city' ? 16 : 30,
    importance: Math.max(0.05, 0.6 * (1 - i / Math.max(1, n))), // a ordem do Photon já considera a relevância
    address: { road: p.street || (t === 'street' ? p.name : ''), house_number: p.housenumber, suburb: p.district || p.locality, city: p.city || (t === 'city' ? p.name : ''), state: p.state, country: p.country }
  };
}

/* ---------- TomTom (com a chave do usuário) ---------- */
async function acTomTom(q) {
  const b = acBias();
  const url = `${TT_BASE}/search/2/search/${encodeURIComponent(q)}.json?key=${encodeURIComponent(ttKey())}&typeahead=true&limit=8&language=pt-BR${b.br ? '&countrySet=BR' : ''}${b.lat != null ? `&lat=${b.lat}&lon=${b.lng}` : ''}`;
  let j;
  try { j = await acFetchJson(url); } catch (e) { if (e.status) ttMark(e.status); throw e; }
  const rs = (j && j.results) || [];
  return { src: 'tomtom', list: rs.map((r, i) => ttToPlace(r, i, rs.length)).filter(Boolean) };
}
function ttToPlace(r, i, n) {
  const a = r.address || {}, poi = r.poi || {}, cats = (poi.categories || []).join(' ').toLowerCase(), pos = r.position || {};
  if (!isFinite(pos.lat) || !isFinite(pos.lon)) return null;
  let name = '', category = '', type = '', at = '';
  if (r.type === 'Geography') {
    at = r.entityType === 'Municipality' ? 'city' : r.entityType === 'CountrySubdivision' ? 'state' : /MunicipalitySubdivision|Neighbourhood/.test(r.entityType || '') ? 'suburb' : '';
    name = at === 'state' ? (a.countrySubdivisionName || a.countrySubdivision) : at === 'suburb' ? (a.municipalitySubdivision || a.freeformAddress) : (a.municipality || a.freeformAddress);
    category = 'place'; type = at;
  } else if (r.type === 'POI') {
    name = poi.name;
    if (/petrol|gas station|fuel/.test(cats)) { category = 'amenity'; type = 'fuel'; }
    else if (/hospital|clinic/.test(cats)) { category = 'amenity'; type = 'hospital'; }
    else if (/airport/.test(cats)) category = 'aeroway';
    else if (/shop|market|mall|store/.test(cats)) category = 'shop';
    else if (/tourist|museum|monument/.test(cats)) category = 'tourism';
    else category = 'poi';
  } else if (r.type === 'Street' || r.type === 'Cross Street') { name = a.streetName || a.freeformAddress; category = 'highway'; }
  else { name = [a.streetName, a.streetNumber].filter(Boolean).join(', ') || a.freeformAddress; category = 'building'; }
  if (!name) return null;
  return {
    osm_type: 'tt', osm_id: r.id || i, lat: String(pos.lat), lon: String(pos.lon), name, category, type, addresstype: at,
    place_rank: at === 'state' ? 8 : at === 'city' ? 16 : 30, importance: Math.max(0.05, 0.6 * (1 - i / Math.max(1, n))),
    address: { road: a.streetName, house_number: a.streetNumber, suburb: a.municipalitySubdivision, city: a.municipality, state: a.countrySubdivisionName || a.countrySubdivision, country: a.country }
  };
}
