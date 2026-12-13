/* =====================================================
   VEÍCULOS: várias motos e carros na mesma conta
   Cada veículo tem os próprios abastecimentos, manutenções, despesas, documentos,
   multas, km, viagens e checklist. O veículo ativo fica nos campos de sempre do APP
   (assim todas as telas continuam iguais); os outros ficam guardados em APP.garage[id].
   Postos, reservas, equipamentos e lojas são da conta (valem para todos).
   ===================================================== */
const VEHICLE_KEYS = ['fuel', 'maintenance', 'maintenanceItems', 'expenses', 'documents', 'fines', 'kmLog', 'rides', 'checklist', 'checklistDate', 'checklistLog'];
const VEHICLE_SETTINGS = ['fuelPrice', 'consumption', 'currentKm', 'monthlyBudget', 'tank', 'model', 'plate', 'year', 'cc', 'bikeType', 'fuelSys'];
const VEHICLE_KINDS = {
  moto: { icon: '🏍️', name: 'Moto', noun: 'moto', my: 'Minha moto', mine: 'minha moto', consumption: 35, placeholder: 'Ex.: Honda CG 160 Fan' },
  carro: { icon: '🚗', name: 'Carro', noun: 'carro', my: 'Meu carro', mine: 'meu carro', consumption: 11, placeholder: 'Ex.: Fiat Argo 1.0' }
};
const CAR_BRANDS = ['fiat', 'volkswagen', 'vw', 'chevrolet', 'gm', 'ford', 'toyota', 'hyundai', 'renault', 'jeep', 'nissan', 'honda', 'peugeot', 'citroën', 'citroen', 'kia', 'mitsubishi', 'byd', 'chery', 'caoa', 'bmw', 'mercedes', 'audi', 'volvo', 'ram', 'suzuki', 'gwm'];

/* Itens de manutenção do carro. Intervalos de referência para carros de passeio:
   confira o manual (muitos fabricantes têm plano de "uso severo" com intervalos menores). */
const CAR_ITEMS = [
  // Motor
  { id: 101, name: 'Troca de Óleo', icon: '🛢️', category: 'motor', kmInterval: 10000, dayInterval: 365, avgCost: 250 },
  { id: 102, name: 'Filtro de Óleo', icon: '🧴', category: 'motor', kmInterval: 10000, dayInterval: 365, avgCost: 50 },
  { id: 103, name: 'Filtro de Ar', icon: '🌬️', category: 'motor', kmInterval: 15000, dayInterval: 365, avgCost: 60 },
  { id: 104, name: 'Filtro de Combustível', icon: '⛽', category: 'motor', kmInterval: 20000, dayInterval: 730, avgCost: 70 },
  { id: 105, name: 'Velas de Ignição', icon: '⚡', category: 'motor', kmInterval: 40000, dayInterval: 0, avgCost: 200 },
  { id: 106, name: 'Correia Dentada', icon: '🦷', category: 'motor', kmInterval: 60000, dayInterval: 1825, avgCost: 600 },
  { id: 107, name: 'Correia de Acessórios', icon: '➰', category: 'motor', kmInterval: 60000, dayInterval: 0, avgCost: 150 },
  { id: 108, name: 'Líquido de Arrefecimento', icon: '🌡️', category: 'motor', kmInterval: 40000, dayInterval: 730, avgCost: 120 },
  { id: 109, name: 'Limpeza de Bicos', icon: '💨', category: 'motor', kmInterval: 30000, dayInterval: 0, avgCost: 180, active: false },
  // Transmissão
  { id: 110, name: 'Óleo do Câmbio', icon: '⚙️', category: 'transmissao', kmInterval: 60000, dayInterval: 0, avgCost: 300 },
  { id: 111, name: 'Embreagem (kit)', icon: '🦶', category: 'transmissao', kmInterval: 80000, dayInterval: 0, avgCost: 1200 },
  // Freios
  { id: 112, name: 'Freios', icon: '🛑', category: 'freios', kmInterval: 20000, dayInterval: 365, avgCost: 250 },
  { id: 113, name: 'Discos de Freio', icon: '💿', category: 'freios', kmInterval: 50000, dayInterval: 0, avgCost: 500 },
  { id: 114, name: 'Fluido de Freio', icon: '💧', category: 'freios', kmInterval: 0, dayInterval: 730, avgCost: 100 },
  { id: 115, name: 'Lonas / Tambor Traseiro', icon: '🥁', category: 'freios', kmInterval: 40000, dayInterval: 0, avgCost: 200 },
  // Rodagem
  { id: 116, name: 'Pneus', icon: '🛞', category: 'rodagem', kmInterval: 40000, dayInterval: 1825, avgCost: 1600 },
  { id: 117, name: 'Calibragem dos Pneus', icon: '🎈', category: 'rodagem', kmInterval: 0, dayInterval: 15, avgCost: 0 },
  { id: 118, name: 'Rodízio dos Pneus', icon: '🔄', category: 'rodagem', kmInterval: 10000, dayInterval: 0, avgCost: 60 },
  { id: 119, name: 'Alinhamento e Balanceamento', icon: '📐', category: 'rodagem', kmInterval: 10000, dayInterval: 365, avgCost: 150 },
  // Suspensão
  { id: 120, name: 'Amortecedores', icon: '🌀', category: 'suspensao', kmInterval: 60000, dayInterval: 0, avgCost: 1200 },
  { id: 121, name: 'Pivôs, Terminais e Buchas', icon: '🔩', category: 'suspensao', kmInterval: 30000, dayInterval: 0, avgCost: 300 },
  // Elétrica
  { id: 122, name: 'Bateria', icon: '🔋', category: 'eletrica', kmInterval: 0, dayInterval: 1095, avgCost: 500 },
  { id: 123, name: 'Lâmpadas e Setas', icon: '💡', category: 'eletrica', kmInterval: 0, dayInterval: 365, avgCost: 40 },
  // Geral
  { id: 124, name: 'Revisão Geral', icon: '🧰', category: 'geral', kmInterval: 10000, dayInterval: 365, avgCost: 600 },
  { id: 125, name: 'Filtro de Cabine (ar-condicionado)', icon: '🍃', category: 'geral', kmInterval: 15000, dayInterval: 365, avgCost: 60 },
  { id: 126, name: 'Higienização do Ar-condicionado', icon: '❄️', category: 'geral', kmInterval: 0, dayInterval: 365, avgCost: 120 },
  { id: 127, name: 'Palhetas do Limpador', icon: '🌧️', category: 'geral', kmInterval: 0, dayInterval: 365, avgCost: 70 },
  // Limpeza
  { id: 128, name: 'Lavagem', icon: '🧽', category: 'limpeza', kmInterval: 0, dayInterval: 15, avgCost: 50 },
  { id: 129, name: 'Polimento / Cera', icon: '✨', category: 'limpeza', kmInterval: 0, dayInterval: 120, avgCost: 150 }
];
/* Dicas do especialista para os itens do carro (as da moto são por id em expert.js) */
const CAR_TIPS = {
  101: 'Confira o nível na vareta a cada 1.000 km ou antes de viagem, com o carro no plano e o motor frio. Use a especificação do manual (viscosidade e norma API/ACEA).',
  102: 'Troque junto com o óleo: filtro velho com óleo novo contamina o óleo na hora.',
  103: 'Filtro sujo aumenta o consumo e tira força. Em estrada de terra, confira na metade do intervalo.',
  104: 'Engasgos em subida ou ao acelerar forte podem ser filtro de combustível entupido.',
  105: 'Falha ao acelerar, marcha lenta irregular e luz da injeção piscando podem ser vela ou cabo de vela.',
  106: 'Siga à risca o km E o tempo do manual: se a correia dentada arrebenta, o motor pode quebrar (válvulas e pistões). Troque junto o tensor e, se o manual pedir, a bomba d\'água.',
  107: 'Chiado ao ligar o ar ou ao virar o volante e rachaduras na correia são sinais de troca.',
  108: 'Confira o nível no reservatório com o motor frio. Use o aditivo indicado no manual, nunca só água.',
  109: 'Só faça se houver falha, consumo alto ou o manual pedir: muitos motores atuais não precisam.',
  110: 'Muitos câmbios manuais são "sem troca", mas o automático costuma ter troca no manual. Vazamento ou marchas duras pedem revisão.',
  111: 'Pedal alto, motor que sobe o giro sem o carro andar ou cheiro de queimado em subida indicam embreagem no fim.',
  112: 'Chiado agudo ao frear (aviso de desgaste) ou pedal vibrando pedem revisão das pastilhas e discos.',
  113: 'Volante ou pedal vibrando nas frenagens podem ser discos empenados. Troque sempre aos pares.',
  114: 'O fluido absorve umidade e perde eficiência com o tempo. Troque a cada 2 anos ou conforme o manual.',
  116: 'Troque ao chegar no TWI (1,6 mm de sulco, limite legal) ou com rachaduras. Pneu tem validade: confira a data de fabricação (DOT).',
  117: 'Calibre a cada 15 dias e antes de viajar, com o pneu frio, na pressão da etiqueta da porta ou da tampa do tanque. Não esqueça o estepe.',
  118: 'O rodízio iguala o desgaste e faz o jogo de pneus durar mais. Siga o esquema do manual.',
  119: 'Carro puxando para um lado, volante torto ou pneu gastando só de um lado: faça o alinhamento.',
  120: 'Carro balançando muito em lombada, "mergulhando" ao frear ou óleo no amortecedor: hora de trocar (sempre aos pares).',
  121: 'Barulhos secos em buracos e folga na direção indicam desgaste da suspensão. Revise antes que vire risco.',
  122: 'Partida lenta e luzes fracas ao dar a partida avisam que a bateria está no fim. Em geral dura de 2 a 4 anos.',
  123: 'Confira farol, freio, ré e setas uma vez por semana. Lâmpada queimada dá multa.',
  124: 'Na garantia, siga o plano de revisões do manual em concessionária ou oficina que comprove o serviço.',
  125: 'Filtro de cabine sujo deixa o ar fraco e com cheiro. Em cidade com poeira, troque antes.',
  126: 'Cheiro ruim ao ligar o ar indica fungos: faça a higienização. Ligue o ar de vez em quando, até no frio.',
  127: 'Palheta que deixa riscos ou faz barulho atrapalha a visão na chuva. Borracha resseca com o sol.'
};
const CAR_TIP_KEYS = [101, 117, 112, 116, 106, 108, 122, 119, 103, 114, 124];
const CAR_CHECKLIST = [
  '🛞 Pneus calibrados (e o estepe)', '🛑 Freios e freio de mão', '💡 Faróis, lanternas, setas e luz de freio',
  '🌧️ Limpador e água do esguicho', '🪞 Retrovisores ajustados', '🛢️ Nível de óleo',
  '🌡️ Água do radiador (motor frio)', '💧 Sem vazamentos embaixo do carro', '🧯 Triângulo, macaco e chave de roda', '📄 Documento do carro (CRLV)'
];

function defaultItemsFor(kind) { return (kind === 'carro' ? CAR_ITEMS : DEFAULT_ITEMS).map(i => ({ ...i })); }
function activeVehicle() { return (APP.vehicles || []).find(v => v.id === APP.activeVehicle) || { id: 0, kind: 'moto', name: '' }; }
function vehicleKind() { return activeVehicle().kind === 'carro' ? 'carro' : 'moto'; }
function isCar() { return vehicleKind() === 'carro'; }
function vehInfo(kind) { return VEHICLE_KINDS[kind || vehicleKind()]; }
function checklistItems() { return isCar() ? CAR_CHECKLIST : CHECKLIST_ITEMS; }
function vehicleSettings(v) { return v.id === APP.activeVehicle ? APP.settings : (((APP.garage || {})[v.id] || {}).settings || {}); }
function vehicleLabel(v) { v = v || activeVehicle(); const s = vehicleSettings(v); return v.name || s.model || VEHICLE_KINDS[v.kind].my; }

/* ---------- troca de dados entre o veículo ativo e a garagem ---------- */
function vehicleSnapshot() {
  const d = { settings: {} };
  VEHICLE_KEYS.forEach(k => { d[k] = APP[k]; });
  VEHICLE_SETTINGS.forEach(k => { d.settings[k] = APP.settings[k]; });
  return d;
}
function newVehicleSettings(kind, extra) {
  const s = {};
  VEHICLE_SETTINGS.forEach(k => { s[k] = DEFAULT_SETTINGS[k]; });
  s.consumption = VEHICLE_KINDS[kind].consumption;
  s.fuelPrice = APP.settings.fuelPrice || DEFAULT_SETTINGS.fuelPrice; // preço da bomba: começa igual ao do veículo atual
  return Object.assign(s, extra || {});
}
function vehicleApply(d, kind) {
  d = d || {};
  VEHICLE_KEYS.forEach(k => { APP[k] = d[k] !== undefined ? d[k] : (k === 'checklistDate' ? '' : []); });
  const s = d.settings || newVehicleSettings(kind || 'moto');
  VEHICLE_SETTINGS.forEach(k => { APP.settings[k] = s[k] !== undefined ? s[k] : DEFAULT_SETTINGS[k]; });
  if (!Array.isArray(APP.maintenanceItems) || !APP.maintenanceItems.length) APP.maintenanceItems = defaultItemsFor(kind || 'moto');
}
/* Roda fn com outro veículo como ativo (para resumos e lembretes) e volta ao atual */
function withVehicle(id, fn) {
  if (id === APP.activeVehicle) return fn();
  const v = APP.vehicles.find(x => x.id === id);
  if (!v) return undefined;
  const cur = vehicleSnapshot(), curId = APP.activeVehicle;
  try { vehicleApply(APP.garage[id], v.kind); APP.activeVehicle = id; return fn(); }
  finally { vehicleApply(cur); APP.activeVehicle = curId; }
}
/* Dados antigos (um veículo só) viram o 1º veículo, uma moto */
function normalizeVehicles() {
  if (!Array.isArray(APP.vehicles)) APP.vehicles = [];
  APP.vehicles = APP.vehicles.filter(v => v && v.id).map(v => ({ id: v.id, kind: v.kind === 'carro' ? 'carro' : 'moto', name: String(v.name || '').slice(0, 30), created: v.created || '' }));
  if (!APP.vehicles.length) APP.vehicles.push({ id: uid(), kind: 'moto', name: '', created: todayStr() });
  if (!APP.vehicles.some(v => v.id === APP.activeVehicle)) APP.activeVehicle = APP.vehicles[0].id;
  if (!APP.garage || typeof APP.garage !== 'object' || Array.isArray(APP.garage)) APP.garage = {};
  Object.keys(APP.garage).forEach(id => { if (String(APP.activeVehicle) === id || !APP.vehicles.some(v => String(v.id) === id)) delete APP.garage[id]; });
}
/* Registros com fotos de todos os veículos (as fotos dos outros não podem ser apagadas) */
function allVehicleRecords(key) {
  const out = [...(APP[key] || [])];
  Object.values(APP.garage || {}).forEach(g => (g[key] || []).forEach(r => out.push(r)));
  return out;
}

/* ---------- trocar, criar, renomear e excluir ---------- */
function switchVehicle(id, silent) {
  const v = APP.vehicles.find(x => x.id === id);
  if (!v) return false;
  if (id === APP.activeVehicle) { closeModal('modalVehicles'); return true; }
  if (tripRecorder().status().active) { showToast('🛰️ Encerre a viagem que está gravando antes de trocar de veículo', 'warning'); return false; }
  APP.garage[APP.activeVehicle] = vehicleSnapshot();
  vehicleApply(APP.garage[id], v.kind);
  delete APP.garage[id];
  APP.activeVehicle = id;
  normalizeState();
  if (typeof editingMaintId !== 'undefined') editingMaintId = null;
  if (typeof editingExpenseId !== 'undefined') editingExpenseId = null;
  if (typeof editingFuelId !== 'undefined' && editingFuelId) cancelFuelEdit();
  persist();
  closeModal('modalVehicles');
  renderAll();
  renderVehicleUI();
  const r = PAGE_RENDERERS[currentPage];
  if (r) setTimeout(r, 0);
  syncReminders();
  if (!silent) showToast(`${VEHICLE_KINDS[v.kind].icon} Agora: ${vehicleLabel(v)}`, 'success');
  return true;
}
let newVehicleKind = 'moto';
function openVehicles() {
  renderVehicleList();
  setNewVehicleKind(newVehicleKind);
  $('vehAddForm').classList.add('hidden');
  $('vehAddBtn').classList.remove('hidden');
  openModal('modalVehicles');
}
function showAddVehicle() {
  $('vehAddForm').reset();
  setNewVehicleKind(newVehicleKind);
  $('vehAddForm').classList.remove('hidden');
  $('vehAddBtn').classList.add('hidden');
  // só foca o apelido se a pessoa ainda não começou a mexer no formulário (não "rouba" o que ela digita)
  setTimeout(() => { const el = $('vehName'), f = $('vehAddForm'); if (el && !(f && f.contains(document.activeElement))) el.focus(); }, 50);
}
function setNewVehicleKind(kind) {
  newVehicleKind = kind === 'carro' ? 'carro' : 'moto';
  document.querySelectorAll('#vehKinds button').forEach(b => b.classList.toggle('active', b.dataset.kind === newVehicleKind));
  const k = VEHICLE_KINDS[newVehicleKind];
  if ($('vehModel')) $('vehModel').placeholder = k.placeholder;
  if ($('vehCons')) $('vehCons').placeholder = 'Ex.: ' + k.consumption;
}
function createVehicle(e) {
  e.preventDefault();
  const kind = newVehicleKind, id = uid(), km = Math.max(0, num('vehKm'));
  const name = $('vehName').value.trim().slice(0, 30), model = $('vehModel').value.trim().slice(0, 40);
  APP.vehicles.push({ id, kind, name, created: todayStr() });
  const settings = newVehicleSettings(kind, { model, plate: $('vehPlate').value.trim().toUpperCase().slice(0, 8), year: $('vehYear').value || '', currentKm: km, tank: Math.max(0, num('vehTank')) });
  const cons = num('vehCons');
  if (cons > 0) settings.consumption = cons;
  APP.garage[id] = { settings, maintenanceItems: defaultItemsFor(kind), kmLog: km ? [{ id: uid(), date: todayStr(), km }] : [] };
  if (!switchVehicle(id, true)) { persist(); renderVehicleList(); return; }
  showToast(`${VEHICLE_KINDS[kind].icon} ${vehicleLabel()} adicionado! Os registros agora são dele.`, 'success');
  vibrate([50, 50, 50]);
}
function renameVehicle(id) {
  const v = APP.vehicles.find(x => x.id === id);
  if (!v) return;
  const name = prompt('Apelido do veículo (ex.: Moto do trabalho):', v.name || vehicleLabel(v));
  if (name === null) return;
  v.name = name.trim().slice(0, 30);
  persist();
  renderVehicleList();
  renderVehicleUI();
}
function deleteVehicle(id) {
  const v = APP.vehicles.find(x => x.id === id);
  if (!v) return;
  if (APP.vehicles.length < 2) { showToast('É preciso ter pelo menos um veículo', 'warning'); return; }
  if (id === APP.activeVehicle) { showToast('Troque para outro veículo antes de excluir este', 'warning'); return; }
  const g = APP.garage[id] || {}, n = ['fuel', 'maintenance', 'expenses', 'documents', 'fines', 'rides'].reduce((s, k) => s + (g[k] || []).length, 0);
  if (!confirm(`Excluir ${vehicleLabel(v)}?${n ? `\n\nOs ${n} registro(s) dele (abastecimentos, manutenções, despesas, documentos e viagens) também serão apagados.` : ''}`)) return;
  APP.vehicles = APP.vehicles.filter(x => x.id !== id);
  delete APP.garage[id];
  persist();
  gcPhotos();
  renderVehicleList();
  renderVehicleUI();
  syncReminders();
  showToast('🗑️ Veículo excluído', 'warning');
}

/* ---------- resumo de cada veículo ---------- */
function vehicleSummary(v) {
  return withVehicle(v.id, () => {
    const mk = monthKey(todayStr());
    const month = sum(allCosts().filter(c => monthKey(c.date) === mk), c => c.value);
    let danger = 0, warn = 0;
    APP.maintenanceItems.filter(isActive).forEach(i => { const s = maintStatus(i).status; if (s === 'danger') danger++; else if (s === 'warning') warn++; });
    return { month, danger, warn, km: APP.settings.currentKm || 0, model: APP.settings.model, plate: APP.settings.plate };
  }) || { month: 0, danger: 0, warn: 0, km: 0 };
}
function renderVehicleList() {
  const el = $('vehList');
  if (!el) return;
  el.innerHTML = APP.vehicles.map(v => {
    const s = vehicleSummary(v), act = v.id === APP.activeVehicle, k = VEHICLE_KINDS[v.kind];
    return `<div class="veh-row${act ? ' active' : ''}">
      <button type="button" class="veh-main" onclick="switchVehicle(${v.id})">
        <span class="veh-ic">${k.icon}</span>
        <span class="veh-txt"><b>${escapeHtml(vehicleLabel(v))}</b><small>${escapeHtml([v.name && s.model ? s.model : '', s.plate, s.km ? fmtKm(s.km) + ' km' : ''].filter(Boolean).join(' • ') || k.name)}</small>
        <small>Mês: ${fmt(s.month)}${s.danger ? ` • 🚨 ${s.danger} vencido(s)` : s.warn ? ` • ⚠️ ${s.warn} perto` : ''}</small></span>
        ${act ? '<span class="veh-on">✓ Em uso</span>' : ''}
      </button>
      <div class="veh-acts"><button type="button" class="icon-btn" onclick="renameVehicle(${v.id})" aria-label="Renomear">✏️</button>${!act && APP.vehicles.length > 1 ? `<button type="button" class="icon-btn" onclick="deleteVehicle(${v.id})" aria-label="Excluir">🗑️</button>` : ''}</div>
    </div>`;
  }).join('');
}
/* Painel: card com todos os veículos (só quando há mais de um) */
function renderVehiclesCard() {
  const el = $('dVehicles');
  if (!el) return;
  if (!APP.vehicles || APP.vehicles.length < 2) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  const rows = APP.vehicles.map(v => ({ v, s: vehicleSummary(v) }));
  el.classList.remove('hidden');
  el.innerHTML = `<div class="card-header"><h3 class="card-title">🚘 Meus veículos</h3><button class="btn btn-sm btn-ghost" onclick="openVehicles()">Gerenciar</button></div>
    ${rows.map(({ v, s }) => `<button type="button" class="veh-mini${v.id === APP.activeVehicle ? ' active' : ''}" onclick="switchVehicle(${v.id})">
      <span class="veh-ic">${VEHICLE_KINDS[v.kind].icon}</span><span class="veh-txt"><b>${escapeHtml(vehicleLabel(v))}</b><small>${s.km ? fmtKm(s.km) + ' km' : 'sem km'}${s.danger ? ` • 🚨 ${s.danger}` : s.warn ? ` • ⚠️ ${s.warn}` : ' • ✅ em dia'}</small></span>
      <span class="veh-val">${fmt(s.month)}<small>no mês</small></span></button>`).join('')}
    <div class="veh-total"><span>Todos os veículos no mês</span><b>${fmt(rows.reduce((t, r) => t + r.s.month, 0))}</b></div>`;
}
/* Chip do cabeçalho, textos que dependem do tipo e campos só de moto */
function renderVehicleUI() {
  const v = activeVehicle(), k = VEHICLE_KINDS[v.kind];
  if ($('vehChipIcon')) $('vehChipIcon').textContent = k.icon;
  if ($('vehChipName')) $('vehChipName').textContent = vehicleLabel(v);
  if ($('vehChip')) $('vehChip').setAttribute('aria-label', 'Veículo: ' + vehicleLabel(v) + '. Trocar de veículo');
  document.body.classList.toggle('kind-car', v.kind === 'carro');
  if ($('setVehTitle')) $('setVehTitle').textContent = `${k.icon} ${k.my}`;
  if ($('setModel')) $('setModel').placeholder = k.placeholder;
  renderVehiclesCard();
}
