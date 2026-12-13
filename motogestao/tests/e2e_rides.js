// Testa a gravação de viagens no navegador (GPS simulado) e os cálculos do percurso.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const errors = [];
// espera (em tempo real) até o texto aparecer no elemento
const waitText = async (p, sel, text, tries = 30) => { for (let i = 0; i < tries; i++) { if (((await p.textContent(sel).catch(() => '')) || '').includes(text)) return true; await p.waitForTimeout(100); } return false; };
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
// PNG 1x1 cinza para simular o fundo do mapa sem acessar a internet
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAI2QOxkeVDQQAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  let tileRequests = 0;
  await ctx.route('https://tile.openstreetmap.org/**', r => { tileRequests++; r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  // mapa vetorial (OpenFreeMap) fora do ar no teste: a tela usa o mapa de ruas da Esri como reserva
  let ofmRequests = 0, esriRequests = 0;
  await ctx.route('https://tiles.openfreemap.org/**', r => { ofmRequests++; r.abort(); });
  await ctx.route('https://server.arcgisonline.com/**', r => { esriRequests++; r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  // radares e postos (API Overpass do OpenStreetMap) respondidos localmente
  const ovReq = [];
  const ovHandler = r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, '').replace(/\+/g, ' '));
    ovReq.push({ url: r.request().url(), q });
    const els = [{ type: 'node', id: 77, lat: -23.531, lon: -46.63, tags: { highway: 'speed_camera', maxspeed: '50' } }];
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ elements: els }) });
  };
  await ctx.route('https://overpass-api.de/**', ovHandler);
  await ctx.route('https://maps.mail.ru/**', ovHandler);
  await ctx.route('https://overpass.private.coffee/**', ovHandler);
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-12-09T08:00:00-03:00') });
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const dialogs = [];
  p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });

  await p.goto(URL);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]');
  await p.waitForTimeout(100);
  await p.evaluate(() => {
    APP.settings.currentKm = 10000; APP.settings.fuelPrice = 6; APP.settings.consumption = 40;
    APP.kmLog.push({ id: 1, date: '2026-12-01', km: 10000 });
    persist();
  });

  // ---- cálculos puros
  const pure = await p.evaluate(() => {
    const pts = [[-23.5, -46.6], [-23.50123, -46.60456], [-22.9, -43.2], [0, 0], [10.12345, -170.5]];
    const dec = decodeRoute(encodeRoute(pts));
    const roundTrip = dec.every((q, i) => Math.abs(q[0] - pts[i][0]) < 1e-5 && Math.abs(q[1] - pts[i][1]) < 1e-5);
    // linha reta com 100 pontos + 1 desvio de 30 m: guarda as pontas e o pico (com os vizinhos)
    const line = Array.from({ length: 100 }, (_, i) => [-23.5 + i * 1e-4, -46.6 + (i === 50 ? 0.0003 : 0)]);
    const simp = simplifyRoute(line, 5);
    // filtro: precisão ruim, passo curto e salto do GPS são ignorados
    const st = { pts: [], dist: 0, count: 0, maxSpd: 0 };
    const t0 = 1e12;
    const r = [
      tripAcceptFix(st, { t: t0, lat: -23.5, lng: -46.6, acc: 5, spd: 0 }),
      tripAcceptFix(st, { t: t0 + 1000, lat: -23.50005, lng: -46.6, acc: 5, spd: 5 }),      // 5,5 m: curto
      tripAcceptFix(st, { t: t0 + 2000, lat: -23.5005, lng: -46.6, acc: 80, spd: 10 }),     // precisão ruim
      tripAcceptFix(st, { t: t0 + 3000, lat: -23.5005, lng: -46.6, acc: 6, spd: 15.3 }),    // 55 m: ok
      tripAcceptFix(st, { t: t0 + 4000, lat: -23.6, lng: -46.6, acc: 6, spd: 20 }),         // 11 km em 1 s: salto
      tripAcceptFix(st, { t: t0 + 5000, lat: -23.5009, lng: -46.6, acc: 50, spd: 12 }),     // precisão > 35
      tripAcceptFix(st, { t: t0 + 9000, lat: -23.501, lng: -46.6, acc: 4, spd: null })      // ok, sem velocidade
    ];
    const stats = rideStats(st.pts);
    return { roundTrip, simp: simp.length, hasBend: simp.some(q => q[1] !== -46.6), r, n: st.pts.length, dist: st.dist, maxSpd: st.maxSpd, lastSpd: st.pts[2][4], stats };
  });
  assert(pure.roundTrip, 'percurso codificado e decodificado sem perda');
  assert(pure.simp === 5 && pure.hasBend, 'simplificação guarda pontas e curvas (' + pure.simp + ' pontos)');
  assert(pure.r.join() === 'true,false,false,true,false,false,true' && pure.n === 3, 'filtro ignora passo curto, sinal fraco e salto do GPS');
  assert(Math.abs(pure.dist - 111.2) < 1 && Math.abs(pure.stats.dist - pure.dist) < 0.01, 'distância somada (' + pure.dist.toFixed(1) + ' m)');
  assert(pure.maxSpd === 15.3 && pure.lastSpd === -1 && Math.abs(pure.stats.maxSpd - 15.3) < 0.01, 'velocidade máxima pelo GPS');
  assert(pure.stats.moving === 9, 'tempo em movimento conta só trechos andando');

  // ---- gravação real pelo GPS simulado
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(100);
  assert((await p.textContent('#ridesList')).includes('Nenhuma viagem gravada'), 'lista vazia');
  assert((await p.textContent('#rideOdoHint')).includes('somados ao odômetro (10.000 km)'), 'explica a soma ao odômetro');
  const lat0 = -23.55, lng0 = -46.63;
  await ctx.setGeolocation({ latitude: lat0, longitude: lng0, accuracy: 8 });
  // celular pequeno: o botão de iniciar fica em cima do mapa, visível sem rolar a tela
  await p.setViewportSize({ width: 360, height: 640 }); await p.waitForTimeout(100);
  const goBox = await p.evaluate(() => { const r = $('tmStartBtn').getBoundingClientRect(), nav = document.querySelector('.tabbar'); return { top: r.top, bottom: r.bottom, h: innerHeight, navTop: nav ? nav.getBoundingClientRect().top : innerHeight, fab: getComputedStyle($('fab')).display }; });
  assert(goBox.top > 0 && goBox.bottom <= Math.min(goBox.h, goBox.navTop), 'botão Iniciar viagem visível sem rolar (celular 360x640)');
  assert(goBox.fab === 'none', 'botão ➕ escondido na tela de Viagens');
  await p.click('#tmStartBtn');
  await p.waitForTimeout(300);
  assert(await p.evaluate(() => webTrip.status().active && $('rideLive').dataset.mode === 'live'), 'viagem começou a gravar');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/ride_live0.png' });
  // 30 trechos de ~55,6 m a cada 5 s (40 km/h) rumo ao norte
  for (let i = 1; i <= 30; i++) {
    await p.clock.fastForward(5000);
    await ctx.setGeolocation({ latitude: lat0 + i * 0.0005, longitude: lng0, accuracy: i === 10 ? 90 : 8 });
    await p.waitForTimeout(40);
    if (i === 15) { // salto do GPS de 20 km no meio do percurso
      await p.clock.fastForward(1000);
      await ctx.setGeolocation({ latitude: lat0 + 0.2, longitude: lng0, accuracy: 8 });
      await p.waitForTimeout(40);
    }
  }
  // parado no semáforo por 2 minutos (pequenas variações do GPS)
  for (let i = 0; i < 4; i++) {
    await p.clock.fastForward(30000);
    await ctx.setGeolocation({ latitude: lat0 + 30 * 0.0005 + (i % 2) * 0.00003, longitude: lng0, accuracy: 8 });
    await p.waitForTimeout(40);
  }
  const live = await p.evaluate(() => webTrip.status());
  // 29 trechos aceitos (o ponto 10 com precisão ruim é pulado e o 11 cobre a distância)
  assert(Math.abs(live.dist - 30 * 55.6) < 10 && live.count === 30, `distância ao vivo ${(live.dist / 1000).toFixed(2)} km, ${live.count} pontos`);
  await p.clock.runFor(2000);
  const liveText = await p.textContent('#rideLive');
  assert(liveText.includes('1,67') && liveText.includes('0:04:') && liveText.includes('GPS ok'), 'tela ao vivo: km, tempo e sinal');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/ride_live.png' });

  // ---- mapa ao vivo da tela de Viagens durante a gravação
  const mm = await p.evaluate(() => ({ map: !!tm.map, track: tm.track ? tm.track.getLatLngs().length : 0, me: tm.me ? tm.me.getLatLng() : null, follow: tm.follow && $('tmFollowBtn').classList.contains('active'), tiles: document.querySelectorAll('#tripMap .leaflet-tile').length, zoom: tm.map.getZoom() }));
  assert(mm.map && mm.track === 30 && mm.me && Math.abs(mm.me.lat - (lat0 + 30 * 0.0005)) < 1e-4 && mm.follow && mm.tiles > 0 && mm.zoom >= 16, `mapa ao vivo: percurso (${mm.track} pontos), posição atual, seguindo a moto, fundo (${mm.tiles} blocos)`);
  await p.clock.fastForward(5000); await ctx.setGeolocation({ latitude: lat0 + 31 * 0.0005, longitude: lng0, accuracy: 8 }); await p.waitForTimeout(80);
  await p.clock.runFor(2100);
  const step = await p.evaluate(() => { const pt = tm.map.latLngToContainerPoint(tm.pos), sz = tm.map.getSize(), ins = mapInsets(); return { track: tm.track.getLatLngs().length, dx: Math.abs(pt.x - sz.x / 2), dy: Math.abs(pt.y - (ins.top + (sz.y - ins.bottom - ins.top) / 2)) }; });
  assert(step.track === 31 && step.dx < 15 && step.dy < 15, 'mapa acompanha a moto (no meio da parte visível) e o percurso cresce');
  await p.click('.gm-fabs .gm-fab[aria-label="Ver tudo"]'); await p.waitForTimeout(100);
  const fit = await p.evaluate(() => ({ follow: tm.follow, all: tm.track.getLatLngs().every(ll => tm.map.getBounds().contains(ll)) }));
  assert(!fit.follow && fit.all, '🗺️ mostra o percurso todo');
  await p.click('#tmFollowBtn'); await p.waitForTimeout(50);
  assert(await p.evaluate(() => tm.follow), '📍 volta a seguir a moto');
  await p.evaluate(() => tm.map.fire('dragstart'));
  assert(await p.evaluate(() => !tm.follow), 'arrastar o mapa para de seguir');
  await p.evaluate(() => setMapFollow(true));
  if (SHOTS) await p.screenshot({ path: SHOTS + '/ride_map.png' });

  // barra "gravando" nas outras telas
  await p.evaluate(() => navigateTo('fuel')); await p.clock.runFor(2100);
  assert(await p.isVisible('#rideBar') && (await p.textContent('#rideBarText')).includes('1,7 km'), 'barra de gravação aparece nas outras telas');
  await p.click('#rideBar'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => currentPage === 'rides') && !(await p.isVisible('#rideBar')), 'barra leva à tela de viagens');

  // recarregar a página não perde a viagem
  await p.reload(); await p.waitForTimeout(300);
  assert(await p.evaluate(() => webTrip.status().active && webTrip.status().count === 31 && webTrip.watch != null), 'viagem continua após recarregar a página');
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(100);
  await p.clock.runFor(1100);
  const bar = await p.evaluate(() => { const r = $('tmStopBtn').getBoundingClientRect(); return { txt: $('tmRideBar').textContent, bottom: r.bottom, h: innerHeight, start: !!$('tmStartBtn') }; });
  assert(bar.txt.includes('1,72 km') && /0:0\d:\d\d/.test(bar.txt) && bar.bottom < bar.h && !bar.start, 'em cima do mapa: km, tempo e botão Encerrar (' + bar.txt.replace(/\s+/g, ' ').trim() + ')');

  // encerra pelo botão do mapa
  await p.click('#tmStopBtn'); await p.waitForTimeout(200);
  assert(await p.evaluate(() => !!$('tmStartBtn') && !$('tmStopBtn')), 'depois de encerrar volta o botão Iniciar viagem');
  await p.setViewportSize({ width: 390, height: 844 });
  const saved = await p.evaluate(() => ({ ride: APP.rides[0], n: APP.rides.length, odo: APP.settings.currentKm, log: APP.kmLog[APP.kmLog.length - 1], rec: localStorage.getItem('mg5_trip_rec'), routePts: decodeRoute(APP.rides[0].route).length }));
  const r = saved.ride;
  assert(saved.n === 1 && Math.abs(r.dist - 1.72) < 0.01, 'viagem salva com ' + r.dist + ' km');
  assert(r.duration >= 271 && r.duration <= 300, 'tempo total ' + r.duration + ' s');
  assert(Math.abs(r.moving - 150) <= 6 && Math.round(r.dist / (r.moving / 3600)) >= 38 && Math.round(r.dist / (r.moving / 3600)) <= 42, `em movimento ${r.moving} s, média ${Math.round(r.dist / (r.moving / 3600))} km/h`);
  assert(r.cost === 0.26, 'custo estimado de combustível ' + r.cost);
  assert(r.odoKm === 2 && saved.odo === 10002 && saved.log.rideId === r.id && saved.log.km === 10002, 'km somados ao odômetro (+2)');
  assert(saved.rec === null && saved.routePts >= 2, 'gravação limpa e percurso guardado');
  assert(await p.isVisible('#modalRide') && (await p.textContent('#rdStats')).includes('1,72 km') && (await p.textContent('#rdOdo')).includes('+2 km'), 'detalhes abertos ao encerrar');
  await p.waitForTimeout(300);
  const map = await p.evaluate(() => ({ pts: $('rdMap').querySelector('polyline').getAttribute('points').split(' ').length, tiles: $('rdMap').querySelectorAll('.ride-tile').length, attr: $('rdMap').classList.contains('has-tiles') && getComputedStyle($('rdMap').querySelector('.ride-attr')).display !== 'none' }));
  assert(map.pts >= 2 && map.tiles > 0 && tileRequests > 0 && map.attr, `mapa com percurso (${map.pts} pontos) e fundo (${map.tiles} blocos)`);
  if (SHOTS) await p.screenshot({ path: SHOTS + '/ride_detail.png' });

  // pontos da viagem com hora e velocidade
  const mk = r.marks || [];
  const kinds = mk.map(m => m[4]);
  assert(mk.length >= 8 && kinds[0] === 1 && kinds[kinds.length - 1] === 2 && mk.every((m, i) => !i || (m[2] >= mk[i - 1][2] && m[5] >= mk[i - 1][5])), `viagem guarda ${mk.length} pontos com hora (em ordem)`);
  assert(mk.filter(m => m[4] === 0).every(m => m[3] >= 36 && m[3] <= 44), 'velocidade de cada ponto (~40 km/h)');
  const stop = mk.find(m => m[4] === 4);
  assert(stop && stop[6] >= 120 && stop[6] <= 130 && Math.abs(stop[0] - (lat0 + 30 * 0.0005)) < 1e-4, 'parada no semáforo marcada com o tempo parado (' + (stop && stop[6]) + ' s)');
  assert(JSON.stringify(r).length < 4000, 'viagem continua pequena para guardar (' + JSON.stringify(r).length + ' bytes)');
  await p.click('#rdShowPoints'); await p.waitForTimeout(500);
  const rv = await p.evaluate(() => ({ modal: $('modalRide').classList.contains('active'), page: currentPage, n: tm.rvMarks && tm.rvMarks.length, line: tm.rvLine && tm.rvLine.getLatLngs().length, panel: $('tmRoute').textContent, rows: document.querySelectorAll('#tmRoute .rv-row').length, tips: [...document.querySelectorAll('#tripMap .gm-mark-tip')].filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent), follow: tm.follow, inView: tm.rvLine && tm.map.getBounds().contains(tm.rvLine.getBounds()) }));
  const hh = await p.evaluate(m => fmtHour(APP.rides[0].start + m[2] * 1000), stop);
  assert(!rv.modal && rv.page === 'rides' && rv.n === mk.length && rv.rows === mk.length && rv.line >= 2 && !rv.follow && rv.inView, 'mapa mostra o percurso e os pontos da viagem (lista com ' + rv.rows + ')');
  assert(rv.panel.includes('Saída') && rv.panel.includes('Chegada') && rv.panel.includes('Parado 2 min') && /\d{2}:\d{2}/.test(rv.panel) && rv.panel.includes('40 km/h'), 'lista com hora, velocidade e parada');
  assert(rv.tips.some(t => t.startsWith('🟢')) && rv.tips.some(t => t.startsWith('🏁')) && rv.tips.some(t => t.includes('⏸️') && t.includes(hh)), 'etiquetas no mapa: saída, chegada e parada com a hora (' + rv.tips.join(' | ') + ')');
  const k = mk.findIndex(m => m[4] === 0);
  await p.click(`#tmRoute .rv-row[data-k="${k}"]`); await p.waitForTimeout(400);
  const pop = await p.evaluate(() => ({ txt: (document.querySelector('#tripMap .leaflet-popup-content') || {}).textContent || '', zoom: tm.map.getZoom(), minor: [...document.querySelectorAll('#tripMap .gm-mark-tip.minor')].some(t => getComputedStyle(t).display !== 'none'), active: document.querySelector('#tmRoute .rv-row.active') && document.querySelector('#tmRoute .rv-row.active').dataset.k }));
  assert(pop.txt.includes('km/h') && /\d{2}:\d{2}/.test(pop.txt) && pop.txt.includes('do início') && pop.zoom >= 16 && pop.minor && pop.active === String(k), 'tocar na lista aproxima o ponto e mostra hora e velocidade (' + pop.txt + ')');
  const clash = await p.evaluate(() => {
    const rs = [...document.querySelectorAll('#tripMap .gm-mark-tip')].filter(t => getComputedStyle(t).display !== 'none' && t.style.visibility !== 'hidden').map(t => t.getBoundingClientRect());
    let n = 0; rs.forEach((a, i) => rs.slice(i + 1).forEach(b => { if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) n++; }));
    return { n, shown: rs.length };
  });
  assert(clash.n === 0 && clash.shown >= 1, `etiquetas não ficam umas por cima das outras (${clash.shown} visíveis)`);
  if (SHOTS) await p.screenshot({ path: SHOTS + '/ride_points.png' });
  await p.evaluate(() => tm.map.fire('click', { latlng: tm.map.getCenter() })); await p.waitForTimeout(50);
  assert(await p.evaluate(() => !tm.tap && !!tm.rideView), 'tocar no mapa vendo os pontos não marca destino');
  await p.click('#tmRoute button[aria-label="Fechar"]'); await p.waitForTimeout(100); await p.clock.runFor(400);
  assert(await p.evaluate(() => !tm.rideView && !tm.rvLine && !tm.rvLayer && document.querySelectorAll('#tripMap .gm-mark-tip').length === 0 && $('tmRoute').classList.contains('hidden')), 'fechar tira os pontos do mapa e o painel');
  await p.evaluate(id => openRide(id), r.id); await p.waitForTimeout(300);

  // nome, tipo e Google Maps
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; });
  await p.click('#modalRide button[onclick="openRideInMaps()"]');
  const gm = await p.evaluate(() => window.__opened[0] || '');
  assert(gm.startsWith('https://www.google.com/maps/dir/?api=1&origin=-23.55000,-46.63000&destination=-23.53450,-46.63000') && gm.endsWith('travelmode=driving'), 'abre o percurso no Google Maps');
  const gm2 = await p.evaluate(() => {
    const pts = Array.from({ length: 40 }, (_, i) => [-23 + i * 0.001, -46 + (i % 2) * 0.0005]);
    const r2 = { id: 77, route: encodeRoute(pts) }; APP.rides.push(r2); editingRideId = 77; window.__opened = [];
    openRideInMaps(); APP.rides.pop(); editingRideId = APP.rides[0].id;
    return decodeURIComponent(window.__opened[0].split('waypoints=')[1].split('&')[0]).split('|').length;
  });
  assert(gm2 === 8, 'percurso com curvas: até 8 pontos de passagem');
  await p.fill('#rdName', 'Casa → trabalho'); await p.selectOption('#rdPurpose', 'trabalho');
  await p.click('#modalRide button[type=submit]'); await p.waitForTimeout(100);
  const list = await p.textContent('#ridesList');
  assert(list.includes('Casa → trabalho') && list.includes('1,7 km') && list.includes('08:00–08:04'), 'lista mostra nome, km e horário');
  assert((await p.textContent('#rideSummary')).includes('💼 Trabalho: 1,7 km'), 'resumo do mês por tipo');
  await p.evaluate(() => setRideFilter('pessoal'));
  assert((await p.textContent('#ridesList')).includes('Nenhuma viagem deste tipo'), 'filtro por tipo');
  await p.evaluate(() => setRideFilter('all'));

  // viagem curta não é salva
  dialogs.length = 0;
  await p.click('#tmStartBtn'); await p.waitForTimeout(100);
  await p.clock.fastForward(5000); await ctx.setGeolocation({ latitude: lat0 + 30 * 0.0005 + 0.0003, longitude: lng0, accuracy: 8 }); await p.waitForTimeout(40);
  await p.evaluate(() => setSheet('full')); await p.waitForTimeout(350);
  await p.click('#rideLive .btn-danger'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => APP.rides.length === 1 && !webTrip.status().active) && (await p.textContent('#toastContainer')).includes('muito curta'), 'viagem curta não é salva');

  // descartar
  await p.click('#tmStartBtn'); await p.waitForTimeout(100);
  await p.click('#rideLive .btn-secondary'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => !webTrip.status().active && APP.rides.length === 1 && $('rideLive').dataset.mode === 'idle'), 'descartar viagem');

  // arredondamento acumulado: a sobra (+/-) de cada viagem vai para a próxima
  const carry = await p.evaluate(() => {
    const before = APP.settings.currentKm, adds = [];
    for (let k = 0; k < 3; k++) {
      const t = Date.now() + k * 3600e3;
      const pts = Array.from({ length: 15 }, (_, i) => [t + i * 10000, -23 + i * 0.001, -46, 5, 10]);
      const ride = buildRide({ start: t, end: t + 150000, points: pts });
      applyRideOdometer(ride); APP.rides.push(ride); adds.push(ride.odoKm);
    }
    return { adds, total: APP.settings.currentKm - before, dist: APP.rides.slice(-3).map(r => r.dist) };
  });
  assert(carry.adds.join() === '1,2,1' && carry.total === 4, // 1,56 - 0,33 da 1ª viagem → 1; 1,79 → 2; 1,35 → 1
    `sobra do arredondamento passa para a próxima (${carry.dist.join(', ')} km → +${carry.adds.join(', +')})`);

  // excluir a última viagem tira os km do odômetro
  const del = await p.evaluate(() => {
    const before = APP.settings.currentKm, r = APP.rides[APP.rides.length - 1];
    openRide(r.id); deleteRide();
    return { before, after: APP.settings.currentKm, n: APP.rides.length, log: APP.kmLog.some(k => k.rideId === r.id) };
  });
  assert(del.after === del.before - 1 && del.n === 3 && !del.log, 'excluir viagem retira os km do odômetro');

  // desligar a soma ao odômetro
  const off = await p.evaluate(() => {
    APP.settings.tripOdometer = false;
    const t = Date.now();
    const ride = buildRide({ start: t, end: t + 60000, points: [[t, -23, -46, 5, 10], [t + 60000, -23.01, -46, 5, 10]] });
    const before = APP.settings.currentKm; applyRideOdometer(ride);
    APP.settings.tripOdometer = true;
    return ride.odoKm === undefined && APP.settings.currentKm === before;
  });
  assert(off, 'opção de não somar ao odômetro');

  // persistência e backup
  await p.evaluate(() => persist()); await p.reload(); await p.waitForTimeout(300);
  const back = await p.evaluate(() => ({ n: APP.rides.length, name: APP.rides[0].name, exp: JSON.parse(JSON.stringify(APP)).rides.length }));
  assert(back.n === 3 && back.name === 'Casa → trabalho', 'viagens continuam após reabrir o app');
  const restored = await p.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('mg5_state'));
    APP.rides = [];
    restoreBackup(JSON.stringify({ data }));
    return APP.rides.length;
  });
  assert(restored === 3, 'viagens entram no backup');

  // permissão negada
  await ctx.clearPermissions();
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(100);
  await p.click('#tmStartBtn'); await p.waitForTimeout(300);
  assert(await p.evaluate(() => !webTrip.status().active) && (await p.textContent('#toastContainer')).includes('Permita'), 'sem permissão: avisa e não grava');

  // ➕ Viagem
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await p.evaluate(() => { navigateTo('dashboard'); openModal('modalQuickAdd'); });
  await p.click('#modalQuickAdd button[onclick="quickAction(\'ride\')"]'); await p.waitForTimeout(300);
  assert(await p.evaluate(() => currentPage === 'rides' && webTrip.status().active), 'botão ➕ Viagem começa a gravar');
  await p.evaluate(() => webTrip.discard());

  // ---- busca de destino, rota e navegação
  await p.evaluate(() => { localStorage.removeItem('mg5_route'); navigateTo('rides'); });
  const here = { latitude: -23.5345, longitude: -46.63 };
  await ctx.setGeolocation({ ...here, accuracy: 8 }); await p.waitForTimeout(200);
  assert(await p.evaluate(() => tm.pos && Math.abs(tm.pos.lat + 23.5345) < 1e-6 && tm.me && !webTrip.status().active), 'mapa mostra a posição antes de iniciar a viagem');
  // pedidos de busca e rota respondidos localmente (sem internet no teste)
  const geoReq = [], routeReq = [];
  await ctx.route('https://nominatim.openstreetmap.org/**', r => {
    const u = new (require('url').URL)(r.request().url()); geoReq.push(u);
    const body = u.searchParams.get('bounded') === '1' ? [] : [
      { lat: '-22.9', lon: '-43.2', name: 'Rodoviária Novo Rio', address: { road: 'Av. Francisco Bicalho', city: 'Rio de Janeiro', state: 'RJ' } },
      { lat: '-23.5295', lon: '-46.625', name: 'Terminal Rodoviário Tietê', address: { road: 'Av. Cruzeiro do Sul', house_number: '1800', suburb: 'Santana', city: 'São Paulo', state: 'SP' } }
    ];
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  const enc = pts => { let o = '', pa = 0, pb = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }; pts.forEach(([a, b]) => { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); o += e(A - pa) + e(B - pb); pa = A; pb = B; }); return o; };
  let routeFail = false;
  await ctx.route('https://routing.openstreetmap.de/**', r => {
    routeReq.push(r.request().url());
    if (routeFail) { r.abort(); return; }
    const nPts = r.request().url().split('?')[0].split('/').pop().split(';').length;
    if (nPts > 2) { // rota com pontos de passagem (viagem salva refeita): um trecho por ponto
      const g2 = enc([[-23.5345, -46.63], [-23.5295, -46.63], [-23.5295, -46.62]]);
      const legs = [];
      for (let k = 0; k < nPts - 1; k++) legs.push({ steps: [
        { distance: 300, name: k ? 'Rua Meio' : 'Rua A', maneuver: { type: 'depart', location: [-46.63, -23.5345] } },
        { distance: 200, name: 'Rua B' + k, maneuver: { type: 'turn', modifier: 'left', location: [-46.63, -23.5295] } },
        { distance: 0, name: '', maneuver: { type: 'arrive', location: [-46.62, -23.5295] } }] });
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'Ok', waypoints: [], routes: [{ distance: 2000, duration: 400, geometry: g2, legs }] }) });
      return;
    }
    const geom = enc([[-23.5345, -46.63], [-23.532, -46.63], [-23.5295, -46.63], [-23.5295, -46.6275], [-23.5295, -46.625]]);
    const body = { code: 'Ok', waypoints: [{ name: 'Rua Augusta' }, { name: 'Rua Teste' }], routes: [{ distance: 1066, duration: 180, geometry: geom, legs: [{ steps: [
      { distance: 556, name: 'Rua Augusta', maneuver: { type: 'depart', location: [-46.63, -23.5345] } },
      { distance: 510, name: 'Avenida Paulista', maneuver: { type: 'turn', modifier: 'right', location: [-46.63, -23.5295] } },
      { distance: 0, name: '', maneuver: { type: 'arrive', location: [-46.625, -23.5295] } }] }] }] };
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  await p.fill('#tmQuery', 'ab'); await p.click('.tm-search button');
  assert((await p.textContent('#toastContainer')).includes('pelo menos 3 letras') && geoReq.length === 0, 'busca pede pelo menos 3 letras');
  await p.fill('#tmQuery', 'rodoviária'); await p.click('.tm-search button');
  await p.waitForTimeout(100); await p.clock.runFor(1200);
  await waitText(p, '#tmResults', 'Tietê');
  const res = await p.textContent('#tmResults');
  assert(geoReq.length === 2 && geoReq[0].searchParams.get('bounded') === '1' && geoReq[1].searchParams.get('bounded') === '0' && geoReq[0].searchParams.get('accept-language') === 'pt-BR' && geoReq[0].searchParams.get('viewbox'), 'busca primeiro perto de você e depois em todo lugar (1 por segundo)');
  assert(res.indexOf('Terminal Rodoviário Tietê') < res.indexOf('Rodoviária Novo Rio') && res.includes('Av. Cruzeiro do Sul, 1800 • Santana • São Paulo • SP • a 754 m'), 'resultados com endereço e distância, mais perto primeiro');
  await p.click('#tmResults .tm-result'); await p.waitForTimeout(200);
  const panel = await p.textContent('#tmRoute');
  const plan0 = await p.evaluate(() => ({ route: tm.route && tm.route.getLatLngs().length, dest: !!tm.dest, results: $('tmResults').classList.contains('hidden'), saved: !!localStorage.getItem('mg5_route') }));
  assert(routeReq.length === 1 && routeReq[0].includes('-46.630000,-23.534500;-46.625000,-23.529500') && routeReq[0].includes('steps=true'), 'rota pedida da sua posição até o destino');
  assert(plan0.route === 5 && plan0.dest && plan0.results && plan0.saved && panel.includes('Terminal Rodoviário Tietê') && panel.includes('3 min (1,1 km) • ⛽ ~R$'), 'rota no mapa com tempo, distância e combustível');
  const stepsTxt = await p.textContent('#tmSteps');
  assert(stepsTxt.includes('Saia pela Rua Augusta') && stepsTxt.includes('Vire à direita na Avenida Paulista') && stepsTxt.includes('Você chegou ao destino'), 'passo a passo em português');
  await p.click('#tmRoute button[onclick="openSteps()"]'); await p.waitForTimeout(350);
  assert(await p.evaluate(() => $('gmSheet').dataset.state === 'full' && $('tmSteps').getBoundingClientRect().top < innerHeight), '"Passo a passo" abre o painel inteiro');
  await p.evaluate(() => setSheet('peek')); await p.waitForTimeout(350);
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; });
  await p.click('#tmRoute button[onclick="openNav(\'google\')"]'); await p.click('#tmRoute button[onclick="openNav(\'waze\')"]');
  const nav = await p.evaluate(() => window.__opened);
  assert(nav[0] === 'https://www.google.com/maps/dir/?api=1&destination=-23.529500,-46.625000&travelmode=driving&dir_action=navigate' && nav[1] === 'https://waze.com/ul?ll=-23.529500,-46.625000&navigate=yes', 'abre a navegação por voz no Google Maps ou Waze');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/route_plan.png' });
  // a rota continua após reabrir o app
  await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(300);
  assert(await p.evaluate(() => tm.plan && tm.route && $('tmRoute').textContent.includes('Terminal Rodoviário Tietê')), 'rota guardada ao reabrir o app');
  // navegação durante a viagem
  await ctx.setGeolocation({ ...here, accuracy: 8 }); await p.waitForTimeout(150);
  await p.click('#tmStartBtn'); await p.waitForTimeout(150);
  const navText = async () => (await p.textContent('#gmNav')) + ' | ' + (await p.textContent('#tmRoute'));
  let navTxt = await navText();
  assert(await p.evaluate(() => $('gmRoot').classList.contains('navigating') && !$('gmNav').classList.contains('hidden') && getComputedStyle($('gmTop')).display === 'none'), 'navegando: faixa da próxima manobra no topo no lugar da busca');
  assert(navTxt.includes('Vire à direita na Avenida Paulista') && navTxt.includes('em 560 m') && navTxt.includes('Faltam 1,1 km') && navTxt.includes('chegada ~'), 'navegando: próxima manobra, distância e quanto falta');
  await p.evaluate(() => { window.__btn = $('tmRoute').querySelector('.btn-secondary'); });
  await p.clock.fastForward(30000); await ctx.setGeolocation({ latitude: -23.532, longitude: -46.63, accuracy: 8 }); await p.waitForTimeout(150);
  navTxt = await navText();
  assert(navTxt.includes('em 280 m') && navTxt.includes('Faltam 790 m') && await p.evaluate(() => $('tmRoute').querySelector('.btn-secondary') === window.__btn), 'distâncias atualizam sem refazer o painel');
  const doneLine = () => p.evaluate(() => tm.routeDone ? tm.routeDone.getLatLngs().map(l => [+l.lat.toFixed(5), +l.lng.toFixed(5)]) : null);
  let gone = await doneLine();
  assert(gone && gone.length === 2 && gone[0][0] === -23.5345 && Math.abs(gone[1][0] + 23.532) < 3e-5 && gone[1][1] === -46.63 && await p.evaluate(() => tm.route.getLatLngs().length === 5), 'trecho da rota por onde já passou fica cinza no mapa (até onde você está) ' + JSON.stringify(gone));
  const ov = ovReq.find(o => /node\(around:\d+,-23/.test(o.q) && o.q.includes('speed_camera'));
  assert(ov && ov.q.includes('speed_camera') && !ov.q.includes('amenity'), 'busca os radares ao longo da rota (trajeto curto: sem postos)');
  const hud = await p.evaluate(() => ({ alert: $('gmAlert').classList.contains('hidden') ? '' : $('gmAlert').textContent, spd: !$('gmSpeed').classList.contains('hidden'), poi: document.querySelectorAll('#tripMap .gm-poi-radar').length, card: $('tmTrip').textContent }));
  assert(hud.alert.includes('Radar em 110 m') && hud.alert.includes('Limite 50 km/h') && hud.spd, 'alerta de radar à frente com o limite e velocímetro no mapa (' + hud.alert + ')');
  assert(hud.poi === 1 && hud.card.includes('Radares e lombadas eletrônicas (1)') && hud.card.includes('Limite 50 km/h'), 'radar marcado no mapa e listado no plano da viagem');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/route_nav.png' });
  await p.clock.fastForward(30000); await ctx.setGeolocation({ latitude: -23.532, longitude: -46.636, accuracy: 8 }); await p.waitForTimeout(150);
  navTxt = await navText();
  assert(navTxt.includes('Fora da rota') && navTxt.includes('Recalcular'), 'avisa quando sai da rota');
  assert(JSON.stringify(await doneLine()) === JSON.stringify(gone), 'fora da rota: o trecho já feito continua marcado');
  const nReq = routeReq.length;
  await p.click('#tmRoute button[onclick="recalcRoute()"]'); await p.waitForTimeout(150);
  assert(routeReq.length === nReq + 1 && routeReq[routeReq.length - 1].includes('-46.636000,-23.532000;'), 'recalcula a rota da posição atual');
  await p.clock.fastForward(30000); await ctx.setGeolocation({ latitude: -23.5295, longitude: -46.6251, accuracy: 8 }); await p.waitForTimeout(150);
  assert((await p.textContent('#tmRoute')).includes('Você chegou!'), 'avisa a chegada ao destino');
  await p.click('#tmRoute .btn-danger'); await p.waitForTimeout(200);
  const done = await p.evaluate(() => ({ dest: APP.rides[APP.rides.length - 1].destName, plan: tm.plan, saved: localStorage.getItem('mg5_route'), route: tm.route, od: $('rdOdo').textContent }));
  assert(done.dest === 'Terminal Rodoviário Tietê' && !done.plan && !done.saved && !done.route && done.od.includes('Destino: Terminal Rodoviário Tietê'), 'viagem salva com o destino e a rota é limpa');
  await p.evaluate(() => closeModal('modalRide'));
  // tocar no mapa para escolher o destino
  await p.evaluate(() => tm.map.fire('click', { latlng: L.latLng(-23.531, -46.628) })); await p.waitForTimeout(100);
  assert(await p.evaluate(() => !!tm.tapMark && $('tmRoute').textContent.includes('Local marcado')), 'toque no mapa marca o ponto com um alfinete');
  await p.click('#tmRoute button[onclick="routeToTap()"]'); await p.waitForTimeout(200);
  assert(routeReq[routeReq.length - 1].includes(';-46.628000,-23.531000') && (await p.textContent('#tmRoute')).includes('Rua Teste'), 'toque no mapa traça a rota até o ponto (com o nome da rua)');
  await p.click('#tmRoute .btn-ghost'); await p.waitForTimeout(50);
  assert(await p.evaluate(() => !tm.plan && $('tmRoute').classList.contains('hidden')), 'limpar rota');
  // ---- navegar de novo por uma viagem salva
  const rid = await p.evaluate(() => {
    // percurso em "L": 1,1 km para o norte e 1 km para o leste, terminando longe de onde a moto está
    const pts = [];
    for (let i = 0; i <= 20; i++) pts.push([-23.545 + i * 0.0005, -46.64]);
    for (let i = 1; i <= 20; i++) pts.push([-23.535, -46.64 + i * 0.0005]);
    const r = { id: 900001, start: Date.now() - 864e5, end: Date.now() - 863e5, date: addDays(todayStr(), -1), dist: 2.1, duration: 600, moving: 500, maxSpd: 40, cost: 0, route: encodeRoute(pts), name: 'Casa → Oficina', purpose: 'pessoal' };
    APP.rides.push(r); persist(); renderRides();
    return r.id;
  });
  await ctx.setGeolocation({ latitude: -23.545, longitude: -46.64, accuracy: 8 }); await p.waitForTimeout(150);
  await p.evaluate(() => { openRide(900001); }); await p.waitForTimeout(200);
  let nr = routeReq.length;
  await p.click('#rdReplaySame'); await p.waitForTimeout(600);
  let rq = routeReq[routeReq.length - 1] || '', co = rq.split('?')[0].split('/').pop().split(';');
  const same = await p.evaluate(() => ({ modal: $('modalRide').classList.contains('active'), page: currentPage, panel: $('tmRoute').textContent, steps: tm.plan && tm.plan.steps.map(s => s.text), vias: tm.plan && tm.plan.dest.vias.length }));
  assert(routeReq.length === nr + 1 && co.length >= 3 && co[0] === '-46.640000,-23.545000' && co[co.length - 1] === '-46.630000,-23.535000' && rq.includes('continue_straight=true'), `mesmo caminho: rota passa pelos pontos do percurso gravado (${co.length - 2} pontos)`);
  assert(!same.modal && same.page === 'rides' && same.panel.includes('Oficina') && same.panel.includes('Mesmo caminho de Casa → Oficina'), 'abre o mapa com a rota da viagem salva');
  assert(same.steps.filter(t => /chegou/.test(t)).length === 1 && same.steps.filter(t => /^Saia/.test(t)).length === 1 && same.steps.length === (co.length - 1) + 2, 'passo a passo sem chegadas/saídas falsas nos pontos de passagem (' + same.steps.length + ')');
  // os pontos de passagem ficam no meio das retas, não nos cruzamentos
  const ghost = await p.evaluate(() => ({ n: tm.ghost && tm.ghost.getLatLngs().length, start: tm.ghostStart && tm.ghostStart.getLatLng(), legend: $('tmRoute').textContent }));
  assert(ghost.n === 41 && Math.abs(ghost.start.lat + 23.545) < 1e-6 && ghost.legend.includes('percurso que você gravou'), 'percurso gravado da viagem aparece pontilhado no mapa');
  assert(await p.evaluate(() => tm.ghostMarks && tm.ghostMarks.getLayers().length >= 3), 'pontos da viagem anterior no percurso pontilhado (tocar mostra a hora)');
  const mids = await p.evaluate(() => tm.plan.dest.vias);
  assert(mids.length === 2 && Math.abs(mids[0][0] + 23.54) < 0.0003 && Math.abs(mids[1][1] + 46.635) < 0.0003, 'pontos de passagem no meio de cada trecho (' + JSON.stringify(mids) + ')');
  // caminho de volta: destino é o começo do percurso; quem já está no meio não volta para trás
  await ctx.setGeolocation({ latitude: -23.535, longitude: -46.634, accuracy: 8 }); await p.waitForTimeout(150);
  await p.evaluate(() => { openRide(900001); }); await p.waitForTimeout(200);
  await p.click('#rdReplayBack'); await p.waitForTimeout(600);
  rq = routeReq[routeReq.length - 1]; co = rq.split('?')[0].split('/').pop().split(';');
  const backTxt = await p.evaluate(() => $('tmRoute').textContent);
  assert(co[co.length - 1] === '-46.640000,-23.545000' && backTxt.includes('Oficina → Casa') && backTxt.includes('Caminho de volta'), 'caminho de volta até o início da viagem');
  assert(co.length === 3 && co[1] === '-46.640000,-23.540000', 'já no meio do caminho: só os pontos que faltam (' + co.join(' ; ') + ')');
  // só até o destino: rota mais rápida, sem pontos de passagem; botão 🧭 na lista
  await p.evaluate(() => { openRide(900001); }); await p.waitForTimeout(200);
  await p.click('#rdReplayDest'); await p.waitForTimeout(600);
  rq = routeReq[routeReq.length - 1];
  assert(rq.split('?')[0].split('/').pop().split(';').length === 2 && !rq.includes('continue_straight'), 'só até o destino: rota direta');
  await p.evaluate(() => { clearRoute(true); setSheet('full'); }); await p.waitForTimeout(350);
  nr = routeReq.length;
  await p.click('#ridesList .ride-nav-btn >> nth=0'); await p.waitForTimeout(600);
  assert(routeReq.length === nr + 1 && await p.evaluate(() => !$('modalRide').classList.contains('active') && tm.plan && tm.plan.dest.replay.mode === 'same'), 'botão 🧭 na lista de viagens navega de novo sem abrir os detalhes');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/replay.png' });
  await p.evaluate(() => showRideOnMap(900001)); await p.waitForTimeout(400);
  const old = await p.evaluate(() => ({ est: tm.rideView && tm.rideView.est, panel: $('tmRoute').textContent, n: tm.rvMarks.length, plan: !!tm.plan }));
  assert(old.est && old.panel.includes('horários são estimados') && old.panel.includes('≈') && old.n >= 3, 'viagem antiga (sem pontos guardados): hora estimada e aviso');
  await p.evaluate(() => closeRideView()); await p.waitForTimeout(50);
  assert(await p.evaluate(() => $('tmRoute').textContent.includes('Mesmo caminho')), 'fechar os pontos volta para a rota que estava no mapa');
  await p.evaluate(() => { clearRoute(true); APP.rides = APP.rides.filter(r => r.id !== 900001); persist(); renderRides(); });
  assert(await p.evaluate(() => !tm.ghost && !tm.ghostStart && !tm.routeDone), 'limpar a rota tira o percurso pontilhado e o trecho cinza');
  // tipo de mapa: satélite fica salvo; o padrão volta para a reserva da Esri sem o mapa vetorial
  await p.click('#gmLayerBtn'); await p.click('#gmLayers [data-layer="satelite"]'); await p.waitForTimeout(100);
  const sat = await p.evaluate(() => ({ saved: localStorage.getItem('mg5_maplayer'), url: tm.base && tm.base._url, labels: tm.labels.length, menu: $('gmLayers').classList.contains('hidden'), attr: document.querySelector('#tripMap .leaflet-control-attribution').textContent }));
  assert(sat.saved === 'satelite' && /World_Imagery/.test(sat.url) && sat.labels === 2 && sat.menu && sat.attr.includes('Esri') && !sat.attr.includes('OpenFreeMap'), 'satélite com nomes das ruas, escolha salva');
  await p.evaluate(() => setMapLayer('padrao')); await p.waitForTimeout(400);
  assert(ofmRequests > 0 && await p.evaluate(() => tm.base && /World_Street_Map/.test(tm.base._url)), 'sem o mapa vetorial: usa o mapa de ruas da Esri (' + ofmRequests + ' tentativas)');
  // ---- modo trabalho: fica ligado e só marca o percurso acima da velocidade mínima
  const wf = await p.evaluate(() => {
    const st = { pts: [], dist: 0, count: 0, maxSpd: 0, work: true, minSpd: 10 / 3.6 }, t0 = 2e12;
    const r = [
      tripAcceptFix(st, { t: t0, lat: -23.5, lng: -46.6, acc: 5, spd: 1 }),               // a pé
      tripAcceptFix(st, { t: t0 + 10000, lat: -23.5001, lng: -46.6, acc: 5, spd: 1.2 }),  // a pé
      tripAcceptFix(st, { t: t0 + 20000, lat: -23.5011, lng: -46.6, acc: 5, spd: 8 }),    // 29 km/h
      tripAcceptFix(st, { t: t0 + 30000, lat: -23.5021, lng: -46.6, acc: 5, spd: null }), // sem velocidade: 11 m/s pelas posições
      tripAcceptFix(st, { t: t0 + 60000, lat: -23.5022, lng: -46.6, acc: 5, spd: null })  // parado no semáforo
    ];
    return { r, n: st.pts.length };
  });
  assert(wf.r.join() === 'false,false,true,true,false' && wf.n === 2, 'modo trabalho ignora parado/a pé e marca acima de 10 km/h (' + wf.r.join() + ')');
  await p.evaluate(() => { clearRoute(true); setSheet('peek'); }); await p.waitForTimeout(350);
  await ctx.setGeolocation({ latitude: -23.55, longitude: -46.64, accuracy: 6 }); await p.waitForTimeout(100);
  await p.click('#tmWorkBtn'); await p.waitForTimeout(150);
  const w1 = await p.evaluate(() => ({ st: webTrip.status(), bar: $('tmRideBar').textContent, wanted: localStorage.getItem('mg5_work') }));
  assert(w1.st.active && w1.st.work && w1.bar.includes('Desligar') && w1.wanted, 'botão 💼 Trabalho liga o modo trabalho');
  for (let i = 1; i <= 12; i++) { await p.clock.fastForward(5000); await ctx.setGeolocation({ latitude: -23.55 + i * 0.0009, longitude: -46.64, accuracy: 6 }); await p.waitForTimeout(30); }
  dialogs.length = 0;
  await p.click('#tmStopBtn'); await p.waitForTimeout(200);
  const w2 = await p.evaluate(() => { const r = APP.rides[APP.rides.length - 1]; return { purpose: r.purpose, name: r.name, work: r.work, dist: r.dist, wanted: localStorage.getItem('mg5_work'), active: webTrip.status().active }; });
  assert(dialogs.some(d => d.includes('modo trabalho')) && w2.purpose === 'trabalho' && w2.work && /^Trabalho \d\d\/\d\d$/.test(w2.name) && w2.dist >= 0.9 && !w2.wanted && !w2.active, 'modo trabalho salvo como "Trabalho" (' + w2.name + ', ' + w2.dist + ' km)');
  await p.evaluate(() => closeModal('modalRide'));

  // ---- plano de viagem longa: abastecimento e paradas
  const tp = await p.evaluate(() => {
    APP.settings.tank = 5; APP.settings.consumption = 30; // autonomia de 150 km
    const coords = Array.from({ length: 301 }, (_, i) => [-23 + i * 0.009, -46]);
    const cum = coords.map((c, i) => i * 1000);
    const pois = [100, 180, 250].map(k => ({ id: 'f' + k, kind: 'fuel', lat: coords[k][0], lng: -46, along: k * 1000, off: 20, name: 'Posto ' + k }));
    const plan = { coords, cum, dist: 300000, dur: 4 * 3600, pois: { list: pois, long: true } };
    const f = fuelPlan(plan), r = restPlan(plan);
    return { fuel: f.stops.map(s => s.gap ? 'gap' : s.along / 1000), rest: r.stops.map(s => s.at / 1000), restPoi: r.stops.map(s => s.poi && s.poi.name), h: r.motoH / 3600 };
  });
  assert(tp.fuel.join() === '100,180', 'plano de abastecimento pelos postos do caminho (' + tp.fuel.join() + ')');
  assert(tp.rest.join() === '120,240' && tp.restPoi.join() === 'Posto 100,Posto 250' && tp.h === 4, 'paradas a cada ~120 km (150 cc) sugerindo um posto perto (' + tp.rest.join() + ' / ' + tp.restPoi.join() + ')');

  // ---- especialista: perfil pela moto cadastrada
  const ex = await p.evaluate(() => {
    APP.settings.model = 'Hoda 150 Fan'; APP.settings.year = 2011; APP.settings.cc = 0; APP.settings.bikeType = '';
    const pr = motoProfile(), id = idealSpeed(pr);
    navigateTo('expert');
    return { cc: pr.cc, type: pr.type, brand: pr.brand, id: id.min + '-' + id.max };
  });
  await p.waitForTimeout(200);
  ex.body = await p.textContent('#expertBody');
  assert(ex.cc === 150 && ex.type === 'street' && ex.brand === 'honda' && ex.id === '60-75', 'perfil da moto pelo nome (150 cc, street, Honda)');
  assert(ex.body.includes('60–75 km/h') && ex.body.includes('10W-30') && ex.body.includes('Manual do proprietário'), 'página Especialista com velocidade ideal, óleo e manual');
  // scooter: sem corrente/embreagem, com correia CVT
  const sc = await p.evaluate(() => { APP.settings.model = 'Honda PCX 160'; renderExpert(); const pr = motoProfile(); return { type: pr.type, cc: pr.cc, changes: expertChanges().map(c => c.item ? c.item.name : c.name || '') }; });
  assert(sc.type === 'scooter' && sc.cc === 160 && sc.changes.length > 0, 'scooter detectado pelo modelo (' + sc.changes.length + ' ajustes)');
  await p.click('#expertBody button[onclick="applyExpertIntervals()"]'); await p.waitForTimeout(100);
  const ap = await p.evaluate(() => ({ left: expertChanges().length, chain: APP.maintenanceItems.filter(i => /corrente/i.test(i.name)).map(i => isActive(i)) }));
  assert(ap.left === 0 && ap.chain.length && ap.chain.every(a => !a), 'ajusta os intervalos para a moto (scooter: corrente desativada)');
  await p.evaluate(() => { APP.settings.model = 'Hoda 150 Fan'; renderExpert(); });
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; openOwnerManual(); });
  const man = await p.evaluate(() => window.__opened[0] || '');
  assert(man.includes('google.com/search') && decodeURIComponent(man).includes('manual do propriet') && decodeURIComponent(man).includes('site:honda.com.br'), 'botão do manual busca o PDF oficial');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/expert.png', fullPage: false });
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(200);

  // ---- a janela da viagem fica por cima do mapa (painel e busca não cobrem os botões)
  await p.evaluate(() => openRide(APP.rides[APP.rides.length - 1].id)); await p.waitForTimeout(300);
  const cover = await p.evaluate(() => {
    const btns = [...document.querySelectorAll('#modalRide .modal-footer button, #modalRide button')].filter(b => b.offsetParent);
    return btns.filter(b => { const r = b.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) return false; const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(el && el.closest('#gmRoot')); }).map(b => b.textContent.trim());
  });
  assert(cover.length === 0, 'janela da viagem não fica atrás do mapa ' + cover.join(','));
  await p.evaluate(() => closeModal('modalRide'));

  // sem internet
  routeFail = true;
  await p.evaluate(() => selectDestination({ name: 'X', lat: -23.52, lng: -46.62 }));
  assert(await waitText(p, '#toastContainer', 'Não foi possível calcular a rota') && await p.evaluate(() => !tm.plan), 'sem internet: avisa que não deu para calcular a rota');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
