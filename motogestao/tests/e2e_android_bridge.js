// Testa a integração com a ponte nativa (window.AndroidBridge) usando um mock.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Sao_Paulo' });
  await ctx.route('https://tile.openstreetmap.org/**', r => r.abort()); // mapa sem internet
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-12-02T10:00:00-03:00') });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('dialog', d => d.accept());
  await p.addInitScript(() => {
    window.__calls = [];
    const rec = name => (...a) => { window.__calls.push([name, ...a]); if (window.__ret && window.__ret[name]) return window.__ret[name](...a); return name === 'saveFile' ? (window.__failSave ? 'ERRO: disco cheio' : 'Downloads/MotoGestao/' + a[0]) : undefined; };
    window.AndroidBridge = {};
    ['saveFile', 'shareFile', 'shareText', 'printHtml', 'keepScreenOn', 'vibrate', 'openUrl', 'setTheme', 'getVersion', 'scheduleReminders', 'requestNotificationPermission', 'getLocation', 'openLocationSettings', 'openAppSettings', 'locWatch', 'tripStart', 'tripStartWork', 'tripStatus', 'tripPoints', 'tripStop', 'tripDiscard', 'batteryOptimized', 'openBatterySettings'].forEach(n => window.AndroidBridge[n] = rec(n));
  });
  await p.goto('http://127.0.0.1:8765/index.html');
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Maria'); await p.fill('#regEmail', 'maria@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]');
  await p.waitForTimeout(50);
  const calls = () => p.evaluate(() => window.__calls.splice(0));
  let c = await calls();
  assert(c.some(x => x[0] === 'scheduleReminders' && x[1] === '[]'), 'lembretes sincronizados ao entrar');
  assert(await p.evaluate(() => IS_ANDROID && document.body.classList.contains('is-android') && $('folderCard').classList.contains('hidden')), 'modo Android detectado; pasta local oculta');

  // Documento com vencimento e manutenção com previsão → lembretes nativos
  await p.evaluate(() => {
    APP.documents.push({ id: 1, type: 'ipva', desc: 'IPVA 2027', value: 300, dueDate: '2027-01-20', paid: false });
    APP.fuel.push({ id: 2, liters: 10, value: 60, km: 1000, date: '2026-11-01', full: true });
    APP.fuel.push({ id: 3, liters: 10, value: 60, km: 1600, date: '2026-12-01', full: true });
    APP.maintenance.push({ id: 4, type: 'Troca de Óleo', value: 60, km: 1000, date: '2026-11-01' });
    bumpKm(1600);
    persist(); afterDataChange();
  });
  c = await calls();
  const sched = c.filter(x => x[0] === 'scheduleReminders').pop();
  const rem = sched ? JSON.parse(sched[1]) : [];
  // 9h em São Paulo = 12h UTC; óleo: 600 km em 30 dias = 20 km/dia → faltam 2400 km ≈ 120 dias → 01/04/2027
  assert(rem.some(r => r.title.includes('vence em 7 dias') && new Date(r.at).getUTCHours() === 12) && rem.some(r => r.title.includes('Troca de Óleo') && r.text.includes('01/04/2027')), 'lembretes de documento e manutenção (' + rem.length + ')');
  assert(rem.every(r => r.at > Date.now()) && rem.every((r, i) => !i || rem[i - 1].at <= r.at), 'lembretes futuros e ordenados');

  await p.evaluate(() => { navigateTo('settings'); }); await p.waitForTimeout(100);
  await p.uncheck('#setReminders'); await p.click('#page-settings form button[type=submit]');
  c = await calls();
  assert(c.some(x => x[0] === 'scheduleReminders' && x[1] === '[]'), 'desligar lembretes cancela notificações');
  await p.check('#setReminders'); await p.click('#page-settings form button[type=submit]');
  c = await calls();
  assert(c.some(x => x[0] === 'requestNotificationPermission'), 'pede permissão de notificação ao ativar');

  await p.evaluate(() => exportCSV()); c = await calls();
  assert(c.some(x => x[0] === 'saveFile' && x[1].endsWith('.csv') && x[3].includes('Abastecimento')), 'CSV salvo via ponte');
  assert(c.some(x => x[0] === 'vibrate' && x[1] === '50,50,50'), 'vibração via ponte');
  await p.evaluate(() => downloadJSON()); c = await calls();
  assert(c.some(x => x[0] === 'saveFile' && JSON.parse(x[3]).data.fuel.length === 2), 'backup JSON salvo via ponte');
  await p.evaluate(() => backupEmail()); c = await calls();
  assert(c.some(x => x[0] === 'shareFile' && x[2] === 'application/json'), 'compartilhar backup via ponte');
  await p.evaluate(() => { setPdfPeriod('year'); generatePDF(); }); c = await calls();
  assert(c.some(x => x[0] === 'printHtml' && x[1].includes('Relatório de gastos')), 'PDF via impressão nativa');
  await p.evaluate(() => { $('autoBackup').checked = true; toggleAutoBackup(); }); c = await calls();
  assert(c.some(x => x[0] === 'saveFile' && x[1].includes('_auto_')) && await p.evaluate(() => APP.lastAutoBackup === todayStr()), 'backup automático diário');
  await p.evaluate(() => toggleTheme()); c = await calls();
  assert(c.some(x => x[0] === 'setTheme'), 'tema sincroniza barras do sistema');
  await p.evaluate(() => { window.__failSave = true; window.__r = saveFile('a.json', 'application/json', '{}'); });
  assert(await p.evaluate(() => window.__r === false && $('toastContainer').textContent.includes('disco cheio')), 'erro ao salvar é mostrado');
  await p.evaluate(() => { APP.stations.push({ id: 9, name: 'Posto X', lat: -23.5, lng: -46.6, rating: 0 }); openStationMap(9); }); c = await calls();
  assert(c.some(x => x[0] === 'openUrl' && x[1].includes('query=-23.5,-46.6')), 'mapa do posto abre pelo app nativo');
  await p.evaluate(() => navigateTo('reminders')); await p.waitForTimeout(100);
  assert((await p.textContent('#remNotifHint')).includes('notificação às 9h'), 'lembretes informam notificação no Android');
  // GPS nativo dos postos
  await p.evaluate(() => navigateTo('fuel')); await p.waitForTimeout(100);
  await p.evaluate(() => { APP.stations.push({ id: 10, name: 'Shell Centro', lat: -23.55, lng: -46.63, rating: 0 }); });
  await p.click('#fuelGpsBtn'); await p.waitForTimeout(50);
  c = await calls();
  let g = c.find(x => x[0] === 'getLocation');
  assert(g && /^g\d+$/.test(g[1]) && g[2] === 0, 'GPS pedido ao app nativo (posição nova)');
  assert((await p.textContent('#fuelGeoInfo')).includes('Buscando'), 'mostra "buscando localização"');
  await p.evaluate(id => window.__nativeGeoResult(id, JSON.stringify({ lat: -23.5501, lng: -46.6301, acc: 12, age: 0, provider: 'gps', approx: false })), g[1]);
  await p.waitForTimeout(50);
  assert(await p.inputValue('#fuelStation') === 'Shell Centro' && (await p.textContent('#fuelGeoInfo')).includes('Você está no posto Shell Centro') && await p.evaluate(() => fuelGeo && fuelGeo.acc === 12), 'posição nativa reconhece o posto');
  await p.fill('#fuelStation', '');
  await p.click('#fuelGpsBtn'); await p.waitForTimeout(50);
  g = (await calls()).find(x => x[0] === 'getLocation');
  await p.evaluate(id => window.__nativeGeoResult(id, JSON.stringify({ lat: -23.6, lng: -46.7, acc: 2000, approx: true })), g[1]);
  await p.waitForTimeout(50);
  assert((await p.textContent('#fuelGeoInfo')).includes('Localização aproximada'), 'avisa localização aproximada');
  await p.click('#fuelGpsBtn'); await p.waitForTimeout(50);
  g = (await calls()).find(x => x[0] === 'getLocation');
  await p.evaluate(id => window.__nativeGeoResult(id, '{"error":"off"}'), g[1]);
  await p.waitForTimeout(150);
  c = await calls();
  assert(c.some(x => x[0] === 'openLocationSettings') && (await p.textContent('#toastContainer')).includes('desligada'), 'GPS desligado: oferece abrir configurações');
  assert((await p.textContent('#fuelGeoInfo')).includes('Localização aproximada') && await p.evaluate(() => $('fuelGpsBtn').textContent === '📍' && !$('fuelGpsBtn').disabled), 'erro mantém o local anterior e libera o botão');
  await p.click('#fuelGpsBtn'); await p.waitForTimeout(50);
  g = (await calls()).find(x => x[0] === 'getLocation');
  await p.evaluate(id => window.__nativeGeoResult(id, '{"error":"denied_forever"}'), g[1]);
  await p.waitForTimeout(150);
  c = await calls();
  assert(c.some(x => x[0] === 'openAppSettings'), 'permissão bloqueada: oferece abrir configurações do app');
  await p.evaluate(() => { lastPosition = null; navigateTo('stations'); $('stSort').value = 'near'; renderStations(); }); await p.waitForTimeout(50);
  g = (await calls()).find(x => x[0] === 'getLocation');
  assert(g && g[2] === 60000, '"mais perto" aceita posição de até 1 min');
  await p.evaluate(id => { window.__nativeGeoResult(id, JSON.stringify({ lat: -23.55, lng: -46.63, acc: 20 })); window.__nativeGeoResult(id, '{"error":"off"}'); }, g[1]);
  await p.waitForTimeout(50);
  assert((await p.textContent('#stationsList')).includes('a 0 m'), 'distância calculada com a posição nativa (resposta repetida ignorada)');
  // Viagem gravada pelo serviço nativo
  await p.evaluate(() => {
    window.__trip = { active: false };
    window.__ret = {
      tripStatus: () => JSON.stringify(window.__trip),
      batteryOptimized: () => true,
      tripPoints: from => JSON.stringify((window.__tripPts || []).slice(from)),
      tripStop: () => { const t = window.__trip.start; window.__trip = { active: false }; return JSON.stringify({ start: t, end: t + 600000, points: Array.from({ length: 21 }, (_, i) => [t + i * 30000, -23.55 + i * 0.002, -46.63, 6, 8]) }); }
    };
    APP.settings.currentKm = 1600; navigateTo('rides');
  });
  await p.waitForTimeout(100); c = await calls();
  assert(c.some(x => x[0] === 'locWatch' && x[1] === true), 'mapa liga o GPS nativo ao abrir a tela de Viagens');
  await p.evaluate(() => window.__nativeLocWatch(JSON.stringify({ lat: -23.551, lng: -46.631, acc: 9 })));
  assert(await p.evaluate(() => tm.me && Math.abs(tm.me.getLatLng().lat + 23.551) < 1e-9 && $('tmStatus').classList.contains('hidden')), 'posição do GPS nativo no mapa antes de iniciar a viagem');
  await p.evaluate(() => window.__nativeLocWatch('{"error":"off"}')); await p.waitForTimeout(150);
  c = await calls();
  assert((await p.textContent('#tmStatus')).includes('desligada') && c.some(x => x[0] === 'openLocationSettings'), 'GPS desligado: aviso no mapa e atalho para ligar');
  await p.evaluate(() => window.__nativeLocWatch(JSON.stringify({ lat: -23.551, lng: -46.631, acc: 9 })));
  assert(await p.evaluate(() => $('tmStatus').classList.contains('hidden')), 'aviso some quando o GPS volta');
  await calls();
  assert(await p.isVisible('#rideBattery'), 'pede para liberar da economia de bateria');
  await p.evaluate(() => setSheet('full')); await p.waitForTimeout(350);
  await p.click('#rideBattery button'); c = await calls();
  assert(c.some(x => x[0] === 'openBatterySettings'), 'abre a configuração de bateria');
  await p.click('#tmStartBtn'); await p.waitForTimeout(50);
  g = (await calls()).find(x => x[0] === 'tripStart');
  assert(g && /^t\d+$/.test(g[1]), 'viagem começa pelo serviço nativo');
  await p.evaluate(id => { window.__trip = { active: true, start: Date.now() - 65000, dist: 1234, count: 40, maxSpd: 16.7, curSpd: 11.1, lastFix: Date.now(), acc: 7 }; window.__nativeGeoResult(id, '{"ok":true,"approx":false}'); }, g[1]);
  await p.waitForTimeout(50);
  const liveN = await p.textContent('#rideLive');
  assert(liveN.includes('1,23') && liveN.includes('0:01:05') && liveN.includes('40 km/h') && liveN.includes('60 km/h') && liveN.includes('GPS ok (±7 m)'), 'tela ao vivo com dados do serviço');
  // percurso no mapa: busca só os pontos novos no serviço nativo
  await p.evaluate(() => { const t = Date.now(); window.__tripPts = Array.from({ length: 12 }, (_, i) => [t + i * 3000, -23.55 + i * 0.0004, -46.63, 6, 11]); });
  await p.clock.runFor(2100);
  await p.evaluate(() => { const t = Date.now(); for (let i = 12; i < 15; i++) window.__tripPts.push([t + i * 3000, -23.55 + i * 0.0004, -46.63, 6, 11]); });
  await p.clock.runFor(2100);
  c = await calls();
  const froms = c.filter(x => x[0] === 'tripPoints').map(x => x[1]);
  const mmN = await p.evaluate(() => tm.track ? tm.track.getLatLngs().length : 0);
  assert(froms.includes(0) && froms[froms.length - 1] === 12 && mmN === 15, `percurso no mapa com os pontos do serviço (pedidos a partir de ${[...new Set(froms)].join(', ')})`);
  // encerrada pelo botão da notificação: o app salva sozinho
  await p.evaluate(() => { window.__trip.active = false; window.__trip.pending = true; });
  await p.clock.runFor(2100);
  c = await calls();
  const rideN = await p.evaluate(() => APP.rides[0]);
  assert(c.some(x => x[0] === 'tripStop') && rideN && Math.abs(rideN.dist - 4.45) < 0.02 && rideN.maxSpd === 28.8, 'viagem encerrada na notificação é salva (' + (rideN && rideN.dist) + ' km)');
  assert(await p.evaluate(() => APP.settings.currentKm === 1604 && $('modalRide').classList.contains('active')), 'odômetro atualizado e detalhes abertos');
  await p.evaluate(() => closeModal('modalRide'));
  await p.click('#tmStartBtn'); await p.waitForTimeout(50);
  g = (await calls()).find(x => x[0] === 'tripStart');
  await p.evaluate(id => window.__nativeGeoResult(id, '{"error":"off"}'), g[1]); await p.waitForTimeout(150);
  c = await calls();
  assert(c.some(x => x[0] === 'openLocationSettings') && await p.evaluate(() => $('rideLive').dataset.mode === 'idle'), 'GPS desligado ao iniciar viagem: oferece ligar');
  await p.evaluate(() => { window.__trip = { active: true, start: Date.now(), dist: 0, count: 0, maxSpd: 0, lastFix: 0, acc: 0 }; ensureRideTimer(); });
  await p.click('#rideLive .btn-secondary'); c = await calls();
  assert(c.some(x => x[0] === 'tripDiscard'), 'descartar pelo serviço nativo');
  // modo trabalho no serviço nativo: velocidade mínima das Configurações e religa se o Android parar o serviço
  await p.evaluate(() => { APP.settings.workMinSpeed = 15; window.__trip = { active: false }; renderRides(); });
  await p.click('#tmWorkBtn'); await p.waitForTimeout(50);
  g = (await calls()).find(x => x[0] === 'tripStartWork');
  assert(g && /^t\d+$/.test(g[1]) && g[2] === 15, 'modo trabalho começa pelo serviço nativo com a velocidade mínima (' + (g && g[2]) + ' km/h)');
  await p.evaluate(id => { window.__trip = { active: true, work: true, minSpd: 15 / 3.6, start: Date.now() - 3600e3, dist: 5000, count: 50, maxSpd: 14, curSpd: 0, lastFix: Date.now(), acc: 6 }; window.__nativeGeoResult(id, '{"ok":true,"approx":false}'); }, g[1]);
  await p.waitForTimeout(50);
  assert((await p.textContent('#rideLive')).includes('Modo trabalho') && (await p.textContent('#tmRideBar')).includes('Desligar'), 'tela mostra o modo trabalho ligado');
  const nRides = await p.evaluate(() => APP.rides.length);
  await p.evaluate(() => { window.__ret.tripStop = () => { const t = window.__trip.start; window.__trip = { active: false }; return JSON.stringify({ start: t, end: t + 600000, work: true, byUser: false, points: Array.from({ length: 21 }, (_, i) => [t + i * 30000, -23.55 + i * 0.002, -46.63, 6, 8]) }); }; window.__trip.active = false; window.__trip.pending = true; });
  await p.clock.runFor(2100); await p.waitForTimeout(50); await p.clock.runFor(400); await p.waitForTimeout(50);
  c = await calls();
  const wr = await p.evaluate(() => ({ r: APP.rides[APP.rides.length - 1], n: APP.rides.length, modal: $('modalRide').classList.contains('active') }));
  assert(wr.n === nRides + 1 && wr.r.purpose === 'trabalho' && !wr.modal && c.some(x => x[0] === 'tripStartWork'), 'serviço parado pelo Android: salva o trecho e religa o modo trabalho sozinho');
  await p.evaluate(() => { window.__trip = { active: true, work: true, start: Date.now(), dist: 0, count: 0, maxSpd: 0, lastFix: 0, acc: 0 }; ensureRideTimer(); });
  await p.evaluate(() => discardRide()); await calls();
  assert(await p.evaluate(() => !localStorage.getItem('mg5_work')), 'descartar desliga o modo trabalho');
  await p.evaluate(() => navigateTo('dashboard')); c = await calls();
  assert(c.some(x => x[0] === 'locWatch' && x[1] === false), 'GPS do mapa desliga ao sair da tela de Viagens');
  // atalho do Android (motogestao://page/fuel) chama navigateTo via APP global
  assert(await p.evaluate(() => typeof window.APP === 'object' && (navigateTo('maintenance'), currentPage === 'maintenance')), 'APP exposto para o shell nativo');
  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
