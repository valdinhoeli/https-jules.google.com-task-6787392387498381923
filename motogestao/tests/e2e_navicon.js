// Testa o símbolo do veículo (moto/carro) na navegação e o cancelamento da rota pesquisada:
// botão ✕ sempre visível, "voltar"/Esc cancela a rota não iniciada e limpa a busca.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const enc = pts => { let o = '', pa = 0, pb = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }; pts.forEach(([a, b]) => { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); o += e(A - pa) + e(B - pb); pa = A; pb = B; }); return o; };
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  await ctx.route('https://overpass-api.de/**', r => r.fulfill(J({ elements: [] })));
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill(J([{ lat: '-23.5345', lon: '-46.60', name: 'Mercado Central', address: { road: 'Rua das Flores', city: 'São Paulo', state: 'SP' } }])));
  // rota para o leste e depois para o norte
  await ctx.route('https://routing.openstreetmap.de/**', r => r.fulfill(J({ code: 'Ok', waypoints: [{ name: 'A' }, { name: 'Rua das Flores' }], routes: [{ distance: 4000, duration: 480, geometry: enc([[-23.5345, -46.63], [-23.5345, -46.61], [-23.52, -46.61]]), legs: [{ steps: [
    { distance: 2000, name: 'Rua A', maneuver: { type: 'depart', location: [-46.63, -23.5345] } },
    { distance: 2000, name: 'Rua B', maneuver: { type: 'turn', modifier: 'left', location: [-46.61, -23.5345] } },
    { distance: 0, name: '', maneuver: { type: 'arrive', location: [-46.61, -23.52] } }] }] }] })));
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
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(200);
  await p.click('.tab-item[data-page=rides]'); await p.waitForTimeout(700);
  const me = () => p.evaluate(() => { const box = tm.me && tm.me.getElement().querySelector('.gm-me'), v = box && box.querySelector('.gm-veh'); return { veh: box && box.classList.contains('veh'), kind: v && v.dataset.kind, rot: v ? +(v.style.transform.match(/-?\d+/) || [NaN])[0] : null, dot: box && getComputedStyle(box.querySelector('.gm-me-dot')).display, svg: v && !!v.querySelector('svg') }; });

  // ---- sem rota: ponto azul
  let m = await me();
  assert(!m.veh && m.dot !== 'none', 'sem rota: posição como ponto azul');

  // ---- pesquisa de destino: símbolo da moto apontando para a rota
  await p.fill('#tmQuery', 'Mercado Central'); await p.press('#tmQuery', 'Enter'); await p.waitForTimeout(400);
  await p.click('#tmResults .tm-result >> nth=0'); await p.waitForTimeout(700);
  m = await me();
  assert(m.veh && m.kind === 'moto' && m.svg && m.dot === 'none', 'com rota: aparece o símbolo da moto no lugar do ponto');
  assert(Math.abs(m.rot - 90) <= 3, 'símbolo aponta para o sentido da rota (leste ≈ 90°, ' + m.rot + '°)');
  // botão ✕ visível no canto do painel
  const x = await p.evaluate(() => { const b = document.querySelector('#tmRoute .gm-close'); if (!b) return null; const r = b.getBoundingClientRect(), pr = $('tmRoute').getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { inPanel: r.right <= pr.right + 1 && r.top >= pr.top - 4, w: r.width, onTop: top === b || b.contains(top), vis: r.right <= innerWidth && r.bottom <= innerHeight }; });
  assert(x && x.inPanel && x.vis && x.onTop && x.w >= 36, 'botão ✕ de cancelar a rota visível no canto do painel');
  assert(await p.evaluate(() => !document.querySelector('#tmRoute .gm-actions [aria-label="Limpar rota"]')), 'sem ✕ escondido no fim da fileira de botões');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.waitForTimeout(200); await p.screenshot({ path: SHOTS + '/navicon_plan.png' }); }
  await p.click('#tmRoute .gm-close'); await p.waitForTimeout(200);
  const c1 = await p.evaluate(() => ({ plan: !!tm.plan, saved: localStorage.getItem('mg5_route'), hidden: $('tmRoute').classList.contains('hidden'), q: $('tmQuery').value, route: !!tm.route }));
  m = await me();
  assert(!c1.plan && !c1.saved && c1.hidden && !c1.route && c1.q === '', '✕ cancela a rota, apaga a rota guardada e limpa a busca');
  assert(!m.veh && m.dot !== 'none', 'sem rota de novo: volta o ponto azul');
  await p.reload(); await p.waitForTimeout(400); await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(400);
  assert(await p.evaluate(() => !tm.plan && $('tmRoute').classList.contains('hidden')), 'rota cancelada não volta ao reabrir o app');

  // ---- voltar (Android) / Esc cancela a rota pesquisada e não iniciada
  await p.fill('#tmQuery', 'Mercado Central'); await p.press('#tmQuery', 'Enter'); await p.waitForTimeout(400);
  await p.click('#tmResults .tm-result >> nth=0'); await p.waitForTimeout(600);
  assert(await p.evaluate(() => !!tm.plan), 'rota pesquisada de novo');
  const back = await p.evaluate(() => handleAndroidBack());
  assert(back === true && await p.evaluate(() => !tm.plan && currentPage === 'rides'), 'botão voltar do Android cancela a rota (sem sair do mapa)');
  await p.evaluate(() => selectDestination({ name: 'Mercado Central', lat: -23.52, lng: -46.61 })); await p.waitForTimeout(500);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => !tm.plan), 'Esc cancela a rota');

  // ---- navegando: símbolo acompanha a direção do movimento; voltar não cancela
  await p.evaluate(() => selectDestination({ name: 'Mercado Central', lat: -23.52, lng: -46.61 })); await p.waitForTimeout(500);
  await p.click('#tmStartBtn'); await p.waitForTimeout(400);
  await ctx.setGeolocation({ latitude: -23.5345, longitude: -46.62, accuracy: 8 }); await p.waitForTimeout(400);
  m = await me();
  assert(m.veh && Math.abs(m.rot - 90) <= 3, 'navegando para o leste: símbolo a ~90° (' + m.rot + '°)');
  await ctx.setGeolocation({ latitude: -23.5345, longitude: -46.61, accuracy: 8 }); await p.waitForTimeout(300);
  await ctx.setGeolocation({ latitude: -23.528, longitude: -46.61, accuracy: 8 }); await p.waitForTimeout(400);
  m = await me();
  assert(Math.abs(m.rot) <= 3 || Math.abs(m.rot - 360) <= 3, 'virou para o norte: símbolo gira para ~0° (' + m.rot + '°)');
  if (SHOTS) { await p.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); tm.map.setZoom(17); }); await p.waitForTimeout(400); await p.screenshot({ path: SHOTS + '/navicon_nav.png' }); }
  assert(await p.evaluate(() => { handleAndroidBack(); return !!tm.plan; }), 'navegando: voltar não cancela a rota por engano');
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(300);
  assert(await p.evaluate(() => !!document.querySelector('#tmRoute .gm-close')), 'navegando: ✕ disponível no painel');
  await p.click('#tmRoute .gm-close'); await p.waitForTimeout(200);
  const navc = await p.evaluate(() => ({ plan: !!tm.plan, rec: webTrip.status().active, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' ') }));
  m = await me();
  assert(!navc.plan && navc.rec && navc.toast.includes('continua gravando') && m.veh, '✕ navegando cancela só a rota: a viagem continua gravando (com o símbolo)');
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); renderRides(); renderRoutePanel(); }); await p.waitForTimeout(100);
  m = await me();
  assert(!m.veh, 'viagem encerrada e sem rota: volta o ponto azul');

  // ---- carro: símbolo do carro
  await p.evaluate(() => { APP.vehicles[0].kind = 'carro'; renderAll(); selectDestination({ name: 'Mercado Central', lat: -23.52, lng: -46.61 }); }); await p.waitForTimeout(600);
  m = await me();
  assert(m.veh && m.kind === 'carro' && m.svg, 'carro: aparece o símbolo do carro');
  if (SHOTS) { await p.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); setMapFollow(false); centerMapOn([tm.pos.lat, tm.pos.lng], 16, { animate: false }); }); await p.waitForTimeout(400); await p.screenshot({ path: SHOTS + '/navicon_car.png' }); }

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
