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

## Versão 1.2 – karaokê acompanhando a música

- `LyricsFetcher.java` (novo): substitui a busca antiga no LRCLIB. Antes, o app aceitava
  qualquer gravação com até 15 s de diferença de duração e não conferia título nem artista,
  então podia pegar a letra de outra versão (ao vivo, remix) ou de outra música com o mesmo
  nome, e o karaokê ficava fora de tempo. Agora confere título e artista, escolhe a
  gravação com a duração mais próxima, faz uma 2ª busca se não achar uma boa, limpa
  "(Official Video)", número de faixa, "feat." e entende "Artista - Música" no nome do arquivo.
- O cache de letras baixadas passou a ser `lyrics-cache2`, para as letras erradas da busca
  antiga serem buscadas de novo.
- Sincronia manual: toque duas vezes no verso que está sendo cantado e a letra se ajusta
  na hora (o ajuste fica salvo por música). `PlayerActivity.syncLyricsBy(long)` foi
  adicionado em smali para isso.
- Letras sem marcação de tempo mostram um aviso, em vez de parecerem um karaokê travado.
- O menu da letra ganhou "Como sincronizar a letra".

## Versão 1.3 – letra corre mesmo sem marcação de tempo

- `LyricsTiming.java` (novo): letras simples (embutidas no MP3, .lrc/.txt sem tempos ou
  "plainLyrics" do LRCLIB) ficavam paradas. Agora o app calcula os tempos pela duração
  da música e pelo tamanho de cada verso, e a letra corre como karaokê ("Tempo estimado").
  Toque duplo num verso fixa aquele verso no tempo atual; os demais são interpolados
  entre os versos fixados. Os versos fixados ficam salvos por letra.
- Menu da letra: "Apagar versos fixados desta letra" (quando houver).
- `PlayerActivity.lyricsDurationMs()` adicionado em smali (duração para a estimativa).
- `LyricsFetcher`: aceita letra sincronizada com até 45 s de diferença de duração quando o
  artista confere (antes caía para a letra simples, que ficava parada); a sincronia fina é
  feita com toque duplo. Cache de letras baixadas passou para `lyrics-cache3`.
