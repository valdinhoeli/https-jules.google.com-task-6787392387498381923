/* =====================================================
   PRÓXIMO ABASTECIMENTO + SOCORRO NA ESTRADA ("tirar do prego")
   Análise do som do motor pelo microfone e diagnóstico guiado por foto
   ===================================================== */

/* ---------- próximo abastecimento ---------- */
/* Pelo consumo, pelo km rodado desde o último tanque cheio e pela média de km por dia */
function nextRefuel() {
  const cons = currentConsumption(), p = motoProfile(), tank = APP.settings.tank || p.tankEst;
  if (!(cons > 0) || !(tank > 0)) return { unknown: 'cons' };
  const fr = fuelRange();
  const total = tank * cons;
  if (!fr || fr.remain == null) return { unknown: 'full', total, cons, tank };
  const full = APP.fuel.filter(f => f.full && f.km > 0).sort((a, b) => b.km - a.km)[0];
  const reserveKm = Math.max(20, total * 0.15); // abastecer antes de entrar nos últimos ~15% do tanque
  const remain = fr.remain, pct = Math.max(0, Math.min(1, remain / total));
  const kmToFill = Math.max(0, remain - reserveKm);
  const cur = APP.settings.currentKm || 0;
  let kpd = kmPerDay();
  if (!kpd) { // sem leituras suficientes: usa as viagens gravadas dos últimos 30 dias
    const from = addDays(todayStr(), -30);
    const km = APP.rides.filter(r => r.date >= from).reduce((s, r) => s + (r.dist || 0), 0);
    if (km > 0) kpd = km / 30;
  }
  const days = kpd > 0 ? kmToFill / kpd : null;
  const litersAt = Math.max(0, tank - reserveKm / cons); // quanto cabe quando chegar a hora
  const litersNow = Math.max(0, tank - remain / cons);
  const price = APP.settings.fuelPrice || 0;
  return {
    total, cons, tank, remain, pct, reserveKm, kmToFill, atKm: Math.round(cur + kmToFill), kpd, days,
    date: days != null ? addDays(todayStr(), Math.floor(days)) : null,
    since: Math.max(0, cur - full.km), litersAt, litersNow, costAt: litersAt * price, costNow: litersNow * price,
    level: remain <= reserveKm ? 'danger' : remain <= reserveKm * 1.6 ? 'warning' : 'ok', cheap: cheapestStation()
  };
}
/* Posto com o menor preço por litro nos últimos 60 dias */
function cheapestStation() {
  const from = addDays(todayStr(), -60), best = {};
  APP.fuel.filter(f => f.station && f.liters > 0 && f.date >= from).forEach(f => {
    const pl = f.value / f.liters, k = f.station.trim();
    if (!best[k] || pl < best[k]) best[k] = pl;
  });
  const list = Object.entries(best).sort((a, b) => a[1] - b[1]);
  return list.length > 1 ? { name: list[0][0], price: list[0][1], save: list[list.length - 1][1] - list[0][1] } : null;
}
function refuelCardHtml(n, compact) {
  if (n.unknown === 'cons') return `<div class="card-header"><h3 class="card-title">⛽ Próximo abastecimento</h3></div><p class="hint" style="margin:0">Informe o consumo e o tanque da moto em Configurações (ou registre 2 abastecimentos com km) para o app prever o próximo.</p>`;
  if (n.unknown === 'full') return `<div class="card-header"><h3 class="card-title">⛽ Próximo abastecimento</h3></div><p class="hint" style="margin:0">Autonomia de ~${fmtKm(n.total)} km com o tanque cheio. Para prever quando abastecer, registre o próximo abastecimento marcando <b>Tanque cheio</b> e o km do painel.</p>`;
  const pct = Math.round(n.pct * 100);
  const when = n.level === 'danger' ? '<b class="rf-now">Abasteça agora: você está na reserva</b>'
    : `Abasteça em <b>~${fmtKm(n.kmToFill)} km</b> (no km ${fmtKm(n.atKm)})${n.date ? ` • previsão <b>${n.days < 1 ? 'hoje' : n.days < 2 ? 'amanhã' : fmtDate(n.date)}</b>` : ''}`;
  return `<div class="card-header"><h3 class="card-title">⛽ Próximo abastecimento</h3><button class="btn btn-sm btn-ghost" onclick="navigateTo('fuel')">Abastecer ›</button></div>
    <div class="rf-gauge rf-${n.level}"><div class="rf-fill" style="width:${pct}%"></div><span>${pct}% • ~${fmtKm(n.remain)} km</span></div>
    <p class="rf-when">${when}</p>
    ${compact ? '' : `<div class="st-grid">
      <div><span>Rodado desde o cheio</span><b>${fmtKm(n.since)} km</b></div>
      <div><span>Consumo</span><b>${fmtNum(n.cons)} km/L</b></div>
      <div><span>Para encher agora</span><b>${fmtNum(n.litersNow, 1)} L${n.costNow ? ' • ' + fmt(n.costNow) : ''}</b></div>
      <div><span>Sua média</span><b>${n.kpd ? fmtNum(n.kpd, 0) + ' km/dia' : '—'}</b></div>
    </div>`}
    <p class="hint" style="margin:var(--sp-2) 0 0">${n.level === 'danger' ? '' : `Na hora de abastecer devem caber ~${fmtNum(n.litersAt, 1)} L${n.costAt ? ` (≈ ${fmt(n.costAt)})` : ''}. `}Reserva considerada: ${fmtKm(n.reserveKm)} km.${n.cheap ? ` 💡 Mais barato nos últimos 60 dias: <b>${escapeHtml(n.cheap.name)}</b> (${fmt(n.cheap.price)}/L, ${fmt(n.cheap.save)}/L a menos).` : ''}</p>
    ${n.level === 'danger' ? `<button type="button" class="btn btn-primary btn-block" style="margin-top:var(--sp-3)" onclick="sosNearby('posto de gasolina')">📍 Posto mais perto</button>` : ''}`;
}
function renderRefuel() {
  const n = nextRefuel();
  ['dRefuel', 'fuelNext'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.innerHTML = refuelCardHtml(n, id === 'dRefuel');
    el.classList.remove('hidden');
  });
  return n;
}

/* ---------- socorro: atalhos ---------- */
function sosNearby(what) {
  const p = (typeof tm !== 'undefined' && tm.pos) || lastPosition;
  openExternal(p ? `https://www.google.com/maps/search/${encodeURIComponent(what)}/@${p.lat.toFixed(5)},${p.lng.toFixed(5)},14z`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(what + ' perto de mim')}`);
}
function sosCall(n) { openExternal('tel:' + n); }
async function sosShareLocation() {
  let p = (typeof tm !== 'undefined' && tm.pos && Date.now() - tm.pos.t < 120000) ? tm.pos : null;
  if (!p) {
    showToast('📍 Buscando sua localização...', 'info');
    try { p = await getPosition(true); } catch (e) { handleGeoError(e); return; }
  }
  const moto = motoProfile();
  const text = `🆘 Preciso de ajuda com a moto (${moto.model}${APP.settings.plate ? ' • ' + APP.settings.plate : ''}). Estou aqui: https://maps.google.com/?q=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  if (IS_ANDROID && window.AndroidBridge.shareText) { window.AndroidBridge.shareText(text); return; }
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  openExternal('https://wa.me/?text=' + encodeURIComponent(text));
}

/* ---------- guia de problemas (motor, elétrica, pneus, transmissão, freios) ---------- */
const SOS_CATS = { eletrica: '⚡ Elétrica', motor: '🔥 Motor', pneu: '🛞 Pneus', trans: '⛓️ Transmissão', freio: '🛑 Freios', situacao: '🌧️ Situações' };
/* fuelSys(): 'inj' (injeção), 'carb' (carburador) ou '' (não sei: mostra os dois casos) */
function fuelSys(p = motoProfile()) {
  const s = APP.settings.fuelSys;
  if (s === 'inj' || s === 'carb') return s;
  const m = (p.model || '').toLowerCase();
  if (/\b(fi|efi|injeç[aã]o|injection|esdi|esd|flex|mix|pcx|nmax|xre 300|cb ?300|cb ?500|fazer 250|mt-?0\d|ninja|r3)\b/.test(m) || (+p.year >= 2017) || p.cc >= 250) return 'inj';
  return '';
}
function sosProblems(p = motoProfile()) {
  const fs = fuelSys(p), scooter = p.type === 'scooter', liquid = p.liquid;
  const injOnly = t => fs === 'carb' ? '' : t, carbOnly = t => fs === 'inj' ? '' : t;
  const L = [
    { id: 'partida', cat: 'eletrica', icon: '🔋', title: 'Aperto a partida e nada acontece (ou só faz "tec")',
      why: 'Quase sempre é bateria fraca, terminal frouxo/oxidado ou uma trava de segurança da partida.',
      steps: [
        'Botão vermelho do guidão (corta-corrente / RUN–OFF) na posição <b>RUN</b> (⭕ ou ▶).',
        'Descanso lateral <b>recolhido</b>, moto em <b>neutro</b> (luz N acesa) e embreagem apertada: a moto tem sensores que bloqueiam a partida.',
        scooter ? 'Scooter: aperte o <b>freio</b> junto com a partida (sem freio ela não liga).' : '',
        'Buzine e acenda o farol: fraco ou apagando ao dar partida = <b>bateria descarregada</b>.',
        'Abra o banco/tampa lateral e mexa nos terminais da bateria. Pó branco/verde = oxidação: raspe com chave de fenda ou lixa e aperte bem.',
        '"Tec" seco e o painel acende forte = relé de partida ou motor de partida: dê umas batidinhas leves no relé (caixinha perto da bateria) e tente de novo.'
      ],
      go: [
        scooter ? 'Scooter costuma ter <b>pedal de partida</b> do lado esquerdo: dê pedaladas firmes com a moto no cavalete central.' : 'Se tiver <b>pedal de partida</b>, use: chave ligada, neutro, pedalada longa e firme.',
        scooter ? '' : '<b>Tranco</b>: chave ligada, 2ª marcha, embreagem apertada, empurre até uns 10 km/h, solte a embreagem de uma vez e dê um pouco de acelerador. Ao pegar, aperte a embreagem.',
        injOnly('Com injeção eletrônica, se a bateria estiver <b>muito</b> fraca o tranco pode não funcionar (a bomba de combustível e a central precisam de energia). Aí só chupeta ou bateria carregada.'),
        '<b>Chupeta</b> com outra moto: motor da outra <b>desligado</b>; cabo vermelho no + das duas; preto no − da boa e no quadro/motor (metal) da sua. Espere 2–3 min e dê partida.'
      ],
      dont: ['Não faça chupeta com carro <b>ligado</b>: a tensão do alternador do carro pode queimar o retificador e a central da moto.', 'Não fique mais de 5 s seguidos na partida: espere 10 s entre as tentativas.'],
      shop: 'Teste da bateria: parada deve ter 12,6 V; com o motor a ~4.000 rpm, 13,5–14,5 V. Menos de 13 V acelerada = não está carregando (retificador/estator).' },
    { id: 'painel', cat: 'eletrica', icon: '🔌', title: 'Liguei a chave e o painel fica todo apagado',
      why: 'Sem energia nenhuma: fusível principal queimado, terminal da bateria solto ou bateria totalmente descarregada.',
      steps: [
        'Confira os terminais da bateria (positivo e negativo bem apertados).',
        'Ache a <b>caixa de fusíveis</b> (perto da bateria, embaixo do banco ou atrás da tampa lateral). O fusível principal costuma ser de 15–30 A, ao lado do relé de partida.',
        'Fusível queimado tem o filete de metal partido ou escurecido. Troque por um <b>da mesma amperagem</b> (a moto costuma ter um reserva na tampa da caixa).',
        'Se o fusível novo queimar na hora: há um <b>curto-circuito</b> (fio descascado encostando no quadro, acessório mal instalado). Desligue acessórios (alarme, USB, farol auxiliar) e teste de novo.'
      ],
      go: ['Sem fusível reserva, um fusível de outro circuito menos importante (ex.: buzina) e de mesma amperagem serve para chegar na oficina.'],
      dont: ['Nunca coloque papel-alumínio, arame ou fusível maior: o fio esquenta e pode pegar fogo.'],
      shop: 'Procurar o curto no chicote: comum perto da caixa de direção e embaixo do tanque, onde o fio raspa.' },
    { id: 'carga', cat: 'eletrica', icon: '⚡', title: 'Bateria descarrega toda hora / luz da bateria acesa',
      why: 'O sistema de carga (estator + retificador) não está recarregando, ou algo consome energia com a moto desligada.',
      steps: [
        'Com multímetro: motor ligado a ~4.000 rpm deve dar 13,5–14,5 V na bateria. Acima de 15 V = retificador ruim (ferve a bateria). Abaixo de 13 V = não carrega.',
        'Cheque o conector do retificador (peça com aletas, perto do banco/rabeta): conector derretido ou escurecido é defeito comum.',
        'Desligada, a moto não deve consumir: alarme e rastreador mal instalados descarregam a bateria em poucos dias.'
      ],
      go: ['Desligue o que puder (farol auxiliar, carregador de celular) e evite desligar o motor até chegar.', 'Se tiver como, carregue a bateria ou leve-a carregada de casa.'],
      dont: ['Não rode muito com retificador queimando a bateria (acima de 15 V): pode queimar lâmpadas e a central.'],
      shop: 'Bateria selada de moto dura em média 2–3 anos. Se a bateria está boa e não carrega, teste o estator (resistência e tensão AC) e o retificador.' },
    { id: 'luz', cat: 'eletrica', icon: '💡', title: 'Farol, lanterna ou seta não acende',
      why: 'Lâmpada queimada, fusível do circuito ou conector com mau contato.',
      steps: [
        'Seta piscando rápido = uma lâmpada daquele lado queimada (ou seta de LED sem relé próprio).',
        'Teste o alto e o baixo do farol: se só um não acende, é a lâmpada (filamento) ou o comutador do guidão.',
        'Mexa no conector atrás do farol/lanterna: oxidação causa mau contato. Limpe e encaixe firme.',
        'Nada acende do circuito: fusível de iluminação.'
      ],
      go: ['À noite sem farol: ligue o pisca-alerta (se tiver), ande devagar e pelo acostamento até um lugar seguro. Lanterna de celular presa ao guidão ajuda a ser visto.'],
      dont: ['Não coloque lâmpada de potência maior: derrete o soquete e sobrecarrega a carga da moto.'],
      shop: 'Leve uma lâmpada de farol reserva em viagem (o modelo está no manual: H4, HS1 etc.).' },
    { id: 'falha-buraco', cat: 'eletrica', icon: '〰️', title: 'Morre ou falha ao passar em buraco / virar o guidão',
      why: 'Mau contato: terminal da bateria, chave de ignição, cachimbo da vela ou fio do chicote rompido por dentro.',
      steps: [
        'Moto ligada: mexa com cuidado no chicote perto da coluna de direção, no conector da chave e no cachimbo da vela. Se falhar quando mexe, achou o ponto.',
        'Aperte os terminais da bateria e encaixe bem o cachimbo da vela (deve dar um "clique").',
        'Interruptor do descanso lateral com sujeira também corta a ignição ao sacudir: limpe e teste.'
      ],
      go: ['Fita isolante e abraçadeira para prender o fio que está mexendo, até chegar na oficina.'],
      dont: [],
      shop: 'Medir continuidade do chicote mexendo nele; trocar terminal/conector oxidado.' },
    { id: 'nao-pega', cat: 'motor', icon: '🔥', title: 'A partida gira, mas o motor não pega',
      why: 'Motor precisa de 4 coisas: combustível, ar, faísca e compressão. Quando a partida gira normal e não pega, quase sempre falta combustível ou faísca.',
      steps: [
        'Tem gasolina? Balance a moto e escute o tanque; olhe pelo bocal.',
        carbOnly('Moto carburada: <b>torneira de combustível</b> (embaixo do tanque, lado esquerdo) em ON; se estiver no fim, gire para <b>RES</b> (reserva).'),
        carbOnly('Carburada e motor frio: use o <b>afogador</b> (alavanca/botão "choke"), sem acelerar. Depois que pegar, vá tirando aos poucos.'),
        injOnly('Injeção: ao ligar a chave você deve ouvir a <b>bomba de combustível</b> ("zzzz" por 2–3 s, embaixo do tanque). Não ouviu: fusível da bomba, relé ou bomba.'),
        injOnly('Injeção: dê partida <b>sem acelerar</b>. A central faz a mistura sozinha.'),
        'Cheiro forte de gasolina = <b>afogou</b> (veja o item "Moto afogou").',
        'Tomou chuva ou lavou? Seque o <b>cachimbo da vela</b> e o cabo (veja "Molhou e não pega").',
        'Teste a faísca: tire a vela (chave de vela), recoloque-a no cachimbo, encoste a parte de rosca no metal do motor e dê partida longe do bocal do tanque. Faísca azul forte = ok; fraca/amarela ou nenhuma = vela, cachimbo ou bobina.'
      ],
      go: ['Vela suja (preta) dá para limpar com escova de aço ou raspar com canivete e secar. Vela reserva resolve na hora.', 'Use o <b>📷 Foto da vela</b> desta tela para ver o que a cor dela diz sobre o motor.'],
      dont: ['Não fique insistindo na partida: descarrega a bateria e afoga mais.', 'Não teste faísca perto de gasolina derramada.'],
      shop: 'Sem faísca com vela boa: cachimbo, bobina, sensor (pick-up) ou central. Com faísca e combustível: compressão (anéis/válvulas).' },
    { id: 'afogou', cat: 'motor', icon: '💧', title: 'Moto afogou (cheiro forte de gasolina e não pega)',
      why: 'Excesso de combustível na câmara molha a vela e ela não faz faísca.',
      steps: [
        carbOnly('Carburada: afogador <b>desligado</b>, acelerador <b>todo aberto</b> e dê partida por 3–5 s. Repita até 3 vezes, com intervalo.'),
        injOnly('Injeção: <b>não acelere</b> nem fique ligando e desligando a chave. Muitas motos cortam a injeção com o acelerador todo aberto ao dar partida (modo de desafogar). Senão, espere 5–10 min.'),
        'Se não resolver: tire a vela, seque (pano ou ao sol) e dê partida 2–3 vezes <b>sem a vela</b> para expulsar o excesso (cachimbo longe do furo da vela). Recoloque e ligue.'
      ],
      go: [], dont: ['Não use o afogador com o motor quente: afoga de novo.'],
      shop: 'Afogando sempre: boia do carburador presa (carburada) ou bico injetor vazando (injeção).' },
    { id: 'pane-seca', cat: 'motor', icon: '⛽', title: 'Acabou a gasolina (pane seca)',
      why: '',
      steps: [
        carbOnly('Carburada: gire a torneira para <b>RES</b> — a reserva dá uns 0,8–1,5 L (≈ 30–50 km numa 150).'),
        injOnly('Injeção: não tem torneira de reserva; a luz/marcador da reserva acende com ~1–2 L.'),
        'Deite a moto levemente para o lado da saída do combustível: às vezes dá para andar mais alguns km até o posto.',
        'Peça um pouco de gasolina num posto (galão próprio para combustível) ou use 📍 Posto mais perto.'
      ],
      go: [injOnly('Depois de abastecer uma moto com injeção: ligue a chave, espere a bomba parar (2–3 s), desligue e ligue de novo 2–3 vezes para encher a linha. Depois dê partida.')],
      dont: [injOnly('Não deixe a bomba de combustível rodando seca (ligando a chave várias vezes sem gasolina): ela é lubrificada pela própria gasolina.'), 'Não use garrafa PET para levar gasolina: é proibido e perigoso.'],
      shop: 'Use o card "⛽ Próximo abastecimento" do app para não ficar sem.' },
    { id: 'quente', cat: 'motor', icon: '🌡️', title: liquid ? 'Superaquecendo (luz/ponteiro de temperatura alto)' : 'Motor muito quente / cheiro de queimado / perdendo força',
      why: liquid ? 'Falta de líquido de arrefecimento, ventoinha que não liga ou radiador entupido.' : 'Motor a ar esquenta com óleo baixo, mistura pobre, muito tempo parado em trânsito ou corrente/freio arrastando.',
      steps: [
        'Pare em local seguro, na sombra, e <b>desligue o motor</b>.',
        'Confira o nível do óleo (moto em pé, no plano, pelo visor ou vareta). Óleo baixo é a causa nº 1 de motor fundido.',
        liquid ? 'Com o motor ainda ligado, a <b>ventoinha</b> (atrás do radiador) deve ligar quando esquenta. Não liga: fusível/relé dela, ou sensor.' : 'Gire a roda traseira com a moto no cavalete: se estiver pesada, o freio pode estar preso (pastilha/sapata arrastando).',
        liquid ? 'Depois de <b>frio</b> (30 min+), confira o reservatório do líquido de arrefecimento e procure vazamentos (mangueiras, bomba d\'água).' : 'Espere esfriar 20–30 min antes de seguir.'
      ],
      go: [liquid ? 'Sem líquido de arrefecimento, água limpa (de preferência mineral sem gás) resolve a emergência. Depois troque pelo aditivo correto.' : 'Falta óleo: complete com qualquer óleo 4T para moto (JASO MA) — melhor do que rodar sem.', 'Siga devagar, sem esticar marchas, parando para esfriar.'],
      dont: ['Nunca jogue água fria no motor quente: pode trincar o cilindro ou o cabeçote.', liquid ? 'Nunca abra a tampa do radiador com o motor quente: o líquido sai fervendo sob pressão.' : '', 'Não continue rodando com luz de óleo acesa (se a moto tiver).'],
      shop: 'Verificar mistura (vela branca = pobre), nível e consumo de óleo, e o sistema de arrefecimento.' },
    { id: 'fi', cat: 'motor', icon: '🟠', title: 'Luz da injeção (FI / motor) acesa ou piscando',
      why: 'A central detectou falha em algum sensor (ou na própria injeção). Piscando, ela costuma mostrar um código.',
      steps: [
        'Moto pega e anda normal: siga com calma até a oficina. Anote quantas piscadas longas e curtas a luz dá (é o código do defeito).',
        'Desligue a chave, espere 10 s e ligue de novo: falha passageira (mau contato, sensor molhado) pode apagar.',
        'Depois de queda: muitas motos desligam pelo <b>sensor de inclinação</b>. Levante a moto, desligue a chave e ligue de novo.'
      ],
      go: ['Se a moto perder força (modo de emergência), ande devagar até a oficina.'],
      dont: ['Não desconecte a bateria com a chave ligada.'],
      shop: 'Leitura do código com o scanner ou pela sequência de piscadas (tabela no manual de serviço).' },
    { id: 'fumaca', cat: 'motor', icon: '💨', title: 'Fumaça no escapamento',
      why: 'A cor da fumaça diz muito. Use também o 📷 Foto da fumaça.',
      steps: [
        '<b>Branca e fina</b> só ao ligar frio, que some: vapor d\'água, normal.',
        '<b>Azulada</b> com cheiro de óleo queimado: o motor está queimando óleo (anéis, retentores de válvula, ou óleo acima do nível).',
        '<b>Preta</b> com cheiro de gasolina: mistura rica (afogador ligado, filtro de ar sujo, carburador/bico).',
        '<b>Branca e grossa</b> constante, cheiro adocicado (moto a líquido): pode ser líquido de arrefecimento queimando (junta do cabeçote).'
      ],
      go: ['Azulada: confira o óleo em todas as paradas e leve 1 L de óleo; dá para chegar em casa.', 'Preta: tire o afogador; filtro de ar muito sujo dá para bater/soprar para seguir viagem.'],
      dont: ['Fumaça branca grossa com temperatura subindo: não continue rodando.'],
      shop: 'Teste de compressão e de vazamento para saber se são anéis ou válvulas.' },
    { id: 'barulho', cat: 'motor', icon: '🔊', title: 'Barulho estranho no motor',
      why: 'Use o <b>🎧 Ouvir o motor</b> desta tela: o app grava alguns segundos e mostra rotação, falhas e ruídos metálicos.',
      steps: [
        '<b>"Tec-tec" rápido</b> que acompanha a rotação: folga de válvula grande ou corrente de comando frouxa. Confira o óleo.',
        '<b>Batida grave e forte ("toc-toc")</b> que aumenta com carga: pode ser biela/bronzina. <b>Pare</b> e chame guincho.',
        '<b>Chiado/assobio</b>: corrente seca, rolamento, escapamento furado (assobia perto da junta do cabeçote) ou correia (scooter).',
        '<b>Estalos ("pipoco") no escapamento</b> ao desacelerar: entrada de ar falsa no escape, mistura pobre.',
        '<b>Partida gira em falso ("zzzz" sem girar o motor)</b>: bendix/embreagem de partida.'
      ],
      go: ['Tec-tec com óleo no nível: dá para seguir com calma até a oficina.'],
      dont: ['Barulho metálico forte + perda de força ou luz de óleo: desligue na hora.'],
      shop: 'Regulagem de válvulas (folga do manual) e tensor da corrente de comando.' },
    { id: 'furado', cat: 'pneu', icon: '🛞', title: 'Pneu furado',
      why: 'Primeiro veja se o pneu é <b>sem câmara</b> (tubeless, roda de liga com "TUBELESS" escrito no pneu) ou <b>com câmara</b> (roda raiada).',
      steps: [
        'Pare assim que sentir a moto "boiando" ou a traseira escorregando. Pneu dianteiro vazio é muito perigoso.',
        '<b>Sem câmara</b>: <b>não tire</b> o prego/parafuso ainda. Use o kit de reparo (macarrão/plug): tire o objeto, passe a ferramenta, coloque o reparo e encha (bomba ou cilindro de CO₂).',
        '<b>Com câmara</b>: furo pequeno às vezes segura com spray selante (enche e veda). Se não, o conserto é na borracharia.',
        'Encha na calibragem normal e confira depois de 5–10 km.'
      ],
      go: ['Com o reparo provisório: até ~60–80 km/h e conserto definitivo o quanto antes.', 'Sem conserto: empurre ou chame guincho; rodar vazio estraga o pneu e a câmara e pode soltar o pneu do aro.', 'Use 🛞 Borracharia perto.'],
      dont: ['Não rode com o pneu dianteiro vazio.', 'Spray selante pode desbalancear e dificultar o conserto: avise o borracheiro.'],
      shop: `Calibragem de referência: ${expertSpecs(p)[1][2]}` },
    { id: 'corrente', cat: 'trans', icon: '⛓️', title: scooter ? 'Scooter acelera mas não anda (correia)' : 'Corrente saiu ou arrebentou',
      why: scooter ? 'Motor sobe a rotação e a moto não anda: correia do CVT rompida ou embreagem centrífuga gasta.' : 'Corrente sai quando está frouxa demais ou o kit (coroa/pinhão) está gasto.',
      steps: scooter ? [
        'Motor sobe giro e a roda não gira: quase sempre <b>correia rompida</b>. Não tem como seguir: chame guincho.',
        'Tranco/vibração forte ao sair = embreagem centrífuga ou campana; dá para chegar devagar.'
      ] : [
        '<b>Saiu</b>: com a moto no cavalete, encaixe a corrente no pinhão e vá colocando na coroa girando a roda para trás devagar.',
        'Ajuste a folga: solte a porca do eixo, gire os esticadores <b>os dois lados igualmente</b> até ~20–30 mm de folga no meio da corrente, e reaperte.',
        '<b>Arrebentou</b>: com <b>elo de emenda</b> (do mesmo tamanho, ex.: 428 nas 150) dá para emendar. A trava (clip) vai com a parte fechada virada para o sentido em que a corrente gira.'
      ],
      go: scooter ? [] : ['Sem elo de emenda: guincho ou reboque. Leve um elo reserva na viagem (custa pouco).'],
      dont: scooter ? [] : ['Nunca coloque a mão perto da corrente com o motor ligado e marcha engatada.'],
      shop: scooter ? 'Troca da correia (geralmente a cada 20.000–24.000 km) e roletes.' : 'Corrente que sai de novo: kit gasto (dentes da coroa em forma de gancho) → troque coroa, pinhão e corrente juntos.' },
    { id: 'embreagem', cat: 'trans', icon: '🔗', title: 'Cabo da embreagem arrebentou',
      why: scooter ? 'Scooter não tem embreagem manual.' : 'Dá para chegar até a oficina trocando marchas sem embreagem, com cuidado.',
      steps: scooter ? [] : [
        'Ligue o motor em <b>neutro</b>. Empurre a moto andando ao lado (ou já em cima, com pé no chão) e, com ela <b>rolando</b>, engate a 1ª com o pé e acelere suave.',
        'Para subir de marcha: alivie o acelerador e puxe o pedal com firmeza (a marcha entra no momento do alívio).',
        'Para parar: reduza até a 1ª e coloque em neutro antes de parar totalmente; ou desligue no botão RUN/OFF.'
      ],
      go: scooter ? [] : ['Leve um cabo de embreagem reserva já com o terminal (ou o universal com prisioneiro).'],
      dont: scooter ? [] : ['Não faça isso no trânsito pesado: só até um lugar seguro ou oficina próxima.'],
      shop: 'Lubrifique o cabo e regule a folga do manete (10–20 mm na ponta).' },
    { id: 'acelerador', cat: 'trans', icon: '🎚️', title: 'Acelerador preso ou cabo rompido',
      why: '',
      steps: [
        'Acelerador preso (não volta): aperte a embreagem e desligue no botão <b>RUN/OFF</b> do guidão.',
        'Veja se o cabo não está enroscado ao virar o guidão e se a manopla não está encostando na carenagem/protetor de mão.',
        carbOnly('Cabo rompido (carburada): aumentar a marcha lenta no parafuso do carburador ajuda a andar devagar até a oficina.')
      ],
      go: [], dont: ['Não ande com acelerador que não volta sozinho.'],
      shop: 'Lubrificar ou trocar o cabo; conferir a folga (2–6 mm na manopla).' },
    { id: 'freio', cat: 'freio', icon: '🛑', title: 'Freio fraco, manete/pedal indo até o fim',
      why: 'Freio a disco: fluido baixo, ar no sistema ou pastilha gasta. A tambor: sapata gasta ou regulagem.',
      steps: [
        'Bombeie o manete/pedal várias vezes: se endurecer, há ar no sistema.',
        'Olhe o reservatório de fluido: abaixo do mínimo = pastilha muito gasta ou vazamento.',
        'Barulho de metal raspando = pastilha acabou: o disco está sendo comido.',
        'Freio a tambor: aperte a porca borboleta do tirante para regular.'
      ],
      go: ['Siga devagar usando o outro freio e o freio-motor (reduzindo marchas).'],
      dont: ['Nunca complete fluido de freio com óleo ou água: só DOT 3/4 (está escrito na tampa).', 'Não suba serra com freio ruim.'],
      shop: 'Troca de pastilhas/sapatas e sangria do fluido (a cada 2 anos).' },
    { id: 'molhou', cat: 'situacao', icon: '🌧️', title: 'Molhou / passou em alagamento e não pega',
      why: 'Água no cachimbo da vela e na bobina rouba a faísca. Água no motor é muito mais grave.',
      steps: [
        'Choveu ou lavou: tire o cachimbo da vela, seque com pano, sopre e use spray desengripante (WD-40) no cachimbo e nos conectores. Recoloque e tente.',
        '<b>Alagamento</b> com água acima do motor/filtro de ar: <b>não dê partida</b>. Água no cilindro trava o motor (calço hidráulico) e entorta a biela.',
        'Empurre para lugar seco, tire a vela e dê partida (ou pedal) sem a vela para expulsar a água. Seque o filtro de ar.',
        'Depois veja o óleo: cor de "café com leite" = água no óleo → troque o óleo antes de rodar.'
      ],
      go: [], dont: ['Não tente ligar a moto que ficou submersa sem tirar a vela.'],
      shop: 'Depois de alagamento: trocar óleo e filtro de ar e limpar o escapamento.' },
    { id: 'queda', cat: 'situacao', icon: '🤕', title: 'Caí com a moto',
      why: 'Primeiro você: sinalize o local, saia da pista e confira se está bem. Em acidente com ferido: 192 (SAMU) ou 193 (Bombeiros).',
      steps: [
        'Levante a moto com as pernas (de costas para ela, segurando guidão e alça).',
        'Procure vazamento de gasolina ou óleo e cheiro forte de combustível.',
        'Confira: manete e pedal de freio funcionando, guidão alinhado com a roda, cabos não presos, pedaleira e pedal de câmbio no lugar.',
        injOnly('Moto com injeção que não liga após a queda: desligue a chave, espere 10 s e ligue (sensor de inclinação).')
      ],
      go: ['Manete ou pedal torto: dá para desentortar devagar com as mãos (aquecer ao sol ajuda). Se quebrou o manete, a parte que sobra às vezes dá para usar com cuidado.'],
      dont: ['Não continue se o freio, a direção ou a roda tiverem sido atingidos.'],
      shop: 'Revisar garfo, alinhamento, rolamentos de direção e roda.' },
    { id: 'chave', cat: 'situacao', icon: '🔑', title: 'Chave perdida, quebrada ou ignição travada',
      why: '',
      steps: ['Não force a chave na ignição: lubrificante de fechadura (grafite ou WD-40) ajuda a destravar.', 'Guidão travado sem chave: só chaveiro especializado em moto (use 🔎 Chaveiro perto).'],
      go: [], dont: ['Não faça "ligação direta": danifica o chicote e a central.'],
      shop: 'Tenha uma cópia da chave guardada (e do código do imobilizador, se a moto tiver).' }
  ];
  return L.map(x => ({ ...x, steps: x.steps.filter(Boolean), go: x.go.filter(Boolean), dont: x.dont.filter(Boolean) }))
    .filter(x => x.steps.length || x.go.length);
}

/* Diagnóstico passo a passo: "a moto não pega" */
const SOS_TREE = {
  start: { q: 'Ao ligar a chave, o painel acende?', a: [['Sim, acende', 'q2'], ['Não, fica apagado', '=painel']] },
  q2: { q: 'Ao apertar a partida, o que acontece?', a: [['Não gira nada (ou só "tec")', 'q3'], ['Gira fraco, devagar', '=partida'], ['Gira normal, mas não pega', 'q4']] },
  q3: { q: 'Botão RUN ligado, descanso lateral recolhido, neutro e embreagem (ou freio, no scooter) apertados?', a: [['Era isso! Pegou', '!ok'], ['Já estava tudo certo', '=partida']] },
  q4: { q: 'Tem gasolina? (na injeção: ao ligar a chave você escuta a bomba "zzzz" por 2 s?)', a: [['Tenho / escuto a bomba', 'q5'], ['Não tenho ou não escuto', '=pane-seca']] },
  q5: { q: 'Está com cheiro forte de gasolina?', a: [['Sim', '=afogou'], ['Não', 'q6']] },
  q6: { q: 'Tomou chuva, lavou ou passou por água?', a: [['Sim', '=molhou'], ['Não', '=nao-pega']] }
};
let sosTreeAt = 'start', sosTreePath = [];

/* ---------- análise do som do motor (microfone, no próprio aparelho) ---------- */
function fftMag(re) { // FFT radix-2 (tamanho potência de 2); devolve a magnitude
  const n = re.length, im = new Float64Array(n), x = Float64Array.from(re);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = x[i]; x[i] = x[j]; x[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = x[b] * cr - im[b] * ci, ti = x[b] * ci + im[b] * cr;
        x[b] = x[a] - tr; im[b] = im[a] - ti; x[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
  const out = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) out[i] = Math.hypot(x[i], im[i]);
  return out;
}
/* Cilindros prováveis (para converter explosões por segundo em rpm) */
function engineCyl(p = motoProfile()) {
  const m = (p.model || '').toLowerCase();
  if (/\b(cb ?500|cbr ?500|nc ?7|ninja ?(300|400|650)|r3|mt-?0[37]|z ?(300|400|650)|er-?6|versys|xj6|cb ?650|hornet|v-?strom|sv ?650|africa|transalp|tiger|t ?800)\b/.test(m)) return /cb ?650|hornet|xj6|cbr ?650/.test(m) ? 4 : /tiger/.test(m) ? 3 : 2;
  return p.cc > 700 ? 4 : 1;
}
/* x: amostras (Float32Array, -1..1), sr: taxa de amostragem. Análise aproximada da marcha lenta. */
function analyzeEngine(x, sr, cyl = 1) {
  const n = x.length;
  let sq = 0, clip = 0;
  for (let i = 0; i < n; i++) { sq += x[i] * x[i]; if (Math.abs(x[i]) > 0.98) clip++; }
  const rms = Math.sqrt(sq / n), db = 20 * Math.log10(rms + 1e-9);
  const res = { db: Math.round(db), clip: clip / n, ok: true };
  if (db < -52) return { ...res, ok: false, why: 'quiet' };
  // envelope de energia a 400 Hz (janelas de 2,5 ms) e, para estalos, energia de agudos (2ª diferença) a 1 kHz
  const hop = Math.max(1, Math.round(sr / 400)), m = Math.floor(n / hop), env = new Float64Array(m);
  for (let k = 0; k < m; k++) { let s = 0; for (let i = k * hop; i < (k + 1) * hop; i++) s += x[i] * x[i]; env[k] = Math.sqrt(s / hop); }
  const hop2 = Math.max(1, Math.round(sr / 1000)), m2 = Math.floor((n - 2) / hop2), hp = new Float64Array(m2);
  for (let k = 0; k < m2; k++) { let h = 0; for (let i = k * hop2; i < (k + 1) * hop2; i++) { const d = x[i + 2] - 2 * x[i + 1] + x[i]; h += d * d; } hp[k] = Math.sqrt(h / hop2); }
  // tira a tendência lenta (média móvel de 0,25 s)
  const w = 100, det = new Float64Array(m);
  let acc = 0;
  for (let k = 0; k < m; k++) {
    acc += env[k]; if (k >= w) acc -= env[k - w];
    det[k] = env[k] - acc / Math.min(k + 1, w);
  }
  // autocorrelação: explosões entre 6 e 80 por segundo
  const ac = lag => { let s = 0, a = 0, b = 0; for (let k = 0; k + lag < m; k++) { s += det[k] * det[k + lag]; a += det[k] * det[k]; b += det[k + lag] * det[k + lag]; } return s / (Math.sqrt(a * b) || 1); };
  const minL = Math.floor(400 / 80), maxL = Math.ceil(400 / 6);
  const acs = []; for (let L = 1; L <= maxL + 1; L++) acs[L] = ac(L);
  // só vale pico de verdade (máximo local com destaque): ruído sem ritmo não tem
  const prom = L => { let mn = Infinity; for (let j = 1; j < L; j++) mn = Math.min(mn, acs[j]); return acs[L] - mn; };
  let best = 0;
  for (let L = minL; L <= maxL; L++) if (acs[L] > acs[L - 1] && acs[L] >= acs[L + 1] && prom(L) > 0.25 && (!best || acs[L] > acs[best])) best = L;
  if (!best) return { ...res, reg: 0, rpm: 0, miss: 0, tick: 0, hf: 0, tone: null };
  // prefere o período mais curto quando a metade também é forte (evita contar 1 a cada 2 explosões)
  for (let k = 0; k < 3; k++) {
    const h = Math.round(best / 2);
    if (h < minL) break;
    const c = [h - 1, h, h + 1].filter(l => l >= minL).sort((a, b) => acs[b] - acs[a])[0];
    if (acs[c] >= 0.6 * acs[best] && prom(c) > 0.2) best = c; else break;
  }
  // refina o período com interpolação parabólica
  let per = best;
  { const a = acs[best - 1], b = acs[best], c = acs[best + 1], d = a - 2 * b + c; if (d) per = best + Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / d)); }
  const fire = 400 / per;
  res.reg = Math.max(0, Math.min(1, acs[best]));
  res.fire = fire;
  res.rpm = Math.round(fire * 120 / cyl / 10) * 10;
  // falhas: acha cada explosão (pico do envelope) e conta as que faltaram ou saíram fracas
  const sm = new Float64Array(m);
  for (let k = 1; k < m - 1; k++) sm[k] = (env[k - 1] + 2 * env[k] + env[k + 1]) / 4;
  const minGap = Math.max(2, Math.round(per * 0.6)), pk = [];
  for (let k = 1; k < m - 1; k++) {
    if (sm[k] < sm[k - 1] || sm[k] < sm[k + 1]) continue;
    let top = true;
    for (let j = Math.max(0, k - minGap); j <= Math.min(m - 1, k + minGap); j++) if (sm[j] > sm[k]) { top = false; break; }
    if (top && (!pk.length || k - pk[pk.length - 1].k >= minGap)) pk.push({ k, v: sm[k] });
  }
  const vals = pk.map(o => o.v).sort((a, b) => a - b), med = vals[Math.floor(vals.length / 2)] || 0;
  const floor = Array.from(sm).sort((a, b) => a - b)[Math.floor(m * 0.1)] || 0;
  let missed = 0;
  const strong = pk.filter(o => o.v - floor > (med - floor) * 0.4);
  for (let i = 1; i < strong.length; i++) { const g = (strong[i].k - strong[i - 1].k) / per; if (g > 1.5) missed += Math.round(g) - 1; }
  const expected = strong.length > 1 ? (strong[strong.length - 1].k - strong[0].k) / per + 1 : 1;
  res.miss = Math.max(0, Math.min(1, missed / expected));
  // estalos metálicos: picos curtos de agudos bem acima do normal
  const hs = Array.from(hp).sort((a, b) => a - b), hMed = hs[Math.floor(hs.length / 2)] || 1e-9;
  res.tick = (hs[Math.floor(hs.length * 0.995)] || 0) / hMed;
  // espectro médio (janelas de 4096) para chiado/assobio e energia de agudos
  const N = 4096, spec = new Float64Array(N / 2);
  let segs = 0;
  for (let s = 0; s + N <= n && segs < 24; s += N) {
    const seg = new Float64Array(N);
    for (let i = 0; i < N; i++) seg[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
    const mag = fftMag(seg);
    for (let i = 0; i < N / 2; i++) spec[i] += mag[i] * mag[i];
    segs++;
  }
  const hz = sr / N, bin = f => Math.min(N / 2 - 1, Math.round(f / hz));
  let tot = 0, hi = 0;
  for (let i = bin(50); i <= bin(10000); i++) { tot += spec[i]; if (i >= bin(3000)) hi += spec[i]; }
  res.hf = tot ? hi / tot : 0;
  let tone = null;
  for (let i = bin(900); i <= bin(8000); i++) {
    const nb = []; for (let j = i - 40; j <= i + 40; j++) if (Math.abs(j - i) > 3) nb.push(spec[j]);
    nb.sort((a, b) => a - b);
    const r = spec[i] / (nb[Math.floor(nb.length / 2)] || 1e-12);
    if (r > 40 && (!tone || r > tone.r)) tone = { r, f: Math.round(i * hz) };
  }
  res.tone = tone;
  return res;
}
function idleRange(p = motoProfile()) {
  return p.type === 'scooter' ? [1500, 2000] : p.cc > 700 ? [950, 1350] : p.cc > 320 ? [1100, 1500] : [1250, 1700];
}
/* Transforma a análise em diagnóstico de mecânico */
function engineVerdict(r, p = motoProfile()) {
  if (!r.ok) return [{ lvl: 'info', t: '🔈 Som muito baixo', d: 'Aproxime o celular uns 30–50 cm do motor ou da saída do escapamento e grave de novo, com a moto em marcha lenta.' }];
  const out = [], [lo, hi] = idleRange(p);
  if (r.clip > 0.02) out.push({ lvl: 'info', t: '🔊 Som alto demais', d: 'O microfone saturou. Afaste um pouco o celular (50 cm–1 m) para uma leitura mais precisa.' });
  if (r.reg < 0.25) {
    out.push({ lvl: 'warning', t: '❓ Ritmo do motor não identificado', d: 'Muito ruído em volta (vento, trânsito) ou marcha lenta muito irregular. Grave num lugar mais silencioso, perto do escapamento.' });
    return out;
  }
  if (r.rpm < lo - 150) out.push({ lvl: 'warning', t: `⬇️ Marcha lenta baixa (~${fmtKm(r.rpm)} rpm)`, d: `O normal para esta moto fica em ~${fmtKm(lo)}–${fmtKm(hi)} rpm (motor quente). Baixa demais a moto morre no semáforo. ${fuelSys(p) === 'inj' ? 'Na injeção: limpeza do corpo de borboleta e filtro de ar.' : 'Carburada: gire o parafuso de marcha lenta (no carburador) ¼ de volta para aumentar.'}` });
  else if (r.rpm > hi + 350) out.push({ lvl: 'warning', t: `⬆️ Marcha lenta alta (~${fmtKm(r.rpm)} rpm)`, d: 'Se o motor já está quente: afogador esquecido ligado, cabo do acelerador sem folga ou entrada de ar falsa (mangueira/coletor solto). Motor frio sobe um pouco: normal.' });
  else out.push({ lvl: 'ok', t: `✅ Rotação ~${fmtKm(r.rpm)} rpm`, d: `Dentro do esperado para marcha lenta (~${fmtKm(lo)}–${fmtKm(hi)} rpm).` });
  if (r.miss > 0.12) out.push({ lvl: 'danger', t: `⚠️ Falhando (~${Math.round(r.miss * 100)}% das explosões fracas)`, d: 'Falha de queima: vela gasta/suja, cachimbo ou cabo de vela com fuga, bobina, ou falta de combustível (filtro, bico injetor, carburador sujo). Comece pela vela (use 📷 Foto da vela).' });
  else if (r.miss > 0.05 || r.reg < 0.45) out.push({ lvl: 'warning', t: '〰️ Marcha lenta um pouco irregular', d: 'Pequenas falhas: filtro de ar sujo, vela no fim da vida, entrada de ar falsa ou regulagem de válvulas.' });
  else out.push({ lvl: 'ok', t: '✅ Explosões regulares', d: 'Não foram percebidas falhas de queima.' });
  if (r.tick > 2.6 && r.hf > 0.18 && !r.tone) out.push({ lvl: 'warning', t: '🔧 Possível ruído metálico (tec-tec)', d: 'Estalos agudos regulares: folga de válvula, corrente de comando ou tensor. Confira o nível do óleo; se o barulho for forte e grave ("toc"), não rode.' });
  if (r.tone) out.push({ lvl: 'warning', t: `🎵 Chiado/assobio em ~${fmtKm(r.tone.f)} Hz`, d: p.type === 'scooter' ? 'Tom agudo contínuo: correia do CVT, rolamento ou escapamento com vazamento (assobio na junta).' : 'Tom agudo contínuo: escapamento vazando na junta do cabeçote, rolamento, ou corrente seca/esticada demais (se a roda estiver girando).' });
  return out;
}

const sosRec = { on: false, stream: null, ctx: null, node: null, src: null, buf: [], n: 0, sr: 44100, timer: null, result: null, err: null };
const SOS_REC_SEC = 6;
async function startEngineListen() {
  if (sosRec.on) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { sosRec.err = 'Este aparelho não permite usar o microfone aqui.'; renderSos(); return; }
  sosRec.err = null; sosRec.result = null;
  const AC = window.AudioContext || window.webkitAudioContext;
  try { sosRec.ctx = new AC(); } catch (e) { sosRec.err = 'Este aparelho não permite analisar áudio aqui.'; renderSos(); return; } // criado no toque (política de áudio)
  try {
    sosRec.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    sosRec.err = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? '🎙️ Permita o uso do microfone para o app ouvir o motor.' : '🎙️ Não foi possível usar o microfone.';
    try { sosRec.ctx.close(); } catch (x) {}
    sosRec.ctx = null;
    renderSos(); return;
  }
  try { await sosRec.ctx.resume(); } catch (e) {}
  sosRec.sr = sosRec.ctx.sampleRate;
  sosRec.src = sosRec.ctx.createMediaStreamSource(sosRec.stream);
  sosRec.node = sosRec.ctx.createScriptProcessor(4096, 1, 1);
  sosRec.buf = []; sosRec.n = 0; sosRec.on = true;
  const need = Math.round(sosRec.sr * SOS_REC_SEC);
  sosRec.node.onaudioprocess = ev => {
    if (!sosRec.on) return;
    const d = ev.inputBuffer.getChannelData(0);
    sosRec.buf.push(new Float32Array(d)); sosRec.n += d.length;
    let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * d[i];
    const lvl = Math.min(1, Math.sqrt(s / (d.length / 4)) * 6);
    const bar = $('sosLevel'), left = $('sosLeft');
    if (bar) bar.style.width = Math.round(lvl * 100) + '%';
    if (left) left.textContent = Math.max(0, Math.ceil((need - sosRec.n) / sosRec.sr)) + ' s';
    if (sosRec.n >= need) finishEngineListen();
  };
  sosRec.src.connect(sosRec.node);
  sosRec.node.connect(sosRec.ctx.destination);
  sosRec.timer = setTimeout(finishEngineListen, (SOS_REC_SEC + 4) * 1000);
  renderSos();
}
function stopEngineAudio() {
  sosRec.on = false;
  clearTimeout(sosRec.timer);
  try { sosRec.node && sosRec.node.disconnect(); sosRec.src && sosRec.src.disconnect(); } catch (e) {}
  try { sosRec.stream && sosRec.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
  try { sosRec.ctx && sosRec.ctx.close(); } catch (e) {}
  sosRec.stream = sosRec.ctx = sosRec.node = sosRec.src = null;
}
function finishEngineListen() {
  if (!sosRec.on) return;
  stopEngineAudio();
  const x = new Float32Array(sosRec.n);
  let o = 0; sosRec.buf.forEach(b => { x.set(b, o); o += b.length; });
  sosRec.buf = [];
  if (x.length < sosRec.sr * 2) { sosRec.result = null; sosRec.err = '🎙️ O microfone não enviou som. Tente de novo (feche outros apps que usam o microfone).'; renderSos(); return; }
  const skip = Math.round(sosRec.sr * 0.3); // descarta o começo (toque na tela)
  try { sosRec.result = analyzeEngine(x.subarray(Math.min(skip, x.length)), sosRec.sr, engineCyl()); }
  catch (e) { sosRec.result = null; sosRec.err = 'Não foi possível analisar o som.'; }
  vibrate(60);
  renderSos();
}

/* ---------- diagnóstico por foto (comparação guiada + amostra de cor da vela) ---------- */
const PHOTO_KINDS = {
  vela: { icon: '🕯️', title: 'Vela de ignição', how: 'Com o motor frio, tire a vela (chave de vela) e fotografe a ponta (eletrodo e a porcelana em volta). Depois toque na foto em cima da porcelana da ponta.',
    opts: [
      { id: 'ok', sw: '#b08a5a', t: 'Marrom claro / cinza claro', d: '✅ Motor saudável: mistura e temperatura certas. Se o eletrodo estiver arredondado/gasto, troque pela mesma vela do manual.' },
      { id: 'preta', sw: '#26221f', t: 'Preta e seca (fuligem)', d: '⚠️ Mistura rica: filtro de ar sujo, afogador usado demais, carburador desregulado ou bico injetor pingando. Limpe/troque a vela, confira o filtro de ar. Muito tempo em marcha lenta também carboniza.' },
      { id: 'oleo', sw: '#3a2f1c', t: 'Preta e molhada de óleo (brilhante)', d: '⚠️ Óleo passando para a câmara: anéis, cilindro ou retentores de válvula gastos (ou óleo acima do nível). Confira o nível; o conserto é na retífica/oficina. Vela limpa ajuda a chegar.' },
      { id: 'molhada', sw: '#59544a', t: 'Molhada de gasolina (cheiro forte)', d: '💧 Moto afogou: seque a vela, dê partida sem ela para expulsar o excesso e recoloque (veja "Moto afogou").' },
      { id: 'branca', sw: '#e9e6df', t: 'Branca / cinza muito claro, com pontinhos', d: '🔥 Mistura pobre ou superaquecimento: entrada de ar falsa, combustível chegando pouco (filtro, bomba, carburador), vela de grau térmico errado. Pode furar pistão: resolva logo.' },
      { id: 'laranja', sw: '#c4652e', t: 'Avermelhada / alaranjada', d: 'ℹ️ Depósito de aditivos da gasolina. Normal na maioria das vezes; troque a vela se a moto falhar.' }
    ] },
  fumaca: { icon: '💨', title: 'Fumaça do escapamento', how: 'Fotografe a fumaça na saída do escapamento contra um fundo escuro, com o motor quente e dando uma acelerada.',
    opts: [
      { id: 'vapor', sw: '#f4f6f8', t: 'Branca fina, só com motor frio', d: '✅ Vapor d\'água da condensação. Normal: some quando o motor esquenta.' },
      { id: 'azul', sw: '#8ea3c2', t: 'Azulada, cheiro de óleo queimado', d: '⚠️ Queimando óleo: anéis/cilindro ou retentores de válvula. Confira o nível do óleo em toda parada e complete. Dá para rodar monitorando, mas o motor precisa de revisão.' },
      { id: 'preta', sw: '#2b2b2b', t: 'Preta, cheiro de gasolina', d: '⚠️ Mistura rica: afogador ligado, filtro de ar entupido, carburador/bico. Gasta mais combustível e carboniza a vela.' },
      { id: 'branca', sw: '#dfe3e6', t: 'Branca grossa e constante (cheiro adocicado)', d: '🛑 Moto com radiador: pode ser líquido de arrefecimento queimando (junta do cabeçote). Confira o reservatório e a temperatura; não force o motor.' }
    ] },
  pneu: { icon: '🛞', title: 'Pneu', how: 'Fotografe a banda de rodagem de frente, mostrando os sulcos e o indicador de desgaste (TWI, marcado com um triângulo na lateral).',
    opts: [
      { id: 'ok', sw: '#3c3c3c', t: 'Sulcos fundos e por igual', d: '✅ Pneu em bom estado. Mantenha a calibragem a frio toda semana.' },
      { id: 'twi', sw: '#555', t: 'Sulco no nível do TWI (ressaltos)', d: '🛑 Chegou ao limite legal (1,6 mm): troque. Na chuva o pneu aquaplana fácil.' },
      { id: 'centro', sw: '#6b6b6b', t: 'Gasto só no meio', d: '⚠️ Rodando com pressão alta demais ou muito em linha reta/estrada. Calibre conforme a etiqueta.' },
      { id: 'lados', sw: '#6b6b6b', t: 'Gasto nas laterais / "serrilhado"', d: '⚠️ Pressão baixa, amortecedor cansado ou desalinhamento. Calibre e verifique a suspensão.' },
      { id: 'corte', sw: '#8a3b2f', t: 'Corte, bolha ou ressecado (rachaduras)', d: '🛑 Estrutura comprometida: troque o pneu. Bolha pode estourar.' }
    ] },
  bateria: { icon: '🔋', title: 'Bateria e terminais', how: 'Fotografe os polos da bateria (+ e −) com os cabos.',
    opts: [
      { id: 'ok', sw: '#a7a9ac', t: 'Terminais limpos e firmes', d: '✅ Ok. Se a moto mesmo assim não pega, a bateria pode estar descarregada ou no fim da vida (2–3 anos).' },
      { id: 'zinabre', sw: '#d7e4c8', t: 'Pó branco/esverdeado (zinabre)', d: '⚠️ Oxidação causa mau contato e a partida falha. Solte (primeiro o −), escove/raspe, lave com água + bicarbonato, seque e aperte (primeiro o +).' },
      { id: 'inchada', sw: '#4a4a4a', t: 'Bateria estufada / vazando', d: '🛑 Bateria danificada (às vezes por retificador com tensão alta). Troque a bateria e teste o sistema de carga.' }
    ] },
  corrente: { icon: '⛓️', title: 'Corrente, coroa e pinhão', how: 'Fotografe a coroa (engrenagem da roda) de lado, mostrando os dentes, e um trecho da corrente.',
    opts: [
      { id: 'ok', sw: '#7b7d80', t: 'Dentes simétricos, corrente lubrificada', d: '✅ Kit ok. Lubrifique a cada ~500 km ou depois de chuva e mantenha 20–30 mm de folga.' },
      { id: 'gancho', sw: '#6d5b4b', t: 'Dentes pontudos / em forma de gancho', d: '🛑 Kit gasto: troque coroa, pinhão e corrente juntos. Corrente pode sair ou quebrar.' },
      { id: 'ferrugem', sw: '#9a4f25', t: 'Corrente enferrujada / elos duros', d: '⚠️ Limpe e lubrifique. Elos travados (que não dobram) indicam corrente no fim.' }
    ] },
  oleo: { icon: '🛢️', title: 'Óleo do motor (visor ou vareta)', how: 'Com a moto em pé, no plano, motor desligado há 2–3 min, fotografe o visor do óleo ou a vareta.',
    opts: [
      { id: 'ok', sw: '#c99a3b', t: 'Âmbar/dourado, entre o mínimo e o máximo', d: '✅ Óleo bom e no nível.' },
      { id: 'preto', sw: '#1d1a16', t: 'Preto / escuro', d: '⚠️ Óleo velho (ou já passou do prazo). Programe a troca.' },
      { id: 'leitoso', sw: '#c9b9a0', t: 'Cor de café com leite', d: '🛑 Água/líquido no óleo (alagamento ou junta do cabeçote). Não rode: troque o óleo e investigue.' },
      { id: 'baixo', sw: '#e8e2d6', t: 'Abaixo do mínimo', d: '⚠️ Complete com óleo da especificação (JASO MA). Motor consumindo óleo: veja vazamentos e fumaça azul.' }
    ] }
};
let sosPhoto = { kind: 'vela', url: null, pick: null, sample: null, guess: null };
function sosPhotoKind(k) { if (sosPhoto.url) URL.revokeObjectURL(sosPhoto.url); sosPhoto = { kind: k, url: null, pick: null, sample: null, guess: null }; renderSos(); }
function sosPhotoFile(input) {
  const f = input.files && input.files[0];
  input.value = '';
  if (!f) return;
  if (sosPhoto.url) URL.revokeObjectURL(sosPhoto.url);
  sosPhoto.url = URL.createObjectURL(f);
  sosPhoto.pick = null; sosPhoto.sample = null; sosPhoto.guess = null;
  renderSos();
}
function sosPhotoPick(id) { sosPhoto.pick = id; renderSos(); const el = $('sosPhotoResult'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
/* Classifica a cor amostrada da vela (estimativa) */
function classifyPlug(r, g, b) {
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) { const R = r / 255, G = g / 255, B = b / 255; h = mx === R ? 60 * (((G - B) / d) % 6) : mx === G ? 60 * ((B - R) / d + 2) : 60 * ((R - G) / d + 4); if (h < 0) h += 360; }
  if (l < 0.2) return 'preta';
  if (l > 0.78 && s < 0.25) return 'branca';
  if (s > 0.45 && h >= 5 && h < 30 && l < 0.65) return 'laranja';
  if (l < 0.32) return 'preta';
  return 'ok';
}
function sosPhotoSample(ev) {
  const img = ev.currentTarget;
  if (!img.naturalWidth) return;
  const rect = img.getBoundingClientRect();
  const fx = (ev.clientX - rect.left) / rect.width, fy = (ev.clientY - rect.top) / rect.height;
  const c = document.createElement('canvas'), S = 24;
  c.width = S; c.height = S;
  const cx = c.getContext('2d');
  const sx = Math.max(0, fx * img.naturalWidth - img.naturalWidth * 0.02), sy = Math.max(0, fy * img.naturalHeight - img.naturalWidth * 0.02);
  cx.drawImage(img, sx, sy, img.naturalWidth * 0.04, img.naturalWidth * 0.04, 0, 0, S, S);
  const d = cx.getImageData(0, 0, S, S).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const k = d.length / 4;
  sosPhoto.sample = { r: Math.round(r / k), g: Math.round(g / k), b: Math.round(b / k), x: fx, y: fy };
  sosPhoto.guess = classifyPlug(sosPhoto.sample.r, sosPhoto.sample.g, sosPhoto.sample.b);
  sosPhoto.pick = sosPhoto.guess;
  renderSos();
}

/* ---------- tela ---------- */
let sosTab = 'socorro', sosQuery = '', sosCat = '';
function setSosTab(t) { if (sosRec.on && t !== 'som') stopEngineAudio(); sosTab = t; renderSos(); const m = document.querySelector('.app-main'); if (m) m.scrollTop = 0; }
function sosTreeGo(to, label) {
  if (to === 'start') { sosTreeAt = 'start'; sosTreePath = []; }
  else { sosTreePath.push(label); sosTreeAt = to; }
  renderSos();
}
function sosProblemHtml(x, open) {
  const li = a => a.map(s => `<li>${s}</li>`).join('');
  return `<details class="sos-item" id="sos-${x.id}"${open ? ' open' : ''}>
    <summary><span class="sos-ic">${x.icon}</span><span>${x.title}</span></summary>
    <div class="sos-body">
      ${x.why ? `<p>${x.why}</p>` : ''}
      ${x.steps.length ? `<h5>🔍 Confira agora</h5><ol>${li(x.steps)}</ol>` : ''}
      ${x.go.length ? `<h5>🏍️ Para sair do prego</h5><ul>${li(x.go)}</ul>` : ''}
      ${x.dont.length ? `<h5>🚫 Não faça</h5><ul class="sos-dont">${li(x.dont)}</ul>` : ''}
      ${x.shop ? `<p class="hint"><b>Na oficina:</b> ${x.shop}</p>` : ''}
    </div></details>`;
}
function renderSos() {
  const el = $('sosBody');
  if (!el) return;
  if (typeof isCar === 'function' && isCar()) { renderSosCar(el); return; }
  const p = motoProfile(), probs = sosProblems(p), fs = fuelSys(p);
  const tabs = [['socorro', '🆘 Socorro'], ['som', '🎧 Som'], ['foto', '📷 Foto'], ['guia', '📚 Problemas']];
  let html = `<div class="sos-tabs">${tabs.map(([k, t]) => `<button type="button" class="${sosTab === k ? 'active' : ''}" onclick="setSosTab('${k}')">${t}</button>`).join('')}</div>`;
  if (sosTab === 'socorro') {
    const node = SOS_TREE[sosTreeAt];
    let tree;
    if (sosTreeAt === '!ok') tree = `<p>✅ Ótimo! Essas travas de segurança enganam muita gente.</p>`;
    else if (sosTreeAt.startsWith('=')) {
      const x = probs.find(o => o.id === sosTreeAt.slice(1));
      tree = x ? `<p class="hint">Provável causa:</p>${sosProblemHtml(x, true)}` : '';
    } else tree = `<p class="sos-q">${node.q}</p><div class="sos-ans">${node.a.map(([t, to]) => `<button type="button" class="btn btn-secondary" onclick="sosTreeGo('${to}', ${escapeHtml(JSON.stringify(t))})">${t}</button>`).join('')}</div>`;
    html += `
      <div class="card sos-hero">
        <h3>🆘 Socorro na estrada</h3>
        <p>Primeiro: fique em segurança. Tire a moto da pista, ligue o pisca-alerta e fique fora da faixa.</p>
        <div class="sos-grid">
          <button type="button" onclick="sosShareLocation()">📍<span>Enviar minha localização</span></button>
          <button type="button" onclick="sosNearby('oficina de moto')">🔧<span>Oficina de moto perto</span></button>
          <button type="button" onclick="sosNearby('borracharia')">🛞<span>Borracharia perto</span></button>
          <button type="button" onclick="sosNearby('posto de gasolina')">⛽<span>Posto perto</span></button>
          <button type="button" onclick="sosNearby('auto elétrica moto')">⚡<span>Auto-elétrica perto</span></button>
          <button type="button" onclick="sosNearby('guincho moto')">🚚<span>Guincho</span></button>
        </div>
        <div class="sos-calls">
          <button type="button" onclick="sosCall('193')"><b>193</b>Bombeiros</button>
          <button type="button" onclick="sosCall('192')"><b>192</b>SAMU</button>
          <button type="button" onclick="sosCall('191')"><b>191</b>PRF</button>
          <button type="button" onclick="sosCall('190')"><b>190</b>Polícia</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">🧑‍🔧 A moto não pega?</h3>${sosTreeAt !== 'start' ? `<button class="btn btn-sm btn-ghost" onclick="sosTreeGo('start')">↺ Recomeçar</button>` : ''}</div>
        ${sosTreePath.length ? `<p class="sos-path">${sosTreePath.map(escapeHtml).join(' › ')}</p>` : ''}
        ${tree}
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">🔎 O que está acontecendo?</h3></div>
        <div class="sos-quick">${probs.slice(0).map(x => `<button type="button" onclick="sosOpen('${x.id}')">${x.icon} ${x.title.replace(/\s*\(.*\)$/, '')}</button>`).join('')}</div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">🧠 Conceitos rápidos</h3></div>
        <ul class="ex-tips">
          <li><b>Motor precisa de 4 coisas:</b> combustível, ar, faísca e compressão. Se não pega, descubra qual está faltando.</li>
          <li><b>Bateria (12 V):</b> 12,6 V parada = cheia; 12,2 V = metade; abaixo de 12 V = descarregada. Ligada e acelerada: 13,5–14,5 V.</li>
          <li><b>Fusível</b> protege o circuito. Queimou de novo na hora = curto: procure o fio encostando no quadro.</li>
          <li><b>Massa</b> é o negativo (−) ligado ao quadro e ao motor. Mau contato de massa causa falhas "fantasmas".</li>
          <li><b>${fs === 'inj' ? 'Injeção eletrônica' : fs === 'carb' ? 'Carburador' : 'Carburador × injeção'}:</b> ${fs === 'inj' ? 'a bomba e a central dependem da bateria; não acelere ao dar partida.' : fs === 'carb' ? 'tem torneira com reserva (RES) e afogador para o motor frio.' : 'carburada tem torneira com reserva e afogador; injetada tem bomba elétrica (escute o "zzzz" ao ligar a chave) e não precisa acelerar na partida.'}</li>
          <li><b>Travas da partida:</b> botão RUN/OFF, descanso lateral, neutro/embreagem (e freio no scooter).</li>
          <li><b>Calço hidráulico:</b> água dentro do cilindro trava o motor. Moto que entrou em alagamento: tire a vela antes de tentar ligar.</li>
          <li><b>Motor a ar</b> esquenta parado no trânsito: em congestionamento longo, desligue de vez em quando.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">🧰 Kit para não ficar no prego</h3></div>
        <ul class="ex-tips">
          <li>Chave de vela + <b>vela reserva</b>, alicate, chaves de boca (8, 10, 12, 14, 17) e chave Phillips/fenda.</li>
          <li><b>Fusíveis reserva</b>, fita isolante e abraçadeiras (enforca-gato).</li>
          <li>${p.type === 'scooter' || /tubeless/i.test(p.model) ? 'Kit de reparo de pneu sem câmara (macarrão) + bomba ou CO₂' : 'Spray selante / kit de reparo de pneu + bomba portátil'}.</li>
          ${p.type === 'scooter' ? '' : '<li><b>Elo de emenda</b> da corrente e um <b>cabo de embreagem</b> reserva.</li>'}
          <li>Lanterna, luvas, power bank e o telefone da assistência 24 h do seguro.</li>
          <li>Em viagem longa: 1 L de óleo do motor e uma lâmpada de farol.</li>
        </ul>
      </div>`;
  } else if (sosTab === 'som') {
    const r = sosRec.result, verd = r ? engineVerdict(r, p) : null, [lo, hi] = idleRange(p);
    html += `
      <div class="card">
        <div class="card-header"><h3 class="card-title">🎧 Ouvir o motor</h3></div>
        <ol class="sos-how">
          <li>Motor <b>quente</b>, em <b>marcha lenta</b> (neutro, sem acelerar).</li>
          <li>Celular a uns <b>30–50 cm</b> do motor ou da saída do escapamento, longe do vento.</li>
          <li>Toque em gravar e espere ${SOS_REC_SEC} segundos.</li>
        </ol>
        ${sosRec.on ? `<div class="sos-rec"><span class="rec-dot"></span> Ouvindo... <b id="sosLeft">${SOS_REC_SEC} s</b></div><div class="sos-level"><div id="sosLevel"></div></div>
          <button type="button" class="btn btn-secondary btn-block" onclick="stopEngineAudio();renderSos()">Cancelar</button>`
        : `<button type="button" class="btn btn-primary btn-block btn-lg" id="sosListenBtn" onclick="startEngineListen()">🎙️ ${r ? 'Gravar de novo' : 'Gravar o som do motor'}</button>`}
        ${sosRec.err ? `<p class="sos-err">${sosRec.err}</p>` : ''}
        <p class="hint" style="margin:var(--sp-2) 0 0">O som é analisado no próprio celular e não é salvo nem enviado. Marcha lenta normal desta moto: ~${fmtKm(lo)}–${fmtKm(hi)} rpm${engineCyl(p) > 1 ? ` (${engineCyl(p)} cilindros)` : ''}.</p>
      </div>
      ${verd ? `<div class="card" id="sosSoundResult">
        <div class="card-header"><h3 class="card-title">🧑‍🔧 O que o som diz</h3></div>
        ${verd.map(v => `<div class="ex-item ex-${v.lvl === 'ok' ? 'ok' : v.lvl === 'danger' ? 'danger' : v.lvl === 'warning' ? 'warning' : 'none'}"><div class="ex-item-top"><b>${v.t}</b></div><div class="ex-item-tip">${v.d}</div></div>`).join('')}
        ${r.ok ? `<div class="st-grid" style="margin-top:var(--sp-3)">
          <div><span>Rotação</span><b>${r.reg >= 0.25 ? '~' + fmtKm(r.rpm) + ' rpm' : '—'}</b></div>
          <div><span>Regularidade</span><b>${Math.round(r.reg * 100)}%</b></div>
          <div><span>Falhas</span><b>${Math.round(r.miss * 100)}%</b></div>
          <div><span>Volume</span><b>${r.db} dB</b></div>
        </div>` : ''}
        <p class="hint" style="margin:var(--sp-2) 0 0">Análise aproximada pelo microfone: ajuda a orientar, não substitui o mecânico. Ruído de trânsito e vento atrapalham.</p>
      </div>` : ''}
      <div class="card">
        <div class="card-header"><h3 class="card-title">🔊 Compare o barulho</h3></div>
        ${sosProblemHtml(probs.find(x => x.id === 'barulho'), true)}
      </div>`;
  } else if (sosTab === 'foto') {
    const k = PHOTO_KINDS[sosPhoto.kind], pick = k.opts.find(o => o.id === sosPhoto.pick);
    html += `
      <div class="card">
        <div class="sos-chips">${Object.entries(PHOTO_KINDS).map(([id, o]) => `<button type="button" class="${sosPhoto.kind === id ? 'active' : ''}" onclick="sosPhotoKind('${id}')">${o.icon} ${o.title}</button>`).join('')}</div>
        <p style="margin:var(--sp-3) 0">${k.how}</p>
        <div class="form-row">
          <label class="btn btn-primary">📷 Tirar foto<input type="file" accept="image/*" capture="environment" class="hidden" onchange="sosPhotoFile(this)"></label>
          <label class="btn btn-secondary">🖼️ Da galeria<input type="file" accept="image/*" class="hidden" id="sosPhotoInput" onchange="sosPhotoFile(this)"></label>
        </div>
        ${sosPhoto.url ? `<div class="sos-photo"><img src="${sosPhoto.url}" alt="Sua foto" ${sosPhoto.kind === 'vela' ? 'onclick="sosPhotoSample(event)"' : ''}>${sosPhoto.sample ? `<span class="sos-dot" style="left:${(sosPhoto.sample.x * 100).toFixed(1)}%;top:${(sosPhoto.sample.y * 100).toFixed(1)}%;background:rgb(${sosPhoto.sample.r},${sosPhoto.sample.g},${sosPhoto.sample.b})"></span>` : ''}</div>
          ${sosPhoto.kind === 'vela' ? `<p class="hint">${sosPhoto.sample ? `Cor amostrada <span class="sos-sw" style="background:rgb(${sosPhoto.sample.r},${sosPhoto.sample.g},${sosPhoto.sample.b})"></span> → parece <b>${escapeHtml(k.opts.find(o => o.id === sosPhoto.guess).t.toLowerCase())}</b>. Confira com os exemplos abaixo (luz e câmera mudam a cor).` : '👆 Toque na foto em cima da porcelana/ponta da vela para o app estimar a cor.'}</p>` : ''}` : ''}
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">${sosPhoto.url ? 'Com qual se parece?' : 'Como está?'}</h3></div>
        <div class="sos-opts">${k.opts.map(o => `<button type="button" class="${sosPhoto.pick === o.id ? 'active' : ''}${sosPhoto.guess === o.id ? ' guess' : ''}" onclick="sosPhotoPick('${o.id}')"><span class="sos-sw" style="background:${o.sw}"></span><span>${o.t}</span></button>`).join('')}</div>
        ${pick ? `<div class="sos-result" id="sosPhotoResult"><b>${escapeHtml(pick.t)}</b><p>${pick.d}</p></div>` : ''}
        <p class="hint" style="margin:var(--sp-2) 0 0">A foto fica só no celular. ${sosPhoto.url ? '' : 'Mesmo sem foto, escolha o que você está vendo para ver a dica.'}</p>
      </div>`;
  } else {
    const q = sosQuery.trim().toLowerCase();
    const list = probs.filter(x => (!sosCat || x.cat === sosCat) && (!q || (x.title + ' ' + x.why + ' ' + x.steps.join(' ')).toLowerCase().includes(q)));
    html += `
      <div class="card">
        <input type="search" class="form-control" id="sosSearch" placeholder="🔎 Ex.: bateria, fumaça, corrente, pneu..." value="${escapeHtml(sosQuery)}" oninput="sosQuery=this.value;renderSosList()">
        <div class="sos-chips" style="margin-top:var(--sp-2)"><button type="button" class="${!sosCat ? 'active' : ''}" onclick="sosCat='';renderSos()">Todos</button>${Object.entries(SOS_CATS).map(([k, t]) => `<button type="button" class="${sosCat === k ? 'active' : ''}" onclick="sosCat='${k}';renderSos()">${t}</button>`).join('')}</div>
      </div>
      <div class="card" id="sosList">${list.map(x => sosProblemHtml(x, false)).join('') || '<p class="hint" style="margin:0">Nada encontrado. Tente outra palavra.</p>'}</div>
      <p class="hint">Dicas de referência para ${escapeHtml(p.model)} (${p.cc} cc, ${MOTO_TYPES[p.type].toLowerCase()}${fs ? ', ' + (fs === 'inj' ? 'injeção' : 'carburador') : ''}). Na dúvida, não arrisque: chame ajuda.</p>`;
  }
  el.innerHTML = html;
}
function renderSosList() {
  const el = $('sosList');
  if (!el) return;
  const q = sosQuery.trim().toLowerCase();
  const list = sosProblems().filter(x => (!sosCat || x.cat === sosCat) && (!q || (x.title + ' ' + x.why + ' ' + x.steps.join(' ')).toLowerCase().includes(q)));
  el.innerHTML = list.map(x => sosProblemHtml(x, list.length === 1)).join('') || '<p class="hint" style="margin:0">Nada encontrado. Tente outra palavra.</p>';
}
function sosOpen(id) {
  sosTab = 'guia'; sosQuery = ''; sosCat = '';
  renderSos();
  const d = $('sos-' + id);
  if (d) { d.open = true; setTimeout(() => d.scrollIntoView && d.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50); }
}
function openSos(tab) { if (tab) sosTab = tab; navigateTo('sos'); }

/* Socorro para carro: atalhos e telefones são os mesmos; diagnóstico por som e foto e o guia são de moto */
const SOS_CAR_TIPS = [
  ['🔺', 'Parou na pista', 'Ligue o pisca-alerta, tire o carro da faixa se puder e coloque o triângulo a pelo menos 30 m atrás (mais longe em curva e rodovia). Espere fora do carro, atrás da defensa.'],
  ['🔋', 'Bateria descarregada (chupeta)', 'Com os dois carros desligados: cabo vermelho no + da bateria boa e no + da descarregada; cabo preto no − da boa e num ponto de metal sem pintura do motor do carro parado (longe da bateria). Ligue o carro bom, espere uns minutos e dê a partida no outro. Tire os cabos na ordem inversa.'],
  ['🛞', 'Pneu furado', 'Em lugar plano e seguro, com freio de mão e marcha engatada: afrouxe os parafusos com a roda no chão, levante com o macaco no ponto indicado (veja o manual), troque e aperte em cruz. Confira a pressão do estepe; estepe fino ("temporário") tem limite de 80 km/h.'],
  ['🌡️', 'Esquentou (ponteiro no vermelho)', 'Pare e desligue. NÃO abra a tampa do radiador nem do reservatório com o motor quente: espere esfriar (uns 30 minutos). Rodar superaquecido pode empenar o cabeçote.'],
  ['🛢️', 'Luz do óleo acesa', 'Pare assim que for seguro e desligue o motor. Confira a vareta com o motor desligado há alguns minutos. Sem óleo, não ligue de novo: chame o guincho.'],
  ['⛽', 'Pane seca', 'Em carro com injeção, não fique dando partida sem combustível. Com galão, coloque ao menos 5 litros e dê algumas voltas na chave (sem dar partida) para a bomba encher a linha.'],
  ['🔑', 'Não liga e não faz nada', 'Confira se está em ponto morto (manual: embreagem pisada) ou em P (automático), se as luzes do painel acendem e os terminais da bateria. Chave presencial: aproxime a chave do botão de partida (a bateria da chave pode estar fraca).'],
  ['💧', 'Alagamento', 'Não tente atravessar água acima do meio da roda. Se o carro morreu na água, não dê partida de novo: pode entrar água no motor (calço hidráulico).']
];
function renderSosCar(el) {
  el.innerHTML = `
    <div class="card sos-hero">
      <h3>🆘 Socorro na estrada</h3>
      <p>Primeiro: fique em segurança. Pisca-alerta, triângulo e todos fora do carro, longe da pista.</p>
      <div class="sos-grid">
        <button type="button" onclick="sosShareLocation()">📍<span>Enviar minha localização</span></button>
        <button type="button" onclick="sosNearby('oficina mecânica')">🔧<span>Oficina mecânica perto</span></button>
        <button type="button" onclick="sosNearby('borracharia')">🛞<span>Borracharia perto</span></button>
        <button type="button" onclick="sosNearby('posto de gasolina')">⛽<span>Posto perto</span></button>
        <button type="button" onclick="sosNearby('auto elétrica')">⚡<span>Auto-elétrica perto</span></button>
        <button type="button" onclick="sosNearby('guincho')">🚚<span>Guincho</span></button>
      </div>
      <div class="sos-calls">
        <button type="button" onclick="sosCall('193')"><b>193</b>Bombeiros</button>
        <button type="button" onclick="sosCall('192')"><b>192</b>SAMU</button>
        <button type="button" onclick="sosCall('191')"><b>191</b>PRF</button>
        <button type="button" onclick="sosCall('190')"><b>190</b>Polícia</button>
      </div>
      <p class="hint" style="margin:var(--sp-2) 0 0">Tem seguro ou assistência 24 h? O telefone está no cartão ou no app da seguradora: o guincho costuma estar incluso.</p>
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">🚗 Para sair do prego</h3></div>
      ${SOS_CAR_TIPS.map(([i, t, d]) => `<details class="sos-car"><summary>${i} <b>${t}</b></summary><p>${d}</p></details>`).join('')}
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">🧰 Kit que fica no carro</h3></div>
      <ul class="ex-tips">
        <li>Estepe calibrado, macaco, chave de roda e triângulo (obrigatórios).</li>
        <li>Cabos de chupeta, lanterna, luvas e um galão vazio próprio para combustível.</li>
        <li>Telefone da assistência 24 h anotado e documento do carro (CRLV digital no celular).</li>
      </ul>
      <p class="hint" style="margin:var(--sp-2) 0 0">O diagnóstico pelo som do motor, pela foto e o guia de problemas são feitos para motos. Para reparos simples do carro, veja o <a href="#" onclick="navigateTo('repairs');return false">Manual de reparos</a>.</p>
    </div>`;
}
