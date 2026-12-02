// Teste ponta a ponta da versão web (manutenção e gastos).
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const errors = [];
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };

(async () => {
  const b = await chromium.launch();
  // 22:30 em São Paulo = 01:30 UTC do dia seguinte (pega bug de data UTC)
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-12-02T22:30:00-03:00') });
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept());

  // ---- Migração: estado da v6 (app de corridas) + senha legada em texto puro
  await p.goto(URL);
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mg5_cred', JSON.stringify({ email: 'joao@x.com', password: 'velha123' }));
    localStorage.setItem('mg5_state', JSON.stringify({
      trips: [{ id: 1, value: 20, distance: 5, app: 'uber', date: '2026-12-01' }],
      meiDas: [{ id: 2, month: 'Jan', year: 2026, paid: true }],
      settings: { fuelPrice: 6, consumption: 30, currentKm: 900, dailyGoal: 150, fees: { uber: 25 } },
      maintenanceItems: [
        { id: 1, name: 'Troca de Óleo', icon: '🛢️', category: 'motor', kmInterval: 3000, dayInterval: 90, avgCost: 60 },
        { id: 6, name: 'Alimentação', icon: '🍔', category: 'fixas', kmInterval: 0, dayInterval: 1, avgCost: 30, type: 'daily' }
      ],
      maintenance: [{ id: 3, type: 'Alimentação', value: 25, km: 0, date: '2026-11-30' }],
      expenses: [{ id: 4, desc: 'Chip', value: 30, date: '2026-11-10', category: 'celular' }],
      theme: 'light'
    }));
  });
  await p.reload();
  const mig = await p.evaluate(() => ({
    cred: localStorage.getItem('mg5_cred'),
    acc: JSON.parse(localStorage.getItem('mg5_accounts') || '{}'),
    legacy: JSON.parse(localStorage.getItem('mg5_legacy_v6') || '{}'),
    items: APP.maintenanceItems.map(i => i.name),
    maint: APP.maintenance.length,
    trips: 'trips' in APP,
    km: APP.settings.currentKm,
    fees: 'fees' in APP.settings
  }));
  assert(mig.cred === null && mig.acc['joao@x.com'] && !JSON.stringify(mig.acc).includes('velha123'), 'senha legada vira hash');
  assert(mig.legacy.trips && mig.legacy.trips.length === 1 && mig.legacy.meiDas && mig.legacy.foodMaintenance, 'dados de corridas/MEI guardados em mg5_legacy_v6');
  assert(!mig.trips && !mig.fees && mig.km === 900, 'estado novo sem corridas/taxas, mantém odômetro');
  assert(!mig.items.includes('Alimentação') && mig.items.includes('Revisão Geral') && mig.items.includes('Troca de Óleo') && mig.maint === 0, 'itens de manutenção migrados (sem Alimentação, com novos padrões)');

  await p.fill('#loginEmail', 'joao@x.com'); await p.fill('#loginPass', 'errada');
  await p.click('#loginForm button[type=submit]');
  assert(!(await p.isVisible('#app')), 'senha errada bloqueia login');
  await p.fill('#loginPass', 'velha123'); await p.click('#loginForm button[type=submit]');
  assert(await p.isVisible('#app'), 'login com senha correta');
  const uiText = await p.evaluate(() => [...document.querySelectorAll('.page, .drawer, .tabbar, .modal')].map(e => e.textContent).join(' '));
  assert(!/corrida|uber|ifood|mototax|entrega|MEI\b/i.test(uiText), 'nenhuma menção a corridas/apps/iFood/MEI na interface');

  // ---- Configurações da moto
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(100);
  await p.fill('#setModel', 'Honda CG 160'); await p.fill('#setPlate', 'abc1d23'); await p.fill('#setYear', '2022');
  await p.fill('#setTank', '14'); await p.fill('#setBudget', '400');
  await p.click('#page-settings form button[type=submit]');
  const st = await p.evaluate(() => APP.settings);
  assert(st.model === 'Honda CG 160' && st.plate === 'ABC1D23' && st.monthlyBudget === 400 && st.tank === 14, 'configurações da moto salvas');
  assert((await p.textContent('#dMotoName')).includes('Honda CG 160'), 'painel mostra a moto');

  // ---- Combustível: 3 abastecimentos com tanque cheio → consumo real
  await p.click('.tab-item[data-page=fuel]'); await p.waitForTimeout(100);
  const fills = [['2026-11-01', 10, 60, 1000], ['2026-11-15', 8, 48, 1320], ['2026-12-01', 9, 56.7, 1680]];
  for (const [d, l, v, km] of fills) {
    await p.fill('#fuelLiters', String(l)); await p.fill('#fuelValue', String(v)); await p.fill('#fuelKm', String(km)); await p.fill('#fuelDate', d);
    if (km === 1680) assert(await p.isVisible('#fuelPreview'), 'prévia de preço do litro');
    await p.click('#fuelSubmit');
  }
  let f = await p.evaluate(() => ({ km: APP.settings.currentKm, price: APP.settings.fuelPrice, cons: realConsumption(), n: APP.fuel.length }));
  assert(f.n === 3 && f.km === 1680 && f.price === 6.3 && Math.abs(f.cons - 40) < 0.01, 'combustível: odômetro, preço e consumo 40 km/L (' + JSON.stringify(f) + ')');
  assert((await p.textContent('#fuelList')).includes('40,0 km/L'), 'km/L por abastecimento na lista');
  // editar abastecimento
  await p.click('#fuelList .list-item:first-child button[aria-label=Editar]');
  assert(await p.isVisible('#fuelCancelEdit'), 'modo edição de abastecimento');
  await p.fill('#fuelStation', 'Posto Central'); await p.click('#fuelSubmit');
  f = await p.evaluate(() => ({ n: APP.fuel.length, st: APP.fuel.find(x => x.km === 1680).station }));
  assert(f.n === 3 && f.st === 'Posto Central', 'editar abastecimento sem duplicar');

  // ---- Manutenção: marcar troca de óleo feita, ver previsão
  await p.click('.tab-item[data-page=maintenance]'); await p.waitForTimeout(100);
  const oilId = await p.evaluate(() => APP.maintenanceItems.find(i => i.name === 'Troca de Óleo').id);
  await p.evaluate(id => openMarkDone(id), oilId);
  await p.fill('#mdValue', '70'); await p.fill('#mdKm', '1000'); await p.fill('#mdDate', '2026-11-01'); await p.fill('#mdPlace', 'Oficina do Zé');
  await p.click('#modalMarkDone button[type=submit]');
  const oil = await p.evaluate(() => { const i = APP.maintenanceItems.find(x => x.name === 'Troca de Óleo'); return { st: maintStatus(i), kpd: kmPerDay(), avg: i.avgCost }; });
  // item migrado mantém o prazo do usuário (90 dias): por km seria 14/03/2027, por tempo 30/01/2027 → vale o menor
  assert(oil.st.status === 'ok' && oil.st.detail.includes('faltam 2.320 km') && oil.st.detail.includes('59 dias') && oil.st.dueDate === '2027-01-30' && oil.avg === 70, 'status, previsão por km/dia e custo médio (' + oil.st.detail + ' / ' + oil.st.dueDate + ')');
  // registrar manutenção avulsa e editar
  await p.click('#page-maintenance button.btn-outline');
  await p.selectOption('#rmType', 'Freios'); await p.fill('#rmValue', '90'); await p.fill('#rmKm', '1650'); await p.fill('#rmDate', '2026-11-28');
  await p.click('#modalRegisterMaint button[type=submit]');
  await p.evaluate(() => openRegisterMaint(APP.maintenance.find(m => m.type === 'Freios').id));
  assert((await p.textContent('#rmTitle')).includes('Editar'), 'abre edição de manutenção');
  await p.fill('#rmValue', '95'); await p.click('#modalRegisterMaint button[type=submit]');
  assert(await p.evaluate(() => APP.maintenance.length === 2 && APP.maintenance.find(m => m.type === 'Freios').value === 95), 'editar manutenção');

  // ---- Atualizar km pelo painel
  await p.click('.tab-item[data-page=dashboard]'); await p.waitForTimeout(100);
  await p.click('.moto-km-btn'); await p.fill('#ukKm', '1720'); await p.click('#modalUpdateKm button[type=submit]');
  assert(await p.evaluate(() => APP.settings.currentKm === 1720 && APP.kmLog.length === 1) && (await p.textContent('#dOdometer')) === '1.720', 'atualizar odômetro');

  // ---- Despesas
  await p.click('.tab-item[data-page=expenses]'); await p.waitForTimeout(100);
  await p.click('#page-expenses button.btn-primary');
  await p.fill('#expDesc', 'Seguro anual'); await p.fill('#expValue', '150'); await p.selectOption('#expCategory', 'seguro');
  await p.click('#modalNewExpense button[type=submit]');
  await p.click('#expensesList .list-item:first-child button[aria-label=Editar]');
  await p.fill('#expValue', '160'); await p.click('#modalNewExpense button[type=submit]');
  assert(await p.evaluate(() => APP.expenses.length === 2 && APP.expenses.find(e => e.desc === 'Seguro anual').value === 160), 'nova despesa e edição');
  assert((await p.textContent('#expensesList')).includes('Celular'), 'categoria antiga continua legível');

  // ---- Documentos: pago entra nos gastos
  await p.evaluate(() => navigateTo('docs')); await p.waitForTimeout(100);
  await p.click('#btnNewDoc'); await p.fill('#docDesc', 'IPVA 2027'); await p.fill('#docValue', '200'); await p.fill('#docDue', '2026-12-05');
  await p.click('#modalNewDoc button[type=submit]');
  await p.click('#btnNewFine'); await p.fill('#fineDesc', 'Radar'); await p.fill('#fineValue', '130'); await p.fill('#fineDue', '2027-01-10'); await p.selectOption('#finePoints', '4');
  await p.click('#modalNewFine button[type=submit]');
  assert((await p.textContent('#docsPending')).includes('330,00') && (await p.textContent('#docsPoints')) === '4 pts', 'pendências e pontos da CNH');
  const ipvaId = await p.evaluate(() => APP.documents[0].id);
  await p.evaluate(id => markDocPaid(id, 'doc'), ipvaId);
  assert(await p.evaluate(() => APP.documents[0].paidDate === '2026-12-02' && allCosts().some(c => c.cat === 'docs' && c.value === 200)), 'documento pago vira gasto do dia');

  // ---- Painel: totais do mês (dezembro) e orçamento
  await p.click('.tab-item[data-page=dashboard]'); await p.waitForTimeout(200);
  // dezembro: combustível 56,70 + documento 200 = 256,70 ; despesas de 2026-12-02: seguro 160
  const dash = await p.evaluate(() => ({ total: $('dTotal').textContent, fuel: $('dFuel').textContent, docs: $('dDocs').textContent, other: $('dOther').textContent, budget: $('dBudgetValue').textContent, km: $('dKm').textContent }));
  assert(dash.total === 'R$ 416,70' && dash.fuel === 'R$ 56,70' && dash.docs === 'R$ 200,00' && dash.other === 'R$ 160,00', 'totais do mês no painel ' + JSON.stringify(dash));
  assert(dash.budget === 'R$ 416,70 / R$ 400,00' && (await p.textContent('#dBudgetText')).includes('estourado'), 'orçamento mensal estourado');
  assert(dash.km === '70', 'km rodados no mês (última leitura de nov. 1650 → 1720)');
  assert((await p.textContent('#dashAlerts')).includes('Orçamento'), 'alerta de orçamento');
  await p.click('#dashPeriodTabs [data-p=all]');
  assert((await p.textContent('#dTotal')) === 'R$ 719,70', 'período "Tudo": ' + await p.textContent('#dTotal'));
  assert((await p.textContent('#dCostKm')) === 'R$ 1,00', 'custo por km (719,70 / 720 km): ' + await p.textContent('#dCostKm'));
  assert((await p.locator('#nextMaint .list-item').count()) === 3 && (await p.locator('#recentCosts .list-item').count()) === 5, 'próximas manutenções e últimos lançamentos');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/dashboard.png', fullPage: true });

  // ---- Histórico: filtros e busca
  await p.evaluate(() => navigateTo('history')); await p.waitForTimeout(100);
  assert((await p.textContent('#histSummary')).startsWith('8 lançamento'), 'histórico mostra todos os gastos: ' + await p.textContent('#histSummary'));
  await p.click('#histTabs .tab:nth-child(3)');
  assert((await p.textContent('#histSummary')).startsWith('2 lançamento'), 'filtro manutenção');
  await p.click('#histTabs .tab:nth-child(1)');
  await p.fill('#histSearch', 'posto central');
  assert((await p.textContent('#histSummary')).startsWith('1 lançamento'), 'busca no histórico');
  await p.fill('#histSearch', '');
  await p.evaluate(() => renderHistory());

  // ---- Calculadoras
  await p.evaluate(() => navigateTo('calculator')); await p.waitForTimeout(150);
  assert(await p.inputValue('#tripCons') === '40', 'calculadora usa consumo real');
  await p.fill('#tripPrice', '6'); await p.fill('#tripKm', '100'); await p.check('#tripRound');
  assert((await p.textContent('#tripLiters')) === '5,00 L' && (await p.textContent('#tripFuelCost')) === 'R$ 30,00', 'custo de viagem ida e volta');
  await p.fill('#flexGas', '6'); await p.fill('#flexEth', '4');
  assert((await p.textContent('#flexVerdict')).includes('etanol'), 'etanol x gasolina (regra 70%)');
  await p.fill('#flexEth', '4.5');
  assert((await p.textContent('#flexVerdict')).includes('gasolina'), 'etanol acima de 70% → gasolina');

  // ---- Resumo anual, simulador, reservas, conquistas
  await p.evaluate(() => navigateTo('annual')); await p.waitForTimeout(150);
  assert((await p.textContent('#annTotal')) === 'R$ 719,70', 'resumo anual');
  await p.evaluate(() => navigateTo('simulator')); await p.waitForTimeout(100);
  await p.click('#page-simulator button.btn-secondary');
  assert(await p.inputValue('#simCurrentCons') === '40' && Number(await p.inputValue('#simKmMonth')) > 0, 'simulador preenchido com dados reais');
  await p.evaluate(() => navigateTo('goals')); await p.waitForTimeout(100);
  await p.click('#page-goals button.btn-primary');
  await p.fill('#goalName', 'Pneus'); await p.fill('#goalValue', '400'); await p.fill('#goalDeadline', '2027-06-01'); await p.fill('#goalInitial', '100');
  await p.click('#modalNewGoal button[type=submit]');
  assert((await p.textContent('#goalsList')).includes('/mês'), 'reserva com valor mensal sugerido');
  await p.evaluate(() => navigateTo('achievements')); await p.waitForTimeout(100);
  const ach = await p.textContent('#achCount');
  assert(parseInt(ach, 10) >= 5, 'conquistas desbloqueadas: ' + ach);

  // ---- Exclusão e CSV
  const before = await p.evaluate(() => allCosts().length);
  await p.evaluate(() => navigateTo('expenses')); await p.waitForTimeout(100);
  await p.click('#expensesList .list-item:first-child button[aria-label=Excluir]');
  assert(await p.evaluate(n => allCosts().length === n - 1, before), 'excluir despesa');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => exportCSV())]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  assert(csv.charCodeAt(0) === 0xFEFF && csv.includes('Combustível;Abastecimento') && csv.includes(';95,00'), 'CSV de gastos (Excel)');

  // ---- PDF (abre janela de impressão)
  await p.evaluate(() => navigateTo('pdf')); await p.waitForTimeout(100);
  await p.click('#page-pdf .chip-row button:nth-child(4)');
  const [popup] = await Promise.all([p.waitForEvent('popup'), p.click('#page-pdf button.btn-primary')]);
  const pdfText = await popup.textContent('body');
  assert(pdfText.includes('Relatório de gastos da moto') && pdfText.includes('Honda CG 160') && pdfText.includes('Oficina do Zé') && !/Lucro|Corrida/.test(pdfText), 'relatório PDF de gastos');
  await popup.close();

  // ---- Backup: exporta, limpa e restaura; restaura backup da v6
  const backup = await p.evaluate(() => getBackupJSON());
  await p.evaluate(() => { APP.fuel = []; persist(); });
  await p.evaluate(b => restoreBackup(b), backup);
  assert(await p.evaluate(() => APP.fuel.length === 3 && APP.settings.model === 'Honda CG 160'), 'restaurar backup v7');
  const v6 = JSON.stringify({ app: 'MotoGestaoPRO', version: '6.0', data: { trips: [{ id: 9, value: 10, distance: 2, app: '99', date: '2026-10-01' }], fuel: [{ id: 7, liters: 5, value: 30, km: 500, date: '2026-10-01' }], settings: { fuelPrice: 6, consumption: 30, currentKm: 500 } } });
  await p.evaluate(b => restoreBackup(b), v6);
  assert(await p.evaluate(() => APP.fuel.length === 1 && APP.maintenanceItems.length === 8 && !('trips' in APP)), 'restaurar backup da v6 (sem corridas)');

  // ---- Voltar do Android e tema
  await p.evaluate(() => navigateTo('docs'));
  await p.evaluate(() => openModal('modalNewDoc'));
  assert(await p.evaluate(() => handleAndroidBack() && !$('modalNewDoc').classList.contains('active')), 'voltar fecha modal');
  assert(await p.evaluate(() => handleAndroidBack() && currentPage === 'dashboard'), 'voltar retorna ao painel');
  assert(await p.evaluate(() => handleAndroidBack() === false), 'voltar no painel sai do app');
  await p.evaluate(() => { toggleTheme(); toggleTheme(); });

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
