// Testa o satélite: data da foto (Esri) nos créditos do mapa, aviso de foto antiga com atalho
// para a chave do Google, poucas consultas ao mover o mapa, foto do Google com a chave
// (sessão guardada sem a chave, créditos "Google Maps"), chave recusada volta para a Esri.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Recife', locale: 'pt-BR' });
  let imgDate = '20240112', identifies = 0, gSessions = 0, gTiles = 0, gStatus = 200, viewports = 0, esriTiles = 0;
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => {
    const u = r.request().url();
    if (u.includes('/identify?')) { identifies++; return r.fulfill(J({ results: [{ layerId: 0, attributes: { 'DATE (YYYYMMDD)': imgDate, SOURCE: 'Vantor', SRC_DATE2: '1/12/2024' } }] })); }
    if (u.includes('World_Imagery/MapServer/tile')) esriTiles++;
    return r.fulfill({ status: 200, contentType: 'image/png', body: PNG });
  });
  await ctx.route('https://tile.googleapis.com/**', r => {
    const u = r.request().url();
    if (u.includes('/createSession')) {
      gSessions++;
      if (gStatus !== 200) return r.fulfill({ status: gStatus, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"error":{}}' });
      const body = JSON.parse(r.request().postData() || '{}');
      return r.fulfill(J({ session: 'SESS' + gSessions, expiry: String(Math.floor(Date.now() / 1000) + 14 * 86400), tileWidth: 256, imageFormat: 'jpeg', _sent: body }));
    }
    if (u.includes('/tile/v1/viewport')) { viewports++; return r.fulfill(J({ copyright: 'Imagens ©2026 Airbus, CNES', maxZoomRects: [] })); }
    if (u.includes('/v1/2dtiles/')) { gTiles++; return r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: PNG }); }
    return r.abort();
  });
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -8.283, longitude: -35.976, accuracy: 8 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  let lastDialog = '';
  p.on('dialog', d => { lastDialog = d.message(); d.accept(); });
  await p.goto(URL);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(200);
  await p.click('.tab-item[data-page=rides]'); await p.waitForTimeout(900);
  const attr = () => p.evaluate(() => { const a = document.querySelector('#tripMap .leaflet-control-attribution'); return a ? a.textContent : ''; });

  // ---- Esri: data da foto
  await p.evaluate(() => { setMapFollow(false); tm.map.setView([-8.283, -35.976], 16, { animate: false }); });
  await p.click('#gmLayerBtn'); await p.click('#gmLayers [data-layer=satelite]'); await p.waitForTimeout(900);
  let a = await attr();
  assert(/Foto de jan\/2024 \(antiga\)/.test(a) && /Vantor/.test(a), 'satélite da Esri: mostra "Foto de jan/2024 (antiga)" nos créditos (' + a.trim() + ')');
  assert(await p.evaluate(() => getComputedStyle(document.querySelector('.sat-date.old')).color) === 'rgb(197, 34, 31)', 'foto com mais de 2 anos aparece em vermelho');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/sat_date.png' }); }

  // mover pouco não consulta de novo; mover muito rápido consulta no máximo a cada 2,5 s
  const n0 = identifies;
  await p.evaluate(() => tm.map.panBy([20, 0], { animate: false })); await p.waitForTimeout(1500);
  assert(identifies === n0, 'mover um pouco o mapa: não consulta de novo');
  for (let i = 0; i < 6; i++) { await p.evaluate(() => tm.map.panBy([400, 0], { animate: false })); await p.waitForTimeout(300); }
  await p.waitForTimeout(1500);
  assert(identifies - n0 <= 2, `arrastando bastante: poucas consultas (${identifies - n0})`);
  // foto recente: sem "antiga"
  imgDate = '20260301';
  await p.evaluate(() => tm.map.setView([-8.06, -34.90], 16, { animate: false })); await p.waitForTimeout(3200);
  a = await attr();
  assert(/Foto de mar\/2026/.test(a) && !/antiga/.test(a), 'foto recente: "Foto de mar/2026" sem aviso');
  // longe (zoom baixo): sem data
  await p.evaluate(() => tm.map.setView([-8.06, -34.90], 9, { animate: false })); await p.waitForTimeout(1600);
  assert(!/Foto de/.test(await attr()), 'mapa de longe: não mostra data (foto de baixa resolução)');
  // tocar na data antiga oferece a chave do Google
  imgDate = '20240112';
  await p.evaluate(() => tm.map.setView([-8.283, -35.976], 16, { animate: false })); await p.waitForTimeout(3200);
  await p.click('.sat-date'); await p.waitForTimeout(500);
  const focus = await p.evaluate(() => ({ page: currentPage, id: document.activeElement && document.activeElement.id }));
  assert(/jan\/2024/.test(lastDialog) && /Google/.test(lastDialog) && focus.page === 'settings' && focus.id === 'setGoogleKey', 'tocar em "foto antiga": explica e leva até a chave do Google nas Configurações');

  // ---- chave do Google
  gStatus = 403;
  await p.fill('#setGoogleKey', 'CHAVE-RUIM'); await p.click('#setGoogleKey + button'); await p.waitForTimeout(400);
  assert(/recusou/.test(await p.textContent('#gsatStatus')), 'testar chave recusada: explica o problema');
  gStatus = 200;
  await p.fill('#setGoogleKey', 'CHAVE-BOA-123'); await p.click('#setGoogleKey + button'); await p.waitForTimeout(400);
  assert(/funcionando/.test(await p.textContent('#gsatStatus')), 'testar chave boa: funcionando');
  await p.click('#page-settings button[type=submit]'); await p.waitForTimeout(300);
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(1800);
  const g = await p.evaluate(() => ({ url: tm.base && tm.base._url, gsat: !!(tm.base && tm.base._gsat), stored: localStorage.getItem('mg5_gsat') }));
  a = await attr();
  assert(g.gsat && /tile\.googleapis\.com\/v1\/2dtiles/.test(g.url) && gTiles > 0, 'com a chave: satélite usa a foto do Google');
  assert(/Google Maps/.test(a) && /Airbus/.test(a) && !/Esri/.test(a) && !/Foto de/.test(a), 'créditos "Google Maps" + direitos das imagens, sem os da Esri (' + a.trim() + ')');
  assert(g.stored && /SESS/.test(g.stored) && !/CHAVE-BOA/.test(g.stored), 'sessão do Google guardada sem a chave');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/sat_google.png' }); }
  // reabrir: reaproveita a sessão (não cria outra)
  const s0 = gSessions;
  await p.reload(); await p.waitForTimeout(300); await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(1200);
  assert(gSessions === s0 && await p.evaluate(() => !!(tm.base && tm.base._gsat)), 'ao reabrir o app: usa a mesma sessão do Google');
  // outro tipo de mapa e volta
  await p.evaluate(() => setMapLayer('padrao')); await p.waitForTimeout(400);
  a = await attr();
  assert(!/Google Maps/.test(a) && !/Foto de/.test(a), 'mapa Padrão: sem créditos do satélite');

  // ---- chave que passa a ser recusada: volta para a Esri
  gStatus = 403;
  await p.evaluate(() => { localStorage.removeItem('mg5_gsat'); setMapLayer('satelite'); }); await p.waitForTimeout(1500);
  const fb = await p.evaluate(() => ({ gsat: !!(tm.base && tm.base._gsat), url: tm.base && tm.base._url, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' ') }));
  assert(!fb.gsat && /World_Imagery/.test(fb.url) && /recusou/.test(fb.toast), 'Google recusou: volta sozinho para a foto da Esri e avisa');
  assert(/Foto de jan\/2024/.test(await attr()), 'na Esri de novo: mostra a data da foto');

  // privacidade lista o Google
  assert(await p.evaluate(() => /tile\.googleapis\.com/.test(privacyHtml())), 'Política de Privacidade lista o satélite do Google');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
