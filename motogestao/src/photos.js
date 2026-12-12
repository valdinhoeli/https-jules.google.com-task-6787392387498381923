/* =====================================================
   FOTOS DAS PEÇAS (manutenção feita e compra de peça)
   Ficam só no aparelho, no IndexedDB (fora do localStorage, que é pequeno),
   reduzidas para ~1280 px em JPEG. Vão junto no arquivo de backup.
   ===================================================== */
const PHOTO_MAX = 3, PHOTO_PX = 1280, PHOTO_Q = 0.72;
const photoCache = {};      // id -> data URL (todas as fotos carregadas na abertura)
const formPhotos = {};      // fotos do formulário aberto: { rm: [ids], md: [...], exp: [...] }
let photoDbP = null, photoDbWarned = false;

function photoDb() {
  if (!photoDbP) photoDbP = new Promise(res => {
    try {
      const rq = indexedDB.open('mg5_photos', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('p');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = rq.onblocked = () => res(null);
    } catch (e) { res(null); }
  });
  return photoDbP;
}
async function photoStore(mode, fn) {
  const db = await photoDb();
  if (!db) return false;
  return new Promise(res => {
    try {
      const tx = db.transaction('p', mode);
      fn(tx.objectStore('p'));
      tx.oncomplete = () => res(true);
      tx.onerror = tx.onabort = () => res(false);
    } catch (e) { res(false); }
  });
}
async function photoPut(id, data) {
  photoCache[id] = data;
  const ok = await photoStore('readwrite', st => st.put(data, id));
  if (!ok && !photoDbWarned) { photoDbWarned = true; showToast('⚠️ Não deu para guardar a foto no aparelho (sem espaço?). Ela some ao fechar o app.', 'warning'); }
  return ok;
}
function photoDel(ids) {
  ids = ids.filter(id => id in photoCache);
  if (!ids.length) return;
  ids.forEach(id => { delete photoCache[id]; });
  photoStore('readwrite', st => ids.forEach(id => st.delete(id)));
}
async function photosLoad() {
  const db = await photoDb();
  if (!db) return;
  await new Promise(res => {
    try {
      const tx = db.transaction('p', 'readonly'), cur = tx.objectStore('p').openCursor();
      cur.onsuccess = () => { const c = cur.result; if (c) { photoCache[c.key] = c.value; c.continue(); } };
      tx.oncomplete = tx.onerror = tx.onabort = () => res();
    } catch (e) { res(); }
  });
}

/* Ids usados pelos registros (e pelo formulário aberto) */
function photoRefs() {
  const ref = new Set();
  // todos os veículos: as fotos dos que não estão em uso também são guardadas
  [allVehicleRecords('maintenance'), allVehicleRecords('expenses')].forEach(list => list.forEach(r => (r.photos || []).forEach(id => ref.add(id))));
  Object.values(formPhotos).forEach(ids => ids.forEach(id => ref.add(id)));
  return ref;
}
/* Apaga as fotos que nenhum registro usa mais (registro excluído, foto trocada, formulário cancelado) */
function gcPhotos() {
  if (!APP.user) return; // sem usuário os dados podem não estar carregados: não apaga nada
  const ref = photoRefs();
  photoDel(Object.keys(photoCache).filter(id => !ref.has(id)));
}
function photosForBackup() {
  const out = {}, ref = photoRefs();
  ref.forEach(id => { if (photoCache[id]) out[id] = photoCache[id]; });
  return out;
}
async function restoreBackupPhotos(photos) {
  if (!photos || typeof photos !== 'object') return 0;
  const ok = Object.entries(photos).filter(([id, d]) => /^ph\w+$/.test(id) && typeof d === 'string' && d.startsWith('data:image/'));
  for (const [id, d] of ok) await photoPut(id, d);
  return ok.length;
}
function photosSizeInfo() {
  const ids = [...photoRefs()].filter(id => photoCache[id]);
  const bytes = ids.reduce((s, id) => s + photoCache[id].length * 0.75, 0);
  return { n: ids.length, mb: bytes / 1048576 };
}

/* Reduz a foto da câmera (vários MB) para guardar no aparelho */
function compressPhoto(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, PHOTO_PX / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', PHOTO_Q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('imagem inválida')); };
    img.src = url;
  });
}

/* ---------- campo de fotos dos formulários ---------- */
function setFormPhotos(key, ids) { formPhotos[key] = (ids || []).filter(id => photoCache[id]).slice(0, PHOTO_MAX); renderPhotoField(key); }
function takeFormPhotos(key) { const ids = (formPhotos[key] || []).slice(); formPhotos[key] = []; return ids; }
function renderPhotoField(key) {
  const el = $(key + 'Photos');
  if (!el) return;
  const ids = formPhotos[key] || [];
  el.innerHTML = ids.map((id, i) => `<div class="ph-thumb"><img src="${photoCache[id]}" alt="Foto ${i + 1}" onclick="openPhotoViewer(formPhotos['${key}'],${i},'Foto da peça')"><button type="button" class="ph-del" onclick="removeFormPhoto('${key}',${i})" aria-label="Tirar foto ${i + 1}">✕</button></div>`).join('')
    + (ids.length < PHOTO_MAX ? `
      <label class="ph-add" data-busy="0"><span class="ph-ic">📷</span><span>Tirar foto</span><input type="file" accept="image/*" capture="environment" class="hidden" onchange="addFormPhoto('${key}',this)"></label>
      <label class="ph-add"><span class="ph-ic">🖼️</span><span>Galeria</span><input type="file" accept="image/*" multiple class="hidden" onchange="addFormPhoto('${key}',this)"></label>` : '')
    + `<p class="hint ph-hint">${ids.length ? `${ids.length} de ${PHOTO_MAX} • ` : ''}Peça nova e velha, nota fiscal ou a embalagem com o código. Fica só no celular.</p>`;
}
async function addFormPhoto(key, input) {
  const files = [...(input.files || [])];
  input.value = '';
  if (!files.length) return;
  const list = formPhotos[key] = formPhotos[key] || [];
  const room = PHOTO_MAX - list.length;
  if (files.length > room) showToast(`Até ${PHOTO_MAX} fotos por registro`, 'warning');
  const el = $(key + 'Photos');
  if (el) el.classList.add('busy');
  for (const f of files.slice(0, Math.max(0, room))) {
    try {
      const data = await compressPhoto(f), id = 'ph' + uid();
      await photoPut(id, data);
      list.push(id);
    } catch (e) { showToast('❌ Não deu para abrir essa foto', 'error'); }
  }
  if (el) el.classList.remove('busy');
  renderPhotoField(key);
}
function removeFormPhoto(key, i) {
  (formPhotos[key] || []).splice(i, 1);
  renderPhotoField(key);
}

/* ---------- miniatura na lista e visualizador ---------- */
function photoChip(c) {
  const ids = (c.photos || []).filter(id => photoCache[id]);
  if (!ids.length) return '';
  return `<button type="button" class="ph-chip" onclick="event.stopPropagation();openRecordPhotos('${c.src}',${c.id})" aria-label="Ver ${ids.length} foto(s)"><img src="${photoCache[ids[0]]}" alt="">${ids.length > 1 ? `<span>${ids.length}</span>` : ''}</button>`;
}
function openRecordPhotos(src, id) {
  const r = (APP[src] || []).find(x => x.id === id);
  if (!r) return;
  const ids = (r.photos || []).filter(pid => photoCache[pid]);
  if (ids.length) openPhotoViewer(ids, 0, `${r.type || r.desc || ''} • ${fmtDate(r.date)}`);
}
let photoView = null;
function openPhotoViewer(ids, i, caption) {
  ids = (ids || []).filter(id => photoCache[id]);
  if (!ids.length) return;
  photoView = { ids: ids.slice(), i: Math.max(0, Math.min(i || 0, ids.length - 1)), caption: caption || '' };
  let el = $('photoViewer');
  if (!el) {
    el = document.createElement('div');
    el.id = 'photoViewer'; el.className = 'ph-viewer';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Foto');
    el.onclick = e => { if (e.target === el) closePhotoViewer(); };
    document.body.appendChild(el);
  }
  renderPhotoViewer();
  el.classList.add('active');
}
function renderPhotoViewer() {
  const el = $('photoViewer'), v = photoView;
  if (!el || !v) return;
  const n = v.ids.length;
  el.innerHTML = `
    <img src="${photoCache[v.ids[v.i]]}" alt="Foto ${v.i + 1} de ${n}">
    <div class="ph-bar">
      <span>${escapeHtml(v.caption)}${n > 1 ? ` • ${v.i + 1}/${n}` : ''}</span>
      <button type="button" onclick="sharePhoto()" aria-label="Compartilhar">📤</button>
      <button type="button" onclick="closePhotoViewer()" aria-label="Fechar">✕</button>
    </div>
    ${n > 1 ? `<button type="button" class="ph-nav prev" onclick="stepPhoto(-1)" aria-label="Anterior">‹</button><button type="button" class="ph-nav next" onclick="stepPhoto(1)" aria-label="Próxima">›</button>` : ''}`;
}
function stepPhoto(d) { if (!photoView) return; const n = photoView.ids.length; photoView.i = (photoView.i + d + n) % n; renderPhotoViewer(); }
function closePhotoViewer() { const el = $('photoViewer'); if (el) el.classList.remove('active'); photoView = null; }
/* Mandar a foto (ex.: para a loja conferir a peça) */
async function sharePhoto() {
  if (!photoView) return;
  const data = photoCache[photoView.ids[photoView.i]], name = `peca_${todayStr()}.jpg`;
  if (IS_ANDROID && window.AndroidBridge.shareFileBase64) { window.AndroidBridge.shareFileBase64(name, 'image/jpeg', data.split(',')[1]); return; }
  try {
    const blob = await (await fetch(data)).blob(), file = new File([blob], name, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Foto da peça' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = data; a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
document.addEventListener('keydown', e => {
  if (!photoView) return;
  if (e.key === 'Escape') closePhotoViewer();
  else if (e.key === 'ArrowRight') stepPhoto(1);
  else if (e.key === 'ArrowLeft') stepPhoto(-1);
});

/* Carrega as fotos ao abrir o app e redesenha as listas com as miniaturas */
document.addEventListener('DOMContentLoaded', () => {
  photosLoad().then(() => {
    gcPhotos();
    try { if (APP.user) { renderMaintenanceHistory(); renderExpenses(); renderHistory(); updateDashboard(); } } catch (e) {}
  });
});
