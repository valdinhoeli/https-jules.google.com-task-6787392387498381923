# Relatório de QA — Dra. Helena (controle dos pais, perfis e senhas)

**App:** Eli Player 4K 1.13.2 · **Data:** 30/11/2026 · **Método:** testes JVM combinatórios + auditoria de código (sem emulador, a pedido)
**Teste:** `app/src/test/java/com/iptv/player4k/qa/HelenaParentalTest.kt` (17 testes: 10 passam, 7 falham de propósito, um por defeito)
**Evidências:** `/tmp/claude-0/-home-user-https-jules-google-com-task-6787392387498381923/67fba44d-5a0a-555a-9933-6e313064494c/scratchpad/qa/helena/`
(`matriz-divergencias.csv`: 3.208 linhas com cada combinação divergente; `matriz-resumo.txt`; `TEST-…HelenaParentalTest.xml`)

Comando: `flock …/qa/gradle.lock ./gradlew -q testReleaseUnitTest --tests 'com.iptv.player4k.qa.HelenaParentalTest'`

## Como os testes funcionam

- `ParentalPolicy.rules(store, lista)` é chamado **de verdade**, com um `PlaylistStore` real. O teste roda num class loader
  isolado ("sandbox") que carrega as classes do app junto com duas peças feitas para o teste: um `org.json` mínimo
  (a versão do android.jar de teste só responde "not mocked") e um `android.os.SystemClock` em que o teste controla
  a hora. Assim dá para testar os perfis Principal, criado e KIDS, o PIN com tempo de bloqueio, a senha do perfil
  e "reiniciar o aparelho". Nada em `app/src/main` foi alterado.
- **Matriz (69.120 casos)**, montada em laços:
  - perfil: Principal, criado, KIDS;
  - PIN: sem PIN, com PIN, com PIN e desbloqueado (30 min);
  - faixa etária: nenhuma, 10, 12, 14, 16, 18;
  - bloqueio de adultos: sim/não;
  - "pedir PIN para sem classificação": sim/não;
  - grupos bloqueados: sim/não;
  - classificação do título: L, 10, 12, 14, 16, 18, nenhuma, só no nome ("[16]");
  - título adulto: não, grupo "Adultos +18", grupo "XXX", grupo "Hot", "+18" no nome;
  - tipo: canal ao vivo / filme;
  - momento: lista / hora de tocar.
- **Resultado esperado:** calculado a partir das regras do README/CONTEXTO.
- **Resultado obtido:** o que o app faz em cada ponto do código:
  - listas: `isBlocked(idade da lista, grupo)`, mais `Kids.isKidsChannel`/`isKidsMovie` no KIDS;
  - play de filme: `isBlockedAtPlay(idade ?: fromTitle(nome), grupo)`;
  - play de canal ao vivo: o player não verifica nada (`PlayerActivity.kt:447-459`), então vale só a lista de onde o canal veio.

## Casos de teste

| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| HP-M01 | Matriz completa: 69.120 combinações (acima) comparadas com as regras | 0 divergências | **3.208 divergências, todas "liberado quando deveria bloquear"**: Hot 1.728 · adulto pelo nome 1.120 · classificação no nome 360 | FALHOU (D01–D04) |
| HP-M02 | A mesma matriz, sem os 3 padrões dos defeitos D01–D04 | 0 divergências e nenhum bloqueio a mais | 0 divergências, 0 bloqueios indevidos | PASSOU |
| HP-M03 | Regras que `ParentalPolicy` devolve para cada perfil: KIDS desbloqueado com faixa 18 e adulto desligado; criado sem PIN; criado desbloqueado; Principal sem PIN, com e sem faixa; Principal com PIN | KIDS sempre ligado, 10 anos, adulto e "sem classificação" ligados; criado com as regras dele; desbloqueio libera tudo, menos no KIDS; Principal sem PIN: faixa sim, adulto não | Conforme | PASSOU |
| HP-D01 | Canal "Brasileirinhas XXX HD" no grupo "Variedades", perfil com bloqueio de adultos | some da lista e não toca | aparece e toca | FALHOU (D01) |
| HP-D01b | Canal "Canal Erótico +18" no grupo "Filmes 24h", perfil de 10 anos | some e não toca | aparece e toca | FALHOU (D01) |
| HP-D02 | `isAdult` em grupos adultos comuns | todos reconhecidos | "Hot", "Canais Hot", "HOT 24H", "Privê", "Brasileirinhas" **não** são reconhecidos | FALHOU (D02) |
| HP-D03 | Filme "O Exorcismo [16]" e canal "Cine Terror (18)", perfil de 12 anos | escondidos das listas; canal não toca | os dois aparecem; o canal toca; o filme só é barrado no play | FALHOU (D03/D04) |
| HP-D04 | KIDS com "Festa da Salsicha [18]" (Animação) e "Desenhos Adultos 24h [18]" (Infantil) | nada 18 no KIDS | "Festa da Salsicha [18]" aparece no KIDS, com capa | FALHOU (D04) |
| HP-D05 | Perfil atual = KIDS, mas a lista de perfis cifrada não pode ser decifrada (chave perdida ou dado corrompido) | continua restrito ("falha fechada") | regras desligadas (enabled=false, 18 anos) | FALHOU (D09) |
| HP-K01 | Extração KIDS: "Kids XXX", "Cartoon +18", Disney no grupo Adultos, desenho 14 anos, Rick and Morty | fora do KIDS; 12 anos entra na extração mas é barrado pela regra de 10 anos | Conforme | PASSOU |
| HP-R01 | Leitura de classificação: L, Livre, 12 anos, 16+, +18, PG-13, TV-MA, NC-17, R, 13, 17, A12, M/18, NR; nomes "[16]", "+18", "(14+)", "Apollo 13" | idades corretas (arredonda para cima) | Conforme | PASSOU |
| HP-P01 | PIN: hash com sal, verificação, PIN válido (4–8 dígitos) | sal aleatório, hash sem o PIN, só o PIN certo passa, 8888 não confere | Conforme | PASSOU |
| HP-P02 | 5 erros de PIN; PIN certo durante o bloqueio; reabrir o app; 8888 em `checkPin`; 6º erro; recuperação | 30 s, depois 60 s; PIN certo recusado durante o bloqueio; o bloqueio continua após reabrir; 8888 não libera conteúdo, só remove/troca | Conforme | PASSOU |
| HP-P03 | 13 erros seguidos; depois "reinício do aparelho" (relógio monotônico volta a zero) | espera máxima de 15 min; ainda bloqueado após o reinício | Conforme | PASSOU |
| HP-P04 | Senha do perfil (5678) × PIN dos pais (1234) × 8888 | contadores separados; 8888 e o PIN dos pais não abrem o perfil; senha certa recusada durante o bloqueio | Conforme | PASSOU |
| HP-P05 | Procurar o PIN e a senha em texto puro no armazenamento | ausentes | ausentes (só "sal:hash"; no aparelho, ainda cifrado com AES-GCM) | PASSOU |
| HP-P06 | Desbloqueio do PIN liga e desliga as regras do Principal com PIN | abre e fecha | Conforme (mas ver D06: as telas abertas não são refiltradas quando os 30 min acabam) | PASSOU |

### Auditoria de caminhos (leitura de código)

| ID | Caminho | Passa pelo filtro? | Resultado |
|---|---|---|---|
| HP-A01 | Lista ao vivo, grupos, favoritos, recentes (`MainViewModel.kt:406`, `:530-545`) | Sim: `live` filtrado; recentes via `byUrl` filtrado | PASSOU (com os limites de D01–D03) |
| HP-A02 | Guia/EPG e prévia (`EpgFragment.kt:220-226`) | Sim: `vm.state.channels` | PASSOU |
| HP-A03 | Busca de canais (`MainViewModel.applyFilter`) e de filmes/séries (`VodFragment.kt:148`, `VodRows.search` com `rules`) | Sim | PASSOU |
| HP-A04 | Filmes/Séries: início, grupos, Minha lista, Continuar assistindo, Recomendados, "Porque você assistiu" (`VodRows.kt:98-175`) | Sim: tudo parte de `visible(…, rules)` | PASSOU |
| HP-A05 | Detalhes: botão Assistir e episódios (`DetailsActivity.kt:155-157`, `PlayerActivity.kt:189-240`) | Sim: o player confere antes de carregar (busca a idade nos detalhes por até 6 s, depois lê o nome) | PASSOU |
| HP-A06 | Prateleiras "Novos filmes / Novas séries" (`MainViewModel.recomputeHome`, `VodRows.kt:84-95`) | Sim; escondidas no KIDS (`MainActivity.kt:553`) | PASSOU |
| HP-A07 | Rodapé "Eventos esportivos" (`MainViewModel.refreshSports` usa `live`; escondido no KIDS, `MainActivity.kt:628`) | Sim, mas o atalho de abrir o canal tem um caminho alternativo | FALHOU (D08) |
| HP-A08 | Abas KIDS/ESPORTES/NOVELAS (`MainViewModel.recomputeKids`, `ThemeFragment`) | Sim (KIDS: extração + regra de 10 anos) | PASSOU (com os limites de D02–D04) |
| HP-A09 | Multi-tela (`MultiViewActivity.kt:80-81`, `:247`) | Sim: `Session.live` | PASSOU (ver D10) |
| HP-A10 | Painel de canais no player, zapear CH+/CH-, PiP anterior/próximo (`ChannelPanel.kt:99-117`, `PlayerActivity.kt:867`, `:1114-1124`) | Só se a fila (`PlaybackQueue`) e o `Session.live` estiverem atualizados: **canal ao vivo não é verificado no play** | FALHOU (D05, D06) |
| HP-A11 | "Abrir no último canal assistido" (`MainActivity.kt:714-728`) | Usa `Session.live` antigo logo após escolher o perfil | FALHOU (D05) |
| HP-A12 | Trailer / "Buscar trailer" (`DetailsActivity.kt:86-91`, `TrailerActivity.kt:180-196`) | Não | FALHOU (D07) |
| HP-A13 | Troca de perfil: o desbloqueio não passa de um perfil para outro (`ProfilesActivity.kt:229-230`); sair do KIDS pede o PIN (`:237`) | Sim (sem PIN cadastrado, sai livre: ver R2) | PASSOU |
| HP-A14 | Telas de PIN e senha: FLAG_SECURE (`PinDialog.kt:135`), campo oculto da acessibilidade (`SecureField`), `numberPassword` | Sim | PASSOU |
| HP-A15 | PIN em log: nenhum `Log` com PIN; o Media3 fica com log desligado no release (`App.kt:16`) | Sim | PASSOU |
| HP-A16 | Senha do perfil na abertura: Voltar fecha o app (`ProfilesActivity.kt:86-90`, `finishAffinity`); cancelar a senha não troca de perfil | Sim | PASSOU |
| HP-A17 | Processo morto → senha: `MainActivity.kt:117-121` (`Session.unlockedProfileId` some com o processo, então pede de novo); o player sem fila fecha (`PlayerActivity.kt:268`); Detalhes sem catálogo fecha | Sim | PASSOU (ver D11: Ajustes) |
| HP-A18 | O 8888 não aparece na interface (`strings.xml:421` só fala em "PIN de recuperação (fale com o suporte)") | Ausente da interface | PASSOU (ver R1) |
| HP-A19 | Capas e nomes adultos no KIDS: extração por grupo e nome (`Kids.kt:55-61`) | Sim para "adulto"; não para classificação só no nome | FALHOU (D04) |

**Total:** 17 testes JVM (69.120 combinações na matriz) e 19 caminhos auditados.

## Defeitos encontrados

### D01 — CRÍTICA — Conteúdo adulto pelo NOME (grupo comum) não é bloqueado pelo "Bloquear conteúdo adulto"
- **Passos:**
  1. Perfil criado "Ana" com PIN dos pais e "bloquear adultos" ligado (o padrão). Funciona com qualquer faixa.
  2. A lista tem o canal "Brasileirinhas XXX HD" (ou "Canal Erótico +18", "Playboy TV") no grupo "Variedades" ou "Filmes 24h".
  3. Abrir TV AO VIVO → o canal aparece → tocar.
- **Esperado:** some de todas as listas do perfil e não toca.
- **Obtido:** aparece e toca sem PIN. A detecção de adulto só olha o grupo, nunca o nome. No filme, o mesmo nome escapa da
  lista e do play quando a faixa é 18 (só bloqueio de adultos). O KIDS está protegido, porque a extração olha o nome.
- **Evidência:** `HelenaParentalTest.defeito_adultoPeloNome_naoEBloqueado` e `…_perfilCrianca10Anos_aoVivo`; matriz:
  1.120 combinações `D-ADULTO-NOME` (Principal e criado; ao vivo e filme; lista e play).
- **Onde:**
  - `security/Parental.kt:88-94`: `isBlocked(age, group)` chama `AgeRating.isAdult(group)` e não recebe o nome;
  - `ui/MainViewModel.kt:406`, `ui/vod/VodRows.kt:63-100`: chamadas que passam só o grupo;
  - `player/PlayerActivity.kt:447-459`: o canal ao vivo não é verificado no play.
- **Correção:** passar o nome para as regras (`isBlocked(age, group, name)`) e tratar `isAdult(name)` como adulto. Na lista,
  usar `age ?: AgeRating.fromTitle(name)`. Ver também a defesa no player em D05.

### D02 — CRÍTICA — Grupos "Hot", "Canais Hot", "Privê", "Brasileirinhas" não são reconhecidos como adultos
- **Passos:**
  1. Lista com o grupo "Canais Hot" (comum nas listas brasileiras para conteúdo adulto).
  2. Perfil de criança (criado, 10 anos, bloqueio de adultos ligado), ou o Principal com PIN.
  3. TV AO VIVO → o grupo e os canais aparecem e tocam. Na tela de grupos bloqueados, o grupo também não ganha o rótulo "(+18)".
- **Esperado:** tratado como adulto: some com o bloqueio de adultos, conta como 18 anos na faixa etária e aparece com "(+18)" na tela de bloqueio.
- **Obtido:** liberado em todos os perfis. No KIDS, um canal com nome infantil dentro de um grupo "Hot" também passa.
- **Evidência:** `defeito_gruposAdultosComunsNaoReconhecidos`; matriz: 1.728 combinações `D-ADULTO-HOT` (Principal, criado, KIDS).
- **Onde:** `security/Parental.kt:9-11` (expressão regular `adultRe` sem "hot", "prive", "brasileirinhas"…).
- **Correção:** incluir `hot` como palavra isolada e outros termos comuns ("privê", "sex", "brasileirinhas", "venus", "x-rated"…),
  com testes contra falsos positivos ("Hot Wheels" pode ir para uma lista de exceções). Avaliar também a lista
  `notKids` em `Kids.kt:49-53`.

### D03 — CRÍTICA — Classificação escrita só no nome ("(18)", "[16]") é ignorada nas listas e no play de canais ao vivo
- **Passos:**
  1. Perfil de 12 anos (criado ou Principal com faixa).
  2. Canal "Cine Terror (18)" no grupo "Filmes 24h", sem `tvg-rating`.
  3. TV AO VIVO → aparece → toca.
  4. No KIDS: o canal "Desenhos Adultos 24h [18]" no grupo "Infantil" entra nos canais KIDS e toca.
- **Esperado:** a faixa etária vale para a idade lida do nome (o README 1.11.2 diz que a classificação é lida do nome).
- **Obtido:** só o play de filme/série lê o nome (`PlayerActivity.kt:232/238`). As listas usam apenas `it.age`, e canal
  ao vivo não tem verificação no play, então o canal toca.
- **Evidência:** `defeito_classificacaoNoTitulo_ignoradaNasListasEAoVivo`, `defeito_kids_mostraTituloComClassificacao18NoNome`;
  matriz: 360 combinações `D-CLASSIF-NO-TITULO` (Principal, criado, KIDS; ao vivo na lista e no play).
- **Onde:** `ui/MainViewModel.kt:406` e `:430-431`; `data/Kids.kt:55-56` (`blocked` não usa `fromTitle`); `data/M3uParser.kt:91-93`
  (a idade só vem de `tvg-rating`, `rating`…).
- **Correção:** calcular a idade uma vez no parser (`age = parse(attrs) ?: AgeRating.fromTitle(name)`), no M3U e no
  Xtream. Assim listas, KIDS e player usam a mesma idade.

### D04 — ALTA — KIDS e perfis com faixa mostram capa, nome e sinopse de títulos 16/18 (classificação no nome)
- **Passos:**
  1. Perfil KIDS.
  2. O catálogo tem "Festa da Salsicha [18]" na categoria "Animação", sem classificação do servidor.
  3. Abrir a aba KIDS → o filme aparece com capa. Abrir os detalhes → sinopse, elenco e o botão de trailer (ver D07).
- **Esperado:** nada acima de 10 anos aparece no KIDS.
- **Obtido:** aparece. O play é barrado: o player lê "[18]" e o KIDS exige PIN para títulos sem classificação.
- **Evidência:** `defeito_kids_mostraTituloComClassificacao18NoNome` (falha com `[Festa da Salsicha [18]]`).
- **Onde:** `data/Kids.kt:55-56` e `:63-64`; `ui/MainViewModel.kt:428-432`.
- **Correção:** a mesma de D03. Na extração KIDS, recusar títulos com `fromTitle(name) > 10`.

### D05 — CRÍTICA — "Abrir no último canal" após escolher o perfil na abertura usa a lista do perfil ANTERIOR, e o player toca qualquer canal dessa fila
- **Passos:**
  1. Ajustes → "Abrir no último canal assistido" ligado (opção global).
  2. Último uso no Principal sem restrição. O perfil KIDS (ou "Ana", 10 anos) tem um canal nos recentes, por exemplo
     "Disney Channel", que na lista completa fica num grupo misto ("Canais Fechados", com canais 16/18 ou adultos).
  3. Abrir o app → "Quem está assistindo?" → esperar a lista carregar (1–2 s) → escolher KIDS.
- **Esperado:** abre o canal infantil com uma fila só de canais permitidos para o KIDS.
- **Obtido (sequência de chamadas no código):**
  1. `MainActivity.onResume` chama `applyProfile()` **antes** de `vm.onScreenResumed()` (`MainActivity.kt:174-176`).
  2. `applyProfile` chama `maybeStartLastChannel` (`:708-711`).
  3. `maybeStartLastChannel` monta a fila com `Session.live.filter { group == ch.group }` (`:720-724`). Esse `Session.live`
     ainda é o do perfil anterior: `applyParental` só roda depois, em segundo plano (`MainViewModel.kt:488-495`).
  4. No player, canal ao vivo toca direto, sem verificação (`PlayerActivity.kt:455-459`). CH+/CH-, o botão Próximo e
     os botões do PiP (`:867-871`, `:1114-1124`) percorrem essa fila, que nunca é refiltrada.
  5. Resultado: a criança zapeia para canais bloqueados ou adultos dentro do KIDS.
- **Evidência:** leitura de código (linhas acima). **Não reproduzido em emulador** (os emuladores estão reservados a outros agentes). Sugiro confirmar no
  emulator-5554: ligar a opção, assistir Disney no KIDS, voltar para o Principal, matar o app, abrir, escolher KIDS e apertar CH+.
- **Correção:**
  - em `maybeStartLastChannel`, só montar a fila depois de `applyParental` do perfil atual (por exemplo, guardar o id do
    perfil com o `live` e conferir);
  - **defesa no player:** em `playCurrent`, para ao vivo, conferir `ParentalPolicy.rules(...).isBlocked(age ?: fromTitle(name), group)`
    e, no KIDS, `Kids.isKidsChannel`. Isso fecha D01, D03, D05, D06 e D08 de uma vez.

### D06 — ALTA — O desbloqueio de 30 min não expira enquanto a tela inicial ou o player continuam abertos
- **Passos:**
  1. Perfil com PIN → menu → Desbloquear (PIN). As listas passam a mostrar tudo, inclusive adultos.
  2. Deixar o app na tela inicial ou num canal por mais de 30 min. Entregar o aparelho para a criança.
  3. Abrir TV AO VIVO (trocar de seção não refiltra) ou zapear no player ou pelo painel de canais.
- **Esperado:** depois de 30 min (README: "desbloqueio temporário (30 min)") tudo volta a ser bloqueado.
- **Obtido:**
  - `ParentalSession` só guarda o horário de expiração. As listas só são refeitas em `onScreenResumed`, quando a tela
    volta ao primeiro plano (`MainViewModel.kt:471-485`). Não há temporizador.
  - Trocar de seção dentro da mesma tela não refaz as listas. Canal ao vivo não é verificado no play.
  - Os canais adultos continuam acessíveis indefinidamente. Filmes estão protegidos: o player recalcula as regras no play.
- **Onde:** `security/Parental.kt:109-121`; `ui/MainViewModel.kt:471-485`; `player/ChannelPanel.kt:99-117` (usa `Session.live` antigo).
- **Correção:**
  - agendar um `parentalChanged()` para o momento da expiração e refazer as listas ao mostrar uma seção;
  - no player, observar a expiração (`ParentalSession.isUnlocked` a cada troca de canal) e usar a defesa de D05.

### D07 — ALTA — Trailer e "Buscar trailer" ignoram o controle dos pais e permitem sair do KIDS para o YouTube
- **Passos:**
  1. Perfil KIDS (ou "Ana", 10 anos) → um filme → Detalhes.
  2. Sem trailer informado → "Buscar trailer". Abre o app do YouTube (ou o navegador) com a busca "nome trailer": fora do app, sem restrição.
  3. Com trailer informado, o trailer toca dentro do app mesmo quando o Assistir mostra cadeado (título 16/18 com a idade só
     nos detalhes). Tocar no logo do YouTube dentro do player também abre o YouTube fora do app.
- **Esperado:** no KIDS, sem trailer externo (ou com PIN); trailer de título bloqueado pede o PIN como o Assistir.
- **Obtido:** nenhuma verificação. A criança sai do ambiente restrito para o YouTube ou o navegador.
- **Onde:**
  - `ui/details/DetailsActivity.kt:86-91`: o botão sempre visível e sem verificação; o cadeado de `:155-157` vale só para o Assistir;
  - `ui/trailer/TrailerActivity.kt:180-188` (`openUrl(searchUrl)`) e `:82-89` (links abrem fora).
- **Correção:** esconder "Buscar trailer" e bloquear os links externos no perfil KIDS e em perfis com faixa. Para título com
  `isBlockedAtPlay`, pedir o PIN (`PinDialog.requireText`) antes do trailer.

### D08 — MÉDIA — O evento esportivo abre o canal mesmo quando ele não está na lista permitida
- **Passos:**
  1. Trocar do Principal para "Ana", com o grupo "Esportes Premium" bloqueado ou faixa 12.
  2. Na tela inicial aparecem por instantes os eventos calculados com a lista anterior: `renderSports(vm.sports.value)` em
     `onResume`, recalculado só depois do `applyParental` assíncrono. Em listas de 50–100 mil canais numa TV Box, esse tempo
     é longo (README 1.12.1).
  3. Tocar num evento ao vivo de um canal bloqueado.
- **Esperado:** canal fora de `Session.live` nunca abre.
- **Obtido:** `SportActions.open` usa `listOf(e.channel)` quando o canal não está na lista permitida e toca assim mesmo.
- **Onde:** `ui/home/SportActions.kt:32-34`.
- **Correção:** `if (e.channel !in Session.live) return` com um aviso de "bloqueado". Também usar a defesa no player de D05.

### D09 — MÉDIA — "Falha aberta": se a lista de perfis cifrada não puder ser lida, o perfil KIDS vira o Principal sem restrição
- **Passos:**
  1. Perfil atual = KIDS, sem PIN.
  2. A chave do Keystore se perde, por exemplo depois de mudar o bloqueio de tela em alguns aparelhos, ou o dado
     `profiles` fica corrompido.
  3. `profiles()` devolve só o Principal; `currentProfile` cai no Principal.
- **Esperado:** continuar restrito (KIDS ou o mais restrito) e pedir o PIN.
- **Obtido:** `ParentalPolicy.rules` devolve `OPEN` (enabled=false, 18 anos): conteúdo adulto liberado no aparelho da criança.
- **Evidência:** `defeito_perfisIlegiveis_kidsViraPrincipalAberto`.
- **Onde:** `data/PlaylistStore.kt:72-75` (`getSecure` engole o erro), `:100-105` e `:124-130`.
- **Correção:** se `profile_cur` aponta para um perfil que não existe mais (e não foi apagado pelo app), ou se a leitura
  falhou, tratar como KIDS ou bloqueado até o PIN. Guardar a marca "kids" do perfil atual também fora do JSON cifrado.

### D10 — BAIXA — O perfil KIDS chega à multi-tela pelo botão do player
- **Passos:** KIDS → um canal infantil → controles → botão Multi-tela.
- **Esperado:** README 1.9.0: KIDS "sem listas, ajustes, busca ou multi-tela".
- **Obtido:** abre `MultiViewActivity`. O conteúdo continua só infantil (`Session.live`), mas a regra do produto é violada.
- **Onde:** `player/PlayerActivity.kt:439` (botão visível em todo canal ao vivo) e `:843-850`.
- **Correção:** `isVisible = ch.kind == LIVE && !store.currentProfile.kids`.

### D11 — BAIXA — Ajustes restaurados depois que o sistema mata o app abrem sem pedir a senha do perfil
- **Passos:**
  1. Perfil "Joao" (senha 5678) → Ajustes → HOME.
  2. O sistema mata o processo (pouca memória, ou `am kill`).
  3. Voltar pelos apps recentes: o Android recria só a tela de Ajustes.
- **Esperado:** pedir a senha antes de mostrar qualquer tela do perfil.
- **Obtido:** Ajustes abre sem senha. Dá para limpar favoritos, recentes e "Continuar" do Joao e mudar DNS e PiP. Os itens
  dos pais pedem o PIN. Ao voltar, a tela inicial pede a senha.
- **Onde:** `ui/settings/SettingsActivity.kt:40-58` (sem verificar `profileLocked`); a verificação só existe em `MainActivity.kt:117`.
- **Correção:** fazer a verificação de `profileLocked && unlockedProfileId != current` num `ActivityLifecycleCallbacks` (como
  `SecureScreen`), para todas as telas, mandando para `ProfilesActivity(startup)`.

## Riscos aceitos pelo produto (não são defeito pela regra atual, mas Helena não aceita)

- **R1 — ALTA:** o PIN de recuperação é o mesmo em todos os aparelhos e é público:
  - aparece em `README.md:107` e `docs/SEGURANCA.md:82` e está no código (`PlaylistStore.kt:409`);
  - ignora o bloqueio por tentativas e zera o contador (`PlaylistStore.kt:290-296`);
  - em "Remover PIN", o 8888 desliga todo o controle dos pais. Depois disso, Gerenciar perfis fica livre: dá para editar
    o próprio perfil e desligar o KIDS.

  Não aparece na interface (PASSOU). Sugestão: um código por aparelho, gerado e mostrado uma única vez ao criar o PIN,
  ou recuperação pelo suporte com desafio e resposta. E tirar o número da documentação pública.
- **R2 — MÉDIA:** sem PIN dos pais, a criança sai do KIDS sozinha e edita os perfis (`PinDialog.kt:19`, `ProfilesActivity.kt:237`).
  Está documentado (README 1.9.0) e a interface avisa (`profile_kids_info_nopin`). Sugestão: exigir a criação de um PIN ao criar um perfil KIDS.
- **R3 — informativo:** no Principal sem PIN, o bloqueio automático de adultos fica desligado (regra do produto).

## Suspeitas (não confirmadas)

- **S1 — MÉDIA:** logo após trocar de perfil, `vm.state.channels`, KIDS/ESPORTES e Novos filmes mostram por um momento o
  resultado do perfil anterior, até o `applyParental` assíncrono terminar (`MainViewModel.kt:488-495`). No KIDS, o cartão
  TV AO VIVO fica escondido. Num perfil criado, a criança pode abrir TV AO VIVO dentro dessa janela, que é maior em lista
  grande numa TV Box. Precisa de emulador para medir a janela.
- **S2 — BAIXA:** depois de reiniciar o aparelho, o bloqueio por tentativas usa o relógio de parede
  (`PlaylistStore.kt:318-327`): adiantar a hora e reiniciar encurta a espera. O ganho para força bruta é pequeno
  (cerca de um palpite por reinício).
- **S3 — BAIXA:** `AgeRating.parse("TV-MA") = 16` (`Parental.kt:33`). TV-MA é 17+, então um perfil de 16 anos vê conteúdo TV-MA.
  É uma escolha de mapeamento, mas fica na faixa permissiva.
