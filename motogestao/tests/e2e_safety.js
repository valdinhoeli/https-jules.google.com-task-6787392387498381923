// Testa as dicas de segurança e prevenção para viagem acima de 90 km: abre sozinho ao traçar a rota
// longa (não na curta), equipamentos com validade, manutenção vencida, itens de moto/carro,
// progresso salvo, avisar alguém do trajeto, checklist antes de iniciar e o cartão do plano.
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
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill(J([])));
  // destino perto (40 km) ou longe (~135 km, de São Paulo a Campinas e além)
  await ctx.route('https://routing.openstreetmap.de/**', r => {
    const u = r.request().url(), far = u.includes('-47.06');
    const end = far ? [-22.43, -47.06] : [-23.20, -46.63];
    r.fulfill(J({ code: 'Ok', waypoints: [{ name: 'A' }, { name: far ? 'Destino Longe' : 'Destino Perto' }], routes: [{ distance: far ? 135000 : 40000, duration: far ? 6000 : 2400, geometry: enc([[-23.55, -46.63], end]), legs: [{ steps: [
      { distance: far ? 135000 : 40000, name: 'Rodovia', maneuver: { type: 'depart', location: [-46.63, -23.55] } },
      { distance: 0, name: '', maneuver: { type: 'arrive', location: [end[1], end[0]] } }] }] }] }));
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
  // capacete vencido, luvas vencendo; troca de óleo vencida
  await p.evaluate(() => {
    Object.assign(APP.settings, { model: 'Honda CG 160', currentKm: 20000 });
    APP.epis.push({ id: 1, type: 'helmet', date: addDays(todayStr(), -6 * 365), validity: 60, value: 0 });
    APP.epis.push({ id: 2, type: 'gloves', date: addDays(todayStr(), -330), validity: 12, value: 0 });
    APP.epis.push({ id: 3, type: 'jacket', date: addDays(todayStr(), -30), validity: 36, value: 0 });
    APP.maintenance.push({ id: 9, type: 'Troca de Óleo', value: 50, km: 15000, date: addDays(todayStr(), -200) });
    persist(); afterDataChange();
  });
  await p.click('.tab-item[data-page=rides]'); await p.waitForTimeout(700);
  const modal = () => p.evaluate(() => ({ open: $('modalSafety').classList.contains('active'), txt: $('safetyBody').textContent, foot: $('safetyFoot').textContent, items: document.querySelectorAll('#safetyBody .sf-item').length }));

  // ---- viagem curta (40 km): não abre
  await p.evaluate(() => selectDestination({ name: 'Destino Perto', lat: -23.20, lng: -46.63 })); await p.waitForTimeout(800);
  assert(!(await modal()).open && await p.evaluate(() => !document.querySelector('#tmTrip .sf-open')), 'viagem de 40 km: sem checklist de viagem longa');
  await p.evaluate(() => cancelRoute());

  // ---- viagem longa (135 km): abre sozinho
  await p.evaluate(() => selectDestination({ name: 'Destino Longe', lat: -22.43, lng: -47.06 })); await p.waitForTimeout(1000);
  let m = await modal();
  assert(m.open && m.txt.includes('135 km até Destino Longe') && m.txt.includes('Viagem longa'), 'rota acima de 90 km: abre "Antes de pegar a estrada" com a distância');
  assert(m.txt.includes('Corrente lubrificada') && m.txt.includes('Capacete com selo do Inmetro') && m.txt.includes('Capa de chuva') && m.txt.includes('Dormiu bem') && m.txt.includes('tolerância zero'), 'itens de moto, equipamentos e você (sono, álcool)');
  assert(m.txt.includes('🚨 Capacete vencido') && m.txt.includes('⚠️ Luvas vence em') && m.txt.includes('✅ Jaqueta dentro da validade'), 'equipamentos cadastrados com a validade (vencido, vencendo, ok)');
  assert(m.txt.includes('Resolva antes de viajar') && m.txt.includes('Troca de Óleo'), 'manutenção vencida aparece para resolver antes');
  assert(/Paradas planejadas: \d|Pare a cada ~2 h/.test(m.txt), 'dica das paradas de descanso (planejadas ou a cada ~2 h)');
  assert(m.txt.includes(`0 de ${m.items} conferidos`) && m.foot.includes('Agora não') && m.foot.includes('Tudo certo'), `progresso (0 de ${m.items}) e botões`);
  if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: SHOTS + '/safety.png' }); }

  // ---- marcar itens: progresso salvo com a rota
  await p.click('#safetyBody .sf-item >> nth=0'); await p.click('#safetyBody .sf-item >> nth=1'); await p.click('#safetyBody .sf-item >> nth=2');
  assert((await p.textContent('#sfCount')) === `3 de ${m.items} conferidos` && await p.evaluate(() => JSON.parse(localStorage.getItem('mg5_route')).safety.checked.length === 3), 'itens marcados ficam salvos com a rota');
  // avisar alguém do trajeto (no navegador: WhatsApp)
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; });
  await p.click('#safetyBody .sf-share'); await p.waitForTimeout(150);
  const w = decodeURIComponent(await p.evaluate(() => window.__opened[0] || ''));
  assert(w.startsWith('https://wa.me/?text=') && w.includes('Vou de moto até Destino Longe (135 km)') && w.includes('chegada prevista') && w.includes('destination=-22.43000,-47.06000') && w.includes('origin=-23.55000,-46.63000'), 'avisar alguém: mensagem com destino, horários e a rota');
  assert(await p.evaluate(() => tm.plan.safety.checked.includes('p_avisar') && document.querySelector('#safetyBody input[onchange*="p_avisar"]').checked), 'avisar alguém marca o item');
  await p.click('#safetyFoot button >> text=Agora não'); await p.waitForTimeout(200);

  // ---- cartão do plano mostra o checklist e reabre
  const btn = await p.evaluate(() => { const b = document.querySelector('#tmTrip .sf-open'); return b && b.textContent; });
  assert(btn && btn.includes(`(4/${m.items})`), 'plano da viagem: botão do checklist com o progresso (' + btn + ')');
  await p.evaluate(() => document.querySelector('#tmTrip .sf-open').click()); await p.waitForTimeout(150);
  assert((await modal()).open && (await p.textContent('#sfCount')).startsWith('4 de'), 'reabre o checklist com o que já foi marcado');
  await p.evaluate(() => closeModal('modalSafety'));
  // reabrir o app não abre sozinho de novo
  await p.reload(); await p.waitForTimeout(500); await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(800);
  assert(!(await modal()).open && await p.evaluate(() => tm.plan && tm.plan.safety.checked.length === 4), 'ao reabrir: não abre sozinho de novo e o progresso continua');

  // ---- iniciar sem ter concluído: mostra o checklist antes
  await p.click('#tmStartBtn'); await p.waitForTimeout(300);
  m = await modal();
  assert(m.open && m.foot.includes('Iniciar sem conferir') && m.foot.includes('Tudo certo, iniciar') && await p.evaluate(() => !webTrip.status().active), '"Iniciar viagem" numa rota longa: mostra o checklist antes de gravar');
  await p.click('#safetyFoot button >> text=Tudo certo, iniciar'); await p.waitForTimeout(400);
  assert(await p.evaluate(() => webTrip.status().active && tm.plan.safety.done && !$('modalSafety').classList.contains('active')), '"Tudo certo, iniciar": começa a gravar');
  // recálculo navegando não reabre e mantém o checklist
  await p.evaluate(() => calcRoute(tm.plan.dest, tm.pos, false)); await p.waitForTimeout(700);
  assert(await p.evaluate(() => !$('modalSafety').classList.contains('active') && tm.plan.safety && tm.plan.safety.done), 'recálculo da rota: não reabre e o checklist continua valendo');
  assert((await p.evaluate(() => document.querySelector('#tmTrip .sf-open') && document.querySelector('#tmTrip .sf-open').textContent)).includes('✅'), 'plano da viagem: checklist concluído ✅');
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); cancelRoute(); renderRides(); });

  // ---- "Iniciar sem conferir" também funciona
  await p.evaluate(() => selectDestination({ name: 'Destino Longe', lat: -22.43, lng: -47.06 })); await p.waitForTimeout(1000);
  await p.evaluate(() => closeModal('modalSafety'));
  await p.click('#tmStartBtn'); await p.waitForTimeout(300);
  await p.click('#safetyFoot button >> text=Iniciar sem conferir'); await p.waitForTimeout(400);
  assert(await p.evaluate(() => webTrip.status().active && !tm.plan.safety.done), '"Iniciar sem conferir" começa a gravar (a escolha é sua)');
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); cancelRoute(); renderRides(); });

  // ---- modo trabalho não pede o checklist
  await p.evaluate(() => selectDestination({ name: 'Destino Longe', lat: -22.43, lng: -47.06 })); await p.waitForTimeout(1000);
  await p.evaluate(() => closeModal('modalSafety'));
  await p.evaluate(() => startWork()); await p.waitForTimeout(400);
  assert(await p.evaluate(() => webTrip.status().active && !$('modalSafety').classList.contains('active')), 'modo trabalho: não pede o checklist');
  await p.evaluate(() => { webTrip.discard(); stopRideTimer(); cancelRoute(); renderRides(); });

  // ---- carro: itens de carro
  await p.evaluate(() => { APP.vehicles[0].kind = 'carro'; renderAll(); selectDestination({ name: 'Destino Longe', lat: -22.43, lng: -47.06 }); }); await p.waitForTimeout(1000);
  m = await modal();
  assert(m.open && m.txt.includes('estepe') && m.txt.includes('Triângulo, macaco') && m.txt.includes('cadeirinha') && !m.txt.includes('Corrente') && !m.txt.includes('Capacete'), 'carro: estepe, triângulo, cinto e cadeirinha (sem corrente e capacete)');
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; }); await p.click('#safetyBody .sf-share'); await p.waitForTimeout(100);
  assert(decodeURIComponent(await p.evaluate(() => window.__opened[0] || '')).includes('Vou de carro até'), 'carro: mensagem "Vou de carro"');

  await p.evaluate(() => cancelRoute()); await p.waitForTimeout(150);
  assert(await p.evaluate(() => !$('modalSafety').classList.contains('active') && !tm.plan), 'cancelar a rota fecha o checklist dela');
  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
