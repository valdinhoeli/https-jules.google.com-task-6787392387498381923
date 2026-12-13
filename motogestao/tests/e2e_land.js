// Testa a tela deitada (central multimídia do carro, tela de guidão, tablet): barra lateral,
// Painel em colunas, mapa com o painel ao lado, sem rolagem lateral, e a volta para a tela em pé.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const enc = pts => { let o = '', pa = 0, pb = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }; pts.forEach(([a, b]) => { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); o += e(A - pa) + e(B - pb); pa = A; pb = B; }); return o; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1024, height: 600 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  await ctx.route('https://overpass-api.de/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"elements":[]}' }));
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  await ctx.route('https://routing.openstreetmap.de/**', r => {
    const geom = enc([[-23.5345, -46.63], [-23.52, -46.63], [-23.52, -46.60], [-23.50, -46.60]]);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'Ok', waypoints: [{ name: 'A' }, { name: 'Rua B' }], routes: [{ distance: 6500, duration: 720, geometry: geom, legs: [{ steps: [
      { distance: 1600, name: 'Rua A', maneuver: { type: 'depart', location: [-46.63, -23.5345] } },
      { distance: 3000, name: 'Avenida C', maneuver: { type: 'turn', modifier: 'right', location: [-46.63, -23.52] } },
      { distance: 1900, name: 'Rua B', maneuver: { type: 'turn', modifier: 'left', location: [-46.60, -23.52] } },
      { distance: 0, name: '', maneuver: { type: 'arrive', location: [-46.60, -23.50] } }] }] }] }) });
  });
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -23.5345, longitude: -46.63, accuracy: 8 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(URL);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]');
  await p.waitForTimeout(200);
  await p.evaluate(() => {
    Object.assign(APP.settings, { model: 'Fiat Argo 1.0', currentKm: 30000, consumption: 12, tank: 48 });
    APP.vehicles[0].kind = 'carro';
    APP.fuel.push({ id: 1, date: addDays(todayStr(), -2), liters: 40, value: 240, km: 29900, full: true, station: 'Posto A' });
    persist(); renderAll(); document.querySelectorAll('.toast').forEach(t => t.remove());
  });
  const noOverflow = () => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 && document.querySelector('.app-main').scrollWidth <= document.querySelector('.app-main').clientWidth + 1);

  // ---- central do carro 1024x600
  const shell = await p.evaluate(() => { const t = document.querySelector('.tabbar').getBoundingClientRect(), m = document.querySelector('.app-main').getBoundingClientRect(); return { land: document.body.classList.contains('land'), tw: t.width, th: t.height, tl: t.left, ml: m.left, items: [...document.querySelectorAll('.tab-item')].map(i => Math.round(i.getBoundingClientRect().left)) }; });
  assert(shell.land && shell.tl === 0 && shell.tw < 100 && shell.th > 500 && shell.ml >= shell.tw - 1 && new Set(shell.items).size === 1, 'tela deitada: menu vira barra lateral e o conteúdo fica ao lado');
  const dash = await p.evaluate(() => { const xs = [...document.querySelectorAll('#page-dashboard > .card:not(.hidden)')].map(c => Math.round(c.getBoundingClientRect().left)); return { cols: new Set(xs).size, n: xs.length }; });
  assert(dash.cols === 2 && dash.n >= 3, `Painel em 2 colunas (${dash.n} cartões)`);
  assert(await noOverflow(), 'Painel sem rolagem para o lado');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/land_dashboard.png' });
  for (const pg of ['fuel', 'maintenance', 'reminders', 'expenses', 'settings', 'expert', 'sos', 'repairs', 'shops', 'legal', 'backup']) {
    await p.evaluate(x => navigateTo(x), pg); await p.waitForTimeout(80);
    if (!(await noOverflow())) assert(false, 'sem rolagem para o lado em ' + pg);
  }
  assert(true, 'nenhuma tela com rolagem para o lado');

  // ---- mapa: painel à esquerda
  await p.click('.tab-item[data-page=rides]'); await p.waitForTimeout(800);
  let mp = await p.evaluate(() => { const r = e => $(e).getBoundingClientRect(); const sh = r('gmSheet'), map = r('tripMap'), top = r('gmTop'), root = r('gmRoot'); return { sh: [sh.left, sh.top, sh.width, sh.height], map: [map.left, map.width], top: top.left, root: [root.left, root.height], leaflet: tm.map.getSize().x, ins: mapInsets() }; });
  assert(Math.round(mp.sh[0]) === Math.round(mp.root[0]) && mp.sh[2] >= 300 && mp.sh[2] <= 420 && Math.abs(mp.sh[3] - mp.root[1]) < 2, `painel do mapa fixo à esquerda (${Math.round(mp.sh[2])} px, altura toda)`);
  assert(Math.abs(mp.map[0] - (mp.sh[0] + mp.sh[2])) < 2 && Math.abs(mp.leaflet - mp.map[1]) < 2 && mp.top > mp.map[0], 'mapa ocupa o resto da tela, com a busca em cima dele');
  assert(mp.ins.bottom === 0 && await p.evaluate(() => getComputedStyle($('gmRoot')).getPropertyValue('--peek').trim() === '0px'), 'nada cobre a parte de baixo do mapa');
  // rota até o destino
  await p.evaluate(() => selectDestination({ name: 'Rua B', lat: -23.50, lng: -46.60 })); await p.waitForTimeout(800);
  const rt = await p.evaluate(() => ({ panel: $('tmRoute').textContent, steps: $('tmSteps').textContent, inView: tm.route && tm.route.getLatLngs().every(ll => tm.map.getBounds().contains(ll)), shT: $('gmSheet').style.transform, more: getComputedStyle($('gmMore')).overflowY }));
  assert(rt.panel.includes('Rua B') && rt.steps.includes('Vire à direita') && rt.inView, 'rota no painel lateral com o passo a passo e a rota toda visível no mapa');
  assert(await noOverflow(), 'mapa sem rolagem para o lado');
  const card = await p.textContent('#tmTrip');
  assert(card.includes('Tempo estimado') && card.includes('ideal para o carro') && card.includes('estepe') && !card.includes(' cc') && !card.includes('orrente'), 'plano da viagem com textos de carro');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.waitForTimeout(300); await p.screenshot({ path: SHOTS + '/land_map.png' }); }
  // navegando: faixa da manobra em cima do mapa, velocímetro no canto do mapa
  await p.click('#tmStartBtn'); await p.waitForTimeout(400);
  await ctx.setGeolocation({ latitude: -23.53, longitude: -46.63, accuracy: 8 }); await p.waitForTimeout(400);
  const nav = await p.evaluate(() => { const n = $('gmNav').getBoundingClientRect(), m = $('tripMap').getBoundingClientRect(); return { show: !$('gmNav').classList.contains('hidden'), nl: n.left, ml: m.left, nr: n.right, mr: m.right }; });
  assert(nav.show && nav.nl > nav.ml && nav.nr <= nav.mr + 1, 'navegando: próxima manobra em cima do mapa, sem cobrir o painel');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.waitForTimeout(300); await p.screenshot({ path: SHOTS + '/land_nav.png' }); }
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); clearRoute(true); renderRides(); });

  // ---- tela pequena de guidão 800x480
  await p.setViewportSize({ width: 800, height: 480 }); await p.waitForTimeout(400);
  mp = await p.evaluate(() => ({ land: document.body.classList.contains('land'), sh: $('gmSheet').getBoundingClientRect().width, leaflet: tm.map.getSize().x, map: $('tripMap').getBoundingClientRect().width, tab: document.querySelector('.tabbar').getBoundingClientRect().height, last: document.querySelector('.tab-item:last-child').getBoundingClientRect().bottom }));
  assert(mp.land && mp.sh >= 299 && Math.abs(mp.leaflet - mp.map) < 2 && mp.last <= 480, 'tela de 800x480: painel, mapa e todos os botões do menu cabem');
  assert(await noOverflow(), '800x480 sem rolagem para o lado');

  // ---- girou para em pé: volta ao layout de celular
  await p.setViewportSize({ width: 412, height: 860 }); await p.waitForTimeout(500);
  const port = await p.evaluate(() => { const t = document.querySelector('.tabbar').getBoundingClientRect(), sh = $('gmSheet').getBoundingClientRect(); return { land: document.body.classList.contains('land'), tb: t.bottom, tw: t.width, shw: sh.width, peek: getComputedStyle($('gmRoot')).getPropertyValue('--peek').trim(), leaflet: tm.map.getSize().x, map: $('tripMap').getBoundingClientRect().width }; });
  assert(!port.land && Math.round(port.tw) === 412 && Math.round(port.tb) === 860 && Math.round(port.shw) === 412 && port.peek !== '0px' && Math.abs(port.leaflet - port.map) < 2, 'em pé: menu embaixo e painel do mapa embaixo de novo');
  // e de novo deitado
  await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(500);
  assert(await p.evaluate(() => document.body.classList.contains('land') && Math.abs(tm.map.getSize().x - $('tripMap').getBoundingClientRect().width) < 2), 'deitou de novo: volta o painel lateral e o mapa se ajusta');

  // ---- celular deitado (844x390): sem quebrar
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(400);
  await p.evaluate(() => navigateTo('dashboard')); await p.waitForTimeout(100);
  assert(await noOverflow() && await p.evaluate(() => document.querySelector('.tab-item:last-child').getBoundingClientRect().bottom <= 390), 'celular deitado: menu lateral cabe e sem rolagem para o lado');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
