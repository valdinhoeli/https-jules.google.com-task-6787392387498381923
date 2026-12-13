// Testa vários veículos (motos e carros): trocar, dados separados, carro com itens próprios,
// painel com todos, lembretes, backup, fotos e telas adaptadas ao carro.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(URL);
  await p.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('mg5_photos'); }); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]');
  await p.waitForTimeout(150);

  // ---- conta nova: um veículo (moto)
  let st = await p.evaluate(() => ({ n: APP.vehicles.length, kind: APP.vehicles[0].kind, active: APP.activeVehicle === APP.vehicles[0].id, chip: $('vehChipName').textContent, icon: $('vehChipIcon').textContent, card: $('dVehicles').classList.contains('hidden') }));
  assert(st.n === 1 && st.kind === 'moto' && st.active && st.chip === 'Minha moto' && st.icon === '🏍️' && st.card, 'conta nova começa com uma moto (chip no topo, sem card de veículos)');
  await p.evaluate(() => {
    Object.assign(APP.settings, { model: 'Honda CG 160 Fan', plate: 'MOT0A12', currentKm: 12000, consumption: 38, fuelPrice: 6 });
    const d = n => addDays(todayStr(), -n);
    APP.fuel.push({ id: 11, date: d(3), liters: 10, value: 60, km: 11900, full: true, station: 'Posto A' });
    APP.maintenance.push({ id: 12, type: 'Troca de Óleo', value: 45, km: 11000, date: d(40) });
    persist(); renderAll();
  });
  assert(await p.evaluate(() => $('vehChipName').textContent === 'Honda CG 160 Fan'), 'chip mostra o modelo da moto');
  const motoId = await p.evaluate(() => APP.activeVehicle);

  // ---- adicionar um carro
  await p.click('#vehChip'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => $('modalVehicles').classList.contains('active') && document.querySelectorAll('#vehList .veh-row').length === 1), 'chip abre "Meus veículos"');
  await p.click('#vehAddBtn');
  await p.click('#vehKinds button[data-kind="carro"]');
  assert(await p.evaluate(() => $('vehModel').placeholder.includes('Argo') && $('vehCons').placeholder === 'Ex.: 11'), 'escolher carro muda os exemplos do formulário');
  await p.fill('#vehName', 'Carro da família'); await p.fill('#vehModel', 'Fiat Argo 1.0'); await p.fill('#vehPlate', 'car1b23');
  await p.fill('#vehYear', '2021'); await p.fill('#vehKm', '30000'); await p.fill('#vehCons', '12');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/veh_add.png' });
  await p.click('#vehAddForm button[type=submit]'); await p.waitForFunction(() => activeVehicle().kind === 'carro' && !$('modalVehicles').classList.contains('active'), null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
  const car = await p.evaluate(() => ({
    n: APP.vehicles.length, kind: activeVehicle().kind, name: vehicleLabel(), fuel: APP.fuel.length, maint: APP.maintenance.length,
    km: APP.settings.currentKm, cons: APP.settings.consumption, plate: APP.settings.plate, model: APP.settings.model, price: APP.settings.fuelPrice,
    items: APP.maintenanceItems.map(i => i.name), chip: $('vehChipIcon').textContent + ' ' + $('vehChipName').textContent,
    bodyCar: document.body.classList.contains('kind-car'), modal: $('modalVehicles').classList.contains('active'),
    garage: Object.keys(APP.garage), check: checklistItems()[0]
  }));
  assert(car.n === 2 && car.kind === 'carro' && car.name === 'Carro da família' && car.chip === '🚗 Carro da família' && car.bodyCar && !car.modal, 'carro adicionado e já em uso');
  assert(car.fuel === 0 && car.maint === 0 && car.km === 30000 && car.cons === 12 && car.plate === 'CAR1B23' && car.model === 'Fiat Argo 1.0' && car.price === 6, 'carro começa sem registros, com km, consumo, placa e preço do combustível');
  assert(car.items.includes('Correia Dentada') && car.items.includes('Alinhamento e Balanceamento') && car.items.includes('Filtro de Cabine (ar-condicionado)') && !car.items.includes('Relação') && !car.items.includes('Lubrificação da Corrente'), `carro tem itens de manutenção de carro (${car.items.length})`);
  assert(JSON.stringify(car.garage) === JSON.stringify([String(motoId)]) && car.check.includes('estepe'), 'moto guardada na garagem e checklist de carro');
  const carId = await p.evaluate(() => APP.activeVehicle);
  // configurações: campos só de moto escondidos
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(150);
  const set = await p.evaluate(() => ({ cc: getComputedStyle($('setCc').closest('.form-row')).display, sys: getComputedStyle($('setFuelSys').closest('.form-group')).display, title: $('setVehTitle').textContent, model: $('setModel').value }));
  assert(set.cc === 'none' && set.sys === 'none' && set.title === '🚗 Meu carro' && set.model === 'Fiat Argo 1.0', 'Configurações do carro sem cilindrada e alimentação');

  // ---- registros do carro
  await p.evaluate(() => {
    const d = n => addDays(todayStr(), -n);
    APP.fuel.push({ id: 21, date: d(2), liters: 40, value: 240, km: 30400, full: true, station: 'Posto B', fuelType: 'gasolina' });
    APP.maintenance.push({ id: 22, type: 'Troca de Óleo', value: 280, km: 30000, date: d(200) });
    APP.documents.push({ id: 23, type: 'ipva', desc: 'IPVA do carro', value: 1500, dueDate: addDays(todayStr(), 20), date: todayStr(), paid: false });
    bumpKm(30400); persist(); afterDataChange();
  });
  assert(await p.evaluate(() => APP.fuel.length === 1 && APP.settings.currentKm === 30400), 'abastecimento do carro atualiza o km do carro');

  // ---- trocar de volta para a moto
  await p.evaluate(() => navigateTo('dashboard')); await p.waitForTimeout(100);
  const card = await p.evaluate(() => ({ hidden: $('dVehicles').classList.contains('hidden'), txt: $('dVehicles').textContent.replace(/\u00a0/g, ' '), rows: document.querySelectorAll('#dVehicles .veh-mini').length }));
  assert(!card.hidden && card.rows === 2 && card.txt.includes('Honda CG 160 Fan') && card.txt.includes('Carro da família') && card.txt.includes('R$ 60,00') && card.txt.includes('R$ 240,00') && card.txt.includes('R$ 300,00'), 'Painel mostra os dois veículos com o gasto do mês e o total (' + card.txt.replace(/\s+/g, ' ') + ')');
  if (SHOTS) { await p.evaluate(() => { document.querySelector('.app-main').scrollTop = 0; document.querySelectorAll('.toast').forEach(t => t.remove()); }); await p.screenshot({ path: SHOTS + '/veh_dashboard.png' }); }
  await p.click('#dVehicles .veh-mini >> nth=0'); await p.waitForTimeout(250);
  const moto = await p.evaluate(() => ({ kind: activeVehicle().kind, fuel: APP.fuel.map(f => f.id), maint: APP.maintenance.map(m => m.id), km: APP.settings.currentKm, cons: APP.settings.consumption, model: APP.settings.model, items: APP.maintenanceItems.some(i => i.name === 'Relação'), docs: APP.documents.length, chip: $('vehChipIcon').textContent, car: document.body.classList.contains('kind-car'), odo: $('dOdometer').textContent, name: $('dMotoName').textContent }));
  assert(moto.kind === 'moto' && JSON.stringify(moto.fuel) === '[11]' && JSON.stringify(moto.maint) === '[12]' && moto.docs === 0 && moto.km === 12000 && moto.cons === 38 && moto.model === 'Honda CG 160 Fan' && moto.items, 'de volta à moto: só os registros e o km dela');
  assert(moto.chip === '🏍️' && !moto.car && moto.odo === '12.000' && moto.name === '🏍️ Honda CG 160 Fan', 'painel e chip voltam para a moto');
  const gar = await p.evaluate(id => ({ fuel: APP.garage[id].fuel.length, docs: APP.garage[id].documents.length, km: APP.garage[id].settings.currentKm }), carId);
  assert(gar.fuel === 1 && gar.docs === 1 && gar.km === 30400, 'registros do carro guardados na garagem');

  // ---- lembretes dos dois veículos (Android)
  const rem = await p.evaluate(() => computeReminders().map(r => r.title + ' | ' + r.text));
  assert(rem.some(t => t.includes('Documento vence em 7 dias') && t.includes('Carro da família • IPVA do carro')) && rem.some(t => t.includes('Honda CG 160 Fan •')), 'lembretes dos dois veículos, com o nome de cada um');
  assert(await p.evaluate(() => APP.activeVehicle) === motoId && await p.evaluate(() => APP.fuel.length === 1 && APP.fuel[0].id === 11), 'calcular os lembretes não troca o veículo em uso');

  // ---- telas adaptadas ao carro
  await p.evaluate(id => switchVehicle(id), carId); await p.waitForTimeout(200);
  await p.evaluate(() => navigateTo('expert')); await p.waitForTimeout(150);
  const ex = await p.textContent('#expertBody');
  assert(ex.includes('🚗 Fiat Argo 1.0') && ex.includes('80–100 km/h') && ex.includes('Correia dentada') && !ex.includes(' cc') && !ex.includes('Corrente'), 'Especialista do carro (sem cilindrada e corrente)');
  await p.evaluate(() => navigateTo('sos')); await p.waitForTimeout(150);
  const sos = await p.textContent('#sosBody');
  assert(sos.includes('chupeta') && sos.includes('30 m') && sos.includes('Oficina mecânica perto') && !sos.includes('A moto não pega'), 'Socorro do carro: chupeta, triângulo e oficina mecânica');
  await p.evaluate(() => navigateTo('repairs')); await p.waitForTimeout(150);
  const rp = await p.evaluate(() => [...document.querySelectorAll('#repairsContent details.repair')].map(d => d.id));
  assert(rp.length === 9 && rp.includes('repair-estepe') && rp.includes('repair-palheta') && rp.includes('repair-niveis') && !rp.includes('repair-corrente') && !rp.includes('repair-oleo'), 'Manual de reparos do carro (' + rp.length + ' guias)');
  await p.click('#repair-palheta summary'); await p.click('#repair-palheta button >> text=Fiz, registrar'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => $('rmType').value === 'Palhetas do Limpador'), '"Fiz, registrar" usa o item do carro');
  await p.evaluate(() => closeModal('modalRegisterMaint'));
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; navigateTo('shops'); }); await p.waitForTimeout(150);
  await p.fill('#shopQuery', 'palheta'); await p.evaluate(() => { shopSearch('ml'); shopDealer(); });
  const op = await p.evaluate(() => window.__opened);
  assert(op[0] === 'https://lista.mercadolivre.com.br/palheta-fiat-argo-1.0' && op[1] === 'https://www.google.com/maps/search/concession%C3%A1ria%20Fiat' && (await p.textContent('#shopsContent')).includes('meu carro'), 'Lojas procuram para o carro e a concessionária da marca');
  await p.evaluate(() => navigateTo('rides')); await p.waitForTimeout(200);
  assert(await p.evaluate(() => idealSpeed().max === 100 && profName() === 'o carro'), 'velocidade ideal de carro no GPS');

  // ---- foto no carro não é apagada ao trocar para a moto
  const phId = await p.evaluate(async () => { const id = 'ph' + uid(); await photoPut(id, 'data:image/jpeg;base64,/9j/AA=='); APP.maintenance[0].photos = [id]; persist(); return id; });
  await p.evaluate(id => switchVehicle(id), motoId); await p.waitForTimeout(200);
  await p.evaluate(() => gcPhotos()); await p.waitForTimeout(150);
  assert(await p.evaluate(id => !!photoCache[id], phId), 'foto do carro continua guardada com a moto em uso');

  // ---- não troca com viagem gravando
  await p.evaluate(() => { webTrip.st = { active: true, start: Date.now(), dist: 0, count: 0, maxSpd: 0, pts: [] }; webTrip.save(); });
  const blocked = await p.evaluate(id => { const ok = switchVehicle(id); return { ok, active: APP.activeVehicle, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' ') }; }, carId);
  assert(!blocked.ok && blocked.active === motoId && blocked.toast.includes('Encerre a viagem'), 'com viagem gravando, não troca de veículo');
  await p.evaluate(() => webTrip.discard());

  // ---- recarregar mantém tudo
  await p.reload(); await p.waitForTimeout(500);
  const rl = await p.evaluate(() => ({ n: APP.vehicles.length, active: APP.activeVehicle, fuel: APP.fuel.length, gkeys: Object.keys(APP.garage) }));
  assert(rl.n === 2 && rl.active === motoId && rl.fuel === 1 && JSON.stringify(rl.gkeys) === JSON.stringify([String(carId)]), 'ao reabrir: veículo em uso e garagem mantidos');

  // ---- backup com os veículos e backup antigo (um veículo)
  const bk = await p.evaluate(() => getBackupJSON());
  const bj = JSON.parse(bk);
  assert(bj.data.vehicles.length === 2 && bj.data.garage[carId].fuel.length === 1 && bj.photos[phId], 'backup leva os dois veículos e a foto do carro');
  await p.evaluate(() => clearAllData()); await p.waitForTimeout(150);
  const cleared = await p.evaluate(id => ({ fuel: APP.fuel.length, gfuel: APP.garage[id].fuel.length, n: APP.vehicles.length }), carId);
  assert(cleared.fuel === 0 && cleared.gfuel === 0 && cleared.n === 2, 'apagar tudo limpa os registros de todos os veículos (eles continuam cadastrados)');
  await p.evaluate(t => restoreBackup(t), bk); await p.waitForTimeout(400);
  const rs = await p.evaluate(id => ({ n: APP.vehicles.length, fuel: APP.fuel.length, gfuel: APP.garage[id] && APP.garage[id].fuel.length }), carId);
  assert(rs.n === 2 && rs.fuel === 1 && rs.gfuel === 1, 'restaurar o backup devolve os dois veículos');
  const old = { app: 'MotoGestaoPRO', version: '8.5', data: { settings: { model: 'Yamaha Fazer 250', currentKm: 5000 }, fuel: [{ id: 1, date: '2026-11-01', liters: 12, value: 70, km: 5000, full: true }], maintenance: [] } };
  await p.evaluate(t => restoreBackup(t), JSON.stringify(old)); await p.waitForTimeout(300);
  const ob = await p.evaluate(() => ({ n: APP.vehicles.length, kind: APP.vehicles[0].kind, g: Object.keys(APP.garage).length, fuel: APP.fuel.length, chip: $('vehChipName').textContent }));
  assert(ob.n === 1 && ob.kind === 'moto' && ob.g === 0 && ob.fuel === 1 && ob.chip === 'Yamaha Fazer 250', 'backup antigo (um veículo) vira uma moto, sem misturar com os veículos atuais');
  await p.evaluate(t => restoreBackup(t), bk); await p.waitForTimeout(400);

  // ---- renomear e excluir
  await p.evaluate(() => openVehicles()); await p.waitForTimeout(100);
  const rows = await p.evaluate(() => [...document.querySelectorAll('#vehList .veh-row')].map(r => ({ act: r.classList.contains('active'), del: !!r.querySelector('[aria-label="Excluir"]'), txt: r.textContent.replace(/\s+/g, ' ') })));
  assert(rows.length === 2 && rows[0].act && !rows[0].del && rows[1].del && rows[1].txt.includes('Fiat Argo 1.0') && rows[1].txt.includes('30.400 km'), 'lista: veículo em uso sem lixeira; o outro com modelo e km');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/veh_list.png' });
  await p.evaluate(id => { window.prompt = () => 'Moto do trabalho'; renameVehicle(id); }, motoId);
  assert(await p.evaluate(() => $('vehChipName').textContent === 'Moto do trabalho'), 'renomear o veículo');
  await p.evaluate(id => deleteVehicle(id), carId); await p.waitForTimeout(300);
  const del = await p.evaluate(id => ({ n: APP.vehicles.length, g: id in APP.garage, ph: Object.keys(photoCache).length }), carId);
  assert(del.n === 1 && !del.g && del.ph === 0, 'excluir o carro apaga os dados e a foto dele');
  assert(await p.evaluate(() => $('dVehicles').classList.contains('hidden')), 'com um veículo só, o card de veículos some');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
