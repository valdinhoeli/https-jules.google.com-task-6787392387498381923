// Testa a TomTom (opcional): chave em Configurações, camada de trânsito no mapa, rota com trânsito
// (moto/carro, pontos de passagem), atualização do trânsito navegando e volta para a rota grátis
// com chave recusada ou limite. As respostas da TomTom e do OSRM são simuladas (sem internet).
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const enc = pts => { let o = '', pa = 0, pb = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }; pts.forEach(([a, b]) => { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); o += e(A - pa) + e(B - pb); pa = A; pb = B; }); return o; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route('https://overpass-api.de/**', r => r.fulfill(J({ elements: [] })));
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill(J([])));
  const osrm = [], tt = { tiles: [], routes: [], flow: [] };
  let ttStatus = 200;
  await ctx.route('https://routing.openstreetmap.de/**', r => {
    osrm.push(r.request().url());
    r.fulfill(J({ code: 'Ok', waypoints: [{ name: 'A' }, { name: 'Rua OSRM' }], routes: [{ distance: 2000, duration: 300, geometry: enc([[-23.5345, -46.63], [-23.52, -46.63]]), legs: [{ steps: [
      { distance: 2000, name: 'Rua A', maneuver: { type: 'depart', location: [-46.63, -23.5345] } },
      { distance: 0, name: '', maneuver: { type: 'arrive', location: [-46.63, -23.52] } }] }] }] }));
  });
  await ctx.route('https://api.tomtom.com/**', r => {
    const u = r.request().url();
    if (u.includes('/traffic/map/')) { tt.tiles.push(u); return r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); }
    if (u.includes('/flowSegmentData/')) { tt.flow.push(u); return r.fulfill(u.includes('key=ruim') ? { status: 403, headers: { 'access-control-allow-origin': '*' }, body: 'Forbidden' } : J({ flowSegmentData: { currentSpeed: 32, freeFlowSpeed: 50 } })); }
    tt.routes.push(u);
    if (ttStatus !== 200) return r.fulfill({ status: ttStatus, headers: { 'access-control-allow-origin': '*' }, body: 'x' });
    const locs = u.split('/calculateRoute/')[1].split('/json')[0].split(':');
    const legs = [], ins = [];
    let off = 0;
    for (let k = 0; k < locs.length - 1; k++) {
      const [a1, o1] = locs[k].split(',').map(Number), [a2, o2] = locs[k + 1].split(',').map(Number);
      legs.push({ points: [{ latitude: a1, longitude: o1 }, { latitude: (a1 + a2) / 2, longitude: o1 }, { latitude: a2, longitude: o2 }] });
      ins.push({ routeOffsetInMeters: off, point: { latitude: a1, longitude: o1 }, maneuver: k ? 'WAYPOINT_REACHED' : 'DEPART', message: k ? 'Você passou pelo ponto' : 'Saia pela Rua Augusta', street: 'Rua Augusta' });
      ins.push({ routeOffsetInMeters: off + 800, point: { latitude: (a1 + a2) / 2, longitude: o1 }, maneuver: 'TURN_RIGHT', message: 'Vire à direita na Avenida Paulista', street: 'Avenida Paulista' });
      off += 1500;
    }
    const [al, ol] = locs[locs.length - 1].split(',').map(Number);
    ins.push({ routeOffsetInMeters: off, point: { latitude: al, longitude: ol }, maneuver: 'ARRIVE', message: 'Você chegou ao destino' });
    r.fulfill(J({ routes: [{ summary: { lengthInMeters: off, travelTimeInSeconds: 1140, trafficDelayInSeconds: 420, noTrafficTravelTimeInSeconds: 720 }, legs, guidance: { instructions: ins } }] }));
  });
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -23.5345, longitude: -46.63, accuracy: 8 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(URL);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(200);
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));

  // ---- sem chave: rota grátis e o botão de trânsito leva às Configurações
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(600);
  await p.evaluate(() => selectDestination({ name: 'Destino', lat: -23.52, lng: -46.63 })); await p.waitForTimeout(500);
  let pl = await p.evaluate(() => ({ src: tm.plan.src, traffic: tm.plan.traffic, panel: $('tmRoute').textContent, hint: $('tmSteps').textContent }));
  assert(osrm.length === 1 && tt.routes.length === 0 && pl.src === 'osrm' && !pl.traffic && !pl.panel.includes('🚦') && pl.hint.includes('OSRM'), 'sem chave: usa a rota grátis (OSRM), sem pedir nada à TomTom');
  await p.evaluate(() => clearRoute(true));
  await p.click('#gmLayerBtn'); await p.waitForTimeout(100);
  assert(await p.isVisible('#gmTrafficBtn'), 'menu do tipo de mapa tem "Trânsito ao vivo"');
  await p.click('#gmTrafficBtn'); await p.waitForTimeout(300);
  assert(await p.evaluate(() => currentPage === 'settings' && document.activeElement === $('setTomtomKey')) && (await toasts()).includes('chave grátis da TomTom') && tt.tiles.length === 0, 'sem chave: o trânsito pede a chave e abre as Configurações');

  // ---- chave: testar e salvar
  assert(await p.evaluate(() => $('page-settings').textContent.includes('developer.tomtom.com') && $('page-settings').textContent.includes('não pede cartão')), 'Configurações explicam como conseguir a chave grátis');
  await p.fill('#setTomtomKey', 'ruim'); await p.click('#page-settings .input-row button >> text=Testar'); await p.waitForTimeout(300);
  assert((await p.textContent('#ttStatus')).includes('recusou'), 'testar chave errada avisa que foi recusada');
  await p.fill('#setTomtomKey', '  chave-ok-123  '); await p.click('#page-settings .input-row button >> text=Testar'); await p.waitForTimeout(300);
  assert((await p.textContent('#ttStatus')).includes('Chave funcionando') && tt.flow.length === 2 && tt.flow[1].includes('key=chave-ok-123'), 'testar chave certa confirma');
  await p.click('#page-settings form button[type=submit]'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => APP.settings.tomtomKey === 'chave-ok-123' && JSON.parse(localStorage.getItem('mg5_state')).settings.tomtomKey === 'chave-ok-123'), 'chave salva (sem espaços)');

  // ---- camada de trânsito
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(500);
  await p.click('#gmLayerBtn'); await p.click('#gmTrafficBtn'); await p.waitForTimeout(600);
  let lay = await p.evaluate(() => ({ on: !!tm.traffic, btn: $('gmTrafficBtn').classList.contains('active'), pressed: $('gmTrafficBtn').getAttribute('aria-pressed'), attr: document.querySelector('#tripMap .leaflet-control-attribution').textContent, saved: localStorage.getItem('mg5_traffic') }));
  assert(lay.on && lay.btn && lay.pressed === 'true' && lay.saved === '1' && lay.attr.includes('TomTom'), 'trânsito ligado no mapa, com o crédito da TomTom');
  assert(tt.tiles.length > 0 && tt.tiles.every(u => u.includes('/traffic/map/4/tile/flow/relative0/') && u.includes('key=chave-ok-123')), `blocos de trânsito pedidos à TomTom (${tt.tiles.length})`);
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/tt_layer.png' }); }
  const n0 = tt.tiles.length;
  await p.evaluate(() => setMapLayer('escuro')); await p.waitForTimeout(600);
  assert(tt.tiles.slice(n0).some(u => u.includes('/flow/relative0-dark/')) && await p.evaluate(() => !!tm.traffic), 'mapa escuro usa o trânsito no estilo escuro');
  await p.reload(); await p.waitForTimeout(400); await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(600);
  assert(await p.evaluate(() => !!tm.traffic && $('gmTrafficBtn').classList.contains('active')), 'trânsito continua ligado depois de reabrir');
  await p.evaluate(() => setMapLayer('padrao'));

  // ---- rota com trânsito (moto)
  await p.evaluate(() => selectDestination({ name: 'Destino', lat: -23.52, lng: -46.63 })); await p.waitForTimeout(600);
  let ru = tt.routes[tt.routes.length - 1];
  assert(ru.includes('/routing/1/calculateRoute/-23.534500,-46.630000:-23.520000,-46.630000/json') && ru.includes('traffic=true') && ru.includes('travelMode=motorcycle') && ru.includes('language=pt-BR') && ru.includes('instructionsType=text'), 'rota pedida à TomTom com trânsito, modo moto e em português');
  pl = await p.evaluate(() => ({ src: tm.plan.src, dur: tm.plan.dur, traffic: tm.plan.traffic, steps: tm.plan.steps.map(s => s.icon + ' ' + s.text), panel: $('tmRoute').textContent, hint: $('tmSteps').textContent, pts: tm.route.getLatLngs().length }));
  pl.osrm = osrm.length;
  assert(pl.src === 'tomtom' && pl.dur === 1140 && pl.traffic.delay === 420 && pl.osrm === 1, 'rota da TomTom usada (sem chamar o OSRM)');
  assert(pl.panel.includes('19 min') && pl.panel.includes('🚦 +7 min de trânsito'), 'painel mostra o tempo com trânsito e o atraso (' + pl.panel.replace(/\s+/g, ' ').slice(0, 80) + ')');
  assert(JSON.stringify(pl.steps) === JSON.stringify(['🏍️ Saia pela Rua Augusta', '➡️ Vire à direita na Avenida Paulista', '🏁 Você chegou ao destino']) && pl.hint.includes('TomTom') && pl.pts === 3, 'passo a passo da TomTom em português');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.waitForTimeout(200); await p.screenshot({ path: SHOTS + '/tt_route.png' }); }
  // sem trânsito: "trânsito livre"
  assert(await p.evaluate(() => trafficLine({ traffic: { delay: 20 } }).includes('Trânsito livre')), 'sem atraso mostra "trânsito livre"');

  // ---- rota guardada: o trânsito continua no painel depois de reabrir
  await p.reload(); await p.waitForTimeout(400); await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(500);
  assert(await p.evaluate(() => tm.plan && tm.plan.src === 'tomtom' && $('tmRoute').textContent.includes('de trânsito')), 'rota com trânsito guardada ao reabrir');

  // ---- navegando: atualiza o trânsito a cada 10 minutos
  await p.click('#tmStartBtn'); await p.waitForTimeout(300);
  let nr = tt.routes.length;
  await p.evaluate(() => { tm.lastCalc = Date.now() - 11 * 60000; renderRoutePanel(); }); await p.waitForTimeout(500);
  assert(tt.routes.length === nr + 1 && (await p.textContent('#tmRoute')).includes('de trânsito'), 'navegando: trânsito e chegada atualizados depois de 10 min');
  nr = tt.routes.length;
  await p.evaluate(() => renderRoutePanel()); await p.waitForTimeout(200);
  assert(tt.routes.length === nr, 'não pede de novo antes de 10 min');
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); clearRoute(true); renderRides(); });

  // ---- carro e pontos de passagem
  await p.evaluate(() => {
    APP.vehicles[0].kind = 'carro'; renderAll();
    const pts = []; for (let i = 0; i <= 20; i++) pts.push([-23.545 + i * 0.0005, -46.64]); for (let i = 1; i <= 20; i++) pts.push([-23.535, -46.64 + i * 0.0005]);
    APP.rides.push({ id: 900001, start: Date.now() - 864e5, end: Date.now() - 863e5, date: addDays(todayStr(), -1), dist: 2.1, duration: 600, moving: 500, maxSpd: 40, cost: 0, route: encodeRoute(pts), name: 'Casa → Oficina', purpose: 'pessoal' }); persist();
  });
  await ctx.setGeolocation({ latitude: -23.545, longitude: -46.64, accuracy: 8 }); await p.waitForTimeout(300);
  await p.evaluate(() => replayRide(900001, 'same')); await p.waitForTimeout(800);
  ru = tt.routes[tt.routes.length - 1];
  const locs = ru.split('/calculateRoute/')[1].split('/json')[0].split(':');
  pl = await p.evaluate(() => ({ steps: tm.plan.steps.map(s => s.text), src: tm.plan.src }));
  assert(ru.includes('travelMode=car') && locs.length === 4 && locs[3] === '-23.535000,-46.630000', 'carro: modo carro e os pontos de passagem do percurso gravado');
  assert(pl.src === 'tomtom' && !pl.steps.some(t => t.includes('passou pelo ponto')) && pl.steps.filter(t => t.includes('chegou')).length === 1, 'pontos de passagem não viram manobras no passo a passo');
  await p.evaluate(() => clearRoute(true));

  // ---- chave recusada: volta para a rota grátis e pausa a TomTom
  ttStatus = 403;
  let o0 = osrm.length, t0 = tt.routes.length;
  await p.evaluate(() => selectDestination({ name: 'Destino', lat: -23.52, lng: -46.63 })); await p.waitForTimeout(600);
  pl = await p.evaluate(() => ({ src: tm.plan.src, panel: $('tmRoute').textContent }));
  assert(tt.routes.length === t0 + 1 && osrm.length === o0 + 1 && pl.src === 'osrm' && (await toasts()).includes('recusou a chave'), 'chave recusada: avisa e usa a rota grátis');
  await p.evaluate(() => clearRoute(true));
  await p.evaluate(() => selectDestination({ name: 'Destino', lat: -23.52, lng: -46.63 })); await p.waitForTimeout(500);
  assert(tt.routes.length === t0 + 1 && osrm.length === o0 + 2, 'depois de recusada, não insiste na TomTom por um tempo');
  // limite do dia
  ttStatus = 429;
  await p.evaluate(() => { ttFail = { until: 0, why: '' }; clearRoute(true); document.querySelectorAll('.toast').forEach(t => t.remove()); });
  await p.evaluate(() => selectDestination({ name: 'Destino', lat: -23.52, lng: -46.63 })); await p.waitForTimeout(600);
  assert(await p.evaluate(() => tm.plan.src === 'osrm') && (await toasts()).includes('Limite grátis'), 'limite grátis atingido: avisa e usa a rota grátis');
  // sem internet na TomTom: também cai para a rota grátis
  await ctx.unroute('https://api.tomtom.com/**'); await ctx.route('https://api.tomtom.com/**', r => r.abort());
  await p.evaluate(() => { ttFail = { until: 0, why: '' }; clearRoute(true); });
  await p.evaluate(() => selectDestination({ name: 'Destino', lat: -23.52, lng: -46.63 })); await p.waitForTimeout(600);
  assert(await p.evaluate(() => tm.plan && tm.plan.src === 'osrm'), 'TomTom fora do ar: usa a rota grátis');

  // ---- privacidade e termos
  const priv = await p.evaluate(() => privacyHtml() + licensesHtml());
  assert(priv.includes('TomTom') && priv.includes('api.tomtom.com') && priv.includes('só se você cadastrar a sua chave'), 'Política de Privacidade lista a TomTom (opcional)');
  // apagar a chave desliga o trânsito
  await p.evaluate(() => { navigateTo('settings'); }); await p.waitForTimeout(100);
  await p.fill('#setTomtomKey', ''); await p.click('#page-settings form button[type=submit]'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => !tm.traffic && !$('gmTrafficBtn').classList.contains('active') && !ttUsable()), 'sem chave, o trânsito sai do mapa');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
