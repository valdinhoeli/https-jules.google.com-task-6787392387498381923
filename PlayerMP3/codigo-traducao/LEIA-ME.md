# Tradução de letras – PlayerMP3 1.1

Mudanças feitas sobre o APK original (`com.exemplo.playermp3`):

- `LyricsTranslator.java` (novo): escolha do idioma, tradução online e cache em
  `files/lyrics-trans/` (a tradução fica disponível offline depois da 1ª vez).
  Usa o Google Tradutor (endpoint público `translate.googleapis.com`) e, se falhar,
  o MyMemory como alternativa.
- `LyricsView.java` (reescrita): desenha a tradução em itálico, menor, logo abaixo
  de cada verso; na linha atual a tradução acompanha a cor de destaque.
  Linhas já no idioma escolhido não repetem a tradução.
- `PlayerActivity.lyricsMenu()` (smali): uma linha a mais chama
  `LyricsTranslator.addMenuItem(this, labels, acts)` para incluir
  "Tradução da letra: …" no menu da letra.

Como usar: na tela do player, segure o dedo sobre a letra → "Tradução da letra" →
escolha o idioma (ou "Desligada").
