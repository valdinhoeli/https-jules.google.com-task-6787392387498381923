/* =====================================================
   AVISO DE EXCESSO DE VELOCIDADE (por voz e na tela)
   Limite usado, nesta ordem:
   1. radar à frente com limite (o aviso do radar já fala "Reduza!");
   2. limite da via onde você está (etiqueta maxspeed do OpenStreetMap, buscada pela API Overpass
      em volta de você enquanto grava a viagem: no máximo a cada ~350 m e 15 s);
   3. o seu limite pessoal (Configurações), se você definiu um.
   Só avisa gravando a viagem, depois de passar do limite por ~3 s (evita ruído do GPS), e repete
   no máximo a cada 30 s enquanto continuar acima. Volta ao normal ao ficar 2 km/h abaixo.
   ===================================================== */
const SPD = { ways: [], at: null, busy: false, over: null, since: 0, lastSaid: 0, lastKey: '' };
const SPD_SUSTAIN = 3000, SPD_REPEAT = 30000, SPD_QUERY_M = 350, SPD_QUERY_MS = 15000, SPD_RADIUS = 400;

function speedAlertOn() { return APP.settings.speedAlert !== false; }
/* Folga sobre o limite antes de avisar (GPS e velocímetro variam um pouco) */
function speedTol(max) { return Math.max(3, Math.round(max * 0.05)); }

/* ---------- limite da via (OpenStreetMap) ---------- */
async function fetchRoadLimits(pos) {
  if (SPD.busy) return;
  SPD.busy = true;
  SPD.at = { lat: pos.lat, lng: pos.lng, t: Date.now() };
  // posição arredondada (~100 m): basta para achar as vias em volta
  const la = pos.lat.toFixed(3), lo = pos.lng.toFixed(3);
  try {
    const els = await overpass(`[out:json][timeout:10];way(around:${SPD_RADIUS},${la},${lo})[highway][maxspeed];out tags geom;`, 12000);
    SPD.ways = els.filter(e => e.type === 'way' && Array.isArray(e.geometry) && e.geometry.length > 1).map(e => ({
      id: e.id, max: parseMaxspeed(e.tags && e.tags.maxspeed), name: (e.tags && (e.tags.name || e.tags.ref)) || '',
      pts: e.geometry.map(g => [g.lat, g.lon])
    })).filter(w => w.max >= 10 && w.max <= 150).slice(0, 400);
  } catch (e) { /* sem internet ou servidor ocupado: tenta de novo depois */ }
  finally { SPD.busy = false; }
}
function maybeFetchRoadLimits(pos, spd) {
  if (!pos || spd < 15 || SPD.busy || navigator.onLine === false) return;
  if (SPD.at && distanceM(SPD.at, pos) < SPD_QUERY_M) return;
  if (SPD.at && Date.now() - SPD.at.t < SPD_QUERY_MS) return;
  fetchRoadLimits(pos);
}
/* Via mais perto (até 20 m) e no mesmo sentido do movimento */
function roadLimitAt(pos, heading) {
  if (!pos || !SPD.ways.length) return null;
  const kx = 111320 * Math.cos(pos.lat * Math.PI / 180), ky = 110540;
  let best = null;
  SPD.ways.forEach(w => {
    for (let i = 0; i < w.pts.length - 1; i++) {
      const a = w.pts[i], b = w.pts[i + 1];
      const ax = (a[1] - pos.lng) * kx, ay = (a[0] - pos.lat) * ky, dx = (b[1] - a[1]) * kx, dy = (b[0] - a[0]) * ky, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d > 20 || (best && d >= best.d)) continue;
      if (heading != null) { // a via tem que seguir o seu sentido (ida ou volta)
        const ang = angDiff(heading, bearingTo({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }));
        if (ang > 40 && ang < 140) continue;
      }
      best = { d, max: w.max, name: w.name, id: w.id };
    }
  });
  return best;
}

/* ---------- a cada posição ---------- */
function speedAlertTick(spd, near) {
  const st = tripRecorder().status();
  if (!st.active || !speedAlertOn() || !tm.pos) { SPD.over = null; SPD.since = 0; return null; }
  maybeFetchRoadLimits(tm.pos, spd);
  const road = roadLimitAt(tm.pos, curHeading());
  const personal = +APP.settings.speedMax || 0;
  // radar com limite à frente: o aviso do radar cuida da fala
  if (near && near.r.max) { SPD.over = null; SPD.since = 0; return road; }
  let over = null;
  if (road && spd > road.max + speedTol(road.max)) over = { kind: 'road', max: road.max };
  else if (personal && spd > personal) over = { kind: 'personal', max: personal };
  const now = Date.now();
  if (!over) {
    // só "desarma" quando fica um pouco abaixo (evita ligar/desligar perto do limite)
    if (SPD.over && spd < SPD.over.max - 2) { SPD.over = null; SPD.since = 0; SPD.lastKey = ''; }
    else if (!SPD.over) SPD.since = 0;
    return road;
  }
  const key = over.kind + ':' + over.max;
  if (!SPD.over || SPD.over.max !== over.max || SPD.over.kind !== over.kind) { SPD.over = over; SPD.since = now; }
  if (now - SPD.since >= SPD_SUSTAIN && (SPD.lastKey !== key || now - SPD.lastSaid >= SPD_REPEAT)) {
    SPD.lastKey = key; SPD.lastSaid = now;
    vibrate([200, 100, 200]);
    if (voiceOn()) speak(over.kind === 'road'
      ? `Atenção, velocidade acima do limite. Limite de ${over.max} quilômetros por hora.`
      : `Atenção, você passou de ${over.max} quilômetros por hora.`);
  }
  return road;
}
