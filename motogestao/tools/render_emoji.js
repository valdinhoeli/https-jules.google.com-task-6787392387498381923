// Renderiza o emoji 🏍️ em alta resolução (fundo transparente) para gerar os ícones.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 700, height: 700 } });
  await p.setContent('<html><body style="margin:0;background:transparent"><div id="e" style="font-size:520px;line-height:1;display:inline-block;font-family:\'Noto Color Emoji\'">🏍️</div></body></html>');
  await p.locator('#e').screenshot({ path: process.argv[2], omitBackground: true });
  await b.close();
})();
