/* =====================================================
   VIAGEM LONGA (acima de 90 km): DICAS DE SEGURANÇA E PREVENÇÃO
   - Ao traçar uma rota com mais de 90 km, abre um checklist: veículo, equipamentos
     (com a validade do que você cadastrou em Equipamentos), manutenções vencidas e você
     (sono, álcool, paradas, avisar alguém do trajeto...).
   - "Iniciar viagem" numa rota longa sem conferir mostra o checklist antes (dá para iniciar mesmo assim).
   - O que foi conferido fica salvo junto da rota.
   ===================================================== */
const LONG_TRIP_M = 90000;

/* Distância da rota calculada (a do roteador; sem ela, a da linha no mapa) */
function planMeters(p) { return p ? (p.dist || (p.cum && p.cum.length ? p.cum[p.cum.length - 1] : 0)) : 0; }
function isLongPlan(p) { return planMeters(p) > LONG_TRIP_M; }
function planKm(p) { return planMeters(p) / 1000; }

/* Itens do checklist conforme o veículo e a viagem */
function safetySections(p) {
  const car = isCar(), prof = motoProfile(), rp = restPlan(p), stops = rp.stops.length;
  const veh = car ? [
    ['v_pneu', 'Pneus e <b>estepe</b> calibrados a frio (carro cheio: pressão de carga), sem bolhas ou cortes'],
    ['v_oleo', 'Óleo e água do radiador no nível (com o motor frio)'],
    ['v_freio', 'Freios firmes e sem barulho'],
    ['v_luz', 'Faróis, lanternas, setas e luz de freio funcionando'],
    ['v_limp', 'Palhetas boas e água no esguicho do para-brisa'],
    ['v_tanque', 'Tanque cheio e postos do caminho conferidos'],
    ['v_doc', 'CNH e documento do carro (CRLV digital) no celular']
  ] : [
    ['v_pneu', 'Pneus calibrados a frio (com garupa ou bagagem, use a pressão maior), sem cortes ou bolhas'],
    ['v_freio', 'Freios dianteiro e traseiro firmes, pastilhas com material'],
    ...(prof.type !== 'scooter' ? [['v_corrente', 'Corrente lubrificada e na folga certa']] : []),
    ['v_oleo', 'Óleo no nível certo e sem vazamentos'],
    ['v_luz', 'Farol (alto e baixo), lanterna, luz de freio, setas e buzina'],
    ['v_espelho', 'Retrovisores firmes e ajustados'],
    ['v_carga', 'Bagagem bem presa, sem nada solto perto da roda ou da corrente'],
    ['v_tanque', 'Tanque cheio e postos do caminho conferidos'],
    ['v_doc', 'CNH e documento da moto (CRLV digital) no celular']
  ];
  const eqp = car ? [
    ['e_kit', 'Triângulo, macaco e chave de roda no porta-malas'],
    ['e_cinto', 'Todos com cinto de segurança; criança na cadeirinha certa para a idade'],
    ['e_carga', 'Bagagem presa ou no porta-malas: nada solto no banco de trás']
  ] : [
    ['e_capacete', 'Capacete com selo do Inmetro, sem trincas, viseira limpa e <b>bem afivelado</b>'],
    ['e_roupa', 'Jaqueta, luvas e calçado fechado (de preferência botas): protegem na queda, no sol e no frio'],
    ['e_chuva', 'Capa de chuva na bagagem'],
    ['e_noite', 'Algo refletivo (colete ou faixas) se for andar ao anoitecer']
  ];
  const you = [
    ['p_sono', 'Dormiu bem: sono e cansaço estão entre as maiores causas de acidente em estrada'],
    ['p_alcool', 'Nada de bebida alcoólica (na estrada, a lei é tolerância zero)'],
    ['p_paradas', stops ? `Paradas planejadas: <b>${stops}</b> (15 min a cada ~2 h, veja "Paradas para descanso")` : 'Pare a cada ~2 h para descansar, beber água e alongar'],
    ['p_agua', 'Água e um lanche leve para as paradas'],
    ['p_avisar', 'Avise alguém do trajeto e da hora prevista de chegada'],
    ['p_cel', 'Celular carregado, com carregador ou bateria extra'],
    ['p_tempo', 'Viu a previsão do tempo no caminho' + (car ? '' : ' (chuva forte: espere passar em lugar seguro)')],
    ['p_noite', 'Se puder, evite pegar estrada à noite']
  ];
  return [
    { id: 'veh', title: car ? '🚗 Carro' : '🏍️ Moto', items: veh },
    { id: 'eqp', title: car ? '🧰 Equipamentos e passageiros' : '🦺 Equipamentos', items: eqp },
    { id: 'you', title: '🧍 Você', items: you }
  ];
}
function safetyItems(p) { return safetySections(p).flatMap(s => s.items.map(i => i[0])); }
function safetyState(p) {
  if (!p.safety || !Array.isArray(p.safety.checked)) p.safety = { checked: [], done: false, shown: false };
  return p.safety;
}
function safetyProgress(p) {
  const ids = safetyItems(p), st = safetyState(p);
  return { done: ids.filter(i => st.checked.includes(i)).length, total: ids.length };
}

/* Equipamentos cadastrados (moto): validade */
function safetyEpisHtml() {
  if (isCar()) return '';
  if (!APP.epis.length) return `<div class="sf-note">💡 Cadastre capacete, jaqueta, luvas e botas em <a href="#" onclick="closeModal('modalSafety');navigateTo('epis');return false">Equipamentos</a> para o app lembrar a validade de cada um.</div>`;
  return '<div class="sf-epis">' + APP.epis.map(ep => {
    const left = epiMonthsLeft(ep), name = EPI_NAMES[ep.type] || ep.type;
    const st = left <= 0 ? ['danger', `🚨 ${escapeHtml(name)} vencido: troque antes de viajar`] : left <= 3 ? ['warning', `⚠️ ${escapeHtml(name)} vence em ${Math.ceil(left)} ${Math.ceil(left) > 1 ? 'meses' : 'mês'}`] : ['ok', `✅ ${escapeHtml(name)} dentro da validade`];
    return `<div class="sf-epi sf-${st[0]}">${EPI_ICONS[ep.type] || '🦺'} ${st[1]}</div>`;
  }).join('') + '</div>';
}
/* Manutenções vencidas ou perto de vencer na viagem */
function safetyMaintHtml(p) {
  const km = planKm(p) * 1.2;
  const due = expertNext(8).filter(r => r.st.status === 'danger' || r.st.status === 'warning' || (r.st.kmLeft !== Infinity && r.st.kmLeft < km));
  if (!due.length) return '';
  return `<div class="sf-maint"><b>🔧 Resolva antes de viajar</b>${due.map(r => `<div class="sf-epi sf-${r.st.status === 'danger' ? 'danger' : 'warning'}">${escapeHtml(r.item.icon)} ${escapeHtml(r.item.name)}: ${r.st.status === 'danger' ? 'vencido' : escapeHtml(r.st.detail)}</div>`).join('')}</div>`;
}

let safetyMode = 'plan';
function openSafety(mode) {
  const p = tm.plan;
  if (!p) return;
  safetyMode = mode || 'plan';
  const st = safetyState(p);
  st.shown = true;
  savePlan(p);
  renderSafety();
  openModal('modalSafety');
}
function renderSafety() {
  const p = tm.plan, el = $('safetyBody');
  if (!p || !el) return;
  const st = safetyState(p), pr = safetyProgress(p), secs = safetySections(p);
  el.innerHTML = `
    <div class="sf-head">
      <b>${fmtNum(planKm(p), 0)} km até ${escapeHtml(p.dest.name)}</b> • ~${fmtDur(p.dur)}
      <small>Viagem longa: confira antes de sair. Cada item ajuda a evitar pane e acidente.</small>
    </div>
    ${safetyMaintHtml(p)}
    ${secs.map(s => `<div class="sf-sec"><h4>${s.title}</h4>
      ${s.id === 'eqp' ? safetyEpisHtml() : ''}
      ${s.items.map(([id, t]) => `<label class="sf-item"><input type="checkbox" ${st.checked.includes(id) ? 'checked' : ''} onchange="toggleSafety('${id}',this.checked)"><span>${t}</span></label>`).join('')}
      ${s.id === 'you' ? '<button type="button" class="btn btn-secondary btn-block sf-share" onclick="shareTripPlan()">📤 Avisar alguém do trajeto</button>' : ''}
    </div>`).join('')}
    <div class="sf-progress"><div class="progress-bar"><div class="progress-fill" style="width:${Math.round(pr.done / pr.total * 100)}%"></div></div><span id="sfCount">${pr.done} de ${pr.total} conferidos</span></div>`;
  const foot = $('safetyFoot');
  if (foot) foot.innerHTML = safetyMode === 'start'
    ? `<button type="button" class="btn btn-secondary" onclick="closeModal('modalSafety');startRide({ skipSafety: true })">Iniciar sem conferir</button><button type="button" class="btn btn-primary" onclick="safetyDone(true)">✅ Tudo certo, iniciar</button>`
    : `<button type="button" class="btn btn-secondary" onclick="closeModal('modalSafety')">Agora não</button><button type="button" class="btn btn-primary" onclick="safetyDone(false)">✅ Tudo certo, boa viagem!</button>`;
}
function toggleSafety(id, on) {
  const p = tm.plan;
  if (!p) return;
  const st = safetyState(p);
  st.checked = st.checked.filter(x => x !== id);
  if (on) st.checked.push(id);
  savePlan(p);
  const pr = safetyProgress(p);
  if ($('sfCount')) $('sfCount').textContent = `${pr.done} de ${pr.total} conferidos`;
  const bar = document.querySelector('#safetyBody .progress-fill');
  if (bar) bar.style.width = Math.round(pr.done / pr.total * 100) + '%';
  refreshTripCard();
}
function safetyDone(start) {
  const p = tm.plan;
  if (!p) return;
  safetyState(p).done = true;
  savePlan(p);
  closeModal('modalSafety');
  refreshTripCard();
  if (start) startRide({ skipSafety: true });
  else showToast('🛡️ Boa viagem! Vá com calma e faça as paradas.', 'success');
}
function refreshTripCard() { const c = $('tmTrip'); if (c) { c.dataset.key = ''; renderTripCard(); } }
/* Rota nova com mais de 90 km (escolhida pela pessoa): abre o checklist uma vez */
function maybeSafety(p) {
  if (!isLongPlan(p) || tripRecorder().status().active) return;
  if (safetyState(p).shown) return;
  setTimeout(() => { if (tm.plan === p) openSafety('plan'); }, 400);
}
/* "Iniciar viagem" numa rota longa ainda não conferida */
function needsSafety() { return !!tm.plan && isLongPlan(tm.plan) && !safetyState(tm.plan).done; }

/* Mensagem com o trajeto para alguém de confiança */
async function shareTripPlan() {
  const p = tm.plan;
  if (!p) return;
  const now = Date.now(), d = p.dest;
  const from = tm.pos ? `&origin=${tm.pos.lat.toFixed(5)},${tm.pos.lng.toFixed(5)}` : '';
  const text = `🛣️ Vou ${isCar() ? 'de carro' : 'de moto'} até ${d.name} (${fmtNum(planKm(p), 0)} km). Saída ~${fmtHour(now)}, chegada prevista ~${fmtHour(now + p.dur * 1000)}. Rota: https://www.google.com/maps/dir/?api=1${from}&destination=${d.lat.toFixed(5)},${d.lng.toFixed(5)}`;
  toggleSafety('p_avisar', true);
  const cb = document.querySelector('#safetyBody input[onchange*="p_avisar"]');
  if (cb) cb.checked = true;
  if (window.AndroidBridge && window.AndroidBridge.shareText) { window.AndroidBridge.shareText(text); return; }
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  openExternal('https://wa.me/?text=' + encodeURIComponent(text));
}
