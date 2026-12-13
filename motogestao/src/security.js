/* =====================================================
   SAIR DO APP E IMPRESSÃO DIGITAL
   - Botão "voltar" no Painel (ou na tela de entrada): pergunta se deseja sair.
   - Impressão digital (só no app Android, leitor do próprio celular - BiometricPrompt):
     * opcional, em Configurações → Perfil;
     * ao abrir o app (e ao voltar depois de 5 min em segundo plano) pede a digital;
     * na tela de entrada, botão "Entrar com a digital" para a última conta usada;
     * "Usar senha" sempre funciona (a senha da conta).
   A digital trava o acesso ao app neste aparelho; ela não criptografa os dados.
   ===================================================== */
const BIO_RELOCK_MS = 5 * 60000;
const bioCb = {};
let bioSeq = 0, bioHiddenAt = 0, bioLocked = false;
window.__bioResult = (id, res) => { const f = bioCb[id]; delete bioCb[id]; if (f) f(res); };

function bioSupported() { return !!(window.AndroidBridge && window.AndroidBridge.bioAuth && window.AndroidBridge.bioStatus); }
function bioStatus() { if (!bioSupported()) return 'none'; try { return window.AndroidBridge.bioStatus(); } catch (e) { return 'none'; } }
function bioAsk(title, sub) {
  return new Promise(res => {
    const id = 'b' + (++bioSeq);
    bioCb[id] = res;
    try { window.AndroidBridge.bioAuth(id, title, sub || ''); } catch (e) { delete bioCb[id]; res('error'); }
  });
}
function bioEnabledFor(email) { const a = getAccounts()[String(email || '').toLowerCase()]; return !!(a && a.bio); }
function setBioFor(email, on) {
  const acc = getAccounts(), a = acc[String(email || '').toLowerCase()];
  if (!a) return;
  if (on) a.bio = true; else delete a.bio;
  saveAccounts(acc);
}
const BIO_MSG = {
  unenrolled: 'Cadastre uma impressão digital nas configurações do Android (Segurança) e tente de novo.',
  none: 'Este celular não tem leitor de impressão digital.',
  unavailable: 'O leitor de digital não está disponível agora.'
};

/* ---------- tela de bloqueio ---------- */
function lockActive() { return bioLocked; }
function lockApp() {
  if (!APP.user || !bioSupported() || !bioEnabledFor(APP.user.email) || bioLocked) return false;
  bioLocked = true;
  $('lockName').textContent = APP.user.name || APP.user.email;
  $('lockPassBox').classList.add('hidden');
  $('lockMsg').textContent = '';
  $('lockScreen').classList.remove('hidden');
  document.body.classList.add('locked');
  setTimeout(unlockBio, 250);
  return true;
}
function unlockApp() {
  bioLocked = false;
  bioHiddenAt = 0;
  $('lockScreen').classList.add('hidden');
  document.body.classList.remove('locked');
  $('lockPass').value = '';
}
async function unlockBio() {
  if (!bioLocked) return;
  $('lockMsg').textContent = '';
  const st = bioStatus();
  if (st !== 'ok') { showLockPassword(BIO_MSG[st] || BIO_MSG.unavailable); return; }
  const res = await bioAsk('Desbloquear o MotoGestão', 'Use a sua impressão digital');
  if (res === 'ok') { unlockApp(); vibrate(30); return; }
  if (res === 'fallback') showLockPassword('');
  else if (res === 'lockout') showLockPassword('Muitas tentativas com a digital. Use a senha da conta.');
  else if (res === 'unavailable' || res === 'error') showLockPassword(BIO_MSG.unavailable);
  else $('lockMsg').textContent = 'Toque em "Desbloquear" para tentar de novo.';
}
function showLockPassword(msg) {
  $('lockPassBox').classList.remove('hidden');
  $('lockMsg').textContent = msg || '';
  setTimeout(() => $('lockPass').focus(), 50);
}
function unlockWithPassword(e) {
  e.preventDefault();
  const a = getAccounts()[String(APP.user && APP.user.email || '').toLowerCase()];
  if (a && hashPassword($('lockPass').value, a.salt) === a.hash) { unlockApp(); return; }
  $('lockMsg').textContent = 'Senha incorreta.';
  vibrate(200);
}
function lockLogout() {
  try { persist(); } catch (e) {}
  localStorage.removeItem('mg5_user');
  location.hash = '';
  location.reload();
}
/* Voltou para o app depois de 5 min em segundo plano: pede a digital de novo */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (!bioLocked) bioHiddenAt = Date.now(); return; }
  if (bioHiddenAt && Date.now() - bioHiddenAt >= BIO_RELOCK_MS) lockApp();
  bioHiddenAt = 0;
});

/* ---------- entrar com a digital (tela de entrada) ---------- */
function updateBioLoginBtn() {
  const btn = $('bioLoginBtn');
  if (!btn) return;
  const email = localStorage.getItem('mg5_last_email') || '';
  btn.classList.toggle('hidden', !(email && bioSupported() && bioEnabledFor(email) && bioStatus() === 'ok'));
}
async function loginWithBio() {
  const email = localStorage.getItem('mg5_last_email') || '', account = getAccounts()[email.toLowerCase()];
  if (!account || !bioEnabledFor(email)) return;
  const res = await bioAsk('Entrar no MotoGestão', email);
  if (res === 'ok') { loginAs(account, true); showToast('Bem-vindo, ' + account.name + '!', 'success'); vibrate([50, 50, 50]); }
  else if (res === 'fallback' || res === 'lockout') { $('loginEmail').value = email; $('loginPass').focus(); if (res === 'lockout') showToast('Muitas tentativas com a digital: use a senha', 'warning'); }
  else if (res === 'unavailable' || res === 'error') showToast(BIO_MSG.unavailable, 'warning');
}

/* ---------- Configurações ---------- */
function renderBioSetting() {
  const cb = $('setBio'), hint = $('bioHint');
  if (!cb || !APP.user) return;
  cb.checked = bioEnabledFor(APP.user.email);
  const st = bioStatus();
  if (hint) hint.textContent = st === 'ok' ? 'Ao abrir o app (e ao voltar depois de 5 minutos), pede a sua digital. "Usar senha" sempre funciona.' : (BIO_MSG[st] || BIO_MSG.unavailable);
}
async function toggleBio(cb) {
  if (!APP.user) return;
  if (!cb.checked) { setBioFor(APP.user.email, false); showToast('👆 Impressão digital desligada', 'info'); renderBioSetting(); return; }
  const st = bioStatus();
  if (st !== 'ok') { cb.checked = false; showToast(BIO_MSG[st] || BIO_MSG.unavailable, 'warning'); renderBioSetting(); return; }
  const res = await bioAsk('Ativar a impressão digital', 'Confirme com a sua digital');
  if (res === 'ok') { setBioFor(APP.user.email, true); showToast('👆 Pronto! O app vai pedir a sua digital ao abrir.', 'success'); }
  else { cb.checked = false; if (res === 'lockout') showToast('Muitas tentativas. Tente de novo mais tarde.', 'warning'); }
  renderBioSetting();
}

/* ---------- sair do app ---------- */
function canExitApp() { return !!(window.AndroidBridge && window.AndroidBridge.exitApp); }
function askExit() {
  if (!canExitApp()) return false;
  const rec = APP.user && tripRecorder().status().active;
  $('exitNote').textContent = rec ? '🛰️ A viagem continua sendo gravada em segundo plano.' : '';
  openModal('modalExit');
  return true;
}
function exitApp() {
  closeModal('modalExit');
  try { if (APP.user) persist(); } catch (e) {}
  if (canExitApp()) window.AndroidBridge.exitApp();
}
