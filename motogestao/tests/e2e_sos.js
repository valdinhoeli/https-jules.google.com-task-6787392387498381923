// Testa o próximo abastecimento e a tela de Socorro (diagnóstico, som do motor com microfone simulado e foto).
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const path = require('path');
const zlib = require('zlib');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const WAV = path.join(__dirname, 'fixtures', 'motor_falhando.wav'); // 1400 rpm com ~20% de falhas (make_motor_wav.js)
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
// PNG de cor sólida (simula a foto da vela)
function png(w, h, [r, g, b]) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + WAV, '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  await ctx.grantPermissions(['microphone', 'geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -23.55, longitude: -46.63, accuracy: 10 });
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
  await p.waitForTimeout(150);

  // ---- próximo abastecimento: 40 km/L, tanque 10 L (400 km), 250 km rodados desde o cheio, 30 km/dia
  const rf = await p.evaluate(() => {
    Object.assign(APP.settings, { model: 'Honda CG 150 Fan', year: 2012, tank: 10, consumption: 40, fuelPrice: 6, currentKm: 0 });
    const d = n => addDays(todayStr(), -n);
    APP.fuel.push({ id: 1, date: d(20), liters: 9, value: 54, km: 9600, full: true, station: 'Posto A' });
    APP.fuel.push({ id: 2, date: d(10), liters: 10, value: 58, km: 10000, full: true, station: 'Posto B' });
    APP.kmLog.push({ id: 3, date: d(10), km: 10000 }, { id: 4, date: todayStr(), km: 10300 });
    APP.settings.currentKm = 10300;
    persist(); afterDataChange();
    const n = nextRefuel();
    return { remain: Math.round(n.remain), toFill: Math.round(n.kmToFill), atKm: n.atKm, days: Math.round(n.days), litersNow: +n.litersNow.toFixed(1), level: n.level, cheap: n.cheap && n.cheap.name, card: $('dRefuel').textContent, hidden: $('dRefuel').classList.contains('hidden') };
  });
  // consumo real 400 km / 10 L = 40 km/L; autonomia 400; restam 100; reserva 60 → abastecer em 40 km (km 10.340)
  assert(rf.remain === 100 && rf.toFill === 40 && rf.atKm === 10340 && rf.days === 1 && rf.litersNow === 7.5, `próximo abastecimento pelo consumo e km rodados (${JSON.stringify(rf)})`);
  assert(!rf.hidden && rf.card.includes('Abasteça em ~40 km') && rf.card.includes('km 10.340') && rf.card.includes('25% • ~100 km') && rf.card.includes('amanhã'), 'card no Painel com nível, km e data previstos');
  assert(rf.level === 'ok' && rf.cheap === 'Posto B' && rf.card.includes('Posto B (R$ 5,80/L'), 'indica o posto mais barato dos últimos 60 dias');
  const warn = await p.evaluate(() => { APP.settings.currentKm = 10320; persist(); afterDataChange(); return { lvl: nextRefuel().level, al: getAlerts().some(a => a.text.includes('Abasteça em breve: ~20 km')) }; });
  assert(warn.lvl === 'warning' && warn.al, 'perto da reserva: alerta "Abasteça em breve"');
  const res = await p.evaluate(() => { APP.settings.currentKm = 10360; persist(); afterDataChange(); return { n: nextRefuel(), card: $('dRefuel').textContent, alert: getAlerts().find(a => a.icon === '⛽') }; });
  assert(res.n.level === 'danger' && res.card.includes('Abasteça agora') && res.card.includes('Posto mais perto') && res.alert.level === 'danger', 'na reserva: "Abasteça agora" e busca de posto');
  await p.evaluate(() => navigateTo('fuel')); await p.waitForTimeout(150);
  assert((await p.textContent('#fuelNext')).includes('Para encher agora'), 'card completo na tela de Combustível');
  if (SHOTS) { await p.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); document.querySelector('.app-main').scrollTop = 0; }); await p.waitForTimeout(100); await p.screenshot({ path: SHOTS + '/refuel.png' }); }

  // ---- Socorro: atalhos, diagnóstico "não pega"
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; navigateTo('sos'); });
  await p.waitForTimeout(200);
  assert((await p.textContent('#sosBody')).includes('Socorro na estrada'), 'tela de Socorro abre pelo menu');
  await p.click('#sosBody .sos-grid button:nth-child(3)'); // borracharia
  await p.click('#sosBody .sos-calls button:nth-child(1)'); // 193
  let op = await p.evaluate(() => window.__opened);
  assert(op[0].startsWith('https://www.google.com/maps/search/') && op[0].includes('borracharia') && op[1] === 'tel:193', 'procura borracharia perto e liga para emergência');
  const tree = async t => { await p.click(`#sosBody .sos-ans button:has-text("${t}")`); await p.waitForTimeout(50); };
  await tree('Sim, acende'); await tree('Gira normal, mas não pega'); await tree('Tenho / escuto a bomba'); await tree('Sim');
  let txt = await p.textContent('#sosBody');
  assert(txt.includes('Moto afogou') && txt.includes('Sim, acende › Gira normal'), 'diagnóstico passo a passo chega em "afogou"');
  await p.click('#sosBody button:has-text("Recomeçar")'); await tree('Não, fica apagado');
  assert((await p.textContent('#sosBody')).includes('fusível'), 'painel apagado → fusível/bateria');
  // perfil: scooter não mostra embreagem/corrente; carburada mostra torneira
  const prof = await p.evaluate(() => {
    APP.settings.model = 'Honda PCX 150'; const a = sosProblems().map(x => x.id);
    APP.settings.model = 'Honda CG 150 Fan'; APP.settings.fuelSys = 'carb'; const c = sosProblems().find(x => x.id === 'nao-pega').steps.join(' ');
    APP.settings.fuelSys = 'inj'; const i = sosProblems().find(x => x.id === 'nao-pega').steps.join(' ');
    APP.settings.fuelSys = '';
    return { scooterEmb: a.includes('embreagem'), carbTorneira: c.includes('torneira'), injBomba: i.includes('bomba') && !i.includes('torneira') };
  });
  assert(!prof.scooterEmb && prof.carbTorneira && prof.injBomba, 'dicas conforme a moto (scooter, carburador, injeção)');
  // guia com busca
  await p.click('#sosBody .sos-tabs button:nth-child(4)');
  await p.fill('#sosSearch', 'corrente'); await p.waitForTimeout(50);
  txt = await p.textContent('#sosList');
  assert(txt.includes('Corrente saiu ou arrebentou') && !txt.includes('Pneu furado'), 'busca nos problemas');
  await p.evaluate(() => { sosQuery = ''; sosOpen('furado'); }); await p.waitForTimeout(100);
  assert(await p.evaluate(() => $('sos-furado').open && $('sos-furado').textContent.includes('macarrão')), 'atalho abre o problema escolhido');

  // ---- ouvir o motor (microfone simulado com um motor falhando a 1400 rpm)
  await p.click('#sosBody .sos-tabs button:nth-child(2)');
  await p.click('#sosListenBtn');
  await p.waitForSelector('#sosSoundResult', { timeout: 20000 });
  const snd = await p.evaluate(() => ({ r: sosRec.result, txt: $('sosSoundResult').textContent, mic: !!sosRec.stream }));
  assert(snd.r && Math.abs(snd.r.rpm - 1400) <= 100, `rotação pelo som (~${snd.r && snd.r.rpm} rpm)`);
  assert(snd.r.miss > 0.1 && snd.txt.includes('Falhando') && snd.txt.includes('vela'), `detecta falhas (${Math.round(snd.r.miss * 100)}%) e orienta`);
  assert(!snd.mic, 'microfone desligado depois de ouvir');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/sos_som.png' });
  // análise pura: motor regular sem falhas e ruído sem ritmo
  const pure = await p.evaluate(() => {
    const sr = 22050, n = sr * 5, x = new Float32Array(n);
    let s = 3; const r = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 * 2 - 1; };
    for (let i = 0; i < n; i++) x[i] = 0.01 * r();
    for (let t = 0.05; t < 5; t += 120 / 3000) { const st = Math.floor(t * sr); let lp = 0; for (let j = 0; j < sr * 0.03 && st + j < n; j++) { lp = lp * 0.85 + 0.15 * r(); x[st + j] += 0.3 * Math.exp(-j / (sr * 0.006)) * (0.6 * Math.sin(2 * Math.PI * 180 * j / sr) + 1.2 * lp); } }
    const a = analyzeEngine(x, sr, 1);
    const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = 0.2 * r();
    const b2 = analyzeEngine(y, sr, 1);
    const v = engineVerdict(b2).map(o => o.t).join();
    return { rpm: a.rpm, miss: a.miss, noiseReg: b2.reg, v };
  });
  assert(Math.abs(pure.rpm - 3000) <= 100 && pure.miss < 0.03 && pure.noiseReg < 0.25 && pure.v.includes('não identificado'), `motor regular a 3000 rpm e ruído sem ritmo (${JSON.stringify(pure)})`);

  // ---- foto da vela: toque na foto estima a cor
  await p.click('#sosBody .sos-tabs button:nth-child(3)');
  await p.setInputFiles('#sosPhotoInput', { name: 'vela.png', mimeType: 'image/png', buffer: png(200, 150, [24, 22, 20]) });
  await p.waitForTimeout(300);
  const img = await p.$('.sos-photo img'); const bb = await img.boundingBox();
  await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(100);
  txt = await p.textContent('#sosBody');
  assert(txt.includes('preta e seca') && txt.includes('Mistura rica'), 'vela preta na foto → mistura rica');
  const cls = await p.evaluate(() => [classifyPlug(176, 138, 90), classifyPlug(235, 232, 225), classifyPlug(200, 100, 40)].join());
  assert(cls === 'ok,branca,laranja', 'cores da vela: marrom (ok), branca (pobre), alaranjada (' + cls + ')');
  await p.click('#sosBody .sos-chips button:has-text("Fumaça")');
  await p.click('#sosBody .sos-opts button:has-text("Azulada")');
  assert((await p.textContent('#sosPhotoResult')).includes('Queimando óleo'), 'fumaça azulada → queimando óleo');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/sos_foto.png' });

  // ---- localização para pedir ajuda
  await p.click('#sosBody .sos-tabs button:nth-child(1)');
  await p.evaluate(() => { window.__shared = null; navigator.share = d => { window.__shared = d.text; return Promise.resolve(); }; });
  await p.click('#sosBody .sos-grid button:nth-child(1)'); await p.waitForTimeout(600);
  const sh = await p.evaluate(() => window.__shared || '');
  assert(sh.includes('Preciso de ajuda') && sh.includes('maps.google.com/?q=-23.55'), 'envia a localização para pedir ajuda');
  await p.evaluate(() => { window.__opened = []; sosNearby('oficina de moto'); });
  op = await p.evaluate(() => window.__opened);
  assert(op[0] === 'https://www.google.com/maps/search/oficina%20de%20moto/@-23.55000,-46.63000,14z', 'com a posição conhecida, busca em volta dela');
  if (SHOTS) { await p.evaluate(() => { document.querySelector('.app-main').scrollTop = 0; document.querySelectorAll('.toast').forEach(t => t.remove()); }); await p.screenshot({ path: SHOTS + '/sos.png' }); }
  // botão 🆘 no mapa
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(300);
  await p.click('#gmSosBtn'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => currentPage === 'sos'), 'botão 🆘 no mapa abre o Socorro');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
