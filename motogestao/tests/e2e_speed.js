// Testa o aviso de excesso de velocidade: limite da via pelo OpenStreetMap (Overpass simulado),
// via certa pelo sentido, só depois de ~3 s acima, sem repetir antes de 30 s, volta ao normal abaixo,
// limite pessoal, radar, só gravando a viagem, opção desligada e uso moderado do Overpass.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const kmh = v => v / 3.6;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.addInitScript(() => {
    window.__spoken = [];
    const fake = { speak: u => window.__spoken.push(u.text), cancel: () => {}, getVoices: () => [{ lang: 'pt-BR', name: 'Voz BR' }], speaking: false };
    try { Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); } catch (e) {}
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  const ov = [];
  // vias: Avenida Norte-Sul (60 km/h) em -46.63 e Rua Leste-Oeste (40 km/h) em -23.54, perto de São Paulo; longe delas, nada
  await ctx.route('https://overpass-api.de/**', r => {
    const q = decodeURIComponent((r.request().postData() || '').replace(/^data=/, '').replace(/\+/g, ' '));
    ov.push(q);
    if (!/maxspeed/.test(q)) return r.fulfill(J({ elements: [] }));
    const m = q.match(/around:(\d+),(-?[\d.]+),(-?[\d.]+)/), lat = +m[2];
    const els = lat > -23.58 ? [
      { type: 'way', id: 1, tags: { highway: 'primary', maxspeed: '60', name: 'Avenida Norte-Sul' }, geometry: [{ lat: -23.56, lon: -46.63 }, { lat: -23.53, lon: -46.63 }] },
      { type: 'way', id: 2, tags: { highway: 'residential', maxspeed: '40', name: 'Rua Leste-Oeste' }, geometry: [{ lat: -23.54, lon: -46.64 }, { lat: -23.54, lon: -46.62 }] },
      { type: 'way', id: 3, tags: { highway: 'residential', maxspeed: 'BR:urban' }, geometry: [{ lat: -23.551, lon: -46.64 }, { lat: -23.551, lon: -46.62 }] }
    ] : [];
    r.fulfill(J({ elements: els }));
  });
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -23.55, longitude: -46.63, accuracy: 8 });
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
  const fix = (lat, lng, v, brg = 0) => p.evaluate(([la, lo, s, h]) => onMapFix({ lat: la, lng: lo, acc: 5, spd: s, brg: h }), [lat, lng, kmh(v), brg]);
  const spoken = () => p.evaluate(() => window.__spoken.slice());
  const ovMax = () => ov.filter(q => /maxspeed/.test(q)).length;

  // ---- sem gravar a viagem: não busca limite nem fala
  await fix(-23.55, -46.63, 90); await p.waitForTimeout(300);
  assert(ovMax() === 0 && (await spoken()).length === 0, 'sem gravar a viagem: não busca o limite nem avisa');

  // ---- gravando: busca o limite em volta (posição arredondada)
  await p.click('#tmStartBtn'); await p.waitForTimeout(400);
  await p.evaluate(() => { window.__spoken.length = 0; });
  await fix(-23.5501, -46.63, 50); await p.waitForTimeout(400);
  const q0 = ov.filter(q => /maxspeed/.test(q))[0] || '';
  assert(ovMax() === 1 && q0.includes('way(around:400,-23.550,-46.630)[highway][maxspeed]'), 'gravando: busca as vias com limite em volta (posição ~100 m)');
  await fix(-23.5502, -46.63, 50); await p.waitForTimeout(200);
  let h = await p.evaluate(() => ({ lim: $('gmLimit').textContent, show: !$('gmLimit').classList.contains('hidden'), title: $('gmLimit').title, cls: $('gmSpd').className }));
  assert(h.show && h.lim === '60' && h.title.includes('Avenida Norte-Sul') && !h.cls.includes('over'), 'placa com o limite da via (60) no velocímetro');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); }

  // ---- passou do limite: espera ~3 s antes de falar
  await fix(-23.5503, -46.63, 75); await p.waitForTimeout(1000);
  await fix(-23.5504, -46.63, 76);
  assert((await spoken()).length === 0 && (await p.evaluate(() => $('gmSpd').className)).includes('over'), 'acima do limite: velocímetro vermelho na hora, voz só depois de alguns segundos');
  await p.waitForTimeout(2300); await fix(-23.5505, -46.63, 76);
  let s = await spoken();
  assert(s.length === 1 && s[0] === 'Atenção, velocidade acima do limite. Limite de 60 quilômetros por hora.', 'depois de ~3 s acima: "' + (s[0] || '') + '"');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/speed_over.png' });
  await p.waitForTimeout(1000); await fix(-23.5506, -46.63, 78);
  assert((await spoken()).length === 1, 'continua acima: não repete antes de 30 s');
  // repete depois de 30 s
  await p.evaluate(() => { SPD.lastSaid -= 31000; }); await fix(-23.5507, -46.63, 78);
  assert((await spoken()).length === 2, 'continua acima por 30 s: avisa de novo');

  // ---- diminuiu: perto do limite ainda "armado", bem abaixo volta ao normal
  await fix(-23.5508, -46.63, 59);
  assert(await p.evaluate(() => !!SPD.over), 'perto do limite (59): ainda não volta ao normal (evita liga/desliga)');
  await fix(-23.5509, -46.63, 50);
  assert(await p.evaluate(() => !SPD.over), 'abaixo do limite (50): volta ao normal');
  // pico curto não fala
  const n1 = (await spoken()).length;
  await fix(-23.551, -46.63, 80); await p.waitForTimeout(800); await fix(-23.5511, -46.63, 50); await p.waitForTimeout(2600); await fix(-23.5512, -46.63, 50);
  assert((await spoken()).length === n1, 'passou do limite por 1 s só (ruído do GPS): não fala');
  // dentro da folga (63 numa via de 60) não fala
  await fix(-23.5513, -46.63, 63); await p.waitForTimeout(3200); await fix(-23.5514, -46.63, 63);
  assert((await spoken()).length === n1, 'dentro da folga (63 em via de 60): não fala');

  // ---- via certa pelo sentido: no cruzamento, indo para o leste, vale a rua de 40
  await p.evaluate(() => { SPD.at = { lat: -23.54, lng: -46.63, t: Date.now() }; }); // vias já carregadas para a área
  const lim = await p.evaluate(() => [roadLimitAt({ lat: -23.54, lng: -46.6301 }, 90), roadLimitAt({ lat: -23.5401, lng: -46.63 }, 0), roadLimitAt({ lat: -23.551, lng: -46.635 }, 90)]);
  assert(lim[0] && lim[0].max === 40 && lim[1] && lim[1].max === 60 && !lim[2], 'no cruzamento vale a via do seu sentido; limite sem número (BR:urban) é ignorado');

  // ---- uso moderado do Overpass: pouco deslocamento não busca de novo
  const nq = ovMax();
  await fix(-23.548, -46.63, 50); await p.waitForTimeout(300);
  assert(ovMax() === nq, 'andou menos de 350 m: não busca de novo');
  await p.evaluate(() => { SPD.at.t -= 16000; });
  await fix(-23.60, -46.70, 50); await p.waitForTimeout(400);
  assert(ovMax() === nq + 1, 'andou mais de 350 m (e 15 s): busca as vias da nova área');

  // ---- limite pessoal (via sem limite cadastrado)
  await p.evaluate(() => { APP.settings.speedMax = 100; window.__spoken.length = 0; });
  await fix(-23.6001, -46.70, 110); await p.waitForTimeout(3200); await fix(-23.6002, -46.70, 111);
  s = await spoken();
  assert(s[s.length - 1] === 'Atenção, você passou de 100 quilômetros por hora.' && (await p.evaluate(() => $('gmSpd').className)).includes('over'), 'limite pessoal (100): "' + (s[s.length - 1] || '') + '"');

  // ---- radar com limite à frente: quem fala é o aviso do radar
  await p.evaluate(() => { SPD.over = null; SPD.lastKey = ''; window.__spoken.length = 0; speedAlertTick(150, { r: { max: 60 }, d: 200 }); SPD.since -= 5000; speedAlertTick(150, { r: { max: 60 }, d: 150 }); });
  assert((await spoken()).length === 0, 'radar à frente: não duplica com o aviso do radar');

  // ---- opção desligada / voz desligada
  await p.evaluate(() => { APP.settings.speedAlert = false; SPD.over = null; SPD.lastKey = ''; });
  await fix(-23.6003, -46.70, 130); await p.waitForTimeout(3200); await fix(-23.6004, -46.70, 130);
  assert((await spoken()).length === 0, 'aviso de velocidade desligado: não fala');
  await p.evaluate(() => { APP.settings.speedAlert = true; APP.settings.voiceNav = false; SPD.over = null; SPD.lastKey = ''; });
  await fix(-23.6005, -46.70, 130); await p.waitForTimeout(3200); await fix(-23.6006, -46.70, 130);
  assert((await spoken()).length === 0 && await p.evaluate(() => SPD.lastKey === 'personal:100'), 'voz desligada: avisa só na tela (e vibrando)');
  await p.evaluate(() => { APP.settings.voiceNav = true; webTrip.discard(); stopRideTimer(); renderRides(); });

  // ---- Configurações
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(100);
  assert(await p.evaluate(() => $('setSpeedAlert').checked && $('setSpeedMax').value === '100'), 'Configurações mostram o aviso ligado e o limite pessoal');
  await p.fill('#setSpeedMax', ''); await p.uncheck('#setSpeedAlert'); await p.click('#page-settings form button[type=submit]'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => APP.settings.speedAlert === false && APP.settings.speedMax === 0), 'salvar: desliga o aviso e tira o limite pessoal');
  assert(await p.evaluate(() => privacyHtml().includes('limite de velocidade da via') && privacyHtml().includes('cerca de 100 m')), 'Política de Privacidade explica a busca do limite da via');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
