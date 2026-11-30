# QA: Marcos (listas IPTV, classificação, Xtream, XMLTV, esportes, classificação etária)

**Perfil:** técnico que monta e revende listas IPTV há 10 anos. Só testes JVM, sem emulador.
**Arquivo de teste:** `app/src/test/java/com/iptv/player4k/qa/MarcosListasTest.kt` (37 testes, cerca de 1.130 combinações de entrada contando as matrizes)
**Execução:** `flock … ./gradlew -q testReleaseUnitTest --tests 'com.iptv.player4k.qa.MarcosListasTest'`: **37 executados, 24 passaram, 13 falharam**. Todas as 13 falhas foram conferidas no código e são defeitos reais do app, não erro de teste.
**Evidência:** `/tmp/claude-0/-home-user-https-jules-google-com-task-6787392387498381923/67fba44d-5a0a-555a-9933-6e313064494c/scratchpad/qa/marcos-listas/TEST-com.iptv.player4k.qa.MarcosListasTest.xml`
Nenhum arquivo em `app/src/main` foi alterado.

## Resumo

| Gravidade | Qtde | Defeitos |
|---|---|---|
| CRÍTICA | 0 | — |
| ALTA | 0 | — |
| MÉDIA | 7 | D01, D02, D03, D04, D05, D06, D07 |
| BAIXA | 5 | D08, D09, D10, D11, D12 |

---

## Casos de teste

### 1. M3U (`M3uParser.parse`)

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| m3u01 | BOM + CRLF + linhas em branco; lista sem `#EXTM3U` com BOM direto no `#EXTINF`; fim de linha só `\r` | 1 canal por caso, nome, grupo e tvg-id corretos | igual | PASSOU |
| m3u02 | Vírgula dentro de `tvg-name`/`group-title` entre aspas duplas e vírgula no título ("CNN Brasil, HD", "Filme, O Retorno (2020)") | título e grupo inteiros | igual | PASSOU |
| m3u03 | Atributos com **aspas simples** (`group-title='Abertos, Brasil'`, tvg-id, tvg-logo) | nome "Globo SP", grupo, tvg-id e logo lidos | nome **"Brasil',Globo SP"**, grupo/logo/tvg-id perdidos | **FALHOU (D04)** |
| m3u04 | Atributos **sem aspas** (`tvg-id=sbt.br group-title=Abertos`) | grupo "Abertos", tvg-id lido | grupo "Sem grupo", tvg-id nulo | **FALHOU (D04)** |
| m3u05 | `tvg-id/tvg-name/tvg-logo/group-title` vazios ou só com espaços; `#EXTGRP` depois do `#EXTINF`; nome tirado da URL com `?token=` | voltam para o padrão: nome da URL, "Sem grupo", `#EXTGRP`, logo nulo | igual | PASSOU |
| m3u06 | `#EXTGRP` antes do `#EXTINF`, `catchup`/`catchup-source` com vírgula, 3 `#EXTVLCOPT` (UA, referrer, network-caching), várias URLs de EPG em `url-tvg`/`x-tvg-url` | grupo e cabeçalhos certos, nada vaza para a entrada seguinte, 3 URLs de EPG | igual | PASSOU |
| m3u07 | `#EXTINF` (com `http-user-agent`) **sem URL** + `#EXTGRP:Adultos`, seguido de outra entrada | a entrada seguinte não herda nada | "Discovery Kids" herdou o grupo **"Adultos"** (e o User-Agent) | **FALHOU (D10)** |
| m3u08 | URL sem `#EXTINF`, `rtmp://`, `udp://@`, `#EXTINF` no fim sem URL | 3 entradas, nome da URL, todas ao vivo | igual | PASSOU |
| m3u09 | Tags minúsculas (`#extm3u`/`#extinf`), emoji e acentos no nome/grupo, `ᴴᴰ` | lido corretamente; filme com acento vira VOD | igual | PASSOU |
| m3u10 | URL **relativa** (`canais/canal1.m3u8`) | entrada mantida (ou resolvida pela URL da lista) | descartada sem aviso | **FALHOU (D11)** |
| m3u11 | URL com espaços e parênteses + cabeçalhos Kodi `\|User-Agent=VLC%2F3.0` | URL separada, UA decodificado, FILME | igual | PASSOU |
| m3u12 | Duração `-1`, `0` e `7200` | a duração não muda a classificação (ao vivo) | igual | PASSOU |
| m3u13 | Entrada duplicada idêntica (só registra o comportamento atual) | — | 2 canais e 2 filmes com o **mesmo id** (ver Suspeitas) | PASSOU |
| m3u14 | **100.000 entradas** (1/3 ao vivo, 1/3 filmes, 1/3 episódios) + `LibraryBuilder.fromChannels` | menos de 15 s, contagens certas | **730 ms**, cerca de 113 MB, contagens certas | PASSOU |

### 2. Classificação canal / filme / série (`M3uParser.classify`)

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| cls01 | Matriz **1.008 combinações**: caminho `/live/`, `/movie/`, `/series/` × 8 extensões (`.ts .m3u8 .mp4 .mkv .avi`, sem extensão, `?token=`) × 7 grupos ("Canais", "Filmes", "Séries", "Filmes 2024", "Canais \| Filmes 24h", "VOD", "Lançamentos") × 6 nomes (S01E02, 1x02, "Temporada 1 Episódio 2", "(2023)", "24 horas", nenhum) | o caminho manda | 1008/1008 | PASSOU |
| cls02 | Matriz de 37 linhas **sem caminho**: canais 24h de filmes, HBO/Telecine/Megapix em grupo de filmes, episódios em lista sem caminho (S01E02, 1x02, Temporada/Episódio, "Episódio 3" em grupo de séries), filmes com número no nome (1917, Apollo 13, Blade Runner 2049, T2 Trainspotting, Rally 4x4, "Temporada de Caça"), extensão em maiúsculas | canal 24h continua CANAL, episódio vira SÉRIE, filme com ano vira FILME | 37/37 | PASSOU |
| cls03 | Filmes com "Capítulo N"/"Episódio N" no título (`.mp4/.mkv`, grupo "Filmes"/"Lançamentos"): "John Wick: Capítulo 4 (2023)", "It: Capítulo 2 (2019)", "Star Wars: Episódio 4 - Uma Nova Esperança (1977)" | FILME | **SÉRIE** (4/4) | **FALHOU (D01)** |
| cls04 | Filme com ano em grupo de filmes, `.m3u8/.ts`, nome contendo "canal"/"live": "Os Canalhas (2009)", "Live by Night (2016)", "Duro de Matar 4.0 - Live Free or Die Hard (2007)" | FILME | **CANAL ao vivo** (3/3) | **FALHOU (D09)** |
| cls05 | Lista de ponta a ponta: canal "Rocky 24h", filme com `?token`, 3 episódios de 2 temporadas | 1 canal, 1 filme, 1 série com (1,1) (1,2) (2,1) | igual | PASSOU |

### 3. Xtream (`XtreamApi.parse*`)

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| xt01 | Categorias com id numérico/nulo/ausente e nome vazio; VOD com `stream_id`/`name`/`rating` como número, `rating` "8.5"/"N/A"/""/"7,5", `added` nulo, `container_extension` nulo/""/".MP4", `stream_icon` "", nome em branco, sem id, `year` "N/A" | campos tolerados, "Outros" no lugar de categoria vazia, mp4 por padrão, nota nula quando inválida | igual | PASSOU |
| xt02 | Classificação etária em 11 campos e formatos ("16", "+16", "16 anos", "L", "Livre", "A16", "PG-13", "R", "TV-MA", "18+", "12A", "NC-17", "15", "N/A", ""), e campo vazio caindo para o próximo | idade certa | 16/16 | PASSOU |
| xt03 | Formatos com descritor/texto: "TV-MA-LV", "TVMA", "Rated R", "L - Livre", "Livre para todos os públicos" | 16, 16, 16, 0, 0 | **todos null** (sem classificação) | **FALHOU (D07)** |
| xt04 | `get_series` com `rating`/`releaseDate` "N/A" e cover nulo; `series_info` sem temporadas (7 formatos vazios); episódios fora de ordem, `episode_num` como texto ("9" e "10"), título vazio/nulo/"S01E02", `container_extension` ausente, episódio sem id | ordem numérica, "Episódio N", mp4 | igual | PASSOU |
| xt05 | `get_vod_info`/`get_series_info` com `releasedate` "N/A" | ano nulo | ano **"N/A"** | **FALHOU (D12)** |

### 4. XMLTV (`XmltvParser`)

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| epg01 | Fusos `+0000/-0300/+0530`, sem espaço, sem fuso (UTC), "UTC", sem segundos, horário de verão (EUA -0400/-0500), 29/02/2028 e virada de ano | horário UTC correto | igual | PASSOU |
| epg02 | Horário inválido: nulo, vazio, curto, letras, **mês 13 / hora 25 / min 61** | -1 (recusado) | os 4 primeiros dão -1; mês 13 é **aceito** (vira 2027) | **FALHOU (D08)** |
| epg03 | `<!DOCTYPE>`, id com maiúscula e espaço, vários `display-name`, entidades `&amp; &#8211; &#225; &lt;`, CDATA, canal sem programas | casa pelo 2º nome, título decodificado, canal vazio sem guia | igual | PASSOU |
| epg04 | Título com `&nbsp;` (entidade HTML) num XMLTV de painel | o resto do guia é lido | `XmlPullParserException: unresolved: &nbsp;`, **o guia inteiro aborta** | **FALHOU (D03)** |
| epg05 | Programas **sem `stop`** (atributo opcional no XMLTV) | fim = início do programa seguinte | 2 de 3 programas descartados | **FALHOU (D02)** |
| epg06 | Fora de ordem, sobreposto, duplicado em outro fuso, stop antes do start, fora da janela, canal não pedido; `now()`/`next()` | [A, B, C] sem sobreposição, agora=B, próximo=C | igual | PASSOU |
| epg07 | Guia gzip (bytes 1f 8b) lido pelo parser via `GZIPInputStream` (como faz o `EpgRepository`) | lido | igual | PASSOU |

### 5. Eventos esportivos (`SportsEvents.find`)

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| sp01 | Matriz: canais de esporte, filmes, notícias, aberto, 24h e infantil × títulos (jogo, "Ao vivo:", VT, "Melhores Momentos", filme de esporte com FILM+SPORT, filme com descrição, "Creed (2015)", "Globo Esporte", "Resenha Esportiva", "Ao vivo: Jornal", debate de notícias) × horário (passado, agora, futuro, além de 24 h) | só 3 eventos reais, ao vivo primeiro | igual | PASSOU |
| sp02 | 3 jogos ao vivo: confirmado pelo título, pela marca `<live/>` e sem confirmação | sem confirmação vem por último | igual | PASSOU |
| sp03 | Canal de esporte: "Aquecimento: Flamengo x Vasco" → "Brasileirão: Flamengo x Vasco" (1 h depois) → "Pós-jogo: …" → "Mesa Redonda: Corinthians x Palmeiras" | só o jogo | **aparecem o Aquecimento e a Mesa Redonda; o jogo some** | **FALHOU (D05)** |
| sp04 | "Corrida Maluca" (Tooncast), "Corrida Mortal" (canal 24h), "Luta pela Vida" (aberto) | nenhum evento | **os 3 viram eventos esportivos** | **FALHOU (D06)** |
| sp05 | Canal aberto: jogo com categoria esporte; "Rocky Balboa" com categoria esporte + filme | só o jogo | igual | PASSOU |

### 6. `AgeRating.fromTitle`

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| age01 | 25 títulos: "[16]", "(14+)", "+16", "16+", "(L)", "[ 12 ]", "(18 anos)", "(+18)", e números que **não** são classificação: "Filme 1917", "1917 (2019)", "Apollo 13", "Apollo 18 (2011)", "Blade Runner 2049", "Sexta-Feira 13", "Os 12 Macacos", "Clube 2016+", "Globo +1", "L" sozinho, "18 anos" sem colchete | só as marcas de verdade viram idade | 25/25 | PASSOU |

---

## Defeitos encontrados

### D01 — Filmes com "Capítulo N" / "Episódio N" no título viram SÉRIE — **MÉDIA**
- **Passos:** lista M3U comum (sem caminho Xtream) com `#EXTINF:-1 group-title="Filmes",John Wick: Capítulo 4 (2023)` e URL `.mp4`.
- **Esperado:** aba Filmes. **Obtido:** `ContentKind.SERIES`: o filme some de Filmes e aparece em Séries como série "John Wick", episódio 4. Também acontece com "It: Capítulo 2 (2019)" e "Star Wars: Episódio 4 - Uma Nova Esperança (1977)". Títulos assim são muito comuns em listas brasileiras.
- **Evidência:** teste `cls03_movieTitlesWithChapterOrEpisodeWordStayMovies` (4/4 errados).
- **Onde:** `data/M3uParser.kt:126`. Para arquivo de vídeo, só `LibraryBuilder.hasEpisodeWord(name)` (casa "Capítulo 4") já basta para virar SÉRIE, mesmo em grupo de filmes e com ano.
- **Sugestão:** para `.mp4/.mkv…`, aceitar a palavra solta de episódio só quando o grupo não for de filmes e o nome não tiver ano: `strong || (hasEpisodeWord(name) && movieWords.none{it in g} && splitYear(name).second == null) || (seriesGroup && movieWords.none{…})`. O caso existente `("Breaking Bad", "Episódio 3") → SÉRIE` continua passando.

### D02 — Programa XMLTV sem `stop` é descartado — **MÉDIA**
- **Passos:** XMLTV com `<programme start="…" channel="a">` sem `stop` (o atributo é opcional no DTD do XMLTV; vários geradores e painéis omitem).
- **Esperado:** fim = início do programa seguinte do canal. **Obtido:** o programa é descartado (`stop = -1`). Num guia inteiro sem `stop`, o canal fica **sem guia**.
- **Evidência:** `epg05_programmeWithoutStopIsKept`: esperado [Um, Dois, Três], obtido [Três].
- **Onde:** `epg/XmltvParser.kt:80` e `:104` (`stop <= start → return`).
- **Sugestão:** guardar o programa com `stop = -1` e, em `Builder.build()` (após o `sortBy`), preencher `stop` com o `start` do próximo programa (o último recebe, por exemplo, start + 2 h). O filtro de janela `from/to` passa para depois desse preenchimento.

### D03 — Uma entidade HTML (`&nbsp;`) ou um `&` solto derruba o guia inteiro — **MÉDIA**
- **Passos:** XMLTV de painel com `<title>Jornal&nbsp;Hoje</title>` ou `Tom & Jerry` sem escapar (muito comum em EPG gerado por painel).
- **Esperado:** o parser tolera e segue lendo. **Obtido:** `XmlPullParserException: unresolved: &nbsp;`. No `EpgRepository` a exceção cai no `catch`, `ok` fica 0 e `throw lastError`: **guia indisponível** para a lista toda, mesmo com milhares de programas válidos antes e depois.
- **Evidência:** `epg04_htmlEntityOrBareAmpersandDoesNotKillWholeGuide` (KXmlParser não relaxado, igual ao `Xml.newPullParser()` do Android).
- **Onde:** `epg/XmltvParser.kt:38-47` (sem tolerância) e `epg/EpgRepository.kt:95-105`.
- **Sugestão:** ligar `xpp.setFeature("http://xmlpull.org/v1/doc/features.html#relaxed", true)` (aceito pelo KXmlParser), ou envolver o fluxo num `Reader` que troca `&` sem entidade válida por `&amp;`. Em último caso, contar a fonte como "ok" quando o `Builder` já recebeu programas antes do erro.

### D04 — Atributos M3U com aspas simples ou sem aspas são ignorados e o título sai corrompido — **MÉDIA**
- **Passos:** `#EXTINF:-1 tvg-id='globo.br' tvg-logo='http://…' group-title='Abertos, Brasil',Globo SP` ou `#EXTINF:-1 tvg-id=sbt.br group-title=Abertos,SBT`.
- **Esperado:** grupo, logo e tvg-id lidos; nome "Globo SP". **Obtido:** todos os canais caem em "Sem grupo", sem logo e sem EPG (sem tvg-id). Com vírgula dentro das aspas simples, o nome vira **"Brasil',Globo SP"**.
- **Evidência:** `m3u03_singleQuotedAttributes`, `m3u04_unquotedAttributes`.
- **Onde:** `data/M3uParser.kt:17` (`attrRegex` só aceita `"…"`) e `:145` (`parseExtInf` só controla `"`).
- **Sugestão:** regex `([A-Za-z0-9_\-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s,"']+))` e, em `parseExtInf`, controlar também `'` (guardando qual aspa abriu).

### D05 — Programa de estúdio com confronto ("Aquecimento: A x B") vira evento e esconde o jogo de verdade — **MÉDIA**
- **Passos:** EPG de canal de esporte: 17:30 "Aquecimento: Flamengo x Vasco", 18:30 "Brasileirão: Flamengo x Vasco", depois "Pós-jogo: …" e "Mesa Redonda: Corinthians x Palmeiras".
- **Esperado:** só "Brasileirão: Flamengo x Vasco" no rodapé de Eventos esportivos. **Obtido:** aparecem "Aquecimento: Flamengo x Vasco" (como AO VIVO) e "Mesa Redonda: …", e **o jogo real some**: o aquecimento vira a "primeira exibição" da chave `flamengo x vasco`, e o jogo, que começa mais de 20 min depois, é descartado como reexibição.
- **Evidência:** `sp03_preGameShowWithMatchupIsNotTheGame`.
- **Onde:** `epg/SportsEvents.kt:150` (`notEvent && !vs`: qualquer "x" anula a lista de programas de estúdio) e `:207` + `:231` (`firstAir` registrado por um programa que não é o evento).
- **Sugestão:** quando a palavra de `notEvent` estiver no começo do título ou antes do confronto (por exemplo antes de `:`), recusar mesmo com "x". E só gravar `firstAir` para candidatos que não sejam de estúdio.

### D06 — "Corrida Maluca", "Corrida Mortal", "Luta pela Vida" viram eventos esportivos em qualquer canal — **MÉDIA**
- **Passos:** desenho "Corrida Maluca" no Tooncast, filme "Corrida Mortal" num canal 24h (sem descrição) ou novela "Luta pela Vida" num canal aberto.
- **Esperado:** não é evento. **Obtido:** os três aparecem no rodapé "Eventos esportivos".
- **Evidência:** `sp04_cartoonsAndMoviesWithRaceOrFightWordsAreNotEvents`.
- **Onde:** `epg/SportsEvents.kt:28` e `:33`. "corrida" e "luta" estão ao mesmo tempo em `competition` e em `eventWord`, então a regra `comp -> eventWord.containsMatchIn(t)` (`:160`) aceita o título só com essa palavra.
- **Sugestão:** tirar "corrida"/"luta" de `competition` (elas continuam em `sportWord`, que vale para canal de esporte ou categoria esporte), ou exigir que a palavra de evento seja diferente da palavra de competição que casou.

### D07 — Classificações com descritor ou texto viram "sem classificação" (adulto passa no filtro) — **MÉDIA**
- **Passos:** Xtream/M3U com `age`/`certification` = "TV-MA-LV", "TVMA", "Rated R" (e também "L - Livre", "Livre para todos os públicos").
- **Esperado:** 16, 16, 16, 0, 0. **Obtido:** `null` em todos. Os três primeiros são o caso perigoso: conteúdo adulto conta como "sem classificação" e **passa** num perfil com faixa até 12/14 (a não ser que "bloquear sem classificação" esteja ligado).
- **Evidência:** `xt03_ageFormatsWithDescriptorsAreNotLost`.
- **Onde:** `security/Parental.kt:29-36`. Os códigos de letras só são reconhecidos por igualdade exata (`when (s)`) e, sem dígito, o resultado é `null`.
- **Sugestão:** normalizar (tirar "RATED", espaços e descritores após o código) e procurar códigos como token: `^(TV-?MA|NC-?17|PG-?13|TV-?14|TV-?PG|PG|R|G|L|LIVRE|AL)\b` antes da busca por dígitos.

### D08 — Data/hora inválida no XMLTV é aceita e "rola" para outra data — **BAIXA**
- **Passos:** `start="20261340256100 +0000"` (mês 13, hora 25, minuto 61).
- **Esperado:** -1 (programa recusado). **Obtido:** 1802224860000 (uma data em 2027): o programa aparece num horário que não existe.
- **Evidência:** `epg02_invalidTimesAreRejected`.
- **Onde:** `epg/XmltvParser.kt:113-127`.
- **Sugestão:** validar `mo in 1..12`, `d in 1..31`, `h in 0..23`, `mi in 0..59`, `sec in 0..60` e o ofset (`oh <= 14`, `om <= 59`) antes de calcular.

### D09 — Filme com "canal"/"live" no nome (stream `.ts/.m3u8`) vai para TV ao vivo — **BAIXA**
- **Passos:** grupo "Filmes", `.m3u8`, "Os Canalhas (2009)" / "Live by Night (2016)" / "Duro de Matar 4.0 - Live Free or Die Hard (2007)".
- **Esperado:** FILME (ano + grupo de filmes, a mesma regra que funciona para "Duna (2023)"). **Obtido:** LIVE.
- **Evidência:** `cls04_movieTitlesContainingLiveWordsStayMovies`.
- **Onde:** `data/M3uParser.kt:18` + `:131`. `liveWords` é comparado como **substring** também no nome ("canal" casa "Canalhas") e vem antes da regra do ano.
- **Sugestão:** usar limite de palavra (`(?<![a-z0-9])(canal|canais|24h|24 horas|ao vivo|live)(?![a-z0-9])`) e, para o **nome**, deixar a regra "grupo de filmes + ano" vencer. A checagem no **grupo** continua antes ("Canais | Filmes 24h" segue como canal).

### D10 — `#EXTINF` órfão (sem URL) deixa grupo e cabeçalhos para a entrada seguinte — **BAIXA**
- **Passos:** `#EXTINF:-1 http-user-agent="X",Canal Quebrado` → `#EXTGRP:Adultos` → (sem URL) → `#EXTINF:-1,Discovery Kids` → URL.
- **Esperado:** "Discovery Kids" sem grupo herdado e sem UA. **Obtido:** grupo **"Adultos"** e UA "X". Risco: no caso contrário (`#EXTGRP:Infantil` órfão antes de um canal adulto sem marca no nome), o canal adulto pode ir parar no KIDS. Isso não foi reproduzido, é dedução a partir do código do `Kids.isKidsChannel`.
- **Evidência:** `m3u07_orphanExtinfDoesNotLeakIntoNextEntry`.
- **Onde:** `data/M3uParser.kt:43-49`. Ao chegar um novo `#EXTINF` não se limpa o estado da entrada anterior, que nunca recebeu URL. A limpeza só acontece em `:98-99`, depois de uma URL.
- **Sugestão:** no ramo `#EXTINF`, se `title != null` (havia um `#EXTINF` pendente), fazer `headers.clear(); extGroup = null` antes de aplicar os novos atributos.

### D11 — URL relativa na lista é descartada sem aviso — **BAIXA**
- **Passos:** `#EXTINF:-1,Canal Relativo` + `canais/canal1.m3u8`.
- **Esperado:** resolver pela URL ou pela pasta da lista. **Obtido:** a entrada some (`looksLikeUrl` falso). Caminho absoluto sem host (`/live/1.ts`) é aceito, mas também não é resolvido.
- **Evidência:** `m3u10_relativeUrlIsNotSilentlyDropped`.
- **Onde:** `data/M3uParser.kt:69` e `:179-181`.
- **Sugestão:** `parse(reader, defaultGroup, baseUrl)` e resolver com `java.net.URI(baseUrl).resolve(linha)` (ou `HttpUrl.resolve`) quando não houver esquema.

### D12 — Ano "N/A" (ou data dd/mm/aaaa) aparece como ano nos detalhes Xtream — **BAIXA**
- **Passos:** `get_vod_info` com `"releasedate":"N/A"` (ou `get_series_info` com `"releaseDate":"N/A"`).
- **Esperado:** ano nulo. **Obtido:** `MediaDetails.year = "N/A"` (e "15/08/2019" daria "15/0").
- **Evidência:** `xt05_detailsYearMustBeAYear`.
- **Onde:** `data/XtreamApi.kt:231` e `:282`. Só `take(4)`, sem a checagem de dígitos que `parseSeries` faz na linha 175.
- **Sugestão:** extrair com `Regex("(19|20)\\d{2}").find(s)?.value`, a mesma função nos três lugares.

---

## Suspeitas (não confirmadas como defeito)

1. **Entradas duplicadas:** a mesma entrada repetida gera 2 canais e 2 `VodItem` com o **mesmo id** (`m3u:<url>`), confirmado no `m3u13`. Pode duplicar itens na grade ou confundir favoritos e progresso. O efeito na interface não foi verificado.
2. **"Flamengo x Vasco" puro em canal aberto** (sem "ao vivo", sem campeonato no título, sem categoria esporte no guia) **não** vira evento. O comentário de `SportsEvents.kt:11-13` promete "em qualquer canal, confrontos claros ('Flamengo x Palmeiras')". Parece uma escolha de projeto para evitar falso positivo, mas o código não faz o que o comentário diz.
3. **Programa "tapa-buraco" longo** ("Sem programação" 00:00–23:59) que começa antes ou no mesmo horário que os programas reais faz `Builder.build()` (`XmltvParser.kt:20-23`) descartar todos os reais por sobreposição. Conclusão só pela leitura do código.
4. **URL com espaços** é guardada crua (`http://h/vod/Meu Filme (2020).mp4`). Se a pilha HTTP do player não codificar o espaço, a reprodução falha. Não dá para verificar sem emulador.
5. **`AgeRating.parse("2023")` → 18:** se um painel puser o ano no campo de idade, o título fica bloqueado como 18. Lado seguro, mas errado.
6. **"/series/" é procurado na URL inteira, inclusive na query** (`M3uParser.kt:118`). Uma URL `/live/…?ref=/series/` vira SÉRIE. Isso não foi visto em lista real.
7. **Programas antes do `<channel>` correspondente:** se o canal só casa por nome e o `<channel>` vem depois dos `<programme>`, os programas são perdidos (`XmltvParser.kt:78`). O DTD exige canais primeiro, então é raro.
8. **Filme "24 Horas Para Viver (2017)" em grupo "Filmes" com `.ts`** vira canal, porque "24 horas" no nome indica canal 24h. É ambíguo de propósito, então não entrou como defeito.
9. `catchup`/`catchup-source` são lidos sem erro, mas o app não usa (não há catch-up). É função ausente, não defeito do parser.
