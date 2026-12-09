// Testa a gravação de viagens no navegador (GPS simulado) e os cálculos do percurso.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const errors = [];
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
// PNG 1x1 cinza para simular o fundo do mapa sem acessar a internet
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAI2QOxkeVDQQAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  let tileRequests = 0;
  await ctx.route('https://tile.openstreetmap.org/**', r => { tileRequests++; r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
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
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1');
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
  await p.click('#rideStartBtn');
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

  // ---- mini mapa ao vivo
  const mm = await p.evaluate(() => {
    const el = $('rlMap'), svg = el.querySelector('svg');
    return { pts: svg.querySelectorAll('polyline')[1].getAttribute('points').split(' ').length, here: !!svg.querySelector('.here-dot'), start: !!svg.querySelector('circle[fill="#10b981"]'), tiles: el.querySelectorAll('.ride-tile').length, view: el.dataset.view, follow: document.querySelector('#rlMapWrap .map-btn.active').dataset.m };
  });
  assert(mm.pts === 30 && mm.here && mm.start && mm.tiles > 0 && mm.follow === 'follow' && mm.view.startsWith('16/'), `mini mapa ao vivo: percurso (${mm.pts} pontos), posição atual e fundo (${mm.tiles} blocos)`);
  // um passo a mais dentro da área visível: o fundo não é refeito (não pisca)
  const tile0 = await p.evaluate(() => { window.__tile0 = $('rlMap').querySelector('.ride-tile'); return $('rlMap').dataset.view; });
  await p.evaluate(() => setLiveMap({ mode: 'follow' })); // recentraliza na posição atual
  const v1 = await p.evaluate(() => { window.__tile1 = $('rlMap').querySelector('.ride-tile'); return $('rlMap').dataset.view; });
  await p.clock.fastForward(5000); await ctx.setGeolocation({ latitude: lat0 + 31 * 0.0005, longitude: lng0, accuracy: 8 }); await p.waitForTimeout(40);
  await p.clock.runFor(2100);
  const step = await p.evaluate(() => ({ view: $('rlMap').dataset.view, same: $('rlMap').querySelector('.ride-tile') === window.__tile1, pts: $('rlMap').querySelectorAll('polyline')[1].getAttribute('points').split(' ').length }));
  assert(step.same && step.view === v1 && step.pts === 31, 'novo ponto atualiza só o traçado, sem refazer o fundo');
  // percurso todo: todos os pontos dentro do mini mapa
  await p.click('#rlMapWrap .map-btn[data-m="all"]'); await p.waitForTimeout(50);
  const all = await p.evaluate(() => {
    const el = $('rlMap'), W = el.clientWidth, H = el.clientHeight;
    const xy = el.querySelectorAll('polyline')[1].getAttribute('points').split(' ').map(q => q.split(',').map(Number));
    return { inside: xy.every(([x, y]) => x >= 0 && x <= W && y >= 0 && y <= H), mode: JSON.parse(localStorage.getItem('mg5_livemap')).mode, view: el.dataset.view };
  });
  assert(all.inside && all.mode === 'all' && all.view !== v1, 'modo percurso mostra todo o trajeto (preferência salva)');
  await p.click('#rlMapToggle'); await p.waitForTimeout(50);
  assert(!(await p.isVisible('#rlMap')) && (await p.textContent('#rlMapToggle')).includes('Mostrar mapa'), 'dá para ocultar o mini mapa');
  await p.click('#rlMapToggle'); await p.click('#rlMapWrap .map-btn[data-m="follow"]'); await p.waitForTimeout(50);
  assert(await p.isVisible('#rlMap'), 'e mostrar de novo');
  const empty = await p.evaluate(() => { const d = document.createElement('div'); drawLiveMap(d, [], 'follow'); return d.textContent; });
  assert(empty.includes('Aguardando o GPS'), 'mini mapa espera o primeiro sinal do GPS');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/ride_minimap.png', fullPage: false });

  // barra "gravando" nas outras telas
  await p.evaluate(() => navigateTo('fuel')); await p.clock.runFor(2100);
  assert(await p.isVisible('#rideBar') && (await p.textContent('#rideBarText')).includes('1,7 km'), 'barra de gravação aparece nas outras telas');
  await p.click('#rideBar'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => currentPage === 'rides') && !(await p.isVisible('#rideBar')), 'barra leva à tela de viagens');

  // recarregar a página não perde a viagem
  await p.reload(); await p.waitForTimeout(300);
  assert(await p.evaluate(() => webTrip.status().active && webTrip.status().count === 31 && webTrip.watch != null), 'viagem continua após recarregar a página');
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(100);

  // encerra
  await p.click('#rideLive .btn-danger'); await p.waitForTimeout(200);
  const saved = await p.evaluate(() => ({ ride: APP.rides[0], n: APP.rides.length, odo: APP.settings.currentKm, log: APP.kmLog[APP.kmLog.length - 1], rec: localStorage.getItem('mg5_trip_rec'), routePts: decodeRoute(APP.rides[0].route).length }));
  const r = saved.ride;
  assert(saved.n === 1 && Math.abs(r.dist - 1.72) < 0.01, 'viagem salva com ' + r.dist + ' km');
  assert(r.duration >= 271 && r.duration <= 285, 'tempo total ' + r.duration + ' s');
  assert(Math.abs(r.moving - 150) <= 6 && Math.round(r.dist / (r.moving / 3600)) >= 38 && Math.round(r.dist / (r.moving / 3600)) <= 42, `em movimento ${r.moving} s, média ${Math.round(r.dist / (r.moving / 3600))} km/h`);
  assert(r.cost === 0.26, 'custo estimado de combustível ' + r.cost);
  assert(r.odoKm === 2 && saved.odo === 10002 && saved.log.rideId === r.id && saved.log.km === 10002, 'km somados ao odômetro (+2)');
  assert(saved.rec === null && saved.routePts >= 2, 'gravação limpa e percurso guardado');
  assert(await p.isVisible('#modalRide') && (await p.textContent('#rdStats')).includes('1,72 km') && (await p.textContent('#rdOdo')).includes('+2 km'), 'detalhes abertos ao encerrar');
  await p.waitForTimeout(300);
  const map = await p.evaluate(() => ({ pts: $('rdMap').querySelector('polyline').getAttribute('points').split(' ').length, tiles: $('rdMap').querySelectorAll('.ride-tile').length, attr: $('rdMap').classList.contains('has-tiles') && getComputedStyle($('rdMap').querySelector('.ride-attr')).display !== 'none' }));
  assert(map.pts >= 2 && map.tiles > 0 && tileRequests > 0 && map.attr, `mapa com percurso (${map.pts} pontos) e fundo (${map.tiles} blocos)`);
  if (SHOTS) await p.screenshot({ path: SHOTS + '/ride_detail.png' });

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
  await p.click('#rideStartBtn'); await p.waitForTimeout(100);
  await p.clock.fastForward(5000); await ctx.setGeolocation({ latitude: lat0 + 30 * 0.0005 + 0.0003, longitude: lng0, accuracy: 8 }); await p.waitForTimeout(40);
  await p.click('#rideLive .btn-danger'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => APP.rides.length === 1 && !webTrip.status().active) && (await p.textContent('#toastContainer')).includes('muito curta'), 'viagem curta não é salva');

  // descartar
  await p.click('#rideStartBtn'); await p.waitForTimeout(100);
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
  await p.click('#rideStartBtn'); await p.waitForTimeout(300);
  assert(await p.evaluate(() => !webTrip.status().active) && (await p.textContent('#toastContainer')).includes('Permita'), 'sem permissão: avisa e não grava');

  // ➕ Viagem
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await p.evaluate(() => { navigateTo('dashboard'); openModal('modalQuickAdd'); });
  await p.click('#modalQuickAdd button[onclick="quickAction(\'ride\')"]'); await p.waitForTimeout(300);
  assert(await p.evaluate(() => currentPage === 'rides' && webTrip.status().active), 'botão ➕ Viagem começa a gravar');
  await p.evaluate(() => webTrip.discard());

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
