// Testa a busca de destino: quem está em Caruaru e pesquisa "recife" vê Recife (a capital) primeiro,
// não a "Rua Recife" da própria cidade; lugares com o mesmo nome perto de você vêm antes; tipo de cada
// resultado; lista parcial com o que está perto; busca nova cancela a anterior.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
const J = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const CARUARU = { latitude: -8.2833, longitude: -35.9761 };

// respostas no formato jsonv2 do Nominatim
const PLACES = {
  near: {
    recife: [
      { osm_type: 'way', osm_id: 11, lat: '-8.2851', lon: '-35.9702', name: 'Rua Recife', category: 'highway', type: 'residential', addresstype: 'road', place_rank: 26, importance: 0.0533, address: { road: 'Rua Recife', suburb: 'Maurício de Nassau', city: 'Caruaru', state: 'Pernambuco' } },
      { osm_type: 'way', osm_id: 12, lat: '-8.2852', lon: '-35.9708', name: 'Rua Recife', category: 'highway', type: 'residential', addresstype: 'road', place_rank: 26, importance: 0.0533, address: { road: 'Rua Recife', suburb: 'Maurício de Nassau', city: 'Caruaru', state: 'Pernambuco' } }
    ],
    'posto shell': [
      { osm_type: 'node', osm_id: 21, lat: '-8.2790', lon: '-35.9700', name: 'Posto Shell', category: 'amenity', type: 'fuel', addresstype: 'amenity', place_rank: 30, importance: 0.00001, address: { road: 'Avenida Agamenon Magalhães', city: 'Caruaru', state: 'Pernambuco' } }
    ]
  },
  br: {
    recife: [
      { osm_type: 'way', osm_id: 13, lat: '-9.39', lon: '-40.50', name: 'Rua Recife', category: 'highway', type: 'residential', addresstype: 'road', place_rank: 26, importance: 0.0533, address: { road: 'Rua Recife', city: 'Petrolina', state: 'Pernambuco' } },
      { osm_type: 'relation', osm_id: 304095, lat: '-8.0584933', lon: '-34.8848193', name: 'Recife', category: 'boundary', type: 'administrative', addresstype: 'city', place_rank: 16, importance: 0.6863, address: { city: 'Recife', state: 'Pernambuco', country: 'Brasil' } },
      { osm_type: 'node', osm_id: 14, lat: '-8.0', lon: '-34.9', name: 'Aeroporto Internacional do Recife', category: 'aeroway', type: 'aerodrome', addresstype: 'aeroway', place_rank: 30, importance: 0.42, address: { city: 'Recife', state: 'Pernambuco' } }
    ],
    'posto shell': [
      { osm_type: 'node', osm_id: 22, lat: '-8.05', lon: '-34.90', name: 'Posto Shell', category: 'amenity', type: 'fuel', addresstype: 'amenity', place_rank: 30, importance: 0.00001, address: { road: 'Avenida Boa Viagem', city: 'Recife', state: 'Pernambuco' } },
      { osm_type: 'node', osm_id: 21, lat: '-8.2790', lon: '-35.9700', name: 'Posto Shell', category: 'amenity', type: 'fuel', addresstype: 'amenity', place_rank: 30, importance: 0.00001, address: { road: 'Avenida Agamenon Magalhães', city: 'Caruaru', state: 'Pernambuco' } }
    ],
    pernambuco: [
      { osm_type: 'relation', osm_id: 41, lat: '-8.4', lon: '-37.9', name: 'Pernambuco', category: 'boundary', type: 'administrative', addresstype: 'state', place_rank: 8, importance: 0.72, address: { state: 'Pernambuco', country: 'Brasil' } }
    ]
  }
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Recife', locale: 'pt-BR' });
  await ctx.route('https://tiles.openfreemap.org/**', r => r.abort());
  await ctx.route('https://server.arcgisonline.com/**', r => r.abort());
  const req = [];
  let slow = 0;
  await ctx.route('https://nominatim.openstreetmap.org/**', async r => {
    const u = new (require('url').URL)(r.request().url()); req.push(u);
    const q = (u.searchParams.get('q') || '').toLowerCase(), near = u.searchParams.get('bounded') === '1';
    if (slow && !near) await new Promise(res => setTimeout(res, slow));
    r.fulfill(J((near ? PLACES.near : PLACES.br)[q] || []));
  });
  await ctx.grantPermissions(['geolocation'], { origin: 'http://127.0.0.1:8765' });
  await ctx.setGeolocation({ ...CARUARU, accuracy: 10 });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.goto(URL);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('.auth-tab:nth-child(2)');
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]'); await p.waitForTimeout(200);
  await p.click('.tab-item[data-page=rides]'); await p.waitForTimeout(800);
  const results = () => p.evaluate(() => [...document.querySelectorAll('#tmResults .tm-result:not(.muted)')].map(b => ({ ico: b.querySelector('.tm-r-ico').textContent, main: b.querySelector('.tm-r-main').textContent, sub: b.querySelector('.tm-r-sub').textContent })));
  const search = async q => { await p.fill('#tmQuery', q); await p.press('#tmQuery', 'Enter'); };
  const done = () => p.waitForFunction(() => !!document.querySelector('#tmResults .tm-result-foot') || /Nada encontrado/.test($('tmResults').textContent), null, { timeout: 8000 });

  // ---- "recife" estando em Caruaru
  slow = 1500;
  await search('recife');
  await p.waitForFunction(() => /Rua Recife/.test($('tmResults').textContent), null, { timeout: 5000 });
  const part = await p.textContent('#tmResults');
  assert(part.includes('Procurando também em outras cidades'), 'mostra logo o que achou perto e avisa que continua procurando');
  await done();
  slow = 0;
  let r = await results();
  const qs = req.slice(-2);
  assert(qs[0].searchParams.get('bounded') === '1' && qs[0].searchParams.get('viewbox') && qs[1].searchParams.get('bounded') === '0' && !qs[1].searchParams.get('viewbox') && qs[1].searchParams.get('countrycodes') === 'br', 'busca perto de você E no Brasil todo (sem puxar para perto)');
  assert(r[0].main === 'Recife' && r[0].ico === '🏙️' && r[0].sub.startsWith('Cidade • Pernambuco'), 'pesquisa "recife" em Caruaru: Recife (a capital) em 1º (' + r.map(x => x.main).join(' | ') + ')');
  assert(r.filter(x => x.main === 'Rua Recife' && x.sub.includes('Caruaru')).length === 1, 'as duas partes da "Rua Recife" de Caruaru aparecem uma vez só');
  assert(r.some(x => x.ico === '🛣️' && x.main === 'Rua Recife') && r.some(x => x.ico === '✈️'), 'cada resultado com o ícone do tipo (cidade, rua, aeroporto)');
  const iRuaPerto = r.findIndex(x => x.main === 'Rua Recife' && x.sub.includes('Caruaru')), iRuaLonge = r.findIndex(x => x.main === 'Rua Recife' && x.sub.includes('Petrolina'));
  assert(iRuaPerto < iRuaLonge, 'mesmo nome de rua: a de perto antes da de longe');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/search_recife.png' });
  // escolher Recife traça a rota até a cidade
  await ctx.route('https://routing.openstreetmap.de/**', rr => rr.fulfill(J({ code: 'Ok', waypoints: [{ name: '' }, { name: 'Recife' }], routes: [{ distance: 135000, duration: 6000, geometry: '~p~p@~p~p@', legs: [{ steps: [] }] }] })));
  await ctx.route('https://overpass-api.de/**', rr => rr.fulfill(J({ elements: [] })));
  await p.click('#tmResults .tm-result >> nth=0'); await p.waitForTimeout(600);
  assert(await p.evaluate(() => tm.plan && tm.plan.dest.name === 'Recife' && Math.abs(tm.plan.dest.lat + 8.058) < 0.01), 'escolher Recife leva até a capital');
  await p.evaluate(() => cancelRoute());

  // ---- "posto shell": o de perto primeiro, sem repetir o mesmo posto das duas buscas
  await search('posto shell'); await done();
  r = await results();
  assert(r.length === 2 && r[0].sub.includes('Caruaru') && r[0].ico === '⛽' && r[1].sub.includes('Recife'), 'lugar com o mesmo nome: o mais perto primeiro e sem repetir (' + r.map(x => x.sub).join(' | ') + ')');

  // ---- estado
  await search('pernambuco'); await done();
  r = await results();
  assert(r[0].main === 'Pernambuco' && r[0].ico === '🗺️' && r[0].sub.startsWith('Estado'), 'estado aparece como Estado');

  // ---- busca nova cancela a anterior
  slow = 1500;
  await search('recife'); await p.waitForTimeout(300);
  await search('posto shell');
  await done(); await p.waitForTimeout(1800);
  slow = 0;
  r = await results();
  assert(r.every(x => x.main === 'Posto Shell'), 'pesquisar de novo antes de terminar mostra só a pesquisa nova');

  // ---- escolher um resultado de perto antes de terminar a busca no país todo: a lista não volta
  slow = 1500;
  await search('recife');
  await p.waitForFunction(() => /Procurando também/.test($('tmResults').textContent), null, { timeout: 5000 });
  await p.click('#tmResults .tm-result >> nth=0'); await p.waitForTimeout(2200);
  slow = 0;
  assert(await p.evaluate(() => $('tmResults').classList.contains('hidden') && !!tm.plan && tm.plan.dest.name === 'Rua Recife'), 'escolheu antes de terminar: a lista não reaparece por cima');
  await p.evaluate(() => cancelRoute());

  // ---- nada encontrado e sem posição conhecida
  await search('xyzxyz'); await done();
  assert((await p.textContent('#tmResults')).includes('Nada encontrado'), 'nada encontrado: dica de como pesquisar');
  await p.evaluate(() => { tm.pos = null; });
  const n0 = req.length;
  await search('recife'); await done();
  r = await results();
  assert(req.length === n0 + 1 && req[req.length - 1].searchParams.get('countrycodes') === 'br' && r[0].main === 'Recife' && !r[0].sub.includes(' a '), 'sem GPS: busca só no Brasil todo, sem distância');

  // ---- texto com acento e maiúsculas
  assert(await p.evaluate(() => normTxt('São José dos Campos') === 'sao jose dos campos' && placeScore({ name: 'Recife', category: 'boundary', type: 'administrative', addresstype: 'city', place_rank: 16, importance: 0.68 }, 'RECIFE', 130000) > placeScore({ name: 'Rua Recife', category: 'highway', addresstype: 'road', importance: 0.05 }, 'recife', 500)), 'maiúsculas e acentos não atrapalham');

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
