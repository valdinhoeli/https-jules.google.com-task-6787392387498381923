// Testa a navegação por voz em português: início, aviso longe e perto de cada manobra (uma vez só),
// saiu da rota, rota recalculada, chegada, radar, botão liga/desliga, Configurações, tela ligada,
// e que não fala sem navegar. A fala do navegador é interceptada (speechSynthesis).
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const enc = pts => { let o = '', pa = 0, pb = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }; pts.forEach(([a, b]) => { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); o += e(A - pa) + e(B - pb); pa = A; pb = B; }); return o; };
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
// A (-23.55,-46.63) → norte até B (-23.539,-46.63) → leste até C (-23.539,-46.62) → norte até D (-23.53,-46.62)
const A = [-23.55, -46.63], B = [-23.539, -46.63], C = [-23.539, -46.62], D = [-23.53, -46.62];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.addInitScript(() => {
    window.__spoken = [];
    const fake = { speak: u => window.__spoken.push({ text: u.text, lang: u.lang }), cancel: () => { window.__cancels = (window.__cancels || 0) + 1; }, getVoices: () => [{ lang: 'pt-BR', name: 'Voz BR' }], speaking: false };
    try { Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); } catch (e) {}
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  await ctx.route('https://overpass-api.de/**', r => r.fulfill(J({ elements: [] })));
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill(J([])));
  await ctx.route('https://routing.openstreetmap.de/**', r => r.fulfill(J({ code: 'Ok', waypoints: [{ name: 'Rua A' }, { name: 'Rua D' }], routes: [{ distance: 3250, duration: 420, geometry: enc([A, B, C, D]), legs: [{ steps: [
    { distance: 1223, name: 'Rua A', maneuver: { type: 'depart', location: [A[1], A[0]] } },
    { distance: 1020, name: 'Avenida B', maneuver: { type: 'turn', modifier: 'right', location: [B[1], B[0]] } },
    { distance: 1000, name: 'Rua C', maneuver: { type: 'turn', modifier: 'left', location: [C[1], C[0]] } },
    { distance: 0, name: '', maneuver: { type: 'arrive', location: [D[1], D[0]] } }] }] }] })));
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: A[0], longitude: A[1], accuracy: 8 });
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
  const spoken = () => p.evaluate(() => window.__spoken.map(x => x.text));
  const go = async ([la, lo]) => { await ctx.setGeolocation({ latitude: la, longitude: lo, accuracy: 8 }); await p.waitForTimeout(350); };

  // ---- funções de fala
  const fx = await p.evaluate(() => [spokenDist(389), spokenDist(89), spokenDist(1223), spokenDist(2400), spokenDur(420), spokenDur(4200), voiceClean('🏁 Você chegou ao destino')]);
  assert(JSON.stringify(fx) === JSON.stringify(['400 metros', '90 metros', '1,2 quilômetro', '2,4 quilômetros', '7 minutos', '1 hora e 10 minutos', 'Você chegou ao destino']), 'distâncias e tempos falados em português (' + fx.join(' / ') + ')');

  // ---- só com a rota (sem iniciar a viagem): não fala, mas mostra o botão da voz
  await p.evaluate(() => selectDestination({ name: 'Destino Teste', lat: -23.53, lng: -46.62 })); await p.waitForTimeout(600);
  assert((await spoken()).length === 0, 'rota sem iniciar a viagem: não fala');
  assert(await p.evaluate(() => !$('gmVoiceBtn').classList.contains('hidden') && $('gmVoiceBtn').textContent === '🔊'), 'botão 🔊 da voz aparece no mapa com rota');

  // ---- iniciar: anúncio e "siga por"
  await p.click('#tmStartBtn'); await p.waitForTimeout(500);
  let s = await spoken();
  assert(s[0] === 'Iniciando a rota até Destino Teste. Chegada em cerca de 7 minutos.' && s[1] === 'Siga por 1,2 quilômetro.', 'iniciar: "Iniciando a rota..." e "Siga por 1,2 quilômetro" (' + s.join(' | ') + ')');
  assert(await p.evaluate(() => window.__spoken.every(x => x.lang === 'pt-BR') && voice.screen === true), 'fala em pt-BR e mantém a tela ligada navegando');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/voice_nav.png' }); }

  // ---- aproximando da 1ª manobra: aviso longe e perto, uma vez cada
  await go([-23.5425, -46.63]);
  s = await spoken();
  assert(s[s.length - 1] === 'Em 400 metros, vire à direita na Avenida B.', 'aviso antes da manobra: "' + s[s.length - 1] + '"');
  await go([-23.5424, -46.63]);
  assert((await spoken()).length === s.length, 'não repete o mesmo aviso');
  await go([-23.5396, -46.63]);
  s = await spoken();
  assert(s[s.length - 1] === 'Vire à direita na Avenida B.', 'perto da manobra: "' + s[s.length - 1] + '"');
  await go([-23.53962, -46.63]);
  assert((await spoken()).length === s.length, 'não repete o aviso perto');

  // ---- 2ª manobra
  await go([-23.539, -46.6255]); // depois da curva, ainda longe
  const n2 = (await spoken()).length;
  await go([-23.539, -46.6233]);
  s = await spoken();
  assert(s.length === n2 + 1 && s[s.length - 1] === 'Em 350 metros, vire à esquerda na Rua C.', '2ª manobra: "' + s[s.length - 1] + '"');

  // ---- saiu da rota e recalculou
  await go([-23.545, -46.60]);
  s = await spoken();
  assert(s[s.length - 1].startsWith('Você saiu da rota'), 'saiu da rota: avisa por voz');
  await go([-23.5451, -46.60]);
  assert((await spoken()).length === s.length, 'não repete "saiu da rota"');
  await p.click('#tmRoute button[onclick="recalcRoute()"]'); await p.waitForTimeout(600);
  await go([-23.539, -46.6233]);
  s = await spoken();
  assert(s.includes('Rota recalculada.') && !s.slice(0, -2).includes('Iniciando a rota até Destino Teste. Chegada em cerca de 7 minutos.', 1), 'rota recalculada: avisa sem repetir o início');
  // atualização do trânsito (mesmo destino, sem sair da rota): não fala nada
  const nT = (await spoken()).length;
  await p.evaluate(() => { calcRoute(tm.plan.dest, tm.pos, false); }); await p.waitForTimeout(700);
  await go([-23.53901, -46.6233]);
  const sT = await spoken();
  assert(!sT.slice(nT).some(t => /recalculada|Iniciando/.test(t)), 'atualização da rota sem sair dela: não anuncia de novo (' + sT.slice(nT - 2).join(' | ') + ')');

  // ---- radar
  await p.evaluate(() => voiceRadar({ id: 'r1', max: 60 }, 380, false)); await p.evaluate(() => voiceRadar({ id: 'r1', max: 60 }, 300, false));
  await p.evaluate(() => voiceRadar({ id: 'r1', max: 60 }, 200, true));
  s = await spoken();
  assert(s.filter(t => t.startsWith('Radar em 400 metros. Limite de 60 quilômetros por hora.')).length === 1 && s[s.length - 1] === 'Reduza! Radar com limite de 60 quilômetros por hora.', 'radar: avisa uma vez e pede para reduzir se estiver acima');

  // ---- chegada
  await go(D);
  s = await spoken();
  assert(s[s.length - 1] === 'Você chegou ao destino, Destino Teste.', 'chegada: "' + s[s.length - 1] + '"');
  await go([-23.53001, -46.62]);
  assert((await spoken()).length === s.length, 'chegada falada uma vez');

  // ---- botão liga/desliga
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); clearRoute(true); renderRides(); });
  assert(await p.evaluate(() => voice.screen === false && voice.plan === null && $('gmVoiceBtn').classList.contains('hidden')), 'fim da navegação: tela volta ao normal, voz zerada e botão some');
  await go(A);
  await p.evaluate(() => selectDestination({ name: 'Destino Teste', lat: -23.53, lng: -46.62 })); await p.waitForTimeout(600);
  await p.click('#gmVoiceBtn'); await p.waitForTimeout(100);
  const off = await p.evaluate(() => ({ set: APP.settings.voiceNav, btn: $('gmVoiceBtn').textContent, saved: JSON.parse(localStorage.getItem('mg5_state')).settings.voiceNav }));
  assert(off.set === false && off.btn === '🔇' && off.saved === false, 'botão 🔇 desliga a voz (fica salvo)');
  const nOff = (await spoken()).length;
  await p.click('#tmStartBtn'); await p.waitForTimeout(400); await go([-23.5425, -46.63]);
  assert((await spoken()).length === nOff, 'voz desligada: navega sem falar');
  await p.click('#gmVoiceBtn'); await p.waitForTimeout(100);
  s = await spoken();
  assert(s[s.length - 1] === 'Navegação por voz ligada.', 'ligar de novo confirma por voz');
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); clearRoute(true); renderRides(); });

  // ---- Configurações
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(100);
  assert(await p.evaluate(() => $('setVoiceNav').checked === true), 'Configurações: opção "Navegação por voz" marcada');
  await p.click('#page-settings .voice-row button'); await p.waitForTimeout(100);
  s = await spoken();
  assert(s[s.length - 1] === 'Em 300 metros, vire à direita na Avenida Paulista.', 'botão Testar fala um exemplo');
  await p.uncheck('#setVoiceNav'); await p.click('#page-settings form button[type=submit]'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => APP.settings.voiceNav === false), 'desmarcar e salvar desliga a voz');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
