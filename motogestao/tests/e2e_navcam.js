// Testa a câmera do modo viagem (como nos apps de mapa) e o botão "Centralizar":
// ao iniciar a navegação o mapa chega perto (zoom pela velocidade), você fica atrás do centro
// mostrando a estrada à frente, arrastar ou dar zoom com os dedos para de seguir e mostra
// "Centralizar", que volta a seguir; sem sobrepor os botões, no mapa maior e com a tela deitada.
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
  // rota para o norte e depois para leste
  await ctx.route('https://routing.openstreetmap.de/**', r => r.fulfill(J({ code: 'Ok', waypoints: [{ name: 'A' }, { name: 'B' }], routes: [{ distance: 4300, duration: 600, geometry: enc([[-8.30, -35.98], [-8.27, -35.98], [-8.27, -35.96]]), legs: [{ steps: [
    { distance: 3300, name: '', maneuver: { type: 'depart', location: [-35.98, -8.30] } }, { distance: 2200, name: '', maneuver: { type: 'turn', modifier: 'right', location: [-35.98, -8.27] } }, { distance: 0, name: '', maneuver: { type: 'arrive', location: [-35.96, -8.27] } }] }] }] })));
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -8.30, longitude: -35.98, accuracy: 8 });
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
  const kmh = v => v / 3.6;
  const fix = (lat, lng, v, brg) => p.evaluate(([la, lo, s, h]) => onMapFix({ lat: la, lng: lo, acc: 5, spd: s, brg: h }), [lat, lng, kmh(v), brg]);
  const state = () => p.evaluate(() => {
    const r = $('gmRecenter'), z = tm.map.getZoom();
    const me = tm.map.latLngToContainerPoint([tm.pos.lat, tm.pos.lng]), sz = tm.map.getSize(), ins = mapInsets();
    return { z, follow: tm.follow, pill: !!r && !r.classList.contains('hidden') && r.offsetParent !== null, meX: me.x, meY: me.y, w: sz.x, visTop: ins.top, visBot: sz.y - ins.bottom };
  });

  // antes de navegar: sem botão Centralizar
  await p.evaluate(() => selectDestination({ name: 'North Shopping Caruaru', lat: -8.27, lng: -35.96 })); await p.waitForTimeout(700);
  let s = await state();
  assert(!s.pill && s.z < 16, `rota planejada: mapa mostra a rota toda (zoom ${s.z}), sem "Centralizar"`);

  // iniciar: chega perto
  await p.click('#tmStartBtn'); await p.waitForTimeout(800);
  await fix(-8.2990, -35.98, 10, 0); await p.waitForTimeout(700);
  s = await state();
  assert(s.follow && s.z === 18 && !s.pill, `navegação iniciada: mapa de perto (zoom ${s.z}) e seguindo você`);
  // você atrás do centro (indo para o norte = mais embaixo na tela)
  const mid = (s.visTop + s.visBot) / 2;
  assert(s.meY > mid + 40 && s.meY < s.visBot - 10 && Math.abs(s.meX - s.w / 2) < 6, `indo para o norte: você fica abaixo do centro, mais estrada à frente (${Math.round(s.meY)} px vs centro ${Math.round(mid)} px)`);
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/navcam.png' }); }

  // zoom pela velocidade (muda depois de 2 leituras para não ficar pulando)
  await fix(-8.2980, -35.98, 75, 0); await p.waitForTimeout(650);
  const z1 = (await state()).z;
  await fix(-8.2970, -35.98, 75, 0); await p.waitForTimeout(700);
  s = await state();
  assert(z1 === 18 && s.z === 16, `a 75 km/h o mapa se afasta um pouco (zoom 18 → ${s.z}), sem pular numa leitura só`);
  await fix(-8.2950, -35.98, 110, 0); await fix(-8.2930, -35.98, 110, 0); await p.waitForTimeout(700);
  assert((await state()).z === 15, 'acima de 90 km/h: zoom 15');
  await fix(-8.2925, -35.98, 20, 0); await fix(-8.2920, -35.98, 20, 0); await p.waitForTimeout(700);
  assert((await state()).z === 18, 'devagar de novo: volta a ficar de perto (zoom 18)');

  // virando para leste: você vai para a esquerda do centro
  await fix(-8.2700, -35.979, 25, 90); await p.waitForTimeout(700);
  s = await state();
  assert(s.meX < s.w / 2 - 40, `indo para leste: você fica à esquerda, mostrando a estrada à frente (${Math.round(s.meX)} px de ${s.w})`);

  // arrastar o mapa: para de seguir e aparece Centralizar
  const box = await p.evaluate(() => { const r = $('tripMap').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 260 }; });
  await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.x + 120, box.y + 80, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
  s = await state();
  assert(!s.follow && s.pill, 'arrastou o mapa: para de seguir e aparece "Centralizar"');
  await fix(-8.2700, -35.978, 25, 90); await p.waitForTimeout(600);
  const s2 = await state();
  assert(!s2.follow && Math.abs(s2.meX - s.meX) > 5, 'enquanto olha o mapa, ele não volta sozinho para você');
  const pillBox = await p.evaluate(() => {
    const box = e => e.getBoundingClientRect(), r = box($('gmRecenter'));
    const others = [...document.querySelectorAll('.gm-side .gm-fab:not(.hidden), .gm-fabs .gm-fab, #tmSpeed, .gm-speed')].filter(e => e.offsetParent).map(box);
    const hit = others.some(o => r.top < o.bottom && r.bottom > o.top && r.left < o.right && r.right > o.left);
    return { hit, below: r.bottom > box($('gmSheet')).top + 1, text: $('gmRecenter').textContent.trim() };
  });
  assert(!pillBox.hit && !pillBox.below && pillBox.text === 'Centralizar', '"Centralizar" acima do painel, sem ficar por cima de outro botão');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/recenter.png' }); }
  await p.click('#gmRecenter'); await p.waitForTimeout(700);
  s = await state();
  assert(s.follow && !s.pill && s.z === 18 && s.meX < s.w / 2 - 40, 'tocou em "Centralizar": volta para você, de perto e olhando à frente');

  // zoom com os dedos (roda do mouse aqui) também para de seguir; movimentos do próprio app não
  await p.waitForTimeout(1000);
  await fix(-8.2700, -35.977, 25, 90); await p.waitForTimeout(1100);
  assert((await state()).follow, 'os movimentos do próprio mapa não desligam o seguir');
  await p.mouse.move(box.x, box.y); await p.mouse.wheel(0, 300); await p.waitForTimeout(600);
  s = await state();
  assert(!s.follow && s.pill, 'deu zoom com os dedos: para de seguir e aparece "Centralizar"');

  // mapa maior: Centralizar continua visível e funciona
  await p.evaluate(() => { window.AndroidBridge = { setFullscreen: () => {} }; toggleBigMap(); }); await p.waitForTimeout(500);
  const big = await p.evaluate(() => { const r = $('gmRecenter').getBoundingClientRect(); return { vis: !$('gmRecenter').classList.contains('hidden') && r.height > 0, below: r.bottom > $('gmSheet').getBoundingClientRect().top + 1 }; });
  assert(big.vis && !big.below, 'mapa maior: "Centralizar" visível acima do painel');
  await p.click('#gmRecenter'); await p.waitForTimeout(600);
  assert((await state()).follow, 'mapa maior: "Centralizar" volta a seguir');
  await p.evaluate(() => toggleBigMap()); await p.waitForTimeout(300);

  // tela deitada: botão no meio do mapa (fora do painel lateral)
  await p.setViewportSize({ width: 1024, height: 600 }); await p.waitForTimeout(500);
  await p.evaluate(() => setMapFollow(false)); await p.waitForTimeout(200);
  const land = await p.evaluate(() => { const r = $('gmRecenter').getBoundingClientRect(), m = $('tripMap').getBoundingClientRect(), sh = $('gmSheet').getBoundingClientRect(); return { vis: r.height > 0 && !$('gmRecenter').classList.contains('hidden'), inMap: r.left >= sh.right && r.right <= m.right && r.bottom <= m.bottom }; });
  assert(land.vis && land.inMap, 'tela deitada: "Centralizar" no mapa, fora do painel lateral');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/recenter_land.png' }); }

  // terminar a viagem: o botão some
  await p.evaluate(() => finishRide()); await p.waitForTimeout(300);
  assert(await p.evaluate(() => $('gmRecenter').classList.contains('hidden')), 'viagem encerrada: "Centralizar" some');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
