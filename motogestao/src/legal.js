/* =====================================================
   TERMOS DE USO, POLÍTICA DE PRIVACIDADE E CONSENTIMENTO
   Escritos para o que o app faz hoje: tudo fica no aparelho, sem servidor do app,
   sem cobrança, sem anúncios, sem rastreadores e sem marketing.
   Ao mudar o texto de forma relevante, troque LEGAL.version: o app pede o aceite de novo.
   ===================================================== */
const LEGAL = {
  version: '2026-12-13.4',  // .2: TomTom (trânsito, opcional); .3: Photon (sugestões da busca); .4: limite da via (Overpass)
  // Preencha antes de publicar (aparecem nos termos e na política):
  owner: '',    // nome ou razão social do responsável pelo app
  cnpj: '',     // CNPJ (ou deixe vazio se for pessoa física)
  address: '',  // endereço para contato formal
  email: ''     // e-mail de contato de privacidade, suporte e denúncias
};
const LEGAL_THIRD = [
  ['Mapa (fundo)', 'OpenFreeMap', 'tiles.openfreemap.org', 'Seu IP e a área do mapa que você está vendo.', 'https://openfreemap.org'],
  ['Mapa (satélite e reserva)', 'Esri / ArcGIS', 'server.arcgisonline.com', 'Seu IP e a área do mapa que você está vendo.', 'https://www.esri.com/en-us/privacy/overview'],
  ['Foto de satélite do Google (só se você cadastrar a sua chave)', 'Google (Map Tiles API)', 'tile.googleapis.com', 'A área do mapa que você vê, a sua chave e seu IP.', 'https://policies.google.com/privacy'],
  ['Mapinha da viagem', 'OpenStreetMap', 'tile.openstreetmap.org', 'Seu IP e a área do percurso.', 'https://osmfoundation.org/wiki/Privacy_Policy'],
  ['Sugestões enquanto você digita na busca', 'Photon (komoot)', 'photon.komoot.io', 'O texto digitado (a partir de 3 letras), sua posição aproximada (cerca de 1 km) e seu IP.', 'https://www.komoot.com/privacy'],
  ['Busca de endereço', 'Nominatim / OpenStreetMap', 'nominatim.openstreetmap.org', 'O texto que você busca e seu IP.', 'https://osmfoundation.org/wiki/Privacy_Policy'],
  ['Cálculo de rota', 'FOSSGIS (OSRM)', 'routing.openstreetmap.de', 'Origem, destino, pontos de passagem e seu IP.', 'https://www.fossgis.de'],
  ['Trânsito ao vivo, rota com trânsito e sugestões da busca (só se você cadastrar a sua chave)', 'TomTom', 'api.tomtom.com', 'A área do mapa que você vê, origem, destino, pontos de passagem, o texto da busca, sua posição aproximada, a sua chave e seu IP.', 'https://www.tomtom.com/legal/'],
  ['Postos, radares e paradas no caminho; limite de velocidade da via (gravando a viagem)', 'Overpass API (e servidores reserva)', 'overpass-api.de, maps.mail.ru, overpass.private.coffee', 'A área ao redor da rota ou da sua posição (aproximada, cerca de 100 m) e seu IP.', 'https://overpass-api.de']
];
const LEGAL_LINKS = 'Google (Maps, busca e Shopping), Waze, OsmAnd, YouTube, Mercado Livre, Amazon, Magazine Luiza, Loja do Mecânico, Honda, Yamaha e Reclame Aqui';
const LEGAL_LICENSES = [
  ['Leaflet 1.9.4', 'BSD 2-Clause', 'https://github.com/Leaflet/Leaflet/blob/main/LICENSE'],
  ['MapLibre GL JS', 'BSD 3-Clause', 'https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt'],
  ['MapLibre GL Leaflet', 'ISC', 'https://github.com/maplibre/maplibre-gl-leaflet'],
  ['Dados do mapa, endereços, rotas e radares', '© colaboradores do OpenStreetMap, licença ODbL', 'https://www.openstreetmap.org/copyright'],
  ['Estilo do mapa', 'OpenFreeMap / OpenMapTiles', 'https://openfreemap.org'],
  ['Imagens de satélite', '© Esri e fornecedores', 'https://www.esri.com'],
  ['Trânsito e rotas com trânsito (opcional)', '© TomTom', 'https://developer.tomtom.com']
];

function legalContact() {
  const L = LEGAL, parts = [L.owner, L.cnpj && 'CNPJ ' + L.cnpj, L.address].filter(Boolean).map(escapeHtml);
  return (parts.length ? `<p><b>Responsável:</b> ${parts.join(' • ')}</p>` : '<p><b>Responsável:</b> os dados do responsável pelo app serão informados aqui.</p>')
    + (L.email ? `<p><b>Contato (privacidade, suporte e denúncias):</b> <a href="mailto:${escapeHtml(L.email)}">${escapeHtml(L.email)}</a></p>` : '<p><b>Contato:</b> o e-mail oficial de privacidade, suporte e denúncias será informado aqui.</p>');
}
function legalDate() { return legalDateOf(LEGAL.version); }

function termsHtml() {
  return `
  <h3>1. O que é o app</h3>
  <p>O MotoGestão PRO é um aplicativo <b>gratuito</b> para controlar a manutenção e os gastos de motos e carros: abastecimentos, manutenções, despesas, documentos e multas, lembretes, viagens com GPS, rotas, avisos de radar, dicas do Especialista, Socorro na estrada, Manual de reparos, lojas de peças e fotos das peças.</p>
  <h3>2. Aceite</h3>
  <p>Para usar o app, você precisa aceitar estes Termos e a Política de Privacidade. O app guarda a data, a versão aceita e a idade declarada. Se os termos mudarem, o app mostra a nova versão e pede o aceite de novo. Versão atual: <b>${legalDate()}</b>.</p>
  <h3>3. Idade</h3>
  <p>O app é para maiores de 18 anos. Menores de 18 só podem usar com autorização e acompanhamento do pai, da mãe ou do responsável legal, que deve ler estes termos antes.</p>
  <h3>4. Preço, assinatura e reembolso</h3>
  <p>O app é gratuito: <b>não tem assinatura, renovação automática, compras dentro do app, anúncios nem taxas</b>. Se um dia houver plano pago, o preço, a renovação, o cancelamento (simples, pelo próprio app) e o reembolso (incluindo os 7 dias de arrependimento do Código de Defesa do Consumidor, art. 49) serão informados antes, e só será cobrado quem aceitar.</p>
  <h3>5. Conta e senha</h3>
  <p>A conta existe <b>só neste aparelho</b>: não há cadastro em servidor. A senha é guardada como código (hash com "sal"), nunca em texto. Ela funciona como uma trava de acesso ao app neste aparelho: <b>não criptografa os dados</b> e pode ser redefinida por quem estiver com o aparelho desbloqueado. Use o bloqueio de tela do celular. A impressão digital (opcional) também só trava o acesso ao app neste aparelho.</p>
  <h3>6. Uso no trânsito</h3>
  <p><b>Não mexa no celular dirigindo.</b> Escolha o destino antes de sair e use suporte fixo. A sinalização e o Código de Trânsito valem sempre. Rotas, limites de velocidade e radares vêm de dados públicos do OpenStreetMap: podem estar errados, incompletos ou desatualizados e <b>não substituem as placas</b>.</p>
  <h3>7. Estimativas e dicas</h3>
  <p>Consumo, autonomia, próximo abastecimento, previsões de manutenção, custos, o diagnóstico pelo som do motor e pela foto, o Especialista, o Socorro e o Manual de reparos são <b>estimativas e orientações gerais</b>. Eles não substituem o manual do fabricante nem um mecânico, e não garantimos resultados. Reparos feitos por você são de sua responsabilidade. Em freios, direção, suspensão e itens de segurança, na dúvida, procure um profissional.</p>
  <h3>8. Lojas e links de outros sites</h3>
  <p>O app tem links para sites de terceiros (${LEGAL_LINKS}). O app <b>não vende produtos, não recebe comissão</b> e não é responsável por compras, preços, prazos ou conteúdo desses sites. As lojas citadas não têm selo nem garantia do app: confira a reputação antes de comprar.</p>
  <h3>9. Funcionamento</h3>
  <p>O app funciona sem internet para os registros. Mapa, busca de endereço, rotas, radares e links precisam de internet e de serviços gratuitos de terceiros, que podem ficar fora do ar ou limitar o uso. O trânsito ao vivo é opcional e usa a sua própria chave grátis da TomTom, com o limite de uso definido pela TomTom. <b>Não prometemos funcionamento sem interrupção.</b></p>
  <h3>10. Seus dados e o backup</h3>
  <p>Os dados são seus e ficam no aparelho. Não temos cópia deles. Se você apagar o app, limpar os dados ou trocar de celular sem fazer o backup, os dados se perdem. Faça backups (Menu → Backup).</p>
  <h3>11. Conteúdo e direitos autorais</h3>
  <p>As fotos e os textos que você coloca ficam no seu aparelho e são de sua responsabilidade. Os textos e guias do app pertencem ao responsável pelo app. Mapas e dados de terceiros pertencem aos seus autores (veja "Serviços e licenças"). Para avisar sobre conteúdo indevido ou violação de direito autoral, use o contato abaixo.</p>
  <h3>12. Responsabilidade</h3>
  <p>O app é fornecido como está, para ajudar na organização. O responsável não responde por decisões tomadas só com base nas estimativas e dicas, nem por falhas de serviços de terceiros, na medida permitida pela lei. Seus direitos de consumidor (Código de Defesa do Consumidor) continuam valendo.</p>
  <h3>13. Mudanças e lei aplicável</h3>
  <p>Podemos atualizar estes termos; mudanças relevantes pedem novo aceite. Valem as leis do Brasil, como o Código de Defesa do Consumidor, a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018) e o Marco Civil da Internet.</p>
  <h3>14. Contato</h3>
  ${legalContact()}`;
}

function privacyHtml() {
  return `
  <div class="legal-box">
    <b>Resumo:</b> seus dados ficam <b>no seu aparelho</b>. O app não tem servidor próprio, <b>não vende nem compartilha</b> seus dados, não tem anúncios, rastreadores nem análise de uso, <b>não manda marketing</b> e <b>não usa seus dados para treinar inteligência artificial</b>.
  </div>
  <h3>1. Dados que o app guarda (só no aparelho)</h3>
  <ul>
    <li><b>Conta local:</b> nome, e-mail e a senha em código (hash). O e-mail só identifica a conta neste aparelho: <b>o app não envia e-mails</b>.</li>
    <li><b>Veículos:</b> tipo, apelido, modelo, placa, ano, km, consumo e tanque (placa e ano são opcionais).</li>
    <li><b>Registros:</b> abastecimentos, manutenções, despesas, documentos, multas, reservas, equipamentos, checklist e lojas que você salvar.</li>
    <li><b>Fotos:</b> só as que você escolher tirar ou anexar, reduzidas.</li>
    <li><b>Localização:</b> percursos das viagens gravadas (pontos, horários e velocidade), postos marcados pelo GPS e a rota planejada.</li>
    <li><b>Aceite:</b> data, versão dos termos e idade declarada.</li>
  </ul>
  <p>Usamos esses dados só para o app funcionar para você (base legal: execução do serviço que você pediu e o seu consentimento). O app não coleta contatos, fotos que você não escolheu, número de telefone nem identificadores de publicidade.</p>
  <h3>2. Permissões do celular</h3>
  <ul>
    <li><b>Localização:</b> mapa, rotas, gravar viagens e marcar postos. Para gravar a viagem com a tela apagada, o app mostra uma notificação fixa enquanto grava.</li>
    <li><b>Microfone:</b> só quando você toca em "Ouvir o motor". O som é analisado na hora, no aparelho, e <b>não é gravado nem enviado</b>.</li>
    <li><b>Câmera e galeria:</b> só quando você toca para tirar ou escolher uma foto.</li>
    <li><b>Notificações:</b> lembretes de manutenção e documentos.</li>
    <li><b>Impressão digital (opcional):</b> quem confere a digital é o próprio Android; o app <b>não recebe nem guarda</b> a sua digital, só a resposta "confere" ou "não confere".</li>
  </ul>
  <p>Você pode negar ou tirar qualquer permissão nas configurações do Android: só a função que depende dela deixa de funcionar.</p>
  <h3>3. O que sai do aparelho (serviços de terceiros)</h3>
  <p>Só quando você usa a função, o app consulta estes serviços públicos (gratuitos, ou com a sua própria chave quando indicado), que recebem o mínimo necessário:</p>
  <div class="legal-table">${LEGAL_THIRD.map(([what, who, host, data, url]) => `<div><b>${what}</b><span>${who} (${host})</span><small>Recebe: ${data} <a href="#" onclick="openExternal('${url}');return false">Política</a></small></div>`).join('')}</div>
  <p>Esses serviços são usados nas condições públicas de cada um; o app não tem contrato com eles nem envia seu nome, e-mail, placa ou registros. Ao tocar em links de outros sites (${LEGAL_LINKS}) ou ao compartilhar um arquivo (WhatsApp, Drive, e-mail), valem as políticas de quem recebe.</p>
  <h3>4. Por quanto tempo</h3>
  <p>Os dados ficam até você apagar. O histórico de leituras do odômetro guarda as 2.000 mais recentes de cada veículo.</p>
  <h3>5. Seus direitos (LGPD, art. 18)</h3>
  <p>Você pode, direto no app (Configurações → Seus dados e privacidade):</p>
  <ul>
    <li><b>Ver e corrigir</b> seus dados nas telas do app;</li>
    <li><b>Baixar seus dados</b> (arquivo de backup, que pode ser levado para outro aparelho);</li>
    <li><b>Apagar tudo</b> e <b>revogar o consentimento</b> (Apagar todos os dados).</li>
  </ul>
  <p>Como não temos seus dados em servidor, não conseguimos ver nem apagar nada por você. Dúvidas sobre privacidade podem ser enviadas pelo contato abaixo.</p>
  <h3>6. Segurança</h3>
  <p>A senha é guardada em código com "sal", nunca em texto. Os dados ficam no armazenamento do app, protegidos pelo bloqueio do seu celular. O arquivo de backup <b>não é criptografado</b>: guarde-o em lugar seguro. Se for descoberta uma falha no app que possa expor dados, avisaremos os usuários (pela atualização do app e pelo canal de contato) e a Autoridade Nacional de Proteção de Dados (ANPD), quando a lei exigir.</p>
  <h3>7. Crianças e adolescentes</h3>
  <p>O app é para maiores de 18. O uso por menores só com autorização do responsável legal, que deve acompanhar o uso.</p>
  <h3>8. Marketing</h3>
  <p>O app não envia propaganda. Se um dia houver, será pedido um consentimento separado e opcional.</p>
  <h3>9. Contato</h3>
  ${legalContact()}`;
}

function licensesHtml() {
  return `
  <h3>Serviços de terceiros</h3>
  <p>Lista das empresas e projetos que recebem algum dado quando você usa a função (veja a Política de Privacidade):</p>
  <div class="legal-table">${LEGAL_THIRD.map(([what, who, host]) => `<div><b>${who}</b><small>${what} • ${host}</small></div>`).join('')}</div>
  <h3>Código aberto e dados de mapa</h3>
  <div class="legal-table">${LEGAL_LICENSES.map(([n, l, u]) => `<div><b>${n}</b><small>${l} • <a href="#" onclick="openExternal('${u}');return false">licença</a></small></div>`).join('')}</div>
  <p>Agradecemos aos colaboradores do OpenStreetMap, FOSSGIS, OpenFreeMap, Overpass API, Leaflet e MapLibre.</p>`;
}

let legalTab = 'terms';
function legalTabs(where) {
  return `<div class="legal-tabs">${[['terms', '📜 Termos de Uso'], ['privacy', '🔒 Privacidade'], ['licenses', '🧩 Serviços e licenças']].map(([k, t]) => `<button type="button" class="${legalTab === k ? 'active' : ''}" onclick="setLegalTab('${k}','${where}')">${t}</button>`).join('')}</div>`;
}
function legalBody() { return legalTab === 'privacy' ? privacyHtml() : legalTab === 'licenses' ? licensesHtml() : termsHtml(); }
function setLegalTab(k, where) {
  legalTab = k;
  if (where === 'page') renderLegal();
  else { const el = $(where); if (el) { el.innerHTML = legalTabs(where) + `<div class="legal-text">${legalBody()}</div>`; el.scrollTop = 0; } }
}
/* Página "Termos e privacidade" (menu) */
function renderLegal() {
  const el = $('legalContent');
  if (!el) return;
  const c = APP.legal;
  el.innerHTML = `${legalTabs('page')}
    <div class="card legal-text">${legalBody()}</div>
    <div class="card">
      <div class="card-header"><h3 class="card-title">✅ Seu aceite</h3></div>
      ${c && c.acceptedAt ? `<p style="margin:0">Você aceitou a versão de <b>${escapeHtml(legalDateOf(c.version))}</b> em <b>${new Date(c.acceptedAt).toLocaleString('pt-BR')}</b>${c.age === 'minor' ? ', declarando ser menor de 18 com autorização do responsável' : ', declarando ter 18 anos ou mais'}.</p>` : '<p style="margin:0">Aceite ainda não registrado.</p>'}
      <div class="legal-acts">
        <button type="button" class="btn btn-secondary" onclick="downloadJSON()">📥 Baixar meus dados</button>
        <button type="button" class="btn btn-danger" onclick="deleteAllMyData()">🗑️ Apagar todos os dados</button>
      </div>
    </div>`;
}
function legalDateOf(v) { const p = String(v || '').slice(0, 10).split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(v || ''); }
/* Termos abertos de qualquer lugar, inclusive da tela de cadastro (antes de entrar) */
function openLegal(tab) {
  legalTab = tab || 'terms';
  setLegalTab(legalTab, 'legalModalBody');
  openModal('modalLegal');
}

/* ---------- aceite ---------- */
function recordConsent(age, via) {
  const now = new Date().toISOString(), prev = APP.legal && Array.isArray(APP.legal.history) ? APP.legal.history : [];
  APP.legal = { version: LEGAL.version, acceptedAt: now, age: age === 'minor' ? 'minor' : 'adult', history: [...prev, { version: LEGAL.version, at: now, age: age === 'minor' ? 'minor' : 'adult', via, user: APP.user ? APP.user.email : '' }].slice(-20) };
  persist();
}
function needsConsent() { return !!APP.user && (!APP.legal || APP.legal.version !== LEGAL.version || !APP.legal.acceptedAt); }
/* Quem já usava o app (ou quando os termos mudam): pede o aceite antes de continuar */
function legalGate() {
  if (!needsConsent()) return;
  const updated = !!(APP.legal && APP.legal.acceptedAt);
  $('consentTitle').textContent = updated ? '📜 Os termos foram atualizados' : '📜 Termos de Uso e Privacidade';
  $('consentForm').reset();
  legalTab = 'terms';
  setLegalTab('terms', 'consentBody');
  openModal('modalConsent');
}
function acceptConsent(e) {
  e.preventDefault();
  const age = (document.querySelector('#consentForm input[name="cAge"]:checked') || {}).value;
  if (!$('cTerms').checked || !age) { showToast('Marque o aceite e a sua idade para continuar', 'warning'); return; }
  recordConsent(age, 'atualizacao');
  closeModal('modalConsent');
  showToast('✅ Obrigado! Aceite registrado.', 'success');
}
function declineConsent() {
  if (!confirm('Sem aceitar os termos não é possível usar o app. Sair da conta?\n\nSeus dados continuam no aparelho. Para apagá-los, use "Apagar todos os dados" depois de aceitar, ou limpe os dados do app nas configurações do Android.')) return;
  persist();
  localStorage.removeItem('mg5_user');
  location.hash = '';
  location.reload();
}

/* ---------- apagar tudo (direito de eliminação e revogação do consentimento) ---------- */
async function deleteAllMyData() {
  if (!confirm('Apagar TODOS os dados do app neste aparelho?\n\nContas, veículos, registros, viagens, fotos e configurações serão apagados para sempre. Dica: baixe seus dados antes.')) return;
  if (!confirm('Tem certeza? Esta ação não pode ser desfeita.')) return;
  window.__wiped = true; // daqui em diante nada é salvo (nem o salvamento automático)
  try { locWatch.stop(); } catch (e) {}
  try { const db = await photoDb(); if (db) db.close(); } catch (e) {}
  try { tripRecorder().discard(); } catch (e) {}
  try { if (IS_ANDROID && window.AndroidBridge.scheduleReminders) window.AndroidBridge.scheduleReminders('[]'); } catch (e) {}
  Object.keys(localStorage).filter(k => /^mg\d*_/.test(k)).forEach(k => localStorage.removeItem(k));
  try { await new Promise(res => { const rq = indexedDB.deleteDatabase('mg5_photos'); rq.onsuccess = rq.onerror = rq.onblocked = () => res(); setTimeout(res, 1500); }); } catch (e) {}
  location.hash = '';
  location.reload();
}
