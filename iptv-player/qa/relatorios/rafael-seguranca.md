# Relatório de QA: segurança e robustez (Rafael, pentester mobile / Android sênior)

**App:** Eli Player 4K 1.13.2 (`com.iptv.player4k`), minSdk 21 / targetSdk 35
**Escopo:** revisão de todo o `app/src/main` (Kotlin, `AndroidManifest.xml`, `res/xml`, layouts relevantes), `app/build.gradle.kts`, `proguard-rules.pro`, lint de release e testes JVM de fuzz/robustez.
**Sem emulador** (os emuladores estavam com outros agentes). Toda evidência vem de teste JVM ou de leitura de código, com arquivo:linha.
**Carga da máquina na hora dos testes:** `load average 4.03` (4 núcleos). Os tempos medidos são do JVM do PC. Numa TV Box ARM com ART eles são várias vezes maiores.

**Testes JVM:** `app/src/test/java/com/iptv/player4k/qa/RafaelRobustezTest.kt`. São 26 testes: 14 passam e 12 falham, e cada falha é um defeito descrito abaixo. As falhas foram deixadas de propósito.
**Evidências:** `/tmp/claude-0/-home-user-https-jules-google-com-task-6787392387498381923/67fba44d-5a0a-555a-9933-6e313064494c/scratchpad/qa/rafael/`
(`TEST-com.iptv.player4k.qa.RafaelRobustezTest.xml`, `lint.log`, `lint-resumo.txt`)

Comando:
```
cd iptv-player && flock .../qa/gradle.lock ./gradlew -q testReleaseUnitTest --tests 'com.iptv.player4k.qa.RafaelRobustezTest'
```

---

## 1. Casos de teste

### 1.1 Testes JVM (fuzz e robustez)

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| T01 | Fuzz M3U: 5 000 listas aleatórias (semente 20261130) com fragmentos de `#EXTINF`, aspas abertas, `\|`, `#EXTHTTP` quebrado, `\0`, BOM, surrogates soltos e CRLF | Nenhuma exceção; URL nunca vazia | Nenhuma exceção | PASSOU |
| T02 | M3U com 100 000 canais | Carrega, 100 000 itens | 100 000 itens em 0,5–1,1 s | PASSOU |
| T03 | `#EXTINF` com 30 KB de letras sem `=` | Menos de 1 s | Passou de 3 s (timeout). Regex quadrática | FALHOU → D3 |
| T04 | `#EXTM3U` com 30 KB sem `=` | Menos de 1 s | Passou de 3 s (timeout) | FALHOU → D3 |
| T05 | Nome `A` + 12 000 `-` + `B` num grupo "Séries" | Menos de 1 s | Passou de 3 s (timeout). reSE/reX/reLong/reEp quadráticas | FALHOU → D4 |
| T06 | Título de 2 MB numa linha `#EXTINF` | Campo truncado (≤ 1 000 caracteres) | Nome e searchKey com 2 000 000 caracteres cada | FALHOU → D5 |
| T07 | Cabeçalhos da lista: UA com acento, `#EXTHTTP` com espaço no nome, `%0D%0A` em `\|User-Agent=`, nome com espaço | Cabeçalhos que o OkHttp aceita, ou descartados | 3 cabeçalhos inválidos repassados ao player | FALHOU → D8 |
| T08 | `EpgData.nameKey("[" × 25 000)` | Menos de 1 s | Passou de 3 s (timeout) | FALHOU → D4 |
| T09 | Fuzz de 5 000 nomes nas regex de episódio/ano/série/nameKey/AgeRating/classify | Nenhuma exceção | OK | PASSOU |
| T10 | Fuzz JSON Xtream: 4 000 mutações (corte, troca de caractere, número de 400 dígitos…) em vod_streams e series_info, mais conta | Nenhuma exceção | OK | PASSOU |
| T11 | JSON muito aninhado: 4 formatos × 6 parsers | Nenhum `Throwable` | **StackOverflowError** em parseCategories/parseVodStreams/parseSeries (campo array) e em parseVodInfo/parseSeriesInfo (plot array). Aparece a partir de cerca de 5 300–8 400 níveis (≈ 5–8 KB de `[`) | FALHOU → D1 |
| T12 | Catálogo de 150 000 filmes em streaming | 150 000 itens | 150 000 itens em 0,4–0,7 s | PASSOU |
| T13 | Matriz de credenciais (9 pares: `&`, `=`, espaço, `#`, `/`, `?`, `%`, `+`, `ç`, `;`, `@`, `:`) × `apiUrl`/`xmltvUrl`/`get.php` | Usuário e senha decodificados idênticos | Idênticos | PASSOU |
| T14 | A mesma matriz × `movieUrl`/`episodeUrl` | Segmentos `[movie, user, pass, id.ext]` sem query nem fragmento | `#` vira fragmento, `?` vira query, `/` cria segmentos extras, `%41` vira `A` | FALHOU → D6 |
| T15 | `container_extension` = `mp4?token=x#frag` vinda do painel | Sem query nem fragmento no link | `…/5.mp4?token=x#frag` | FALHOU → D11 |
| T16 | Credenciais descobertas pelos links dos canais (`/live/us%40er/p%23ss/1.ts`) enviadas à API | `username=us@er` | `us%40er` (codificado duas vezes) | FALHOU → D9 |
| T17 | Fuzz de 10 000 URLs em fromUrl, derivedXmltvUrl, resolvedUrl, normalizeServer, splitUrl, fromChannels e candidatesFor | Nenhuma exceção | OK | PASSOU |
| T18 | Fuzz de 20 000 entradas em `Trailer.youtubeId` (o valor vai para dentro do HTML do WebView) | Só `^[A-Za-z0-9_-]{11}$` ou null | OK, sem injeção | PASSOU |
| T19 | PIN: hash/verify, sal aleatório, armazenados corrompidos (`null`, `:`, 100 KB) | Sem exceção; só o PIN certo passa | OK | PASSOU |
| T20 | Fuzz XMLTV: 4 000 mutações com kxml2 | Só `Exception` (o app trata), nunca `Error` | OK | PASSOU |
| T21 | XXE: entidade externa `SYSTEM file://`, DTD externa e entidade de parâmetro apontando para arquivo local | Arquivo não é lido | Não é lido (kxml2) | PASSOU |
| T22 | Billion laughs (10⁹ `lol`) | Sem expansão gigante | Sem expansão (kxml2) | PASSOU (ver S1: no aparelho o parser é outro) |
| T23 | Título XMLTV de 3 MB; fuzz de 20 000 entradas em `parseTime` | Sem exceção | Sem exceção, mas o título fica inteiro (3 000 000) e `parseTime` aceita mês 13 / hora 99 | PASSOU (registro em D5 e D14) |
| T24 | `<icon src>` de 70 KB num canal da lista, gravado com os mesmos `writeUTF` do cache | Cache gravado | `UTFDataFormatException` | FALHOU → D10 |
| T25 | User-Agent digitado com acento no `Request.Builder` do OkHttp (mesma chamada de PlaylistRepository/XtreamApi/EpgRepository) | Saneado antes de usar | `IllegalArgumentException` | FALHOU → D8 |
| T26 | Custo de `EpgData.nameKey` (medição) | Informativo | 24,7 µs por chamada no PC (ver S5) | PASSOU |

### 1.2 Revisão de código e configuração (estática)

| ID | Verificação | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| R01 | Componentes exportados | Só a entrada exportada | Só `MainActivity` (LAUNCHER), que não lê extras nem `data`. Nenhum deep link ou provider | PASSOU |
| R02 | Receptor dinâmico do PiP (Android < 13 fica exportado) | Validação de origem | `PIP_TOKEN` aleatório por processo, `setPackage`, `FLAG_IMMUTABLE`; `RECEIVER_NOT_EXPORTED` no 33+ (`PlayerActivity.kt:1100-1125,1152-1158`) | PASSOU |
| R03 | Extras internos (`EXTRA_INDEX`, `EXTRA_ID`, `EXTRA_URL`) | Validados | `coerceIn`; o ID do trailer passa por regex (`TrailerActivity.kt:40`) | PASSOU |
| R04 | WebView do trailer | JS isolado | Sem acesso a arquivo/conteúdo, só navega http/https para fora; o bridge só tem `onError`/`onEnded` | PASSOU (ver S6) |
| R05 | Backup | Desligado | `allowBackup=false`, `fullBackupContent=false`, `dataExtractionRules` exclui tudo | PASSOU |
| R06 | `network_security_config` | Sem CA de usuário | Só CAs do sistema mais ISRG X1/X2; cleartext global liberado (necessário para IPTV, ver D16) | PASSOU com ressalva |
| R07 | Logs no release | Sem URL/credencial no log | R8 remove `Log.v/d/i`; o único `Log.w` é só em DEBUG (`Perf.kt:11`); log do Media3 desligado no release (`App.kt:164`) | PASSOU |
| R08 | Gson com R8 | Sem reflexão | Só `JsonParser`/`JsonReader` | PASSOU |
| R09 | Cifra de texto | IV único | AES-GCM com IV de 12 bytes aleatório por texto (`Crypto.kt:95-101`), sem reuso | PASSOU |
| R10 | Cifra de arquivos | Integridade | AES-CTR sem MAC (`Crypto.kt:116-124`): maleável, mas um arquivo corrompido cai em `runCatching` (Snapshot/EPG) | PASSOU com ressalva |
| R11 | Fallback quando o Keystore falha | Recuperação | Nenhum: escrever fecha o app e as listas são perdidas | FALHOU → D7 |
| R12 | Android 5.x | Chave protegida | Chave de dados gravada em claro ao lado dos dados | FALHOU → D12 |
| R13 | PIN | Hash forte, sal, comparação em tempo constante, bloqueio | SHA-256 × 20 000 com sal de 16 bytes, `MessageDigest.isEqual`, bloqueio de 30 s a 15 min que persiste | PASSOU |
| R14 | PIN de recuperação | Não dar acesso | `8888` fixo no APK e no README, sem bloqueio por tentativas; libera tudo em 2 passos | FALHOU → D2 |
| R15 | `FLAG_SECURE` | Telas sensíveis | PIN, senha do perfil e diálogo de lista com `FLAG_SECURE`; "Tela segura" opcional nas demais | PASSOU |
| R16 | Rede/disco/JSON na thread principal | Fora da UI | Rede e parse em `Dispatchers.IO/Default`; na UI só decifrar preferências e o PIN (20 000 SHA-256, aceitável) | PASSOU com ressalva |
| R17 | Coroutines | Exceções tratadas | `catch (e: Exception)` deixa passar `Error` (`StackOverflowError`, `OutOfMemoryError`), e isso causa o crash | FALHOU → D1/D5 |
| R18 | Liberação de players | `release()` sempre | Player, Preview e MultiView liberam no `onStop`/`onDestroyView`; os callbacks são removidos | PASSOU (ver S3) |
| R19 | `onSaveInstanceState` | Pequeno | Só ints (aba, seção, índice); listas via `Session`/`PlaybackQueue` | PASSOU |
| R20 | Handler/Runnable depois do destroy | Removidos | `clockTick` da MainActivity nunca é removido | FALHOU → D13 |
| R21 | APIs acima do minSdk 21 | Checadas | PiP 26+, `display.mode` 23+, `RECEIVER_NOT_EXPORTED` 33+ com checagem; lint sem `NewApi` | PASSOU |
| R22 | Diálogos depois do destroy | Fechados | `DialogTracker` fecha no `ON_DESTROY` | PASSOU |
| R23 | Troca de perfil × carga em andamento | Sem corrida | `applyParental` sem versão nem cancelamento | Suspeita S2 |

### 1.3 Lint (`lintRelease`): 133 avisos, nenhum erro

Distribuição: SetTextI18n 26, GradleDependency 16, UnusedResources 16, NotifyDataSetChanged 13, UselessParent 13, DisableBaselineAlignment 9 e outros (lista completa em `lint-resumo.txt`). Os que têm algum risco real:

| Aviso | Local | Avaliação |
|---|---|---|
| InsecureBaseConfiguration | `res/xml/network_security_config.xml:14` | Cleartext global. É intencional (listas HTTP), mas manda usuário e senha do Xtream em texto puro (D16) |
| ApplySharedPref | `security/Crypto.kt:52` | `commit()` síncrono na primeira geração da chave, provavelmente na thread principal. Baixo |
| PictureInPictureIssue | `AndroidManifest.xml:22` | Faltam `setAutoEnterEnabled`/`setSourceRectHint` (API 31+). Animação ruim no PiP, sem risco |
| NotifyDataSetChanged (13) | `ChannelAdapter.kt:37,43`, `ChannelPanel.kt:80,132,157,329`… | Custo O(itens visíveis), sem risco de travar. Na TV perde a posição do foco/animações. Baixo |
| UnusedAttribute | `bg_home_footer.xml:8`, `item_theme_channel.xml:10` | `height`/`foreground` ignorados no Android 5/6 (visual) |
| ObsoleteSdkInt | `PlayerActivity.kt:1129` | Inócuo |
| DiscouragedApi (orientação fixa) | `AndroidManifest.xml:58,73,82` | Letterbox em tablets/ChromeOS. Visual |

---

## 2. Defeitos encontrados

### D1: CRASH em loop com JSON aninhado no catálogo Xtream (StackOverflowError)

**Gravidade:** ALTA. O app fecha toda vez que abre, até limpar os dados. Basta um painel defeituoso ou malicioso, ou um MITM, já que o Xtream normalmente é HTTP.

**Passos:**
1. O painel (ou um proxy na rede) responde `get_vod_categories`/`get_vod_streams`/`get_series` com um item cujo campo seja um array de cerca de 6 000 níveis ou mais, por exemplo `[{"category_id":"1","category_name":[[[[…`. São só uns 6 KB.
2. Abrir a lista.

**Esperado:** a resposta ruim é ignorada e o catálogo fica vazio ou parcial.
**Obtido:** `StackOverflowError` (teste T11: parseCategories, parseVodStreams e parseSeries derrubam a partir de cerca de 5 300–8 400 níveis no JVM, e o ART tem pilha menor nas threads de fundo).

- `XtreamApi.kt:69-84`: `readScalar` chama a si mesmo para cada `BEGIN_ARRAY`.
- `XtreamApi.kt:98-106`: `forEachObject` só pega `IOException`, `IllegalStateException` e `NumberFormatException`.
- `LibraryRepository.kt:36-44` (`catch (e: Exception)`) e `MainViewModel.kt:279-283` (`catch (e: Exception)`) também não pegam `Error`. A exceção sai do `viewModelScope` e o app fecha.
- O JSON ruim fica gravado em `files/library/<id>/get_vod_streams.json`. Na abertura seguinte, `loadLibrary(... offline = true)` relê o mesmo arquivo e o app fecha de novo, mesmo sem internet. O `Preloader` sobrevive porque usa `runCatching`.
- `XtreamApi.kt:201-206` (`str()` recursivo em `JsonArray`) também estoura em `parseVodInfo`/`parseSeriesInfo`. Ali todos os chamadores usam `runCatching` (DetailsActivity:211, PlayerActivity:231/237/612/619, VodFragment:180), então não fecha o app.

**Correção:**
- Tornar `readScalar` iterativo, ou limitar a profundidade (por exemplo, `depth > 8` → `jr.skipValue()`; `skipValue` do Gson é iterativo).
- Em `str()`, não descer em arrays aninhados: pegar só primitivos do primeiro nível.
- Em `forEachObject` e `LibraryRepository.load`, pegar `Throwable` (ou pelo menos `StackOverflowError`) e apagar o arquivo de cache inválido.

### D2: PIN de recuperação fixo "8888" burla todo o controle dos pais

**Gravidade:** ALTA (segurança e controle dos pais).

**Passos** (num perfil não-KIDS com restrição, por exemplo "Joao", faixa 12):
1. Ajustes → Controle dos pais → "Trocar PIN".
2. Digitar `8888` e cadastrar um PIN novo.
3. Com o PIN novo: faixa etária → 18, desligar "Bloquear adultos", desbloquear tudo por 30 min.

Outro caminho: "Remover PIN" com `8888`. Sem PIN, o perfil principal perde o bloqueio automático de adulto e os ajustes deixam de pedir PIN.

**Esperado:** a recuperação não pode virar uma senha universal. O README diz "não libera conteúdo".
**Obtido:**
- `PlaylistStore.kt:290-296`: `checkPinForRemoval` aceita `RECOVERY_PIN` antes de qualquer bloqueio por tentativas.
- `PlaylistStore.kt:409`: `const val RECOVERY_PIN = "8888"`. Fica inlined no APK (fácil de achar com jadx) e está no README:107.
- `SettingsActivity.kt:88-92`: trocar o PIN usa `requireForRemoval`, então `8888` define um PIN novo, conhecido de quem o digitou.
- O texto `pin_remove_ask` (strings.xml:421) avisa que existe um PIN de recuperação.

**Correção:** tirar o PIN fixo. Opções:
1. Código de recuperação aleatório, gerado e mostrado uma vez quando o PIN é criado (guardado só como hash).
2. Recuperação que apaga as listas/credenciais junto (como "limpar dados").
3. Recuperação por desafio e resposta com o suporte (código derivado de um ID do aparelho mais um segredo do servidor).

No mínimo, aplicar o mesmo bloqueio por tentativas ao `8888` e, depois de usá-lo, exigir um PIN novo **e** zerar a faixa etária e os grupos para os valores mais restritivos.

### D3: Regex quadrática no parser M3U congela o carregamento da lista

**Gravidade:** MÉDIA (DoS por lista malformada ou maliciosa).

**Passos:** lista com uma linha `#EXTINF:-1 aaaa…(30–200 KB sem "=")…,Canal` ou `#EXTM3U xxxx…`.
**Esperado:** a linha é ignorada ou cortada em menos de 1 s.
**Obtido:** T03/T04 passam de 3 s. Medição isolada no JVM do PC: 10 KB = 0,8 s, 20 KB = 3 s, 40 KB = 12,5 s (O(n²)). Numa TV Box, uma linha de 200 KB leva horas. O carregamento fica preso em "carregando", segurando o `synchronized(lockFor(p.id))` de `PlaylistRepository.kt:29`, e as cargas seguintes da mesma lista também ficam presas.

- `M3uParser.kt:17`: `([A-Za-z0-9_\-]+)\s*=\s*"([^"]*)"` sem âncora de início. Cada posição da sequência recomeça o `+` guloso e volta até o fim.
- Usada em `M3uParser.kt:36` (`#EXTM3U`) e `:151` (`parseExtInf`).

**Correção:** `(?<![A-Za-z0-9_\-])([A-Za-z0-9_\-]++)\s*+=\s*+"([^"]*+)"` (lookbehind mais possessivos fica linear). Também cortar a linha antes do regex (ver D5).

### D4: Regex quadráticas nos nomes (classificação de séries e chave do guia) → lentidão e ANR

**Gravidade:** MÉDIA.

**Passos:**
- (a) Canal com nome `A------…(12 KB)…B`: T05 passa de 3 s. Medição: 20 KB = 3,2 s só para `reSE`, e `classify` chama até 4 regex desse tipo **por canal**.
- (b) `EpgData.nameKey("[[[[…")` com 25 KB: T08 passa de 3 s. Medição: 40 KB = 9,5 s.

**Arquivos:**
- `Library.kt:89-99`: `^(.*?)$SEP…` com `SEP = [\s._\-|:,()\[\]]*`. O `.*?` preguiçoso combinado com `SEP*` dá O(n²) quando há muitos separadores. Chamada por `M3uParser.classify` (`M3uParser.kt:126,132-134`) para cada item.
- `EpgData.kt:103` (`\[.*?\]|\(.*?\)|\{.*?\}`) é O(n²) com muitos `[` sem fechar. `nameKey` roda **na thread principal**: `EpgData.logo()` (`EpgData.kt:73`) não tem cache e é chamado no bind de `ChannelAdapter.kt:84`, `ChannelPanel.kt:223`, `PlayerActivity.kt:540` e até no `onDraw` de `EpgGridView.kt:389`. Um nome assim trava a tela (ANR).

**Correção:** limitar o tamanho antes de aplicar as regex (por exemplo, `name.take(300)` em `classify`/`parseEpisode`/`nameKey`). Trocar `\[.*?\]` por `\[[^\]\[]{0,100}\]`. Guardar `logo(ch)` em cache, como `programmes()` já faz.

### D5: Sem limite de tamanho de linha/campo (M3U e XMLTV) → OOM em TV Box

**Gravidade:** MÉDIA.

**Passos:** lista com uma linha `#EXTINF:-1,<50 MB de texto>` (ou uma URL ou atributo gigante), ou XMLTV com `<title>` de vários MB num canal da lista.
**Esperado:** campos cortados (nome ≤ 1 000, URL ≤ 8 000) e linhas absurdas descartadas.
**Obtido:** T06 mostra nome e searchKey com 2 000 000 caracteres cada. T23 mostra um título XMLTV guardado com 3 000 000 caracteres. Uma linha de 50 MB custa cerca de 100 MB (String UTF-16) + 100 MB (searchKey) + o `Normalizer.NFD` temporário + o retrato no disco, e o `OutOfMemoryError` também não é pego pelos `catch (e: Exception)` (`MainViewModel.kt:248`).

- `M3uParser.kt:31`: `reader.lineSequence()` lê a linha inteira.
- `M3uParser.kt:76-94`: monta o `Channel` sem cortar nada.
- `XmltvParser.kt:276`: título sem limite (só a descrição tem `take(600)`).
- Arquivo escolhido pelo usuário (`content://`) e download também não têm teto (`PlaylistRepository.kt:79,89`): um arquivo de vários GB enche o armazenamento interno.

**Correção:** um leitor de linhas próprio com teto (por exemplo, descartar o que passar de 64 KB por linha); `take()` em nome/URL/logo/atributos; teto de bytes no download e na cópia (por exemplo, 512 MB) com mensagem clara; `title.take(300)` no XmltvParser.

### D6: Links de filme/episódio Xtream com usuário/senha crus no caminho

**Gravidade:** MÉDIA (funcional; a senha também vai parar em fragmento ou query).

**Passos:** lista Xtream com senha contendo `#`, `?`, `/`, `%`, espaço ou `+` (por exemplo, `p#2`). Abrir qualquer filme ou episódio.
**Esperado:** `…/movie/<user>/<pass>/<id>.<ext>` com os segmentos codificados.
**Obtido (T14):**
- `http://srv:8080/movie/u#1/p#2/77.mkv` tem segmentos `[movie, u]` e fragmento `1/p#2/77.mkv`. O servidor recebe `/movie/u` e devolve 404/401.
- `/` cria segmentos extras; `?` vira query; `%41` chega como `A`.

A API (`apiUrl`/`xmltvUrl`/`get.php`) está correta (T13), porque usa `URLEncoder`.

- `XtreamApi.kt:29-30`: `"$base/movie/$user/$pass/$id.${ext}"`.

**Correção:** montar o link com `HttpUrl`, por exemplo `base.toHttpUrl().newBuilder().addPathSegment("movie").addPathSegment(user).addPathSegment(pass).addPathSegment("$id.$ext")`, ou codificar cada segmento com `Uri.encode`.

### D7: Keystore indisponível ou chave perdida → app fecha ao salvar qualquer coisa e as listas somem

**Gravidade:** MÉDIA. Comprovado por código. O gatilho depende do aparelho: TV Box com Keystore defeituoso, chave invalidada pelo sistema, dados restaurados por ferramenta de fabricante.

**Cenário:** `masterKey()`/`unwrap()` lançam (`KeyStoreException`, `AEADBadTagException`, `KeyPermanentlyInvalidatedException`, `ProviderException`).
- Leitura (`PlaylistStore.kt:31,72-75`): `runCatching` engole o erro e **as listas, favoritos, PIN e perfis "somem"**. Isso inclui o KIDS: `profiles()` volta só com o Principal, e quem estava no KIDS cai no Principal **sem restrição** (`PlaylistStore.kt:124-130`).
- Escrita (`PlaylistStore.kt:52-56` `write`, `:77-78` `putSecure`): chama `Crypto.encryptString` → `dataKey()` → `unwrap()` sem nenhum try. Salvar uma lista nova, favoritar ou cadastrar PIN lança na thread principal e o app fecha, sempre.
- `PlaylistStore.save()` (`:39-44`) grava `playlists()` (vazio por causa do erro) mais a lista nova, e **sobrescreve** as listas antigas que ainda poderiam ser recuperadas.

- `Crypto.kt:42-58` (sem recuperação), `:62-75`, `:85-91` (`data[0]` também lança `ArrayIndexOutOfBounds` se `dk` estiver vazio).

**Correção:** em `dataKey()`, se o unwrap falhar, apagar `dk` e os dados cifrados de forma controlada, gerar uma chave nova e avisar o usuário ("os dados salvos não puderam ser lidos"). Envolver `putSecure`/`write` em try com mensagem. Se `getSecure(K_PROFILES)` falhar, manter o perfil atual como KIDS quando ele era KIDS (fail-closed).

### D8: Cabeçalhos HTTP da lista e User-Agent digitado não são validados → canal ou lista não carrega

**Gravidade:** MÉDIA (funcional; mensagem técnica na tela).

**Passos:**
- (a) Lista com `#EXTVLCOPT:http-user-agent=Navegação/1.0`, `#EXTHTTP:{"X Bad":"1"}`, `url|User-Agent=abc%0D%0AX:1` ou `url|Meu Header=1`.
- (b) No diálogo da lista, User-Agent `Meu Player Ação`.

**Esperado:** caracteres inválidos removidos, cabeçalho descartado ou erro claro no formulário.
**Obtido:**
- T07: 3 cabeçalhos inválidos são repassados. O OkHttp lança `IllegalArgumentException: Unexpected char 0xe7…`. No player (OkHttpDataSource) isso vira erro de reprodução genérico e o canal nunca toca. O CRLF injetado é barrado pelo OkHttp, então não há injeção de verdade.
- T25, caso (b): `PlaylistRepository.kt:83`, `XtreamApi.kt:62` e `EpgRepository.kt:187` lançam e a lista não carrega. `ErrorText.kt:31` mostra a mensagem crua do OkHttp.

- `M3uParser.kt:47-48,52-60,62-65,156-168`; `StreamFactory.kt:44-51`; `MainActivity.kt:1125` (UA sem validação).

**Correção:** na leitura, aceitar só nomes `[A-Za-z0-9-]+` e valores com caracteres de ` ` a `~` (remover os demais ou trocar por `?`). Validar o UA no `buildPlaylist` (`tilUa.error`).

### D9: Credenciais descobertas pelos links dos canais são codificadas duas vezes

**Gravidade:** BAIXA.

**Passos:** lista M3U cujos links são `http://h:8080/live/us%40er/p%23ss/1.ts`.
**Esperado:** a API recebe `username=us@er&password=p#ss`.
**Obtido (T16):** `us%40er`. O painel recusa, e catálogo, guia e validade não aparecem.

- `XtreamCreds.kt:126-143` (`fromChannels` guarda os segmentos crus) × `:108-110` (`fromUrl` decodifica). Depois `XtreamApi.kt:27` codifica de novo.

**Correção:** `URLDecoder`/`Uri.decode` nos grupos 2 e 3 em `fromChannels`. Para os links de filme, ver D6.

### D10: O cache do guia quebra com texto acima de 64 KB → guia baixado é descartado

**Gravidade:** BAIXA.

**Passos:** XMLTV com `<icon src="http://…(70 KB)">` (ou id/display-name enorme) num canal da lista.
**Obtido (T24):** `UTFDataFormatException: encoded string too long: 70009 bytes`. Em `EpgRepository.kt:161-168` a exceção cai no `catch`, o guia novo é jogado fora (fica o cache velho, ou aparece o erro) e um `.tmp` parcial sobra no disco.

- `EpgRepository.kt:214-229` (`writeUTF`); `XmltvParser.kt:237,248,257` (id, ícone e nomes sem limite).

**Correção:** `take()` no parser (ícone ≤ 2 000, id ≤ 200) ou gravar com tamanho `Int` mais bytes (como o `Snapshot.Out.str`).

### D11: Extensão/ID vindos do painel entram crus no link

**Gravidade:** BAIXA. Exige painel malicioso, que já controla o stream de qualquer forma.

**Obtido (T15):** `container_extension = "mp4?token=x#frag"` gera `…/5.mp4?token=x#frag`. `stream_id` também não é validado (`XtreamApi.kt:29-30,33,144,150`).

**Correção:** aceitar extensão só se casar com `^[A-Za-z0-9]{1,5}$` (senão usar `mp4`) e id só se casar com `^\d+$`.

### D12: Android 5.x (API 21/22): a chave de dados fica em claro → a "cifra" só ofusca

**Gravidade:** BAIXA. Exige root ou acesso ao armazenamento privado, mas TV Box com Android 5 costuma vir com root.

- `Crypto.kt:63,77-79`: sem Keystore AES, `wrap()` grava `byteArrayOf(0) + raw` em `shared_prefs/iptv_keys.xml`, ao lado de `iptv_store.xml`. Qualquer pessoa com acesso ao armazenamento decifra listas, usuário/senha e o hash do PIN. Com o hash, um PIN de 4 dígitos sai por força bruta offline: 10⁴ × 20 000 SHA-256 leva segundos.
- A tela "Criptografia" dos Ajustes promete proteção sem ressalva.

**Correção:** no API < 23, usar o Keystore RSA (disponível desde a API 18) para embrulhar a chave AES, ou ao menos informar a limitação.

### D13: Runnable do relógio nunca é removido → MainActivity destruída fica viva

**Gravidade:** BAIXA.

**Passos:** girar o celular na tela inicial algumas vezes, ou sair e entrar no app.
**Obtido:** `MainActivity.kt:252-258` reagenda `clockTick` com `b.root.postDelayed(this, 30_000)`, e `:318` o inicia. Não há `onDestroy` removendo. A instância destruída fica presa na fila do Looper por até 30 s, ainda chama `vm.refreshSports()`, e depois fica presa na run queue da View desanexada. Cada rotação cria mais um ciclo.

**Correção:** `override fun onDestroy() { b.root.removeCallbacks(clockTick); super.onDestroy() }`, ou iniciar e parar o relógio em `onStart`/`onStop`.

### D14: `XmltvParser.parseTime` aceita datas impossíveis

**Gravidade:** BAIXA.

`parseTime("20261399990000 +0000")` devolve `1807585200000` (T23), quando deveria devolver −1. Valores como mês 13, dia 40 ou hora 99 viram horários válidos e podem criar programas fantasmas (inclusive "eventos esportivos").
- `XmltvParser.kt:296-317`.

**Correção:** validar `mo in 1..12`, `d in 1..31`, `h in 0..23`, `mi/sec in 0..59` e offset ≤ 14 h.

### D15: Bloqueio de PIN contornável mudando o relógio depois de reiniciar

**Gravidade:** BAIXA.

`PlaylistStore.kt:318-327`: depois de um reboot, o bloqueio passa a usar o relógio de parede (`pin_lock_wall`). Adiantar o relógio do aparelho zera a espera. Impacto baixo, porque a espera máxima é de 15 min e o PIN tem 10⁴ combinações.
**Correção:** guardar também o número de falhas e exigir a espera mínima medida em `elapsedRealtime` a partir do primeiro uso depois do boot (por exemplo, recomeçar a contagem do bloqueio a cada boot em vez de liberá-la).

### D16: Configuração de rede: credenciais em texto claro, redirects https → http e DoH com fallback silencioso

**Gravidade:** BAIXA (decisão de projeto, mas o usuário precisa saber).

- `network_security_config.xml:14` (`cleartextTrafficPermitted="true"`) e `AndroidManifest.xml` (`usesCleartextTraffic`): usuário e senha do Xtream vão em texto puro em toda chamada HTTP.
- `Http.kt:197-198`: `followSslRedirects(true)` permite que uma lista em https seja redirecionada para http.
- `Http.kt:215-221`: se o DoH falhar com `UnknownHostException`, volta para o DNS da operadora sem avisar. Quem bloqueia DoH desfaz a proteção escolhida.

**Correção:** `followSslRedirects(false)` para https (ou bloquear https → http quando a URL tem credenciais); opção "DNS seguro estrito"; aviso discreto quando o servidor é http.

---

## 3. Suspeitas (não confirmadas)

- **S1 (billion laughs / DOCTYPE no aparelho).** No aparelho, `Xml.newPullParser()` (`EpgRepository.kt:196`) é o KXmlParser do libcore. Pelo que conheço dele, processa entidades internas declaradas no DOCTYPE (o kxml2 dos testes não processa, por isso T21/T22 passam no JVM). O app não rejeita DOCTYPE nem limita o tamanho do texto, então um XMLTV malicioso poderia expandir entidades até OOM. Não testei sem emulador. **Sugestão:** ler os primeiros KB e recusar `<!DOCTYPE`/`<!ENTITY`, ou contar caracteres de texto e abortar acima de um teto. Ataques externos (XXE com `SYSTEM`) não são resolvidos pelo parser do Android.
- **S2 (corrida entre troca de perfil e filtragem).** `MainViewModel.applyParental` (`:398-420`) captura `rules()` antes de `withContext(Default)` e grava `live`/`Session.live` no fim, sem versão nem cancelamento. `parentalChanged()` (`:488-495`) lança outra coroutine em paralelo com a do `loadJob`/`libJob`. Se a filtragem antiga (perfil Principal, 100 mil canais numa TV lenta) terminar depois da nova (KIDS), `Session.live`, usado pelo painel do player, pela multi-tela e pelo guia, fica com a lista do perfil anterior. **Sugestão:** um `Job` único para `applyParental` com `cancel()`, ou um contador de geração que descarta resultados velhos.
- **S3 (5 decodificadores ao mesmo tempo).** `PlayerActivity.kt:843-850` (multi-tela) inicia a `MultiViewActivity` e só libera o próprio player no `onStop`, que vem depois do `onStart` da nova tela com 4 players (`MultiViewActivity.kt:106-112`). O caminho inverso (`MultiViewActivity.kt:179-187`) faz o mesmo. São cerca de 5 MediaCodec simultâneos, e muitas TV Box só têm 2 a 4 instâncias de hardware. Pode dar `DECODER_INIT_FAILED` ou fallback para decodificador por software (4K travando). O `onPause` do player também não pausa, então o áudio se sobrepõe. **Sugestão:** liberar ou pausar em `onPause` antes de abrir a outra tela.
- **S4 (fila global trocada com o player vivo, por exemplo em PiP).** `PlayerActivity` lê `PlaybackQueue.channels` dinamicamente. `playCurrent` (`:412`) e `handleError` (`:692`) usam `channels[index]` sem `getOrNull`. Se outra tela trocar a fila (por exemplo, abrir um canal de um grupo menor enquanto o PiP toca) e um erro de reprodução chegar antes do `onNewIntent`, ocorre `IndexOutOfBoundsException`. O `progressSaver` também pode salvar a posição do filme antigo na URL do novo. **Sugestão:** a Activity guardar a própria cópia da lista e usar `getOrNull` em todos os acessos.
- **S5 (custo no `onDraw` do guia).** `EpgGridView.kt:389` chama `epg.logo(ch)` (sem cache) por linha visível em todo frame. São até 3 `nameKey` por canal sem `tvg-logo`, a 24,7 µs cada no PC (T26). Numa TV Box isso deve somar vários ms por frame ao rolar o guia. **Sugestão:** cache por URL, como `programmes()`.
- **S6 (domínio de origem do trailer).** `TrailerActivity.kt:84,177` deixa o WebView navegar para `https://iptvplayer4k.app/…` com o bridge `App` exposto. Se o domínio não for do desenvolvedor, quem o registrar pode servir conteúdo ali. Hoje o bridge é inofensivo. **Sugestão:** usar um domínio próprio ou não permitir navegação de topo para a BASE.
- **S7 (URLs locais na lista).** `M3uParser.looksLikeUrl` (`:179-182`) aceita `file://`, `content://` e caminhos `/…`, e o `DefaultDataSource` do player abre esses esquemas. Uma lista maliciosa faria o player ler arquivos privados do app. Não achei canal de exfiltração (o conteúdo não sai do aparelho). **Sugestão:** aceitar só http/https/rtsp/rtmp em listas remotas.
- **S8 (PIN com dígitos não ASCII).** `Pin.isValid` (`Pin.kt:17`) usa `isDigit()`, que aceita `١٢٣٤` ou `１２３４`. Um PIN criado por teclado de outra língua não seria digitável no controle remoto.
- **S9 (senha visível sem PIN).** `dialog_playlist.xml:124` tem o "olho" (`password_toggle`). Sem PIN dos pais, que é o padrão, qualquer pessoa no aparelho abre "Editar lista" e vê a senha do Xtream (`MainActivity.kt:1077`). Talvez valha esconder o olho em listas já salvas.
- **S10 (process death).** Depois que o sistema mata o processo, `PlayerActivity`/`DetailsActivity` se fecham sozinhas, porque `PlaybackQueue`/`Session` ficam vazios (`PlayerActivity.kt:268`, `DetailsActivity.kt:66`). Não fecha o app, mas o usuário volta à tela inicial sem aviso.

---

## 4. Resumo

- **Casos:** 26 testes JVM (milhares de entradas de fuzz com semente fixa), 23 verificações de código e configuração, e o lint. São 49 casos.
- **Defeitos:** 16 no total, sendo 2 ALTA, 6 MÉDIA, 8 BAIXA e nenhum CRÍTICO. Há ainda 10 suspeitas.
- **Prioridade de correção:** D1 (crash em loop) → D2 (8888) → D3/D4/D5 (DoS/OOM por lista) → D6 (filmes com senha especial) → D7 (Keystore).
