/* =====================================================
   MotoGestão PRO v10.3 — manutenção e gastos de motos e carros
   ===================================================== */
const APP_VERSION = '10.3';
const SCHEMA = 8;
const IS_ANDROID = typeof window.AndroidBridge !== 'undefined';

const DEFAULT_SETTINGS = {
  fuelPrice: 6.00, consumption: 35, currentKm: 0,
  monthlyBudget: 0, tank: 0,
  model: '', plate: '', year: '',
  cc: 0, bikeType: '', fuelSys: '',
  reminders: true,
  tripOdometer: true,
  workMinSpeed: 10,   // modo trabalho: marca o percurso acima desta velocidade (km/h)
  radarAlert: true,
  voiceNav: true,     // navegação por voz em português
  speedAlert: true,   // aviso de excesso de velocidade (limite da via / radar)
  speedMax: 0,        // limite pessoal em km/h (0 = sem)
  tomtomKey: '',      // chave (API key) grátis da TomTom: trânsito ao vivo e rota com trânsito (opcional)
  googleKey: ''       // chave do Google (Map Tiles API): foto de satélite do Google (opcional)
};

const APP = {
  user: null,
  schema: SCHEMA,
  settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
  fuel: [],
  maintenance: [],
  maintenanceItems: [],
  expenses: [],
  documents: [],
  fines: [],
  goals: [],
  epis: [],
  kmLog: [],
  stations: [],
  rides: [],
  shops: [],
  checklist: [],
  checklistDate: '',
  checklistLog: [],
  dashPeriod: 'month',
  theme: 'light',
  autoNight: true,
  oneHandMode: false,
  autoBackup: false,
  lastAutoBackup: '',
  vehicles: [],        // [{ id, kind: 'moto'|'carro', name }]
  activeVehicle: 0,    // id do veículo cujos dados estão nos campos acima
  garage: {},          // dados dos outros veículos (vehicles.js)
  legal: null,         // aceite dos termos: { version, acceptedAt, age, history } (legal.js)
  folder: null
};
const TRANSIENT_KEYS = ['user', 'folder'];
const COLLECTIONS = ['fuel', 'maintenance', 'maintenanceItems', 'expenses', 'documents', 'fines', 'goals', 'epis', 'kmLog', 'stations', 'rides', 'shops', 'checklist', 'checklistLog'];
const KMLOG_MAX = 2000; // leituras de km guardadas (cada viagem gravada gera uma)
const LEGACY_KEYS = ['trips', 'workSessions', 'clients', 'privateTrips', 'meiDas', 'communityPosts', 'health', 'vacation', 'calcApp'];

/* Itens de manutenção. Intervalos de referência para motos de baixa/média cilindrada:
   confira o manual da sua moto e ajuste no ✏️. "active: false" = começa desativado
   (só existe em alguns modelos, ex.: scooters ou motor refrigerado a água). */
const DEFAULT_ITEMS = [
  // Motor
  { id: 1, name: 'Troca de Óleo', icon: '🛢️', category: 'motor', kmInterval: 3000, dayInterval: 180, avgCost: 60 },
  { id: 9, name: 'Filtro de Óleo', icon: '🧴', category: 'motor', kmInterval: 6000, dayInterval: 365, avgCost: 35 },
  { id: 7, name: 'Filtro de Ar', icon: '🌬️', category: 'motor', kmInterval: 6000, dayInterval: 365, avgCost: 40 },
  { id: 10, name: 'Filtro de Combustível', icon: '⛽', category: 'motor', kmInterval: 10000, dayInterval: 730, avgCost: 40 },
  { id: 11, name: 'Regulagem de Válvulas', icon: '🔩', category: 'motor', kmInterval: 12000, dayInterval: 0, avgCost: 90 },
  { id: 12, name: 'Limpeza de Bicos / Carburador', icon: '💨', category: 'motor', kmInterval: 10000, dayInterval: 365, avgCost: 100 },
  { id: 13, name: 'Cabo do Acelerador', icon: '🪢', category: 'motor', kmInterval: 12000, dayInterval: 730, avgCost: 35 },
  { id: 14, name: 'Líquido de Arrefecimento', icon: '🌡️', category: 'motor', kmInterval: 0, dayInterval: 730, avgCost: 60, active: false },
  // Transmissão
  { id: 3, name: 'Relação', icon: '⛓️', category: 'transmissao', kmInterval: 12000, dayInterval: 0, avgCost: 180 },
  { id: 15, name: 'Lubrificação da Corrente', icon: '🫗', category: 'transmissao', kmInterval: 500, dayInterval: 15, avgCost: 0 },
  { id: 16, name: 'Ajuste da Corrente', icon: '🔧', category: 'transmissao', kmInterval: 1000, dayInterval: 30, avgCost: 0 },
  { id: 17, name: 'Embreagem (discos)', icon: '⚙️', category: 'transmissao', kmInterval: 20000, dayInterval: 0, avgCost: 150 },
  { id: 18, name: 'Cabo de Embreagem', icon: '🪢', category: 'transmissao', kmInterval: 10000, dayInterval: 730, avgCost: 30 },
  { id: 19, name: 'Correia CVT (scooter)', icon: '🔁', category: 'transmissao', kmInterval: 20000, dayInterval: 0, avgCost: 200, active: false },
  { id: 20, name: 'Roletes do Variador (scooter)', icon: '⚪', category: 'transmissao', kmInterval: 15000, dayInterval: 0, avgCost: 60, active: false },
  // Freios
  { id: 4, name: 'Freios', icon: '🛑', category: 'freios', kmInterval: 8000, dayInterval: 365, avgCost: 80 },
  { id: 21, name: 'Fluido de Freio', icon: '💧', category: 'freios', kmInterval: 0, dayInterval: 730, avgCost: 40 },
  { id: 22, name: 'Lona / Sapata Traseira', icon: '🥁', category: 'freios', kmInterval: 12000, dayInterval: 0, avgCost: 45 },
  { id: 23, name: 'Disco de Freio', icon: '💿', category: 'freios', kmInterval: 30000, dayInterval: 0, avgCost: 180 },
  // Rodagem
  { id: 2, name: 'Pneus', icon: '🛞', category: 'rodagem', kmInterval: 15000, dayInterval: 1095, avgCost: 350 },
  { id: 24, name: 'Calibragem dos Pneus', icon: '🎈', category: 'rodagem', kmInterval: 0, dayInterval: 15, avgCost: 0 },
  { id: 25, name: 'Rolamentos das Rodas', icon: '🧿', category: 'rodagem', kmInterval: 20000, dayInterval: 0, avgCost: 80 },
  { id: 26, name: 'Rolamentos da Caixa de Direção', icon: '🧭', category: 'rodagem', kmInterval: 20000, dayInterval: 0, avgCost: 100 },
  // Suspensão
  { id: 27, name: 'Óleo da Suspensão Dianteira', icon: '🛢️', category: 'suspensao', kmInterval: 10000, dayInterval: 730, avgCost: 90 },
  { id: 28, name: 'Retentores da Bengala', icon: '⭕', category: 'suspensao', kmInterval: 20000, dayInterval: 0, avgCost: 80 },
  { id: 29, name: 'Amortecedor Traseiro', icon: '🌀', category: 'suspensao', kmInterval: 30000, dayInterval: 0, avgCost: 250 },
  // Elétrica
  { id: 5, name: 'Bateria', icon: '🔋', category: 'eletrica', kmInterval: 0, dayInterval: 730, avgCost: 220 },
  { id: 8, name: 'Vela de Ignição', icon: '⚡', category: 'eletrica', kmInterval: 10000, dayInterval: 0, avgCost: 30 },
  { id: 30, name: 'Lâmpadas e Setas', icon: '💡', category: 'eletrica', kmInterval: 0, dayInterval: 365, avgCost: 20 },
  // Geral
  { id: 6, name: 'Revisão Geral', icon: '🧰', category: 'geral', kmInterval: 6000, dayInterval: 365, avgCost: 250 },
  { id: 31, name: 'Lubrificação de Cabos e Articulações', icon: '🧪', category: 'geral', kmInterval: 3000, dayInterval: 90, avgCost: 0 },
  { id: 32, name: 'Reaperto Geral de Parafusos', icon: '🪛', category: 'geral', kmInterval: 3000, dayInterval: 180, avgCost: 0 },
  // Limpeza
  { id: 33, name: 'Lavagem', icon: '🧽', category: 'limpeza', kmInterval: 0, dayInterval: 15, avgCost: 25 },
  { id: 34, name: 'Polimento / Cera', icon: '✨', category: 'limpeza', kmInterval: 0, dayInterval: 90, avgCost: 60 }
];
const MAINT_CATS = {
  motor: { name: 'Motor', icon: '🔴', color: '#ef4444' },
  transmissao: { name: 'Transmissão', icon: '🟠', color: '#f97316' },
  freios: { name: 'Freios', icon: '🟣', color: '#a855f7' },
  rodagem: { name: 'Rodagem', icon: '🟡', color: '#f59e0b' },
  suspensao: { name: 'Suspensão', icon: '🟤', color: '#92400e' },
  eletrica: { name: 'Elétrica', icon: '🔵', color: '#3b82f6' },
  geral: { name: 'Geral', icon: '🟢', color: '#10b981' },
  limpeza: { name: 'Limpeza', icon: '⚪', color: '#06b6d4' }
};
const ITEM_ICONS = ['🔧', '🛢️', '🧴', '🌬️', '⛽', '🔩', '💨', '🪢', '🌡️', '⛓️', '🫗', '⚙️', '🔁', '⚪', '🛑', '💧', '🥁', '💿', '🛞', '🎈', '🧿', '🧭', '⭕', '🌀', '🔋', '⚡', '💡', '🧰', '🧪', '🪛', '🧽', '✨'];
const isActive = item => item.active !== false;

const CHECKLIST_ITEMS = [
  '🛞 Pneus calibrados e sem cortes', '🛑 Freios dianteiro e traseiro', '💡 Farol, lanterna e setas',
  '🔊 Buzina', '🪞 Retrovisores ajustados', '⛓️ Corrente lubrificada e esticada',
  '🛢️ Nível de óleo', '💧 Sem vazamentos', '🪖 Capacete e equipamentos', '📄 Documento da moto (CRLV)'
];

const CAT_INFO = {
  fuel: { name: 'Combustível', icon: '⛽', color: '#f59e0b' },
  maint: { name: 'Manutenção', icon: '🔧', color: '#6366f1' },
  docs: { name: 'Docs e multas', icon: '📄', color: '#ef4444' },
  other: { name: 'Outras', icon: '🧾', color: '#10b981' }
};

const EXP_ICONS = { pecas: '⚙️', acessorios: '🎒', seguro: '🛡️', financiamento: '🏦', estacionamento: '🅿️', pedagio: '🛣️', lavagem: '🧽', outros: '📦', celular: '📱', alimentacao: '🍔', aluguel: '🏦', epi: '🦺' };
const EXP_NAMES = { pecas: 'Peças', acessorios: 'Acessórios', seguro: 'Seguro', financiamento: 'Financiamento', estacionamento: 'Estacionamento', pedagio: 'Pedágio', lavagem: 'Lavagem', outros: 'Outros', celular: 'Celular', alimentacao: 'Alimentação', aluguel: 'Aluguel/Prestação', epi: 'Equipamento' };
const DOC_ICONS = { ipva: '🚗', licenciamento: '📜', seguro: '🛡️', cnh: '🪪', documento: '📄' };
const FUEL_NAMES = { gasolina: 'Gasolina', aditivada: 'Aditivada', etanol: 'Etanol', diesel: 'Diesel' };
const EPI_ICONS = { helmet: '🪖', gloves: '🧤', jacket: '🧥', boots: '🥾', rain: '🌧️', vest: '🦺' };
const EPI_NAMES = { helmet: 'Capacete', gloves: 'Luvas', jacket: 'Jaqueta', boots: 'Botas', rain: 'Capa de Chuva', vest: 'Colete refletivo' };
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const ACHIEVEMENTS = [
  { id: 'first_fuel', name: 'Tanque Cheio', desc: '1º abastecimento', icon: '⛽', check: s => s.fuel.length >= 1 },
  { id: 'ten_fuel', name: 'Frequentador', desc: '10 abastecimentos', icon: '🏪', check: s => s.fuel.length >= 10 },
  { id: 'first_maint', name: 'Moto Cuidada', desc: '1ª manutenção', icon: '🔧', check: s => s.maintenance.length >= 1 },
  { id: 'all_ok', name: 'Tudo em Dia', desc: '3+ itens registrados, todos em dia', icon: '💯', check: s => { const st = s.maintenanceItems.filter(isActive).map(maintStatus).filter(x => x.last); return st.length >= 3 && st.every(x => x.status === 'ok'); } },
  { id: 'budget', name: 'Na Linha', desc: 'Fechar um mês dentro do orçamento', icon: '💰', check: () => monthWithinBudget() },
  { id: 'km_1000', name: 'Estradeiro', desc: '1.000 km registrados', icon: '🛣️', check: () => trackedKm() >= 1000 },
  { id: 'km_10000', name: 'Rei da Estrada', desc: '10.000 km registrados', icon: '👑', check: () => trackedKm() >= 10000 },
  { id: 'docs_paid', name: 'Documento em Dia', desc: 'Pagar um documento', icon: '📄', check: s => s.documents.some(d => d.paid) },
  { id: 'goal_setter', name: 'Planejador', desc: '1ª reserva', icon: '🎯', check: s => s.goals.length >= 1 },
  { id: 'goal_done', name: 'Reserva Completa', desc: 'Concluir uma reserva', icon: '🥇', check: s => s.goals.some(g => g.target > 0 && g.current >= g.target) },
  { id: 'safety', name: 'Seguro', desc: 'Checklist completo', icon: '🦺', check: s => (s.checklistLog || []).some(c => c.done >= c.total) },
  { id: 'equipped', name: 'Equipado', desc: 'Cadastrar um equipamento', icon: '🪖', check: s => s.epis.length >= 1 }
];

/* =====================================================
   UTILS
   ===================================================== */
const pad = n => String(n).padStart(2, '0');
const $ = id => document.getElementById(id);

function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function parseDate(s) {
  if (!s || typeof s !== 'string') return new Date(NaN);
  const [y, m, d] = s.split('T')[0].split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function addDays(dateStr, n) {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return todayStr(d);
}
function addMonths(dateStr, n) {
  const d = parseDate(dateStr);
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  return todayStr(d);
}
function daysBetween(a, b) { // b - a, em dias
  return Math.round((parseDate(b) - parseDate(a)) / 86400000);
}
function monthKey(dateStr) { return (dateStr || '').slice(0, 7); }
function monthLabel(key) { return MONTHS[parseInt(key.slice(5, 7), 10) - 1] + '/' + key.slice(2, 4); }
function fmtDate(s) {
  const d = parseDate(s);
  return isNaN(d) ? (s || '') : d.toLocaleDateString('pt-BR');
}
function fmt(v) {
  const n = Number(v) || 0;
  const neg = n < 0;
  const s = Math.abs(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '- ' : '') + 'R$ ' + s;
}
function fmtShort(v) {
  if (Math.abs(v) >= 1000) return 'R$' + (v / 1000).toFixed(1).replace('.', ',') + 'k';
  return 'R$' + Math.round(v);
}
function fmtNum(v, dec = 1) {
  return (Number(v) || 0).toFixed(dec).replace('.', ',');
}
function fmtKm(v) {
  return Math.round(Number(v) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
let lastUid = 0;
function uid() { // único mesmo quando chamado várias vezes no mesmo milissegundo
  let id = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  if (id <= lastUid) id = lastUid + 1;
  lastUid = id;
  return id;
}
function num(id) { return parseFloat(($(id) || {}).value) || 0; }
function sum(arr, f) { return arr.reduce((s, x) => s + (Number(f ? f(x) : x) || 0), 0); }
function sortByDateDesc(arr) {
  return arr.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || ((b.km || 0) - (a.km || 0)) || (b.id - a.id));
}

function vibrate(pattern) {
  try {
    if (IS_ANDROID && window.AndroidBridge.vibrate) {
      window.AndroidBridge.vibrate(Array.isArray(pattern) ? pattern.join(',') : String(pattern));
    } else if (navigator.vibrate) navigator.vibrate(pattern);
  } catch (e) {}
}

/* Períodos: retorna [início, fim] em AAAA-MM-DD */
function periodRange(p) {
  const today = todayStr();
  if (p === 'month') return [today.slice(0, 8) + '01', today];
  if (p === '3months') return [addMonths(today.slice(0, 8) + '01', -2), today];
  if (p === 'year') return [today.slice(0, 4) + '-01-01', today];
  return ['0000-01-01', '9999-12-31'];
}
function inRange(dateStr, r) { return !!dateStr && dateStr >= r[0] && dateStr <= r[1]; }

/* =====================================================
   STORAGE
   ===================================================== */
function getStateData() {
  const data = {};
  Object.keys(APP).forEach(k => { if (!TRANSIENT_KEYS.includes(k)) data[k] = APP[k]; });
  return data;
}

let folderSaveTimer = null;
function persist() {
  if (window.__wiped) return; // dados apagados pelo usuário: não grava de novo
  try {
    localStorage.setItem('mg5_state', JSON.stringify(getStateData()));
  } catch (e) {
    console.warn('Erro ao salvar:', e);
    showToast('❌ Armazenamento cheio! Faça backup.', 'error');
  }
  if (APP.autoBackup && APP.folder) {
    clearTimeout(folderSaveTimer);
    folderSaveTimer = setTimeout(() => saveToFolder(true), 3000);
  }
}

/* Dados das versões antigas (corridas, MEI, jornada...) não são descartados:
   ficam guardados em mg5_legacy_v6 caso o usuário precise deles. */
function stashLegacy(data) {
  const legacy = {};
  LEGACY_KEYS.forEach(k => {
    const v = data[k];
    if (Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : false)) legacy[k] = v;
  });
  const food = (Array.isArray(data.maintenance) ? data.maintenance : []).filter(m => m && m.type === 'Alimentação');
  if (food.length) legacy.foodMaintenance = food;
  if (data.settings && (data.settings.fees || data.settings.dailyGoal)) {
    legacy.settings = { fees: data.settings.fees, dailyGoal: data.settings.dailyGoal, minPerKm: data.settings.minPerKm, dasValue: data.settings.dasValue, meiLimit: data.settings.meiLimit, maintCost: data.settings.maintCost, deprecCost: data.settings.deprecCost };
  }
  if (!Object.keys(legacy).length) return 0;
  try {
    const prev = JSON.parse(localStorage.getItem('mg5_legacy_v6') || 'null');
    if (!prev || (legacy.trips || []).length >= ((prev.trips || []).length)) {
      localStorage.setItem('mg5_legacy_v6', JSON.stringify({ savedAt: new Date().toISOString(), ...legacy }));
    }
  } catch (e) {}
  return (legacy.trips || []).length;
}

function applyData(data) {
  stashLegacy(data);
  Object.keys(data).forEach(k => {
    if (k in APP && !TRANSIENT_KEYS.includes(k)) APP[k] = data[k];
  });
  if (!data.schema || data.schema < SCHEMA) APP.schema = data.schema || 6;
  normalizeState();
}

function normalizeState() {
  normalizeVehicles();
  COLLECTIONS.forEach(k => { if (!Array.isArray(APP[k])) APP[k] = []; });
  const s = Object.assign({}, DEFAULT_SETTINGS, APP.settings || {});
  APP.settings = {};
  Object.keys(DEFAULT_SETTINGS).forEach(k => { APP.settings[k] = s[k]; });
  ['fuelPrice', 'consumption', 'currentKm', 'monthlyBudget', 'tank', 'cc'].forEach(k => { APP.settings[k] = +APP.settings[k] || 0; });
  APP.settings.workMinSpeed = Math.max(3, Math.min(60, +APP.settings.workMinSpeed || DEFAULT_SETTINGS.workMinSpeed));
  if (!APP.settings.consumption) APP.settings.consumption = DEFAULT_SETTINGS.consumption;
  if (!['month', '3months', 'year', 'all'].includes(APP.dashPeriod)) APP.dashPeriod = 'month';

  const from = APP.schema || 0;
  // Migração da v6 (app de corridas) para a v7 (manutenção e gastos)
  if (from < 7) {
    APP.maintenanceItems = APP.maintenanceItems.filter(i => i && i.type !== 'daily' && i.category !== 'fixas');
    APP.maintenance = APP.maintenance.filter(m => m && m.type !== 'Alimentação');
  }
  // v7.1: só acrescenta os novos itens padrão (não altera nem remove os do usuário)
  if (from < 8 && APP.maintenanceItems.length && !isCar()) {
    addMissingDefaultItems();
    const rel = APP.maintenanceItems.find(i => i.name === 'Relação' && i.category === 'rodagem');
    if (rel) rel.category = 'transmissao';
  }
  APP.schema = SCHEMA;
  if (!APP.maintenanceItems.length) APP.maintenanceItems = defaultItemsFor(vehicleKind());
  APP.maintenanceItems.forEach(i => { if (!MAINT_CATS[i.category]) i.category = 'geral'; });
  linkFuelStations();

  APP.fuel.forEach(f => { f.value = +f.value || 0; f.liters = +f.liters || 0; f.km = +f.km || 0; if (f.full === undefined) f.full = true; });
  APP.maintenance.forEach(m => { m.value = +m.value || 0; m.km = +m.km || 0; });
  APP.expenses.forEach(e => { e.value = +e.value || 0; });
  [...APP.documents, ...APP.fines].forEach(d => { d.value = +d.value || 0; if (d.paid && !d.paidDate) d.paidDate = d.dueDate || todayStr(); });
  APP.epis.forEach(e => { e.value = +e.value || 0; });
  APP.kmLog.forEach(k => { k.km = +k.km || 0; });
  APP.rides = APP.rides.filter(r => r && r.start > 0 && typeof r.route === 'string').map(r => ({
    ...r, dist: +r.dist || 0, duration: +r.duration || 0, moving: +r.moving || 0, maxSpd: +r.maxSpd || 0, cost: +r.cost || 0,
    date: r.date || todayStr(new Date(r.start)), end: r.end || r.start, purpose: r.purpose || 'pessoal', name: r.name || ''
  }));
  APP.goals.forEach(g => { g.current = +g.current || 0; g.target = +g.target || 0; });
  APP.settings.currentKm = Math.max(APP.settings.currentKm || 0, ...odometerReadings().map(r => r.km));
  resetDailyCounters();
}

function addMissingDefaultItems() {
  let added = 0;
  DEFAULT_ITEMS.forEach(d => {
    if (!APP.maintenanceItems.some(i => i.name.toLowerCase() === d.name.toLowerCase())) {
      APP.maintenanceItems.push({ ...d, id: uid() + d.id });
      added++;
    }
  });
  // mantém a ordem por categoria
  const order = Object.keys(MAINT_CATS);
  APP.maintenanceItems.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  return added;
}

function resetDailyCounters() {
  const today = todayStr();
  if (APP.checklistDate !== today) { APP.checklist = []; APP.checklistDate = today; }
}

function loadFromStorage() {
  try {
    const saved = localStorage.getItem('mg5_state');
    if (saved) applyData(JSON.parse(saved));
  } catch (e) {
    console.warn('Erro ao carregar:', e);
  }
  normalizeState();
  migrateLegacyCredentials();
  try {
    const user = localStorage.getItem('mg5_user');
    if (user) {
      APP.user = JSON.parse(user);
      showApp();
      lockApp(); // impressão digital ligada: pede a digital antes de mostrar os dados
    }
  } catch (e) {}
  applyTheme(APP.theme, false);
  if (APP.oneHandMode) document.body.classList.add('one-hand');
}

/* =====================================================
   ODÔMETRO E CUSTOS (núcleo do app)
   ===================================================== */
function odometerReadings() {
  const r = [];
  APP.fuel.forEach(f => { if (f.km > 0 && f.date) r.push({ date: f.date, km: f.km }); });
  APP.maintenance.forEach(m => { if (m.km > 0 && m.date) r.push({ date: m.date, km: m.km }); });
  APP.kmLog.forEach(k => { if (k.km > 0 && k.date) r.push({ date: k.date, km: k.km }); });
  return r.sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
}

/* km rodados no intervalo: última leitura até o fim menos a leitura base (antes do início) */
function kmInRange(range) {
  const r = odometerReadings();
  if (r.length < 2) return 0;
  const before = r.filter(x => x.date < range[0]);
  const inside = r.filter(x => inRange(x.date, range));
  if (!inside.length) return 0;
  const base = before.length ? Math.max(...before.map(x => x.km)) : Math.min(...inside.map(x => x.km));
  const end = Math.max(...inside.map(x => x.km));
  return Math.max(0, end - base);
}

function trackedKm() {
  const r = odometerReadings();
  if (r.length < 2) return 0;
  return Math.max(...r.map(x => x.km)) - Math.min(...r.map(x => x.km));
}

/* Média de km por dia (últimos 180 dias de leituras; mínimo 7 dias de intervalo) */
function kmPerDay() {
  const r = odometerReadings();
  if (r.length < 2) return 0;
  const last = r[r.length - 1];
  const from = addDays(last.date, -180);
  const win = r.filter(x => x.date >= from);
  const first = win.length >= 2 ? win[0] : r[0];
  const days = daysBetween(first.date, last.date);
  if (days < 7 || last.km <= first.km) return 0;
  return (last.km - first.km) / days;
}

/* Consumo real pelo método tanque cheio → tanque cheio (com alternativa simples) */
function realConsumption() {
  const list = APP.fuel.filter(f => f.km > 0).sort((a, b) => a.km - b.km || (a.date || '').localeCompare(b.date || ''));
  if (list.length < 2) return 0;
  let km = 0, liters = 0, lastFull = null, acc = 0;
  list.forEach(f => {
    if (lastFull) acc += f.liters;
    if (f.full) {
      if (lastFull && f.km > lastFull.km) { km += f.km - lastFull.km; liters += acc; }
      lastFull = f; acc = 0;
    }
  });
  if (km > 0 && liters > 0) return km / liters;
  const tKm = list[list.length - 1].km - list[0].km;
  const tL = sum(list.slice(1), f => f.liters);
  return tKm > 0 && tL > 0 ? tKm / tL : 0;
}

function currentConsumption() { return realConsumption() || APP.settings.consumption || 0; }

/* Lista unificada de todos os gastos */
function allCosts() {
  const out = [];
  APP.fuel.forEach(f => out.push({ id: f.id, src: 'fuel', cat: 'fuel', date: f.date, value: f.value, icon: '⛽', label: `Abastecimento • ${fmtNum(f.liters, 2)} L`, sub: [FUEL_NAMES[f.fuelType] || '', f.station || '', f.km ? fmtKm(f.km) + ' km' : ''].filter(Boolean).join(' • ') }));
  APP.maintenance.forEach(m => {
    const item = APP.maintenanceItems.find(i => i.name === m.type);
    out.push({ id: m.id, src: 'maintenance', cat: 'maint', date: m.date, value: m.value, icon: item ? item.icon : '🔧', label: m.type, sub: [m.km ? fmtKm(m.km) + ' km' : '', m.place || '', m.notes || ''].filter(Boolean).join(' • '), photos: m.photos });
  });
  APP.expenses.forEach(e => out.push({ id: e.id, src: 'expenses', cat: 'other', date: e.date, value: e.value, icon: EXP_ICONS[e.category] || '🧾', label: e.desc, sub: EXP_NAMES[e.category] || e.category || '', photos: e.photos }));
  APP.documents.filter(d => d.paid).forEach(d => out.push({ id: d.id, src: 'documents', cat: 'docs', date: d.paidDate || d.dueDate, value: d.value, icon: DOC_ICONS[d.type] || '📄', label: d.desc, sub: 'Documento pago' }));
  APP.fines.filter(d => d.paid).forEach(d => out.push({ id: d.id, src: 'fines', cat: 'docs', date: d.paidDate || d.dueDate, value: d.value, icon: '🚨', label: d.desc, sub: 'Multa paga' }));
  APP.epis.filter(e => e.value > 0).forEach(e => out.push({ id: e.id, src: 'epis', cat: 'other', date: e.date, value: e.value, icon: EPI_ICONS[e.type] || '🦺', label: EPI_NAMES[e.type] || 'Equipamento', sub: 'Equipamento' }));
  return out.filter(c => c.date).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}

function costsByCat(costs) {
  const t = { fuel: 0, maint: 0, docs: 0, other: 0 };
  costs.forEach(c => { t[c.cat] += c.value; });
  return t;
}

function monthTotals(costs) {
  const m = {};
  costs.forEach(c => { const k = monthKey(c.date); m[k] = (m[k] || 0) + c.value; });
  return m;
}

function monthWithinBudget() {
  const b = APP.settings.monthlyBudget;
  if (!b) return false;
  const cur = monthKey(todayStr());
  const totals = monthTotals(allCosts());
  return Object.entries(totals).some(([k, v]) => k < cur && v > 0 && v <= b);
}

/* Custo de desgaste por km (manutenção + peças dos últimos 12 meses / km rodados) */
function wearCostPerKm() {
  const range = [addDays(todayStr(), -365), todayStr()];
  const km = kmInRange(range);
  if (km < 300) return 0;
  const costs = allCosts().filter(c => inRange(c.date, range) && (c.cat === 'maint' || (c.src === 'expenses' && c.sub === EXP_NAMES.pecas)));
  return sum(costs, c => c.value) / km;
}

/* =====================================================
   INIT
   ===================================================== */
document.addEventListener('DOMContentLoaded', () => {
  document.body.classList.toggle('is-android', IS_ANDROID);
  setupOrientation();
  fillItemForms();
  loadFromStorage();
  initDateInputs();
  updateCurrentDate();
  renderAll();
  checkCredentials();
  checkAutoNightMode();
  initOfflineDetection();
  setupServiceWorker();
  setupKeyboardShortcuts();
  setupResizeObserver();
  setupAutoSave();
  setupBackupUI();
  if (APP.user) handleHashRoute();
  window.addEventListener('hashchange', handleHashRoute);
  let lastDay = todayStr();
  setInterval(() => {
    if (todayStr() !== lastDay) { lastDay = todayStr(); resetDailyCounters(); updateCurrentDate(); renderAll(); }
  }, 60000);
});

function handleHashRoute() {
  const page = (location.hash || '').replace('#', '');
  if (page && PAGE_INFO[page] && APP.user) navigateTo(page);
}

function initDateInputs() {
  const today = todayStr();
  document.querySelectorAll('input[type="date"]').forEach(i => {
    if (!i.value && !i.dataset.noDefault) i.value = today;
  });
}

function updateCurrentDate() {
  const el = $('currentDate');
  if (el) el.textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function showApp() {
  $('authScreen').classList.add('hidden');
  $('app').classList.add('active');
  $('fab').classList.add('visible');
  const name = APP.user?.name || 'M';
  $('userName').textContent = name;
  $('drawerUserName').textContent = name;
  setTimeout(() => { renderAll(); maybeAutoBackup(); syncReminders(); initRides(); legalGate(); }, 0);
}

function renderAll() {
  resetDailyCounters();
  renderVehicleUI();
  updateDashboard();
  renderFuel();
  renderMaintenanceItems();
  renderMaintenanceHistory();
  renderReminders();
  renderStations();
  renderRides();
  renderExpenses();
  renderDocs();
  renderGoals();
  renderChecklist();
  renderEpis();
  renderAchievements();
  renderAnnual();
  renderHistory();
  loadSettingsForm();
  prefillCalculator();
  updateMotoInfo();
}

/* =====================================================
   AUTH (contas locais; senha guardada como hash SHA-256 com salt)
   ===================================================== */
function getAccounts() {
  try { return JSON.parse(localStorage.getItem('mg5_accounts')) || {}; } catch (e) { return {}; }
}
function saveAccounts(acc) { localStorage.setItem('mg5_accounts', JSON.stringify(acc)); }
function createAccount(name, email, password) {
  const acc = getAccounts();
  const salt = randomSalt();
  acc[email.toLowerCase()] = { name, email, salt, hash: hashPassword(password, salt), created: new Date().toISOString() };
  saveAccounts(acc);
  return acc[email.toLowerCase()];
}

function migrateLegacyCredentials() {
  // Versões antigas guardavam a senha em texto puro: converte para hash e apaga.
  try {
    const cred = localStorage.getItem('mg5_cred');
    if (cred) {
      const { email, password } = JSON.parse(cred);
      if (email && password && !getAccounts()[email.toLowerCase()]) {
        let name = email.split('@')[0];
        try { name = JSON.parse(localStorage.getItem('mg5_user'))?.name || name; } catch (e) {}
        createAccount(name, email, password);
      }
      if (email) localStorage.setItem('mg5_last_email', email);
      localStorage.removeItem('mg5_cred');
    }
  } catch (e) { localStorage.removeItem('mg5_cred'); }
}

function switchAuthTab(idx, el) {
  document.querySelectorAll('.auth-tab').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  $('loginForm').classList.toggle('hidden', idx !== 0);
  $('registerForm').classList.toggle('hidden', idx !== 1);
}

function loginAs(account, remember) {
  APP.user = { email: account.email, name: account.name };
  if (remember) {
    localStorage.setItem('mg5_user', JSON.stringify(APP.user));
    localStorage.setItem('mg5_last_email', account.email);
  } else {
    localStorage.removeItem('mg5_user');
  }
  showApp();
  handleHashRoute();
}

function handleLogin(e) {
  e.preventDefault();
  const email = $('loginEmail').value.trim();
  const password = $('loginPass').value;
  const remember = $('rememberMe').checked;
  const accounts = getAccounts();
  let account = accounts[email.toLowerCase()];
  if (!account) {
    // Primeiro acesso de quem usava uma versão antiga (sem contas): define a senha agora.
    let legacy = null;
    try { legacy = JSON.parse(localStorage.getItem('mg5_user')); } catch (err) {}
    const noAccounts = Object.keys(accounts).length === 0;
    if (noAccounts && (!legacy || (legacy.email || '').toLowerCase() === email.toLowerCase())) {
      if (password.length < 6) { showToast('Senha deve ter 6+ caracteres', 'error'); return; }
      account = createAccount(legacy?.name || email.split('@')[0], email, password);
      showToast('🔐 Senha definida para esta conta', 'success');
    } else {
      showToast('Conta não encontrada. Cadastre-se.', 'error');
      vibrate(200);
      return;
    }
  } else if (hashPassword(password, account.salt) !== account.hash) {
    showToast('Senha incorreta', 'error');
    vibrate(200);
    return;
  }
  $('loginPass').value = '';
  loginAs(account, remember);
  showToast('Bem-vindo, ' + account.name + '!', 'success');
  vibrate([50, 50, 50]);
}

function handleRegister(e) {
  e.preventDefault();
  const name = $('regName').value.trim();
  const email = $('regEmail').value.trim();
  const pass = $('regPass').value;
  const age = (document.querySelector('#registerForm input[name="regAge"]:checked') || {}).value;
  if (!$('regTerms').checked || !age) { showToast('Para criar a conta, aceite os termos e informe a sua idade', 'warning'); return; }
  if (pass.length < 6) { showToast('Senha deve ter 6+ caracteres', 'error'); return; }
  if (getAccounts()[email.toLowerCase()]) { showToast('E-mail já cadastrado. Faça login.', 'warning'); return; }
  const account = createAccount(name, email, pass);
  e.target.reset();
  loginAs(account, true);
  recordConsent(age, 'cadastro'); // registra quando e o que foi aceito
  showToast('Conta criada! Cadastre sua moto em Configurações.', 'success');
  vibrate([50, 50, 50]);
}

function checkCredentials() {
  updateBioLoginBtn();
  const email = localStorage.getItem('mg5_last_email');
  if (email) {
    $('credBox').classList.remove('hidden');
    $('credEmail').textContent = email;
    $('loginEmail').value = email;
  }
}

function forgetCredentials() {
  localStorage.removeItem('mg5_last_email');
  $('credBox').classList.add('hidden');
  $('loginEmail').value = '';
  $('loginPass').value = '';
  showToast('E-mail esquecido', 'warning');
}

function openResetPassword() {
  $('rpEmail').value = $('loginEmail').value;
  openModal('modalResetPass');
}

function resetPassword(e) {
  e.preventDefault();
  const email = $('rpEmail').value.trim();
  const p1 = $('rpPass').value, p2 = $('rpPass2').value;
  const acc = getAccounts();
  const account = acc[email.toLowerCase()];
  if (!account) { showToast('Conta não encontrada neste aparelho', 'error'); return; }
  if (p1.length < 6) { showToast('Senha deve ter 6+ caracteres', 'error'); return; }
  if (p1 !== p2) { showToast('As senhas não conferem', 'error'); return; }
  account.salt = randomSalt();
  account.hash = hashPassword(p1, account.salt);
  saveAccounts(acc);
  closeModal('modalResetPass');
  e.target.reset();
  $('loginEmail').value = email;
  showToast('🔐 Senha redefinida! Faça login.', 'success');
}

function handleLogout() {
  if (confirm('Deseja realmente sair?')) {
    persist();
    locWatch.stop();
    localStorage.removeItem('mg5_user');
    location.hash = '';
    location.reload();
  }
}

/* =====================================================
   NAVIGATION
   ===================================================== */
const PAGE_INFO = {
  dashboard: { title: 'Painel', sub: 'Visão geral' },
  fuel: { title: 'Combustível', sub: 'Abastecimentos' },
  maintenance: { title: 'Manutenção', sub: 'Revisões e trocas' },
  reminders: { title: 'Lembretes', sub: 'Quanto falta' },
  expert: { title: 'Especialista', sub: 'Cuidados da moto' },
  sos: { title: 'Socorro', sub: 'Tirar do prego' },
  stations: { title: 'Postos', sub: 'Preço e rendimento' },
  rides: { title: 'Viagens', sub: 'Mapa, rotas e GPS' },
  expenses: { title: 'Despesas', sub: 'Outros gastos' },
  docs: { title: 'Documentos', sub: 'IPVA e multas' },
  calculator: { title: 'Calculadoras', sub: 'Viagem e combustível' },
  goals: { title: 'Reservas', sub: 'Guardar dinheiro' },
  simulator: { title: 'Simulador', sub: 'Trocar de moto' },
  checklist: { title: 'Checklist', sub: 'Segurança' },
  epis: { title: 'Equipamentos', sub: 'Validade' },
  annual: { title: 'Resumo Anual', sub: 'Gastos do ano' },
  history: { title: 'Histórico', sub: 'Todos os gastos' },
  pdf: { title: 'PDF', sub: 'Relatório' },
  achievements: { title: 'Conquistas', sub: 'Progresso' },
  backup: { title: 'Backup', sub: 'Dados' },
  legal: { title: 'Termos e privacidade', sub: 'Seus direitos e seus dados' },
  shops: { title: 'Lojas de peças', sub: 'Comprar com segurança' },
  repairs: { title: 'Manual de reparos', sub: 'Faça você mesmo' },
  settings: { title: 'Configurações', sub: 'Moto e perfil' }
};

const PAGE_RENDERERS = {
  dashboard: updateDashboard,
  fuel: renderFuel,
  maintenance: () => { renderMaintenanceItems(); renderMaintenanceHistory(); },
  reminders: renderReminders,
  expert: renderExpert,
  sos: renderSos,
  shops: renderShops,
  legal: () => { legalTab = 'terms'; renderLegal(); },
  repairs: renderRepairs,
  stations: renderStations,
  rides: renderRides,
  expenses: renderExpenses,
  docs: renderDocs,
  calculator: () => { prefillCalculator(); calcTrip(); calcFlex(); },
  goals: renderGoals,
  checklist: renderChecklist,
  epis: renderEpis,
  annual: renderAnnual,
  history: renderHistory,
  achievements: renderAchievements,
  settings: loadSettingsForm,
  pdf: () => { if (!$('pdfStart').dataset.touched) setPdfPeriod('month'); }
};

let currentPage = 'dashboard';
function navigateTo(page, tabEl) {
  if (!PAGE_INFO[page]) page = 'dashboard';
  if (page !== 'sos' && typeof sosRec !== 'undefined' && sosRec.on) stopEngineAudio(); // microfone só na tela de Socorro
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const pageEl = $('page-' + page);
  if (pageEl) pageEl.classList.add('active');
  document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
  const tab = tabEl || document.querySelector(`.tab-item[data-page="${page}"]`);
  if (tab) tab.classList.add('active');
  document.querySelectorAll('.drawer-nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  const info = PAGE_INFO[page];
  $('headerTitle').textContent = info.title;
  $('headerSub').textContent = info.sub;
  $('mainEl').scrollTop = 0;
  $('fab').classList.toggle('fab-off', page === 'rides'); // não cobre os botões do mapa
  document.body.classList.toggle('on-map', page === 'rides'); // Viagens: mapa em tela cheia
  const renderer = PAGE_RENDERERS[page];
  if (renderer) setTimeout(renderer, 50);
  if ($('rideBar') && page === 'rides') $('rideBar').classList.add('hidden');
  else if (rideTimer) rideTick();
  syncLocWatch(); // GPS contínuo do mapa só na tela de Viagens
  if (typeof applyBigMap === 'function') applyBigMap();
  vibrate(20);
}

function toggleDrawer() {
  $('drawer').classList.toggle('active');
  $('drawerOverlay').classList.toggle('active');
}

function applyTheme(theme, save = true) {
  APP.theme = theme;
  if (theme === 'light') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
  const tt = $('themeText');
  if (tt) tt.textContent = theme === 'light' ? 'Modo Escuro' : theme === 'dark' ? 'Modo Noturno' : 'Modo Claro';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#6366f1' : theme === 'dark' ? '#151a28' : '#000000');
  if (IS_ANDROID && window.AndroidBridge.setTheme) {
    try { window.AndroidBridge.setTheme(theme); } catch (e) {}
  }
  if (save) persist();
}

function toggleTheme() {
  const themes = ['light', 'dark', 'night'];
  applyTheme(themes[(themes.indexOf(APP.theme) + 1) % themes.length]);
  setTimeout(redrawVisibleCharts, 100);
}

function redrawVisibleCharts() {
  if ($('page-dashboard').classList.contains('active')) renderMonthChart();
  if ($('page-maintenance').classList.contains('active') && !$('maintTab2').classList.contains('hidden')) renderMaintChart();
  if ($('page-annual').classList.contains('active')) renderAnnualChart();
}

function toggleOneHand() {
  APP.oneHandMode = !APP.oneHandMode;
  document.body.classList.toggle('one-hand', APP.oneHandMode);
  $('oneHandBtn').classList.toggle('active', APP.oneHandMode);
  showToast(APP.oneHandMode ? '🧤 Modo uma mão ativado' : 'Modo normal', 'success');
  vibrate([50, 50, 50]);
  persist();
}

function checkAutoNightMode() {
  if (!APP.autoNight) return;
  const hour = new Date().getHours();
  const isNight = hour >= 18 || hour < 6;
  if (isNight && APP.theme === 'light') {
    // aplica apenas visualmente, sem sobrescrever a preferência salva
    document.documentElement.setAttribute('data-theme', 'dark');
    if (IS_ANDROID && window.AndroidBridge.setTheme) { try { window.AndroidBridge.setTheme('dark'); } catch (e) {} }
    const banner = $('nightBanner');
    banner.style.display = 'block';
    setTimeout(() => banner.style.display = 'none', 3000);
  }
}

function initOfflineDetection() {
  if (IS_ANDROID) return; // o app funciona 100% offline
  const update = () => { $('offlineBanner').style.display = navigator.onLine ? 'none' : 'block'; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

function setupServiceWorker() {
  if (IS_ANDROID || location.protocol === 'file:' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 'n') { e.preventDefault(); openModal('modalQuickAdd'); }
    if (e.ctrlKey && e.key === 's') { e.preventDefault(); downloadJSON(); }
    if (e.key === 'Escape') handleAndroidBack();
  });
}

/* Botão "voltar" do Android: fecha modal/menu, depois volta ao Painel, depois sai */
function handleAndroidBack() {
  const openModals = document.querySelectorAll('.modal-overlay.active');
  if (openModals.length) { openModals[openModals.length - 1].classList.remove('active'); return true; }
  if (lockActive()) return askExit() || true; // bloqueado pela digital: voltar só pergunta se quer sair
  if ($('drawer').classList.contains('active')) { toggleDrawer(); return true; }
  if ($('tmResults') && !$('tmResults').classList.contains('hidden')) { closeResults(); return true; }
  if (currentPage === 'rides') {
    if ($('gmLayers') && !$('gmLayers').classList.contains('hidden')) { closeLayerMenu(); return true; }
    if ($('gmSheet') && $('gmSheet').dataset.state === 'full') { setSheet('peek'); return true; }
    if (tm.tap) { clearTap(); return true; }
    if (document.body.classList.contains('map-full')) { toggleBigMap(); return true; }
    if (tm.rideView) { closeRideView(); return true; }
    // rota pesquisada e viagem não iniciada: voltar cancela a rota (navegando, só pelo ✕)
    if (tm.plan && !tripRecorder().status().active) { cancelRoute(); return true; }
  }
  if (!APP.user) return askExit();
  if (currentPage !== 'dashboard') { navigateTo('dashboard'); return true; }
  return askExit(); // no Painel: pergunta se deseja sair do app
}
window.handleAndroidBack = handleAndroidBack;
window.APP = APP;

function setupResizeObserver() {
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redrawVisibleCharts, 200);
  });
}

function setupAutoSave() {
  setInterval(() => { if (APP.user) persist(); }, 30000);
  window.addEventListener('beforeunload', () => { if (APP.user) persist(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && APP.user) persist();
    if (!document.hidden && APP.user) initRides(); // voltou ao app: atualiza a viagem em gravação
    if (typeof syncLocWatch === 'function') syncLocWatch();
  });
}

/* =====================================================
   MOTO / ODÔMETRO
   ===================================================== */
function updateMotoInfo() {
  const s = APP.settings;
  const v = activeVehicle(), icon = vehInfo().icon, name = vehicleLabel(v);
  if ($('dMotoName')) $('dMotoName').textContent = icon + ' ' + name;
  if ($('dMotoPlate')) $('dMotoPlate').textContent = [s.plate, s.year].filter(Boolean).join(' • ') || 'Toque em Configurações para cadastrar';
  if ($('dOdometer')) $('dOdometer').textContent = fmtKm(s.currentKm);
  if ($('drawerMoto')) $('drawerMoto').textContent = icon + ' ' + name + (s.plate ? ' • ' + s.plate : '');
}

function bumpKm(km) {
  if (km > (APP.settings.currentKm || 0)) APP.settings.currentKm = km;
}

function openUpdateKm() {
  $('ukKm').value = APP.settings.currentKm || '';
  $('ukDate').value = todayStr();
  openModal('modalUpdateKm');
  setTimeout(() => { $('ukKm').focus(); $('ukKm').select(); }, 200);
}

function saveKmReading(e) {
  e.preventDefault();
  const km = num('ukKm');
  if (km <= 0) { showToast('Informe o km do painel', 'error'); return; }
  if (km < (APP.settings.currentKm || 0) && !confirm(`O km informado (${fmtKm(km)}) é menor que o atual (${fmtKm(APP.settings.currentKm)}). Corrigir o odômetro mesmo assim?`)) return;
  const date = $('ukDate').value || todayStr();
  APP.kmLog.push({ id: uid(), date, km });
  APP.kmLog = APP.kmLog.slice(-KMLOG_MAX);
  if (km < APP.settings.currentKm) APP.settings.currentKm = km; else bumpKm(km);
  persist();
  closeModal('modalUpdateKm');
  afterDataChange();
  showToast('📏 Odômetro: ' + fmtKm(km) + ' km', 'success');
  vibrate([50, 50, 50]);
}

/* =====================================================
   PAINEL
   ===================================================== */
function setDashPeriod(p) {
  APP.dashPeriod = p;
  updateDashboard();
  persist();
}

function updateDashboard() {
  if (!$('dTotal')) return;
  updateMotoInfo();
  renderVehiclesCard();
  renderExpertMini();
  renderRefuel();
  const p = APP.dashPeriod || 'month';
  document.querySelectorAll('#dashPeriodTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.p === p));
  const range = periodRange(p);
  const all = allCosts();
  const costs = all.filter(c => inRange(c.date, range));
  const cat = costsByCat(costs);
  const total = cat.fuel + cat.maint + cat.docs + cat.other;
  const km = kmInRange(range);
  const fuels = APP.fuel.filter(f => inRange(f.date, range));
  const liters = sum(fuels, f => f.liters);
  const nMaint = APP.maintenance.filter(m => inRange(m.date, range)).length;
  const subs = { month: 'Neste mês', '3months': 'Últimos 3 meses', year: 'Neste ano', all: 'Desde o início' };
  $('dTotal').textContent = fmt(total);
  $('dTotalSub').textContent = subs[p] + ' • ' + costs.length + ' lançamento(s)';
  $('dKm').textContent = fmtKm(km);
  $('dCostKm').textContent = km > 0 && total > 0 ? fmt(total / km) : '—';
  $('dFuel').textContent = fmt(cat.fuel);
  $('dFuelSub').textContent = fmtNum(liters) + ' L';
  $('dMaint').textContent = fmt(cat.maint);
  $('dMaintSub').textContent = nMaint + (nMaint === 1 ? ' serviço' : ' serviços');
  $('dDocs').textContent = fmt(cat.docs);
  $('dOther').textContent = fmt(cat.other);
  const cons = realConsumption();
  $('dCons').textContent = cons ? fmtNum(cons) + ' km/L' : '—';
  $('dFuelPrice').textContent = liters > 0 ? fmt(cat.fuel / liters) : '—';
  renderBudget(all);
  renderDashAlerts();
  renderNextMaint();
  renderRecentCosts(all);
  setTimeout(renderMonthChart, 30);
}

function renderBudget(all) {
  const today = todayStr();
  const spent = sum(all.filter(c => monthKey(c.date) === monthKey(today)), c => c.value);
  const budget = APP.settings.monthlyBudget || 0;
  const d = parseDate(today);
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const projection = spent / d.getDate() * daysInMonth;
  const pct = budget > 0 ? Math.min(100, spent / budget * 100) : 0;
  $('dBudgetValue').textContent = budget > 0 ? `${fmt(spent)} / ${fmt(budget)}` : fmt(spent);
  const bar = $('dBudgetBar');
  bar.style.width = (budget > 0 ? pct : 0) + '%';
  bar.style.background = spent > budget && budget > 0 ? 'linear-gradient(90deg,var(--c-danger),#dc2626)' : pct >= 80 ? 'linear-gradient(90deg,var(--c-warning),#d97706)' : '';
  let txt;
  if (budget <= 0) txt = 'Defina um limite mensal em Configurações para acompanhar o orçamento.';
  else if (spent > budget) txt = `⚠️ Orçamento estourado em ${fmt(spent - budget)}`;
  else txt = `Restam ${fmt(budget - spent)} • ${pct.toFixed(0)}% usado`;
  if (spent > 0 && d.getDate() >= 5 && d.getDate() < daysInMonth) txt += ` • Projeção do mês: ${fmt(projection)}`;
  $('dBudgetText').textContent = txt;
}

function getAlerts() {
  const alerts = [];
  const today = todayStr();
  APP.maintenanceItems.forEach(item => {
    const st = maintStatus(item);
    if (st.status === 'danger') alerts.push({ level: 'danger', icon: item.icon, text: `${item.name}: ${st.detail || 'manutenção vencida'}`, page: 'maintenance' });
    else if (st.status === 'warning' && st.last) alerts.push({ level: 'warning', icon: item.icon, text: `${item.name}: ${st.detail}`, page: 'maintenance' });
  });
  [...APP.documents.map(d => ({ ...d, kind: 'Documento' })), ...APP.fines.map(f => ({ ...f, kind: 'Multa' }))].forEach(d => {
    if (d.paid || !d.dueDate) return;
    const left = daysBetween(today, d.dueDate);
    if (left < 0) alerts.push({ level: 'danger', icon: d.kind === 'Multa' ? '🚨' : '📄', text: `${d.kind} vencido(a): ${d.desc}`, page: 'docs' });
    else if (left <= 15) alerts.push({ level: 'warning', icon: d.kind === 'Multa' ? '🚨' : '📄', text: `${d.kind} vence ${left === 0 ? 'hoje' : 'em ' + left + ' dia(s)'}: ${d.desc}`, page: 'docs' });
  });
  APP.epis.forEach(ep => {
    const left = epiMonthsLeft(ep);
    if (left <= 0) alerts.push({ level: 'danger', icon: '🦺', text: `Equipamento vencido: ${EPI_NAMES[ep.type] || ep.type}`, page: 'epis' });
    else if (left <= 1) alerts.push({ level: 'warning', icon: '🦺', text: `${EPI_NAMES[ep.type] || ep.type} vence em breve`, page: 'epis' });
  });
  const budget = APP.settings.monthlyBudget;
  if (budget > 0) {
    const spent = sum(allCosts().filter(c => monthKey(c.date) === monthKey(today)), c => c.value);
    if (spent > budget) alerts.push({ level: 'danger', icon: '💰', text: `Orçamento do mês estourado (${fmt(spent)})`, page: 'history' });
  }
  const rf = nextRefuel();
  if (rf.level === 'danger') alerts.push({ level: 'danger', icon: '⛽', text: `Combustível na reserva: ~${fmtKm(rf.remain)} km de autonomia`, page: 'fuel' });
  else if (rf.level === 'warning') alerts.push({ level: 'warning', icon: '⛽', text: `Abasteça em breve: ~${fmtKm(rf.kmToFill)} km até a reserva`, page: 'fuel' });
  const lastReading = odometerReadings().pop();
  if (APP.fuel.length + APP.maintenance.length > 0 && (!lastReading || daysBetween(lastReading.date, today) > 30)) {
    alerts.push({ level: 'info', icon: '📏', text: 'Atualize o km da moto para melhorar as previsões', action: 'openUpdateKm()' });
  }
  return alerts;
}

function renderDashAlerts() {
  const c = $('dashAlerts');
  if (!c) return;
  const alerts = getAlerts();
  if (!alerts.length) { c.innerHTML = ''; c.classList.add('hidden'); return; }
  c.classList.remove('hidden');
  const order = { danger: 0, warning: 1, info: 2 };
  alerts.sort((a, b) => order[a.level] - order[b.level]);
  c.innerHTML = `<div class="card-header"><h3 class="card-title">🔔 Alertas</h3><span class="badge badge-${alerts.some(a => a.level === 'danger') ? 'danger' : 'warning'}">${alerts.length}</span></div>
    <div class="list">${alerts.slice(0, 6).map(a => `
      <button class="alert-item alert-${a.level}" onclick="${a.action || `navigateTo('${a.page}')`}">
        <span class="alert-icon">${a.icon}</span><span class="alert-text">${escapeHtml(a.text)}</span><span>›</span>
      </button>`).join('')}
    ${alerts.length > 6 ? `<div class="list-item-subtitle text-center">+${alerts.length - 6} alerta(s)</div>` : ''}</div>`;
}

function renderMonthChart() {
  const canvas = $('monthChart');
  if (!canvas || !canvas.offsetParent) return;
  const ctx = prepCanvas(canvas);
  const totals = monthTotals(allCosts());
  const labels = [], vals = [];
  const first = todayStr().slice(0, 8) + '01';
  for (let i = 5; i >= 0; i--) {
    const k = monthKey(addMonths(first, -i));
    labels.push(MONTHS[parseInt(k.slice(5, 7), 10) - 1]);
    vals.push(totals[k] || 0);
  }
  if (vals.every(v => v === 0)) { drawEmpty(ctx, canvas, 'Registre gastos para ver o gráfico'); return; }
  drawBars(ctx, canvas, labels, vals, ['#6366f1'], APP.settings.monthlyBudget, 'limite');
}

function renderNextMaint() {
  const c = $('nextMaint');
  if (!c) return;
  const order = { danger: 0, warning: 1, ok: 2, none: 3 };
  const list = APP.maintenanceItems.filter(isActive).map(i => ({ i, s: maintStatus(i) }))
    .sort((a, b) => order[a.s.status] - order[b.s.status] || (a.s.dueDate || '9999').localeCompare(b.s.dueDate || '9999'))
    .slice(0, 3);
  c.innerHTML = list.map(({ i, s }) => maintItemRow(i, s, true)).join('');
}

/* Registro sem fotos não guarda a lista vazia */
function tidyPhotos(r) { if (!r.photos || !r.photos.length) delete r.photos; return r; }

function costRow(c, opts = {}) {
  const editable = ['fuel', 'maintenance', 'expenses'].includes(c.src);
  const actions = opts.actions === false ? '' : `<div class="row-actions">
      ${editable ? `<button class="icon-btn" onclick="editCost('${c.src}',${c.id})" aria-label="Editar">✏️</button>` : ''}
      <button class="icon-btn" onclick="deleteRecord('${c.src}',${c.id})" aria-label="Excluir">🗑️</button>
    </div>`;
  return `
    <div class="list-item wrap">
      <div class="list-item-icon">${escapeHtml(c.icon)}</div>
      <div class="list-item-content">
        <div class="list-item-title">${escapeHtml(c.label)}</div>
        <div class="list-item-subtitle">${fmtDate(c.date)}${c.sub ? ' • ' + escapeHtml(c.sub) : ''}</div>
        ${photoChip(c)}
      </div>
      <div class="row-side">
        <div class="list-item-value" style="color:var(--c-danger)">${fmt(c.value)}</div>
        ${actions}
      </div>
    </div>`;
}

function renderRecentCosts(all) {
  const c = $('recentCosts');
  if (!c) return;
  const recent = (all || allCosts()).slice(0, 5);
  c.innerHTML = recent.length ? recent.map(x => costRow(x, { actions: false })).join('')
    : '<div class="empty-state"><div class="empty-state-icon">🧾</div><div class="empty-state-title">Nenhum gasto ainda</div><div class="empty-state-text">Toque em ➕ para registrar abastecimento, manutenção ou despesa</div></div>';
}

/* Exclusão / edição genérica */
const RECORD_LABELS = { fuel: 'abastecimento', maintenance: 'manutenção', expenses: 'despesa', documents: 'documento', fines: 'multa', epis: 'equipamento', goals: 'reserva', kmLog: 'leitura de km' };
function deleteRecord(collection, id) {
  if (!confirm(`Excluir ${RECORD_LABELS[collection] || 'registro'}?`)) return;
  APP[collection] = APP[collection].filter(x => x.id !== id);
  if (collection === 'fuel' && editingFuelId === id) cancelFuelEdit();
  persist();
  gcPhotos(); // fotos do registro excluído
  afterDataChange();
  showToast('🗑️ Excluído', 'warning');
  vibrate(50);
}

function editCost(src, id) {
  if (src === 'fuel') editFuel(id);
  else if (src === 'maintenance') openRegisterMaint(id);
  else if (src === 'expenses') openNewExpense(id);
}

function afterDataChange() {
  updateDashboard();
  renderFuel();
  renderMaintenanceItems();
  renderMaintenanceHistory();
  renderReminders();
  renderStations();
  renderRides();
  renderExpenses();
  renderDocs();
  renderEpis();
  renderGoals();
  renderAchievements();
  renderAnnual();
  renderHistory();
  loadSettingsForm();
  syncReminders();
  if ($('page-maintenance').classList.contains('active') && !$('maintTab2').classList.contains('hidden')) renderMaintChart();
}

/* =====================================================
   COMBUSTÍVEL
   ===================================================== */
let editingFuelId = null;

function updateFuelPreview() {
  const el = $('fuelPreview');
  const l = num('fuelLiters'), v = num('fuelValue');
  if (!l || !v) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const price = v / l;
  const last = sortByDateDesc(APP.fuel).find(f => f.id !== editingFuelId && f.liters);
  let txt = `Preço: <b>${fmt(price)}/L</b>`;
  if (last) {
    const diff = price - last.value / last.liters;
    if (Math.abs(diff) >= 0.01) txt += ` • ${diff > 0 ? '🔺' : '🔻'} ${fmt(Math.abs(diff))} vs. último`;
  }
  const cons = currentConsumption();
  if (cons) txt += ` • rende ~${fmtKm(l * cons)} km`;
  el.innerHTML = txt;
}

function registerFuel(e) {
  e.preventDefault();
  const liters = num('fuelLiters'), value = num('fuelValue'), km = num('fuelKm');
  if (liters <= 0 || value <= 0) { showToast('Informe litros e valor', 'error'); return; }
  const data = {
    liters, value, km,
    date: $('fuelDate').value || todayStr(),
    full: $('fuelFull').checked,
    fuelType: $('fuelType').value
  };
  const st = resolveStation($('fuelStation').value, fuelGeo);
  data.station = st ? st.name : '';
  data.stationId = st ? st.id : null;
  if (fuelGeo) { data.lat = +fuelGeo.lat.toFixed(6); data.lng = +fuelGeo.lng.toFixed(6); }
  const wasEditing = !!editingFuelId;
  if (editingFuelId) {
    const f = APP.fuel.find(x => x.id === editingFuelId);
    if (f) Object.assign(f, data);
  } else {
    APP.fuel.push({ id: uid(), ...data });
    APP.settings.fuelPrice = +(value / liters).toFixed(2);
  }
  bumpKm(km);
  persist();
  cancelFuelEdit();
  afterDataChange();
  showToast(wasEditing ? '✏️ Abastecimento atualizado' : '⛽ Registrado! ' + fmt(value / liters) + '/L', 'success');
  vibrate([50, 50, 50]);
}

function editFuel(id) {
  const f = APP.fuel.find(x => x.id === id);
  if (!f) return;
  navigateTo('fuel');
  editingFuelId = id;
  $('fuelLiters').value = f.liters;
  $('fuelValue').value = f.value;
  $('fuelKm').value = f.km || '';
  $('fuelDate').value = f.date;
  $('fuelType').value = f.fuelType || 'gasolina';
  $('fuelStation').value = f.station || '';
  $('fuelFull').checked = f.full !== false;
  fuelGeo = null;
  showFuelGeoInfo(f.lat != null ? '📍 Este abastecimento tem localização salva. Toque em 📍 para marcar de novo.' : '');
  $('fuelSubmit').textContent = '💾 Salvar alterações';
  $('fuelCancelEdit').classList.remove('hidden');
  updateFuelPreview();
}

function cancelFuelEdit() {
  editingFuelId = null;
  fuelGeo = null;
  const form = $('fuelForm');
  if (!form) return;
  form.reset();
  showFuelGeoInfo('');
  $('fuelFull').checked = true;
  $('fuelSubmit').textContent = '⛽ Registrar Abastecimento';
  $('fuelCancelEdit').classList.add('hidden');
  $('fuelPreview').classList.add('hidden');
  initDateInputs();
  const last = sortByDateDesc(APP.fuel)[0];
  if (last && last.fuelType) $('fuelType').value = last.fuelType;
  $('fuelKm').placeholder = APP.settings.currentKm ? 'Atual: ' + APP.settings.currentKm : '';
}

function renderFuel() {
  const c = $('fuelList');
  if (!c) return;
  const dl = $('stationNames');
  if (dl) dl.innerHTML = APP.stations.slice().sort((a, b) => a.name.localeCompare(b.name)).map(st => `<option value="${escapeHtml(st.name)}">`).join('');
  const cons = realConsumption();
  const month = APP.fuel.filter(f => monthKey(f.date) === monthKey(todayStr()));
  const last = sortByDateDesc(APP.fuel)[0];
  $('fuelCons').textContent = cons ? fmtNum(cons) + ' km/L' : '—';
  renderRefuel();
  const tank = APP.settings.tank;
  $('fuelConsSub').textContent = cons && tank ? `Autonomia ~${fmtKm(cons * tank)} km` : cons ? 'Tanque cheio a tanque cheio' : 'Precisa de 2 abastecimentos com km';
  $('fuelPriceLast').textContent = last && last.liters ? fmt(last.value / last.liters) : '—';
  $('fuelMonth').textContent = fmt(sum(month, f => f.value));
  $('fuelMonthL').textContent = fmtNum(sum(month, f => f.liters)) + ' L';
  $('fuelPerKm').textContent = cons && last && last.liters ? fmt((last.value / last.liters) / cons) : '—';
  if (!editingFuelId && !$('fuelKm').value) $('fuelKm').placeholder = APP.settings.currentKm ? 'Atual: ' + APP.settings.currentKm : '';
  if (!APP.fuel.length) {
    c.innerHTML = '<div class="empty-state"><div class="empty-state-icon">⛽</div><div class="empty-state-title">Nenhum abastecimento</div><div class="empty-state-text">Informe o km do odômetro e marque "tanque cheio" para calcular o consumo real</div></div>';
    return;
  }
  // km/L de cada abastecimento (tanque cheio → tanque cheio)
  const perFill = {};
  fillSegments().forEach(sg => { perFill[sg.end.id] = sg.kml; });
  c.innerHTML = sortByDateDesc(APP.fuel).slice(0, 50).map(f => `
    <div class="list-item wrap">
      <div class="list-item-icon">⛽</div>
      <div class="list-item-content">
        <div class="list-item-title">${fmtNum(f.liters, 2)} L • ${f.liters ? fmt(f.value / f.liters) + '/L' : ''}${perFill[f.id] ? ` • <span style="color:var(--c-success)">${fmtNum(perFill[f.id])} km/L</span>` : ''}</div>
        <div class="list-item-subtitle">${fmtDate(f.date)}${f.km ? ' • ' + fmtKm(f.km) + ' km' : ''}${f.fuelType ? ' • ' + (FUEL_NAMES[f.fuelType] || '') : ''}${f.station ? ' • ' + escapeHtml(f.station) : ''}${f.full === false ? ' • parcial' : ''}</div>
      </div>
      <div class="row-side">
        <div class="list-item-value" style="color:var(--c-danger)">${fmt(f.value)}</div>
        <div class="row-actions">
          <button class="icon-btn" onclick="editFuel(${f.id})" aria-label="Editar">✏️</button>
          <button class="icon-btn" onclick="deleteRecord('fuel',${f.id})" aria-label="Excluir">🗑️</button>
        </div>
      </div>
    </div>`).join('');
}

/* Trechos tanque cheio → tanque cheio. O consumo do trecho é do combustível
   colocado no início (start), por isso é atribuído ao posto do início. */
function fillSegments() {
  const byKm = APP.fuel.filter(f => f.km > 0).sort((a, b) => a.km - b.km || (a.date || '').localeCompare(b.date || ''));
  const segs = [];
  let lastFull = null, acc = 0;
  byKm.forEach(f => {
    if (lastFull) acc += f.liters;
    if (f.full) {
      if (lastFull && f.km > lastFull.km && acc > 0) segs.push({ start: lastFull, end: f, km: f.km - lastFull.km, liters: acc, kml: (f.km - lastFull.km) / acc });
      lastFull = f; acc = 0;
    }
  });
  return segs;
}

/* =====================================================
   POSTOS + GPS
   ===================================================== */
let fuelGeo = null;        // local marcado no formulário de abastecimento
let lastPosition = null;   // última posição obtida (para "mais perto")
let stationType = 'all';
let editingStationId = null;
let stationDraft = { lat: null, lng: null, rating: 0 };

// Localização para os postos. No app Android usa o GPS nativo (GPS + rede/Wi-Fi + última posição),
// que funciona melhor que o da WebView; no navegador tenta alta precisão e depois a aproximada.
const nativeGeo = {};
let nativeGeoSeq = 0;
window.__nativeGeoResult = (id, json) => {
  const req = nativeGeo[id];
  if (!req) return;
  delete nativeGeo[id];
  clearTimeout(req.timer);
  let r;
  try { r = JSON.parse(json); } catch (e) { r = { error: 'unavailable' }; }
  if (r.error) {
    const code = { denied: 1, denied_forever: 1, off: 2, unavailable: 2, timeout: 3 }[r.error] || 2;
    req.reject({ code, reason: r.error });
  } else req.resolve(r);
};
function getPosition(cached) { // marcar posto: sempre posição nova; "mais perto": aceita 1 min
  return new Promise((resolve, reject) => {
    const done = p => {
      lastPosition = { lat: p.lat, lng: p.lng, acc: p.acc || 0, approx: !!p.approx, age: p.age || 0 };
      resolve(lastPosition);
    };
    if (IS_ANDROID && window.AndroidBridge.getLocation) {
      const id = 'g' + (++nativeGeoSeq);
      nativeGeo[id] = {
        resolve: done, reject,
        // garantia caso o app não responda (ex.: tela de permissão fechada de forma inesperada)
        timer: setTimeout(() => { if (nativeGeo[id]) { delete nativeGeo[id]; reject({ code: 3, reason: 'timeout' }); } }, 120000)
      };
      window.AndroidBridge.getLocation(id, cached ? 60000 : 0);
      return;
    }
    if (!navigator.geolocation) { reject({ code: 0 }); return; }
    const attempt = high => navigator.geolocation.getCurrentPosition(
      p => done({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      e => { if (high && e.code !== 1) attempt(false); else reject(e); },
      high ? { enableHighAccuracy: true, timeout: 15000, maximumAge: cached ? 60000 : 0 }
        : { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }
    );
    attempt(true);
  });
}
function geoErrorMsg(e) {
  const r = e && e.reason;
  if (r === 'denied_forever') return '📍 Localização bloqueada para o app. Libere em Configurações > Apps > MotoGestão > Permissões';
  if (e && e.code === 1) return '📍 Permita o acesso à localização para marcar o posto';
  if (r === 'off') return '📍 A localização do celular está desligada. Ligue o GPS e tente de novo';
  if (e && e.code === 3) return '📍 Não chegou sinal de localização. Tente de novo perto de uma janela ou em local aberto';
  if (e && e.code === 0) return '📍 Localização não disponível neste aparelho';
  return '📍 Não foi possível obter a localização (o GPS está ligado?)';
}
// Mostra o erro e, no app Android, oferece abrir a tela certa de configurações
function handleGeoError(e) {
  showToast(geoErrorMsg(e), 'error');
  if (!IS_ANDROID) return;
  const b = window.AndroidBridge, r = e && e.reason;
  if (r === 'off' && b.openLocationSettings) {
    setTimeout(() => { if (confirm('A localização do celular está desligada.\n\nAbrir as configurações para ligar?')) b.openLocationSettings(); }, 50);
  } else if (r === 'denied_forever' && b.openAppSettings) {
    setTimeout(() => { if (confirm('O app não tem permissão de localização.\n\nAbrir as configurações do app para permitir (Permissões > Localização)?')) b.openAppSettings(); }, 50);
  }
}
function geoQualityNote(pos) {
  if (pos.approx) return ' ⚠️ Localização aproximada: permita "Localização precisa" nas permissões do app para reconhecer o posto.';
  if (pos.acc > 300) return ' ⚠️ Sinal fraco: a posição pode estar imprecisa.';
  return '';
}
function distanceM(a, b) {
  const R = 6371000, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function fmtDist(m) { return m < 1000 ? Math.round(m) + ' m' : fmtNum(m / 1000) + ' km'; }
const hasCoords = st => st && st.lat != null && st.lng != null;
function findStationByName(name) {
  const n = (name || '').trim().toLowerCase();
  return n ? APP.stations.find(st => st.name.toLowerCase() === n) : null;
}
function nearestStation(pos) {
  let best = null;
  APP.stations.filter(hasCoords).forEach(st => {
    const d = distanceM(pos, st);
    if (!best || d < best.d) best = { s: st, d };
  });
  return best;
}
function newStation(name, geo) {
  const st = { id: uid(), name: name.trim(), lat: null, lng: null, rating: 0, notes: '', createdAt: todayStr() };
  if (geo) { st.lat = +geo.lat.toFixed(6); st.lng = +geo.lng.toFixed(6); }
  APP.stations.push(st);
  return st;
}
/* Nome digitado → posto salvo (ou cria). Sem nome, usa o posto salvo a até 300 m do GPS. */
function resolveStation(name, geo) {
  name = (name || '').trim();
  let st = name ? findStationByName(name) : null;
  if (!st && !name && geo) { const n = nearestStation(geo); if (n && n.d <= 300) st = n.s; }
  if (!st && name) st = newStation(name, geo);
  if (st && geo && !hasCoords(st)) { st.lat = +geo.lat.toFixed(6); st.lng = +geo.lng.toFixed(6); }
  return st;
}
/* Liga abastecimentos antigos (só com o nome do posto) ao cadastro de postos */
function linkFuelStations() {
  APP.stations = APP.stations.filter(st => st && st.name);
  APP.fuel.forEach(f => {
    const linked = f.stationId && APP.stations.find(st => st.id === f.stationId);
    if (linked) { f.station = linked.name; return; }
    delete f.stationId;
    const name = (f.station || '').trim();
    if (!name) return;
    const st = findStationByName(name) || newStation(name, null);
    f.stationId = st.id;
    f.station = st.name;
  });
}

function showFuelGeoInfo(text) {
  const el = $('fuelGeoInfo');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('hidden', !text);
}

async function captureFuelLocation() {
  const btn = $('fuelGpsBtn');
  btn.disabled = true; btn.textContent = '⏳';
  const info = $('fuelGeoInfo'), prevInfo = info && !info.classList.contains('hidden') ? info.textContent : '';
  showFuelGeoInfo('📍 Buscando sua localização...');
  try {
    const pos = await getPosition();
    fuelGeo = pos;
    const n = nearestStation(pos);
    if (n && n.d <= 300) {
      $('fuelStation').value = n.s.name;
      showFuelGeoInfo(`📍 Você está no posto ${n.s.name} (a ${fmtDist(n.d)}).`);
    } else {
      showFuelGeoInfo(`📍 Local marcado (precisão ±${Math.round(pos.acc)} m)${n ? ` • posto salvo mais perto: ${n.s.name}, a ${fmtDist(n.d)}` : ''}. ${$('fuelStation').value ? '' : 'Digite o nome do posto.'}${geoQualityNote(pos)}`);
      if (!$('fuelStation').value) $('fuelStation').focus();
    }
    vibrate(30);
  } catch (e) {
    showFuelGeoInfo(prevInfo);
    handleGeoError(e);
  } finally {
    btn.disabled = false; btn.textContent = '📍';
  }
}

function setStationType(t) {
  stationType = t;
  renderStations();
}

function stationStats(type) {
  const segs = fillSegments();
  const typeOk = f => type === 'all' || (f.fuelType || 'gasolina') === type;
  return APP.stations.map(st => {
    const fills = APP.fuel.filter(f => f.stationId === st.id && typeOk(f));
    const liters = sum(fills, f => f.liters), total = sum(fills, f => f.value);
    const recent = sortByDateDesc(fills);
    const prices = fills.filter(f => f.liters > 0).map(f => f.value / f.liters);
    const sg = segs.filter(x => x.start.stationId === st.id && typeOk(x.start));
    const kml = sg.length ? sum(sg, x => x.km) / sum(sg, x => x.liters) : 0;
    const avgPrice = liters > 0 ? total / liters : 0;
    return {
      st, fills: fills.length, liters, total, avgPrice, kml, segs: sg.length,
      minPrice: prices.length ? Math.min(...prices) : 0,
      lastPrice: recent[0] && recent[0].liters ? recent[0].value / recent[0].liters : 0,
      lastDate: recent[0] ? recent[0].date : '',
      cpk: kml && avgPrice ? avgPrice / kml : 0,
      dist: lastPosition && hasCoords(st) ? distanceM(lastPosition, st) : null
    };
  });
}

function starsHtml(n, onclickFn) {
  return [1, 2, 3, 4, 5].map(i => `<button type="button" class="star ${i <= n ? 'on' : ''}" onclick="${onclickFn}(${i})" aria-label="${i} estrela(s)">★</button>`).join('');
}

function renderStations() {
  const c = $('stationsList');
  if (!c) return;
  document.querySelectorAll('#stFuelTabs button').forEach(b => {
    b.classList.toggle('btn-primary', b.dataset.t === stationType);
    b.classList.toggle('btn-secondary', b.dataset.t !== stationType);
  });
  let stats = stationStats(stationType);
  if (stationType !== 'all') stats = stats.filter(x => x.fills > 0);
  const sort = $('stSort').value;
  const asc0 = (a, b) => (a || Infinity) - (b || Infinity);
  const sorters = {
    price: (a, b) => asc0(a.avgPrice, b.avgPrice),
    kml: (a, b) => b.kml - a.kml,
    cpk: (a, b) => asc0(a.cpk, b.cpk),
    visits: (a, b) => b.fills - a.fills,
    rating: (a, b) => (b.st.rating || 0) - (a.st.rating || 0),
    near: (a, b) => (a.dist === null ? Infinity : a.dist) - (b.dist === null ? Infinity : b.dist)
  };
  stats.sort((a, b) => sorters[sort](a, b) || b.fills - a.fills || a.st.name.localeCompare(b.st.name));
  const near = $('stNearInfo');
  near.classList.toggle('hidden', sort !== 'near');
  if (sort === 'near') near.textContent = lastPosition ? `📍 Distâncias a partir da sua localização (±${Math.round(lastPosition.acc)} m). Postos sem 📍 ficam no fim.` : '📍 Obtendo sua localização...';

  // destaques
  const withFills = stats.filter(x => x.fills > 0);
  const best = (arr, f, better) => arr.filter(f).reduce((m, x) => (!m || better(x, m) ? x : m), null);
  const cheap = best(withFills, x => x.avgPrice > 0, (x, m) => x.avgPrice < m.avgPrice);
  const top = best(withFills, x => x.kml > 0, (x, m) => x.kml > m.kml);
  const cpk = best(withFills, x => x.cpk > 0, (x, m) => x.cpk < m.cpk);
  const hl = $('stHighlights');
  const types = new Set(APP.fuel.filter(f => f.stationId).map(f => f.fuelType || 'gasolina'));
  if (cheap || top) {
    hl.classList.remove('hidden');
    hl.innerHTML = `<div class="card-header"><h3 class="card-title">🏅 Destaques${stationType !== 'all' ? ' • ' + FUEL_NAMES[stationType] : ''}</h3></div>
      ${cheap ? `<div class="kv"><span>💰 Mais barato</span><b>${escapeHtml(cheap.st.name)} • ${fmt(cheap.avgPrice)}/L</b></div>` : ''}
      ${top ? `<div class="kv"><span>🏆 Rende mais</span><b>${escapeHtml(top.st.name)} • ${fmtNum(top.kml)} km/L</b></div>` : ''}
      ${cpk ? `<div class="kv"><span>⭐ Menor custo por km</span><b>${escapeHtml(cpk.st.name)} • ${fmt(cpk.cpk)}/km</b></div>` : ''}
      ${stationType === 'all' && types.size > 1 ? '<p class="hint" style="margin:var(--sp-2) 0 0">Você usa mais de um tipo de combustível: filtre por tipo acima para comparar preços de forma justa.</p>' : ''}`;
  } else hl.classList.add('hidden');

  if (!stats.length) {
    c.innerHTML = `<div class="card"><div class="empty-state"><div class="empty-state-icon">🏪</div><div class="empty-state-title">${APP.stations.length ? 'Nenhum abastecimento deste tipo' : 'Nenhum posto ainda'}</div><div class="empty-state-text">Ao abastecer, digite o nome do posto ou toque em 📍 para marcar pelo GPS.</div></div></div>`;
    return;
  }
  c.innerHTML = stats.map(x => {
    const st = x.st;
    const badges = [];
    if (cheap && cheap.st.id === st.id) badges.push('<span class="badge badge-success">💰 Mais barato</span>');
    if (top && top.st.id === st.id) badges.push('<span class="badge badge-primary">🏆 Rende mais</span>');
    if (cpk && cpk.st.id === st.id && withFills.length > 1) badges.push('<span class="badge badge-warning">⭐ Melhor custo/km</span>');
    return `
      <div class="card station-card">
        <div class="st-head">
          <div style="min-width:0">
            <div class="st-name">🏪 ${escapeHtml(st.name)}</div>
            ${badges.length ? `<div class="st-badges">${badges.join('')}</div>` : ''}
          </div>
          <button class="icon-btn" onclick="openStationModal(${st.id})" aria-label="Editar posto">✏️</button>
        </div>
        <div class="stars small">${starsHtml(st.rating || 0, 'setStationRating.bind(null,' + st.id + ')')}</div>
        <div class="st-grid">
          <div><span>Preço médio</span><b>${x.avgPrice ? fmt(x.avgPrice) : '—'}</b><small>${x.minPrice && x.minPrice < x.avgPrice - 0.005 ? 'menor: ' + fmt(x.minPrice) : 'por litro'}</small></div>
          <div><span>Último preço</span><b>${x.lastPrice ? fmt(x.lastPrice) : '—'}</b><small>${x.lastDate ? fmtDate(x.lastDate) : ''}</small></div>
          <div><span>Rendimento</span><b>${x.kml ? fmtNum(x.kml) + ' km/L' : '—'}</b><small>${x.segs ? x.segs + ' medição(ões)' : 'precisa 2 tanques cheios'}</small></div>
          <div><span>Custo por km</span><b>${x.cpk ? fmt(x.cpk) : '—'}</b><small>só combustível</small></div>
        </div>
        <div class="st-foot">
          <span>${x.fills} abastecimento(s)${x.fills ? ' • ' + fmtNum(x.liters) + ' L • ' + fmt(x.total) : ''}${x.dist !== null ? ' • 📍 a ' + fmtDist(x.dist) : ''}</span>
          ${hasCoords(st) ? `<button class="btn btn-sm btn-outline" onclick="openStationMap(${st.id})">🗺️ Mapa</button>` : `<button class="btn btn-sm btn-secondary" onclick="setStationHere(${st.id})">📍 Marcar aqui</button>`}
        </div>
        ${st.notes ? `<div class="hint" style="margin:var(--sp-2) 0 0">📝 ${escapeHtml(st.notes)}</div>` : ''}
      </div>`;
  }).join('');
  if (sort === 'near' && !lastPosition && !renderStations.locating) {
    renderStations.locating = true;
    getPosition(true).then(renderStations).catch(handleGeoError).finally(() => { renderStations.locating = false; });
  }
}

function setStationRating(id, n) {
  const st = APP.stations.find(x => x.id === id);
  if (!st) return;
  st.rating = st.rating === n ? 0 : n;
  persist();
  renderStations();
  vibrate(20);
}

async function setStationHere(id) {
  const st = APP.stations.find(x => x.id === id);
  if (!st) return;
  try {
    const pos = await getPosition();
    st.lat = +pos.lat.toFixed(6); st.lng = +pos.lng.toFixed(6);
    persist();
    renderStations();
    showToast('📍 Localização do posto salva' + (pos.approx || pos.acc > 300 ? ' (aproximada)' : ''), pos.approx || pos.acc > 300 ? 'warning' : 'success');
  } catch (e) { handleGeoError(e); }
}

function openExternal(url) {
  if (IS_ANDROID && window.AndroidBridge.openUrl) { window.AndroidBridge.openUrl(url); return; }
  window.open(url, '_blank', 'noopener');
}

function openStationMap(id) {
  const st = APP.stations.find(x => x.id === id);
  if (hasCoords(st)) openExternal(`https://www.google.com/maps/search/?api=1&query=${st.lat},${st.lng}`);
}

function renderStationDraft() {
  $('stCoords').value = stationDraft.lat != null ? `${fmtNum(stationDraft.lat, 5)}, ${fmtNum(stationDraft.lng, 5)}` : '';
  $('stStars').innerHTML = starsHtml(stationDraft.rating, 'setDraftRating');
}
function setDraftRating(n) {
  stationDraft.rating = stationDraft.rating === n ? 0 : n;
  renderStationDraft();
}

function openStationModal(id) {
  const st = id ? APP.stations.find(x => x.id === id) : null;
  editingStationId = st ? st.id : null;
  $('stModalTitle').textContent = st ? '✏️ Editar Posto' : '🏪 Novo Posto';
  $('stName').value = st ? st.name : '';
  $('stNotes').value = st ? st.notes || '' : '';
  stationDraft = { lat: st ? st.lat : null, lng: st ? st.lng : null, rating: st ? st.rating || 0 : 0 };
  $('stDelete').classList.toggle('hidden', !st);
  renderStationDraft();
  openModal('modalStation');
}

async function captureStationLocation() {
  const btn = $('stGpsBtn');
  btn.disabled = true; btn.textContent = '⏳';
  try {
    const pos = await getPosition();
    stationDraft.lat = +pos.lat.toFixed(6); stationDraft.lng = +pos.lng.toFixed(6);
    renderStationDraft();
    if (pos.approx || pos.acc > 300) showToast(geoQualityNote(pos).trim(), 'warning');
  } catch (e) { handleGeoError(e); }
  finally { btn.disabled = false; btn.textContent = '📍'; }
}
function clearStationLocation() {
  stationDraft.lat = null; stationDraft.lng = null;
  renderStationDraft();
}

function saveStation(e) {
  e.preventDefault();
  const name = $('stName').value.trim();
  const dup = findStationByName(name);
  if (dup && dup.id !== editingStationId) { showToast('Já existe um posto com esse nome', 'warning'); return; }
  let st = editingStationId ? APP.stations.find(x => x.id === editingStationId) : null;
  if (!st) st = newStation(name, null);
  st.name = name;
  st.notes = $('stNotes').value.trim();
  st.lat = stationDraft.lat; st.lng = stationDraft.lng;
  st.rating = stationDraft.rating;
  APP.fuel.forEach(f => { if (f.stationId === st.id) f.station = name; });
  persist();
  closeModal('modalStation');
  afterDataChange();
  showToast('🏪 Posto salvo!', 'success');
}

function deleteStation() {
  const st = APP.stations.find(x => x.id === editingStationId);
  if (!st || !confirm(`Excluir o posto "${st.name}"? Os abastecimentos continuam salvos, só ficam sem posto.`)) return;
  APP.stations = APP.stations.filter(x => x.id !== st.id);
  APP.fuel.forEach(f => { if (f.stationId === st.id) { delete f.stationId; f.station = ''; } });
  persist();
  closeModal('modalStation');
  afterDataChange();
  showToast('🗑️ Posto excluído', 'warning');
}

/* =====================================================
   CALCULADORAS
   ===================================================== */
function prefillCalculator() {
  // acompanha os dados reais até o usuário digitar no campo
  const set = (id, v) => { const el = $(id); if (el && !el.dataset.edited && document.activeElement !== el && v) el.value = v; };
  set('tripPrice', APP.settings.fuelPrice);
  set('tripCons', +currentConsumption().toFixed(1));
  set('flexGas', APP.settings.fuelPrice);
}

function calcTrip() {
  if (!$('tripKm')) return;
  const km = num('tripKm') * ($('tripRound').checked ? 2 : 1);
  const price = num('tripPrice'), cons = num('tripCons');
  const liters = cons > 0 ? km / cons : 0;
  const fuel = liters * price;
  const wear = wearCostPerKm();
  $('tripLiters').textContent = fmtNum(liters, 2) + ' L';
  $('tripFuelCost').textContent = fmt(fuel);
  $('tripTotalCost').textContent = fmt(fuel + wear * km);
  $('tripTotalSub').textContent = wear > 0 ? `combustível + desgaste (${fmt(wear)}/km)` : 'desgaste: registre manutenções e km para estimar';
}

function calcFlex() {
  if (!$('flexGas')) return;
  const g = num('flexGas'), e = num('flexEth');
  const gc = num('flexGasCons'), ec = num('flexEthCons');
  const v = $('flexVerdict');
  if (!g || !e) { v.className = 'verdict hidden'; return; }
  let ratio, limit, better;
  if (gc > 0 && ec > 0) {
    const costG = g / gc, costE = e / ec;
    better = costE < costG ? 'etanol' : 'gasolina';
    v.className = 'verdict ' + (better === 'etanol' ? 'good' : 'warn');
    v.textContent = `${better === 'etanol' ? '🌱 Etanol' : '⛽ Gasolina'} compensa: ${fmt(Math.min(costG, costE))}/km contra ${fmt(Math.max(costG, costE))}/km`;
    return;
  }
  ratio = e / g;
  limit = 0.7;
  better = ratio <= limit ? 'etanol' : 'gasolina';
  v.className = 'verdict ' + (better === 'etanol' ? 'good' : 'warn');
  v.textContent = `${better === 'etanol' ? '🌱 Abasteça com etanol' : '⛽ Abasteça com gasolina'} • etanol custa ${(ratio * 100).toFixed(0)}% da gasolina (limite 70%)`;
}

/* =====================================================
   MANUTENÇÃO
   ===================================================== */
function switchMaintTab(idx, el) {
  document.querySelectorAll('#page-maintenance .tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  [0, 1, 2].forEach(i => $('maintTab' + i).classList.toggle('hidden', idx !== i));
  if (idx === 2) setTimeout(renderMaintChart, 50);
}

function lastServiceOf(item) {
  return APP.maintenance
    .filter(m => m.type === item.name)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.km - a.km)[0] || null;
}

/* Status de um item: prazo por km e/ou por tempo, com previsão de data pela média de km/dia */
function maintStatus(item) {
  const last = lastServiceOf(item);
  if (!isActive(item)) return { status: 'off', text: 'Desativado', detail: 'Não acompanhado', last, dueDate: null, pct: 0, kmLeft: Infinity, daysLeft: Infinity };
  if (!last) return { status: 'none', text: 'Sem registro', detail: 'Toque em ✅ e registre a última troca', last: null, dueDate: null, pct: 0, kmLeft: Infinity, daysLeft: Infinity };
  const today = todayStr();
  const curKm = APP.settings.currentKm || 0;
  const kmSince = Math.max(0, curKm - (last.km || 0));
  const daysSince = daysBetween(last.date, today);
  const kmLeft = item.kmInterval > 0 ? item.kmInterval - kmSince : Infinity;
  const daysLeft = item.dayInterval > 0 ? item.dayInterval - daysSince : Infinity;
  const kpd = kmPerDay();
  const dues = [];
  if (daysLeft !== Infinity) dues.push(addDays(last.date, item.dayInterval));
  if (kmLeft !== Infinity && kpd > 0) dues.push(addDays(today, Math.max(0, Math.floor(kmLeft / kpd))));
  const dueDate = dues.sort()[0] || null;
  const parts = [];
  if (kmLeft !== Infinity) parts.push(kmLeft >= 0 ? `faltam ${fmtKm(kmLeft)} km` : `${fmtKm(-kmLeft)} km atrasado`);
  if (daysLeft !== Infinity) parts.push(daysLeft >= 0 ? `${daysLeft} dias` : `${-daysLeft} dias atrasado`);
  if (dueDate && kmLeft > 0 && daysLeft > 0) parts.push('previsão ' + fmtDate(dueDate));
  const detail = parts.join(' • ');
  const pct = Math.max(item.kmInterval > 0 ? kmSince / item.kmInterval : 0, item.dayInterval > 0 ? daysSince / item.dayInterval : 0) * 100;
  const base = { detail, last, dueDate, pct, kmLeft, daysLeft, kmSince, daysSince };
  if (kmLeft <= 0 || daysLeft <= 0) return { status: 'danger', text: 'Vencido', ...base };
  // "atenção": 85% do intervalo, ou previsão em até 15 dias (itens de intervalo curto: só o percentual)
  const shortItem = item.dayInterval > 0 && item.dayInterval <= 30;
  const near = pct >= 85 || (!shortItem && dueDate && daysBetween(today, dueDate) <= 15);
  if (near) return { status: 'warning', text: 'Atenção', ...base };
  return { status: 'ok', text: 'Em dia', ...base };
}

const BADGE = { ok: 'success', none: 'primary', off: 'secondary', warning: 'warning', danger: 'danger' };
function maintItemRow(item, st, compact) {
  const intervals = [item.kmInterval ? 'a cada ' + fmtKm(item.kmInterval) + ' km' : '', item.dayInterval ? (item.dayInterval % 365 === 0 ? (item.dayInterval / 365) + ' ano(s)' : item.dayInterval + ' dias') : ''].filter(Boolean).join(' ou ');
  return `
    <div class="list-item wrap"${compact ? ` onclick="navigateTo('reminders')" style="cursor:pointer"` : ''}>
      <div class="list-item-icon">${escapeHtml(item.icon)}</div>
      <div class="list-item-content">
        <div class="list-item-title">${escapeHtml(item.name)}</div>
        <div class="list-item-subtitle">${st.detail || intervals}${!compact && st.last ? ' • última: ' + fmtDate(st.last.date) : ''}</div>
      </div>
      <div class="row-side">
        <span class="badge badge-${BADGE[st.status]}">${st.text}</span>
        ${compact ? '' : `<div class="row-actions">
          <button class="icon-btn" onclick="openEditItem(${item.id})" aria-label="Editar">✏️</button>
          <button class="icon-btn" onclick="openMarkDone(${item.id})" aria-label="Marcar como feito">✅</button>
        </div>`}
      </div>
    </div>`;
}

function renderMaintenanceItems() {
  const c = $('maintList');
  if (!c) return;
  let ok = 0, warn = 0, danger = 0;
  const rows = APP.maintenanceItems.map(item => ({ item, st: maintStatus(item) }));
  rows.forEach(({ st }) => { if (st.status === 'ok') ok++; else if (st.status === 'warning') warn++; else if (st.status === 'danger') danger++; });
  let html = '';
  Object.keys(MAINT_CATS).forEach(cat => {
    const list = rows.filter(r => r.item.category === cat && isActive(r.item));
    if (!list.length) return;
    html += `<div class="maint-group">${MAINT_CATS[cat].icon} ${MAINT_CATS[cat].name} <span>${list.length}</span></div>`;
    html += list.map(r => maintItemRow(r.item, r.st, false)).join('');
  });
  const off = rows.filter(r => !isActive(r.item));
  if (off.length) {
    html += `<details class="maint-off"><summary>⏸️ Não acompanhados (${off.length}) • toque no ✏️ para ativar</summary><div class="list">${off.map(r => maintItemRow(r.item, r.st, false)).join('')}</div></details>`;
  }
  c.innerHTML = html;
  $('maintOk').textContent = ok;
  $('maintWarn').textContent = warn;
  $('maintDanger').textContent = danger;
  $('maintTotal').textContent = fmtShort(sum(APP.maintenance, m => m.value));
  const kpd = kmPerDay();
  $('maintKmInfo').textContent = `📏 Odômetro: ${fmtKm(APP.settings.currentKm)} km${kpd ? ' • média ' + fmtNum(kpd) + ' km/dia' : ''}`;
  const sel = $('rmType');
  if (sel) {
    const cur = sel.value;
    sel.innerHTML = APP.maintenanceItems.map(i => `<option value="${escapeHtml(i.name)}">${escapeHtml(i.icon)} ${escapeHtml(i.name)}</option>`).join('') + '<option value="Outros">🔧 Outros serviços</option>';
    if (cur) sel.value = cur;
  }
}

function renderMaintenanceHistory() {
  const c = $('maintHistory');
  if (!c) return;
  if (!APP.maintenance.length) {
    c.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📜</div><div class="empty-state-title">Sem histórico</div><div class="empty-state-text">Registre as manutenções já feitas para o app calcular as próximas</div></div>';
    return;
  }
  c.innerHTML = allCosts().filter(x => x.src === 'maintenance').map(x => costRow(x)).join('');
}

let editingMaintId = null;
function openRegisterMaint(id) {
  renderMaintenanceItems();
  const m = id ? APP.maintenance.find(x => x.id === id) : null;
  editingMaintId = m ? m.id : null;
  $('rmTitle').textContent = m ? '✏️ Editar Manutenção' : '📝 Registrar Manutenção';
  if (m) {
    if (![...$('rmType').options].some(o => o.value === m.type)) $('rmType').insertAdjacentHTML('beforeend', `<option value="${escapeHtml(m.type)}">${escapeHtml(m.type)}</option>`);
    $('rmType').value = m.type;
    $('rmValue').value = m.value;
    $('rmKm').value = m.km || '';
    $('rmDate').value = m.date;
    $('rmPlace').value = m.place || '';
    $('rmNotes').value = m.notes || '';
    setFormPhotos('rm', m.photos);
  } else {
    setFormPhotos('rm', []);
    $('rmValue').value = '';
    $('rmKm').value = APP.settings.currentKm || '';
    $('rmDate').value = todayStr();
    $('rmPlace').value = '';
    $('rmNotes').value = '';
    const item = APP.maintenanceItems.find(i => i.name === $('rmType').value);
    if (item && item.avgCost) $('rmValue').placeholder = 'Média: ' + item.avgCost;
  }
  openModal('modalRegisterMaint');
}

function registerMaintenance(e) {
  e.preventDefault();
  const km = num('rmKm');
  const data = {
    type: $('rmType').value,
    value: num('rmValue'),
    km,
    date: $('rmDate').value || todayStr(),
    place: $('rmPlace').value.trim(),
    notes: $('rmNotes').value.trim(),
    photos: takeFormPhotos('rm')
  };
  if (editingMaintId) {
    const m = APP.maintenance.find(x => x.id === editingMaintId);
    if (m) tidyPhotos(Object.assign(m, data));
  } else {
    APP.maintenance.push(tidyPhotos({ id: uid(), ...data }));
  }
  gcPhotos();
  bumpKm(km);
  const wasEditing = !!editingMaintId;
  editingMaintId = null;
  persist();
  closeModal('modalRegisterMaint');
  afterDataChange();
  showToast(wasEditing ? '✏️ Manutenção atualizada' : '✅ Manutenção registrada!', 'success');
  vibrate([50, 50, 50]);
}

function createNewItem(e) {
  e.preventDefault();
  const name = $('niName').value.trim();
  if (APP.maintenanceItems.some(i => i.name.toLowerCase() === name.toLowerCase())) { showToast('Já existe um item com esse nome', 'warning'); return; }
  const icon = document.querySelector('#niIcons button.active')?.textContent || '🔧';
  APP.maintenanceItems.push({
    id: uid(),
    name,
    icon,
    category: $('niCategory').value,
    kmInterval: num('niKmInterval'),
    dayInterval: num('niDayInterval'),
    avgCost: num('niCost')
  });
  persist();
  afterDataChange();
  closeModal('modalNewItem');
  e.target.reset();
  fillItemForms();
  showToast('➕ Item criado!', 'success');
  vibrate([50, 50, 50]);
}

let currentEditId = null;
function openEditItem(id) {
  const item = APP.maintenanceItems.find(i => i.id === id);
  if (!item) return;
  currentEditId = id;
  $('eiName').value = item.name;
  $('eiCategory').value = item.category;
  $('eiKm').value = item.kmInterval;
  $('eiDays').value = item.dayInterval;
  $('eiCost').value = item.avgCost;
  $('eiActive').checked = isActive(item);
  const icons = ITEM_ICONS.slice();
  if (!icons.includes(item.icon)) icons.push(item.icon);
  $('eiIcons').innerHTML = icons.map(i =>
    `<button type="button" class="${i === item.icon ? 'active' : ''}" onclick="selectIcon(this)">${escapeHtml(i)}</button>`
  ).join('');
  openModal('modalEditItem');
}

function fillItemForms() {
  const opts = Object.keys(MAINT_CATS).map(k => `<option value="${k}">${MAINT_CATS[k].icon} ${MAINT_CATS[k].name}</option>`).join('');
  document.querySelectorAll('.maint-cat-select').forEach(sel => { const v = sel.value; sel.innerHTML = opts; sel.value = v || 'motor'; });
  const ni = $('niIcons');
  if (ni) ni.innerHTML = ITEM_ICONS.map((i, n) => `<button type="button" class="${n === 0 ? 'active' : ''}" onclick="selectIcon(this)">${i}</button>`).join('');
}

function selectIcon(btn) {
  btn.parentElement.querySelectorAll('button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

function saveEditedItem(e) {
  e.preventDefault();
  const item = APP.maintenanceItems.find(i => i.id === currentEditId);
  if (!item) return;
  const oldName = item.name;
  item.name = $('eiName').value.trim();
  item.icon = document.querySelector('#eiIcons button.active')?.textContent || item.icon;
  item.category = $('eiCategory').value;
  item.kmInterval = num('eiKm');
  item.dayInterval = num('eiDays');
  item.avgCost = num('eiCost');
  item.active = $('eiActive').checked;
  // mantém o histórico ligado ao item renomeado
  if (oldName !== item.name) APP.maintenance.forEach(m => { if (m.type === oldName) m.type = item.name; });
  persist();
  afterDataChange();
  closeModal('modalEditItem');
  showToast('✅ Salvo!', 'success');
  vibrate([50, 50, 50]);
}

function deleteMaintItem() {
  const item = APP.maintenanceItems.find(i => i.id === currentEditId);
  if (!item || !confirm(`Remover o item "${item.name}"? O histórico será mantido.`)) return;
  APP.maintenanceItems = APP.maintenanceItems.filter(i => i.id !== currentEditId);
  persist();
  afterDataChange();
  closeModal('modalEditItem');
  showToast('🗑️ Item removido', 'warning');
}

function restoreDefaultItem() {
  if (confirm('Recolocar os itens padrão que foram removidos? Seus itens e ajustes atuais são mantidos.')) {
    const n = addMissingDefaultItems();
    persist();
    afterDataChange();
    closeModal('modalEditItem');
    showToast(n ? `🔄 ${n} item(ns) padrão recolocado(s)` : 'Todos os itens padrão já estão na lista', 'success');
  }
}

let markDoneItemId = null;
function openMarkDone(id) {
  const item = APP.maintenanceItems.find(i => i.id === id);
  if (!item) return;
  markDoneItemId = id;
  $('mdItemName').textContent = item.icon + ' ' + item.name;
  $('mdValue').value = item.avgCost || '';
  $('mdKm').value = APP.settings.currentKm || '';
  $('mdDate').value = todayStr();
  $('mdPlace').value = '';
  $('mdNotes').value = '';
  setFormPhotos('md', []);
  openModal('modalMarkDone');
}

function confirmMarkDone(e) {
  e.preventDefault();
  const item = APP.maintenanceItems.find(i => i.id === markDoneItemId);
  if (!item) return;
  const km = num('mdKm');
  const value = num('mdValue');
  APP.maintenance.push(tidyPhotos({
    id: uid(),
    type: item.name,
    value,
    km,
    date: $('mdDate').value || todayStr(),
    place: $('mdPlace').value.trim(),
    notes: $('mdNotes').value.trim(),
    photos: takeFormPhotos('md')
  }));
  // custo médio acompanha o preço real
  if (value > 0) {
    const prices = APP.maintenance.filter(m => m.type === item.name && m.value > 0).slice(-3).map(m => m.value);
    item.avgCost = +(sum(prices) / prices.length).toFixed(2);
  }
  bumpKm(km);
  persist();
  closeModal('modalMarkDone');
  afterDataChange();
  showToast('✅ ' + item.name + ' registrado!', 'success');
  vibrate([50, 50, 50]);
}

/* =====================================================
   LEMBRETES: quanto falta para cada troca
   ===================================================== */
let remFilter = 'all';
function setRemFilter(f) {
  remFilter = f;
  renderReminders();
}

function remainingText(item, st) {
  if (st.status === 'none') return 'Registre a última troca para calcular';
  const parts = [];
  if (st.kmLeft !== Infinity) parts.push(st.kmLeft >= 0 ? `<b>${fmtKm(st.kmLeft)} km</b>` : `<b class="txt-danger">${fmtKm(-st.kmLeft)} km atrasado</b>`);
  if (st.daysLeft !== Infinity) parts.push(st.daysLeft >= 0 ? `<b>${st.daysLeft} ${st.daysLeft === 1 ? 'dia' : 'dias'}</b>` : `<b class="txt-danger">${-st.daysLeft} dias atrasado</b>`);
  const late = st.kmLeft < 0 || st.daysLeft < 0;
  return (late ? '' : 'Faltam ') + parts.join(' ou ');
}

function reminderCard(item, st) {
  const pct = Math.min(100, Math.max(0, st.pct || 0));
  const color = { danger: 'var(--c-danger)', warning: 'var(--c-warning)', ok: 'var(--c-success)', none: 'var(--border)' }[st.status];
  const every = [item.kmInterval ? fmtKm(item.kmInterval) + ' km' : '', item.dayInterval ? (item.dayInterval % 365 === 0 ? (item.dayInterval / 365) + (item.dayInterval === 365 ? ' ano' : ' anos') : item.dayInterval + ' dias') : ''].filter(Boolean).join(' ou ');
  const info = [];
  if (st.last) info.push(`Última: ${fmtDate(st.last.date)}${st.last.km ? ' com ' + fmtKm(st.last.km) + ' km' : ''}`);
  if (st.dueDate && st.status !== 'danger') info.push(`Previsão: ${fmtDate(st.dueDate)}`);
  if (every) info.push('A cada ' + every);
  return `
    <div class="rem-card rem-${st.status}">
      <div class="rem-top">
        <div class="list-item-icon">${escapeHtml(item.icon)}</div>
        <div class="list-item-content">
          <div class="list-item-title" style="white-space:normal">${escapeHtml(item.name)}</div>
          <div class="rem-left">${remainingText(item, st)}</div>
        </div>
        <div class="row-side">
          <span class="badge badge-${BADGE[st.status]}">${st.text}</span>
          <div class="row-actions">
            <button class="icon-btn" onclick="openEditItem(${item.id})" aria-label="Editar">✏️</button>
            <button class="icon-btn" onclick="openMarkDone(${item.id})" aria-label="Marcar como feito">✅</button>
          </div>
        </div>
      </div>
      <div class="rem-bar"><div style="width:${pct}%;background:${color}"></div></div>
      <div class="rem-info">${info.map(escapeHtml).join(' • ')}${st.status !== 'none' ? `<span>${Math.round(st.pct)}% usado</span>` : ''}</div>
    </div>`;
}

function renderReminders() {
  const c = $('remindersList');
  if (!c) return;
  const order = { danger: 0, warning: 1, ok: 2, none: 3 };
  const rows = APP.maintenanceItems.filter(isActive).map(item => ({ item, st: maintStatus(item) }));
  const count = k => rows.filter(r => r.st.status === k).length;
  $('remDanger').textContent = count('danger');
  $('remWarn').textContent = count('warning');
  $('remOk').textContent = count('ok');
  $('remNone').textContent = count('none');
  updateRemBadge(count('danger') + count('warning'));
  document.querySelectorAll('#remTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.f === remFilter));
  const kpd = kmPerDay();
  $('remSub').textContent = `Odômetro ${fmtKm(APP.settings.currentKm)} km${kpd ? ' • média ' + fmtNum(kpd) + ' km/dia' : ' • atualize o km para prever as datas'}`;
  const list = rows.filter(r => remFilter === 'all' || r.st.status === remFilter)
    .sort((a, b) => order[a.st.status] - order[b.st.status] || (b.st.pct || 0) - (a.st.pct || 0) || a.item.name.localeCompare(b.item.name));
  c.innerHTML = list.length ? list.map(r => reminderCard(r.item, r.st)).join('')
    : '<div class="card"><div class="empty-state"><div class="empty-state-icon">🎉</div><div class="empty-state-title">Nada aqui</div></div></div>';

  const today = todayStr();
  const docs = [...APP.documents.map(d => ({ d, k: 'doc' })), ...APP.fines.map(d => ({ d, k: 'fine' }))]
    .filter(x => !x.d.paid && x.d.dueDate).sort((a, b) => a.d.dueDate.localeCompare(b.d.dueDate));
  $('remDocs').innerHTML = docs.length ? docs.map(({ d, k }) => {
    const left = daysBetween(today, d.dueDate);
    const cls = left < 0 ? 'danger' : left <= 15 ? 'warning' : 'success';
    return `<div class="list-item wrap"><div class="list-item-icon">${k === 'fine' ? '🚨' : (DOC_ICONS[d.type] || '📄')}</div>
      <div class="list-item-content"><div class="list-item-title">${escapeHtml(d.desc)}</div><div class="list-item-subtitle">${fmt(d.value)} • vence ${fmtDate(d.dueDate)}</div></div>
      <span class="badge badge-${cls}">${left < 0 ? -left + 'd atrasado' : left === 0 ? 'Hoje' : 'Faltam ' + left + 'd'}</span></div>`;
  }).join('') : '<div class="list-item-subtitle">Nenhum documento ou multa pendente.</div>';

  $('remEpis').innerHTML = APP.epis.length ? APP.epis.slice().sort((a, b) => epiMonthsLeft(a) - epiMonthsLeft(b)).map(ep => {
    const left = epiMonthsLeft(ep);
    const cls = left > 3 ? 'success' : left > 0 ? 'warning' : 'danger';
    return `<div class="list-item wrap"><div class="list-item-icon">${EPI_ICONS[ep.type] || '🦺'}</div>
      <div class="list-item-content"><div class="list-item-title">${EPI_NAMES[ep.type] || escapeHtml(ep.type)}</div><div class="list-item-subtitle">Validade até ${fmtDate(epiExpiry(ep))}</div></div>
      <span class="badge badge-${cls}">${left > 0 ? 'Faltam ' + Math.ceil(left) + ' meses' : 'Vencido'}</span></div>`;
  }).join('') : '<div class="list-item-subtitle">Nenhum equipamento cadastrado.</div>';

  $('remNotifHint').textContent = IS_ANDROID
    ? (APP.settings.reminders ? '🔔 Você recebe notificação às 9h: 7 dias antes e no dia previsto.' : '🔕 Notificações desligadas em Configurações.')
    : '🔔 No app Android estes lembretes também chegam como notificação.';
}

function updateRemBadge(n) {
  const b = $('remBadge');
  if (!b) return;
  b.textContent = n > 9 ? '9+' : n;
  b.classList.toggle('hidden', !n);
}

/* =====================================================
   GRÁFICOS (canvas puro, sem bibliotecas)
   ===================================================== */
function prepCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width, h = Math.max(200, rect.height);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvas.cssW = w;
  canvas.cssH = h;
  ctx.clearRect(0, 0, w, h);
  return ctx;
}

function drawEmpty(ctx, canvas, text) {
  ctx.fillStyle = getCSS('--text-3');
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, canvas.cssW / 2, canvas.cssH / 2);
}

function getCSS(varName) {
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || '#475569';
}

function renderMaintChart() {
  const canvas = $('maintChart');
  if (!canvas || !canvas.offsetParent) return;
  const ctx = prepCanvas(canvas);
  const cats = {};
  Object.keys(MAINT_CATS).forEach(k => { cats[k] = 0; });
  APP.maintenance.forEach(m => {
    const item = APP.maintenanceItems.find(i => i.name === m.type);
    const cat = item && cats[item.category] !== undefined ? item.category : 'geral';
    cats[cat] += m.value;
  });
  const keys = Object.keys(cats).filter(k => cats[k] > 0);
  if (!keys.length) { drawEmpty(ctx, canvas, 'Sem dados de manutenção'); return; }
  drawDoughnut(ctx, canvas, keys.map(k => MAINT_CATS[k].name), keys.map(k => cats[k]), keys.map(k => MAINT_CATS[k].color));
}

function drawDoughnut(ctx, canvas, labels, data, colors) {
  const W = canvas.cssW, H = canvas.cssH;
  const legendW = 140;
  const cx = (W - legendW) / 2;
  const cy = H / 2;
  const r = Math.max(20, Math.min(cx, cy) - 10);
  const total = data.reduce((a, b) => a + b, 0) || 1;
  let angle = -Math.PI / 2;
  data.forEach((v, i) => {
    if (v === 0) return;
    const slice = (v / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, angle, angle + slice);
    ctx.arc(cx, cy, r * 0.6, angle + slice, angle, true);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    angle += slice;
  });
  ctx.fillStyle = getCSS('--text');
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmtShort(total), cx, cy + 4);
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  labels.forEach((l, i) => {
    const y = 20 + i * 20;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(W - legendW + 4, y - 9, 12, 12);
    ctx.fillStyle = getCSS('--text-2');
    ctx.fillText(`${l}: ${fmtShort(data[i])}`, W - legendW + 22, y);
  });
}

function drawBars(ctx, canvas, labels, data, colors, refLine, refLabel) {
  const W = canvas.cssW, H = canvas.cssH;
  const maxPos = Math.max(...data, refLine || 0, 0);
  const range = maxPos || 1;
  const padding = { top: 16, right: 12, bottom: 30, left: 48 };
  const chartW = W - padding.left - padding.right;
  const chartH = H - padding.top - padding.bottom;
  const zeroY = padding.top + chartH;
  const slot = chartW / data.length;
  const barW = slot * 0.6;
  ctx.strokeStyle = getCSS('--border');
  ctx.lineWidth = 1;
  ctx.fillStyle = getCSS('--text-3');
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const val = maxPos - (range / 4) * i;
    const y = padding.top + (chartH / 4) * i;
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(W - padding.right, y); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillText(fmtShort(val), padding.left - 6, y + 3);
  }
  data.forEach((v, i) => {
    const h = (Math.max(0, v) / range) * chartH;
    const x = padding.left + i * slot + (slot - barW) / 2;
    const over = refLine > 0 && v > refLine;
    ctx.fillStyle = over ? '#ef4444' : colors[i % colors.length];
    if (h > 0) { roundRect(ctx, x, zeroY - h, barW, Math.max(h, 2), 4); ctx.fill(); }
    ctx.fillStyle = getCSS('--text-2');
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], x + barW / 2, H - 10);
  });
  if (refLine > 0) {
    const y = zeroY - (refLine / range) * chartH;
    ctx.strokeStyle = '#10b981';
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(W - padding.right, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#10b981';
    ctx.textAlign = 'right';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(refLabel || 'meta', W - padding.right, y - 4);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  if (w < 2 * r) r = w / 2;
  if (h < 2 * r) r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* =====================================================
   OUTRAS DESPESAS
   ===================================================== */
let editingExpenseId = null;
function openNewExpense(id) {
  const ex = id ? APP.expenses.find(x => x.id === id) : null;
  editingExpenseId = ex ? ex.id : null;
  $('expTitle').textContent = ex ? '✏️ Editar Despesa' : '🧾 Nova Despesa';
  $('expDesc').value = ex ? ex.desc : '';
  $('expValue').value = ex ? ex.value : '';
  $('expDate').value = ex ? ex.date : todayStr();
  const sel = $('expCategory');
  if (ex && ![...sel.options].some(o => o.value === ex.category)) {
    sel.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(ex.category)}">${EXP_ICONS[ex.category] || '📦'} ${escapeHtml(EXP_NAMES[ex.category] || ex.category)}</option>`);
  }
  sel.value = ex ? ex.category : 'pecas';
  setFormPhotos('exp', ex ? ex.photos : []);
  openModal('modalNewExpense');
}

function createExpense(e) {
  e.preventDefault();
  const data = {
    desc: $('expDesc').value.trim(),
    value: num('expValue'),
    date: $('expDate').value || todayStr(),
    category: $('expCategory').value,
    photos: takeFormPhotos('exp')
  };
  if (editingExpenseId) {
    const ex = APP.expenses.find(x => x.id === editingExpenseId);
    if (ex) tidyPhotos(Object.assign(ex, data));
  } else {
    APP.expenses.push(tidyPhotos({ id: uid(), ...data }));
  }
  gcPhotos();
  const wasEditing = !!editingExpenseId;
  editingExpenseId = null;
  persist();
  closeModal('modalNewExpense');
  afterDataChange();
  showToast(wasEditing ? '✏️ Despesa atualizada' : '🧾 Despesa registrada!', 'success');
  vibrate([50, 50, 50]);
}

function renderExpenses() {
  const c = $('expensesList');
  if (!c) return;
  const month = APP.expenses.filter(e => monthKey(e.date) === monthKey(todayStr()));
  $('expMonthTotal').textContent = fmt(sum(month, e => e.value));
  $('expAllTotal').textContent = fmt(sum(APP.expenses, e => e.value));
  if (!APP.expenses.length) {
    c.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🧾</div><div class="empty-state-title">Nenhuma despesa</div><div class="empty-state-text">Seguro, peças, acessórios, estacionamento, lavagem...</div></div>';
    return;
  }
  c.innerHTML = allCosts().filter(x => x.src === 'expenses').map(x => costRow(x)).join('');
}

/* =====================================================
   DOCUMENTOS E MULTAS
   ===================================================== */
function createDocument(e) {
  e.preventDefault();
  APP.documents.push({
    id: uid(),
    type: $('docType').value,
    desc: $('docDesc').value.trim(),
    value: num('docValue'),
    dueDate: $('docDue').value,
    date: todayStr(),
    paid: false
  });
  persist();
  afterDataChange();
  closeModal('modalNewDoc');
  e.target.reset();
  showToast('📄 Salvo!', 'success');
  vibrate([50, 50, 50]);
}

function createFine(e) {
  e.preventDefault();
  APP.fines.push({
    id: uid(),
    desc: $('fineDesc').value.trim(),
    value: num('fineValue'),
    dueDate: $('fineDue').value,
    date: todayStr(),
    points: num('finePoints'),
    paid: false
  });
  persist();
  afterDataChange();
  closeModal('modalNewFine');
  e.target.reset();
  showToast('🚨 Registrada!', 'success');
  vibrate([50, 50, 50]);
}

function docItem(d, kind) {
  const daysLeft = daysBetween(todayStr(), d.dueDate);
  let status = 'success', statusText = 'Em dia';
  if (d.paid) statusText = '✅ Pago';
  else if (daysLeft < 0) { status = 'danger'; statusText = 'Vencido'; }
  else if (daysLeft <= 15) { status = 'warning'; statusText = daysLeft === 0 ? 'Hoje' : `${daysLeft}d`; }
  const coll = kind === 'fine' ? 'fines' : 'documents';
  return `
    <div class="list-item wrap ${d.paid ? 'is-paid' : ''}">
      <div class="list-item-icon">${kind === 'fine' ? '🚨' : (DOC_ICONS[d.type] || '📄')}</div>
      <div class="list-item-content">
        <div class="list-item-title">${escapeHtml(d.desc)}</div>
        <div class="list-item-subtitle">${fmt(d.value)} • ${d.paid ? 'Pago em ' + fmtDate(d.paidDate) : 'Venc: ' + fmtDate(d.dueDate)}${d.points ? ' • ' + d.points + ' pts' : ''}</div>
      </div>
      <div class="row-side">
        <span class="badge badge-${status}">${statusText}</span>
        <div class="row-actions">
          <button class="icon-btn" onclick="markDocPaid(${d.id},'${kind}')" aria-label="${d.paid ? 'Marcar como pendente' : 'Marcar como pago'}">${d.paid ? '↩️' : '✅'}</button>
          <button class="icon-btn" onclick="deleteRecord('${coll}',${d.id})" aria-label="Excluir">🗑️</button>
        </div>
      </div>
    </div>`;
}

function renderDocs() {
  const c = $('docsList');
  if (!c) return;
  const byDue = arr => arr.slice().sort((a, b) => (a.paid - b.paid) || (a.paid ? (b.dueDate || '').localeCompare(a.dueDate || '') : (a.dueDate || '').localeCompare(b.dueDate || '')));
  let html = `<h3 class="section-title">📄 Documentos</h3>`;
  html += APP.documents.length ? `<div class="list">${byDue(APP.documents).map(d => docItem(d, 'doc')).join('')}</div>`
    : '<div class="empty-state" style="padding:var(--sp-4)"><div class="empty-state-text">Cadastre IPVA, licenciamento, seguro e a validade da CNH para receber lembretes</div></div>';
  html += `<h3 class="section-title" style="margin-top:var(--sp-4)">🚨 Multas</h3>`;
  html += APP.fines.length ? `<div class="list">${byDue(APP.fines).map(f => docItem(f, 'fine')).join('')}</div>`
    : '<div class="empty-state" style="padding:var(--sp-4)"><div class="empty-state-text">Nenhuma multa 🎉</div></div>';
  const pending = sum([...APP.documents, ...APP.fines].filter(d => !d.paid), d => d.value);
  const points = sum(APP.fines.filter(f => (f.date || f.dueDate) ? daysBetween(f.date || f.dueDate, todayStr()) <= 365 : true), f => f.points || 0);
  $('docsPending').textContent = fmt(pending);
  $('docsPoints').textContent = points + ' pts';
  c.innerHTML = html;
}

function markDocPaid(id, type) {
  const arr = type === 'doc' ? APP.documents : APP.fines;
  const d = arr.find(x => x.id === id);
  if (!d) return;
  d.paid = !d.paid;
  d.paidDate = d.paid ? todayStr() : '';
  persist();
  afterDataChange();
  showToast(d.paid ? '✅ Pago! Lançado nos gastos de hoje' : '↩️ Marcado como pendente', 'success');
  vibrate([50, 50, 50]);
}

/* =====================================================
   RESERVAS (metas de economia)
   ===================================================== */
function createGoal(e) {
  e.preventDefault();
  APP.goals.push({
    id: uid(),
    name: $('goalName').value.trim(),
    target: num('goalValue'),
    deadline: $('goalDeadline').value,
    current: num('goalInitial')
  });
  persist();
  renderGoals();
  renderAchievements();
  closeModal('modalNewGoal');
  e.target.reset();
  showToast('🎯 Reserva criada!', 'success');
  vibrate([50, 50, 50]);
}

function renderGoals() {
  const c = $('goalsList');
  if (!c) return;
  if (!APP.goals.length) {
    c.innerHTML = '<div class="card"><div class="empty-state"><div class="empty-state-icon">🎯</div><div class="empty-state-title">Nenhuma reserva</div><div class="empty-state-text">Ex.: IPVA do ano que vem, jogo de pneus, revisão grande</div></div></div>';
    return;
  }
  const today = todayStr();
  c.innerHTML = APP.goals.map(g => {
    const pct = g.target > 0 ? Math.min(100, (g.current / g.target) * 100) : 0;
    const left = Math.max(0, g.target - g.current);
    const days = g.deadline ? daysBetween(today, g.deadline) : null;
    let info = '';
    if (pct >= 100) info = '🎉 Reserva completa!';
    else if (days !== null && days > 0) info = `Faltam ${fmt(left)} • guarde ${fmt(left / Math.max(1, days / 30.44))}/mês`;
    else if (days !== null) info = `⚠️ Prazo encerrado • faltam ${fmt(left)}`;
    return `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${pct >= 100 ? '🏆' : '🎯'} ${escapeHtml(g.name)}</h3>
          <div class="row-actions">
            <button class="btn btn-sm btn-outline" onclick="openGoalDeposit(${g.id})">＋ Valor</button>
            <button class="icon-btn" onclick="deleteRecord('goals',${g.id})" aria-label="Excluir">🗑️</button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:var(--sp-2)">
          <span style="color:var(--c-primary);font-weight:700">${fmt(g.current)}</span>
          <span style="color:var(--text-3)">de ${fmt(g.target)}${g.deadline ? ' • até ' + fmtDate(g.deadline) : ''}</span>
        </div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div style="display:flex;justify-content:space-between;margin-top:var(--sp-2);font-size:12px;color:var(--text-3)">
          <span>${info}</span><b style="color:var(--c-primary)">${pct.toFixed(0)}%</b>
        </div>
      </div>`;
  }).join('');
}

let depositGoalId = null;
function openGoalDeposit(id) {
  const g = APP.goals.find(x => x.id === id);
  if (!g) return;
  depositGoalId = id;
  $('gdName').textContent = g.name;
  $('gdValue').value = '';
  openModal('modalGoalDeposit');
  setTimeout(() => $('gdValue').focus(), 200);
}

function confirmGoalDeposit(e) {
  e.preventDefault();
  const g = APP.goals.find(x => x.id === depositGoalId);
  if (!g) return;
  const v = num('gdValue');
  const withdraw = e.submitter && e.submitter.dataset.op === 'withdraw';
  g.current = Math.max(0, +(g.current + (withdraw ? -v : v)).toFixed(2));
  persist();
  renderGoals();
  renderAchievements();
  closeModal('modalGoalDeposit');
  showToast(withdraw ? '➖ Valor retirado' : '💰 Valor guardado!', 'success');
  if (g.current >= g.target && g.target > 0) { showToast('🏆 Reserva "' + g.name + '" completa!', 'success'); vibrate([100, 50, 100, 50, 200]); }
}

/* =====================================================
   CONQUISTAS
   ===================================================== */
function renderAchievements() {
  const c = $('achievementsGrid');
  if (!c) return;
  let unlocked = 0;
  c.innerHTML = ACHIEVEMENTS.map(a => {
    let is = false;
    try { is = a.check(APP); } catch (e) {}
    if (is) unlocked++;
    return `
      <div class="ach ${is ? 'on' : ''}">
        <div style="font-size:32px;margin-bottom:var(--sp-1)">${a.icon}</div>
        <div style="font-weight:700;font-size:13px">${a.name}</div>
        <div style="font-size:11px;color:var(--text-3)">${a.desc}</div>
      </div>`;
  }).join('');
  $('achCount').textContent = `${unlocked}/${ACHIEVEMENTS.length}`;
  const levels = ['Iniciante', 'Aprendiz', 'Cuidadoso', 'Organizado', 'Mestre', 'Lenda', 'Lenda'];
  $('userLevel').textContent = levels[Math.min(levels.length - 1, Math.floor(unlocked / 2))];
}

/* =====================================================
   CHECKLIST
   ===================================================== */
function renderChecklist() {
  const c = $('checklistItems');
  if (!c) return;
  c.innerHTML = checklistItems().map((item, i) => {
    const on = APP.checklist.includes(i);
    return `
      <div class="checklist-item ${on ? 'checked' : ''}" onclick="toggleCheckItem(${i})">
        <div class="checklist-checkbox">${on ? '✓' : ''}</div>
        <div class="checklist-text">${item}</div>
      </div>`;
  }).join('');
  const st = $('checklistStatus');
  st.textContent = `${APP.checklist.length}/${checklistItems().length}`;
  st.className = 'badge ' + (APP.checklist.length === checklistItems().length ? 'badge-success' : APP.checklist.length > 0 ? 'badge-warning' : 'badge-danger');
  const log = (APP.checklistLog || []).slice(-7).reverse();
  $('checklistLog').innerHTML = log.length ? log.map(l => `
    <div class="kv"><span>${fmtDate(l.date)}</span><b style="color:${l.done >= l.total ? 'var(--c-success)' : 'var(--c-warning)'}">${l.done}/${l.total}</b></div>`).join('')
    : '<div class="list-item-subtitle">Nenhum checklist salvo ainda.</div>';
}

function toggleCheckItem(i) {
  const idx = APP.checklist.indexOf(i);
  if (idx >= 0) APP.checklist.splice(idx, 1);
  else APP.checklist.push(i);
  APP.checklistDate = todayStr();
  renderChecklist();
  persist();
  vibrate(20);
}

function checkAllItems() {
  APP.checklist = checklistItems().map((_, i) => i);
  renderChecklist();
  vibrate(20);
}

function saveChecklist() {
  const today = todayStr();
  APP.checklistLog = (APP.checklistLog || []).filter(l => l.date !== today);
  APP.checklistLog.push({ date: today, done: APP.checklist.length, total: checklistItems().length });
  APP.checklistLog = APP.checklistLog.slice(-60);
  persist();
  renderChecklist();
  renderAchievements();
  const missing = checklistItems().length - APP.checklist.length;
  showToast(missing ? `⚠️ Checklist salvo com ${missing} item(ns) pendente(s)` : '✅ Tudo verificado. Boa viagem!', missing ? 'warning' : 'success');
  vibrate([50, 50, 50]);
}

/* =====================================================
   EQUIPAMENTOS
   ===================================================== */
function epiMonthsLeft(ep) {
  const bought = parseDate(ep.date);
  if (isNaN(bought)) return ep.validity;
  const exp = new Date(bought);
  exp.setMonth(exp.getMonth() + (+ep.validity || 0));
  return (exp - new Date()) / (30.44 * 86400000);
}
function epiExpiry(ep) {
  const d = parseDate(ep.date);
  if (isNaN(d)) return null;
  d.setMonth(d.getMonth() + (+ep.validity || 0));
  return todayStr(d);
}

function createEpi(e) {
  e.preventDefault();
  APP.epis.push({
    id: uid(),
    type: $('epiType').value,
    date: $('epiDate').value || todayStr(),
    validity: num('epiValidity') || 12,
    value: num('epiValue')
  });
  persist();
  afterDataChange();
  closeModal('modalNewEpi');
  e.target.reset();
  $('epiValidity').value = 12;
  showToast('🦺 Salvo!', 'success');
  vibrate([50, 50, 50]);
}

function renderEpis() {
  const c = $('episGrid');
  if (!c) return;
  if (!APP.epis.length) {
    c.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><div class="empty-state-icon">🪖</div><div class="empty-state-title">Nenhum equipamento</div><div class="empty-state-text">Capacetes devem ser trocados a cada 3-5 anos ou após qualquer queda. O valor pago entra nos gastos.</div></div>';
    return;
  }
  c.innerHTML = APP.epis.map(ep => {
    const left = epiMonthsLeft(ep);
    const status = left > 3 ? 'success' : left > 0 ? 'warning' : 'danger';
    const txt = left > 0 ? Math.ceil(left) + ' meses' : 'Vencido!';
    return `
      <div class="epi-card">
        <button class="icon-btn epi-del" onclick="deleteRecord('epis',${ep.id})" aria-label="Excluir">✕</button>
        <div style="font-size:32px;margin-bottom:var(--sp-1)">${EPI_ICONS[ep.type] || '🦺'}</div>
        <div style="font-weight:700;font-size:13px;margin-bottom:4px">${EPI_NAMES[ep.type] || escapeHtml(ep.type)}</div>
        <div style="font-size:11px;color:var(--text-3);margin-bottom:6px">Desde ${fmtDate(ep.date)}${ep.value ? ' • ' + fmt(ep.value) : ''}</div>
        <span class="badge badge-${status}">${txt}</span>
      </div>`;
  }).join('');
}

/* =====================================================
   RESUMO ANUAL
   ===================================================== */
let annualYear = new Date().getFullYear();
function changeAnnualYear(d) {
  annualYear += d;
  renderAnnual();
}

function renderAnnual() {
  if (!$('annTotal')) return;
  const ys = String(annualYear);
  $('annualYear').textContent = annualYear;
  const costs = allCosts().filter(c => c.date.slice(0, 4) === ys);
  const total = sum(costs, c => c.value);
  const isCurrent = annualYear === new Date().getFullYear();
  const months = isCurrent ? new Date().getMonth() + 1 : 12;
  const km = kmInRange([ys + '-01-01', ys + '-12-31']);
  $('annTotal').textContent = fmt(total);
  $('annAvg').textContent = fmt(total / months);
  $('annKm').textContent = fmtKm(km);
  $('annCostKm').textContent = km > 0 && total > 0 ? fmt(total / km) : '—';
  const md = Array(12).fill(0);
  costs.forEach(c => { md[parseInt(c.date.slice(5, 7), 10) - 1] += c.value; });
  const mx = Math.max(...md, 1);
  const budget = APP.settings.monthlyBudget;
  $('annualMonths').innerHTML = MONTHS.map((m, i) => `
    <div class="annual-month">
      <div class="annual-month-name">${m}</div>
      <div class="annual-month-bar"><div class="annual-month-fill" style="width:${(md[i] / mx) * 100}%${budget && md[i] > budget ? ';background:var(--c-danger)' : ''}"></div></div>
      <div class="annual-month-value">${fmt(md[i])}</div>
    </div>`).join('');
  setTimeout(renderAnnualChart, 30);
}

function renderAnnualChart() {
  const canvas = $('annualChart');
  if (!canvas || !canvas.offsetParent) return;
  const ctx = prepCanvas(canvas);
  const ys = String(annualYear);
  const cat = costsByCat(allCosts().filter(c => c.date.slice(0, 4) === ys));
  const keys = Object.keys(CAT_INFO);
  const vals = keys.map(k => cat[k]);
  if (sum(vals) === 0) { drawEmpty(ctx, canvas, 'Sem gastos em ' + ys); return; }
  drawDoughnut(ctx, canvas, keys.map(k => CAT_INFO[k].name), vals, keys.map(k => CAT_INFO[k].color));
}

/* =====================================================
   SIMULADOR
   ===================================================== */
function fillSimulatorFromData() {
  const range = [addDays(todayStr(), -365), todayStr()];
  const costs = allCosts().filter(c => inRange(c.date, range) && c.cat === 'maint');
  const first = odometerReadings()[0];
  const monthsSpan = first ? Math.max(1, Math.min(12, daysBetween(first.date, todayStr()) / 30.44)) : 12;
  const kpd = kmPerDay();
  $('simCurrentMaint').value = costs.length ? Math.round(sum(costs, c => c.value) / monthsSpan) : '';
  $('simCurrentCons').value = +currentConsumption().toFixed(1) || '';
  if (kpd) $('simKmMonth').value = Math.round(kpd * 30);
  showToast(kpd ? '📥 Dados preenchidos' : '📥 Preenchido (registre km para estimar o uso mensal)', 'success');
}

function simulateMotoSwap() {
  const cv = num('simCurrentVal');
  const cm = num('simCurrentMaint');
  const cc = num('simCurrentCons');
  const nv = num('simNewVal');
  const nm = num('simNewMaint');
  const nc = num('simNewCons');
  const kmMonth = num('simKmMonth');
  const fp = APP.settings.fuelPrice;
  const fuelCur = cc > 0 ? kmMonth / cc * fp : 0;
  const fuelNew = nc > 0 ? kmMonth / nc * fp : 0;
  const invest = nv - cv;
  const sav = (cm + fuelCur) - (nm + fuelNew);
  const pay = sav > 0 ? Math.ceil(invest / sav) : Infinity;
  const r = $('simResult');
  r.className = 'card mt-4';
  r.innerHTML = `
    <div class="card-header"><h3 class="card-title">📊 Resultado</h3></div>
    <div style="font-size:13px">
      <div class="kv"><span>Investimento</span><b>${fmt(invest)}</b></div>
      ${kmMonth ? `<div class="kv"><span>Combustível/mês (atual → nova)</span><b>${fmt(fuelCur)} → ${fmt(fuelNew)}</b></div>` : ''}
      <div class="kv"><span>Custo mensal (atual → nova)</span><b>${fmt(cm + fuelCur)} → ${fmt(nm + fuelNew)}</b></div>
      <div class="kv"><span>Economia mensal</span><b style="color:${sav > 0 ? 'var(--c-success)' : 'var(--c-danger)'}">${fmt(sav)}</b></div>
      <div class="kv"><span>Retorno do investimento</span><b>${invest <= 0 ? 'Imediato' : pay === Infinity ? 'Nunca' : pay + ' meses'}</b></div>
      <div class="kv"><span>Economia/ano</span><b>${fmt(sav * 12)}</b></div>
    </div>
    <div style="margin-top:var(--sp-3);padding:var(--sp-3);background:${invest <= 0 || pay <= 24 ? 'rgba(16,185,129,.1)' : 'rgba(245,158,11,.1)'};border-radius:var(--r-m);font-size:13px">
      <b>${invest <= 0 ? '✅ Troca sem custo extra!' : pay <= 24 ? '✅ Pode valer a pena' : pay === Infinity ? '❌ Não compensa financeiramente' : '⚠️ Avalie com cuidado'}</b>
      <div style="color:var(--text-2);margin-top:4px">
        ${invest <= 0 ? 'A venda da atual cobre a nova.' : pay <= 24 ? 'A economia paga a diferença em até 2 anos.' : pay === Infinity ? 'Os custos mensais da nova não são menores.' : 'Retorno em ' + pay + ' meses.'}
      </div>
    </div>`;
  vibrate([50, 50, 50]);
}

/* =====================================================
   HISTÓRICO
   ===================================================== */
let histFilter = 'all';
function setHistFilter(f, el) {
  histFilter = f;
  document.querySelectorAll('#histTabs .tab').forEach(t => t.classList.remove('active'));
  if (el) el.classList.add('active');
  renderHistory();
}

function renderHistory() {
  const c = $('historyList');
  if (!c) return;
  const q = ($('histSearch').value || '').trim().toLowerCase();
  let list = allCosts();
  if (histFilter !== 'all') list = list.filter(x => x.cat === histFilter);
  if (q) list = list.filter(x => [x.label, x.sub, fmtDate(x.date), fmt(x.value), CAT_INFO[x.cat].name].join(' ').toLowerCase().includes(q));
  $('histSummary').textContent = `${list.length} lançamento(s) • total ${fmt(sum(list, x => x.value))}`;
  if (!list.length) {
    c.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📜</div><div class="empty-state-title">Nada encontrado</div></div>';
    return;
  }
  let html = '', lastMonth = '';
  list.slice(0, 300).forEach(x => {
    const mk = monthKey(x.date);
    if (mk !== lastMonth) {
      const mt = sum(list.filter(y => monthKey(y.date) === mk), y => y.value);
      html += `<div class="section-title" style="display:flex;justify-content:space-between;margin-top:var(--sp-3)"><span>${monthLabel(mk)}</span><span>${fmt(mt)}</span></div>`;
      lastMonth = mk;
    }
    html += costRow(x);
  });
  if (list.length > 300) html += '<div class="list-item-subtitle text-center">Mostrando os 300 mais recentes. Use a busca ou exporte o CSV.</div>';
  c.innerHTML = html;
}

function csvCell(v) {
  const s = String(v === undefined || v === null ? '' : v);
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function csvNum(v) { return (Number(v) || 0).toFixed(2).replace('.', ','); }

function exportCSV() {
  const rows = [['Data', 'Categoria', 'Descrição', 'Detalhes', 'Km', 'Litros', 'Valor (R$)']];
  allCosts().forEach(x => {
    const rec = x.src === 'fuel' ? APP.fuel.find(f => f.id === x.id) : x.src === 'maintenance' ? APP.maintenance.find(m => m.id === x.id) : null;
    rows.push([fmtDate(x.date), CAT_INFO[x.cat].name, x.label, x.sub || '', rec && rec.km ? rec.km : '', x.src === 'fuel' && rec ? fmtNum(rec.liters, 2) : '', csvNum(x.value)]);
  });
  const csv = '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
  saveFile(`motogestao_gastos_${todayStr()}.csv`, 'text/csv', csv);
  vibrate([50, 50, 50]);
}

/* =====================================================
   PDF / RELATÓRIO
   ===================================================== */
function setPdfPeriod(p) {
  const today = todayStr();
  $('pdfStart').dataset.touched = '1';
  if (p === 'lastmonth') {
    const start = addMonths(today.slice(0, 8) + '01', -1);
    $('pdfStart').value = start;
    $('pdfEnd').value = addDays(today.slice(0, 8) + '01', -1);
    return;
  }
  if (p === 'all') {
    const first = allCosts().slice(-1)[0];
    $('pdfStart').value = first ? first.date : today;
    $('pdfEnd').value = today;
    return;
  }
  $('pdfStart').value = periodRange(p)[0];
  $('pdfEnd').value = today;
}

function generatePDF() {
  const start = $('pdfStart').value;
  const end = $('pdfEnd').value;
  if (!start || !end) { showToast('⚠️ Selecione o período', 'warning'); return; }
  if (start > end) { showToast('⚠️ Data inicial maior que a final', 'warning'); return; }
  const range = [start, end];
  const costs = allCosts().filter(c => inRange(c.date, range));
  if (!costs.length) { showToast('⚠️ Sem gastos no período', 'warning'); return; }
  const cat = costsByCat(costs);
  const total = sum(costs, c => c.value);
  const km = kmInRange(range);
  const s = APP.settings;
  const e = escapeHtml;
  const asc = arr => arr.slice().sort((a, b) => a.date.localeCompare(b.date));
  const fuel = asc(APP.fuel.filter(f => inRange(f.date, range)));
  const maint = asc(APP.maintenance.filter(m => inRange(m.date, range)));
  const docs = asc(costs.filter(c => c.cat === 'docs'));
  const other = asc(costs.filter(c => c.cat === 'other'));
  const liters = sum(fuel, f => f.liters);
  const cons = realConsumption();
  const moto = [s.model, s.plate, s.year].filter(Boolean).join(' • ');
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relatório MotoGestão ${fmtDate(start)} a ${fmtDate(end)}</title>
<style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:12px}h1{color:#6366f1;margin:0 0 4px}h2{color:#4f46e5;border-bottom:2px solid #6366f1;padding-bottom:4px;margin-top:24px;font-size:15px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{padding:6px 8px;text-align:left;border-bottom:1px solid #e2e8f0}th{background:#f1f5f9;font-weight:700}td.r,th.r{text-align:right}.sum{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}.sum-i{background:#f8fafc;padding:12px;border-radius:8px;text-align:center;border-left:4px solid #6366f1}.sum-v{font-size:18px;font-weight:800;color:#6366f1}.sum-l{color:#64748b;font-size:10px;margin-top:4px;text-transform:uppercase}.muted{color:#64748b}@media print{body{padding:0}}</style></head><body>
<h1>${vehInfo().icon} Relatório de gastos ${isCar() ? 'do carro' : 'da moto'}</h1>
<div class="muted">${moto ? e(moto) + ' • ' : ''}${e(APP.user?.name || '')} • Período: ${fmtDate(start)} a ${fmtDate(end)} • Odômetro atual: ${fmtKm(s.currentKm)} km • Gerado em ${new Date().toLocaleString('pt-BR')}</div>
<div class="sum">
<div class="sum-i"><div class="sum-v">${fmt(total)}</div><div class="sum-l">Gasto total</div></div>
<div class="sum-i"><div class="sum-v">${fmtKm(km)} km</div><div class="sum-l">Rodados no período</div></div>
<div class="sum-i"><div class="sum-v">${km > 0 ? fmt(total / km) : '—'}</div><div class="sum-l">Custo por km</div></div>
</div>
<h2>📊 Resumo por categoria</h2><table>
${Object.keys(CAT_INFO).map(k => `<tr><td>${CAT_INFO[k].icon} ${CAT_INFO[k].name}</td><td class="r">${fmt(cat[k])}</td><td class="r muted">${total ? (cat[k] / total * 100).toFixed(0) : 0}%</td></tr>`).join('')}
<tr><th>Total</th><th class="r">${fmt(total)}</th><th></th></tr>
<tr><td>Combustível: litros / preço médio</td><td class="r">${fmtNum(liters)} L</td><td class="r">${liters ? fmt(cat.fuel / liters) + '/L' : '—'}</td></tr>
<tr><td>Consumo médio medido</td><td class="r" colspan="2">${cons ? fmtNum(cons) + ' km/L' : '—'}</td></tr></table>
${maint.length ? `<h2>🔧 Manutenções (${maint.length})</h2><table><tr><th>Data</th><th>Serviço</th><th>Oficina / obs.</th><th class="r">Km</th><th class="r">Valor</th></tr>${maint.map(m => `<tr><td>${fmtDate(m.date)}</td><td>${e(m.type)}</td><td>${e([m.place, m.notes].filter(Boolean).join(' • '))}</td><td class="r">${m.km ? fmtKm(m.km) : ''}</td><td class="r">${fmt(m.value)}</td></tr>`).join('')}</table>` : ''}
${fuel.length ? `<h2>⛽ Abastecimentos (${fuel.length})</h2><table><tr><th>Data</th><th>Tipo / posto</th><th class="r">Litros</th><th class="r">R$/L</th><th class="r">Km</th><th class="r">Valor</th></tr>${fuel.map(f => `<tr><td>${fmtDate(f.date)}</td><td>${e([FUEL_NAMES[f.fuelType], f.station].filter(Boolean).join(' • '))}</td><td class="r">${fmtNum(f.liters, 2)}</td><td class="r">${f.liters ? fmt(f.value / f.liters) : ''}</td><td class="r">${f.km ? fmtKm(f.km) : ''}</td><td class="r">${fmt(f.value)}</td></tr>`).join('')}</table>` : ''}
${docs.length ? `<h2>📄 Documentos e multas pagos (${docs.length})</h2><table><tr><th>Data</th><th>Descrição</th><th class="r">Valor</th></tr>${docs.map(x => `<tr><td>${fmtDate(x.date)}</td><td>${e(x.label)} <span class="muted">${e(x.sub)}</span></td><td class="r">${fmt(x.value)}</td></tr>`).join('')}</table>` : ''}
${other.length ? `<h2>🧾 Outras despesas (${other.length})</h2><table><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th class="r">Valor</th></tr>${other.map(x => `<tr><td>${fmtDate(x.date)}</td><td>${e(x.label)}</td><td>${e(x.sub)}</td><td class="r">${fmt(x.value)}</td></tr>`).join('')}</table>` : ''}
</body></html>`;
  printHtmlDoc(html, `Relatorio_MotoGestao_${start}_a_${end}`);
}

/* Gera o PDF de uma página HTML: no Android pela impressão do sistema ("Salvar como PDF"),
   no navegador pela janela de impressão */
function printHtmlDoc(html, title) {
  if (IS_ANDROID && window.AndroidBridge.printHtml) {
    window.AndroidBridge.printHtml(html, title);
    showToast('📄 Escolha "Salvar como PDF"', 'success');
    return;
  }
  const w = window.open('', '_blank');
  if (w) {
    w.document.write(html.replace('</body>', '<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body>'));
    w.document.close();
    showToast('📄 Gerando PDF...', 'success');
  } else {
    // pop-up bloqueado: imprime via iframe
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    document.body.appendChild(f);
    f.contentDocument.write(html);
    f.contentDocument.close();
    setTimeout(() => { f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 300);
  }
}

/* =====================================================
   LEMBRETES (notificações nativas no Android)
   ===================================================== */
function at9(dateStr) {
  const d = parseDate(dateStr);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

/* Lembretes de todos os veículos (com o nome do veículo quando há mais de um) */
function computeReminders() {
  const out = [], multi = APP.vehicles.length > 1;
  APP.vehicles.forEach(v => withVehicle(v.id, () => out.push(...computeVehicleReminders(multi ? vehicleLabel(v) : ''))));
  const now = Date.now();
  APP.epis.forEach(ep => {
    const t = at9(addDays(epiExpiry(ep), -15));
    if (t > now) out.push({ at: t, title: `🦺 ${EPI_NAMES[ep.type] || 'Equipamento'} vence em 15 dias`, text: 'Planeje a troca do equipamento.' });
  });
  out.sort((a, b) => a.at - b.at);
  return out.slice(0, 60);
}
function computeVehicleReminders(who) {
  const out = [];
  const now = Date.now();
  const add = (dateStr, title, text) => {
    if (!dateStr) return;
    const t = at9(dateStr);
    if (t > now) out.push({ at: t, title, text: who ? `${who} • ${text}` : text });
  };
  [...APP.documents.map(d => ({ d, k: 'Documento' })), ...APP.fines.map(d => ({ d, k: 'Multa' }))].forEach(({ d, k }) => {
    if (d.paid || !d.dueDate) return;
    add(addDays(d.dueDate, -7), `📄 ${k} vence em 7 dias`, `${d.desc} • ${fmt(d.value)} • vence ${fmtDate(d.dueDate)}`);
    add(d.dueDate, `🚨 ${k} vence hoje`, `${d.desc} • ${fmt(d.value)}`);
  });
  APP.maintenanceItems.forEach(item => {
    const st = maintStatus(item);
    if (!st.last || !st.dueDate || st.status === 'danger') return;
    if (!(item.dayInterval > 0 && item.dayInterval <= 30)) add(addDays(st.dueDate, -7), `🔧 ${item.name} em breve`, `Previsão para ${fmtDate(st.dueDate)} • ${st.detail.replace(/ • previsão .*$/, '')}`);
    add(st.dueDate, `🔧 Hora de fazer: ${item.name}`, 'Prazo previsto para hoje. Confira o km no app.');
  });
  return out;
}

function syncReminders() {
  if (!IS_ANDROID || !window.AndroidBridge.scheduleReminders || !APP.user) return;
  try {
    const list = APP.settings.reminders ? computeReminders() : [];
    window.AndroidBridge.scheduleReminders(JSON.stringify(list));
    // pede a permissão de notificação na primeira vez que houver algo a lembrar
    if (list.length && window.AndroidBridge.requestNotificationPermission && !localStorage.getItem('mg7_notif_asked')) {
      localStorage.setItem('mg7_notif_asked', '1');
      window.AndroidBridge.requestNotificationPermission();
    }
  } catch (e) { console.warn('lembretes:', e); }
}

/* =====================================================
   ARQUIVOS: salvar / compartilhar (Android, navegador)
   ===================================================== */
function saveFile(filename, mime, content, silent) {
  if (IS_ANDROID && window.AndroidBridge.saveFile) {
    try {
      const where = String(window.AndroidBridge.saveFile(filename, mime, content));
      if (where.startsWith('ERRO')) { if (!silent) showToast('❌ ' + where, 'error'); return false; }
      if (!silent) showToast('💾 Salvo em ' + where, 'success');
      return true;
    } catch (e) { if (!silent) showToast('❌ Erro ao salvar arquivo', 'error'); return false; }
  }
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 1000);
  if (!silent) showToast('💾 Baixado: ' + filename, 'success');
  return true;
}

async function shareFile(filename, mime, content, title) {
  if (IS_ANDROID && window.AndroidBridge.shareFile) {
    try { window.AndroidBridge.shareFile(filename, mime, content, title || filename); return; } catch (e) {}
  }
  try {
    const file = new File([content], filename, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: title || filename });
      return;
    }
  } catch (e) { if (e.name === 'AbortError') return; }
  saveFile(filename, mime, content);
  showToast('📎 Arquivo baixado: anexe-o no app desejado', 'warning');
}

/* =====================================================
   BACKUP
   ===================================================== */
function getBackupJSON() {
  return JSON.stringify({
    app: 'MotoGestaoPRO',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    user: APP.user ? { name: APP.user.name, email: APP.user.email } : null,
    data: getStateData(),
    photos: photosForBackup() // fotos das peças (data URL), restauradas no aparelho
  }, null, 2);
}
function backupFilename(suffix = '') { return `motogestao_backup${suffix}_${todayStr()}.json`; }

function setupBackupUI() {
  const folderCard = $('folderCard');
  if (folderCard && (IS_ANDROID || !('showDirectoryPicker' in window))) folderCard.classList.add('hidden');
  const ab = $('autoBackup');
  if (ab) ab.checked = !!APP.autoBackup;
  const abHint = $('autoBackupHint');
  if (abHint) abHint.textContent = IS_ANDROID
    ? 'Salva uma cópia por dia na pasta Downloads/MotoGestao ao abrir o app.'
    : 'Salva automaticamente na pasta local conectada (Chrome/Edge).';
  const last = $('lastBackupInfo');
  if (last) last.textContent = APP.lastAutoBackup ? 'Último backup automático: ' + fmtDate(APP.lastAutoBackup) : '';
}

function toggleAutoBackup() {
  APP.autoBackup = $('autoBackup').checked;
  persist();
  if (APP.autoBackup) {
    APP.lastAutoBackup = '';
    maybeAutoBackup(true);
  }
  showToast(APP.autoBackup ? '🔄 Backup automático ativado' : 'Backup automático desativado', 'success');
}

function maybeAutoBackup(force) {
  if (!APP.user || !APP.autoBackup) return;
  const today = todayStr();
  if (!force && APP.lastAutoBackup === today) return;
  if (IS_ANDROID) {
    if (saveFile(backupFilename('_auto'), 'application/json', getBackupJSON(), true)) {
      APP.lastAutoBackup = today;
      persist();
      setupBackupUI();
    }
  }
}

function backupEmail() {
  shareFile(backupFilename(), 'application/json', getBackupJSON(), 'Backup MotoGestão - ' + new Date().toLocaleDateString('pt-BR'));
}

function backupDrive(type) {
  const names = { gdrive: 'Google Drive', onedrive: 'OneDrive', dropbox: 'Dropbox' };
  showToast(`☁️ Escolha "${names[type] || type}" na lista`, 'info');
  shareFile(backupFilename(), 'application/json', getBackupJSON(), 'Backup MotoGestão');
}

async function pickFolder() {
  if (!('showDirectoryPicker' in window)) {
    showToast('⚠️ Use Chrome ou Edge no computador para pasta local', 'warning');
    return;
  }
  try {
    APP.folder = await window.showDirectoryPicker({ mode: 'readwrite' });
    $('folderStatus').textContent = '📂 ' + APP.folder.name;
    $('folderStatus').style.color = 'var(--c-success)';
    showToast('📂 Conectada: ' + APP.folder.name, 'success');
    vibrate([50, 50, 50]);
  } catch (e) {
    if (e.name !== 'AbortError') showToast('❌ Erro', 'error');
  }
}

async function saveToFolder(silent) {
  if (!APP.folder) { if (silent !== true) showToast('⚠️ Escolha uma pasta', 'warning'); return; }
  try {
    const name = backupFilename();
    const fh = await APP.folder.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(getBackupJSON());
    await w.close();
    if (silent !== true) { showToast('💾 Salvo: ' + name, 'success'); vibrate([50, 50, 50]); }
  } catch (e) { if (silent !== true) showToast('❌ Erro ao salvar', 'error'); }
}

async function loadFromFolder() {
  if (!APP.folder) { showToast('⚠️ Escolha uma pasta', 'warning'); return; }
  try {
    const files = [];
    for await (const entry of APP.folder.values()) {
      if (entry.kind === 'file' && entry.name.endsWith('.json')) files.push(entry.name);
    }
    if (!files.length) { showToast('⚠️ Nenhum backup', 'warning'); return; }
    files.sort().reverse();
    const fh = await APP.folder.getFileHandle(files[0]);
    const text = await (await fh.getFile()).text();
    if (restoreBackup(text)) showToast('📥 Carregado: ' + files[0], 'success');
  } catch (e) { showToast('❌ Erro', 'error'); }
}

function disconnectFolder() {
  APP.folder = null;
  $('folderStatus').textContent = '📂 Nenhuma pasta conectada';
  $('folderStatus').style.color = 'var(--text-3)';
  showToast('❌ Desconectada', 'warning');
}

function downloadJSON() {
  saveFile(backupFilename(), 'application/json', getBackupJSON());
  vibrate([50, 50, 50]);
}

function restoreBackup(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { showToast('❌ Arquivo inválido', 'error'); return false; }
  const data = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!data || typeof data !== 'object' || (!data.settings && !Array.isArray(data.fuel) && !Array.isArray(data.maintenance))) {
    showToast('❌ Não é um backup do MotoGestão', 'error');
    return false;
  }
  const n = ['fuel', 'maintenance', 'expenses', 'documents', 'fines'].reduce((s, k) => s + (Array.isArray(data[k]) ? data[k].length : 0), 0);
  const legacyTrips = Array.isArray(data.trips) ? data.trips.length : 0;
  let msg = `Restaurar backup com ${n} registro(s) de gastos? Os dados atuais serão substituídos.`;
  if (legacyTrips) msg += `\n\n(${legacyTrips} corrida(s) da versão antiga ficam guardadas à parte e não aparecem no app.)`;
  if (!confirm(msg)) return false;
  // zera coleções antes de aplicar, para não misturar dados
  COLLECTIONS.forEach(k => { APP[k] = []; });
  APP.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  APP.vehicles = []; APP.garage = {}; APP.activeVehicle = 0; // backup antigo (um veículo só) vira o 1º veículo
  APP.schema = 0;
  applyData(data);
  persist();
  renderAll();
  syncReminders();
  restoreBackupPhotos(parsed.photos).then(n => { gcPhotos(); if (n) { renderAll(); showToast(`📷 ${n} foto(s) de peças restaurada(s)`, 'success'); } });
  vibrate([50, 50, 50]);
  return true;
}

function importJSON(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    if (restoreBackup(ev.target.result)) showToast('✅ Backup restaurado!', 'success');
    e.target.value = '';
  };
  reader.readAsText(file);
}

function clearAllData() {
  if (confirm('⚠️ Apagar TODOS os registros?') && confirm('Certeza? Esta ação não pode ser desfeita! (Dica: faça um backup antes)')) {
    ['fuel', 'maintenance', 'expenses', 'documents', 'fines', 'goals', 'epis', 'kmLog', 'stations', 'rides', 'checklist', 'checklistLog'].forEach(k => { APP[k] = []; });
    APP.maintenanceItems = defaultItemsFor(vehicleKind());
    APP.settings.currentKm = 0;
    // os outros veículos também ficam sem registros (continuam cadastrados)
    Object.values(APP.garage).forEach(g => {
      ['fuel', 'maintenance', 'expenses', 'documents', 'fines', 'kmLog', 'rides', 'checklist', 'checklistLog'].forEach(k => { g[k] = []; });
      delete g.maintenanceItems;
      if (g.settings) g.settings.currentKm = 0;
    });
    persist();
    gcPhotos();
    renderAll();
    syncReminders();
    showToast('🗑️ Apagado', 'warning');
  }
}

/* =====================================================
   CONFIGURAÇÕES
   ===================================================== */
function saveSettings(e) {
  e.preventDefault();
  const newKm = num('setKm');
  const s = APP.settings, oldGoogleKey = s.googleKey || '';
  if (newKm > 0 && newKm !== s.currentKm) {
    APP.kmLog.push({ id: uid(), date: todayStr(), km: newKm });
    s.currentKm = newKm;
  }
  Object.assign(s, {
    model: $('setModel').value.trim(),
    plate: $('setPlate').value.trim().toUpperCase(),
    year: $('setYear').value,
    cc: num('setCc'),
    bikeType: $('setBikeType').value,
    fuelSys: $('setFuelSys') ? $('setFuelSys').value : '',
    workMinSpeed: Math.max(3, Math.min(60, num('setWorkSpeed') || DEFAULT_SETTINGS.workMinSpeed)),
    radarAlert: $('setRadarAlert').checked,
    voiceNav: $('setVoiceNav') ? $('setVoiceNav').checked : s.voiceNav !== false,
    speedAlert: $('setSpeedAlert') ? $('setSpeedAlert').checked : s.speedAlert !== false,
    speedMax: $('setSpeedMax') ? Math.max(0, Math.min(250, Math.round(num('setSpeedMax')))) : +s.speedMax || 0,
    tank: num('setTank'),
    fuelPrice: num('setFuel'),
    consumption: num('setCons') || DEFAULT_SETTINGS.consumption,
    monthlyBudget: num('setBudget'),
    reminders: $('setReminders').checked,
    tripOdometer: $('setTripOdo').checked,
    tomtomKey: ($('setTomtomKey') ? $('setTomtomKey').value : s.tomtomKey || '').trim(),
    googleKey: ($('setGoogleKey') ? $('setGoogleKey').value : s.googleKey || '').trim()
  });
  applySatelliteSettings(oldGoogleKey);
  ttFail = { until: 0, why: '' };
  applyTraffic();
  APP.autoNight = $('setAutoNight').checked;
  persist();
  renderAll();
  syncReminders();
  if (s.reminders && IS_ANDROID && window.AndroidBridge.requestNotificationPermission) {
    try { window.AndroidBridge.requestNotificationPermission(); } catch (err) {}
  }
  showToast('💾 Configurações salvas!', 'success');
  vibrate([50, 50, 50]);
}

function loadSettingsForm() {
  const s = APP.settings;
  const set = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = v === undefined || v === null ? '' : v; };
  set('setModel', s.model);
  set('setPlate', s.plate);
  set('setYear', s.year);
  set('setKm', s.currentKm || '');
  set('setTank', s.tank || '');
  set('setCc', s.cc || '');
  set('setBikeType', s.bikeType || '');
  set('setFuelSys', s.fuelSys || '');
  set('setWorkSpeed', s.workMinSpeed);
  set('setTomtomKey', s.tomtomKey || '');
  set('setGoogleKey', s.googleKey || '');
  if ($('setRadarAlert')) $('setRadarAlert').checked = s.radarAlert !== false;
  if ($('setVoiceNav')) $('setVoiceNav').checked = s.voiceNav !== false;
  if ($('setSpeedAlert')) $('setSpeedAlert').checked = s.speedAlert !== false;
  renderBioSetting();
  set('setSpeedMax', +s.speedMax ? s.speedMax : '');
  if ($('setProfileHint') && !isCar()) { const pr = motoProfile(); $('setProfileHint').textContent = `Reconhecida como ${pr.cc} cc (${pr.ccFrom}) • ${MOTO_TYPES[pr.type]}. Usado na velocidade ideal e nas dicas do Especialista.`; }
  set('setFuel', s.fuelPrice);
  set('setCons', s.consumption);
  set('setBudget', s.monthlyBudget || '');
  if ($('setReminders')) $('setReminders').checked = s.reminders !== false;
  if ($('setTripOdo')) $('setTripOdo').checked = s.tripOdometer !== false;
  if ($('setAutoNight')) $('setAutoNight').checked = APP.autoNight !== false;
  if ($('remindersHint')) $('remindersHint').textContent = IS_ANDROID
    ? 'Notificação 7 dias antes e no dia (às 9h) para documentos, multas e manutenções previstas.'
    : 'No app Android você recebe notificações. Aqui no navegador os avisos aparecem no Painel.';
  if (APP.user) {
    set('profName', APP.user.name || '');
    if ($('profEmail')) $('profEmail').textContent = APP.user.email || '';
  }
  if ($('appVersion')) $('appVersion').textContent = 'MotoGestão PRO v' + APP_VERSION + (IS_ANDROID ? ' • Android' : ' • Web');
}

function saveProfile(e) {
  e.preventDefault();
  const name = $('profName').value.trim();
  const cur = $('profCurPass').value, np = $('profNewPass').value;
  const acc = getAccounts();
  const account = acc[(APP.user?.email || '').toLowerCase()];
  if (np) {
    if (!account) { showToast('Conta não encontrada', 'error'); return; }
    if (hashPassword(cur, account.salt) !== account.hash) { showToast('Senha atual incorreta', 'error'); return; }
    if (np.length < 6) { showToast('Nova senha deve ter 6+ caracteres', 'error'); return; }
    account.salt = randomSalt();
    account.hash = hashPassword(np, account.salt);
  }
  if (name) {
    APP.user.name = name;
    if (account) account.name = name;
    if (localStorage.getItem('mg5_user')) localStorage.setItem('mg5_user', JSON.stringify(APP.user));
    $('userName').textContent = name;
    $('drawerUserName').textContent = name;
  }
  saveAccounts(acc);
  $('profCurPass').value = '';
  $('profNewPass').value = '';
  showToast(np ? '🔐 Perfil e senha atualizados!' : '👤 Perfil atualizado!', 'success');
}

/* =====================================================
   VIAGENS (gravação do percurso pelo GPS)
   No Android grava num serviço nativo (continua com a tela desligada);
   no navegador grava enquanto a página está aberta.
   ===================================================== */
const TRIP_MAX_ACC = 35;     // ignora posições com precisão pior que isso (m)
const TRIP_MIN_STEP = 10;    // novo ponto a cada 10 m (ou a precisão, se maior)
const TRIP_MAX_SPEED = 70;   // m/s (252 km/h): acima disso é salto do GPS
const TRIP_MIN_KM = 0.1;     // viagens menores não são salvas
const RIDE_PURPOSES = { pessoal: '🏠 Pessoal', trabalho: '💼 Trabalho', passeio: '🏞️ Passeio' };
let rideFilter = 'all';
let rideTimer = null;
let editingRideId = null;

/* Mesmo filtro do serviço nativo (TripStore.java). Ponto: [t, lat, lng, precisão, velocidade m/s ou -1] */
function tripAcceptFix(st, f) {
  st.lastFix = f.t; st.acc = f.acc;
  st.curSpd = f.spd != null && f.spd >= 0 ? f.spd : null;
  if (st.work) { // modo trabalho: só marca o percurso andando acima da velocidade mínima
    const r = st.raw;
    let moving = st.curSpd;
    if (moving == null && r && f.t > r.t) moving = distanceM(r, f) / ((f.t - r.t) / 1000);
    st.raw = { t: f.t, lat: f.lat, lng: f.lng };
    if (moving == null || moving < (st.minSpd || 0)) return false;
  }
  if (!(f.acc <= TRIP_MAX_ACC)) return false;
  const last = st.pts[st.pts.length - 1];
  let d = 0;
  if (last) {
    d = distanceM({ lat: last[1], lng: last[2] }, f);
    const dt = (f.t - last[0]) / 1000;
    if (d < Math.max(TRIP_MIN_STEP, f.acc)) return false;
    if (dt > 0 && d / dt > TRIP_MAX_SPEED) return false;
  }
  const spd = st.curSpd != null ? Math.round(st.curSpd * 10) / 10 : -1;
  st.pts.push([f.t, +f.lat.toFixed(6), +f.lng.toFixed(6), Math.round(f.acc), spd]);
  st.dist += d; st.count = st.pts.length;
  if (spd >= 0 && spd <= TRIP_MAX_SPEED && spd > st.maxSpd) st.maxSpd = spd;
  return true;
}

/* Gravação no navegador (watchPosition); o estado fica no aparelho para sobreviver a um recarregamento */
const webTrip = {
  key: 'mg5_trip_rec', st: null, watch: null,
  load() {
    if (!this.st) { try { this.st = JSON.parse(localStorage.getItem(this.key)); } catch (e) { this.st = null; } }
    return this.st;
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.st)); } catch (e) {} },
  watchOn() {
    if (this.watch != null || !navigator.geolocation) return;
    this.watch = navigator.geolocation.watchPosition(p => {
      if (!this.st || !this.st.active) return;
      tripAcceptFix(this.st, { t: Date.now(), lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy || 0, spd: p.coords.speed });
      this.save();
    }, e => {
      if (e.code === 1 && this.st && this.st.active) { this.discard(); handleGeoError(e); renderRides(); }
    }, { enableHighAccuracy: true, maximumAge: 0 });
  },
  watchOff() { if (this.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(this.watch); this.watch = null; },
  start(opts = {}) {
    if (!navigator.geolocation) return Promise.reject({ code: 0 });
    this.st = { active: true, start: Date.now(), dist: 0, count: 0, maxSpd: 0, curSpd: null, lastFix: 0, acc: 0, pts: [] };
    if (opts.work) { this.st.work = true; this.st.minSpd = opts.minKmh / 3.6; }
    // começa do ponto em que o mapa já está (o navegador pode demorar a mandar a 1ª posição a um 2º leitor)
    if (!opts.work && typeof tm !== 'undefined' && tm.pos && Date.now() - tm.pos.t < 15000) tripAcceptFix(this.st, { t: Date.now(), lat: tm.pos.lat, lng: tm.pos.lng, acc: tm.pos.acc, spd: null });
    this.save(); this.watchOn();
    return Promise.resolve({ ok: true });
  },
  resume() { const st = this.load(); if (st && st.active) this.watchOn(); },
  status() {
    const st = this.load();
    if (!st || !st.active) return { active: false };
    const { pts, ...rest } = st;
    return rest;
  },
  stop() {
    const st = this.load();
    this.watchOff(); this.clear();
    return st && st.active ? { start: st.start, end: Date.now(), points: st.pts, work: !!st.work, byUser: true } : { empty: true };
  },
  points(from) { const st = this.load(); return st && st.pts ? st.pts.slice(from) : []; },
  discard() { this.watchOff(); this.clear(); },
  clear() { this.st = null; try { localStorage.removeItem(this.key); } catch (e) {} }
};

/* Gravação pelo app Android (TripService) */
const nativeTrip = {
  start(opts = {}) {
    return new Promise((resolve, reject) => {
      const id = 't' + (++nativeGeoSeq);
      nativeGeo[id] = { resolve, reject, timer: setTimeout(() => { if (nativeGeo[id]) { delete nativeGeo[id]; reject({ code: 3, reason: 'timeout' }); } }, 120000) };
      if (opts.work && window.AndroidBridge.tripStartWork) window.AndroidBridge.tripStartWork(id, opts.minKmh);
      else window.AndroidBridge.tripStart(id);
    });
  },
  resume() {},
  status() { try { return JSON.parse(window.AndroidBridge.tripStatus()) || {}; } catch (e) { return { active: false }; } },
  stop() { try { return JSON.parse(window.AndroidBridge.tripStop()); } catch (e) { return { empty: true }; } },
  points(from) {
    if (!window.AndroidBridge.tripPoints) return [];
    try { return JSON.parse(window.AndroidBridge.tripPoints(from)) || []; } catch (e) { return []; }
  },
  discard() { try { window.AndroidBridge.tripDiscard(); } catch (e) {} }
};
function tripRecorder() { return IS_ANDROID && window.AndroidBridge.tripStart ? nativeTrip : webTrip; }

/* ---------- cálculos ---------- */
function rideStats(pts) {
  let dist = 0, moving = 0, maxSpd = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const d = distanceM({ lat: a[1], lng: a[2] }, { lat: b[1], lng: b[2] });
    const dt = (b[0] - a[0]) / 1000;
    dist += d;
    const seg = dt > 0 ? d / dt : 0;
    if (seg >= 1) moving += dt; // parado (menos de 3,6 km/h) não conta
    const spd = b[4] >= 0 ? b[4] : seg;
    if (spd <= TRIP_MAX_SPEED && spd > maxSpd) maxSpd = spd;
  }
  return { dist, moving, maxSpd };
}

/* Simplifica o traçado (Douglas-Peucker) para guardar pouco espaço */
function simplifyRoute(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const lat0 = pts[0][0] * Math.PI / 180;
  const xy = pts.map(p => [p[1] * 111320 * Math.cos(lat0), p[0] * 110540]);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const [x1, y1] = xy[s], [x2, y2] = xy[e];
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const [x, y] = xy[i];
      let t = len2 ? ((x - x1) * dx + (y - y1) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = x - (x1 + t * dx), ey = y - (y1 + t * dy);
      const d = ex * ex + ey * ey;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (idx > 0 && maxD > tol * tol) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return pts.filter((p, i) => keep[i]);
}

/* Formato "polyline" (o mesmo do Google Maps): ~5 caracteres por ponto. Pontos [lat, lng] */
function encodeRoute(pts) {
  let out = '', pLat = 0, pLng = 0;
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  pts.forEach(([lat, lng]) => {
    const a = Math.round(lat * 1e5), b = Math.round(lng * 1e5);
    out += enc(a - pLat) + enc(b - pLng); pLat = a; pLng = b;
  });
  return out;
}
function decodeRoute(str) {
  const pts = [];
  let i = 0, lat = 0, lng = 0;
  const dec = () => { let r = 0, sh = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20 && i < str.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < (str || '').length) { lat += dec(); lng += dec(); pts.push([lat / 1e5, lng / 1e5]); }
  return pts;
}

function buildRide(data) {
  if (!data || data.empty || !Array.isArray(data.points)) return null;
  const pts = data.points.filter(p => Array.isArray(p) && p.length >= 3 && isFinite(p[1]) && isFinite(p[2]));
  const st = rideStats(pts);
  const km = st.dist / 1000;
  if (pts.length < 2 || km < TRIP_MIN_KM) return null;
  let ll = pts.map(p => [p[1], p[2]]), tol = 5, route = simplifyRoute(ll, tol);
  while (route.length > 1500) { tol *= 2; route = simplifyRoute(ll, tol); }
  const start = data.start || pts[0][0], end = Math.max(data.end || 0, pts[pts.length - 1][0]);
  const kml = currentConsumption(), price = APP.settings.fuelPrice || 0;
  return {
    id: uid(), start, end, date: todayStr(new Date(start)),
    dist: Math.round(km * 100) / 100,
    duration: Math.round((end - start) / 1000),
    moving: Math.round(st.moving),
    maxSpd: Math.round(st.maxSpd * 36) / 10,
    cost: kml > 0 && price > 0 ? Math.round(km / kml * price * 100) / 100 : 0,
    route: encodeRoute(route),
    marks: buildRideMarks(pts),
    name: '', purpose: 'pessoal'
  };
}

/* Pontos da viagem para ver no mapa com hora e velocidade (guardados junto da viagem).
   Marca: [lat, lng, segundos desde a saída, km/h (-1 = sem dado), tipo, metros desde a saída, extra]
   tipo: 0 ponto do caminho, 1 saída, 2 chegada, 3 velocidade máxima, 4 parada (extra = segundos parado) */
const MARK = { PT: 0, START: 1, END: 2, MAX: 3, STOP: 4 };
function buildRideMarks(pts) {
  const n = pts.length;
  if (n < 2) return [];
  const t0 = pts[0][0], P = p => ({ lat: p[1], lng: p[2] });
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + distanceM(P(pts[i - 1]), P(pts[i])));
  // velocidade do GPS no ponto; sem ela, a média entre o ponto anterior e o seguinte
  const spd = pts.map((p, i) => {
    if (p[4] != null && p[4] >= 0 && p[4] <= TRIP_MAX_SPEED) return p[4];
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dt = (pts[b][0] - pts[a][0]) / 1000;
    return dt > 0 ? Math.min(TRIP_MAX_SPEED, (cum[b] - cum[a]) / dt) : 0;
  });
  // um ponto marcado uma vez só; parada vale mais que velocidade máxima, que vale mais que ponto comum
  const pick = new Map(), add = (i, kind, extra) => { const o = pick.get(i); if (!o || o.kind < kind) pick.set(i, { kind, extra }); };
  const total = cum[n - 1], step = Math.max(200, total / 40);
  let next = step;
  for (let i = 1; i < n - 1; i++) if (cum[i] >= next) { add(i, MARK.PT); next = cum[i] + step; }
  for (let i = 1; i < n; i++) { // parada: muito tempo entre dois pontos quase no mesmo lugar
    const dt = (pts[i][0] - pts[i - 1][0]) / 1000;
    if (dt >= 90 && (cum[i] - cum[i - 1]) / dt < 1) add(i - 1, MARK.STOP, Math.round(dt));
  }
  let im = 0;
  spd.forEach((v, i) => { if (v > spd[im]) im = i; });
  if (spd[im] > 0) add(im, MARK.MAX);
  pick.set(0, { kind: MARK.START }); pick.set(n - 1, { kind: MARK.END });
  return [...pick.keys()].sort((a, b) => a - b).map(i => {
    const o = pick.get(i), m = [+pts[i][1].toFixed(5), +pts[i][2].toFixed(5), Math.round((pts[i][0] - t0) / 1000), i === 0 ? -1 : Math.round(spd[i] * 3.6), o.kind, Math.round(cum[i])];
    if (o.extra != null) m.push(o.extra);
    return m;
  });
}
/* Pontos de uma viagem salva. Viagens antigas (sem pontos guardados): hora estimada pela distância */
function rideMarksOf(r) {
  if (Array.isArray(r.marks) && r.marks.length >= 2) return { list: r.marks, est: false };
  const pts = decodeRoute(r.route);
  if (pts.length < 2) return { list: [], est: true };
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + distanceM({ lat: pts[i - 1][0], lng: pts[i - 1][1] }, { lat: pts[i][0], lng: pts[i][1] }));
  const total = cum[cum.length - 1] || 1, dur = r.duration || 0, step = Math.max(200, total / 40), list = [];
  let next = step;
  pts.forEach((p, i) => {
    const last = i === pts.length - 1;
    if (i && !last && cum[i] < next) return;
    if (i && !last) next = cum[i] + step;
    list.push([p[0], p[1], Math.round(cum[i] / total * dur), -1, i === 0 ? MARK.START : last ? MARK.END : MARK.PT, Math.round(cum[i])]);
  });
  return { list, est: true };
}
const rideAvg = r => r.moving > 0 ? r.dist / (r.moving / 3600) : 0;

/* Soma os km ao odômetro; o arredondamento sobra para a próxima viagem */
function applyRideOdometer(ride) {
  if (APP.settings.tripOdometer === false || !(APP.settings.currentKm > 0)) return;
  const carry = APP.rides.reduce((s, r) => s + (r.odoKm != null ? r.dist - r.odoKm : 0), 0);
  const add = Math.max(0, Math.round(ride.dist + carry));
  ride.odoKm = add;
  if (!add) return;
  const km = APP.settings.currentKm + add;
  const entry = { id: uid(), date: ride.date, km, rideId: ride.id };
  APP.kmLog.push(entry);
  APP.kmLog = APP.kmLog.slice(-KMLOG_MAX);
  ride.kmLogId = entry.id;
  bumpKm(km);
}

/* ---------- ações ---------- */
const WORK_KEY = 'mg5_work'; // modo trabalho ligado pelo usuário (religa se o Android parar o serviço)
const workWanted = () => { try { return localStorage.getItem(WORK_KEY) === '1'; } catch (e) { return false; } };
function setWorkWanted(on) { try { if (on) localStorage.setItem(WORK_KEY, '1'); else localStorage.removeItem(WORK_KEY); } catch (e) {} }

function startWork() { return startRide({ work: true }); }

async function startRide(opts = {}) {
  const rec = tripRecorder();
  const st = rec.status();
  if (st.pending) { finishRide(); return; } // encerrada pela notificação: salva antes de começar outra
  if (st.active) { navigateTo('rides'); return; }
  // rota acima de 90 km ainda não conferida: mostra o checklist de segurança antes
  if (!opts.work && !opts.skipSafety && needsSafety()) { openSafety('start'); return; }
  const work = !!opts.work, minKmh = APP.settings.workMinSpeed || DEFAULT_SETTINGS.workMinSpeed;
  const btn = $(work ? 'tmWorkBtn' : 'tmStartBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Iniciando...'; }
  try {
    const r = await rec.start(work ? { work: true, minKmh } : {});
    setWorkWanted(work);
    vibrate([60, 40, 60]);
    if (!opts.silent) showToast(work ? `💼 Modo trabalho ligado: o percurso é marcado quando você passa de ${minKmh} km/h` : '🛰️ Gravando a viagem. Boa viagem!', 'success');
    if (tm.map && tm.pos) setMapFollow(true);
    if (r && r.approx) showToast('⚠️ Só a localização aproximada foi permitida: permita "Localização precisa" para gravar o percurso', 'warning');
    ensureRideTimer();
  } catch (e) {
    handleGeoError(e);
  }
  renderRides();
}

function stopRide() {
  const work = !!tripRecorder().status().work;
  if (!confirm(work ? 'Desligar o modo trabalho e salvar o percurso?' : 'Encerrar e salvar a viagem?')) return;
  setWorkWanted(false);
  finishRide();
}

function discardRide() {
  if (!confirm('Descartar esta viagem? O percurso gravado será apagado.')) return;
  setWorkWanted(false);
  tripRecorder().discard();
  stopRideTimer();
  renderRides();
  showToast('🗑️ Viagem descartada', 'warning');
}

function finishRide() {
  const data = tripRecorder().stop();
  stopRideTimer();
  // modo trabalho parado pelo Android (não pelo usuário): salva o que foi gravado e religa
  const resumeWork = !!(data && data.work && data.byUser === false && workWanted());
  if (resumeWork) setTimeout(() => startRide({ work: true, silent: true }).then(() => showToast('💼 Modo trabalho continua ligado', 'info')), 300);
  const ride = buildRide(data);
  if (!ride) {
    renderRides();
    if (!resumeWork && (!data || !data.empty)) showToast(data && data.work ? 'Modo trabalho desligado: nenhum trecho acima da velocidade mínima' : 'Viagem muito curta (menos de 100 m): não foi salva', 'warning');
    return;
  }
  if (data.work) { ride.purpose = 'trabalho'; ride.work = true; ride.name = 'Trabalho ' + fmtDate(ride.date).slice(0, 5); }
  if (tm.plan) { ride.destName = tm.plan.dest.name; clearRoute(true); } // viagem terminou: rota cumprida
  applyRideOdometer(ride);
  APP.rides.push(ride);
  persist();
  afterDataChange();
  vibrate([50, 50, 50]);
  showToast(`🏁 ${ride.work ? 'Percurso de trabalho salvo' : 'Viagem salva'}: ${fmtNum(ride.dist)} km${ride.odoKm ? ` • odômetro ${fmtKm(APP.settings.currentKm)} km` : ''}`, 'success');
  if (!resumeWork) openRide(ride.id);
}

/* Atualiza a tela a cada 2 s enquanto grava; salva a viagem encerrada pela notificação */
function rideTick() {
  if (!APP.user) return;
  const st = tripRecorder().status();
  if (st.pending) { finishRide(); return; }
  updateRideLive(st);
  if (!st.active) { stopRideTimer(); try { updateSpeedHud(); } catch (e) {} }
}
function ensureRideTimer() {
  if (!rideTimer) rideTimer = setInterval(rideTick, 2000);
  rideTick();
}
function stopRideTimer() { clearInterval(rideTimer); rideTimer = null; updateRideBar({ active: false }); if (typeof tm !== 'undefined' && tm.me) updateMeMarker(); }
function initRides() {
  const rec = tripRecorder();
  rec.resume();
  const st = rec.status();
  if (st.active || st.pending) ensureRideTimer();
  // modo trabalho que ficou desligado sem o usuário encerrar (ex.: celular reiniciou): religa
  else if (workWanted()) setTimeout(() => startRide({ work: true, silent: true }).then(() => { if (tripRecorder().status().active) showToast('💼 Modo trabalho religado', 'info'); }), 800);
}

/* ---------- tela ---------- */
function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
  if (h) return `${h}h${String(m).padStart(2, '0')}`;
  if (m) return `${m} min`;
  return `${sec} s`;
}
function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  return `${Math.floor(sec / 3600)}:${String(Math.floor(sec % 3600 / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}
function fmtHour(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

function gpsSignalText(st) {
  const now = Date.now();
  if (st.approx) return '⚠️ Só localização aproximada permitida: o percurso não será gravado';
  if (!st.lastFix || now - st.lastFix > 15000) return '📡 Aguardando sinal do GPS... (fique em local aberto)';
  if (st.acc > TRIP_MAX_ACC) return `📡 Sinal fraco (±${Math.round(st.acc)} m): pontos ignorados até melhorar`;
  return `📡 GPS ok (±${Math.round(st.acc)} m)`;
}

function updateRideBar(st) {
  const bar = $('rideBar');
  if (!bar) return;
  const show = !!st.active && currentPage !== 'rides';
  bar.classList.toggle('hidden', !show);
  if (show) $('rideBarText').textContent = `Gravando viagem • ${fmtNum(st.dist / 1000)} km • ${fmtClock((Date.now() - st.start) / 1000)}`;
}

/* Pontos da viagem em gravação para o mini mapa (busca só os novos a cada atualização) */
let liveRoute = { start: 0, pts: [] };
function syncLivePoints(st) {
  if (liveRoute.start !== st.start) liveRoute = { start: st.start, pts: [] };
  const more = tripRecorder().points(liveRoute.pts.length);
  if (Array.isArray(more) && more.length) more.forEach(p => liveRoute.pts.push(p));
  return liveRoute.pts;
}

function updateRideLive(st) {
  updateRideBar(st);
  const el = $('rideLive');
  if (!el) return;
  if (!st.active) {
    if (el.dataset.mode !== 'idle') renderRideLiveIdle();
    return;
  }
  if (el.dataset.mode !== 'live') {
    el.dataset.mode = 'live';
    el.innerHTML = `
      <div class="ride-rec">${st.work ? '💼 <b>Modo trabalho</b> •' : '<span class="rec-dot"></span>'} <span id="rlSince"></span></div>
      <div class="ride-big"><span id="rlDist">0,00</span> <small>km</small></div>
      <div class="st-grid ride-grid">
        <div><span>Tempo</span><b id="rlTime">0:00:00</b></div>
        <div><span>Agora</span><b id="rlCur">0 km/h</b></div>
        <div><span>Máxima</span><b id="rlMax">0 km/h</b></div>
        <div><span>Média</span><b id="rlAvg">—</b></div>
        <div><span>Combustível</span><b id="rlFuel">—</b></div>
        <div><span>Autonomia</span><b id="rlRange">—</b></div>
      </div>
      <p class="hint" style="margin:var(--sp-2) 0 0" id="rlIdeal"></p>
      <p class="hint" style="margin:var(--sp-2) 0 var(--sp-3)" id="rlSignal"></p>
      <div class="form-row">
        <button class="btn btn-secondary" onclick="discardRide()">🗑️ Descartar</button>
        <button class="btn btn-danger" onclick="stopRide()">⏹️ ${st.work ? 'Desligar' : 'Encerrar'}</button>
      </div>`;
  }
  const km = st.dist / 1000, pts = syncLivePoints(st);
  const mov = liveMovingSec(pts);
  $('rlAvg').textContent = mov > 30 && km > 0.2 ? Math.round(km / (mov / 3600)) + ' km/h' : '—';
  const kml = currentConsumption(), liters = kml > 0 ? km / kml : 0;
  $('rlFuel').textContent = liters > 0 ? fmtNum(liters, 2) + ' L' + (APP.settings.fuelPrice ? ' • ' + fmt(liters * APP.settings.fuelPrice) : '') : '—';
  const fr = fuelRange(APP.settings.tripOdometer === false ? 0 : km);
  $('rlRange').textContent = fr && fr.remain != null ? '~' + Math.round(fr.remain) + ' km' : fr ? 'até ' + Math.round(fr.total) + ' km' : '—';
  const ideal = idealSpeed();
  $('rlIdeal').textContent = `🎯 Velocidade ideal para ${profName()}: ${ideal.min}–${ideal.max} km/h (economia e menos desgaste)` + (st.work ? ` • marca só acima de ${Math.round((st.minSpd || 0) * 3.6) || APP.settings.workMinSpeed} km/h` : '');
  const elapsed = (Date.now() - st.start) / 1000;
  const cur = st.curSpd != null && Date.now() - st.lastFix < 10000 ? st.curSpd * 3.6 : 0;
  $('rlSince').textContent = 'Gravando desde ' + fmtHour(st.start);
  $('rlDist').textContent = fmtNum(st.dist / 1000, 2);
  $('rlTime').textContent = fmtClock(elapsed);
  $('rlCur').textContent = Math.round(cur) + ' km/h';
  $('rlMax').textContent = Math.round((st.maxSpd || 0) * 3.6) + ' km/h';
  $('rlSignal').textContent = gpsSignalText(st);
  renderMapRideBar(st);
  try { updateTripMapTrack(pts); renderRoutePanel(); updateSpeedHud(); } catch (e) { console.warn('mapa', e); } // percurso no mapa da tela
}

/* Tempo em movimento da viagem em gravação (calculado só sobre os pontos novos) */
let liveMov = { start: 0, n: 0, sec: 0 };
function liveMovingSec(pts) {
  if (liveMov.start !== liveRoute.start) liveMov = { start: liveRoute.start, n: 0, sec: 0 };
  for (let i = Math.max(1, liveMov.n); i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dt = (b[0] - a[0]) / 1000;
    if (dt > 0 && dt < 300 && distanceM({ lat: a[1], lng: a[2] }, { lat: b[1], lng: b[2] }) / dt >= 1) liveMov.sec += dt;
  }
  liveMov.n = pts.length;
  return liveMov.sec;
}

/* Botão de iniciar/encerrar em cima do mapa: o mapa ocupa quase toda a tela do celular */
function renderMapRideBar(st) {
  const el = $('tmRideBar');
  if (!el) return;
  const mode = st.active ? (st.work ? 'work' : 'live') : 'idle';
  if (el.dataset.mode !== mode) {
    el.dataset.mode = mode;
    el.innerHTML = st.active
      ? `<div class="tm-rec${st.work ? ' is-work' : ''}">${st.work ? '<span class="tm-work-tag">💼</span>' : '<span class="rec-dot"></span>'}<b id="tmRecDist"></b><span id="tmRecTime"></span><span id="tmRecSpd"></span></div>
         <button type="button" class="tm-stop" id="tmStopBtn" onclick="stopRide()">⏹️ ${st.work ? 'Desligar' : 'Encerrar'}</button>`
      : `<button type="button" class="tm-go" id="tmStartBtn" onclick="startRide()">▶️ Iniciar viagem</button>
         <button type="button" class="tm-work" id="tmWorkBtn" onclick="startWork()" title="Modo trabalho: fica ligado o dia todo">💼 Trabalho</button>`;
    layoutSheet();
  }
  if (st.active) {
    const cur = st.curSpd != null && Date.now() - st.lastFix < 10000 ? st.curSpd * 3.6 : 0;
    $('tmRecDist').textContent = fmtNum(st.dist / 1000, 2) + ' km';
    $('tmRecTime').textContent = fmtClock((Date.now() - st.start) / 1000);
    $('tmRecSpd').textContent = Math.round(cur) + ' km/h';
  }
}

function renderRideLiveIdle() {
  const el = $('rideLive');
  el.dataset.mode = 'idle';
  renderMapRideBar({ active: false });
  el.innerHTML = `
    <p class="hint" style="margin:0"><b>▶️ Iniciar viagem</b> grava do ponto A ao ponto B. Escolha o destino em "Pesquise aqui" para ver paradas, postos e radares no caminho.</p>
    <p class="hint" style="margin:var(--sp-2) 0 0"><b>💼 Trabalho</b> fica ligado o dia todo: só marca o percurso acima de ${APP.settings.workMinSpeed || 10} km/h (parado ou andando a pé não conta) e não desliga sozinho.</p>
    <p class="hint" style="margin:var(--sp-2) 0 0">${IS_ANDROID
      ? 'O app grava o percurso pelo GPS mesmo com a tela desligada. Uma notificação fica aberta enquanto grava; dá para encerrar por ela.'
      : 'No navegador a gravação para se a tela apagar ou você sair da página. Use o app Android para gravar com a tela desligada.'}</p>`;
  try { updateTripMapTrack([]); renderRoutePanel(); } catch (e) { console.warn('mapa', e); }
}

function renderRides() {
  if (typeof renderRecenterBtn === 'function') renderRecenterBtn();
  if (!$('page-rides')) return;
  if (currentPage === 'rides') { try { ensureTripMap(); } catch (e) { console.warn('mapa', e); } }
  renderMapStatus();
  const st = tripRecorder().status();
  $('rideLive').dataset.mode = '';
  updateRideLive(st);

  const bat = $('rideBattery');
  let showBat = false;
  if (IS_ANDROID && window.AndroidBridge.batteryOptimized) { try { showBat = window.AndroidBridge.batteryOptimized(); } catch (e) {} }
  bat.classList.toggle('hidden', !showBat);

  const odo = $('rideOdoHint');
  odo.textContent = APP.settings.tripOdometer === false
    ? 'Os km das viagens não estão sendo somados ao odômetro (veja em Configurações).'
    : APP.settings.currentKm > 0
      ? `Os km de cada viagem são somados ao odômetro (${fmtKm(APP.settings.currentKm)} km). O GPS pode diferir um pouco do painel: ao abastecer, informe o km do painel que o app corrige.`
      : 'Informe o km do painel (📏 Atualizar km) para o app somar os km das viagens ao odômetro.';

  const month = todayStr().slice(0, 7);
  const inMonth = APP.rides.filter(r => r.date.slice(0, 7) === month);
  const sumKm = list => sum(list, r => r.dist);
  const byPurpose = Object.keys(RIDE_PURPOSES).map(k => [k, sumKm(inMonth.filter(r => (r.purpose || 'pessoal') === k))]).filter(x => x[1] > 0);
  $('rideSummary').innerHTML = APP.rides.length ? `
    <div class="card-header"><h3 class="card-title">📅 Este mês</h3></div>
    <div class="st-grid">
      <div><span>Viagens</span><b>${inMonth.length}</b></div>
      <div><span>Distância</span><b>${fmtNum(sumKm(inMonth))} km</b></div>
      <div><span>Em movimento</span><b>${fmtDur(sum(inMonth, r => r.moving))}</b></div>
      <div><span>Combustível (estim.)</span><b>${fmt(sum(inMonth, r => r.cost || 0))}</b></div>
    </div>
    ${byPurpose.length ? `<p class="hint" style="margin:var(--sp-3) 0 0">${byPurpose.map(([k, km]) => `${RIDE_PURPOSES[k]}: ${fmtNum(km)} km`).join(' • ')}</p>` : ''}
    <p class="hint" style="margin:var(--sp-2) 0 0">Total: ${APP.rides.length} viagem(ns) • ${fmtNum(sumKm(APP.rides))} km</p>` : '';
  $('rideSummary').classList.toggle('hidden', !APP.rides.length);

  $('rideTabs').classList.toggle('hidden', !APP.rides.length);
  document.querySelectorAll('#rideTabs [data-f]').forEach(b => {
    b.classList.toggle('btn-primary', b.dataset.f === rideFilter);
    b.classList.toggle('btn-secondary', b.dataset.f !== rideFilter);
  });
  const list = APP.rides.filter(r => rideFilter === 'all' || (r.purpose || 'pessoal') === rideFilter).sort((a, b) => b.start - a.start);
  $('ridesList').innerHTML = list.length ? list.map(r => `
    <div class="list-item wrap ride-item" onclick="openRide(${r.id})">
      <div class="list-item-icon">${(RIDE_PURPOSES[r.purpose] || RIDE_PURPOSES.pessoal).split(' ')[0]}</div>
      <div class="list-item-content">
        <div class="list-item-title">${escapeHtml(r.name) || 'Viagem ' + fmtDate(r.date).slice(0, 5)}</div>
        <div class="list-item-subtitle">${fmtDate(r.date)} • ${fmtHour(r.start)}–${fmtHour(r.end)} • ${fmtDur(r.duration)} • média ${Math.round(rideAvg(r))} km/h</div>
      </div>
      <div class="row-side"><div class="list-item-value">${fmtNum(r.dist)} km</div>${r.cost ? `<div class="list-item-subtitle">${fmt(r.cost)}</div>` : ''}</div>
      <button type="button" class="ride-nav-btn" onclick="event.stopPropagation();replayRide(${r.id},'same')" title="Navegar de novo por este caminho" aria-label="Navegar de novo">🧭</button>
    </div>`).join('') : `<div class="empty-state"><div class="empty-state-icon">🛰️</div><div class="empty-state-title">${APP.rides.length ? 'Nenhuma viagem deste tipo' : 'Nenhuma viagem gravada ainda'}</div><div class="empty-state-text">Toque em ▶️ Iniciar viagem antes de sair. Os km entram sozinhos no odômetro.</div></div>`;
}

function setRideFilter(f) { rideFilter = f; renderRides(); }

function openBatterySettings() {
  if (IS_ANDROID && window.AndroidBridge.openBatterySettings) window.AndroidBridge.openBatterySettings();
}

/* ---------- detalhes da viagem e mapa ---------- */
function openRide(id) {
  const r = APP.rides.find(x => x.id === id);
  if (!r) return;
  editingRideId = r.id;
  $('rdTitle').textContent = '🛰️ ' + (r.name || 'Viagem ' + fmtDate(r.date).slice(0, 5));
  $('rdName').value = r.name || '';
  $('rdPurpose').value = r.purpose || 'pessoal';
  $('rdStats').innerHTML = `
    <div><span>Distância</span><b>${fmtNum(r.dist, 2)} km</b></div>
    <div><span>Tempo total</span><b>${fmtDur(r.duration)}</b><small>${fmtHour(r.start)} – ${fmtHour(r.end)}</small></div>
    <div><span>Em movimento</span><b>${fmtDur(r.moving)}</b></div>
    <div><span>Velocidade média</span><b>${Math.round(rideAvg(r))} km/h</b></div>
    <div><span>Velocidade máxima</span><b>${Math.round(r.maxSpd || 0)} km/h</b></div>
    <div><span>Combustível (estim.)</span><b>${r.cost ? fmt(r.cost) : '—'}</b></div>`;
  $('rdOdo').textContent = [r.destName ? '🏁 Destino: ' + r.destName : '', r.odoKm ? `📏 +${r.odoKm} km somados ao odômetro` : ''].filter(Boolean).join(' • ');
  openModal('modalRide');
  requestAnimationFrame(() => drawRideMap($('rdMap'), decodeRoute(r.route)));
}

function saveRide(e) {
  e.preventDefault();
  const r = APP.rides.find(x => x.id === editingRideId);
  if (!r) return;
  r.name = $('rdName').value.trim().slice(0, 40);
  r.purpose = RIDE_PURPOSES[$('rdPurpose').value] ? $('rdPurpose').value : 'pessoal';
  persist();
  closeModal('modalRide');
  renderRides();
  showToast('💾 Viagem salva', 'success');
}

function deleteRide() {
  const r = APP.rides.find(x => x.id === editingRideId);
  if (!r || !confirm('Excluir esta viagem?' + (r.kmLogId ? `\n\nOs ${r.odoKm} km somados ao odômetro também serão retirados.` : ''))) return;
  APP.rides = APP.rides.filter(x => x !== r);
  if (r.kmLogId) {
    const entry = APP.kmLog.find(k => k.id === r.kmLogId);
    APP.kmLog = APP.kmLog.filter(k => k.id !== r.kmLogId);
    if (entry && entry.km >= APP.settings.currentKm) {
      const rest = odometerReadings().map(x => x.km);
      APP.settings.currentKm = rest.length ? Math.max(...rest) : Math.max(0, APP.settings.currentKm - (r.odoKm || 0));
    }
  }
  persist();
  closeModal('modalRide');
  afterDataChange();
  showToast('🗑️ Viagem excluída', 'warning');
}

function openRideInMaps() {
  const r = APP.rides.find(x => x.id === editingRideId);
  if (!r) return;
  const pts = decodeRoute(r.route);
  if (pts.length < 2) return;
  const f = p => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  const n = Math.min(8, pts.length - 2), way = [];
  for (let i = 1; i <= n; i++) way.push(f(pts[Math.round(i * (pts.length - 1) / (n + 1))]));
  openExternal(`https://www.google.com/maps/dir/?api=1&origin=${f(pts[0])}&destination=${f(pts[pts.length - 1])}${way.length ? '&waypoints=' + encodeURIComponent(way.join('|')) : ''}&travelmode=driving`);
}

/* Mapa sem biblioteca: fundo do OpenStreetMap (com internet) + traçado em SVG (funciona offline) */
const mercX = lng => (lng + 180) / 360;
const mercY = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };

/* Enquadra os pontos (coordenadas Mercator 0..1) na área W×H, com zoom máximo maxZ */
function mapView(W, H, X, Y, pad, maxZ) {
  const minX = Math.min(...X), maxX = Math.max(...X), minY = Math.min(...Y), maxY = Math.max(...Y);
  let z = maxZ;
  while (z > 2 && ((maxX - minX) * 256 * 2 ** z > W - 2 * pad || (maxY - minY) * 256 * 2 ** z > H - 2 * pad)) z--;
  const scale = 256 * 2 ** z;
  return { z, scale, ox: (minX + maxX) / 2 * scale - W / 2, oy: (minY + maxY) / 2 * scale - H / 2 };
}

function mapTilesHtml(v, W, H) {
  if (navigator.onLine === false) return '';
  let tiles = '';
  const n = 2 ** v.z;
  for (let tx = Math.floor(v.ox / 256); tx <= Math.floor((v.ox + W) / 256); tx++) {
    for (let ty = Math.floor(v.oy / 256); ty <= Math.floor((v.oy + H) / 256); ty++) {
      if (ty < 0 || ty >= n) continue;
      tiles += `<img class="ride-tile" src="https://tile.openstreetmap.org/${v.z}/${((tx % n) + n) % n}/${ty}.png" style="left:${Math.round(tx * 256 - v.ox)}px;top:${Math.round(ty * 256 - v.oy)}px" alt="" onload="this.parentNode&&this.parentNode.classList.add('has-tiles')" onerror="this.remove()">`;
    }
  }
  return tiles;
}

function routeSvgInner(P, endMark) {
  if (!P.length) return '';
  const line = P.length > 1 ? `
    <polyline points="${P.join(' ')}" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>
    <polyline points="${P.join(' ')}" fill="none" stroke="#6366f1" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` : '';
  const [sx, sy] = P[0].split(','), [ex, ey] = P[P.length - 1].split(',');
  return `${line}
    <circle cx="${sx}" cy="${sy}" r="7" fill="#10b981" stroke="#fff" stroke-width="2.5"/>
    ${endMark === 'here'
      ? `<circle class="here-halo" cx="${ex}" cy="${ey}" r="16" fill="#3b82f6" opacity=".25"/><circle class="here-dot" cx="${ex}" cy="${ey}" r="8" fill="#3b82f6" stroke="#fff" stroke-width="3"/>`
      : `<circle cx="${ex}" cy="${ey}" r="7" fill="#ef4444" stroke="#fff" stroke-width="2.5"/>`}`;
}

function drawRideMap(el, pts) {
  if (!el) return;
  const W = el.clientWidth || 320, H = el.clientHeight || 240;
  if (pts.length < 2) { el.innerHTML = '<div class="ride-map-empty">Sem percurso</div>'; return; }
  const X = pts.map(p => mercX(p[1])), Y = pts.map(p => mercY(p[0]));
  const v = mapView(W, H, X, Y, 28, 17);
  const P = X.map((x, i) => `${(x * v.scale - v.ox).toFixed(1)},${(Y[i] * v.scale - v.oy).toFixed(1)}`);
  el.innerHTML = `${mapTilesHtml(v, W, H)}
    <svg class="ride-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${routeSvgInner(P, 'end')}</svg>
    <div class="ride-attr">© OpenStreetMap</div>
    <div class="ride-legend"><span style="color:#10b981">●</span> saída <span style="color:#ef4444">●</span> chegada</div>`;
}

/* =====================================================
   MAPA DA VIAGEM (ao vivo, busca de destino e rota)
   Tela no estilo de app de mapas: mapa em tela cheia, busca flutuante, botões redondos e painel
   inferior que se arrasta para cima. Mapa: Leaflet; fundo vetorial do OpenFreeMap (padrão e escuro,
   desenhado pelo MapLibre, carregado só ao abrir Viagens) ou Esri (satélite e reserva sem WebGL).
   Busca: Nominatim (OSM). Rota: OSRM do FOSSGIS (perfil carro).
   Precisa de internet para o fundo do mapa, a busca e a rota; o GPS funciona sem.
   ===================================================== */
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const ESRI_TILE = '/MapServer/tile/{z}/{y}/{x}';
const OFM_ATTR = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © OpenMapTiles © OpenStreetMap';
const ESRI_ATTR = 'Mapa © Esri';
const MAP_LAYERS = {
  padrao: { style: 'https://tiles.openfreemap.org/styles/liberty', attr: OFM_ATTR,
    raster: { url: ESRI + 'World_Street_Map' + ESRI_TILE, attr: ESRI_ATTR, max: 19 } },
  escuro: { style: 'https://tiles.openfreemap.org/styles/dark', attr: OFM_ATTR,
    raster: { url: ESRI + 'Canvas/World_Dark_Gray_Base' + ESRI_TILE, labels: ESRI + 'Canvas/World_Dark_Gray_Reference' + ESRI_TILE, attr: ESRI_ATTR, max: 16 } },
  satelite: { raster: { url: ESRI + 'World_Imagery' + ESRI_TILE, labels: [ESRI + 'Reference/World_Transportation' + ESRI_TILE, ESRI + 'Reference/World_Boundaries_and_Places' + ESRI_TILE], attr: 'Imagens © Esri, Vantor, Earthstar Geographics', max: 19 } }
};
const LAYER_KEY = 'mg5_maplayer';
const PIN_SVG = '<svg class="gm-pin" width="30" height="42" viewBox="0 0 30 42"><path d="M15 0C6.7 0 0 6.7 0 15c0 11.2 15 27 15 27s15-15.8 15-27C30 6.7 23.3 0 15 0z" fill="#ea4335"/><circle cx="15" cy="15" r="5.5" fill="#a50e0e"/></svg>';
const GEOCODE_URL = 'https://nominatim.openstreetmap.org/search';
const ROUTE_URL = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
const ROUTE_KEY = 'mg5_route';
const tm = { map: null, me: null, meAcc: null, track: null, route: null, routeCase: null, dest: null, startMark: null, tap: null, tapMark: null, base: null, labels: [], layer: 'padrao', layerSeq: 0, webgl: null, follow: true, pos: null, centered: false, plan: null, lastSearch: 0, results: [], offSince: 0, lastCalc: 0, geoErr: null, busy: false };

/* ---------- localização contínua (só com a tela de Viagens aberta) ---------- */
const locWatch = {
  on: false, id: null,
  start() {
    if (this.on) return;
    this.on = true;
    if (IS_ANDROID && window.AndroidBridge.locWatch) { window.AndroidBridge.locWatch(true); return; }
    if (!navigator.geolocation) { onMapFixError({ code: 0 }); return; }
    this.id = navigator.geolocation.watchPosition(
      p => onMapFix({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy || 0, spd: p.coords.speed, brg: p.coords.heading }),
      e => onMapFixError(e), { enableHighAccuracy: true, maximumAge: 5000 });
  },
  stop() {
    if (!this.on) return;
    this.on = false;
    if (IS_ANDROID && window.AndroidBridge.locWatch) { window.AndroidBridge.locWatch(false); return; }
    if (this.id != null && navigator.geolocation) navigator.geolocation.clearWatch(this.id);
    this.id = null;
  }
};
window.__nativeLocWatch = json => {
  let r;
  try { r = JSON.parse(json); } catch (e) { return; }
  if (r.error) onMapFixError({ code: { denied: 1, denied_forever: 1, off: 2, timeout: 3 }[r.error] || 2, reason: r.error });
  else onMapFix(r);
};
function syncLocWatch() {
  const want = !!APP.user && currentPage === 'rides' && !document.hidden;
  if (want) locWatch.start(); else locWatch.stop();
}

function onMapFix(f, fromTrack) {
  if (!isFinite(f.lat) || !isFinite(f.lng)) return;
  // gravação no navegador: as posições do mapa também entram no percurso (repetidas são descartadas pelo filtro)
  if (!fromTrack && tripRecorder() === webTrip && webTrip.st && webTrip.st.active) {
    tripAcceptFix(webTrip.st, { t: Date.now(), lat: f.lat, lng: f.lng, acc: f.acc || 0, spd: f.spd });
    webTrip.save();
  }
  // direção pelo deslocamento (quando o GPS não informa): só com movimento real, para não girar parado
  if (tm.pos && distanceM(tm.pos, f) > Math.max(8, Math.min(f.acc || 0, 30))) tm.movBrg = bearingTo(tm.pos, f);
  tm.pos = { lat: f.lat, lng: f.lng, acc: f.acc || 0, approx: !!f.approx, t: Date.now(), spd: f.spd != null && isFinite(f.spd) ? f.spd : null, brg: f.brg != null && isFinite(f.brg) ? f.brg : null };
  lastPosition = { lat: f.lat, lng: f.lng, acc: f.acc || 0 };
  if (tm.geoErr) { tm.geoErr = null; renderMapStatus(); }
  if (tm.map) {
    const ll = [f.lat, f.lng];
    if (!tm.me) {
      tm.meAcc = L.circle(ll, { radius: 1, stroke: false, fillColor: '#1a73e8', fillOpacity: 0.13, interactive: false }).addTo(tm.map);
      tm.me = L.marker(ll, { icon: L.divIcon({ className: 'gm-icon', html: '<div class="gm-me"><div class="gm-me-cone"></div><div class="gm-me-dot"></div></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(tm.map);
    }
    tm.me.setLatLng(ll);
    tm.meAcc.setLatLng(ll).setRadius(Math.min(f.acc || 0, 500));
    const meEl = tm.me.getElement && tm.me.getElement();
    if (meEl) { // cone na direção do movimento (só andando, quando o GPS informa)
      const dir = f.brg != null && isFinite(f.brg) && (f.spd == null || f.spd > 1);
      const box = meEl.querySelector('.gm-me');
      if (box) box.classList.toggle('has-dir', dir);
      if (dir) meEl.querySelector('.gm-me-cone').style.transform = `rotate(${Math.round(f.brg)}deg)`;
    }
    updateMeMarker();
    if (tm.follow) {
      if (isNavigating()) { navCamera(ll, tm.centered); tm.centered = true; } // modo viagem: câmera de navegação
      else if (!tm.centered) { centerMapOn(ll, Math.max(tm.map.getZoom(), 16), { animate: false }); tm.centered = true; }
      else centerMapOn(ll, null, { animate: true, duration: 0.5 });
    }
  }
  if (tm.pendingDest) { const d = tm.pendingDest; tm.pendingDest = null; selectDestination(d); }
  renderMapStatus();
  renderRoutePanel();
  try { navOnFix(f); } catch (e) { console.warn('nav', e); }
}

function onMapFixError(e) {
  const first = !tm.geoErr;
  tm.geoErr = e;
  renderMapStatus();
  // aviso só para permissão negada ou localização desligada (oferece abrir as configurações);
  // falhas passageiras do GPS aparecem apenas na linha de status do mapa
  if (first && e && (e.code === 1 || e.reason === 'off')) handleGeoError(e);
}

function renderMapStatus() {
  const el = $('tmStatus');
  if (!el) return;
  let txt = '';
  if (tm.geoErr) txt = geoErrorMsg(tm.geoErr);
  else if (!tm.pos) txt = '📍 Buscando sua localização...';
  else if (tm.pos.approx) txt = '⚠️ Localização aproximada: permita "Localização precisa" para o mapa seguir a moto';
  else if (tm.pos.acc > 100) txt = `📡 Sinal fraco do GPS (±${Math.round(tm.pos.acc)} m)`;
  el.textContent = txt;
  el.classList.toggle('hidden', !txt);
}

/* ---------- mapa ---------- */
function ensureTripMap() {
  if (tm.map) { setTimeout(() => tm.map && tm.map.invalidateSize(), 60); layoutSheet(); return tm.map; }
  const el = $('tripMap');
  if (!el || typeof L === 'undefined') return null;
  const lastRide = APP.rides.length ? decodeRoute(APP.rides[APP.rides.length - 1].route).pop() : null;
  const c = lastPosition ? [lastPosition.lat, lastPosition.lng] : lastRide || [-15.79, -47.88];
  tm.map = L.map(el, { center: c, zoom: lastPosition || lastRide ? 15 : 4, zoomControl: false, attributionControl: true, tap: true });
  tm.map.attributionControl.setPrefix(false);
  let saved = null;
  try { saved = localStorage.getItem(LAYER_KEY); } catch (e) {}
  setMapLayer(MAP_LAYERS[saved] ? saved : 'padrao', true);
  tm.map.on('dragstart', () => { setMapFollow(false); closeLayerMenu(); });
  // zoom com os dedos/duplo toque no modo viagem: para de seguir (aparece "Centralizar")
  tm.map.on('zoomstart', () => { if (!tm.camMoving && tm.follow && (isNavigating() || tripRecorder().status().active)) setMapFollow(false); });
  tm.map.on('click', e => onMapTap(e.latlng));
  tm.map.on('moveend', satOnMove); // data da foto de satélite / créditos do Google
  setupSheet();
  setMapFollow(true);
  const plan = loadPlan();
  if (plan) showPlan(plan, false);
  if (tm.pos) onMapFix(tm.pos);
  setTimeout(() => tm.map && tm.map.invalidateSize(), 60);
  return tm.map;
}

/* Tipo de mapa: padrão, escuro ou satélite (fica salvo no aparelho) */
function setMapLayer(name, quiet) {
  tm.layer = MAP_LAYERS[name] ? name : 'padrao';
  const cfg = MAP_LAYERS[tm.layer], seq = tm.layerSeq = (tm.layerSeq || 0) + 1;
  document.querySelectorAll('#gmLayers [data-layer]').forEach(b => b.classList.toggle('active', b.dataset.layer === tm.layer));
  if (!quiet) {
    try { localStorage.setItem(LAYER_KEY, tm.layer); } catch (e) {}
    closeLayerMenu();
  }
  if (!tm.map) return;
  removeBaseLayers();
  resetAttribution();
  applyTraffic(); // trânsito por cima (estilo escuro no mapa escuro)
  if (cfg.style && webglOk()) {
    loadMapLibre().then(ok => {
      if (seq !== tm.layerSeq || !tm.map) return;
      if (!ok) { addRasterBase(cfg.raster); return; }
      resetAttribution();
      try {
        tm.base = L.maplibreGL({ style: cfg.style, attribution: cfg.attr }).addTo(tm.map);
        const gl = tm.base.getMaplibreMap();
        let styleOk = false;
        gl.once('styledata', () => { styleOk = true; });
        // estilo não carregou (sem internet, servidor fora): usa o mapa de ruas da Esri
        gl.on('error', () => { if (!styleOk && seq === tm.layerSeq && tm.base && tm.base.getMaplibreMap) { removeBaseLayers(); resetAttribution(); addRasterBase(cfg.raster); } });
      } catch (e) { removeBaseLayers(); resetAttribution(); addRasterBase(cfg.raster); }
    });
  } else if (tm.layer === 'satelite') addSatelliteBase(seq, cfg); // Esri (com a data da foto) ou Google
  else addRasterBase(cfg.raster);
}
function addRasterBase(r) {
  if (!tm.map) return;
  tm.base = L.tileLayer(r.url, { maxZoom: 20, maxNativeZoom: r.max, attribution: r.attr }).addTo(tm.map);
  if (!tm.map.getPane('gmLabels')) { tm.map.createPane('gmLabels'); tm.map.getPane('gmLabels').style.zIndex = 350; tm.map.getPane('gmLabels').style.pointerEvents = 'none'; }
  tm.labels = [].concat(r.labels || []).map(u => L.tileLayer(u, { maxZoom: 20, maxNativeZoom: r.max, pane: 'gmLabels' }).addTo(tm.map));
}
function resetAttribution() {
  if (tm.map.attributionControl) tm.map.attributionControl.remove();
  tm.map.attributionControl = L.control.attribution({ prefix: false }).addTo(tm.map);
}
function removeBaseLayers() {
  if (tm.base) { tm.base.remove(); tm.base = null; }
  (tm.labels || []).forEach(l => l.remove());
  tm.labels = [];
}
function webglOk() {
  if (tm.webgl == null) {
    try { const c = document.createElement('canvas'); tm.webgl = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { tm.webgl = false; }
  }
  return tm.webgl;
}
/* MapLibre (~1 MB) só é baixado/lido quando o mapa é aberto */
let mapLibreLoad = null;
function loadMapLibre() {
  if (window.maplibregl && L.maplibreGL) return Promise.resolve(true);
  if (mapLibreLoad) return mapLibreLoad;
  mapLibreLoad = new Promise(res => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = 'vendor/maplibre-gl.css';
    document.head.appendChild(css);
    const add = (src, next) => { const sc = document.createElement('script'); sc.src = src; sc.onload = next; sc.onerror = () => res(false); document.head.appendChild(sc); };
    add('vendor/maplibre-gl.js', () => add('vendor/leaflet-maplibre-gl.js', () => res(!!(window.maplibregl && L.maplibreGL))));
  });
  mapLibreLoad.then(ok => { if (!ok) mapLibreLoad = null; });
  return mapLibreLoad;
}
function toggleLayerMenu() { const m = $('gmLayers'); if (m) m.classList.toggle('hidden'); }
function closeLayerMenu() { const m = $('gmLayers'); if (m) m.classList.add('hidden'); }

function setMapFollow(on) {
  tm.follow = on;
  const b = $('tmFollowBtn');
  if (b) b.classList.toggle('active', on);
  if (on && tm.map && tm.pos) {
    if (isNavigating()) { tm.navZoom = null; navCamera([tm.pos.lat, tm.pos.lng], false); }
    else centerMapOn([tm.pos.lat, tm.pos.lng], Math.max(tm.map.getZoom(), 16));
    tm.centered = true;
  }
  if (on && !tm.pos) showToast('📍 Aguardando sua localização...', 'info');
  renderRecenterBtn();
}

/* ---------- câmera do modo viagem (como nos apps de mapa) ----------
   Mais perto (zoom 18 parado/devagar, 17 até 60, 16 até 90, 15 acima) e com você um pouco atrás
   do centro, mostrando mais da estrada à frente, no sentido em que você vai (o mapa fica com o norte
   para cima; o símbolo do veículo gira). Arrastar ou dar zoom com os dedos para de seguir e mostra
   o botão "Centralizar". */
function isNavigating() { return !!tm.plan && !!tripRecorder().status().active; }
function navZoomFor(kmh) { return kmh > 90 ? 15 : kmh > 60 ? 16 : kmh > 30 ? 17 : 18; }
function camMove(fn) {
  tm.camMoving = true;
  clearTimeout(tm.camTimer);
  try { fn(); } finally { tm.camTimer = setTimeout(() => { tm.camMoving = false; }, 900); }
}
function navCamera(ll, animate) {
  if (!tm.map) return;
  // zoom pela velocidade, só muda depois de 2 leituras seguidas pedindo o mesmo (não fica "pulando")
  const want = navZoomFor(curSpeedKmh());
  if (tm.navZoom == null) { tm.navZoom = want; tm.navZoomVotes = 0; }
  else if (want !== tm.navZoom) { tm.navZoomVotes = (tm.navZoomVotes || 0) + 1; if (tm.navZoomVotes >= 2) { tm.navZoom = want; tm.navZoomVotes = 0; } }
  else tm.navZoomVotes = 0;
  const z = tm.navZoom, size = tm.map.getSize(), ins = mapInsets();
  const visH = Math.max(80, size.y - ins.top - ins.bottom), visCy = ins.top + visH / 2;
  // sentido: bússola do GPS > deslocamento > sentido da rota onde você está
  const h = curHeading() != null ? curHeading() : tm.movBrg != null ? tm.movBrg : tm.plan ? routeBearingAt(tm.plan, { lat: ll[0], lng: ll[1] }) : null;
  let vx = size.x / 2, vy = visCy;
  if (h != null) {
    const r = h * Math.PI / 180, dy = visH * 0.28, dx = size.x * 0.25;
    vx -= Math.sin(r) * dx; vy += Math.cos(r) * dy; // o veículo fica do lado oposto ao sentido
  }
  const P = tm.map.project(L.latLng(ll), z);
  const center = tm.map.unproject(P.add([size.x / 2 - vx, size.y / 2 - vy]), z);
  camMove(() => tm.map.setView(center, z, animate ? { animate: true, duration: 0.5 } : { animate: false }));
}
/* Botão "Centralizar": no modo viagem, quando o mapa não está seguindo você */
function renderRecenterBtn() {
  const b = $('gmRecenter');
  if (!b) return;
  const show = !tm.follow && !!tm.pos && (isNavigating() || tripRecorder().status().active);
  b.classList.toggle('hidden', !show);
}
function recenterNav() { setMapFollow(true); vibrate(20); }

/* Partes do mapa cobertas pela busca (topo) e pelo painel inferior */
function mapInsets() {
  const root = $('gmRoot'), top = $(tm.plan && tripRecorder().status().active ? 'gmNav' : 'gmTop'), grab = $('gmGrab');
  const t = top && top.offsetHeight ? Math.min(top.offsetTop + top.offsetHeight, 140) : 0;
  // tela deitada: o painel fica ao lado do mapa (não cobre a parte de baixo)
  const b = isLand() ? 0 : grab && grab.offsetHeight ? Math.min(grab.offsetHeight, root ? root.clientHeight * 0.6 : 300) : 0;
  return { top: t, bottom: b };
}
/* Centraliza o ponto na parte visível do mapa (entre a busca e o painel) */
function centerMapOn(ll, zoom, opt) {
  const z = zoom == null ? tm.map.getZoom() : zoom, ins = mapInsets();
  const dy = (ins.bottom - ins.top) / 2;
  const c = dy ? tm.map.unproject(tm.map.project(L.latLng(ll), z).add([0, dy]), z) : L.latLng(ll);
  camMove(() => { if (zoom == null) tm.map.panTo(c, opt); else tm.map.setView(c, z, opt); });
}

/* Mostra tudo: rota planejada, percurso gravado e posição atual */
function fitTripMap() {
  if (!tm.map) return;
  const pts = [];
  if (tm.route) pts.push(...tm.route.getLatLngs());
  if (tm.track) pts.push(...tm.track.getLatLngs());
  if (tm.ghost) pts.push(...tm.ghost.getLatLngs());
  if (tm.rvLine) pts.push(...tm.rvLine.getLatLngs());
  if (tm.pos) pts.push(L.latLng(tm.pos.lat, tm.pos.lng));
  if (!pts.length) return;
  setMapFollow(false);
  const ins = mapInsets();
  if (pts.length === 1) centerMapOn(pts[0], 16);
  else camMove(() => tm.map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [40, ins.top + 20], paddingBottomRight: [70, ins.bottom + 20], maxZoom: 17 }));
}

/* Percurso da viagem em gravação (pontos [t, lat, lng, ...]) */
function updateTripMapTrack(pts) {
  if (!tm.map) return;
  if (!pts || !pts.length) {
    if (tm.track) { tm.track.remove(); tm.track = null; }
    if (tm.startMark) { tm.startMark.remove(); tm.startMark = null; }
    return;
  }
  const ll = pts.map(p => [p[1], p[2]]);
  if (!tm.track) {
    tm.track = L.polyline(ll, { color: '#6366f1', weight: 5, opacity: 0.95, interactive: false }).addTo(tm.map);
    tm.startMark = L.circleMarker(ll[0], { radius: 6, color: '#fff', weight: 2, fillColor: '#10b981', fillOpacity: 1, interactive: false }).addTo(tm.map);
  } else if (tm.track.getLatLngs().length !== ll.length) tm.track.setLatLngs(ll);
  if (!tm.pos || Date.now() - tm.pos.t > 15000) { // sem GPS contínuo: usa o último ponto gravado
    onMapFix({ lat: ll[ll.length - 1][0], lng: ll[ll.length - 1][1], acc: 10 }, true);
  }
}

/* Toque no mapa: marca o ponto (alfinete) e mostra no painel o botão de traçar a rota */
function onMapTap(latlng) {
  if (!tm.map) return;
  closeLayerMenu();
  if (!$('tmResults').classList.contains('hidden')) { closeResults(); return; }
  if (tm.plan && tripRecorder().status().active) return; // navegando: toque não troca o destino
  if (tm.rideView) return; // vendo os pontos de uma viagem: o toque só fecha a etiqueta aberta
  tm.tap = { lat: latlng.lat, lng: latlng.lng };
  if (!tm.tapMark) tm.tapMark = L.marker(latlng, { icon: L.divIcon({ className: 'gm-icon', html: PIN_SVG, iconSize: [30, 42], iconAnchor: [15, 42] }), interactive: false, keyboard: false }).addTo(tm.map);
  else tm.tapMark.setLatLng(latlng);
  setSheet('peek');
  renderRoutePanel();
}
function clearTap() {
  tm.tap = null;
  if (tm.tapMark) { tm.tapMark.remove(); tm.tapMark = null; }
  renderRoutePanel();
}
function routeToTap() {
  if (!tm.tap) return;
  const t = tm.tap;
  clearTap();
  selectDestination({ name: 'Ponto escolhido no mapa', lat: t.lat, lng: t.lng, fromTap: true });
}

/* ---------- internet ---------- */
async function fetchJson(url, ms = 15000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}
const sleep = ms => new Promise(res => setTimeout(res, ms));
function netErrorMsg(what) {
  return navigator.onLine === false ? `📶 Sem internet: não foi possível ${what}` : `📶 Não foi possível ${what}. Tente de novo em instantes`;
}

/* ---------- busca de destino ---------- */
async function geocode(q, bounded) {
  // Nominatim pede no máximo 1 busca por segundo
  const wait = tm.lastSearch + 1100 - Date.now();
  if (wait > 0) await sleep(wait);
  tm.lastSearch = Date.now();
  let url = `${GEOCODE_URL}?format=jsonv2&addressdetails=1&limit=${bounded ? 8 : 10}&accept-language=pt-BR&q=${encodeURIComponent(q)}`;
  if (bounded && tm.pos) {
    // perto de você (~40 km)
    const d = 0.35, { lat, lng } = tm.pos;
    url += `&viewbox=${(lng - d).toFixed(4)},${(lat + d).toFixed(4)},${(lng + d).toFixed(4)},${(lat - d).toFixed(4)}&bounded=1`;
  } else {
    // no país todo, sem puxar para perto (senão "Recife" vira a "Rua Recife" da sua cidade)
    url += '&bounded=0';
    if (!tm.pos || inBrazil(tm.pos)) url += '&countrycodes=br';
  }
  const list = await fetchJson(url);
  return Array.isArray(list) ? list : [];
}

const inBrazil = p => p.lat < 6 && p.lat > -34.5 && p.lng > -74.5 && p.lng < -28;
const normTxt = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const SETTLEMENT = ['city', 'town', 'village', 'municipality', 'hamlet'];
/* Tipo do resultado (ícone e nome): cidade, bairro, rua, posto... */
function placeKind(r) {
  const c = r.category || r.class || '', t = r.type || '', at = r.addresstype || '';
  if (at === 'state' || (c === 'place' && t === 'state') || (c === 'boundary' && (r.place_rank || 30) <= 8)) return { icon: '🗺️', name: 'Estado', city: true };
  if (SETTLEMENT.includes(at) || (c === 'place' && SETTLEMENT.includes(t)) || (c === 'boundary' && t === 'administrative' && (r.place_rank || 30) <= 16)) return { icon: '🏙️', name: at === 'village' || t === 'village' || t === 'hamlet' ? 'Distrito / vila' : 'Cidade', city: true };
  if (['suburb', 'neighbourhood', 'quarter', 'city_district', 'borough'].includes(at) || ['suburb', 'neighbourhood', 'quarter'].includes(t)) return { icon: '🏘️', name: 'Bairro' };
  if (c === 'highway') return { icon: '🛣️', name: 'Rua' };
  if (c === 'amenity' && t === 'fuel') return { icon: '⛽', name: 'Posto' };
  if (c === 'amenity' && ['hospital', 'clinic', 'doctors'].includes(t)) return { icon: '🏥', name: 'Saúde' };
  if (c === 'amenity' && ['bus_station'].includes(t)) return { icon: '🚌', name: 'Rodoviária' };
  if (c === 'aeroway') return { icon: '✈️', name: 'Aeroporto' };
  if (c === 'railway' && /station|halt|stop/.test(t)) return { icon: '🚆', name: 'Estação' };
  if (c === 'shop') return { icon: '🛒', name: 'Comércio' };
  if (c === 'tourism' || c === 'historic') return { icon: '📸', name: 'Turismo' };
  if (c === 'leisure') return { icon: '🌳', name: 'Lazer' };
  if (c === 'building' || c === 'place' && t === 'house') return { icon: '🏠', name: 'Endereço' };
  return { icon: '📍', name: '' };
}
/* Nota de cada resultado: nome igual ao pesquisado (cidade vale mais), relevância do OpenStreetMap e
   distância (perto vale mais para ruas e lugares; para cidades, a distância pesa pouco) */
function placeScore(r, q, d) {
  const k = placeKind(r), nq = normTxt(q), nm = normTxt(r.name || (r.display_name || '').split(',')[0]);
  let s = (+r.importance || 0) * 10;
  if (nm === nq) s += k.city ? 12 : 6;
  else if (nm.startsWith(nq + ' ') || nq.startsWith(nm + ' ')) s += k.city ? 5 : 3;
  else if (nm.includes(nq)) s += 1;
  if (k.city) s += 4;
  if (d != null) s -= Math.log10(1 + d / 1000) * (k.city ? 0.8 : 2.2);
  return s;
}

function placeName(r) {
  const a = r.address || {};
  const main = r.name || [a.road, a.house_number].filter(Boolean).join(', ') || (r.display_name || '').split(',')[0];
  const place = a.city || a.town || a.village || a.municipality || a.suburb || '';
  const street = a.road && a.road !== main ? a.road + (a.house_number ? ', ' + a.house_number : '') : '';
  const k = placeKind(r);
  if (k.city) return { main, sub: [k.name, k.name !== 'Estado' && a.state !== main ? a.state : '', k.name === 'Estado' ? a.country : ''].filter(Boolean).join(' • '), icon: k.icon };
  return { main, sub: [street, a.suburb && a.suburb !== main ? a.suburb : '', place, a.state].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(' • '), icon: k.icon };
}

async function searchPlace(e) {
  if (e) e.preventDefault();
  const q = $('tmQuery').value.trim();
  if (q.length < 3) { showToast('Digite pelo menos 3 letras do destino', 'warning'); return; }
  acCancel(); tm.acShown = false; // a busca completa substitui as sugestões
  $('tmQuery').blur();
  closeLayerMenu();
  setSheet('peek');
  const box = $('tmResults');
  box.innerHTML = '<div class="tm-result muted">🔍 Buscando...</div>';
  box.classList.remove('hidden');
  const seq = tm.searchSeq = (tm.searchSeq || 0) + 1;
  // perto de você e no país todo (as duas sempre); a lista aparece já com o que está perto
  const raw = [], seen = new Set();
  const addAll = list => list.forEach(r => { const key = r.osm_type && r.osm_id ? r.osm_type + r.osm_id : r.lat + ',' + r.lon; if (!seen.has(key)) { seen.add(key); raw.push(r); } });
  let failed = 0;
  if (tm.pos) {
    try { addAll(await geocode(q, true)); } catch (err) { failed++; }
    if (seq !== tm.searchSeq) return;
    if (raw.length) renderSearchResults(q, raw, true);
  }
  try { addAll(await geocode(q, false)); } catch (err) { failed++; }
  if (seq !== tm.searchSeq) return;
  if (!raw.length && failed) { box.innerHTML = `<div class="tm-result muted">${netErrorMsg('buscar')}</div>`; return; }
  renderSearchResults(q, raw, false);
}
function renderSearchResults(q, raw, partial, src = 'nominatim') {
  const box = $('tmResults');
  const list = raw.map(r => { const n = placeName(r), x = { ...n, lat: +r.lat, lng: +r.lon }; x.d = tm.pos && isFinite(x.lat) ? distanceM(tm.pos, x) : null; x.score = placeScore(r, q, x.d); return x; })
    .filter(r => isFinite(r.lat) && isFinite(r.lng))
    // mesmo nome a menos de 150 m (ex.: a rua e o trecho dela): fica só um
    .sort((a, b) => b.score - a.score)
    .filter((r, i, arr) => !arr.slice(0, i).some(o => normTxt(o.main) === normTxt(r.main) && distanceM(o, r) < 150))
    .slice(0, 10);
  tm.results = list;
  box.classList.remove('hidden');
  box.innerHTML = list.length ? list.map((r, i) => `
      <button type="button" class="tm-result" onclick="pickResult(${i})">
        <span class="tm-r-ico">${r.icon || '📍'}</span>
        <span class="tm-r-txt"><span class="tm-r-main">${escapeHtml(r.main)}</span>
        <span class="tm-r-sub">${escapeHtml(r.sub)}${r.d != null ? ` • a ${fmtDist(r.d)}` : ''}</span></span>
      </button>`).join('') + (src !== 'nominatim' ? acMoreRow(q) + `<div class="tm-result-foot">Sugestões: ${src === 'tomtom' ? '© TomTom' : '© OpenStreetMap (Photon)'}</div>`
      : partial ? '<div class="tm-result muted">🔍 Procurando também em outras cidades...</div>' : '<div class="tm-result-foot">Busca: © OpenStreetMap (Nominatim)</div>')
    : src !== 'nominatim' ? acMoreRow(q) : '<div class="tm-result muted">Nada encontrado. Tente com o nome da cidade, ex.: "Rua XV de Novembro, Curitiba"</div>';
}
/* Linha "Buscar ..." no fim das sugestões: busca completa (mais resultados, endereços com número) */
function acMoreRow(q) { return `<button type="button" class="tm-result tm-more" onclick="searchPlace()"><span class="tm-r-ico">🔍</span><span class="tm-r-txt"><span class="tm-r-main">Buscar “${escapeHtml(q)}”</span><span class="tm-r-sub">Busca completa, com mais resultados</span></span></button>`; }
function pickResult(i) {
  const r = tm.results[i];
  if (!r) return;
  closeResults();
  selectDestination({ name: r.main, label: r.sub, lat: r.lat, lng: r.lng });
}
function closeResults() {
  tm.searchSeq = (tm.searchSeq || 0) + 1; // a busca que ainda estava em andamento não reabre a lista
  acCancel(); tm.acShown = false;
  const b = $('tmResults'); if (b) { b.classList.add('hidden'); b.innerHTML = ''; }
}
function onSearchInput() {
  const c = $('tmClear'); if (c) c.classList.toggle('hidden', !$('tmQuery').value);
  acSchedule($('tmQuery').value); // sugestões enquanto digita (autocomplete.js)
}
function clearSearch() { $('tmQuery').value = ''; onSearchInput(); closeResults(); }

/* ---------- rota ---------- */
const TURN = { uturn: 'faça o retorno', 'sharp right': 'acentuadamente à direita', right: 'à direita', 'slight right': 'levemente à direita', straight: 'em frente', 'slight left': 'levemente à esquerda', left: 'à esquerda', 'sharp left': 'acentuadamente à esquerda' };
/* "na/pela Rua X" ou "no/pelo Viaduto X": artigo conforme o tipo de via */
const MASC_WAYS = /^(viaduto|túnel|tunel|largo|elevado|corredor|acesso|anel|complexo|retorno|rodoanel|boulevard|bulevar|beco|caminho|contorno|parque|trevo|passeio|ramal|eixo|pátio|jardim|vale|morro|conjunto|mergulhão|calçadão|minianel|cais|terminal|posto|shopping)\b/i;
const wayIn = n => (MASC_WAYS.test(n) ? ' no ' : ' na ') + n;
const wayBy = n => (MASC_WAYS.test(n) ? ' pelo ' : ' pela ') + n;
function stepText(s) {
  const m = s.maneuver || {}, mod = TURN[m.modifier] || '', on = s.name ? wayIn(s.name) : '', by = s.name ? wayBy(s.name) : '';
  switch (m.type) {
    case 'depart': return `Saia${by || ' em frente'}`;
    case 'arrive': return 'Você chegou ao destino';
    case 'turn': case 'end of road':
      if (m.modifier === 'uturn') return `Faça o retorno${on}`;
      if (m.modifier === 'straight') return `Siga em frente${by}`;
      return `${m.type === 'end of road' ? 'No fim da via, vire' : 'Vire'} ${mod}${on}`;
    case 'new name': case 'continue': return m.modifier === 'uturn' ? `Faça o retorno${on}` : `Continue${by || (mod && m.modifier !== 'straight' ? ' ' + mod : ' em frente')}`;
    case 'merge': return `Entre${on || (mod ? ' ' + mod : ' na via')}`;
    case 'on ramp': return `Pegue o acesso ${mod}${s.name ? ' para ' + s.name : ''}`.replace(/\s+/g, ' ').trim();
    case 'off ramp': return `Pegue a saída ${mod}${s.name ? ' para ' + s.name : ''}`.replace(/\s+/g, ' ').trim();
    case 'fork': return `Na bifurcação, mantenha-se ${mod.replace('levemente ', '').replace('acentuadamente ', '') || 'em frente'}${by}`;
    case 'roundabout': case 'rotary': case 'roundabout turn':
      return m.exit ? `Na rotatória, pegue a ${m.exit}ª saída${on}` : `Entre na rotatória${s.name ? ' e siga' + wayBy(s.name) : ''}`;
    case 'exit roundabout': case 'exit rotary': return `Saia da rotatória${by}`;
    default: return mod ? `Siga ${mod}${by}` : `Continue${by}`;
  }
}
const STEP_ICON = { left: '⬅️', 'slight left': '↖️', 'sharp left': '⬅️', right: '➡️', 'slight right': '↗️', 'sharp right': '➡️', straight: '⬆️', uturn: '↩️' };
function stepIcon(s) {
  const t = (s.maneuver || {}).type;
  if (t === 'arrive') return '🏁';
  if (t === 'depart') return '🏍️';
  if (/roundabout|rotary/.test(t || '')) return '🔄';
  return STEP_ICON[(s.maneuver || {}).modifier] || '⬆️';
}

/* Prepara a rota: pontos, distância acumulada e o ponto da rota onde cada manobra acontece */
function preparePlan(p) {
  const coords = decodeRoute(p.geometry);
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distanceM({ lat: coords[i - 1][0], lng: coords[i - 1][1] }, { lat: coords[i][0], lng: coords[i][1] }));
  let from = 0;
  const steps = (p.steps || []).map(s => {
    let best = from, bd = Infinity;
    for (let i = from; i < coords.length; i++) {
      const d = distanceM({ lat: coords[i][0], lng: coords[i][1] }, s);
      if (d < bd) { bd = d; best = i; }
      if (bd < 2) break;
    }
    from = best;
    return { ...s, idx: best, at: cum[best] };
  });
  return { ...p, coords, cum, steps };
}

/* ---------- navegar de novo por uma viagem salva ---------- */
/* Pontos de passagem no meio das retas do percurso (longe dos cruzamentos, para o GPS "grudar" na rua certa) */
function rideVias(track, max = 22) {
  if (track.length < 3) return [];
  let tol = 8, keep;
  do { keep = simplifyRoute(track, tol); tol *= 1.5; } while (keep.length - 1 > max && tol < 5000);
  const idx = keep.map(p => track.indexOf(p)).filter(i => i >= 0);
  const cum = [0];
  for (let i = 1; i < track.length; i++) cum.push(cum[i - 1] + distanceM({ lat: track[i - 1][0], lng: track[i - 1][1] }, { lat: track[i][0], lng: track[i][1] }));
  const out = [];
  for (let k = 1; k < idx.length; k++) {
    const a = idx[k - 1], b = idx[k];
    if (cum[b] - cum[a] < 150) continue; // trecho curto: o roteador acha sozinho
    const mid = (cum[a] + cum[b]) / 2;
    let j = a; while (j < b && cum[j] < mid) j++;
    // ponto no meio do trecho, interpolado sobre o traçado gravado
    const f = j > a && cum[j] > cum[j - 1] ? (mid - cum[j - 1]) / (cum[j] - cum[j - 1]) : 0, p0 = track[Math.max(a, j - 1)], p1 = track[j];
    out.push([+(p0[0] + (p1[0] - p0[0]) * f).toFixed(6), +(p0[1] + (p1[1] - p0[1]) * f).toFixed(6)]);
  }
  return out;
}
/* Só os pontos que ainda estão à frente de quem está em "from" */
function viasAhead(vias, from) {
  if (!vias.length) return [];
  const P = v => ({ lat: v[0], lng: v[1] });
  let i = 0, bd = Infinity;
  vias.forEach((v, k) => { const d = distanceM(from, P(v)); if (d < bd) { bd = d; i = k; } });
  if (i + 1 < vias.length && distanceM(from, P(vias[i + 1])) < distanceM(P(vias[i]), P(vias[i + 1]))) i++; // já passou do mais perto
  if (i < vias.length && distanceM(from, P(vias[i])) < 150) i++;
  return vias.slice(i);
}
function rideLabel(r) { return r.name || 'Viagem de ' + fmtDate(r.date).slice(0, 5); }
/* mode: 'same' (mesmo caminho), 'reverse' (caminho de volta) ou 'dest' (só até o destino, rota mais rápida) */
function replayRide(id, mode = 'same') {
  const r = APP.rides.find(x => x.id === (id != null ? id : editingRideId));
  if (!r) return;
  const pts = decodeRoute(r.route);
  if (pts.length < 2) { showToast('Essa viagem não tem percurso gravado', 'warning'); return; }
  if (tripRecorder().status().active && !confirm('Trocar a rota da viagem em andamento?')) return;
  const track = mode === 'reverse' ? pts.slice().reverse() : pts, end = track[track.length - 1];
  const parts = (r.name || '').split(/\s*(?:→|->|>)\s*/).filter(Boolean);
  const name = mode === 'reverse'
    ? (parts.length === 2 ? `${parts[1]} → ${parts[0]}` : r.startName || 'Início: ' + rideLabel(r))
    : r.destName || (parts.length === 2 ? parts[1] : 'Fim: ' + rideLabel(r));
  const dest = {
    name, lat: end[0], lng: end[1],
    label: (mode === 'same' ? '🔁 Mesmo caminho de ' : mode === 'reverse' ? '↩️ Caminho de volta de ' : '🏁 Destino de ') + rideLabel(r) + ` (${fmtNum(r.dist)} km)`,
    replay: { id: r.id, mode }
  };
  if (mode !== 'dest') dest.vias = rideVias(track);
  closeModal('modalRide');
  if (currentPage !== 'rides') navigateTo('rides');
  setTimeout(() => { clearTap(); setSheet('peek'); selectDestination(dest); }, 120);
}

async function selectDestination(d) {
  if (!tm.map) ensureTripMap();
  if (!tm.pos) { tm.pendingDest = d; showToast('📍 Aguardando sua localização para traçar a rota...', 'info'); return; }
  await calcRoute(d, tm.pos, true);
}

async function calcRoute(d, from, fit) {
  if (tm.busy) return;
  tm.busy = true;
  tm.lastCalc = Date.now();
  const panel = $('tmRoute');
  if (panel && !tm.plan) { panel.classList.remove('hidden'); panel.dataset.key = 'calc'; panel.innerHTML = '<div class="gm-sub">🧭 Calculando a rota...</div>'; layoutSheet(); }
  try {
    // viagem salva refeita: passa pelos pontos do caminho que ainda estão à frente
    const vias = d.vias ? viasAhead(d.vias, from) : [];
    // com a chave da TomTom: rota com trânsito; sem ela (ou se falhar): rota grátis do OSRM
    let r = null;
    if (ttUsable()) { try { r = await ttRoute(d, from, vias); } catch (e) { r = null; } }
    if (!r) r = await osrmRoute(d, from, vias);
    const dest = { ...d, name: d.fromTap && r.wpName ? r.wpName : d.name };
    const plan = preparePlan({ dest, geometry: r.geometry, dist: r.dist, dur: r.dur, at: Date.now(), steps: r.steps, src: r.src || 'osrm', traffic: r.traffic || null });
    const old = tm.plan;
    if (old && old.pois && !old.pois.err && Math.abs(old.dest.lat - dest.lat) < 1e-5 && Math.abs(old.dest.lng - dest.lng) < 1e-5) {
      // recálculo para o mesmo destino: reaproveita os postos/radares já buscados (posição na rota nova)
      const list = old.pois.list.map(o => { const pr = routeProgress(plan, o); return { ...o, along: Math.round(pr.along), off: Math.round(pr.off) }; })
        .filter(o => o.off <= (o.kind === 'radar' ? 90 : o.kind === 'fuel' ? 400 : 600)).sort((a, b) => a.along - b.along);
      plan.pois = { ...old.pois, list };
    }
    // mesmo destino (recálculo, trânsito): o checklist de segurança já conferido continua valendo
    if (old && old.safety && Math.abs(old.dest.lat - dest.lat) < 1e-5 && Math.abs(old.dest.lng - dest.lng) < 1e-5) plan.safety = old.safety;
    savePlan(plan);
    showPlan(plan, fit);
    if (fit) { vibrate(30); maybeSafety(plan); } // viagem acima de 90 km: dicas de segurança
  } catch (err) {
    if (!tm.plan && panel) { panel.dataset.key = ''; renderRoutePanel(); }
    showToast(err && err.noRoute ? '🧭 Não há rota de carro/moto até esse lugar' : netErrorMsg('calcular a rota'), 'error');
  } finally { tm.busy = false; }
}

/* Rota grátis (OSRM do FOSSGIS, dados do OpenStreetMap) */
async function osrmRoute(d, from, vias) {
  const ll = p => `${(p.lng != null ? p.lng : p[1]).toFixed(6)},${(p.lat != null ? p.lat : p[0]).toFixed(6)}`;
  const url = `${ROUTE_URL}${[from, ...vias, d].map(ll).join(';')}?overview=full&geometries=polyline&steps=true&alternatives=false${vias.length ? '&continue_straight=true' : ''}`;
  const r = await fetchJson(url);
  if (!r || r.code !== 'Ok' || !r.routes || !r.routes.length) { const e = new Error(r && r.code || 'NoRoute'); e.noRoute = true; throw e; }
  const route = r.routes[0], legs = route.legs && route.legs.length ? route.legs : [{ steps: [] }];
  const wpName = r.waypoints && r.waypoints.length && r.waypoints[r.waypoints.length - 1].name;
  // junta os trechos: a chegada/saída nos pontos intermediários não é manobra de verdade
  const steps = [];
  legs.forEach((leg, li) => (leg.steps || []).forEach(s => {
    const t = (s.maneuver || {}).type;
    if ((t === 'arrive' && li < legs.length - 1) || (t === 'depart' && li > 0)) { if (steps.length && s.distance) steps[steps.length - 1].dist += s.distance; return; }
    steps.push({ text: stepText(s), icon: stepIcon(s), lat: s.maneuver.location[1], lng: s.maneuver.location[0], dist: s.distance });
  }));
  return { geometry: route.geometry, dist: route.distance, dur: route.duration, steps, wpName, src: 'osrm' };
}

function showPlan(plan, fit) {
  closeRideView(true);
  tm.plan = plan;
  tm.offSince = 0;
  const panel = $('tmRoute');
  if (panel) panel.dataset.key = '';
  if (tm.map) {
    removeRouteLayers();
    tm.routeCase = L.polyline(plan.coords, { color: '#1558b0', weight: 10, opacity: 1, interactive: false, lineJoin: 'round' }).addTo(tm.map);
    tm.route = L.polyline(plan.coords, { color: '#4b8ff5', weight: 6, opacity: 1, interactive: false, lineJoin: 'round' }).addTo(tm.map);
    tm.doneAlong = 0;
    drawRideGhost(plan);
    if (tm.track) tm.track.bringToFront();
    tm.dest = L.marker([plan.dest.lat, plan.dest.lng], { icon: L.divIcon({ className: 'gm-icon', html: PIN_SVG, iconSize: [30, 42], iconAnchor: [15, 42] }), interactive: false, keyboard: false }).addTo(tm.map);
    if (fit) fitTripMap();
  }
  if (plan.pois) addRadars(plan.pois.list.filter(o => o.kind === 'radar'));
  drawPois();
  renderRoutePanel();
  renderTripCard();
  updateMeMarker();
}

/* Símbolo do veículo (moto ou carro, visto de cima) no lugar do ponto azul enquanto há rota ou viagem
   gravando. Gira para a direção: GPS > deslocamento > sentido da rota no ponto onde você está. */
const VEH_SVG = {
  moto: '<svg viewBox="0 0 26 46" width="24" height="42" aria-hidden="true"><rect x="10" y="1" width="6" height="12" rx="3" fill="#202124"/><rect x="10" y="33" width="6" height="12" rx="3" fill="#202124"/><path d="M3 14.5 H23" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M3 14.5 H23" stroke="#1558b0" stroke-width="2.6" stroke-linecap="round"/><rect x="7" y="9" width="12" height="27" rx="6" fill="#1a73e8" stroke="#fff" stroke-width="2.2"/><circle cx="13" cy="22" r="4.2" fill="#fff"/><circle cx="13" cy="22" r="2.4" fill="#1558b0"/></svg>',
  carro: '<svg viewBox="0 0 30 48" width="28" height="44" aria-hidden="true"><rect x="0.5" y="9" width="4" height="8" rx="2" fill="#202124"/><rect x="25.5" y="9" width="4" height="8" rx="2" fill="#202124"/><rect x="0.5" y="31" width="4" height="8" rx="2" fill="#202124"/><rect x="25.5" y="31" width="4" height="8" rx="2" fill="#202124"/><rect x="3" y="1.5" width="24" height="45" rx="10" fill="#1a73e8" stroke="#fff" stroke-width="2.4"/><path d="M7.5 15 Q15 10.5 22.5 15 L21 21 H9 Z" fill="#d2e3fc"/><path d="M9 36 H21 L22 39.5 Q15 42.5 8 39.5 Z" fill="#d2e3fc"/><rect x="9" y="22" width="12" height="12" rx="3" fill="#1967d2"/></svg>'
};
function vehicleMarkerOn() { return !!tm.plan || !!tripRecorder().status().active; }
function routeBearingAt(plan, pos) {
  const c = plan && plan.coords;
  if (!c || c.length < 2) return null;
  const kx = 111320 * Math.cos(pos.lat * Math.PI / 180), ky = 110540;
  let best = Infinity, bi = 0;
  for (let i = 0; i < c.length - 1; i++) {
    const ax = (c[i][1] - pos.lng) * kx, ay = (c[i][0] - pos.lat) * ky, dx = (c[i + 1][1] - c[i][1]) * kx, dy = (c[i + 1][0] - c[i][0]) * ky, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0, px = ax + t * dx, py = ay + t * dy, d = px * px + py * py;
    if (d < best) { best = d; bi = i; }
  }
  if (Math.sqrt(best) > 60) return null; // longe da rota: o sentido dela não vale
  return bearingTo({ lat: c[bi][0], lng: c[bi][1] }, { lat: c[bi + 1][0], lng: c[bi + 1][1] });
}
function updateMeMarker() {
  const el = tm.me && tm.me.getElement && tm.me.getElement(), box = el && el.querySelector('.gm-me');
  if (!box) return;
  const on = vehicleMarkerOn(), kind = vehicleKind();
  box.classList.toggle('veh', on);
  if (!on) return;
  let v = box.querySelector('.gm-veh');
  if (!v || v.dataset.kind !== kind) {
    if (v) v.remove();
    v = document.createElement('div');
    v.className = 'gm-veh'; v.dataset.kind = kind; v.innerHTML = VEH_SVG[kind];
    box.appendChild(v);
  }
  const p = tm.pos, moving = p && (p.spd == null || p.spd > 1);
  const b = p && p.brg != null && moving ? p.brg : tm.movBrg != null ? tm.movBrg : p && tm.plan ? routeBearingAt(tm.plan, p) : null;
  if (b != null) tm.vehBrg = b;
  v.style.transform = `rotate(${Math.round(tm.vehBrg || 0)}deg)`;
}

/* Mapa maior: esconde o topo, a barra de baixo, as barras do Android e o painel fica só com a
   chegada. A escolha fica salva e vale para as próximas rotas. */
const BIGMAP_KEY = 'mg5_bigmap';
function bigMapWanted() { try { return localStorage.getItem(BIGMAP_KEY) === '1'; } catch (e) { return false; } }
function bigMapBtn() {
  const on = bigMapWanted();
  return `<button type="button" class="gm-big" onclick="toggleBigMap()" aria-label="${on ? 'Mapa normal' : 'Mapa maior'}" aria-pressed="${on}" title="${on ? 'Mapa normal' : 'Mapa maior (tela cheia)'}">${on ? '⤡' : '⤢'}</button>`;
}
function toggleBigMap() {
  const on = !bigMapWanted();
  try { if (on) localStorage.setItem(BIGMAP_KEY, '1'); else localStorage.removeItem(BIGMAP_KEY); } catch (e) {}
  if (on) setSheet('peek');
  const el = $('tmRoute'); if (el) el.dataset.key = '';
  applyBigMap(true);
  renderRoutePanel();
}
function applyBigMap(force) {
  const on = bigMapWanted() && !!tm.plan && currentPage === 'rides';
  if (!force && document.body.classList.contains('map-full') === on) return;
  document.body.classList.toggle('map-full', on);
  if (window.AndroidBridge && window.AndroidBridge.setFullscreen) { try { window.AndroidBridge.setFullscreen(on); } catch (e) {} }
  const el = $('tmRoute'); if (el && !force) el.dataset.key = '';
  setTimeout(() => {
    if (tm.map) tm.map.invalidateSize();
    layoutSheet();
    if (tm.follow && tm.pos) centerMapOn([tm.pos.lat, tm.pos.lng], null, { animate: false });
  }, 80);
}

/* Sair da rota planejada (botão ✕, "voltar" do Android ou Esc) */
function cancelRoute() {
  const nav = tm.plan && tripRecorder().status().active;
  clearRoute(nav);
  if ($('tmQuery') && $('tmQuery').value) clearSearch();
  setSheet('peek');
  showToast(nav ? '🧭 Rota cancelada. A viagem continua gravando.' : '🧭 Rota cancelada', 'info');
}

function clearRoute(silent) {
  tm.plan = null;
  if ($('modalSafety') && $('modalSafety').classList.contains('active')) closeModal('modalSafety'); // checklist da rota que saiu
  tm.movBrg = null;
  try { localStorage.removeItem(ROUTE_KEY); } catch (e) {}
  removeRouteLayers();
  drawPois();
  renderRoutePanel();
  renderTripCard();
  updateMeMarker();
  if (!silent) setMapFollow(true);
}
function removeRouteLayers() {
  ['routeDoneCase', 'routeDone', 'ghost', 'ghostStart', 'ghostMarks'].forEach(k => { if (tm[k]) { tm[k].remove(); tm[k] = null; } });
  tm.doneAlong = 0;
  if (tm.routeCase) { tm.routeCase.remove(); tm.routeCase = null; }
  if (tm.route) { tm.route.remove(); tm.route = null; }
  if (tm.dest) { tm.dest.remove(); tm.dest = null; }
}
function savePlan(p) {
  const { coords, cum, ...keep } = p;
  try { localStorage.setItem(ROUTE_KEY, JSON.stringify(keep)); } catch (e) {}
}
function loadPlan() {
  try {
    const p = JSON.parse(localStorage.getItem(ROUTE_KEY));
    if (p && p.pois && (p.pois.loading || p.pois.err)) delete p.pois; // busca interrompida: busca de novo
    return p && p.geometry && p.dest ? preparePlan(p) : null;
  } catch (e) { return null; }
}

/* Viagem salva refeita: o percurso gravado aparece pontilhado no mapa, com o ponto de partida */
function drawRideGhost(plan) {
  const rp = plan.dest && plan.dest.replay, r = rp && APP.rides.find(x => x.id === rp.id);
  if (!r || !tm.map) return;
  const pts = decodeRoute(r.route);
  if (pts.length < 2) return;
  tm.ghost = L.polyline(pts, { color: '#7c3aed', weight: 4, opacity: 0.85, dashArray: '1 9', lineCap: 'round', interactive: false }).addTo(tm.map);
  const a = rp.mode === 'reverse' ? pts[pts.length - 1] : pts[0];
  tm.ghostStart = L.circleMarker(a, { radius: 5, color: '#fff', weight: 2, fillColor: '#7c3aed', fillOpacity: 1, interactive: false }).addTo(tm.map);
  tm.ghostMarks = rideMarkLayer(r, true).group.addTo(tm.map); // tocar: hora e velocidade da outra vez
}
/* ---------- Pontos da viagem no mapa (hora e velocidade) ---------- */
const spdColor = v => v < 0 ? '#7c3aed' : v < 30 ? '#10b981' : v < 60 ? '#f59e0b' : '#ef4444';
function markInfo(r, m, est) {
  const at = (est ? '≈' : '') + fmtHour(r.start + m[2] * 1000), kmh = m[3] >= 0 ? `${m[3]} km/h` : '';
  const far = m[5] ? fmtRouteDist(m[5]) + ' do início' : '';
  const k = m[4];
  const icon = k === MARK.START ? '🟢' : k === MARK.END ? '🏁' : k === MARK.MAX ? '🔺' : k === MARK.STOP ? '⏸️' : '•';
  const what = k === MARK.START ? 'Saída' : k === MARK.END ? 'Chegada' : k === MARK.MAX ? 'Mais rápido' : k === MARK.STOP ? `Parado ${fmtDur(m[6] || 0)}` : '';
  return { at, kmh, far, icon, what,
    tip: k === MARK.MAX ? `🔺 ${kmh} • ${at}` : k === MARK.STOP ? `⏸️ ${fmtDur(m[6] || 0)} • ${at}` : k === MARK.START || k === MARK.END ? `${icon} ${at}` : [at, kmh].filter(Boolean).join(' • ') };
}
/* Camada com os pontos: bolinha colorida pela velocidade; saída, chegada, parada e máxima com etiqueta fixa.
   Os demais pontos mostram a etiqueta quando o mapa está mais perto (zoom 16+) ou ao tocar. */
function rideMarkLayer(r, small) {
  const { list, est } = rideMarksOf(r), group = L.layerGroup(), markers = [];
  list.forEach((m, k) => {
    const inf = markInfo(r, m, est), major = m[4] !== MARK.PT;
    const color = m[4] === MARK.START ? '#10b981' : m[4] === MARK.END ? '#dc2626' : m[4] === MARK.STOP ? '#f97316' : spdColor(m[3]);
    const mk = L.circleMarker([m[0], m[1]], { radius: small ? (major ? 5 : 3.5) : major ? 8 : 6, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1, bubblingMouseEvents: false, className: 'gm-rv-pt' });
    mk.bindPopup(`<div class="gm-rv-pop"><b>${inf.icon} ${inf.what ? escapeHtml(inf.what) + ' • ' : ''}${inf.at}</b>${inf.kmh ? `<div>🏍️ ${inf.kmh}</div>` : ''}${inf.far ? `<div>📏 ${inf.far}</div>` : ''}</div>`, { closeButton: false, offset: [0, -4] });
    if (!small) mk.bindTooltip(inf.tip, { permanent: true, direction: 'top', offset: [0, -8], className: 'gm-mark-tip' + (major ? '' : ' minor') });
    mk.on('click', () => { if (tm.rideView) highlightRideRow(k); });
    group.addLayer(mk); markers.push(mk);
  });
  return { group, markers, list, est };
}
function rvZoomClass() {
  if (!tm.map) return;
  tm.map.getContainer().classList.toggle('rv-near', tm.map.getZoom() >= 16);
  rvDeclutter();
}
/* Etiquetas que se encostam: fica a mais importante (saída, chegada, parada, máxima, depois os pontos);
   o ponto com o balão aberto não repete a etiqueta */
const MARK_PRIO = { 1: 0, 2: 1, 4: 2, 3: 3, 0: 4 };
function rvDeclutter() {
  const v = tm.rideView, mks = tm.rvMarks;
  if (!v || !mks) return;
  const order = mks.map((m, k) => k).sort((a, b) => MARK_PRIO[v.list[a][4]] - MARK_PRIO[v.list[b][4]] || a - b);
  const kept = [];
  order.forEach(k => {
    const t = mks[k].getTooltip && mks[k].getTooltip(), el = t && t.getElement && t.getElement();
    if (!el) return;
    el.style.visibility = '';
    if (getComputedStyle(el).display === 'none') return;
    if (mks[k].isPopupOpen && mks[k].isPopupOpen()) { el.style.visibility = 'hidden'; return; }
    const r = el.getBoundingClientRect();
    if (kept.some(q => r.left < q.right + 3 && r.right > q.left - 3 && r.top < q.bottom + 2 && r.bottom > q.top - 2)) el.style.visibility = 'hidden';
    else kept.push(r);
  });
}
function showRideOnMap(id) {
  const r = APP.rides.find(x => x.id === (id != null ? id : editingRideId));
  if (!r) return;
  if (decodeRoute(r.route).length < 2) { showToast('Essa viagem não tem percurso gravado', 'warning'); return; }
  if (tm.plan && tripRecorder().status().active) { showToast('🧭 Termine a navegação para ver os pontos de outra viagem', 'warning'); return; }
  closeModal('modalRide');
  if (currentPage !== 'rides') navigateTo('rides');
  setTimeout(() => {
    if (!tm.map) ensureTripMap();
    if (!tm.map) return;
    closeRideView(true);
    clearTap();
    const pts = decodeRoute(r.route), lay = rideMarkLayer(r, false);
    tm.rideView = { id: r.id, est: lay.est, list: lay.list };
    tm.rvLine = L.polyline(pts, { color: '#7c3aed', weight: 5, opacity: 0.9, interactive: false, lineJoin: 'round' }).addTo(tm.map);
    tm.rvLayer = lay.group.addTo(tm.map); tm.rvMarks = lay.markers;
    if (!tm.rvHook) { tm.map.on('zoomend', rvZoomClass).on('popupopen popupclose', () => setTimeout(rvDeclutter, 0)); tm.rvHook = true; }
    const panel = $('tmRoute');
    if (panel) panel.dataset.key = '';
    setSheet('peek');
    renderRoutePanel();
    setMapFollow(false);
    const ins = mapInsets();
    tm.map.fitBounds(tm.rvLine.getBounds(), { paddingTopLeft: [30, ins.top + 30], paddingBottomRight: [70, ins.bottom + 30], maxZoom: 17, animate: false });
    rvZoomClass();
  }, 120);
}
function closeRideView(silent) {
  if (tm.rvLine) { tm.rvLine.remove(); tm.rvLine = null; }
  if (tm.rvLayer) { tm.rvLayer.remove(); tm.rvLayer = null; }
  tm.rvMarks = null;
  if (!tm.rideView) return;
  tm.rideView = null;
  const panel = $('tmRoute');
  if (panel) panel.dataset.key = 'rv-closed'; // força refazer (ou esconder) o painel
  if (!silent) renderRoutePanel();
}
function focusRideMark(k) {
  const mk = tm.rvMarks && tm.rvMarks[k];
  if (!mk) return;
  setMapFollow(false);
  centerMapOn(mk.getLatLng(), Math.max(tm.map.getZoom(), 16));
  mk.openPopup();
  highlightRideRow(k);
}
function highlightRideRow(k) {
  document.querySelectorAll('#tmRoute .rv-row').forEach(el => el.classList.toggle('active', +el.dataset.k === k));
  const row = document.querySelector(`#tmRoute .rv-row[data-k="${k}"]`);
  if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
}
function renderRideViewPanel(el) {
  const v = tm.rideView, r = APP.rides.find(x => x.id === v.id);
  if (!r) { closeRideView(); return; }
  const key = 'rv:' + r.id;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.classList.remove('hidden');
  const rows = v.list.map((m, k) => {
    const inf = markInfo(r, m, v.est);
    return `<button type="button" class="rv-row" data-k="${k}" onclick="focusRideMark(${k})">
      <span class="rv-ic" style="--c:${m[4] === MARK.PT ? spdColor(m[3]) : 'transparent'}">${m[4] === MARK.PT ? '' : inf.icon}</span>
      <b>${inf.at}</b><span class="rv-what">${escapeHtml(inf.what || inf.far)}</span><span class="rv-spd">${inf.kmh}</span></button>`;
  }).join('');
  el.innerHTML = `
    <div class="gm-title">📍 ${escapeHtml(rideLabel(r))}</div>
    <div class="gm-sub">${fmtDate(r.date)} • ${fmtHour(r.start)}–${fmtHour(r.end)} • ${fmtNum(r.dist)} km • média ${Math.round(rideAvg(r))} km/h${r.maxSpd ? ` • máx ${Math.round(r.maxSpd)} km/h` : ''}</div>
    ${v.est ? '<div class="hint" style="margin:4px 0 0">Viagem gravada antes da v8.4: os horários são estimados pela distância e não há a velocidade de cada ponto.</div>' : `<div class="gm-legend"><i style="background:#10b981"></i>até 30 <i style="background:#f59e0b"></i>30–60 <i style="background:#ef4444"></i>60+ km/h</div>`}
    <div class="rv-list">${rows}</div>
    <div class="gm-actions">
      <button type="button" class="btn btn-primary" onclick="closeRideView(true);replayRide(${r.id},'same')">🔁 Navegar de novo</button>
      <button type="button" class="btn btn-secondary" onclick="openRide(${r.id})">ℹ️ Detalhes</button>
      <button type="button" class="btn btn-ghost" onclick="closeRideView()" aria-label="Fechar">✕</button>
    </div>`;
  layoutSheet();
}

/* Pedaço da rota do começo até "along" metros (ponto final interpolado) */
function routeSlice(plan, along) {
  const c = plan.coords, cum = plan.cum, out = [c[0]];
  for (let i = 1; i < c.length; i++) {
    if (cum[i] <= along) { out.push(c[i]); continue; }
    const seg = cum[i] - cum[i - 1], f = seg ? (along - cum[i - 1]) / seg : 0;
    out.push([c[i - 1][0] + (c[i][0] - c[i - 1][0]) * f, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * f]);
    break;
  }
  return out;
}
/* Trecho da rota por onde você já passou fica cinza (como nos apps de mapa); o azul é o que falta.
   Só avança: sair da rota ou o GPS oscilar não "devolve" o trecho já feito. */
function updateRouteDone(plan) {
  if (!tm.map || !tm.route || !plan || !tm.pos || !plan.coords || plan.coords.length < 2) return;
  const pr = routeProgress(plan, tm.pos);
  if (pr.off > Math.max(50, (tm.pos.acc || 0) * 1.5) || pr.along <= (tm.doneAlong || 0) + 3) return;
  tm.doneAlong = pr.along;
  const ll = routeSlice(plan, pr.along);
  if (!tm.routeDone) {
    tm.routeDoneCase = L.polyline(ll, { color: '#80868b', weight: 10, opacity: 1, interactive: false, lineJoin: 'round' }).addTo(tm.map);
    tm.routeDone = L.polyline(ll, { color: '#bdc1c6', weight: 6, opacity: 1, interactive: false, lineJoin: 'round' }).addTo(tm.map);
  } else { tm.routeDoneCase.setLatLngs(ll); tm.routeDone.setLatLngs(ll); }
  if (tm.ghost) tm.ghost.bringToFront();
  if (tm.track) tm.track.bringToFront();
}

/* Onde você está na rota: distância já feita, quanto falta e distância até a linha */
function routeProgress(plan, pos) {
  const c = plan.coords, kx = 111320 * Math.cos(pos.lat * Math.PI / 180), ky = 110540;
  let best = { off: Infinity, along: 0 };
  for (let i = 0; i < c.length - 1; i++) {
    const ax = (c[i][1] - pos.lng) * kx, ay = (c[i][0] - pos.lat) * ky;
    const bx = (c[i + 1][1] - pos.lng) * kx, by = (c[i + 1][0] - pos.lat) * ky;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const px = ax + t * dx, py = ay + t * dy, off = Math.sqrt(px * px + py * py);
    if (off < best.off) best = { off, along: plan.cum[i] + t * Math.sqrt(len2) };
  }
  if (c.length === 1) best = { off: distanceM(pos, { lat: c[0][0], lng: c[0][1] }), along: 0 };
  const total = plan.cum[plan.cum.length - 1] || plan.dist;
  return { ...best, remain: Math.max(0, total - best.along), total };
}

function fmtRouteDist(m) { return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${fmtNum(m / 1000)} km`; }

function routeCost(m) {
  const kml = currentConsumption(), price = APP.settings.fuelPrice || 0;
  return kml > 0 && price > 0 ? m / 1000 / kml * price : 0;
}

/* Painel da rota. A estrutura só é refeita quando muda o estado (rota nova, navegando, fora da rota,
   chegou); a cada posição só os textos mudam, para não fechar o "passo a passo" nem perder toques. */
/* Painel inferior (parte sempre visível) + passo a passo + faixa de navegação no topo.
   Cada estado é montado uma vez (data-key); a cada posição do GPS só os textos mudam. */
function renderRoutePanel() {
  const el = $('tmRoute');
  if (!el) return;
  if (tm.me) updateMeMarker(); // moto/carro com rota ou viagem; ponto azul sem
  const p = tm.plan;
  const navigating = !!p && !!tripRecorder().status().active;
  navScreenOn(navigating); // tela ligada enquanto navega (voz e mapa)
  renderRecenterBtn();
  renderVoiceBtn();
  applyBigMap();
  if (!navigating && voice.plan != null) voiceReset();
  const root = $('gmRoot'), navEl = $('gmNav');
  if (!navigating) { if (navEl) { navEl.classList.add('hidden'); navEl.innerHTML = ''; navEl.dataset.key = ''; } if (root) root.classList.remove('navigating'); }
  if (tm.rideView && !navigating) { renderSteps(null); renderRideViewPanel(el); return; }
  if (!p) {
    renderSteps(null);
    if (tm.tap) {
      if (el.dataset.key !== 'tap:' + tm.tap.lat + ',' + tm.tap.lng) {
        el.dataset.key = 'tap:' + tm.tap.lat + ',' + tm.tap.lng;
        el.classList.remove('hidden');
        el.innerHTML = `
          <div class="gm-title">📍 Local marcado</div>
          <div class="gm-sub">${tm.tap.lat.toFixed(5)}, ${tm.tap.lng.toFixed(5)}${tm.pos ? ' • a ' + fmtDist(distanceM(tm.pos, tm.tap)) : ''}</div>
          <div class="gm-actions">
            <button type="button" class="btn btn-primary" onclick="routeToTap()">🧭 Traçar rota até aqui</button>
            <button type="button" class="btn btn-ghost" onclick="clearTap()" aria-label="Fechar">✕</button>
          </div>`;
        layoutSheet();
      }
      return;
    }
    if (el.dataset.key === 'calc') return;
    if (el.dataset.key !== '') { el.classList.add('hidden'); el.innerHTML = ''; el.dataset.key = ''; layoutSheet(); }
    return;
  }
  el.classList.remove('hidden');
  updateRouteDone(p);
  const dest = escapeHtml(p.dest.name);
  if (!navigating) {
    const key = 'plan:' + p.at;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    const cost = routeCost(p.dist);
    el.innerHTML = `
      <button type="button" class="gm-close" onclick="cancelRoute()" aria-label="Cancelar rota" title="Cancelar rota">✕</button>
      ${bigMapBtn()}
      <div class="gm-title">${dest}</div>
      ${p.dest.label ? `<div class="gm-sub">${escapeHtml(p.dest.label)}</div>` : ''}
      ${tm.ghost ? '<div class="gm-legend"><i class="lg-ghost"></i>percurso que você gravou <i class="lg-done"></i>trecho já feito</div>' : ''}
      <div class="gm-eta"><b>${fmtDur(p.dur)}</b> (${fmtRouteDist(p.dist)})${cost ? ` • ⛽ ~${fmt(cost)}` : ''}</div>
      ${trafficLine(p)}
      <div class="gm-actions">
        <button type="button" class="btn btn-primary" id="tmTripBtn" onclick="openTripPlan()">🛣️ Paradas e radares${p.pois && !p.pois.err ? ` (${p.pois.list.length})` : tm.poiBusy === p.at ? ' …' : ''}</button>
        <button type="button" class="btn btn-secondary" onclick="openSteps()">☰ Passo a passo</button>
        <button type="button" class="btn btn-secondary" onclick="openNav('google')">🧭 Google Maps</button>
        <button type="button" class="btn btn-secondary" onclick="openNav('waze')">Waze</button>
        <button type="button" class="btn btn-secondary" onclick="openNav('osmand')">OsmAnd</button>
      </div>`;
    renderSteps(p);
    layoutSheet();
    return;
  }
  if (root) root.classList.add('navigating');
  const prog = tm.pos ? routeProgress(p, tm.pos) : null;
  if (!prog) {
    if (el.dataset.key !== 'wait:' + p.at) { el.dataset.key = 'wait:' + p.at; el.innerHTML = `<div class="gm-title">${dest}</div><div class="gm-sub">📍 Aguardando sua localização...</div>`; layoutSheet(); }
    return;
  }
  const arrived = prog.remain < 40 || distanceM(tm.pos, p.dest) < 40;
  const off = !arrived && prog.off > Math.max(50, (tm.pos.acc || 0) * 1.5);
  if (off) { if (!tm.offSince) tm.offSince = Date.now(); } else tm.offSince = 0;
  // fora da rota por mais de 20 s: recalcula sozinho (no máximo 1 vez por minuto)
  if (off && Date.now() - tm.offSince > 20000 && Date.now() - tm.lastCalc > 60000 && !tm.busy) calcRoute(p.dest, tm.pos, false);
  // rota com trânsito: atualiza o trânsito e a chegada a cada 10 minutos
  else if (!off && p.src === 'tomtom' && ttUsable() && Date.now() - tm.lastCalc > 600000 && !tm.busy) calcRoute(p.dest, tm.pos, false);
  const key = `nav:${p.at}:${arrived ? 'a' : off ? 'o' : 'n'}`;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    navEl.dataset.key = key;
    navEl.classList.remove('hidden');
    navEl.innerHTML = arrived
      ? `<div class="tm-next"><span class="tm-next-icon">🏁</span><div><small>Você chegou!</small><b>${dest}</b></div></div>`
      : `<div class="tm-next${off ? ' tm-off' : ''}"><span class="tm-next-icon" id="tmNextIcon"></span><div><small id="tmNextSub"></small><b id="tmNextText"></b></div></div>`;
    el.innerHTML = arrived ? `
      <button type="button" class="gm-close" onclick="cancelRoute()" aria-label="Limpar rota" title="Limpar rota">✕</button>
      <div class="gm-title">Você chegou! 🏁</div>
      <div class="gm-sub">${dest}</div>
      <div class="gm-actions"><button type="button" class="btn btn-danger" onclick="stopRide()">⏹️ Encerrar viagem</button><button type="button" class="btn btn-ghost" onclick="clearRoute(true)">Limpar rota</button></div>`
      : `
      <button type="button" class="gm-close" onclick="cancelRoute()" aria-label="Cancelar rota" title="Cancelar rota (a viagem continua gravando)">✕</button>
      ${bigMapBtn()}
      <div class="gm-eta"><b id="tmEtaMin"></b> • <span id="tmRemainKm"></span> • chegada <span id="tmEta"></span></div>
      <div class="gm-sub">Faltam <span id="tmRemain"></span> até 🏁 ${dest}</div>
      ${trafficLine(p)}
      <div class="gm-actions">
        ${off ? '<button type="button" class="btn btn-primary" onclick="recalcRoute()">🔄 Recalcular</button>' : ''}
        <button type="button" class="btn btn-secondary" onclick="openTripPlan()">🛣️ Paradas</button>
        <button type="button" class="btn btn-secondary" onclick="openNav('google')">🧭 Google Maps</button>
        <button type="button" class="btn btn-secondary" onclick="openNav('waze')">Waze</button>
        <button type="button" class="btn btn-secondary" onclick="openNav('osmand')">OsmAnd</button>
      </div>`;
    layoutSheet();
  }
  voiceTick(p, prog, arrived ? null : (p.steps.find(s => s.at > prog.along + 8) || p.steps[p.steps.length - 1]), off, arrived);
  if (arrived) return;
  const next = p.steps.find(s => s.at > prog.along + 8) || p.steps[p.steps.length - 1];
  const left = p.dur * (prog.remain / (prog.total || 1));
  $('tmNextIcon').textContent = off ? '⚠️' : next ? next.icon : '⬆️';
  $('tmNextText').textContent = off ? 'Fora da rota' : next ? next.text : 'Siga a rota';
  $('tmNextSub').textContent = off ? `a ${fmtRouteDist(prog.off)} da rota` : next ? 'em ' + fmtRouteDist(Math.max(0, next.at - prog.along)) : '';
  $('tmRemain').textContent = fmtRouteDist(prog.remain);
  $('tmRemainKm').textContent = fmtRouteDist(prog.remain);
  $('tmEtaMin').textContent = fmtDur(left);
  $('tmEta').textContent = '~' + fmtHour(Date.now() + left * 1000);
}

/* Passo a passo (na parte de baixo do painel) */
function renderSteps(p) {
  const el = $('tmSteps');
  if (!el) return;
  const key = p ? 'steps:' + p.at : '';
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.classList.toggle('hidden', !p);
  el.innerHTML = p ? `<h4>Passo a passo (${p.steps.length})</h4>
    ${p.steps.map(s => `<div class="tm-step"><span>${s.icon}</span><div>${escapeHtml(s.text)}${s.dist ? `<small>${fmtRouteDist(s.dist)}</small>` : ''}</div></div>`).join('')}
    <p class="hint" style="margin:var(--sp-2) 0 0">${p.src === 'tomtom' ? 'Rota e tempo com o trânsito de agora: TomTom.' : 'Tempo estimado para carro. Rota: OSRM / © OpenStreetMap.'}</p>` : '';
}
function openSteps() { setSheet('full'); const m = $('gmMore'), st = $('tmSteps'); if (m && st) m.scrollTop = Math.max(0, st.offsetTop - m.offsetTop - 8); }

/* ---------- painel inferior: arrastar para cima/baixo ---------- */
function setSheet(state) {
  const sh = $('gmSheet');
  if (!sh) return;
  sh.dataset.state = state === 'full' ? 'full' : 'peek';
  sh.style.transform = '';
  if (state !== 'full') { const m = $('gmMore'); if (m) m.scrollTop = 0; }
}
function toggleSheet() { const sh = $('gmSheet'); if (sh) setSheet(sh.dataset.state === 'full' ? 'peek' : 'full'); }
/* altura da parte sempre visível: os botões do mapa ficam logo acima dela */
function layoutSheet() {
  const root = $('gmRoot'), grab = $('gmGrab');
  if (root && isLand()) { root.style.setProperty('--peek', '0px'); layoutMapButtons(); return; }
  if (!root || !grab || !grab.offsetHeight) return;
  const h = Math.min(grab.offsetHeight, root.clientHeight * 0.6);
  root.style.setProperty('--peek', Math.round(h) + 'px');
  layoutMapButtons();
}
/* Botões do mapa: se a coluna de cima (voz, tipo de mapa) encostar na de baixo (SOS, ver tudo,
   minha posição) - painel alto, tela baixa, letra grande -, a de cima vai para o lado da de baixo */
function layoutMapButtons() {
  const root = $('gmRoot');
  if (!root) return;
  const measure = () => {
    if ($('gmLayers') && !$('gmLayers').classList.contains('hidden')) return; // menu aberto: não mexe
    const side = root.querySelector('.gm-side'), fabs = root.querySelector('.gm-fabs');
    if (!side || !fabs || !root.offsetHeight) return;
    const was = root.classList.contains('gm-tight');
    root.classList.remove('gm-tight');
    const btns = [...side.querySelectorAll('.gm-fab:not(.hidden)')];
    const sideBottom = btns.length ? Math.max(...btns.map(x => x.getBoundingClientRect().bottom)) : 0;
    const fabBtns = [...fabs.querySelectorAll('.gm-fab')].filter(x => x.offsetParent);
    const fabsTop = fabBtns.length ? Math.min(...fabBtns.map(x => x.getBoundingClientRect().top)) : Infinity;
    const tight = sideBottom > 0 && sideBottom + 10 > fabsTop;
    root.classList.toggle('gm-tight', tight);
    if (tight !== was && tm.map) setTimeout(() => tm.map && tm.map.invalidateSize(), 0);
  };
  requestAnimationFrame(measure);
  clearTimeout(tm.btnTimer);
  tm.btnTimer = setTimeout(measure, 360); // de novo quando a animação do painel termina
}
function setupSheet() {
  const sh = $('gmSheet'), grab = $('gmGrab');
  if (!sh || sh.dataset.ready) return;
  sh.dataset.ready = '1';
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(layoutSheet).observe(grab);
  window.addEventListener('resize', layoutSheet);
  let y0 = null, t0 = 0, base = 0, moved = false, last = 0;
  const range = () => sh.offsetHeight - grab.offsetHeight;
  grab.addEventListener('pointerdown', e => {
    if (isLand()) return; // tela deitada: painel lateral fixo, sem arrastar
    if (e.target.closest('button,a,input,select,textarea,summary')) return;
    y0 = e.clientY; last = y0; t0 = Date.now(); moved = false;
    base = sh.dataset.state === 'full' ? 0 : range();
  });
  window.addEventListener('pointermove', e => {
    if (y0 == null) return;
    const dy = e.clientY - y0;
    if (!moved && Math.abs(dy) < 6) return;
    if (!moved) { moved = true; sh.classList.add('dragging'); }
    last = e.clientY;
    sh.style.transform = `translateY(${Math.max(0, Math.min(range(), base + dy))}px)`;
  });
  const end = () => {
    if (y0 == null) return;
    const dy = last - y0, v = dy / Math.max(1, Date.now() - t0);
    y0 = null;
    sh.classList.remove('dragging');
    if (!moved) return;
    const pos = Math.max(0, Math.min(range(), base + dy));
    setSheet(v < -0.4 ? 'full' : v > 0.4 ? 'peek' : pos < range() / 2 ? 'full' : 'peek');
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

/* Tela deitada (central multimídia do carro, tela de guidão, tablet ou celular deitado):
   menu vira uma barra lateral e o painel do mapa fica ao lado do mapa */
const LAND_MQ = window.matchMedia ? window.matchMedia('(orientation: landscape) and (min-width: 640px)') : null;
function isLand() { return !!(LAND_MQ && LAND_MQ.matches); }
function applyOrientation() {
  const land = isLand(), was = document.body.classList.contains('land');
  document.body.classList.toggle('land', land);
  if (land === was && document.body.dataset.orient) return;
  document.body.dataset.orient = land ? 'land' : 'port';
  const sh = $('gmSheet');
  if (sh) sh.style.transform = '';
  layoutSheet();
  if (typeof tm !== 'undefined' && tm.map) setTimeout(() => {
    tm.map.invalidateSize();
    layoutSheet();
    if (tm.follow && tm.pos) centerMapOn([tm.pos.lat, tm.pos.lng], null, { animate: false });
  }, 80);
}
function setupOrientation() {
  applyOrientation();
  if (!LAND_MQ) return;
  if (LAND_MQ.addEventListener) LAND_MQ.addEventListener('change', applyOrientation);
  else if (LAND_MQ.addListener) LAND_MQ.addListener(applyOrientation);
}

function recalcRoute() {
  if (tm.plan && tm.pos) calcRoute(tm.plan.dest, tm.pos, false);
}

/* Navegação por voz nos apps de mapa (o MotoGestão continua gravando a viagem) */
function openNav(app) {
  const p = tm.plan;
  if (!p) return;
  const { lat, lng } = p.dest;
  if (app === 'osmand') { openOsmAnd(lat, lng, p.dest.name); return; }
  openExternal(app === 'waze'
    ? `https://waze.com/ul?ll=${lat.toFixed(6)},${lng.toFixed(6)}&navigate=yes`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}&travelmode=driving&dir_action=navigate`);
}

/* OsmAnd (mapas offline do OpenStreetMap): no Android abre o destino direto no app OsmAnd se estiver
   instalado (senão o Android oferece os apps de mapa); no navegador, o link do OsmAnd */
function openOsmAnd(lat, lng, name) {
  const la = lat.toFixed(6), lo = lng.toFixed(6);
  const geo = `geo:${la},${lo}?q=${la},${lo}(${encodeURIComponent(String(name || 'Destino').replace(/[()]/g, ''))})`;
  if (window.AndroidBridge && window.AndroidBridge.openInApp) { window.AndroidBridge.openInApp(geo, 'net.osmand.plus,net.osmand'); return; }
  openExternal(`https://osmand.net/map?pin=${la},${lo}#16/${la}/${lo}`);
}

/* =====================================================
   NAVEGAÇÃO: velocímetro, radares e paradas no caminho
   (dados do OpenStreetMap pela API Overpass)
   ===================================================== */
const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
let overpassFirst = 0;
async function overpass(q, ms = 20000) {
  let lastErr = new Error('overpass');
  for (let k = 0; k < OVERPASS_URLS.length; k++) {
    const i = (overpassFirst + k) % OVERPASS_URLS.length;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), ms);
    try {
      const r = await fetch(OVERPASS_URLS[i], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j || !Array.isArray(j.elements)) throw new Error('overpass');
      if (!j.elements.length && j.remark && /error|timed? ?out/i.test(j.remark)) throw new Error(j.remark);
      overpassFirst = i; // o servidor que respondeu é tentado primeiro na próxima vez
      return j.elements;
    } catch (e) { lastErr = e; } finally { clearTimeout(timer); }
  }
  throw lastErr;
}
/* "60", "60 km/h", "40 mph" → km/h (limites por categoria como "BR:urban" ficam sem número) */
function parseMaxspeed(v) {
  const m = String(v || '').match(/^\s*(\d{2,3})\s*(mph)?/i);
  if (!m) return 0;
  return m[2] ? Math.round(+m[1] * 1.609) : +m[1];
}
function bearingTo(a, b) {
  const y = Math.sin((b.lng - a.lng) * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180);
  const x = Math.cos(a.lat * Math.PI / 180) * Math.sin(b.lat * Math.PI / 180) - Math.sin(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.cos((b.lng - a.lng) * Math.PI / 180);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
const angDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/* ---------- radares ("lombadas eletrônicas") ---------- */
tm.radars = new Map();
function addRadars(list) {
  list.forEach(r => { if (r && isFinite(r.lat) && isFinite(r.lng)) tm.radars.set(r.id, r); });
}
function radarFromEl(e) {
  const lat = e.lat != null ? e.lat : e.center && e.center.lat, lng = e.lon != null ? e.lon : e.center && e.center.lon;
  const t = e.tags || {};
  return { id: e.type + e.id, lat, lng, max: parseMaxspeed(t.maxspeed), name: t.name || '' };
}
/* Busca os radares em volta enquanto grava (a cada 2 km andados, no máximo 1 vez por minuto) */
async function roamRadars(pos) {
  if (APP.settings.radarAlert === false || tm.radarBusy || !pos) return;
  const last = tm.radarAt;
  if (last && (Date.now() - last.t < 60000 || distanceM(last, pos) < 2000)) return;
  tm.radarBusy = true;
  tm.radarAt = { lat: pos.lat, lng: pos.lng, t: Date.now() };
  try {
    const els = await overpass(`[out:json][timeout:15];node(around:4000,${pos.lat.toFixed(5)},${pos.lng.toFixed(5)})["highway"="speed_camera"];out;`, 15000);
    addRadars(els.map(radarFromEl));
  } catch (e) { tm.radarAt.t = Date.now() - 30000; } finally { tm.radarBusy = false; } // falhou: tenta de novo em 30 s
}
/* Radar à frente: até 600 m e na direção em que a moto anda */
function radarAhead(pos, brg) {
  let best = null;
  tm.radars.forEach(r => {
    const d = distanceM(pos, r);
    if (d > 600 || (best && d >= best.d)) return;
    if (brg != null ? angDiff(bearingTo(pos, r), brg) > 60 && d > 40 : d > 250) return;
    best = { r, d };
  });
  return best;
}
function curSpeedKmh() {
  const p = tm.pos;
  if (p && p.spd != null && p.spd >= 0 && Date.now() - p.t < 10000) return p.spd * 3.6;
  const st = tripRecorder().status();
  return st.active && st.curSpd != null && Date.now() - st.lastFix < 10000 ? st.curSpd * 3.6 : 0;
}
function curHeading() {
  const p = tm.pos;
  if (!p || Date.now() - p.t > 10000) return null;
  if (p.brg != null && isFinite(p.brg) && (p.spd == null || p.spd > 1.5)) return p.brg;
  return p.calcBrg != null ? p.calcBrg : null;
}

/* Velocímetro no mapa: verde até a velocidade ideal da moto, amarelo acima, vermelho acima do limite */
function updateSpeedHud() {
  const box = $('gmSpeed');
  if (!box) return;
  const st = tripRecorder().status(), spd = curSpeedKmh();
  const show = currentPage === 'rides' && (st.active || spd > 8); // só gravando ou andando
  const near = show && tm.pos && APP.settings.radarAlert !== false ? radarAhead(tm.pos, curHeading()) : null;
  box.classList.toggle('hidden', !show);
  updateRadarAlert(near, spd);
  if (!show) return;
  const road = speedAlertTick(spd, near); // limite da via (OpenStreetMap) e aviso por voz
  const ideal = idealSpeed(), v = Math.round(spd), limit = (near && near.r.max) || (road && road.max) || 0, personal = +APP.settings.speedMax || 0;
  $('gmSpdVal').textContent = v;
  const cls = (limit && v > limit + 2) || (personal && v > personal) ? 'over' : v > ideal.top ? 'fast' : v > ideal.max ? 'warn' : 'ok';
  const el = $('gmSpd');
  el.className = 'gm-spd ' + cls;
  el.title = `Ideal para ${profName()}: ${ideal.min}–${ideal.max} km/h`;
  const lim = $('gmLimit');
  lim.classList.toggle('hidden', !limit);
  if (limit) { lim.textContent = limit; lim.title = near && near.r.max ? 'Limite do radar' : 'Limite da via' + (road && road.name ? ': ' + road.name : ''); }
}
function updateRadarAlert(near, spd) {
  const el = $('gmAlert');
  if (!el) return;
  if (!near || currentPage !== 'rides') { el.classList.add('hidden'); tm.radarShown = null; return; }
  const r = near.r, over = r.max && spd > r.max + 2;
  const key = r.id + (over ? ':o' : '');
  const nav = $('gmNav');
  el.style.top = nav && !nav.classList.contains('hidden') && nav.offsetHeight ? (nav.offsetTop + nav.offsetHeight + 8) + 'px' : '';
  el.classList.remove('hidden');
  el.classList.toggle('over', !!over);
  el.innerHTML = `<span class="gm-alert-icon">📸</span><div><b>${over ? 'Reduza! ' : ''}Radar em ${fmtRouteDist(near.d)}</b><small>${r.max ? `Limite ${r.max} km/h` : 'Lombada eletrônica / fiscalização'}${r.name ? ' • ' + escapeHtml(r.name) : ''}</small></div>${r.max ? `<span class="gm-limit-sign">${r.max}</span>` : ''}`;
  voiceRadar(r, near.d, over);
  if (tm.radarShown !== key) {
    if (!tm.radarShown || !tm.radarShown.startsWith(r.id)) vibrate(over ? [300, 120, 300] : [120, 80, 120]);
    else if (over) vibrate([300, 120, 300]);
    tm.radarShown = key;
  }
}
/* Chamado a cada posição do GPS */
function navOnFix(f) {
  const prev = tm.navPrev; // direção calculada pelas posições, para quando o GPS não informa
  if (!prev || distanceM(prev, f) > 15) tm.navPrev = { lat: f.lat, lng: f.lng, brg: prev ? bearingTo(prev, f) : null };
  tm.pos.calcBrg = tm.navPrev.brg;
  if (tripRecorder().status().active) roamRadars(tm.pos);
  updateSpeedHud();
}

/* ---------- viagem do ponto A ao ponto B: postos, paradas e radares no caminho ---------- */
const POI_KIND = { radar: ['📸', 'Radar'], fuel: ['⛽', 'Posto'], rest: ['☕', 'Parada'] };
async function fetchRoutePois(plan) {
  if (!plan || !plan.coords || plan.coords.length < 2) return;
  const total = plan.cum[plan.cum.length - 1] || plan.dist;
  // linha simplificada sem cortar as curvas (no máximo ~15-60 m da pista), com até 300 pontos
  let pts = plan.coords, tol = 15;
  do { pts = simplifyRoute(plan.coords, tol); tol *= 1.6; } while (pts.length > 300 && tol < 200);
  const camR = Math.round(55 + tol / 1.6); // raio da busca de radares cresce com a simplificação
  const line = pts.map(c => c[0].toFixed(5) + ',' + c[1].toFixed(5)).join(',');
  const fr = fuelRange();
  const long = total >= 30000 || (fr && fr.remain != null && fr.remain < total + 30000);
  // primeiro os radares (consulta rápida, aparecem logo); depois os postos e paradas (mais pesada).
  // Uma de cada vez: os servidores públicos recusam pedidos simultâneos do mesmo aparelho.
  const qCam = `[out:json][timeout:25];node(around:${camR},${line})["highway"="speed_camera"];out;`;
  const qStop = `[out:json][timeout:40];(nwr(around:250,${line})["amenity"="fuel"];nwr(around:400,${line})["highway"~"^(rest_area|services)$"];);out center;`;
  const at = plan.at, current = () => tm.plan && tm.plan.at === at;
  const conv = els => els.map(e => {
    const t = e.tags || {}, lat = e.lat != null ? e.lat : e.center && e.center.lat, lng = e.lon != null ? e.lon : e.center && e.center.lon;
    if (!isFinite(lat) || !isFinite(lng)) return null;
    const kind = t.highway === 'speed_camera' ? 'radar' : t.amenity === 'fuel' ? 'fuel' : 'rest';
    const pr = routeProgress(plan, { lat, lng });
    if (pr.off > (kind === 'radar' ? camR + 30 : kind === 'fuel' ? 400 : 600)) return null;
    return { id: e.type + e.id, kind, lat: +lat.toFixed(6), lng: +lng.toFixed(6), along: Math.round(pr.along), off: Math.round(pr.off),
      name: (t.name || t.brand || '').slice(0, 60), max: kind === 'radar' ? parseMaxspeed(t.maxspeed) : 0, open24: t.opening_hours === '24/7' };
  }).filter(Boolean);
  const publish = (list, extra) => {
    if (!current()) return;
    list.sort((a, b) => a.along - b.along);
    // um posto por trecho de 300 m (os dois lados da pista contam como um)
    const pois = list.filter((p, i) => p.kind !== 'fuel' || !list.slice(0, i).some(o => o.kind === 'fuel' && Math.abs(o.along - p.along) < 300 && distanceM(o, p) < 400));
    tm.plan.pois = { at: Date.now(), long, list: pois, ...extra };
    savePlan(tm.plan);
    addRadars(pois.filter(p => p.kind === 'radar'));
    drawPois();
    renderTripCard();
    const el = $('tmRoute');
    if (el && el.dataset.key && el.dataset.key.startsWith('plan:')) { el.dataset.key = ''; renderRoutePanel(); }
  };
  tm.poiBusy = at;
  renderTripCard();
  let list = [], fails = 0;
  try { list = conv(await overpass(qCam, 30000)); } catch (e) { fails++; }
  if (long && current()) {
    if (!fails) publish(list.slice(), { loading: true });
    try { list = list.concat(conv(await overpass(qStop, 45000))); } catch (e) { fails++; }
  }
  if (tm.poiBusy === at) tm.poiBusy = null;
  if (!current()) return;
  if (fails === (long ? 2 : 1)) { tm.plan.pois = { at: Date.now(), long, list: [], err: true }; drawPois(); renderTripCard(); return; }
  publish(list, fails ? { partial: true } : {});
}
function drawPois() {
  if (tm.poiLayer) { tm.poiLayer.remove(); tm.poiLayer = null; }
  const p = tm.plan;
  if (!tm.map || !p || !p.pois || !p.pois.list.length) return;
  tm.poiLayer = L.layerGroup(p.pois.list.slice(0, 300).map(o => L.marker([o.lat, o.lng], {
    icon: L.divIcon({ className: 'gm-icon', html: `<div class="gm-poi gm-poi-${o.kind}">${o.kind === 'radar' && o.max ? o.max : POI_KIND[o.kind][0]}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
    keyboard: false, title: `${POI_KIND[o.kind][1]}${o.name ? ': ' + o.name : ''} • km ${fmtNum(o.along / 1000)}`
  }))).addTo(tm.map);
}
function poiCounts(p) {
  const l = p && p.pois ? p.pois.list : [];
  return { radar: l.filter(o => o.kind === 'radar').length, fuel: l.filter(o => o.kind === 'fuel').length, rest: l.filter(o => o.kind === 'rest').length };
}
const kmMark = m => 'km ' + fmtNum(m / 1000, m < 10000 ? 1 : 0);

/* Plano de abastecimento: até onde a autonomia leva e o último posto antes disso (com 15% de reserva) */
function fuelPlan(p) {
  const fr = fuelRange();
  if (!fr) return { unknown: true };
  const total = p.cum[p.cum.length - 1] || p.dist, tankKm = fr.total * 1000;
  let range = (fr.remain != null ? fr.remain : fr.total) * 1000;
  const reserve = Math.max(20000, tankKm * 0.15), fuels = p.pois ? p.pois.list.filter(o => o.kind === 'fuel') : [];
  const stops = [];
  let pos = 0;
  for (let k = 0; k < 12 && pos + range - reserve < total; k++) {
    const lim = pos + range - reserve;
    const cand = fuels.filter(o => o.along > pos + 5000 && o.along <= lim).pop();
    if (!cand) { stops.push({ gap: true, from: pos, to: Math.max(pos, lim) }); break; }
    stops.push(cand);
    pos = cand.along;
    range = tankKm;
  }
  return { fr, total, assumedFull: fr.remain == null, stops, spare: Math.max(0, (fr.remain != null ? fr.remain : fr.total) * 1000 - total) };
}
/* Paradas de descanso: a cada ~2 h ou ~120 km (até 175 cc) / ~180 km (motos maiores) */
function restPlan(p) {
  const total = p.cum[p.cum.length - 1] || p.dist, prof = motoProfile(), ideal = idealSpeed(prof);
  const motoH = total / 1000 / Math.max(35, Math.min(ideal.max, p.dist / Math.max(1, p.dur) * 3.6)) * 3600; // moto: tempo pela velocidade média da rota, limitada à ideal
  const every = Math.min(prof.cls <= 1 ? 120000 : 180000, total / (motoH / 7200));
  const out = [];
  if (total < 90000 && motoH < 7200) return { stops: out, motoH, every };
  const cands = p.pois ? p.pois.list.filter(o => o.kind !== 'radar') : [];
  for (let m = every; m < total - 25000; m += every) {
    const near = cands.filter(o => Math.abs(o.along - m) < 25000).sort((a, b) => (a.kind === 'rest' ? -5000 : 0) + Math.abs(a.along - m) - ((b.kind === 'rest' ? -5000 : 0) + Math.abs(b.along - m)))[0];
    out.push({ at: m, poi: near || null });
  }
  return { stops: out, motoH, every };
}
function renderTripCard() {
  const el = $('tmTrip');
  if (!el) return;
  const p = tm.plan;
  if (!p) { el.classList.add('hidden'); el.innerHTML = ''; el.dataset.key = ''; return; }
  const key = p.at + ':' + (p.pois ? p.pois.at : tm.poiBusy === p.at ? 'busy' : 'none') + ':' + APP.fuel.length;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.classList.remove('hidden');
  const prof = motoProfile(), ideal = idealSpeed(prof), total = p.cum[p.cum.length - 1] || p.dist;
  const kml = currentConsumption(), liters = kml > 0 ? total / 1000 / kml : 0, price = APP.settings.fuelPrice || 0;
  const rp = restPlan(p), fp = fuelPlan(p), c = poiCounts(p);
  const poiName = o => escapeHtml(o.name || POI_KIND[o.kind][1] + (o.kind === 'fuel' ? ' sem nome' : ''));
  const loading = tm.poiBusy === p.at && !p.pois;
  let fuelHtml;
  if (fp.unknown) fuelHtml = '<p class="hint">Cadastre o consumo (ou abasteça com tanque cheio 2 vezes) e o tanque em Configurações para o app calcular a autonomia.</p>';
  else if (p.pois && p.pois.loading && fp.stops.length) fuelHtml = '<p class="hint">🔎 Calculando com os postos do caminho...</p>';
  else if (!fp.stops.length) fuelHtml = `<p>✅ A autonomia de ~${fmtKm((fp.fr.remain != null ? fp.fr.remain : fp.fr.total))} km cobre a viagem${fp.spare > 0 ? `, sobrando ~${fmtKm(fp.spare / 1000)} km` : ''}.${fp.assumedFull ? ' <small>(considerando tanque cheio na saída)</small>' : ''}</p>`;
  else fuelHtml = fp.stops.map(s => s.gap
    ? `<div class="tm-trip-row warn"><span>⚠️</span><div><b>Sem posto conhecido entre ${kmMark(s.from)} e ${kmMark(s.to)}</b><small>Abasteça antes desse trecho ou leve reserva.</small></div></div>`
    : `<div class="tm-trip-row"><span>⛽</span><div><b>${kmMark(s.along)} • ${poiName(s)}</b><small>Abasteça aqui${s.open24 ? ' • 24 h' : ''}${s.off > 60 ? ` • a ${fmtRouteDist(s.off)} da pista` : ''}</small></div></div>`).join('')
    + (fp.assumedFull ? '<p class="hint">Considerando tanque cheio na saída.</p>' : '');
  const radars = p.pois ? p.pois.list.filter(o => o.kind === 'radar') : [];
  const due = expertNext(6).filter(r => r.st.status === 'danger' || (r.st.status === 'warning') || (r.st.kmLeft !== Infinity && r.st.kmLeft < total / 1000 * 1.2));
  const specs = expertSpecs(prof);
  el.innerHTML = `
    <h4>🛣️ Viagem até ${escapeHtml(p.dest.name)}</h4>
    <div class="st-grid">
      <div><span>Distância</span><b>${fmtRouteDist(total)}</b></div>
      <div><span>${prof.car ? 'Tempo estimado' : 'Tempo de moto'}</span><b>~${fmtDur(rp.motoH)}</b></div>
      <div><span>Combustível</span><b>${liters ? fmtNum(liters, 1) + ' L' : '—'}</b></div>
      <div><span>Custo</span><b>${liters && price ? fmt(liters * price) : '—'}</b></div>
    </div>
    <p class="hint">🎯 Cruzeiro ideal para ${profName(prof)}: ${ideal.min}–${ideal.max} km/h. Acima de ${ideal.top} km/h o consumo e o desgaste sobem.</p>
    ${loading || (p.pois && p.pois.loading) ? `<p class="hint">🔎 Procurando ${p.pois ? 'postos e paradas' : 'postos, paradas e radares'} no caminho...</p>` : ''}
    ${p.pois && p.pois.partial ? '<p class="hint">📶 Parte dos dados não carregou. <button type="button" class="btn btn-sm btn-ghost" onclick="retryPois()">Tentar de novo</button></p>' : ''}
    ${p.pois && p.pois.err ? '<p class="hint">📶 Não foi possível buscar postos e radares agora. <button type="button" class="btn btn-sm btn-ghost" onclick="retryPois()">Tentar de novo</button></p>' : ''}
    <h5>⛽ Abastecimento</h5>${fuelHtml}
    ${p.pois && !p.pois.long ? '<p class="hint">Trajeto curto: postos não listados.</p>' : ''}
    <h5>☕ Paradas para descanso</h5>
    ${rp.stops.length ? rp.stops.map((s, i) => `<div class="tm-trip-row"><span>☕</span><div><b>Parada ${i + 1} • ${kmMark(s.at)}</b><small>${s.poi ? `${POI_KIND[s.poi.kind][0]} ${poiName(s.poi)} (${kmMark(s.poi.along)})` : 'Escolha um posto ou local seguro perto daqui'} • ~${fmtDur(rp.motoH * s.at / total)} de viagem</small></div></div>`).join('')
      : `<p>Viagem de ~${fmtDur(rp.motoH)}: sem parada obrigatória. Pare se sentir cansaço ou dor.</p>`}
    <p class="hint">Pare 15 min a cada ~2 h (ou ~${fmtKm(rp.every / 1000)} km): beba água, alongue e confira os pneus${prof.car ? '' : ' e a corrente'}.</p>
    <h5>📸 Radares e lombadas eletrônicas (${radars.length})</h5>
    ${radars.length ? radars.slice(0, 30).map(o => `<div class="tm-trip-row"><span class="tm-trip-lim">${o.max || '📸'}</span><div><b>${kmMark(o.along)}${o.name ? ' • ' + escapeHtml(o.name) : ''}</b><small>${o.max ? `Limite ${o.max} km/h` : 'Limite não informado'}</small></div></div>`).join('') + (radars.length > 30 ? `<p class="hint">+${radars.length - 30} radares</p>` : '')
      : `<p class="hint">${p.pois ? 'Nenhum radar cadastrado no OpenStreetMap neste caminho. Respeite as placas.' : loading ? '...' : '—'}</p>`}
    <h5>🧑‍🔧 Antes de sair</h5>
    ${isLongPlan(p) ? (() => { const sp = safetyProgress(p), done = safetyState(p).done; return `<button type="button" class="btn btn-block ${done ? 'btn-secondary' : 'btn-primary'} sf-open" onclick="openSafety()">🛡️ Checklist de segurança da viagem ${done ? '✅' : `(${sp.done}/${sp.total})`}</button>`; })() : ''}
    <ul class="ex-tips">
      ${due.map(r => `<li><b>${escapeHtml(r.item.icon)} ${escapeHtml(r.item.name)}</b>: ${r.st.status === 'danger' ? 'vencido' : escapeHtml(r.st.detail)}. Resolva antes da viagem.</li>`).join('')}
      ${prof.car ? `<li>Calibre os pneus a frio pela etiqueta da porta (com carro cheio, use a pressão de carga) e confira o estepe.</li>
      <li>Confira óleo, água do radiador, luzes, freios, palhetas e o desgaste dos pneus.</li>
      ${total > 150000 ? '<li>Leve documento, triângulo, macaco, chave de roda e carregador.</li>' : ''}` : `<li>${escapeHtml(specs[1][2])}</li>
      ${prof.type !== 'scooter' ? '<li>Corrente limpa, lubrificada e na folga certa.</li>' : ''}
      <li>Confira o nível do óleo, luzes, freios e o desgaste dos pneus.</li>
      ${total > 150000 ? '<li>Leve capa de chuva, documento, câmara/kit de reparo e carregador.</li>' : ''}`}
    </ul>
    <p class="hint">Postos, paradas e radares: © colaboradores do OpenStreetMap (podem estar incompletos).</p>`;
  if (c.radar + c.fuel + c.rest === 0 && !p.pois && !loading && navigator.onLine !== false) fetchRoutePois(p);
}
function retryPois() { if (tm.plan) { tm.plan.pois = null; fetchRoutePois(tm.plan); } }
function openTripPlan() { setSheet('full'); const m = $('gmMore'); if (m) m.scrollTop = 0; }

/* =====================================================
   REGISTRO RÁPIDO (botão ➕)
   ===================================================== */
function quickAction(kind) {
  closeModal('modalQuickAdd');
  if (kind === 'fuel') { navigateTo('fuel'); cancelFuelEdit(); setTimeout(() => $('fuelLiters').focus(), 150); }
  if (kind === 'maint') openRegisterMaint();
  if (kind === 'expense') openNewExpense();
  if (kind === 'km') openUpdateKm();
  if (kind === 'ride') { navigateTo('rides'); if (!tripRecorder().status().active) startRide(); }
  if (kind === 'wash') {
    let wash = APP.maintenanceItems.find(i => i.name === 'Lavagem');
    if (!wash) { wash = { ...DEFAULT_ITEMS.find(i => i.name === 'Lavagem'), id: uid() }; APP.maintenanceItems.push(wash); persist(); }
    openMarkDone(wash.id);
  }
  if (kind === 'doc') { navigateTo('docs'); openModal('modalNewDoc'); }
  if (kind === 'fine') { navigateTo('docs'); openModal('modalNewFine'); }
}

/* =====================================================
   MODAIS E AVISOS
   ===================================================== */
function openModal(id) {
  $(id).classList.add('active');
  initDateInputs();
}

function closeModal(id) {
  $(id).classList.remove('active');
}

document.addEventListener('click', e => {
  if (e.target.classList && e.target.classList.contains('modal-overlay') && !e.target.classList.contains('modal-lock')) e.target.classList.remove('active');
});

function showToast(message, type = 'info') {
  const c = $('toastContainer');
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  t.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span class="toast-message">${escapeHtml(message)}</span>`;
  c.appendChild(t);
  while (c.children.length > 3) c.firstChild.remove();
  setTimeout(() => {
    t.style.animation = 'sd .3s reverse';
    setTimeout(() => t.remove(), 300);
  }, 2800);
}

console.log('%c🏍️ MotoGestão PRO v' + APP_VERSION, 'color:#6366f1;font-size:20px;font-weight:bold');
