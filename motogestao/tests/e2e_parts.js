// Testa as fotos das peças (manutenção e compra de peça), a página de lojas e o manual de pequenos reparos.
// Requer servidor estático em http://127.0.0.1:8765 servindo a pasta www/.
const { chromium } = require('playwright');
const zlib = require('zlib');
const URL = 'http://127.0.0.1:8765/index.html';
const SHOTS = process.env.SHOTS_DIR || '';
const assert = (c, m) => { if (!c) { console.log('❌', m); process.exitCode = 1; } else console.log('✅', m); };
// PNG com faixas de cor (simula a foto de uma peça)
function png(w, h, colors) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = colors[Math.floor(x / w * colors.length)], o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const photo = (name, colors, w = 2400, h = 1600) => ({ name, mimeType: 'image/png', buffer: png(w, h, colors) });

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
  await p.fill('#regName', 'Ana'); await p.fill('#regEmail', 'ana@x.com'); await p.fill('#regPass', 'segredo1'); await p.check('input[name=regAge][value=adult]'); await p.check('#regTerms');
  await p.click('#registerForm button[type=submit]');
  await p.waitForTimeout(150);
  await p.evaluate(() => { Object.assign(APP.settings, { model: 'Honda CG 160 Fan', year: 2020, currentKm: 12000 }); persist(); });
  const idbKeys = () => p.evaluate(() => new Promise(res => { const rq = indexedDB.open('mg5_photos', 1); rq.onsuccess = () => { const k = rq.result.transaction('p').objectStore('p').getAllKeys(); k.onsuccess = () => { res(k.result.sort()); rq.result.close(); }; }; }));

  // ---- foto no "Serviço feito" (troca de óleo)
  const oilId = await p.evaluate(() => APP.maintenanceItems.find(i => i.name === 'Troca de Óleo').id);
  await p.evaluate(id => { navigateTo('maintenance'); openMarkDone(id); }, oilId); await p.waitForTimeout(150);
  const field = await p.evaluate(() => ({ cam: !!document.querySelector('#mdPhotos input[capture="environment"][accept="image/*"]'), gal: !!document.querySelector('#mdPhotos input[multiple][accept="image/*"]:not([capture])') }));
  assert(field.cam && field.gal, 'campo de foto no serviço feito: câmera e galeria');
  await p.setInputFiles('#mdPhotos input[multiple]', [photo('oleo_velho.png', [[60, 40, 20], [200, 160, 40]]), photo('nota.png', [[250, 250, 250], [20, 20, 20]])]);
  await p.waitForTimeout(700);
  const thumbs = await p.evaluate(() => ({ n: document.querySelectorAll('#mdPhotos .ph-thumb img').length, ids: formPhotos.md.slice(), sizes: formPhotos.md.map(id => photoCache[id].length) }));
  const dims = await p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = photoCache[formPhotos.md[0]]; }));
  assert(thumbs.n === 2 && thumbs.ids.length === 2, 'duas fotos aparecem no formulário');
  assert(dims[0] === 1280 && dims[1] === 853 && thumbs.sizes.every(s => s < 300000), `foto reduzida para guardar (${dims.join('x')}, ${thumbs.sizes.map(s => Math.round(s / 1024) + ' KB').join(', ')})`);
  await p.click('#mdPhotos .ph-thumb img >> nth=0'); await p.waitForTimeout(100);
  assert(await p.evaluate(() => $('photoViewer').classList.contains('active') && $('photoViewer').querySelector('img').src.startsWith('data:image/jpeg')), 'tocar na miniatura abre a foto grande');
  await p.click('#photoViewer button[aria-label="Fechar"]');
  await p.fill('#mdValue', '45'); await p.fill('#mdKm', '12000'); await p.fill('#mdPlace', 'Oficina do Zé');
  await p.click('#modalMarkDone button[type=submit]'); await p.waitForTimeout(300);
  const rec = await p.evaluate(() => APP.maintenance[APP.maintenance.length - 1]);
  assert(rec.type === 'Troca de Óleo' && rec.photos && rec.photos.length === 2 && JSON.stringify(rec.photos) === JSON.stringify(thumbs.ids), 'manutenção salva com as 2 fotos');
  assert(JSON.stringify(await idbKeys()) === JSON.stringify(thumbs.ids.slice().sort()) && !(await p.evaluate(() => localStorage.getItem('mg5_state'))).includes('data:image'), 'fotos guardadas no aparelho (IndexedDB), fora do localStorage');
  await p.evaluate(() => switchMaintTab(1, document.querySelectorAll('#page-maintenance .tab')[1])); await p.waitForTimeout(100);
  const chip = await p.evaluate(() => { const c = document.querySelector('#maintHistory .ph-chip'); return c ? { img: !!c.querySelector('img'), n: c.textContent.trim() } : null; });
  assert(chip && chip.img && chip.n === '2', 'histórico mostra a miniatura com o número de fotos');
  await p.click('#maintHistory .ph-chip'); await p.waitForTimeout(100);
  let view = await p.evaluate(() => $('photoViewer').textContent);
  assert(view.includes('Troca de Óleo') && view.includes('1/2'), 'foto do registro com nome, data e contador');
  await p.click('#photoViewer .ph-nav.next'); await p.waitForTimeout(50);
  assert((await p.evaluate(() => $('photoViewer').textContent)).includes('2/2'), 'passa para a próxima foto');
  await p.keyboard.press('Escape');
  assert(await p.evaluate(() => !$('photoViewer').classList.contains('active')), 'Esc fecha a foto');
  if (SHOTS) { await p.evaluate(id => openRecordPhotos('maintenance', id), rec.id); await p.waitForTimeout(150); await p.screenshot({ path: SHOTS + '/photo_viewer.png' }); await p.evaluate(() => closePhotoViewer()); }

  // ---- editar: tirar uma foto apaga do aparelho
  await p.evaluate(id => openRegisterMaint(id), rec.id); await p.waitForTimeout(150);
  assert(await p.evaluate(() => document.querySelectorAll('#rmPhotos .ph-thumb').length === 2), 'editar mostra as fotos do registro');
  if (SHOTS) { await p.evaluate(() => { document.querySelector('#modalRegisterMaint .modal').scrollTop = 9999; }); await p.screenshot({ path: SHOTS + '/photo_form.png' }); }
  await p.click('#rmPhotos .ph-del >> nth=1');
  await p.click('#modalRegisterMaint button[type=submit]'); await p.waitForTimeout(300);
  const after = await p.evaluate(id => APP.maintenance.find(m => m.id === id).photos, rec.id);
  assert(after.length === 1 && after[0] === thumbs.ids[0], 'foto tirada no editar');
  assert(JSON.stringify(await idbKeys()) === JSON.stringify([thumbs.ids[0]]), 'foto que saiu do registro é apagada do aparelho');

  // ---- compra de peça (despesa) com foto pela câmera
  await p.evaluate(() => { navigateTo('expenses'); openNewExpense(); }); await p.waitForTimeout(150);
  assert(await p.evaluate(() => $('expCategory').value === 'pecas' && document.querySelectorAll('#expPhotos .ph-add').length === 2), 'compra de peça tem o campo de foto');
  await p.setInputFiles('#expPhotos input[capture]', photo('pastilha.png', [[90, 90, 90], [180, 60, 40]], 1000, 1000));
  await p.waitForTimeout(500);
  await p.fill('#expDesc', 'Pastilha de freio dianteira'); await p.fill('#expValue', '38');
  await p.click('#modalNewExpense button[type=submit]'); await p.waitForTimeout(300);
  const ex = await p.evaluate(() => APP.expenses[APP.expenses.length - 1]);
  assert(ex.desc === 'Pastilha de freio dianteira' && ex.photos && ex.photos.length === 1, 'compra de peça salva com a foto');
  assert(await p.evaluate(() => !!document.querySelector('#expensesList .ph-chip img')), 'lista de despesas mostra a miniatura');
  // registro sem foto não guarda a lista vazia
  await p.evaluate(() => openNewExpense()); await p.fill('#expDesc', 'Estacionamento'); await p.fill('#expValue', '10');
  await p.evaluate(() => { $('expCategory').value = 'estacionamento'; });
  await p.click('#modalNewExpense button[type=submit]'); await p.waitForTimeout(200);
  assert(await p.evaluate(() => !('photos' in APP.expenses[APP.expenses.length - 1])), 'registro sem foto não guarda campo vazio');

  // ---- cancelar o formulário com foto nova: a foto some na próxima abertura do app
  await p.evaluate(id => openMarkDone(id), oilId); await p.waitForTimeout(100);
  await p.setInputFiles('#mdPhotos input[multiple]', photo('cancelada.png', [[0, 0, 255]], 400, 300)); await p.waitForTimeout(400);
  await p.evaluate(() => closeModal('modalMarkDone'));
  assert((await idbKeys()).length === 3, 'foto do formulário cancelado ainda guardada até reabrir o app');

  // ---- reabrir o app: fotos continuam, órfã apagada
  await p.reload(); await p.waitForTimeout(600);
  const kept = await idbKeys();
  assert(kept.length === 2 && kept.includes(thumbs.ids[0]) && kept.includes(ex.photos[0]), 'ao reabrir: fotos dos registros continuam e a do formulário cancelado é apagada');
  await p.evaluate(() => navigateTo('expenses')); await p.waitForTimeout(150);
  assert(await p.evaluate(() => !!document.querySelector('#expensesList .ph-chip img')), 'miniatura aparece depois de reabrir');

  // ---- backup leva as fotos e a restauração devolve
  const bk = await p.evaluate(() => JSON.parse(getBackupJSON()));
  assert(bk.photos && Object.keys(bk.photos).length === 2 && bk.photos[ex.photos[0]].startsWith('data:image/jpeg'), 'backup inclui as fotos das peças');
  await p.evaluate(() => new Promise(res => { photoDel(Object.keys(photoCache)); setTimeout(res, 200); }));
  assert((await idbKeys()).length === 0, 'fotos apagadas (simula outro celular)');
  await p.evaluate(text => restoreBackup(text), JSON.stringify(bk)); await p.waitForTimeout(500);
  assert((await idbKeys()).length === 2 && await p.evaluate(id => !!photoCache[id], ex.photos[0]), 'restaurar o backup devolve as fotos');

  // ---- excluir o registro apaga a foto
  await p.evaluate(id => deleteRecord('expenses', id), ex.id); await p.waitForTimeout(300);
  assert(JSON.stringify(await idbKeys()) === JSON.stringify([thumbs.ids[0]]), 'excluir a compra apaga a foto dela');

  // ---- menu: manual e lojas
  const menu = await p.evaluate(() => ['repairs', 'shops'].map(pg => !!document.querySelector(`.drawer-nav-item[data-page="${pg}"]`)));
  assert(menu.every(Boolean), 'menu tem "Manual de reparos" e "Lojas de peças"');
  await p.evaluate(() => navigateTo('maintenance')); await p.waitForTimeout(100);
  await p.click('.maint-links button >> nth=1'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => currentPage === 'shops' && $('headerTitle').textContent === 'Lojas de peças'), 'atalho da Manutenção abre as lojas');

  // ---- lojas: busca com o modelo da moto
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; });
  await p.fill('#shopQuery', 'pastilha de freio dianteira');
  for (const id of ['ml', 'amazon', 'magalu', 'shopping']) await p.evaluate(i => shopSearch(i), id);
  let op = await p.evaluate(() => window.__opened);
  assert(op[0] === 'https://lista.mercadolivre.com.br/pastilha-de-freio-dianteira-honda-cg-160-fan', 'busca no Mercado Livre com o modelo (' + op[0] + ')');
  assert(op[1] === 'https://www.amazon.com.br/s?k=pastilha%20de%20freio%20dianteira%20Honda%20CG%20160%20Fan' && op[2] === 'https://www.magazineluiza.com.br/busca/pastilha+de+freio+dianteira+Honda+CG+160+Fan/' && op[3].startsWith('https://www.google.com/search?tbm=shop&q=pastilha'), 'busca na Amazon, Magalu e comparador de preços');
  await p.click('.shop-model input'); // sem o modelo
  await p.evaluate(() => shopSearch('ml'));
  op = await p.evaluate(() => window.__opened);
  assert(op[4] === 'https://lista.mercadolivre.com.br/pastilha-de-freio-dianteira', 'desmarcar "minha moto" busca só a peça');
  await p.evaluate(() => { shopDealer(); shopVideos(); shopReputation('Mercado Livre'); });
  op = await p.evaluate(() => window.__opened);
  assert(op[5] === 'https://www.google.com/maps/search/concession%C3%A1ria%20Honda%20motos' && op[6].startsWith('https://www.youtube.com/results?search_query=como%20trocar%20pastilha') && op[7] === 'https://www.google.com/search?q=%22Mercado%20Livre%22%20reclame%20aqui', 'concessionária da marca perto, vídeo e reputação no Reclame Aqui');
  const shopTxt = await p.textContent('#shopsContent');
  assert(shopTxt.includes('Honda Motos') && shopTxt.includes('art. 49') && shopTxt.includes('Inmetro') && shopTxt.includes('Pix'), 'site oficial da marca e dicas para não cair em golpe');
  // minhas lojas
  await p.fill('#shopName', 'Moto Peças do Bairro'); await p.fill('#shopLink', '(11) 98888-7777'); await p.fill('#shopNote', 'Bom preço em pneu');
  await p.click('.shop-form button[type=submit]'); await p.waitForTimeout(100);
  await p.fill('#shopName', 'Loja Online X'); await p.fill('#shopLink', 'lojax.com.br/motos');
  await p.click('.shop-form button[type=submit]'); await p.waitForTimeout(100);
  await p.fill('#shopName', 'Link ruim'); await p.fill('#shopLink', 'não é link');
  await p.click('.shop-form button[type=submit]'); await p.waitForTimeout(100);
  const shops = await p.evaluate(() => APP.shops.map(s => [s.name, s.link]));
  assert(JSON.stringify(shops) === JSON.stringify([['Moto Peças do Bairro', 'tel:11988887777'], ['Loja Online X', 'https://lojax.com.br/motos']]), 'salva minhas lojas (telefone vira ligação, site ganha https, link inválido recusado)');
  await p.click('#shopsContent .shop-acts .btn-primary >> text=Ligar');
  op = await p.evaluate(() => window.__opened);
  assert(op[op.length - 1] === 'tel:11988887777', 'botão Ligar da loja salva');
  await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => navigateTo('shops')); await p.waitForTimeout(150);
  assert((await p.textContent('#shopsContent')).includes('Moto Peças do Bairro'), 'minhas lojas continuam depois de reabrir');
  await p.evaluate(() => deleteShop(APP.shops[1].id)); await p.waitForTimeout(50);
  assert(await p.evaluate(() => APP.shops.length === 1), 'tirar loja da lista');
  if (SHOTS) { await p.evaluate(() => { document.querySelector('.app-main').scrollTop = 0; document.querySelectorAll('.toast').forEach(t => t.remove()); }); await p.screenshot({ path: SHOTS + '/shops.png' }); }

  // ---- manual de pequenos reparos
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; navigateTo('repairs'); }); await p.waitForTimeout(150);
  const rp = await p.evaluate(() => ({ n: document.querySelectorAll('#repairsContent details.repair').length, txt: $('repairsContent').textContent }));
  assert(rp.n === 12 && rp.txt.includes('Honda CG 160 Fan') && rp.txt.includes('Antes de começar') && rp.txt.includes('art. 40') && rp.txt.includes('art. 21') && rp.txt.includes('90 dias'), `manual com ${rp.n} reparos, segurança e direitos na oficina`);
  await p.click('#repair-oleo summary'); await p.waitForTimeout(100);
  const oleo = await p.evaluate(() => ({ open: $('repair-oleo').open, txt: $('repair-oleo').textContent }));
  assert(oleo.open && oleo.txt.includes('bujão') && oleo.txt.includes('JASO') && oleo.txt.includes('Leve à oficina'), 'abre o passo a passo da troca de óleo');
  await p.click('#repair-oleo button >> text=Ver vídeo');
  op = await p.evaluate(() => window.__opened);
  assert(op[0] === 'https://www.youtube.com/results?search_query=' + encodeURIComponent('como trocar o óleo do motor Honda CG 160 Fan'), 'vídeo do reparo para o modelo');
  await p.click('#repair-oleo button >> text=Fiz, registrar'); await p.waitForTimeout(150);
  const reg = await p.evaluate(() => ({ open: $('modalRegisterMaint').classList.contains('active'), type: $('rmType').value, place: $('rmPlace').value, photo: document.querySelectorAll('#rmPhotos .ph-add').length }));
  assert(reg.open && reg.type === 'Troca de Óleo' && reg.place === 'Eu mesmo' && reg.photo === 2, '"Fiz, registrar" abre o registro com o serviço, "Eu mesmo" e a foto');
  await p.evaluate(() => closeModal('modalRegisterMaint'));
  await p.click('#repair-oleo button >> text=Comprar peça'); await p.waitForTimeout(200);
  assert(await p.evaluate(() => currentPage === 'shops' && $('shopQuery').value === 'óleo de moto 4 tempos'), '"Comprar peça" abre as lojas já com a peça');
  await p.evaluate(() => navigateTo('repairs')); await p.waitForTimeout(100);
  await p.click('#repairsContent button >> text=Manual oficial');
  op = await p.evaluate(() => window.__opened);
  assert(op[op.length - 1].includes('manual%20do%20propriet%C3%A1rio%20Honda%20CG%20160%20Fan%202020'), 'atalho para o manual oficial do modelo');
  // PDF: mesma janela de impressão do relatório
  await p.evaluate(() => { window.__doc = ''; window.open = () => ({ document: { write: h => { window.__doc += h; }, close() {} } }); });
  await p.click('#repairsContent button >> text=Baixar em PDF'); await p.waitForTimeout(100);
  const pdf = await p.evaluate(() => window.__doc);
  assert(pdf.includes('Manual de pequenos reparos') && pdf.includes('Honda CG 160 Fan') && (pdf.match(/class="repair"/g) || []).length === 12 && pdf.includes('art. 49') && pdf.includes('window.print()'), 'gera o PDF do manual com os 12 reparos e os direitos');
  if (SHOTS) { await p.evaluate(() => { document.querySelector('.app-main').scrollTop = 0; $('repair-corrente').open = true; document.querySelectorAll('.toast').forEach(t => t.remove()); }); await p.screenshot({ path: SHOTS + '/repairs.png' }); }

  assert(errors.length === 0, 'sem erros JS ' + errors.join(' | '));
  await b.close();
})();
