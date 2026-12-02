const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const errors = [];
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
(async () => {
  const b = await chromium.launch();
  // 22:30 em São Paulo = 01:30 UTC do dia seguinte (pega o bug de data UTC)
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-12-02T22:30:00-03:00') });
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept());

  // Estado legado v5.2: senha em texto puro + dados
  await p.goto(URL);
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mg5_cred', JSON.stringify({ email: 'joao@x.com', password: 'velha123' }));
    localStorage.setItem('mg5_state', JSON.stringify({ trips: [{ id: 1700000000000, value: 20, distance: 5, app: 'uber', date: '2026-12-01', hour: 9 }], theme: 'light' }));
  });
  await p.reload();
  const leg = await p.evaluate(() => ({ cred: localStorage.getItem('mg5_cred'), acc: JSON.parse(localStorage.getItem('mg5_accounts') || '{}') }));
  assert(leg.cred === null && leg.acc['joao@x.com'] && !JSON.stringify(leg.acc).includes('velha123'), 'migra senha legada para hash e apaga texto puro');
  // senha errada
  await p.fill('#loginEmail', 'joao@x.com'); await p.fill('#loginPass', 'errada');
  await p.click('#loginForm button[type=submit]');
  assert(!(await p.isVisible('#app')), 'senha errada bloqueia login');
  await p.fill('#loginPass', 'velha123'); await p.click('#loginForm button[type=submit]');
  assert(await p.isVisible('#app'), 'login com senha correta');

  // corrida às 22:30 local deve ficar no dia 02/12, não 03/12
  await p.click('.tab-item[data-page=trips]');
  await p.fill('#tripValue', '25'); await p.fill('#tripDistance', '6');
  assert(await p.isVisible('#tripPreview'), 'prévia de lucro aparece');
  await p.click('#tripSubmit');
  const t = await p.evaluate(() => APP.trips[APP.trips.length - 1]);
  assert(t.date === '2026-12-02' && t.time === '22:30', 'data/hora local corretas (' + t.date + ' ' + t.time + ')');
  assert((await p.locator('#todayTrips .list-item').count()) === 1, 'lista de hoje mostra corrida');

  // editar corrida
  await p.click('#todayTrips button[aria-label=Editar]');
  await p.fill('#tripValue', '30'); await p.click('#tripSubmit');
  assert(await p.evaluate(() => APP.trips.find(x => x.date === '2026-12-02').value === 30 && APP.trips.length === 2), 'editar corrida');

  // combustível: atualiza odômetro/preço e consumo real
  await p.evaluate(() => navigateTo('fuel')); await p.waitForTimeout(100);
  for (const [l, v, km] of [[5, 30, 1000], [4, 24, 1120]]) {
    await p.fill('#fuelLiters', String(l)); await p.fill('#fuelValue', String(v)); await p.fill('#fuelKm', String(km));
    await p.click('#page-fuel button[type=submit]');
  }
  const f = await p.evaluate(() => ({ km: APP.settings.currentKm, price: APP.settings.fuelPrice, cons: realConsumption() }));
  assert(f.km === 1120 && f.price === 6 && f.cons === 30, 'combustível: odômetro, preço e consumo real (' + JSON.stringify(f) + ')');

  // documentos + multa: ambos aparecem após salvar documento
  await p.evaluate(() => navigateTo('docs')); await p.waitForTimeout(100);
  await p.click('#page-docs button.btn-danger'); await p.fill('#fineDesc', 'Radar'); await p.fill('#fineValue', '130'); await p.click('#modalNewFine button[type=submit]');
  await p.click('#page-docs button.btn-primary'); await p.fill('#docDesc', 'IPVA 2027'); await p.fill('#docValue', '300'); await p.fill('#docDue', '2026-12-05'); await p.click('#modalNewDoc button[type=submit]');
  const docsText = await p.textContent('#docsList');
  assert(docsText.includes('Radar') && docsText.includes('IPVA 2027'), 'documentos e multas aparecem juntos');

  // metas com depósito
  await p.evaluate(() => navigateTo('goals')); await p.waitForTimeout(100);
  await p.click('text=➕ Nova Meta'); await p.fill('#goalName', 'Reserva'); await p.fill('#goalValue', '100'); await p.fill('#goalDeadline', '2026-12-31');
  await p.click('#modalNewGoal button[type=submit]');
  await p.click('text=＋ Valor'); await p.fill('#gdValue', '40'); await p.click('#modalGoalDeposit button[data-op=add]');
  assert(await p.evaluate(() => APP.goals[0].current === 40), 'depósito na meta');

  // cronômetro: iniciar, pausar, recarregar, retomar, encerrar
  await p.evaluate(() => navigateTo('timer')); await p.waitForTimeout(100);
  await p.click('#timerStart'); await p.clock.runFor(65000); await p.click('#timerPause');
  await p.reload(); await p.waitForTimeout(200);
  const el = await p.evaluate(() => APP.timer.elapsed);
  assert(el >= 64000, 'tempo pausado sobrevive ao recarregar (' + el + 'ms)');
  await p.evaluate(() => navigateTo('timer')); await p.waitForTimeout(100);
  await p.click('#timerStart'); await p.clock.runFor(10000); await p.click('#timerStop');
  const ses = await p.evaluate(() => ({ s: APP.workSessions[0], int: APP.timer.interval }));
  assert(ses.s && ses.s.duration >= 74000 && ses.int === null, 'encerrar salva sessão e para o intervalo');

  // botão voltar do Android
  await p.evaluate(() => navigateTo('mei'));
  assert(await p.evaluate(() => handleAndroidBack() === true && currentPage === 'dashboard' && handleAndroidBack() === false), 'voltar: página -> dashboard -> sair');

  // todas as páginas renderizam sem erro
  const pages = await p.evaluate(() => Object.keys(PAGE_INFO));
  for (const pg of pages) { await p.evaluate(x => navigateTo(x), pg); await p.waitForTimeout(80); }
  await p.evaluate(() => { askAI('horário'); askAI('lucro'); askAI('apps'); askAI('meta'); askAI('manutenção'); });
  await p.clock.runFor(1000);

  // backup: exporta e restaura
  const bk = await p.evaluate(() => getBackupJSON());
  await p.evaluate(() => { APP.trips = []; persist(); });
  await p.evaluate(j => restoreBackup(j), bk);
  assert(await p.evaluate(() => APP.trips.length === 2), 'restaurar backup');

  // XSS / caracteres especiais
  await p.evaluate(() => { APP.expenses.push({ id: 5, desc: '<img src=x onerror=alert(1)>', value: 1, date: todayStr(), category: 'outros' }); renderExpenses(); });
  assert(!(await p.$('#expensesList img')), 'texto do usuário é escapado');

  // CSV
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => exportCSV())]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  assert(csv.startsWith('﻿Tipo;Data') && csv.includes('02/12/2026;22:30;30,00'), 'CSV formato Excel pt-BR');

  // screenshots
  for (const pg of ['dashboard', 'trips', 'calculator', 'fuel', 'settings']) {
    await p.evaluate(x => navigateTo(x), pg); await p.waitForTimeout(150);
    await p.screenshot({ path: `/tmp/shot_${pg}.png` });
  }
  await p.evaluate(() => { navigateTo('calculator'); }); await p.waitForTimeout(100);
  await p.fill('#calcValue', '12'); await p.fill('#calcDistance', '6'); await p.waitForTimeout(50);
  await p.screenshot({ path: '/tmp/shot_calculator.png' });
  await p.evaluate(() => { APP.theme='night'; applyTheme('dark'); navigateTo('dashboard'); }); await p.waitForTimeout(150);
  await p.screenshot({ path: '/tmp/shot_dark.png' });

  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'Sem erros de JS no console');
  if (errors.length) process.exitCode = 1;
  await b.close();
})();
