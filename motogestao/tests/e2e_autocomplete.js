// Testa o autocompletar da busca (sugestões enquanto digita) com Photon e, com chave, TomTom,
// respeitando o uso moderado (espera parar de digitar, 3 letras, 1 por segundo, cache),
// e o botão OsmAnd. Respostas simuladas (sem internet).
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const feat = (lon, lat, props) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: props });
const PHOTON = {
  rec: [feat(-34.8848, -8.0585, { osm_type: 'R', osm_id: 304095, osm_key: 'place', osm_value: 'municipality', type: 'city', name: 'Recife', state: 'Pernambuco', country: 'Brasil' }),
        feat(-35.9702, -8.2851, { osm_type: 'W', osm_id: 11, osm_key: 'highway', osm_value: 'residential', type: 'street', name: 'Rua Recife', district: 'Maurício de Nassau', city: 'Caruaru', state: 'Pernambuco' }),
        feat(-34.8853, -8.0691, { osm_type: 'N', osm_id: 5, osm_key: 'railway', osm_value: 'station', type: 'house', name: 'Recife', city: 'Recife', state: 'Pernambuco' })],
  recif: null, // igual a "rec"
  'posto ipi': [feat(-35.97, -8.279, { osm_type: 'N', osm_id: 21, osm_key: 'amenity', osm_value: 'fuel', type: 'house', name: 'Posto Ipiranga', street: 'Avenida Agamenon Magalhães', city: 'Caruaru', state: 'Pernambuco' })]
};
PHOTON.recif = PHOTON.rec;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Recife', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  await ctx.route('https://overpass-api.de/**', r => r.fulfill(J({ elements: [] })));
  const ph = [], nom = [], tt = [];
  let ttStatus = 200;
  await ctx.route('https://photon.komoot.io/**', r => { const u = new (require('url').URL)(r.request().url()); ph.push({ u, t: Date.now() }); r.fulfill(J({ type: 'FeatureCollection', features: PHOTON[(u.searchParams.get('q') || '').toLowerCase()] || [] })); });
  await ctx.route('https://nominatim.openstreetmap.org/**', r => { nom.push(r.request().url()); r.fulfill(J([])); });
  await ctx.route('https://api.tomtom.com/search/**', r => {
    tt.push(r.request().url());
    if (ttStatus !== 200) return r.fulfill({ status: ttStatus, headers: { 'access-control-allow-origin': '*' }, body: 'x' });
    r.fulfill(J({ results: [
      { type: 'POI', id: 'p1', poi: { name: 'Shopping Recife', categories: ['shopping center'] }, address: { streetName: 'Rua Padre Carapuceiro', streetNumber: '777', municipalitySubdivision: 'Boa Viagem', municipality: 'Recife', countrySubdivisionName: 'Pernambuco' }, position: { lat: -8.1187, lon: -34.9047 } },
      { type: 'Geography', entityType: 'Municipality', id: 'g1', address: { municipality: 'Recife', countrySubdivisionName: 'Pernambuco', freeformAddress: 'Recife' }, position: { lat: -8.0578, lon: -34.8829 } }] }));
  });
  await ctx.route('https://routing.openstreetmap.de/**', r => r.fulfill(J({ code: 'Ok', waypoints: [{ name: '' }, { name: 'Recife' }], routes: [{ distance: 135000, duration: 6000, geometry: '~p~p@~p~p@', legs: [{ steps: [] }] }] })));
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ latitude: -8.283312, longitude: -35.976147, accuracy: 10 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await p.goto(URL);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(200);
  await p.click('.tab-item[data-page=rides]'); await p.waitForTimeout(800);
  const sugg = () => p.evaluate(() => [...document.querySelectorAll('#tmResults .tm-result:not(.muted):not(.tm-more)')].map(b => b.querySelector('.tm-r-ico').textContent + ' ' + b.querySelector('.tm-r-main').textContent + ' | ' + b.querySelector('.tm-r-sub').textContent));

  // ---- menos de 3 letras: nada
  await p.click('#tmQuery'); await p.keyboard.type('re', { delay: 60 }); await p.waitForTimeout(800);
  assert(ph.length === 0 && await p.evaluate(() => $('tmResults').classList.contains('hidden')), 'com menos de 3 letras não busca sugestões');

  // ---- digitando "c": espera parar e pede 1 vez
  await p.keyboard.type('c'); await p.waitForTimeout(250);
  assert(ph.length === 0, 'espera a pessoa parar de digitar antes de pedir');
  await p.waitForFunction(() => /Recife/.test($('tmResults').textContent), null, { timeout: 4000 });
  let s = await sugg();
  const u = ph[0].u;
  assert(ph.length === 1 && u.searchParams.get('q') === 'rec' && u.searchParams.get('lat') === '-8.28' && u.searchParams.get('lon') === '-35.98' && u.searchParams.get('bbox') === '-74,-34,-28.6,5.3' && u.searchParams.get('limit') === '8', 'pede ao Photon com a posição aproximada (~1 km) e só no Brasil');
  assert(s[0].startsWith('🏙️ Recife | Cidade • Pernambuco') && s.some(x => x.startsWith('🛣️ Rua Recife')) && s.some(x => x.startsWith('🚆 Recife')), 'sugestões já com "rec": Recife (cidade) em 1º, rua e estação (' + s.join(' / ') + ')');
  const more = await p.evaluate(() => { const m = document.querySelector('#tmResults .tm-more'); return m && m.textContent; });
  assert(more && more.includes('Buscar “rec”') && (await p.textContent('#tmResults')).includes('Photon'), 'linha "Buscar" para a busca completa e crédito do Photon');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/autocomplete.png' });

  // ---- digitando rápido: só a última, no máximo 1 por segundo; mesmo texto vem do cache
  const n0 = ph.length;
  await p.keyboard.type('if', { delay: 80 }); await p.waitForTimeout(1800);
  assert(ph.length === n0 + 1 && ph[ph.length - 1].u.searchParams.get('q') === 'recif', 'digitando rápido: um pedido só, do texto final');
  assert(ph[ph.length - 1].t - ph[ph.length - 2].t >= 950, 'intervalo de pelo menos 1 s entre pedidos ao Photon');
  await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await p.waitForTimeout(1300);
  assert(ph.length === n0 + 1 && (await sugg())[0].includes('Recife'), 'voltar para um texto já pesquisado usa o que foi guardado (sem novo pedido)');

  // ---- escolher a sugestão traça a rota
  await p.click('#tmResults .tm-result >> nth=0'); await p.waitForTimeout(600);
  assert(await p.evaluate(() => tm.plan && tm.plan.dest.name === 'Recife' && $('tmResults').classList.contains('hidden')), 'tocar na sugestão traça a rota até Recife');
  // rota de mais de 90 km: o checklist de segurança abre; fecha para seguir
  await p.waitForTimeout(500); assert(await p.evaluate(() => $('modalSafety').classList.contains('active')), 'rota longa (Caruaru → Recife): abre o checklist de segurança');
  await p.evaluate(() => closeModal('modalSafety'));
  // botão OsmAnd (no navegador abre o link do OsmAnd)
  await p.evaluate(() => { window.__opened = []; window.open = x => { window.__opened.push(x); }; });
  await p.click('#tmRoute .gm-actions button >> text=OsmAnd');
  const os = await p.evaluate(() => window.__opened[0]);
  assert(/^https:\/\/osmand\.net\/map\?pin=-8\.0585\d*,-34\.8848\d*#16\//.test(os), 'botão OsmAnd abre o destino no OsmAnd (' + os + ')');
  // no Android: abre direto no app OsmAnd
  const andr = await p.evaluate(() => { const calls = []; const old = window.AndroidBridge; window.AndroidBridge = { openInApp: (u, pk) => calls.push([u, pk]) }; openOsmAnd(-8.0585, -34.8848, 'Recife (PE)'); window.AndroidBridge = old; return calls; });
  assert(andr.length === 1 && (andr[0][0] === 'geo:-8.058500,-34.884800?q=-8.058500,-34.884800(Recife%20PE)' && andr[0][1] === 'net.osmand.plus,net.osmand'), 'no Android abre o OsmAnd instalado (OsmAnd+ ou grátis)');
  await p.evaluate(() => cancelRoute());

  // ---- Enter: busca completa (Nominatim), sem a sugestão "atrasada" por cima
  await p.click('#tmQuery'); await p.fill('#tmQuery', ''); await p.keyboard.type('posto ipi'); await p.keyboard.press('Enter');
  await p.waitForTimeout(3000);
  const nomQ = nom.map(x => new (require('url').URL)(x).searchParams.get('q'));
  assert(nomQ.filter(q => q === 'posto ipi').length === 2 && !ph.some(x => x.u.searchParams.get('q') === 'posto ipi'), 'Enter faz a busca completa e cancela a sugestão pendente');
  assert((await p.textContent('#tmResults')).includes('Nada encontrado') && !(await p.textContent('#tmResults')).includes('Photon'), 'resultado da busca completa não é trocado pelas sugestões');
  // a sugestão do Nominatim nunca é usada para autocompletar
  assert(!nom.some(x => x.includes('q=rec&') || x.includes('q=recif&')), 'Nominatim não é usado enquanto digita (política dele)');

  // ---- "Buscar ..." na lista de sugestões
  await p.click('#tmQuery'); await p.fill('#tmQuery', ''); await p.keyboard.type('recif'); await p.waitForFunction(() => !!document.querySelector('#tmResults .tm-more'), null, { timeout: 4000 });
  const nn = nom.length;
  await p.click('#tmResults .tm-more'); await p.waitForTimeout(2800);
  assert(nom.length === nn + 2, 'tocar em "Buscar" faz a busca completa');

  // ---- limpar fecha as sugestões
  await p.click('#tmClear'); await p.waitForTimeout(200);
  assert(await p.evaluate(() => $('tmResults').classList.contains('hidden') && $('tmQuery').value === ''), 'limpar fecha as sugestões');

  // ---- com chave da TomTom: sugestões da TomTom
  await p.evaluate(() => { APP.settings.tomtomKey = 'k123'; ttFail = { until: 0, why: '' }; acCache.clear(); });
  await p.click('#tmQuery'); await p.keyboard.type('shopping rec'); await p.waitForFunction(() => /Shopping Recife/.test($('tmResults').textContent), null, { timeout: 4000 });
  s = await sugg();
  const tu = tt[tt.length - 1];
  assert(tu.includes('/search/2/search/shopping%20rec.json') && tu.includes('typeahead=true') && tu.includes('countrySet=BR') && tu.includes('lat=-8.28') && tu.includes('language=pt-BR') && tu.includes('key=k123'), 'com a chave: sugestões da TomTom (typeahead, Brasil, posição aproximada)');
  assert(s.some(x => x.startsWith('🛒 Shopping Recife | Rua Padre Carapuceiro, 777 • Boa Viagem • Recife')) && s.some(x => x.startsWith('🏙️ Recife | Cidade')) && (await p.textContent('#tmResults')).includes('© TomTom'), 'sugestões da TomTom com tipo e endereço (' + s.join(' / ') + ')');
  // TomTom recusa: volta para o Photon
  ttStatus = 403;
  await p.fill('#tmQuery', ''); await p.keyboard.type('rec'); await p.waitForTimeout(2200);
  s = await sugg();
  assert(s[0] && s[0].startsWith('🏙️ Recife') && (await p.textContent('#tmResults')).includes('Photon'), 'chave recusada: sugestões voltam para o Photon');

  // ---- privacidade lista o Photon
  assert(await p.evaluate(() => privacyHtml().includes('photon.komoot.io') && privacyHtml().includes('cerca de 1 km')), 'Política de Privacidade lista o Photon (texto digitado e posição aproximada)');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
