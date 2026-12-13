// Testa os Termos de Uso, a Política de Privacidade, o aceite (com data, versão e idade),
// o novo aceite quando os termos mudam, baixar os dados e apagar tudo.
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

  // ---- cadastro exige aceite e idade
  await p.fill('#regName', 'Bia'); await p.fill('#regEmail', 'bia@x.com'); await p.fill('#regPass', 'segredo1');
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => Object.keys(getAccounts()).length === 0 && !APP.user), 'sem aceitar os termos, a conta não é criada');
  await p.check('#regTerms');
  await p.evaluate(() => handleRegister({ preventDefault() {}, target: $('registerForm') })); await p.waitForTimeout(100);
  assert(await p.evaluate(() => Object.keys(getAccounts()).length === 0), 'sem informar a idade, a conta não é criada');
  const reg = await p.evaluate(() => ({ radios: document.querySelectorAll('#registerForm input[name=regAge]').length, links: [...document.querySelectorAll('#registerForm .legal-consent a')].map(a => a.textContent) }));
  assert(reg.radios === 2 && reg.links.join('|') === 'Termos de Uso|Política de Privacidade', 'cadastro com caixinha de aceite, links e idade');
  if (SHOTS) { await p.evaluate(() => document.querySelector('.auth-screen').scrollTo(0, 9999)); await p.screenshot({ path: SHOTS + '/legal_register.png' }); }

  // ---- ler os termos antes de entrar
  await p.click('#registerForm .legal-consent a >> text=Termos de Uso'); await p.waitForTimeout(150);
  let t = await p.evaluate(() => ({ open: $('modalLegal').classList.contains('active'), txt: $('legalModalBody').textContent }));
  assert(t.open && t.txt.includes('gratuito') && t.txt.includes('não tem assinatura') && t.txt.includes('art. 49') && t.txt.includes('Não mexa no celular dirigindo') && t.txt.includes('não substituem as placas') && t.txt.includes('não recebe comissão') && t.txt.includes('Não prometemos funcionamento sem interrupção'), 'Termos: gratuito, sem assinatura, trânsito, estimativas, links e disponibilidade');
  assert(t.txt.includes('18 anos') && t.txt.includes('não criptografa os dados') && t.txt.includes('conteúdo indevido') && t.txt.includes('direito autoral'), 'Termos: idade, senha honesta e canal de direito autoral');
  await p.click('#legalModalBody .legal-tabs button >> nth=1'); await p.waitForTimeout(100);
  t = await p.evaluate(() => $('legalModalBody').textContent);
  assert(t.includes('não usa seus dados para treinar inteligência artificial') && t.includes('não manda marketing') && t.includes('LGPD, art. 18') && t.includes('ANPD') && t.includes('não é gravado nem enviado'), 'Privacidade: sem IA, sem marketing, direitos LGPD, vazamento e microfone');
  for (const host of ['tiles.openfreemap.org', 'server.arcgisonline.com', 'nominatim.openstreetmap.org', 'routing.openstreetmap.de', 'overpass-api.de']) assert(t.includes(host), 'Privacidade lista o serviço ' + host);
  await p.click('#legalModalBody .legal-tabs button >> nth=2'); await p.waitForTimeout(100);
  t = await p.evaluate(() => $('legalModalBody').textContent);
  assert(t.includes('Leaflet') && t.includes('BSD 2-Clause') && t.includes('MapLibre GL JS') && t.includes('BSD 3-Clause') && t.includes('ISC') && t.includes('ODbL'), 'licenças de código aberto e dados do mapa');
  assert(t.includes('OpenFreeMap') && t.includes('Esri') && t.includes('FOSSGIS'), 'lista das empresas que recebem dados');
  const contact = await p.evaluate(() => $('legalModalBody').closest('.modal') && termsHtml());
  assert(contact.includes('será informado aqui'), 'sem dados do responsável preenchidos, avisa que serão informados (sem inventar)');
  await p.click('#modalLegal .modal-close');

  // ---- cadastro de menor com autorização
  await p.check('input[name=regAge][value=minor]');
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(250);
  const lg = await p.evaluate(() => ({ user: !!APP.user, legal: APP.legal, ver: LEGAL.version, gate: $('modalConsent').classList.contains('active') }));
  assert(lg.user && lg.legal.version === lg.ver && lg.legal.age === 'minor' && lg.legal.history.length === 1 && lg.legal.history[0].via === 'cadastro' && lg.legal.history[0].user === 'bia@x.com' && Date.now() - Date.parse(lg.legal.acceptedAt) < 60000 && !lg.gate, 'cadastro registra o aceite (data, versão, idade, quem) sem pedir de novo');

  // ---- página no menu e nas Configurações
  assert(await p.evaluate(() => !!document.querySelector('.drawer-nav-item[data-page="legal"]')), 'menu tem "Termos e privacidade"');
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(100);
  await p.click('#page-settings .legal-acts button >> text=Termos e privacidade'); await p.waitForTimeout(150);
  const pg = await p.evaluate(() => ({ page: currentPage, txt: $('legalContent').textContent }));
  assert(pg.page === 'legal' && pg.txt.includes('Você aceitou a versão de') && pg.txt.includes('menor de 18 com autorização'), 'página mostra quando e como você aceitou');
  if (SHOTS) { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/legal_page.png' }); }
  // baixar meus dados = backup
  const dl = await p.evaluate(() => { let got = null; const orig = saveFile; window.saveFile = (n, m, c) => { got = { n, c }; return true; }; try { downloadJSON(); } finally { window.saveFile = orig; } return got && { n: got.n, legal: !!JSON.parse(got.c).data.legal }; });
  assert(dl && dl.n.startsWith('motogestao_backup') && dl.legal, 'baixar meus dados gera o backup (com o registro do aceite)');

  // ---- termos mudaram: pede o aceite de novo
  await p.evaluate(() => { APP.legal.version = '2026-01-01'; persist(); }); await p.reload(); await p.waitForTimeout(400);
  const up = await p.evaluate(() => ({ open: $('modalConsent').classList.contains('active'), title: $('consentTitle').textContent }));
  assert(up.open && up.title.includes('atualizados'), 'nova versão dos termos pede o aceite de novo');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/legal_gate.png' });
  await p.check('#consentForm input[name=cAge][value=adult]'); await p.check('#cTerms');
  await p.click('#modalConsent button[type=submit]'); await p.waitForTimeout(150);
  const h = await p.evaluate(() => ({ n: APP.legal.history.length, age: APP.legal.age, ver: APP.legal.version === LEGAL.version }));
  assert(h.n === 2 && h.age === 'adult' && h.ver, 'histórico guarda os dois aceites');
  // recusar: sai da conta e não apaga nada
  await p.evaluate(() => { APP.fuel.push({ id: 1, date: todayStr(), liters: 5, value: 30, km: 100, full: true }); APP.legal.version = 'velha'; persist(); }); await p.reload(); await p.waitForTimeout(400);
  await p.click('#modalConsent button >> text=Sair'); await p.waitForTimeout(400);
  const out = await p.evaluate(() => ({ auth: !$('authScreen').classList.contains('hidden'), user: localStorage.getItem('mg5_user'), data: JSON.parse(localStorage.getItem('mg5_state')).fuel.length }));
  assert(out.auth && !out.user && out.data === 1, 'recusar os termos sai da conta sem apagar os dados');

  // ---- apagar todos os dados
  await p.fill('#loginEmail', 'bia@x.com'); await p.fill('#loginPass', 'segredo1'); await p.click('#loginForm button[type=submit]'); await p.waitForTimeout(300);
  await p.check('#consentForm input[name=cAge][value=adult]'); await p.check('#cTerms'); await p.click('#modalConsent button[type=submit]'); await p.waitForTimeout(100);
  await p.evaluate(async () => { await photoPut('phteste', 'data:image/jpeg;base64,/9j/AA=='); APP.maintenance.push({ id: 5, type: 'Troca de Óleo', value: 40, km: 100, date: todayStr(), photos: ['phteste'] }); persist(); });
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(100);
  await p.click('#page-settings .legal-acts button >> text=Apagar todos os dados');
  await p.waitForTimeout(1500);
  const wiped = await p.evaluate(() => new Promise(res => {
    const keys = Object.keys(localStorage).filter(k => /^mg/.test(k));
    const rq = indexedDB.open('mg5_photos', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('p');
    rq.onsuccess = () => { const c = rq.result.transaction('p').objectStore('p').count(); c.onsuccess = () => { res({ keys, photos: c.result, auth: !$('authScreen').classList.contains('hidden'), user: !!APP.user }); rq.result.close(); }; };
  }));
  assert(wiped.keys.length === 0 && wiped.photos === 0 && wiped.auth && !wiped.user, 'apagar todos os dados limpa contas, registros, fotos e volta ao início (' + wiped.keys.join(',') + ')');
  assert(await p.evaluate(() => Object.keys(getAccounts()).length === 0), 'conta apagada: precisa cadastrar de novo');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
