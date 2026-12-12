/* =====================================================
   LOJAS DE PEÇAS e MANUAL DE PEQUENOS REPAROS
   Lojas: só as grandes, com proteção ao comprador, mais as que o motociclista salvar.
   Reputação de loja muda com o tempo: o app leva à consulta no Reclame Aqui em vez
   de "garantir" lojas pequenas. Manual: guias gerais; os valores exatos do modelo
   (folgas, torque, pressão) estão no manual do proprietário.
   ===================================================== */

/* ---------- busca de peças ---------- */
const uenc = encodeURIComponent;
const SHOP_SEARCH = [
  { id: 'ml', name: 'Mercado Livre', icon: '🟡', url: q => 'https://lista.mercadolivre.com.br/' + q.trim().toLowerCase().split(/\s+/).map(uenc).join('-') },
  { id: 'amazon', name: 'Amazon', icon: '📦', url: q => 'https://www.amazon.com.br/s?k=' + uenc(q) },
  { id: 'magalu', name: 'Magalu', icon: '🔵', url: q => 'https://www.magazineluiza.com.br/busca/' + uenc(q).replace(/%20/g, '+') + '/' },
  { id: 'shopping', name: 'Comparar preços', icon: '🔎', url: q => 'https://www.google.com/search?tbm=shop&q=' + uenc(q) }
];
const SHOP_BIG = [
  { name: 'Mercado Livre', url: 'https://www.mercadolivre.com.br', desc: 'Maior variedade de peças. Prefira lojas oficiais e vendedores com muitas vendas e boa nota; pague pelo próprio site.' },
  { name: 'Amazon Brasil', url: 'https://www.amazon.com.br', desc: 'Entrega e devolução pela própria Amazon. Veja quem é o vendedor e as avaliações do produto.' },
  { name: 'Magazine Luiza', url: 'https://www.magazineluiza.com.br', desc: 'Tem peças, acessórios e ferramentas, de vários vendedores parceiros: confira o vendedor.' },
  { name: 'Loja do Mecânico', url: 'https://www.lojadomecanico.com.br', desc: 'Ferramentas para fazer os reparos em casa (chaves, torquímetro, cavalete).' }
];
const BRAND_SITES = {
  honda: { name: 'Honda Motos', url: 'https://www.honda.com.br/motos' },
  yamaha: { name: 'Yamaha Motor do Brasil', url: 'https://www.yamaha-motor.com.br' }
};
let shopQuery = '', shopWithModel = true;

function shopFullQuery(q) {
  const p = motoProfile(), model = APP.settings.model ? p.model : '';
  q = (q || '').trim();
  return shopWithModel && model && !q.toLowerCase().includes(model.toLowerCase()) ? `${q} ${model}`.trim() : q;
}
function shopSearch(id) {
  const q = shopFullQuery($('shopQuery') ? $('shopQuery').value : shopQuery);
  if (!q) { showToast('Digite a peça que você procura', 'warning'); if ($('shopQuery')) $('shopQuery').focus(); return; }
  const s = SHOP_SEARCH.find(x => x.id === id);
  if (s) openExternal(s.url(q));
}
function shopVideos() {
  const q = $('shopQuery') ? $('shopQuery').value.trim() : '';
  openExternal('https://www.youtube.com/results?search_query=' + uenc(('como trocar ' + (q || 'peça') + ' ' + (APP.settings.model || vehInfo().noun)).trim()));
}
function shopDealer() {
  const p = motoProfile(), brand = p.brand ? p.brand[0].toUpperCase() + p.brand.slice(1) : '';
  openExternal('https://www.google.com/maps/search/' + uenc(`concessionária ${brand}${isCar() ? '' : ' motos'}`.replace(/\s+/g, ' ')));
}
function shopReputation(name) {
  name = (name || ($('shopRepName') ? $('shopRepName').value : '')).trim();
  if (!name) { showToast('Digite o nome da loja', 'warning'); return; }
  openExternal('https://www.google.com/search?q=' + uenc(`"${name}" reclame aqui`));
}
/* Abre a página de lojas já com a peça digitada (usado pelo manual de reparos) */
function openShopsFor(q) {
  shopQuery = q || '';
  navigateTo('shops');
  setTimeout(() => { const i = $('shopQuery'); if (i) { i.value = shopQuery; } }, 80);
}
function shopSetQuery(v) { shopQuery = v; }
function shopToggleModel(on) { shopWithModel = !!on; }

/* ---------- minhas lojas de confiança ---------- */
function normalizeShopLink(v) {
  v = (v || '').trim();
  if (!v) return '';
  if (/^(https?:)?\/\//i.test(v)) return v.replace(/^\/\//, 'https://');
  if (/^\+?[\d\s().-]+$/.test(v) && v.replace(/\D/g, '').length >= 8) return 'tel:' + v.replace(/[^\d+]/g, '');
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(v)) return 'https://' + v;
  return '';
}
function addShop(e) {
  e.preventDefault();
  const name = $('shopName').value.trim(), raw = $('shopLink').value.trim(), link = normalizeShopLink(raw);
  if (!name) return;
  if (raw && !link) { showToast('Link inválido: use o site (ex.: loja.com.br) ou o telefone', 'warning'); return; }
  APP.shops.push({ id: uid(), name: name.slice(0, 40), link, note: $('shopNote').value.trim().slice(0, 80), date: todayStr() });
  persist();
  e.target.reset();
  renderShops();
  showToast('⭐ Loja salva', 'success');
}
function deleteShop(id) {
  if (!confirm('Tirar esta loja da lista?')) return;
  APP.shops = APP.shops.filter(s => s.id !== id);
  persist();
  renderShops();
}
function openShop(id) {
  const s = APP.shops.find(x => x.id === id);
  if (s && s.link) openExternal(s.link);
}

function renderShops() {
  const el = $('shopsContent');
  if (!el) return;
  const p = motoProfile(), model = APP.settings.model ? p.model : '', brandSite = p.car ? null : BRAND_SITES[p.brand];
  el.innerHTML = `
    <div class="card">
      <div class="card-header"><h3 class="card-title">🔎 Procurar uma peça</h3></div>
      <div class="form-group" style="margin-bottom:var(--sp-2)">
        <input type="search" class="form-control" id="shopQuery" placeholder="Ex.: pastilha de freio dianteira" value="${escapeHtml(shopQuery)}" oninput="shopSetQuery(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();shopSearch('ml')}" enterkeyhint="search">
      </div>
      ${model ? `<label class="shop-model"><input type="checkbox" ${shopWithModel ? 'checked' : ''} onchange="shopToggleModel(this.checked)"><span>Procurar para ${vehInfo().mine} (<b>${escapeHtml(model)}</b>)</span></label>` : `<p class="hint" style="margin:0 0 var(--sp-2)">Dica: informe o modelo ${isCar() ? 'do carro' : 'da moto'} em <a href="#" onclick="navigateTo('settings');return false">Configurações</a> para a busca já sair certa.</p>`}
      <div class="shop-grid">
        ${SHOP_SEARCH.map(s => `<button type="button" class="btn btn-secondary" onclick="shopSearch('${s.id}')">${s.icon} ${s.name}</button>`).join('')}
        <button type="button" class="btn btn-secondary" onclick="shopDealer()">🏍️ Concessionária perto</button>
        <button type="button" class="btn btn-secondary" onclick="shopVideos()">▶️ Vídeo de como trocar</button>
      </div>
      <p class="hint" style="margin:var(--sp-2) 0 0">O <b>código da peça</b> (no manual, no catálogo ou na peça velha) evita comprar a errada. Tire uma foto da peça velha e mostre na loja.</p>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">🛒 Lojas grandes</h3></div>
      <p class="hint" style="margin:0 0 var(--sp-2)">Têm proteção ao comprador quando você paga pelo próprio site.</p>
      ${SHOP_BIG.map(s => `<div class="list-item wrap shop-item">
        <div class="list-item-content"><div class="list-item-title">${s.name}</div><div class="list-item-subtitle">${s.desc}</div></div>
        <div class="shop-acts"><button type="button" class="btn btn-primary" onclick="openExternal('${s.url}')">Abrir</button><button type="button" class="btn btn-ghost" onclick="shopReputation('${s.name}')" title="Reputação no Reclame Aqui">⭐</button></div>
      </div>`).join('')}
      <div class="list-item wrap shop-item">
        <div class="list-item-content"><div class="list-item-title">Peça original (concessionária)</div><div class="list-item-subtitle">Peça genuína com nota e garantia. Ligue antes: nem tudo fica em estoque.${brandSite ? ` Site oficial: ${brandSite.name}.` : ''}</div></div>
        <div class="shop-acts">${brandSite ? `<button type="button" class="btn btn-primary" onclick="openExternal('${brandSite.url}')">Site</button>` : ''}<button type="button" class="btn btn-secondary" onclick="shopDealer()">📍 Perto</button></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">⭐ Minhas lojas de confiança</h3></div>
      ${APP.shops.length ? APP.shops.map(s => `<div class="list-item wrap shop-item">
        <div class="list-item-content"><div class="list-item-title">${escapeHtml(s.name)}</div><div class="list-item-subtitle">${escapeHtml([s.note, s.link.replace(/^tel:/, '📞 ').replace(/^https?:\/\//, '')].filter(Boolean).join(' • '))}</div></div>
        <div class="shop-acts">${s.link ? `<button type="button" class="btn btn-primary" onclick="openShop(${s.id})">${s.link.startsWith('tel:') ? 'Ligar' : 'Abrir'}</button>` : ''}<button type="button" class="btn btn-ghost" onclick="shopReputation(${escapeHtml(JSON.stringify(s.name))})" title="Reputação">⭐</button><button type="button" class="btn btn-ghost" onclick="deleteShop(${s.id})" aria-label="Tirar">🗑️</button></div>
      </div>`).join('') : '<p class="hint" style="margin:0 0 var(--sp-2)">Salve aqui a loja ou a autopeças do bairro em que você confia.</p>'}
      <form onsubmit="addShop(event)" class="shop-form">
        <div class="form-row">
          <div class="form-group"><input type="text" class="form-control" id="shopName" placeholder="Nome da loja" maxlength="40" required></div>
          <div class="form-group"><input type="text" class="form-control" id="shopLink" placeholder="Site ou telefone (opcional)" maxlength="200" inputmode="url"></div>
        </div>
        <div class="form-group"><input type="text" class="form-control" id="shopNote" placeholder="Observação (ex.: preço bom em pneu)" maxlength="80"></div>
        <button type="submit" class="btn btn-secondary btn-block">➕ Salvar loja</button>
      </form>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">🔍 Essa loja é confiável?</h3></div>
      <div class="input-row"><input type="text" class="form-control" id="shopRepName" placeholder="Nome da loja ou do site" maxlength="60" onkeydown="if(event.key==='Enter'){event.preventDefault();shopReputation()}"><button type="button" class="btn btn-primary" onclick="shopReputation()">Ver</button></div>
      <p class="hint" style="margin:var(--sp-2) 0 0">Abre a reputação no Reclame Aqui: veja a nota, o índice de solução e as reclamações recentes.</p>
    </div>

    <div class="card">
      <div class="card-header"><h3 class="card-title">✅ Comprar sem cair em golpe</h3></div>
      <ul class="tips-list">
        <li><b>Preço bom demais</b> para peça original costuma ser peça falsa ou golpe.</li>
        <li><b>Pague pelo site</b> (cartão ou pagamento da plataforma). Não faça Pix direto para vendedor desconhecido nem negocie fora do site.</li>
        <li><b>Confira o vendedor</b>: tempo de loja, número de vendas, avaliações recentes e Reclame Aqui.</li>
        <li><b>Confirme a compatibilidade</b> pelo modelo, ano e código da peça. Pergunte ao vendedor antes de comprar.</li>
        <li><b>Peça original × paralela</b>: a original tem a marca da fábrica; a paralela pode ser boa (marcas conhecidas) ou ruim. Em freio, corrente e pneu, não economize em peça sem procedência.</li>
        <li><b>Capacete e pneu</b>: exija o selo do Inmetro.</li>
        <li><b>Exija nota fiscal</b>: é a sua garantia. Guarde a foto da nota no app.</li>
        <li><b>Compra pela internet</b>: você pode desistir em até 7 dias depois de receber (Código de Defesa do Consumidor, art. 49).</li>
      </ul>
    </div>`;
}

/* ---------- manual de pequenos reparos ---------- */
const REPAIR_SAFETY = [
  'Veículo desligado, sem a chave, em lugar plano e firme: moto no cavalete; carro com freio de mão e marcha engatada.',
  'Espere esfriar: escapamento e motor queimam. Para o óleo, o motor morno ajuda a escorrer.',
  'Nada de cigarro ou fogo perto de gasolina. Use luvas.',
  'Rosca de motor é de alumínio e espana fácil: aperte firme, sem exagero. Com torquímetro, use o valor do manual.',
  'Óleo usado e bateria velha não vão no lixo: devolva no posto, na loja ou na oficina.',
  'Depois de mexer em freio, teste parado e devagar antes de sair.'
];
/* level: 1 fácil, 2 médio. item = nome do item de manutenção no app (para registrar) */
const REPAIRS = [
  { id: 'corrente', kinds: ['moto'], icon: '⛓️', title: 'Lubrificar e esticar a corrente', level: 1, time: '20 min', item: 'Ajuste da Corrente', part: 'lubrificante de corrente',
    tools: ['Chaves do eixo e do esticador (estão no kit da moto)', 'Escova e pano', 'Lubrificante de corrente (spray)'],
    steps: ['Com a moto no cavalete, gire a roda e limpe a corrente com pano e escova (querosene ou o limpador de corrente; nunca gasolina).', 'Ache a folga: no meio do trecho de baixo, empurre a corrente para cima e para baixo. A folga típica é de 2 a 3 cm (confira no adesivo da balança ou no manual).', 'Para esticar: solte a porca do eixo traseiro, gire os esticadores dos DOIS lados por igual (as marcas da balança devem ficar iguais) e aperte o eixo de novo.', 'Confira a folga em vários pontos girando a roda: use o ponto mais esticado como referência.', 'Lubrifique o lado de dentro da corrente girando a roda devagar. Espere uns 10 minutos antes de rodar e tire o excesso.'],
    warn: ['Corrente esticada demais quebra o eixo do pinhão e os rolamentos. Na dúvida, deixe um pouco mais folgada.', 'Nunca gire a roda com a mão perto da coroa com o motor ligado.'],
    shop: ['Elos duros, dentes da coroa em forma de "gancho" ou corrente que já está no fim do esticador: hora de trocar a relação (coroa, pinhão e corrente juntos).'] },
  { id: 'oleo', kinds: ['moto'], icon: '🛢️', title: 'Trocar o óleo do motor', level: 1, time: '30 min', item: 'Troca de Óleo', part: 'óleo de moto 4 tempos',
    tools: ['Chave do bujão (em geral 17 mm)', 'Bacia para o óleo velho', 'Funil e pano', 'Óleo novo na quantidade e viscosidade do manual', 'Arruela nova do bujão'],
    steps: ['Ligue a moto por 2 a 3 minutos para o óleo amornar e desligue.', 'Coloque a bacia embaixo e tire o bujão de baixo do motor. Tire também a tampa/vareta de cima para escorrer melhor.', 'Deixe escorrer tudo (uns 10 minutos). Se a moto tiver filtro de óleo de troca, troque agora; se tiver tela, limpe conforme o manual.', 'Recoloque o bujão com arruela nova e aperte firme, sem exagero.', 'Coloque o óleo novo pelo bocal, aos poucos. Com a moto em pé (reta, não no descanso lateral), confira na vareta e complete até a marca de cima.', 'Ligue por 1 minuto, desligue, espere e confira o nível e se não há vazamento no bujão.'],
    warn: ['Use óleo 4T de moto (JASO MA/MA2; scooter: JASO MB). Óleo de carro faz a embreagem patinar.', 'Não passe da marca de cima da vareta.'],
    shop: ['Óleo com aspecto de café com leite (água no motor), limalha no bujão ou vazamento que não para.'] },
  { id: 'pneu', kinds: ['moto', 'carro'], icon: '🛞', title: 'Calibrar e conferir os pneus', level: 1, time: '10 min', item: 'Calibragem dos Pneus', part: 'calibrador de pneu',
    tools: ['Calibrador (do posto ou de mão)'],
    steps: ['Calibre com o pneu frio (rodou menos de 2 km). Pneu quente mostra pressão maior.', 'Use a pressão do manual ou da etiqueta do veículo (no carro, em geral na coluna da porta ou na tampa do tanque). Com garupa, passageiros ou carga, use a pressão maior indicada.', 'Olhe os indicadores de desgaste (TWI): são ressaltos dentro dos sulcos, marcados por um triângulo na lateral. Se a banda chegou neles, troque o pneu.', 'Procure pregos, cortes, bolhas e rachaduras na lateral. No carro, calibre também o estepe.'],
    warn: ['Pneu murcho esquenta, gasta mais combustível e deixa o veículo instável.'],
    shop: ['Bolha, corte na lateral ou pneu que perde ar toda semana.'] },
  { id: 'lampada', kinds: ['moto', 'carro'], icon: '💡', title: 'Trocar lâmpada do farol, lanterna ou seta', level: 1, time: '15 a 30 min', item: 'Lâmpadas e Setas', part: 'lâmpada farol moto',
    tools: ['Chave Phillips', 'Lâmpada igual à velha (veja o código na base dela ou no manual)'],
    steps: ['Desligue o veículo. Tire a lente (seta e lanterna) ou acesse o farol por trás (no carro, pelo cofre do motor ou pela caixa de roda), conforme o manual.', 'Gire e tire a lâmpada velha. Leve-a na loja para comprar igual.', 'Lâmpada de farol halógena: segure pela base, sem tocar no vidro (a gordura do dedo faz ela queimar).', 'Encaixe, ligue a chave e teste antes de montar tudo de novo.'],
    warn: ['Seta piscando rápido costuma ser lâmpada queimada do mesmo lado.', 'Lâmpada mais forte que a original esquenta o farol e pode queimar o chicote.'],
    shop: ['Queima várias lâmpadas seguidas: pode ser defeito no regulador de voltagem.'] },
  { id: 'fusivel', kinds: ['moto', 'carro'], icon: '🔌', title: 'Trocar fusível', level: 1, time: '10 min', item: '', part: 'fusível lâmina moto',
    tools: ['Fusível reserva da mesma amperagem (o número no fusível)'],
    steps: ['Moto: a caixa de fusíveis fica em geral perto da bateria, sob o banco ou numa tampa lateral. Carro: sob o painel (lado do motorista) e no cofre do motor. O manual mostra qual fusível é de quê.', 'Tire o fusível suspeito: o queimado tem o filete de metal partido ou escurecido.', 'Coloque um novo com o MESMO número (amperagem).'],
    warn: ['Nunca use fusível maior nem papel-alumínio: o próximo a queimar é o chicote (risco de incêndio).'],
    shop: ['Se o fusível novo queima de novo, existe um curto: procure um eletricista de moto.'] },
  { id: 'bateria', kinds: ['moto', 'carro'], icon: '🔋', title: 'Cuidar e trocar a bateria', level: 1, time: '20 min', item: 'Bateria', part: 'bateria moto',
    tools: ['Chave Phillips ou 10 mm', 'Escova de aço ou lixa fina', 'Multímetro (opcional)'],
    steps: ['Para tirar: solte primeiro o cabo NEGATIVO (–, preto) e depois o positivo (+, vermelho).', 'Limpe os terminais e os cabos até o metal brilhar.', 'Com multímetro: bateria parada há horas, 12,6 V ou mais é carga cheia; abaixo de 12,2 V está fraca.', 'Com o motor ligado e um pouco acelerado, o normal é entre 13,5 e 14,5 V. Fora disso, o problema pode estar na carga (regulador ou estator).', 'Para colocar: ligue primeiro o POSITIVO e depois o negativo. Aperte bem os parafusos.'],
    warn: ['Não encoste a chave no positivo e no chassi ao mesmo tempo (faísca e curto).', 'Bateria nova: compre a mesma especificação (tensão e amperagem) da original.'],
    shop: ['Bateria nova que descarrega em poucos dias: pode ser consumo escondido ou falha na carga.'] },
  { id: 'vela', kinds: ['moto'], icon: '⚡', title: 'Ver e trocar a vela de ignição', level: 1, time: '20 min', item: 'Vela de Ignição', part: 'vela de ignição',
    tools: ['Chave de vela do tamanho certo', 'Vela nova do código do manual'],
    steps: ['Com o motor frio, puxe o cachimbo (o capuz da vela) segurando por ele, não pelo cabo.', 'Limpe em volta antes de tirar a vela, para não cair sujeira dentro do motor.', 'Tire a vela e veja a cor da ponta: marrom-claro é normal; preta é mistura rica ou óleo; branca é mistura pobre ou superaquecimento (veja também o Socorro → Foto).', 'Rosqueie a vela nova com a mão até encostar e depois dê mais cerca de meia volta com a chave (vela nova com arruela).', 'Recoloque o cachimbo até ouvir o encaixe.'],
    warn: ['Comece sempre com a mão: rosca torta danifica o cabeçote.'],
    shop: ['Vela muito preta de óleo ou molhada logo depois de trocar.'] },
  { id: 'filtroar', kinds: ['moto'], icon: '🌬️', title: 'Limpar ou trocar o filtro de ar', level: 1, time: '20 min', item: 'Filtro de Ar', part: 'filtro de ar',
    tools: ['Chave Phillips ou a do kit', 'Filtro novo (se for de papel)'],
    steps: ['Tire a tampa da caixa do filtro (em geral na lateral, sob o banco ou a tampa lateral).', 'Filtro de PAPEL: bata de leve para soltar o pó ou troque; não lave e não use óleo.', 'Filtro de ESPUMA: lave com água e sabão neutro, deixe secar, umedeça com o óleo próprio para filtro e esprema o excesso.', 'Monte com o filtro bem assentado, sem frestas.'],
    warn: ['Nunca rode sem filtro: a poeira gasta o motor por dentro.'],
    shop: ['Óleo dentro da caixa do filtro ou filtro muito encharcado: pode ser respiro ou desgaste do motor.'] },
  { id: 'pastilha', kinds: ['moto'], icon: '🛑', title: 'Conferir e trocar as pastilhas de freio', level: 2, time: '40 min', item: 'Freios', part: 'pastilha de freio',
    tools: ['Chaves Allen e de boca do modelo', 'Pastilhas novas do modelo', 'Pano limpo e limpa-freio (ou álcool)'],
    steps: ['Olhe pela pinça: troque quando o material da pastilha tiver uns 2 mm ou chegar na marca de desgaste.', 'Solte o pino que prende as pastilhas e, se preciso, a pinça do garfo (anote a posição das molas).', 'Antes de pôr as novas, empurre os pistões para dentro devagar com as mãos ou com a pastilha velha. Fique de olho no reservatório: o fluido sobe.', 'Monte as pastilhas novas, as molas e o pino. Aperte a pinça firme.', 'Bombeie a manete/pedal várias vezes até ficar firme ANTES de rodar.', 'Amacie: nos primeiros 100 km, freie de forma suave e progressiva.'],
    warn: ['Não deixe óleo, graxa ou dedo no disco e nas pastilhas.', 'Freio é segurança: na dúvida, leve à oficina e acompanhe o serviço.'],
    shop: ['Disco riscado fundo ou empenado, vazamento na pinça, manete que vai até o fim.'] },
  { id: 'tambor', kinds: ['moto'], icon: '🥁', title: 'Regular o freio a tambor (traseiro)', level: 1, time: '5 min', item: 'Lona / Sapata Traseira', part: 'lona de freio traseiro',
    tools: ['Só a mão (porca borboleta na ponta da vareta do freio)'],
    steps: ['Ache a porca borboleta no fim da vareta, junto ao tambor da roda traseira.', 'Gire no sentido de apertar para o freio pegar mais cedo, ou no outro sentido para soltar.', 'Deixe o pedal com uma folga de 2 a 3 cm antes de começar a frear (confira no manual).', 'Gire a roda: ela deve rodar livre, sem raspar. Confira se a luz de freio acende.', 'Se a seta do indicador de desgaste chegou ao fim da escala, troque as lonas.'],
    warn: ['Regulado demais, o freio prende e esquenta a roda.'],
    shop: ['Ruído de metal com metal ao frear (lona no fim).'] },
  { id: 'cabos', kinds: ['moto'], icon: '🪢', title: 'Regular embreagem e acelerador', level: 1, time: '10 min', item: 'Cabo de Embreagem', part: 'cabo de embreagem',
    tools: ['Chave de boca (contraporcas)', 'Lubrificante de cabos'],
    steps: ['Embreagem: na manete, gire o regulador para deixar uma folga típica de 1 a 2 cm na ponta da manete antes de começar a puxar.', 'Se o regulador da manete acabou, use o regulador do cabo perto do motor.', 'Acelerador: a manopla deve ter uma pequena folga (uns 2 a 6 mm de giro) e voltar sozinha ao soltar.', 'Com o motor ligado, vire o guidão para os dois lados: a rotação não pode subir sozinha.', 'Lubrifique os cabos e as articulações das manetes.'],
    warn: ['Embreagem sem folga patina; folga demais "arranha" as marchas.', 'Acelerador que não volta é perigoso: não rode assim.'],
    shop: ['Cabo desfiado ou travando, embreagem que patina mesmo com folga certa.'] },
  { id: 'fluido', kinds: ['moto', 'carro'], icon: '💧', title: 'Conferir o fluido de freio', level: 1, time: '5 min', item: 'Fluido de Freio', part: 'fluido de freio DOT 4',
    tools: ['Pano'],
    steps: ['Com o veículo nivelado, olhe o reservatório: na moto fica na manete (e no pedal, se houver); no carro, no cofre do motor, perto do painel.', 'O nível deve ficar entre MIN e MAX. Ele desce aos poucos conforme as pastilhas gastam.', 'Complete só com o fluido escrito na tampa (DOT 3 ou DOT 4), de frasco novo e fechado.', 'O fluido deve ser claro. Escuro como café: troque (em geral a cada 2 anos).'],
    warn: ['Fluido de freio tira a tinta: limpe na hora se pingar.', 'Nunca use DOT 5 (silicone) se a tampa pede DOT 3 ou 4.'],
    shop: ['Nível caindo rápido (vazamento) ou manete/pedal "esponjoso": precisa sangrar o sistema.'] }
];
REPAIRS.push(
  { id: 'niveis', kinds: ['carro'], icon: '🛢️', title: 'Conferir óleo, água e fluidos do carro', level: 1, time: '10 min', item: '', part: 'óleo do motor',
    tools: ['Pano ou papel', 'Lanterna'],
    steps: ['Carro no plano, motor desligado há uns 5 minutos (para o óleo descer) e frio para a água.', 'Óleo: puxe a vareta, limpe, coloque de novo até o fim e puxe outra vez. O nível deve ficar entre as marcas MIN e MAX. Complete pelo bocal com a tampa de "óleo", aos poucos, com o óleo do manual.', 'Água do radiador: confira o reservatório de expansão, entre MIN e MAX, com o motor frio. Complete com água e o aditivo do manual.', 'Fluido de freio: reservatório entre MIN e MAX (veja o guia do fluido).', 'Esguicho do para-brisa: complete com água e o limpador próprio (sem detergente).'],
    warn: ['Nunca abra a tampa do radiador ou do reservatório com o motor quente: o líquido sai fervendo.', 'Não passe da marca MAX do óleo.'],
    shop: ['Óleo baixando entre as trocas, água sumindo, óleo com aspecto de café com leite ou fumaça branca constante no escapamento.'] },
  { id: 'estepe', kinds: ['carro'], icon: '🛞', title: 'Trocar o pneu pelo estepe', level: 1, time: '20 a 30 min', item: '', part: 'macaco e chave de roda',
    tools: ['Estepe calibrado', 'Macaco e chave de roda (ficam no porta-malas)', 'Triângulo', 'Luvas'],
    steps: ['Pare em lugar plano e seguro, longe da pista. Pisca-alerta, freio de mão, marcha engatada (ou P) e triângulo a pelo menos 30 m atrás.', 'Com a roda ainda no chão, afrouxe os parafusos meia volta (tire a calota, se houver).', 'Encaixe o macaco no ponto de apoio indicado no manual (marcas na lateral, embaixo das portas) e levante até o pneu sair do chão.', 'Tire os parafusos, troque a roda e rosqueie os parafusos com a mão.', 'Abaixe o carro e aperte os parafusos em cruz (um e o do lado oposto), com firmeza.', 'Confira a pressão do estepe no primeiro posto e conserte o pneu furado logo.'],
    warn: ['Nunca fique embaixo do carro apoiado só no macaco.', 'Estepe fino ("temporário") tem limite de velocidade (em geral 80 km/h): veja a etiqueta e não rode muito com ele.'],
    shop: ['Parafuso travado ou espanado, roda empenada ou pneu cortado na lateral.'] },
  { id: 'palheta', kinds: ['carro'], icon: '🌧️', title: 'Trocar as palhetas do limpador', level: 1, time: '10 min', item: 'Palhetas do Limpador', part: 'palheta limpador para-brisa',
    tools: ['Palhetas novas do tamanho certo (veja o manual ou meça as velhas)'],
    steps: ['Levante o braço do limpador com cuidado.', 'Aperte a trava no encaixe e deslize a palheta velha para fora do gancho.', 'Encaixe a nova até ouvir o clique e abaixe o braço devagar.', 'Teste com o esguicho.'],
    warn: ['Não deixe o braço sem palheta bater no vidro: ele pode trincar.'],
    shop: ['Limpador que não liga ou para no meio do vidro: motor ou articulação.'] },
  { id: 'filtrocabine', kinds: ['carro'], icon: '🍃', title: 'Trocar o filtro de cabine (ar-condicionado)', level: 1, time: '15 min', item: 'Filtro de Cabine (ar-condicionado)', part: 'filtro de cabine',
    tools: ['Filtro novo do modelo', 'Às vezes uma chave Phillips'],
    steps: ['Na maioria dos carros fica atrás do porta-luvas: esvazie o porta-luvas e solte as travas laterais para ele descer (veja o manual).', 'Abra a tampa do filtro e tire o velho, reparando na seta de fluxo de ar.', 'Coloque o novo com a seta no mesmo sentido e feche tudo.', 'Ligue a ventilação para conferir.'],
    warn: ['Com cheiro ruim, além do filtro, faça a higienização do ar-condicionado.'],
    shop: ['Ar que não gela ou faz barulho: pode ser gás, compressor ou ventilador.'] }
);

const RIGHTS = [
  ['📝 Orçamento por escrito antes', 'A oficina é obrigada a dar orçamento prévio com peças, mão de obra, datas e valores, válido por 10 dias. Só depois que você aprova pode começar (Código de Defesa do Consumidor, art. 40).'],
  ['🔩 Peça nova e original', 'No conserto, a oficina deve usar peças de reposição originais, adequadas e novas, salvo se você autorizar outra coisa (CDC, art. 21).'],
  ['♻️ Peça velha de volta', 'Peça para ver e levar as peças trocadas. Isso mostra que a troca aconteceu.'],
  ['🧾 Nota fiscal e garantia', 'Serviço e peça têm 90 dias de garantia legal (CDC, art. 26). Guarde a nota e tire foto dela no app.'],
  ['🚩 Sinais de alerta', '"Tem que trocar tudo" sem mostrar o defeito, preço fechado sem olhar a moto, serviço feito sem autorização ou pressa para você decidir.'],
  ['🤝 Segunda opinião', 'Em serviço caro, peça outro orçamento. Compare com o valor médio que o app guarda das suas manutenções.'],
  ['📣 Se der problema', 'Converse e registre por escrito. Sem solução, procure o Procon da sua cidade ou o consumidor.gov.br.']
];

let repairOpen = null;
function repairsForKind() { const k = vehicleKind(); return REPAIRS.filter(r => !r.kinds || r.kinds.includes(k)); }
function renderRepairs() {
  const el = $('repairsContent');
  if (!el) return;
  const p = motoProfile();
  el.innerHTML = `
    <div class="card repair-hero">
      <div class="card-header"><h3 class="card-title">📘 Faça você mesmo</h3></div>
      <p style="margin:0 0 var(--sp-3)">Reparos simples para fazer em casa com as ferramentas do kit ${isCar() ? 'do carro' : 'da moto'}, economizar e saber o que pedir na oficina. Para <b>${escapeHtml(p.model)}</b>.</p>
      <div class="repair-btns">
        <button type="button" class="btn btn-primary" onclick="repairsPdf()">📄 Baixar em PDF</button>
        <button type="button" class="btn btn-secondary" onclick="openOwnerManual()">📕 Manual oficial ${isCar() ? 'do carro' : 'da moto'}</button>
        <button type="button" class="btn btn-secondary" onclick="openShopsFor('')">🛒 Lojas de peças</button>
      </div>
      <p class="hint" style="margin:var(--sp-2) 0 0">Os valores exatos do seu modelo (folgas, torque, pressão, tipo de óleo) estão no manual do proprietário.</p>
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">⚠️ Antes de começar</h3></div>
      <ul class="tips-list">${REPAIR_SAFETY.map(t => `<li>${t}</li>`).join('')}</ul>
    </div>
    <div class="repair-list">
      ${repairsForKind().map(r => `<details class="card repair" id="repair-${r.id}" ${repairOpen === r.id ? 'open' : ''} ontoggle="if(this.open)repairOpen='${r.id}'">
        <summary><span class="repair-ic">${r.icon}</span><span class="repair-t">${r.title}<small>${r.level === 1 ? '🟢 Fácil' : '🟠 Médio'} • ⏱️ ${r.time}</small></span></summary>
        <div class="repair-body">
          <h4>🧰 Você vai precisar</h4><ul>${r.tools.map(t => `<li>${t}</li>`).join('')}</ul>
          <h4>👣 Passo a passo</h4><ol>${r.steps.map(t => `<li>${t}</li>`).join('')}</ol>
          <h4>⚠️ Cuidado</h4><ul class="repair-warn">${r.warn.map(t => `<li>${t}</li>`).join('')}</ul>
          <h4>🏪 Leve à oficina se...</h4><ul>${r.shop.map(t => `<li>${t}</li>`).join('')}</ul>
          <div class="repair-acts">
            <button type="button" class="btn btn-secondary" onclick="repairVideo('${r.id}')">▶️ Ver vídeo</button>
            <button type="button" class="btn btn-secondary" onclick="openShopsFor(${escapeHtml(JSON.stringify(r.part))})">🛒 Comprar peça</button>
            ${r.item ? `<button type="button" class="btn btn-success" onclick="repairRegister('${r.id}')">✅ Fiz, registrar</button>` : ''}
          </div>
        </div>
      </details>`).join('')}
    </div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">🛡️ Oficina honesta: seus direitos</h3></div>
      ${RIGHTS.map(([t, d]) => `<div class="right-item"><b>${t}</b><p>${d}</p></div>`).join('')}
    </div>`;
}
function repairVideo(id) {
  const r = REPAIRS.find(x => x.id === id);
  if (r) openExternal('https://www.youtube.com/results?search_query=' + uenc(`como ${r.title.toLowerCase()} ${APP.settings.model || vehInfo().noun}`));
}
/* Fez o reparo em casa: abre o registro já com o serviço escolhido (valor = peças compradas) */
function repairRegister(id) {
  const r = REPAIRS.find(x => x.id === id);
  if (!r) return;
  openRegisterMaint();
  const sel = $('rmType');
  if (sel && [...sel.options].some(o => o.value === r.item)) sel.value = r.item;
  $('rmPlace').value = 'Eu mesmo';
  $('rmValue').placeholder = 'Quanto gastou em peças';
}

/* PDF do manual (mesmo caminho do relatório: Android imprime/salva em PDF, navegador abre a impressão) */
function repairsPdf() {
  const p = motoProfile(), e = escapeHtml;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Manual de pequenos reparos</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;font-size:12px;line-height:1.45}
h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px;padding-top:8px;border-top:2px solid #6366f1;page-break-after:avoid}
h3{font-size:12px;margin:8px 0 2px}ul,ol{margin:2px 0 4px 18px;padding:0}li{margin:1px 0}
.muted{color:#555}.box{border:1px solid #ccc;border-radius:6px;padding:8px 10px;margin:8px 0}.warn li{color:#9a3412}
.repair{page-break-inside:avoid}.tag{display:inline-block;font-size:11px;color:#333;background:#eef;border-radius:4px;padding:1px 6px;margin-left:6px}
</style></head><body>
<h1>🔧 Manual de pequenos reparos ${isCar() ? 'do carro' : 'da moto'}</h1>
<div class="muted">${e(p.model)}${p.year ? ' ' + e(p.year) : ''} • MotoGestão PRO • ${new Date().toLocaleDateString('pt-BR')}</div>
<div class="box">Guia geral para reparos simples. Os valores exatos do seu modelo (folgas, torque, pressão, tipo de óleo) estão no manual do proprietário. Freio é segurança: na dúvida, procure um mecânico de confiança.</div>
<h2>⚠️ Antes de começar</h2><ul>${REPAIR_SAFETY.map(t => `<li>${e(t)}</li>`).join('')}</ul>
${repairsForKind().map(r => `<div class="repair"><h2>${r.icon} ${e(r.title)}<span class="tag">${r.level === 1 ? 'Fácil' : 'Médio'} • ${e(r.time)}</span></h2>
<h3>Você vai precisar</h3><ul>${r.tools.map(t => `<li>${e(t)}</li>`).join('')}</ul>
<h3>Passo a passo</h3><ol>${r.steps.map(t => `<li>${e(t)}</li>`).join('')}</ol>
<h3>Cuidado</h3><ul class="warn">${r.warn.map(t => `<li>${e(t)}</li>`).join('')}</ul>
<h3>Leve à oficina se...</h3><ul>${r.shop.map(t => `<li>${e(t)}</li>`).join('')}</ul></div>`).join('')}
<h2>🛡️ Oficina honesta: seus direitos</h2>${RIGHTS.map(([t, d]) => `<h3>${e(t)}</h3><div>${e(d)}</div>`).join('')}
<h2>🛒 Comprar peças com segurança</h2><ul>
<li>Pague pelo próprio site da loja; evite Pix direto para desconhecidos.</li>
<li>Confira a reputação da loja no Reclame Aqui e as avaliações recentes.</li>
<li>Confirme modelo, ano e código da peça. Exija nota fiscal.</li>
<li>Capacete e pneu: exija o selo do Inmetro.</li>
<li>Compra pela internet: direito de desistir em até 7 dias após receber (CDC, art. 49).</li></ul>
</body></html>`;
  printHtmlDoc(html, 'Manual_Reparos_MotoGestao');
}
