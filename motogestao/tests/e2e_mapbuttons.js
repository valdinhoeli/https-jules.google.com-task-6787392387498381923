// Testa os botões do mapa sem sobrepor (tela baixa / letra grande) e o modo "mapa maior":
// esconde topo, barra de baixo e barras do Android, painel só com a chegada, fica salvo,
// voltar sai do modo, cancelar a rota e trocar de tela voltam ao normal, tela deitada.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const enc = pts => { let o = '', pa = 0, pb = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }; pts.forEach(([a, b]) => { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); o += e(A - pa) + e(B - pb); pa = A; pb = B; }); return o; };
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Recife', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  await ctx.route('https://overpass-api.de/**', r => r.fulfill(J({ elements: [] })));
  await ctx.route('https://routing.openstreetmap.de/**', r => r.fulfill(J({ code: 'Ok', waypoints: [{ name: 'A' }, { name: 'B' }], routes: [{ distance: 2100, duration: 360, geometry: enc([[-8.27, -35.98], [-8.28, -35.98], [-8.28, -35.97]]), legs: [{ steps: [
    { distance: 1000, name: '', maneuver: { type: 'depart', location: [-35.98, -8.27] } }, { distance: 1100, name: '', maneuver: { type: 'turn', modifier: 'right', location: [-35.98, -8.28] } }, { distance: 0, name: '', maneuver: { type: 'arrive', location: [-35.97, -8.28] } }] }] }] })));
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -8.27, longitude: -35.98, accuracy: 8 });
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
  await p.evaluate(() => selectDestination({ name: 'North Shopping Caruaru', lat: -8.28, lng: -35.97 })); await p.waitForTimeout(700);
  await p.click('#tmStartBtn'); await p.waitForTimeout(700);
  // ponte nativa só com o que este teste observa (mapa maior)
  await p.evaluate(() => { window.__fs = []; window.AndroidBridge = { setFullscreen: on => window.__fs.push(on) }; });
  const overlaps = () => p.evaluate(() => {
    const box = e => e.getBoundingClientRect();
    const btns = [...document.querySelectorAll('.gm-side .gm-fab:not(.hidden), .gm-fabs .gm-fab')].filter(e => e.offsetParent).map(e => ({ id: e.id || e.getAttribute('aria-label'), r: box(e) }));
    const out = [];
    btns.forEach((a, i) => btns.slice(i + 1).forEach(c => { if (a.r.top < c.r.bottom && a.r.bottom > c.r.top && a.r.left < c.r.right && a.r.right > c.r.left) out.push(a.id + ' x ' + c.id); }));
    const sheetTop = box($('gmSheet')).top;
    return { out, n: btns.length, below: btns.filter(x => x.r.bottom > sheetTop + 1).map(x => x.id), tight: $('gmRoot').classList.contains('gm-tight') };
  });

  // ---- tela normal: uma coluna, nada sobreposto
  let o = await overlaps();
  assert(o.n === 5 && o.out.length === 0 && o.below.length === 0 && !o.tight, 'tela normal: 5 botões numa coluna, sem sobrepor');

  // ---- tela baixa com letra grande (como no print): os botões de cima vão para o lado
  await p.setViewportSize({ width: 412, height: 800 });
  await p.addStyleTag({ content: 'body{zoom:1.15}' }); await p.evaluate(() => layoutSheet()); await p.waitForTimeout(600);
  o = await overlaps();
  assert(o.tight && o.out.length === 0 && o.below.length === 0, 'tela baixa e letra grande: segunda coluna, nenhum botão por cima do outro (' + o.out.join(', ') + ')');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/buttons_tight.png' }); }
  // menu do tipo de mapa abre sem ficar escondido
  await p.click('#gmLayerBtn'); await p.waitForTimeout(200);
  const menu = await p.evaluate(() => { const r = $('gmLayers').getBoundingClientRect(), n = $('gmNav').getBoundingClientRect(), s = $('gmSheet').getBoundingClientRect(); return { vis: !$('gmLayers').classList.contains('hidden'), top: r.top, bottom: r.bottom, navB: n.bottom, sheetT: s.top, z: getComputedStyle(document.querySelector('.gm-side')).zIndex }; });
  assert(menu.vis && menu.top >= 0 && menu.bottom <= menu.sheetT + 1, 'menu do tipo de mapa abre inteiro acima do painel');
  await p.evaluate(() => closeLayerMenu());

  // ---- mapa maior
  const vis = () => $('gmSheet').getBoundingClientRect().top - $('tripMap').getBoundingClientRect().top;
  const h0 = await p.evaluate(`(${vis})()`);
  await p.click('#tmRoute .gm-big'); await p.waitForTimeout(600);
  let big = await p.evaluate(() => ({ full: document.body.classList.contains('map-full'), header: getComputedStyle(document.querySelector('.app-header')).display, tab: getComputedStyle(document.querySelector('.tabbar')).display, more: getComputedStyle($('gmMore')).display, ride: getComputedStyle($('tmRideBar')).display, actions: document.querySelector('#tmRoute .gm-actions') && getComputedStyle(document.querySelector('#tmRoute .gm-actions')).display, eta: !!document.querySelector('#tmRoute .gm-eta') && document.querySelector('#tmRoute .gm-eta').offsetHeight > 0, h: $('gmSheet').getBoundingClientRect().top - $('tripMap').getBoundingClientRect().top, saved: localStorage.getItem('mg5_bigmap'), fs: window.__fs.slice(), btn: document.querySelector('#tmRoute .gm-big').textContent }));
  assert(big.full && big.header === 'none' && big.tab === 'none' && big.more === 'none' && big.ride === 'none' && big.actions === 'none' && big.eta, 'mapa maior: sem topo e barra de baixo; painel só com a chegada');
  assert(big.h > h0 * 1.6 && big.fs[big.fs.length - 1] === true && big.saved === '1' && big.btn === '⤡', `parte visível do mapa bem maior (${Math.round(h0)} → ${Math.round(big.h)} px), barras do Android escondidas e escolha salva`);
  o = await overlaps();
  assert(o.out.length === 0 && o.below.length === 0, 'mapa maior: botões sem sobrepor');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/bigmap.png' }); }
  // voltar sai do mapa maior (sem cancelar a rota)
  assert(await p.evaluate(() => handleAndroidBack() === true && !document.body.classList.contains('map-full') && !!tm.plan && localStorage.getItem('mg5_bigmap') === null && window.__fs[window.__fs.length - 1] === false), 'voltar: sai do mapa maior e a rota continua');
  await p.click('#tmRoute .gm-big'); await p.waitForTimeout(400);
  // trocar de tela sai; voltar para Viagens entra de novo
  await p.evaluate(() => navigateTo('fuel')); await p.waitForTimeout(150);
  assert(await p.evaluate(() => !document.body.classList.contains('map-full') && window.__fs[window.__fs.length - 1] === false), 'em outra tela: tudo normal');
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(400);
  assert(await p.evaluate(() => document.body.classList.contains('map-full')), 'voltando ao mapa com rota: mapa maior de novo');
  // reabrir o app com a rota: continua maior
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); });
  await p.reload(); await p.waitForTimeout(400); await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(700);
  assert(await p.evaluate(() => tm.plan && document.body.classList.contains('map-full')), 'ao reabrir com a rota: continua no mapa maior');
  // cancelar a rota volta ao normal
  await p.evaluate(() => { window.__fs = []; window.AndroidBridge = { setFullscreen: on => window.__fs.push(on) }; cancelRoute(); }); await p.waitForTimeout(300);
  assert(await p.evaluate(() => !document.body.classList.contains('map-full') && getComputedStyle(document.querySelector('.tabbar')).display !== 'none' && window.__fs[window.__fs.length - 1] === false), 'cancelar a rota: volta o topo e a barra de baixo');

  // ---- tela deitada
  await p.setViewportSize({ width: 1024, height: 600 }); await p.waitForTimeout(400);
  await p.evaluate(() => selectDestination({ name: 'North Shopping Caruaru', lat: -8.28, lng: -35.97 })); await p.waitForTimeout(700);
  await p.evaluate(() => { if (!document.body.classList.contains('map-full')) toggleBigMap(); }); await p.waitForTimeout(500);
  const land = await p.evaluate(() => ({ full: document.body.classList.contains('map-full'), rail: getComputedStyle(document.querySelector('.tabbar')).display, appL: document.querySelector('.app').getBoundingClientRect().left, panel: $('gmSheet').getBoundingClientRect().width, map: tm.map.getSize().x }));
  assert(land.full && land.rail === 'none' && land.appL === 0 && land.panel <= 330 && land.map >= 690, 'tela deitada: mapa maior sem a barra lateral, painel estreito');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
