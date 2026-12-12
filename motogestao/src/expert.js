/* =====================================================
   ESPECIALISTA: perfil da moto, velocidade ideal, referências técnicas e dicas
   Valores de referência para motos vendidas no Brasil, por faixa de cilindrada e tipo.
   Não substituem o manual do proprietário: o app sempre mostra o atalho para o manual.
   ===================================================== */
const MOTO_TYPES = { street: 'Street', cub: 'Motoneta (cub)', scooter: 'Scooter (CVT)', trail: 'Trail', sport: 'Esportiva / naked' };
const MOTO_BRANDS = ['honda', 'yamaha', 'suzuki', 'kawasaki', 'bmw', 'triumph', 'dafra', 'shineray', 'haojue', 'bajaj', 'royal enfield', 'kymco', 'ducati', 'harley', 'ktm', 'mottu', 'avelloz'];

/* Perfil da moto cadastrada: cilindrada e tipo (informados ou reconhecidos pelo nome do modelo) */
function motoProfile() {
  const s = APP.settings, model = (s.model || '').trim(), m = model.toLowerCase();
  // carro: perfil simples (as contas por cilindrada e tipo são de moto)
  if (typeof isCar === 'function' && isCar()) return { model: model || 'Meu carro', year: s.year || '', type: 'carro', car: true, autoType: false, cc: 0, ccFrom: '', brand: CAR_BRANDS.find(b => new RegExp('\\b' + b + '\\b').test(m)) || '', liquid: true, tankEst: 45, cls: 3 };
  let type = MOTO_TYPES[s.bikeType] ? s.bikeType : '';
  const autoType = !type;
  if (!type) {
    type = /\b(pcx|nmax|n-max|xmax|x-max|lead|elite|burgman|adv|fluo|neo|citycom|sh ?\d{2,3}|scooter|cruisym|downtown|agility|tmax|vespa|forza|lambretta|jet ?\d{2})\b/.test(m) ? 'scooter'
      : /\b(biz|pop|dream|c ?100|crypton|web|jonny|smart|t115|traxx)\b/.test(m) ? 'cub'
      : /\b(bros|xre|lander|crosser|tenere|ténéré|xtz|nxr|sahara|falcon|xr ?\d{3}|crf|tornado|dr ?\d{3}|klx|gs|versys|africa|tiger|transalp|v-?strom|himalayan|adventure)\b/.test(m) ? 'trail'
      : /\b(cbr|r ?[1367]|r15|ninja|gsx-?r|zx-?\d+r?|panigale|mt-?0?\d{1,2}|z ?\d{3,4}|cb ?[5-9]\d{2}|cb ?1000|duke|xj6|hornet|fz\d+|sv ?650)\b/.test(m) ? 'sport' : 'street';
  }
  let cc = +s.cc || 0, ccFrom = cc ? 'informada' : '';
  if (!cc) {
    const nums = (m.match(/\d{2,4}/g) || []).map(Number).filter(n => n >= 49 && n <= 1900 && !(n >= 1950 && n <= 2100));
    if (nums.length) { cc = nums[0]; ccFrom = 'pelo nome do modelo'; }
  }
  if (!cc) { cc = { cub: 110, scooter: 150, trail: 160, sport: 300, street: 150 }[type]; ccFrom = 'estimada'; }
  const brand = MOTO_BRANDS.find(b => m.includes(b)) || (/\b(cg|biz|pop|bros|xre|pcx|cb|titan|fan)\b/.test(m) ? 'honda' : /\b(factor|fazer|lander|crosser|nmax|ybr|xtz)\b/.test(m) ? 'yamaha' : '');
  const liquid = cc >= 400 || /\b(pcx|nmax|xmax|forza|adv|tmax|ninja|r3|mt-?03|cbr|duke)\b/.test(m);
  // tanque típico, usado só quando o tanque não foi informado em Configurações
  const tankEst = type === 'cub' ? 5 : type === 'scooter' ? (cc > 200 ? 13 : 8) : type === 'trail' ? (cc > 400 ? 18 : 12) : cc <= 175 ? 15 : cc <= 320 ? 15 : 17;
  return { model: model || 'Minha moto', year: s.year || '', type, autoType, cc, ccFrom, brand, liquid, tankEst, cls: cc <= 60 ? 0 : cc <= 175 ? 1 : cc <= 320 ? 2 : cc <= 700 ? 3 : 4 };
}

/* Faixa de velocidade de cruzeiro mais econômica e confortável para o motor (km/h) */
function idealSpeed(p = motoProfile()) {
  if (p.car) return { min: 80, max: 100, top: 110 }; // carro de passeio em rodovia: menos arrasto e motor em rotação baixa
  const t = p.cc <= 60 ? [30, 40, 50] : p.cc <= 130 ? [50, 65, 80] : p.cc <= 175 ? [60, 75, 90] : p.cc <= 320 ? [75, 95, 110] : p.cc <= 700 ? [90, 110, 120] : [100, 120, 120];
  return { min: t[0], max: t[1], top: t[2] };
}

/* Referências técnicas por tipo e cilindrada (o manual da moto tem os valores exatos) */
function expertSpecs(p = motoProfile()) {
  const scooter = p.type === 'scooter';
  const oilKm = [3000, 3000, 4000, 6000, 10000][p.cls];
  const oil = scooter ? 'Óleo 4T para scooter: norma JASO MB, viscosidade do manual (geralmente 10W-30)'
    : p.brand === 'honda' ? 'Honda indica 10W-30 na maioria dos modelos atuais (JASO MA/MA2, próprio para embreagem banhada a óleo)'
    : p.brand === 'yamaha' && p.cc <= 175 ? 'Yamaha de baixa cilindrada costuma usar 20W-50 ou 10W-40 (JASO MA/MA2)'
    : 'Use a viscosidade do manual, sempre JASO MA/MA2 (próprio para moto com embreagem banhada a óleo)';
  const tires = p.type === 'trail' && p.cc <= 320 ? 'Cerca de 21–25 psi na frente e 25–29 atrás (só piloto); com garupa, um pouco mais atrás'
    : p.cls >= 3 ? 'Cerca de 32–36 psi na frente e 36–42 atrás, conforme a etiqueta da moto'
    : scooter ? 'Cerca de 25–29 psi na frente e 29–33 atrás'
    : 'Cerca de 25 psi na frente e 29 atrás (só piloto); com garupa, cerca de 25/33';
  const chain = scooter ? 'Não tem corrente: a transmissão é por correia (CVT)' : p.type === 'trail' ? 'Folga típica de 30–45 mm no meio da corrente' : 'Folga típica de 20–30 mm no meio da corrente';
  const ideal = idealSpeed(p);
  return [
    ['🛢️', 'Óleo do motor', `${oil}. Troca a cada ~${fmtKm(oilKm)} km ou 6 meses (1ª troca aos 1.000 km em moto nova).`],
    ['🎈', 'Calibragem (a frio)', tires + '.'],
    ['⛓️', 'Corrente', chain + '. Lubrifique a cada 500 km ou depois de chuva.'],
    ['🛑', 'Fluido de freio', 'DOT 3 ou DOT 4 (o tipo está escrito na tampa do reservatório). Troca a cada 2 anos.'],
    ['🛞', 'Pneus', 'Troque ao chegar no indicador de desgaste (TWI, 1,6 mm), com cortes, bolhas ou ressecamento.'],
    ['⚡', 'Vela de ignição', `Troca a cada ~${fmtKm([8000, 10000, 12000, 16000, 20000][p.cls])} km (vela de irídio dura mais).`],
    ['🎯', 'Velocidade ideal', `${ideal.min}–${ideal.max} km/h em estrada: o motor de ${p.cc} cc fica em rotação média, com menos consumo e vibração.`]
  ];
}

/* Dicas de mecânico por item de manutenção (id dos itens padrão) */
function expertTip(item, p = motoProfile()) {
  if (p.car) return CAR_TIPS[item.id] || '';
  const sp = Object.fromEntries(expertSpecs(p).map(s => [s[1], s[2]]));
  const T = {
    1: 'Confira o nível a cada 500 km com a moto em pé, no plano. Nível baixando rápido, fumaça azul ou cheiro de queimado pedem revisão.',
    9: 'Troque junto com o óleo (a cada troca ou a cada duas, conforme o manual). Muitas motos pequenas têm filtro de tela/centrífugo, limpo na revisão.',
    7: 'Filtro sujo aumenta o consumo e tira força. Em terra ou muita poeira, confira na metade do intervalo.',
    10: 'Engasgos em subida ou ao acelerar forte podem ser filtro de combustível entupido.',
    11: 'Barulho de "tic-tic" no cabeçote e perda de força indicam folga das válvulas fora do padrão. Regula-se com o motor frio.',
    12: 'Abasteça em posto de confiança: gasolina ruim suja bicos e carburador e aumenta o consumo.',
    3: 'Troque coroa, pinhão e corrente juntos. Sinais de fim: dentes em forma de gancho e corrente que sai da coroa ao ser puxada.',
    15: 'Lubrifique com a corrente morna, depois de lavar ou pegar chuva. Use lubrificante próprio para corrente; óleo queimado junta sujeira.',
    16: (sp['Corrente'] || '') + ' Esticada demais força o eixo do câmbio; frouxa demais pode saltar.',
    17: 'Embreagem patinando (o giro sobe e a moto não acompanha) indica discos gastos ou cabo sem folga.',
    18: 'Manete duro ou embreagem que não desacopla: lubrifique ou troque o cabo e confira a folga (10–20 mm na ponta do manete).',
    19: 'Correia gasta faz o scooter patinar e perder arrancada. Confira roletes e sapatas junto.',
    20: 'Roletes ovalizados deixam a aceleração irregular.',
    4: 'Pastilha com menos de 2 mm ou barulho metálico: troque. Freio "borrachudo" pode ser fluido velho ou ar no sistema.',
    21: 'O fluido absorve umidade e perde eficiência: troque a cada 2 anos mesmo rodando pouco. Não misture tipos diferentes.',
    22: 'Pedal do freio traseiro descendo muito antes de frear indica lona gasta ou regulagem.',
    2: 'Troque ao chegar no TWI (1,6 mm) ou com cortes e ressecamento. Pneu com mais de 5 anos endurece e perde aderência.',
    24: (sp['Calibragem (a frio)'] || '') + ' Pneu murcho gasta mais combustível e piora a frenagem.',
    25: 'Roda com folga lateral ou ronco ao girar indica rolamento gasto.',
    26: 'Guidão "travando" no centro ou batida ao frear indicam rolamento da caixa de direção.',
    27: 'Óleo velho deixa a frente afundar demais nas frenagens.',
    28: 'Óleo escorrendo no tubo da bengala é retentor vazando: troque logo, o óleo pode chegar no freio.',
    29: 'Traseira "quicando" depois de buracos indica amortecedor cansado.',
    5: 'Partida fraca ou painel piscando ao dar partida: teste a bateria. Moto parada por semanas: use um carregador.',
    8: 'Eletrodo marrom-claro = queima boa; preto = mistura rica ou filtro sujo; branco = mistura pobre.',
    14: 'Confira o nível no reservatório com o motor frio. Use o aditivo do manual, nunca só água.',
    6: 'Faça as revisões do manual: em moto nova, elas garantem a garantia de fábrica.',
    31: 'Cabos de acelerador e embreagem lubrificados deixam os comandos leves.',
    32: 'A vibração afrouxa parafusos: confira escapamento, carenagens, eixo das rodas e suporte da placa.',
    33: 'Evite jato forte em rolamentos, painel e conectores. Depois de lavar, lubrifique a corrente.'
  };
  return p.car ? (CAR_TIPS[item.id] || '') : (T[item.id] || '');
}

/* Uso severo (trabalho, entregas, muito km por mês) encurta os intervalos de óleo e filtros */
function severeUse() {
  const kpd = kmPerDay(), perMonth = kpd * 30;
  const from = addDays(todayStr(), -60), recent = APP.rides.filter(r => r.date >= from);
  const total = recent.reduce((s, r) => s + r.dist, 0), work = recent.filter(r => r.purpose === 'trabalho').reduce((s, r) => s + r.dist, 0);
  if (perMonth >= 1500) return { severe: true, why: `você roda cerca de ${fmtKm(perMonth)} km por mês` };
  if (total >= 200 && work / total >= 0.5) return { severe: true, why: `${Math.round(work / total * 100)}% dos km gravados nos últimos 60 dias foram de trabalho` };
  return { severe: false, why: perMonth > 0 ? `cerca de ${fmtKm(perMonth)} km por mês` : '' };
}

/* Intervalos recomendados para o perfil da moto (km e se o item se aplica) */
function recommendedIntervals(p = motoProfile(), severe = severeUse().severe) {
  const scooter = p.type === 'scooter', cub = p.type === 'cub';
  const k = (km, factor) => km ? Math.max(500, Math.round(km * (severe && factor ? factor : 1) / 500) * 500) : 0;
  const r = {
    1: { km: k([3000, 3000, 4000, 6000, 10000][p.cls], 0.7) },
    7: { km: k(p.cls <= 1 ? 6000 : 12000, p.type === 'trail' ? 0.5 : 0.7) },
    8: { km: k([8000, 10000, 12000, 16000, 20000][p.cls]) },
    3: { km: k(p.cls <= 1 ? 12000 : p.cls === 2 ? 15000 : 20000), active: !scooter },
    15: { km: 500, active: !scooter },
    16: { km: 1000, active: !scooter },
    17: { active: !scooter },
    18: { active: !scooter && !cub },
    19: { km: p.cc > 200 ? 24000 : 20000, active: scooter },
    20: { km: 15000, active: scooter },
    14: { active: p.liquid }
  };
  return r;
}

/* Lista do que mudaria nos itens se aplicar os intervalos recomendados */
function expertChanges() {
  if (isCar()) return []; // intervalos por cilindrada e tipo são só de moto
  const rec = recommendedIntervals(), out = [];
  APP.maintenanceItems.forEach(item => {
    const r = rec[item.id];
    if (!r) return;
    const ch = {};
    if (r.km && r.km !== item.kmInterval && (r.active !== false)) ch.km = r.km;
    if (r.active !== undefined && r.active !== isActive(item)) ch.active = r.active;
    if (Object.keys(ch).length) out.push({ item, ...ch });
  });
  return out;
}
function applyExpertIntervals() {
  const ch = expertChanges();
  if (!ch.length) { showToast('✅ Os intervalos já estão de acordo com o perfil da moto', 'success'); return; }
  const lines = ch.map(c => `• ${c.item.name}: ${c.km ? `${c.item.kmInterval ? fmtKm(c.item.kmInterval) : '—'} → ${fmtKm(c.km)} km` : ''}${c.active !== undefined ? (c.active ? 'ativar' : 'desativar (não se aplica)') : ''}`).join('\n');
  if (!confirm(`Ajustar ${ch.length} item(ns) para ${motoProfile().model}?\n\n${lines}\n\nVocê pode mudar cada um depois no ✏️.`)) return;
  ch.forEach(c => { if (c.km) c.item.kmInterval = c.km; if (c.active !== undefined) c.item.active = c.active; });
  persist();
  afterDataChange();
  showToast(`🔧 ${ch.length} intervalo(s) ajustado(s)`, 'success');
}

/* Manual do proprietário: busca o PDF oficial do modelo */
function openOwnerManual() {
  const p = motoProfile();
  const site = { honda: ' site:honda.com.br', yamaha: ' site:yamaha-motor.com.br' }[p.brand] || '';
  openExternal('https://www.google.com/search?q=' + encodeURIComponent(`manual do proprietário ${p.model}${p.year ? ' ' + p.year : ''} pdf${site}`));
}

/* Próximos cuidados mais urgentes, com a dica do especialista */
function expertNext(n = 5) {
  const order = { danger: 0, warning: 1, none: 2, ok: 3 };
  const key = isCar() ? CAR_TIP_KEYS : [1, 15, 16, 24, 4, 2, 7, 8, 3, 21, 5, 9, 19];
  return APP.maintenanceItems.filter(isActive).map(item => ({ item, st: maintStatus(item) }))
    .filter(r => r.st.status === 'danger' || r.st.status === 'warning' || (r.st.status === 'none' && key.includes(r.item.id)))
    .sort((a, b) => order[a.st.status] - order[b.st.status] || (b.st.pct || 0) - (a.st.pct || 0) || key.indexOf(a.item.id) - key.indexOf(b.item.id))
    .slice(0, n);
}

/* Nome curto do perfil para textos ("160 cc" ou "o carro") */
function profName(p = motoProfile()) { return p.car ? 'o carro' : `${p.cc} cc`; }

function renderExpert() {
  const el = $('expertBody');
  if (!el) return;
  if (isCar()) { renderExpertCar(el); return; }
  const p = motoProfile(), ideal = idealSpeed(p), sev = severeUse();
  const cons = currentConsumption(), tank = APP.settings.tank || p.tankEst, range = fuelRange();
  const next = expertNext(), changes = expertChanges();
  el.innerHTML = `
    <div class="card ex-hero">
      <div class="ex-model">🏍️ ${escapeHtml(p.model)}${p.year ? ` <small>${escapeHtml(String(p.year))}</small>` : ''}</div>
      <div class="ex-tags"><span>${p.cc} cc${p.ccFrom !== 'informada' ? ` (${p.ccFrom})` : ''}</span><span>${MOTO_TYPES[p.type]}</span>${p.liquid ? '<span>Arrefecida a líquido</span>' : ''}</div>
      <div class="st-grid">
        <div><span>Velocidade ideal</span><b>${ideal.min}–${ideal.max} km/h</b></div>
        <div><span>Autonomia</span><b>${cons > 0 ? '~' + fmtKm(tank * cons) + ' km' : '—'}</b></div>
        <div><span>Consumo</span><b>${cons > 0 ? fmtNum(cons) + ' km/L' : '—'}</b></div>
        <div><span>Tanque</span><b>${fmtNum(tank)} L${APP.settings.tank ? '' : ' (estim.)'}</b></div>
      </div>
      ${range && range.remain != null ? `<p class="hint" style="margin:var(--sp-2) 0 0">⛽ Desde o último tanque cheio: ~${fmtKm(range.remain)} km de autonomia restante.</p>` : ''}
      <div class="form-row" style="margin-top:var(--sp-3)">
        <button type="button" class="btn btn-secondary" onclick="openOwnerManual()">📖 Manual do proprietário</button>
        <button type="button" class="btn btn-secondary" onclick="openSos('socorro')">🆘 Socorro</button>
        <button type="button" class="btn btn-secondary" onclick="navigateTo('settings')">✏️ Dados da moto</button>
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">🧑‍🔧 Próximos cuidados</h3><button class="btn btn-sm btn-ghost" onclick="navigateTo('reminders')">Lembretes ›</button></div>
      ${next.length ? next.map(({ item, st }) => `
        <div class="ex-item ex-${st.status}">
          <div class="ex-item-top"><span>${escapeHtml(item.icon)} <b>${escapeHtml(item.name)}</b></span><span class="badge badge-${BADGE[st.status]}">${st.status === 'none' ? 'Sem registro' : st.text}</span></div>
          <div class="ex-item-when">${st.status === 'none' ? 'Registre a última troca para o app acompanhar' : escapeHtml(st.detail)}</div>
          ${expertTip(item, p) ? `<div class="ex-item-tip">💡 ${escapeHtml(expertTip(item, p))}</div>` : ''}
        </div>`).join('') : '<p class="hint" style="margin:0">✅ Tudo em dia. Continue registrando as trocas.</p>'}
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">⚙️ Intervalos para esta moto</h3></div>
      <p style="margin:0 0 var(--sp-2);font-size:14px">${sev.severe ? `⚠️ <b>Uso severo</b>: ${escapeHtml(sev.why)}. Óleo e filtro de ar ficam com intervalos ~30% menores.` : `Uso normal${sev.why ? ' (' + escapeHtml(sev.why) + ')' : ''}.`}</p>
      <p class="hint" style="margin:0 0 var(--sp-3)">${changes.length ? `${changes.length} item(ns) podem ser ajustados para ${p.cc} cc / ${MOTO_TYPES[p.type].toLowerCase()}.` : 'Os itens já estão de acordo com o perfil da moto.'}</p>
      <button type="button" class="btn btn-primary btn-block" onclick="applyExpertIntervals()" ${changes.length ? '' : 'disabled'}>🔧 Ajustar intervalos</button>
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">📋 Referências técnicas</h3></div>
      ${expertSpecs(p).map(s => `<div class="ex-spec"><span>${s[0]}</span><div><b>${escapeHtml(s[1])}</b><small>${escapeHtml(s[2])}</small></div></div>`).join('')}
      <p class="hint" style="margin:var(--sp-3) 0 0">Valores de referência para a categoria da moto. O manual do proprietário tem os valores exatos do seu modelo e ano.</p>
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">💡 Dicas para gastar menos</h3></div>
      <ul class="ex-tips">
        <li>Mantenha ${ideal.min}–${ideal.max} km/h na estrada: acima de ~${ideal.top} km/h o consumo do motor de ${p.cc} cc sobe bastante.</li>
        <li>Acelere de forma progressiva e troque de marcha cedo; evite ficar "esticando" a marcha.</li>
        <li>Pneus calibrados e corrente lubrificada e na folga certa reduzem o consumo e o desgaste.</li>
        <li>No trânsito parado por mais de 1 minuto, desligue o motor (se a moto não tiver start-stop).</li>
        <li>Óleo vencido e filtro de ar sujo fazem o motor gastar mais: siga os lembretes.</li>
      </ul>
    </div>`;
}

/* Especialista para carro: autonomia, próximos cuidados com dicas, referências e economia */
function renderExpertCar(el) {
  const p = motoProfile(), ideal = idealSpeed(p), cons = currentConsumption(), tank = APP.settings.tank || p.tankEst, range = fuelRange();
  const next = expertNext();
  const specs = [
    ['🛢️', 'Óleo do motor', 'Use a viscosidade e a norma do manual (API/ACEA ou a do fabricante). Troca entre 5.000 e 10.000 km ou 1 ano, conforme o manual; em uso severo (trânsito pesado, poeira, trajetos curtos), use o intervalo menor.'],
    ['🎈', 'Calibragem (a frio)', 'Use a pressão da etiqueta na coluna da porta, na tampa do tanque ou no manual (muitos carros: 30–36 psi). Com carro cheio, use a pressão de carga. Calibre também o estepe.'],
    ['🦷', 'Correia dentada', 'Troque no km ou no tempo do manual, o que vier primeiro. Se arrebentar, pode quebrar o motor.'],
    ['🛑', 'Fluido de freio', 'DOT 3 ou DOT 4, como diz a tampa do reservatório. Troca a cada 2 anos.'],
    ['🌡️', 'Arrefecimento', 'Água com o aditivo indicado no manual. Nunca abra a tampa com o motor quente.'],
    ['🛞', 'Pneus', 'Troque ao chegar no TWI (1,6 mm), com bolhas, cortes ou ressecamento. Faça rodízio, alinhamento e balanceamento a cada ~10.000 km.'],
    ['🔋', 'Bateria', 'Dura em geral de 2 a 4 anos. Partida lenta é o primeiro aviso.']
  ];
  el.innerHTML = `
    <div class="card ex-hero">
      <div class="ex-model">🚗 ${escapeHtml(p.model)}${p.year ? ` <small>${escapeHtml(String(p.year))}</small>` : ''}</div>
      <div class="ex-tags"><span>Carro</span>${p.brand ? `<span>${escapeHtml(p.brand[0].toUpperCase() + p.brand.slice(1))}</span>` : ''}</div>
      <div class="st-grid">
        <div><span>Velocidade econômica</span><b>${ideal.min}–${ideal.max} km/h</b></div>
        <div><span>Autonomia</span><b>${cons > 0 ? '~' + fmtKm(tank * cons) + ' km' : '—'}</b></div>
        <div><span>Consumo</span><b>${cons > 0 ? fmtNum(cons) + ' km/L' : '—'}</b></div>
        <div><span>Tanque</span><b>${fmtNum(tank)} L${APP.settings.tank ? '' : ' (estim.)'}</b></div>
      </div>
      ${range && range.remain != null ? `<p class="hint" style="margin:var(--sp-2) 0 0">⛽ Desde o último tanque cheio: ~${fmtKm(range.remain)} km de autonomia restante.</p>` : ''}
      <div class="form-row" style="margin-top:var(--sp-3)">
        <button type="button" class="btn btn-secondary" onclick="openOwnerManual()">📖 Manual do proprietário</button>
        <button type="button" class="btn btn-secondary" onclick="openSos('socorro')">🆘 Socorro</button>
        <button type="button" class="btn btn-secondary" onclick="navigateTo('settings')">✏️ Dados do carro</button>
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">🧑‍🔧 Próximos cuidados</h3><button class="btn btn-sm btn-ghost" onclick="navigateTo('reminders')">Lembretes ›</button></div>
      ${next.length ? next.map(({ item, st }) => `
        <div class="ex-item ex-${st.status}">
          <div class="ex-item-top"><span>${escapeHtml(item.icon)} <b>${escapeHtml(item.name)}</b></span><span class="badge badge-${BADGE[st.status]}">${st.status === 'none' ? 'Sem registro' : st.text}</span></div>
          <div class="ex-item-when">${st.status === 'none' ? 'Registre a última troca para o app acompanhar' : escapeHtml(st.detail)}</div>
          ${expertTip(item, p) ? `<div class="ex-item-tip">💡 ${escapeHtml(expertTip(item, p))}</div>` : ''}
        </div>`).join('') : '<p class="hint" style="margin:0">✅ Tudo em dia. Continue registrando as trocas.</p>'}
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">📋 Referências técnicas</h3></div>
      ${specs.map(s => `<div class="ex-spec"><span>${s[0]}</span><div><b>${escapeHtml(s[1])}</b><small>${escapeHtml(s[2])}</small></div></div>`).join('')}
      <p class="hint" style="margin:var(--sp-3) 0 0">Valores de referência para carros de passeio. O manual do proprietário tem os valores exatos do seu modelo e ano.</p>
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">💡 Dicas para gastar menos</h3></div>
      <ul class="ex-tips">
        <li>Na estrada, ${ideal.min}–${ideal.max} km/h gasta bem menos que acima de ${ideal.top} km/h (a resistência do ar cresce rápido).</li>
        <li>Acelere de forma progressiva, troque de marcha cedo e use o freio-motor nas descidas, engrenado.</li>
        <li>Pneus calibrados e alinhamento em dia reduzem consumo e desgaste.</li>
        <li>Tire do porta-malas o peso que não precisa e o rack/bagageiro de teto quando não usar.</li>
        <li>Flex: o etanol costuma compensar quando custa até ~70% do preço da gasolina (veja na Calculadora).</li>
        <li>Óleo vencido, filtro de ar sujo e vela gasta aumentam o consumo: siga os lembretes.</li>
      </ul>
    </div>`;
}

/* Cartão curto no Painel com o cuidado mais urgente */
function renderExpertMini() {
  const el = $('dExpert');
  if (!el) return;
  const top = expertNext(1)[0];
  if (!top || top.st.status === 'none') { el.classList.add('hidden'); return; }
  const tip = expertTip(top.item);
  el.classList.remove('hidden');
  el.innerHTML = `<div class="card-header"><h3 class="card-title">🧑‍🔧 Dica do especialista</h3><button class="btn btn-sm btn-ghost" onclick="navigateTo('expert')">Ver mais ›</button></div>
    <div class="ex-item ex-${top.st.status}" style="margin:0"><div class="ex-item-top"><span>${escapeHtml(top.item.icon)} <b>${escapeHtml(top.item.name)}</b></span><span class="badge badge-${BADGE[top.st.status]}">${top.st.text}</span></div>
    <div class="ex-item-when">${escapeHtml(top.st.detail)}</div>${tip ? `<div class="ex-item-tip">💡 ${escapeHtml(tip)}</div>` : ''}</div>`;
}

/* Combustível: autonomia total e quanto resta desde o último tanque cheio (km) */
function fuelRange(extraKm = 0) {
  const cons = currentConsumption(), tank = APP.settings.tank || motoProfile().tankEst;
  if (!(cons > 0 && tank > 0)) return null;
  const total = tank * cons;
  const full = APP.fuel.filter(f => f.full && f.km > 0).sort((a, b) => b.km - a.km)[0];
  if (!full) return { total, remain: null };
  const added = APP.fuel.filter(f => f.km > full.km && f.liters > 0).reduce((s, f) => s + f.liters, 0);
  const kmSince = Math.max(0, (APP.settings.currentKm || 0) + extraKm - full.km);
  return { total, remain: Math.max(0, Math.min(total, total + added * cons - kmSince)) };
}
