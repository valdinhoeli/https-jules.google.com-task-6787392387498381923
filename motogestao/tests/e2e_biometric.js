// Testa (no modo Android, com a ponte nativa simulada) a pergunta antes de sair do app e a
// impressão digital: ativar, bloqueio ao abrir, cancelar, usar senha, muitas tentativas,
// bloquear de novo depois de 5 min, entrar com a digital na tela de entrada e desligar.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  await ctx.addInitScript(() => {
    window.__calls = [];
    try { window.__bio = JSON.parse(localStorage.getItem('__bioTest')) || { status: 'ok', next: ['ok'] }; } catch (e) { window.__bio = { status: 'ok', next: ['ok'] }; }
    const rec = name => (...a) => { window.__calls.push([name, ...a]); if (window.__ret && window.__ret[name]) return window.__ret[name](...a); return undefined; };
    window.AndroidBridge = {};
    ['saveFile', 'shareFile', 'shareText', 'printHtml', 'keepScreenOn', 'vibrate', 'openUrl', 'setTheme', 'getVersion', 'scheduleReminders', 'requestNotificationPermission', 'getLocation', 'openLocationSettings', 'openAppSettings', 'locWatch', 'tripStart', 'tripStartWork', 'tripStatus', 'tripPoints', 'tripStop', 'tripDiscard', 'batteryOptimized', 'openBatterySettings', 'exitApp'].forEach(n => window.AndroidBridge[n] = rec(n));
    window.AndroidBridge.bioStatus = () => window.__bio.status;
    window.AndroidBridge.bioAuth = (id, title, sub) => {
      window.__calls.push(['bioAuth', title, sub]);
      const res = window.__bio.next.length > 1 ? window.__bio.next.shift() : window.__bio.next[0];
      try { localStorage.setItem('__bioTest', JSON.stringify(window.__bio)); } catch (e) {}
      setTimeout(() => window.__bioResult(id, res), 40);
    };
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto(URL);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(300);
  const calls = () => p.evaluate(() => window.__calls.splice(0));
  const bio = (status, next) => p.evaluate(([s, n]) => { window.__bio.status = s; window.__bio.next = n; localStorage.setItem('__bioTest', JSON.stringify(window.__bio)); }, [status, next]);
  const locked = () => p.evaluate(() => ({ lock: !$('lockScreen').classList.contains('hidden'), app: getComputedStyle($('app')).visibility, pass: !$('lockPassBox').classList.contains('hidden'), msg: $('lockMsg').textContent }));

  // ---- sair do app: pergunta no Painel
  await calls();
  assert(await p.evaluate(() => handleAndroidBack() === true && $('modalExit').classList.contains('active')), 'voltar no Painel pergunta "Sair do MotoGestão?"');
  if (SHOTS) { await p.waitForTimeout(500); await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({ path: SHOTS + '/exit.png' }); }
  await p.click('#modalExit button >> text=Ficar'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => !$('modalExit').classList.contains('active')) && !(await calls()).some(c => c[0] === 'exitApp'), '"Ficar" continua no app');
  await p.evaluate(() => handleAndroidBack()); await p.evaluate(() => handleAndroidBack());
  assert(await p.evaluate(() => !$('modalExit').classList.contains('active')), 'voltar de novo com a pergunta aberta fecha a pergunta');
  await p.evaluate(() => { navigateTo('fuel'); });
  assert(await p.evaluate(() => handleAndroidBack() === true && currentPage === 'dashboard' && !$('modalExit').classList.contains('active')), 'em outra tela, voltar leva ao Painel (sem perguntar)');
  await p.evaluate(() => { window.__ret = { tripStatus: () => JSON.stringify({ active: true, start: Date.now(), dist: 0, count: 0 }) }; handleAndroidBack(); });
  assert((await p.textContent('#exitNote')).includes('continua sendo gravada'), 'gravando a viagem: avisa que a gravação continua');
  await p.evaluate(() => { window.__ret = {}; });
  await p.click('#modalExit button >> text=Sair'); await p.waitForTimeout(100);
  assert((await calls()).some(c => c[0] === 'exitApp'), '"Sair" fecha o app');

  // ---- ativar a digital nas Configurações
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(150);
  assert(await p.evaluate(() => getComputedStyle($('setBio').closest('.bio-row')).display !== 'none' && !$('setBio').checked), 'Configurações → Perfil: opção da impressão digital (app Android)');
  await bio('unenrolled', ['ok']);
  await p.click('#setBio'); await p.waitForTimeout(200);
  assert(await p.evaluate(() => !$('setBio').checked && !getAccounts()['ana@x.com'].bio) && (await p.textContent('#toastContainer')).includes('Cadastre uma impressão digital'), 'sem digital cadastrada no Android: avisa e não ativa');
  await bio('ok', ['cancel']);
  await p.click('#setBio'); await p.waitForTimeout(250);
  assert(await p.evaluate(() => !$('setBio').checked && !getAccounts()['ana@x.com'].bio), 'cancelou a confirmação: não ativa');
  await bio('ok', ['ok']); await calls();
  await p.click('#setBio'); await p.waitForTimeout(250);
  let c = await calls();
  assert(await p.evaluate(() => $('setBio').checked && getAccounts()['ana@x.com'].bio === true) && c.some(x => x[0] === 'bioAuth' && x[1] === 'Ativar a impressão digital'), 'ativar pede a digital para confirmar');

  // ---- abrir o app: bloqueado até a digital
  await bio('ok', ['cancel', 'ok']);
  await p.reload(); await p.waitForTimeout(500);
  let L = await locked();
  c = await calls();
  assert(L.lock && L.app === 'hidden' && c.some(x => x[0] === 'bioAuth' && x[1] === 'Desbloquear o MotoGestão'), 'ao abrir: tela de bloqueio e pede a digital sozinho (dados escondidos)');
  assert(L.msg.includes('Desbloquear') && !L.pass, 'cancelou: continua bloqueado, com o botão para tentar de novo');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/lock.png' });
  assert(await p.evaluate(() => { const r = handleAndroidBack(); return r === true && $('modalExit').classList.contains('active'); }), 'bloqueado: voltar só pergunta se quer sair');
  await p.evaluate(() => closeModal('modalExit'));
  await p.click('.lock-finger'); await p.waitForTimeout(250);
  L = await locked();
  assert(!L.lock && L.app === 'visible', 'digital confere: desbloqueia');

  // ---- usar senha
  await bio('ok', ['fallback']);
  await p.reload(); await p.waitForTimeout(500);
  L = await locked();
  assert(L.lock && L.pass, '"Usar senha": mostra o campo da senha da conta');
  await p.fill('#lockPass', 'errada'); await p.click('#lockPassBox button[type=submit]');
  assert((await locked()).msg === 'Senha incorreta.', 'senha errada não desbloqueia');
  await p.fill('#lockPass', 'segredo1'); await p.click('#lockPassBox button[type=submit]'); await p.waitForTimeout(100);
  assert(!(await locked()).lock, 'senha certa desbloqueia');
  // muitas tentativas
  await bio('ok', ['lockout']);
  await p.reload(); await p.waitForTimeout(500);
  L = await locked();
  assert(L.lock && L.pass && L.msg.includes('Muitas tentativas'), 'muitas tentativas com a digital: pede a senha');
  await p.fill('#lockPass', 'segredo1'); await p.click('#lockPassBox button[type=submit]'); await p.waitForTimeout(100);
  // digital apagada do celular depois de ativar
  await bio('unenrolled', ['ok']);
  await p.reload(); await p.waitForTimeout(500);
  L = await locked();
  assert(L.lock && L.pass && L.msg.includes('Cadastre uma impressão digital'), 'digital removida do celular: entra com a senha');
  await p.fill('#lockPass', 'segredo1'); await p.click('#lockPassBox button[type=submit]'); await p.waitForTimeout(100);
  await bio('ok', ['ok']);

  // ---- voltar depois de 5 min em segundo plano bloqueia de novo; menos que isso, não
  await p.evaluate(() => { bioHiddenAt = Date.now() - 2 * 60000; document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(150);
  assert(!(await locked()).lock, 'voltou em 2 min: não pede a digital');
  await bio('ok', ['cancel']);
  await p.evaluate(() => { bioHiddenAt = Date.now() - 6 * 60000; document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(200);
  assert((await locked()).lock, 'voltou depois de 5 min: pede a digital de novo');
  await bio('ok', ['ok']); await p.click('.lock-finger'); await p.waitForTimeout(200);

  // ---- tela de entrada: "Entrar com a digital"
  await p.evaluate(() => lockLogout()); await p.waitForTimeout(500);
  assert(await p.evaluate(() => !APP.user && !$('bioLoginBtn').classList.contains('hidden') && $('lockScreen').classList.contains('hidden')), 'tela de entrada mostra "Entrar com a digital" para a última conta');
  assert(await p.evaluate(() => { const r = handleAndroidBack(); const ok = r === true && $('modalExit').classList.contains('active'); closeModal('modalExit'); return ok; }), 'tela de entrada: voltar pergunta se quer sair');
  await bio('ok', ['fallback']);
  await p.click('#bioLoginBtn'); await p.waitForTimeout(200);
  assert(await p.evaluate(() => !APP.user && document.activeElement === $('loginPass') && $('loginEmail').value === 'ana@x.com'), '"Usar senha" na entrada: vai para o campo da senha');
  await bio('ok', ['ok']);
  await p.click('#bioLoginBtn'); await p.waitForTimeout(400);
  assert(await p.evaluate(() => APP.user && APP.user.email === 'ana@x.com' && $('lockScreen').classList.contains('hidden') && $('app').classList.contains('active')), 'digital confere: entra no app (sem pedir de novo)');

  // ---- desligar
  await p.evaluate(() => navigateTo('settings')); await p.waitForTimeout(150);
  await p.click('#setBio'); await p.waitForTimeout(100);
  await p.reload(); await p.waitForTimeout(500);
  assert(!(await locked()).lock && await p.evaluate(() => !getAccounts()['ana@x.com'].bio), 'digital desligada: abre direto');
  assert(await p.evaluate(() => privacyHtml().includes('não recebe nem guarda') && termsHtml().includes('impressão digital')), 'Termos e Política explicam a digital (o app não recebe a digital)');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
