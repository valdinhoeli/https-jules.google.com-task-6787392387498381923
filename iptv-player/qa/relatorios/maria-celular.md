# QA: Dona Maria (68 anos, aposentada) no celular

**Persona:** usuária leiga que ganhou o app do neto. Erra a senha, toca no lugar errado, aperta voltar várias vezes, gira o celular sem querer e sai do app no meio do filme.
**Aparelho:** só o `emulator-5554` (celular 1080x1920, Android 7.0, sem aceleração).
**Versões testadas:**
- **1.13.2**, de 30/11 às 23:15 até a queda da rede: perfis, KIDS, tela inicial, rodapé de esportes, player ao vivo.
- **1.14.0**, primeira build (01/12, a partir das 04:18): perfis, PIN, configurações, listas, TV ao vivo, filmes e busca.
- **1.14.0**, build nova com as correções do coordenador (01/12, a partir das 05:14): reconferência das correções, "continuar de onde parou", episódios, NOVELAS e interrupções.

**Evidências:** `/tmp/claude-0/-home-user-https-jules-google-com-task-6787392387498381923/67fba44d-5a0a-555a-9933-6e313064494c/scratchpad/qa/maria/` (prints `.png`, `uiautomator_surrogate.txt`, plano `casos.md`).
Nenhum arquivo de `app/src/main` foi alterado. Não escrevi teste JVM: tudo foi testado no emulador e conferido no código.

**Ambiente:** a rede do emulador caiu **3 vezes** (30/11 às 23:20 e 23:46, 01/12 às 05:09), sempre depois de alguns minutos de vídeo. Nas três vezes o celular não alcançava mais `10.0.2.2` ("No route to host"), mas alcançava o roteador. O coordenador reiniciou o emulador e as causas ficaram fora do app. Depois disso, cada vídeo tocou no máximo uns 10 s.

## Resumo

| Gravidade | Qtde | Defeitos |
|---|---|---|
| CRÍTICA | 0 | — |
| ALTA | 0 | — |
| MÉDIA | 4 | D01, D02, D03, D04 |
| BAIXA | 7 | D05, D06, D07, D08, D09, D10, D11 |

Achados na 1.13.2 e **já corrigidos** na build nova da 1.14.0: C1 a C5 (seção própria abaixo).

---

## Casos de teste

Legenda da versão: 13 = 1.13.2; 14a = 1.14.0, primeira build; 14b = 1.14.0, build nova.

### 1. Abrir o app e escolher o perfil

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| P01 | 13/14b | Abrir o app pelo ícone (am start) | tela "Quem está assistindo?" | igual (p01.png, n_p01.png) | PASSOU |
| P02 | 14a | Principal (sem senha) | entra direto | entra direto | PASSOU |
| P03 | 14a | Joao com senha **vazia** + OK | mensagem pedindo a senha | "PIN incorreto", e a tentativa conta como erro | **FALHOU (D07)** |
| P04 | 14a | Joao com senha errada (0000, depois 12) | não entra, mensagem clara | "PIN incorreto", não entra | PASSOU (texto: ver D07) |
| P05 | 14a | Joao, depois **Cancelar** | volta à escolha de perfis | volta, perfil anterior mantido | PASSOU |
| P06 | 14a | Toque duplo rápido no Joao | uma janela de senha só | uma janela só (2 janelas da Activity, sem duplicar) | PASSOU |
| P07 | 14a | Joao com 5678 | entra no Joao | entra (830 canais, 646 filmes) | PASSOU |
| P08 | 13/14a | Entrar na Ana (KIDS) | entra sem pedir nada; só conteúdo infantil | igual | PASSOU |
| P09 | 13 | Sair do KIDS, **1ª** tentativa errada (0000) | "PIN incorreto" | "Muitas tentativas erradas. Tente de novo em **900 s**" na primeira tentativa | **FALHOU (C1, corrigido)** |
| P10 | 14a | Sair do KIDS: 0000, vazio, 1111, 2222, 3333 | erro e, na 5ª, espera curta | "PIN incorreto" 4 vezes; na 5ª, "Tente de novo em 30 s"; o 1234 durante a espera também é recusado | PASSOU |
| P11 | 14a | Sair do KIDS: Cancelar | continua no KIDS | continua | PASSOU |
| P12 | 14a | Sair do KIDS com 1234 (depois da espera) | vai para o Principal | vai | PASSOU |
| P13 | 13 | Girar a tela na escolha de perfis | layout se ajusta, rola | ajusta (p_land.png, f_land_scroll.png) | PASSOU |
| P14 | 13/14a/14b | Cartão "Adicionar perfil" no retrato | texto inteiro | 13/14a: aparecia só "Adicionar" (cortado); 14b: "Novo perfil" | **corrigido (C5)** |

### 2. Tela inicial

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| H01 | 13/14b | Ver os 6 cartões e as prateleiras | 6 cartões com contagem; Novos filmes/Novas séries | igual (h01.png, n_home_land.png) | PASSOU |
| H02 | 13 | Tocar num evento do rodapé (Superliga de Vôlei, Esporte Total 16 HD) | abre esse canal | abre o Esporte Total 16 HD com o jogo certo (h03b.png) | PASSOU |
| H03 | 13/14b | Rodapé de esportes ao abrir | "Procurando…" e depois os eventos | 13: "Nenhum evento esportivo…" por uns 20 s e depois "41 ao vivo · 14 em breve"; 14b: "Nenhum evento" o tempo todo | ver Suspeita S1 |
| H04 | 14a | Botão perfil (P) | abre a escolha de perfis | abre | PASSOU |
| H05 | 14a | Botão listas | pede o PIN e mostra "Minhas listas" | igual | PASSOU |
| H06 | 14a | Botão atualizar | recarrega | recarrega (sem aviso, ver Dificuldades) | PASSOU |
| H07 | 14a | Botão configurações | abre as configurações | abre | PASSOU |
| H08 | 13 | BACK 5 vezes seguidas no player e depois mais uma | não fecha o app de surpresa | volta para a tela inicial; o BACK seguinte pergunta "Sair do Eli Player?" | PASSOU |
| H09 | 14b | Girar a tela na tela inicial | layout em paisagem legível | legível (n_home_land.png) | PASSOU |
| H10 | 14b | Toque duplo rápido no cartão FILMES | abre Filmes uma vez | abre Filmes **e** o 2º toque abre os detalhes do filme em destaque | **FALHOU (D09)** |

### 3. TV ao vivo

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| L01 | 14a | Grupos (Todos 980, Favoritos, Recentes, Abertos…) | lista por grupo | igual (l01.png) | PASSOU |
| L02 | 14a | Favoritos vazio | aviso explicando como favoritar | só "0 canais" (ver Dificuldades) | PASSOU c/ ressalva |
| L03 | 14a | Segurar o dedo no canal 2 | vira favorito | estrela aparece, Favoritos 1 (l_fav.png); segurar de novo desfaz | PASSOU |
| L04 | 14a | Tocar no canal 3, assistir 8 s, voltar | toca; entra em Recentes | toca; Recentes 1 | PASSOU |
| L05 | 13 | Player: painel de canais pelo botão ☰ e pelo BACK | abre a lista com os grupos | abre (k11.png, l_grp.png) | PASSOU |
| L06 | 13/14b | Painel sobre vídeo claro | texto legível | 13: coluna do guia transparente, texto sobre as barras coloridas; 14b: fundo escurecido, legível (n_panel.png) | **corrigido (C4)** |
| L07 | 13 | Trocar de grupo e de canal pelo painel | troca | troca (z7c: grupo Notícias); vários toques "perdidos" por lentidão (S3) | PASSOU |
| L08 | 13 | Erro de rede no canal | mensagem em português | "Falha de conexão…" mais o código técnico em inglês `ERROR_CODE_IO_NETWORK_CONNECTION_FAILED` (k09.png) | **FALHOU (C2, corrigido no código)** |
| L09 | 13 | Erro de rede com o painel aberto | o erro não cobre a lista | a caixa de erro ficou por cima da lista de canais (k15.png) | **FALHOU (C3, corrigido no código)** |
| L10 | 14a | Guia (EPG): abrir, tocar num programa | grade e detalhe do programa | funciona; a data no cabeçalho aparece cortada "ter, 1 de dez 05:…" (l_guia.png) | **FALHOU (D10)** |
| L11 | 13 | HOME no player e voltar pelo ícone | volta ao player | volta | PASSOU |
| L12 | 13 | BACK no canal ao vivo | sair do player | abre o painel de grupos; só o 2º/3º BACK sai (ver Dificuldades) | PASSOU c/ ressalva |

### 4. Filmes e séries

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| V01 | 14a | Grupos de filmes (Início, Minha lista, Ação, Comédia…) | lista | igual | PASSOU |
| V02 | 14a | Busca **sem acento** "coracao" | acha "Coração …" | acha (v_s1.png) | PASSOU |
| V03 | 14a | Busca **com acento** "coraçao" (ç pelo teclado) | acha | acha (v_s_acento.png) | PASSOU |
| V04 | 14a | Busca **MAIÚSCULA** "CORACAO AZUL" | acha | acha "Coração Azul 0025/0139/0445…" | PASSOU |
| V05 | 14a | Busca de termo inexistente "xyzqw" | aviso | "Nada encontrado" (v_s3.png) | PASSOU |
| V06 | 14a | Apagar a busca (campo vazio) | volta à vitrine | volta | PASSOU |
| V07 | 14a | Texto da busca dentro de FILMES | "Buscar filme" ou parecido | "Buscar canal" | **FALHOU (D06)** |
| V08 | 14b | Detalhes do filme → Assistir 12 s → BACK | toca, volta aos detalhes | igual (n_play.png) | PASSOU |
| V09 | 14b | "Continuar assistindo" mostra o filme | aparece na fileira | aparece primeiro, com barra de progresso | PASSOU |
| V10 | 14b | Assistir de novo | pergunta continuar/do início | "Você parou em 0:16 de 1:30… Começar do início / Continuar de 0:16" (n_resume.png) | PASSOU |
| V11 | 14b | "Continuar de 0:16" e assistir 3 s | segue de 0:16 | na vez seguinte a pergunta mostrou 0:19 (continuou de onde parou) | PASSOU |
| V12 | 14b | Voltar do filme para os detalhes (rotação travada) | detalhes em pé, como antes | app e sistema ficam **deitados**; o toque em "Assistir" caiu em "Buscar trailer" e abriu o navegador | **FALHOU (D02)** |
| V13 | 14b | Série sem classificação: Assistir | pede o PIN e explica | cadeado + "Bloqueado pelo controle dos pais: sem classificação informada…" | PASSOU |
| V14 | 14b | Temporadas e episódios | lista T1/T2, episódios | igual (n_serie.png) | PASSOU |
| V15 | 14b | Episódio 1 → botão "próximo" | vai para o E2 | vai para T1:E2 sem pedir o PIN de novo (n_ep2_b.png) | PASSOU |
| V16 | 14b | Título do episódio no player | nome legível | "Coração Proibido — Série 0001 · T1:E1 · Coração Proibido — Série 0001 - S01E01" (nome repetido) | **FALHOU (D11)** |
| V17 | 14b | Girar a tela nos detalhes; HOME e voltar | mantém o filme | mantém (n_det_land.png) | PASSOU |

### 5. KIDS, ESPORTES, NOVELAS

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| T01 | 13 | KIDS (perfil Ana): canais e fileiras | só infantil | 120 canais "Kids Fun"; Filmes infantis, Séries infantis, Animação, Desenhos, Infantil, todos "L"; nada adulto (k02.png) | PASSOU |
| T02 | 13 | Grupos no painel do player do KIDS | só grupos permitidos | Todos (120), Favoritos, Recentes, Infantil | PASSOU |
| T03 | 14a | ESPORTES | canais e títulos de esporte | 150 canais Esporte Total; Filmes/documentários e Séries de esporte (t_esp.png) | PASSOU |
| T04 | 14b | NOVELAS | novelas | "No ar agora" (Novela das Nove), 80 canais Viva Novelas, fileira Novelas (t_nov.png) | PASSOU |

### 6. Configurações

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| C01 | 14a | Ligar e desligar os 7 interruptores (eventos, recentes, último canal, qualidade máxima, buffer, 4K, PiP) | muda e volta | todos mudaram e voltaram ao original | PASSOU |
| C02 | 14a | Teste de velocidade: internet (sem internet no emulador) | mensagem clara | "Não foi possível medir. Verifique a internet e tente de novo." | PASSOU |
| C03 | 14a | Teste de velocidade: servidor da lista | resultado | "34,6 Mbps … Ótima: dá para assistir em 4K" | PASSOU |
| C04 | 14a | Limpar favoritos → Cancelar | nada muda | nada muda | PASSOU |
| C05 | 14a | Limpar recentes → Limpar | confirma e apaga | "Pronto, apagado" (s_clear.png) | PASSOU |
| C06 | 14a | "Bloquear categorias adultas" sem PIN | pede o PIN | pede ("Esta ação está protegida…") | PASSOU |
| C07 | 14a | PIN errado 5 vezes seguidas | erro e depois espera | 4× "PIN incorreto"; 5ª: "Tente de novo em 30 s"; Cancelar mantém o interruptor | PASSOU |
| C08 | 14a | Alterar PIN: "esqueci" | orientação sem mostrar a senha de recuperação | "Esqueceu o PIN? Use o PIN de recuperação (fale com o suporte pelo Telegram)." O 8888 **não** aparece em nenhuma tela | PASSOU |
| C09 | 14a | Usar o 8888 em "Alterar PIN" e criar o PIN de novo (12 curto, 1234/4321 diferentes, 1234/1234) | aceita; valida | "Use de 4 a 8 números"; "Os PINs não conferem"; PIN 1234 gravado | PASSOU |
| C10 | 14a | Sobre o aplicativo | versão e contato | "Versão 1.14.0", avisos, Telegram | PASSOU |
| C11 | 14a | Girar a tela com o teste de velocidade aberto | a janela continua | a janela fecha e a tela volta ao topo | **FALHOU (D03)** |
| C12 | 14a | HOME nas configurações e voltar | volta | volta | PASSOU |

### 7. Listas

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| G01 | 14a | Abrir "Minhas listas" | pede o PIN e mostra as listas | igual (Painel marcada) | PASSOU |
| G02 | 14a | Adicionar com a URL **vazia** | mensagem | "Informe uma URL válida (http:// ou https://)" | PASSOU |
| G03 | 14a | Adicionar com texto que não é URL ("minha lista da tv") | mensagem | a mesma mensagem | PASSOU |
| G04 | 14a | `vazia.m3u` | aviso de lista vazia | a tela inicial mostra só zeros, sem aviso; "Nenhum canal encontrado na lista" só dentro de TV AO VIVO | **FALHOU (D04)** |
| G05 | 14a | `quebrada.m3u` | aproveita o que dá | 3 canais | PASSOU |
| G06 | 14a | `html.m3u` | aviso | igual ao G04 (só dentro de TV AO VIVO) | **FALHOU (D04)** |
| G07 | 14a | `http://10.0.2.2:9999/x.m3u` (não existe) | aviso claro | tela inicial com zeros e "Procurando eventos no guia…"; em TV AO VIVO aparece "Nenhum canal encontrado" + "Não foi possível conectar ao servidor da lista…"; a lista fica salva e selecionada | **FALHOU (D04)** |
| G08 | 14a | `mix.m3u` | carrega | 6 canais, 3 filmes, 2 séries | PASSOU |
| G09 | 14a | Botão "Tentar novamente" da lista com erro | ícone coerente | ícone de "+" (adicionar) | **FALHOU (D05)** |
| G10 | 14a | Excluir as 5 listas "Maria …" (⋮ → Excluir lista atual → PIN → Excluir) | confirma e apaga; volta ao Painel | igual; o Painel ficou ativo | PASSOU |

### 8. Perfis

| ID | Versão | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|---|
| F01 | 14a | Novo perfil: pede o PIN dos pais | pede | pede | PASSOU |
| F02 | 14a | Nome vazio + Salvar | mensagem | "Digite um nome" | PASSOU |
| F03 | 14a | Nome com 60 letras | aceitar ou avisar o limite | corta em 20 ("MariaAparecidaMariaA") sem aviso; o erro "Digite um nome" continua aparecendo com o texto digitado | **FALHOU (D08)** |
| F04 | 14a | Nome com emoji "😀Vo" | avatar com o emoji ou uma letra | avatar com **"?" num losango** (f02_emoji.png) | **FALHOU (D01)** |
| F05 | 14a | Girar a tela com "Adicionar perfil" aberto e nome digitado | a janela continua | a janela fecha, o nome se perde e o PIN é pedido de novo | **FALHOU (D03)** |
| F06 | 14a | 6º perfil ("Neto") | limite de 6 | o cartão Adicionar some (sem explicação, ver Dificuldades) | PASSOU |
| F07 | 14a | Editar "Neto" → "Netoinho" | salva | salva | PASSOU |
| F08 | 14a | Excluir os 3 perfis criados | pede confirmação e apaga | "Excluir o perfil …? Favoritos, recentes… serão apagados" → apagado; ficaram Principal, Joao, Ana | PASSOU |

**Total: 87 casos**: 67 passaram (alguns com ressalva de uso), 14 falharam por defeito aberto (D01–D11), 5 falharam na 1.13.2 e já estão corrigidos (C1–C5) e 1 ficou como suspeita (H03 → S1).

---

## Defeitos encontrados

### D01 — MÉDIA — Perfil com emoji no nome fica com o avatar "?" (caractere quebrado)
- **Versão:** 1.14.0.
- **Passos:** Gerenciar perfis → Novo perfil (PIN 1234) → no teclado, segurar a tecla Enter → emoji 😀 → digitar "Vo" → Salvar.
- **Esperado:** avatar com o emoji (ou uma letra). **Obtido:** avatar com um losango "?" (meio emoji). O `uiautomator dump` passa a quebrar nessa tela com `IllegalArgumentException: Illegal character (U+d83d)`, que é a metade solta do emoji, e os leitores de tela também recebem o caractere inválido.
- **Evidência:** `f02_emoji.png`, `f_manage.png`, `uiautomator_surrogate.txt`.
- **Suspeito:** `data/Profile.kt:17` — `name.trim().firstOrNull()?.uppercase()` pega só o primeiro `Char` UTF-16.
- **Correção sugerida:** pegar o primeiro *code point* ou grafema, por exemplo `val cp = name.trim().codePointAt(0); String(Character.toChars(cp))` (ou `BreakIterator.getCharacterInstance()` para emojis compostos), e só aplicar `uppercase()` se for letra.

### D02 — MÉDIA — Depois de ver um filme/episódio, o app (e o celular) ficam deitados
- **Versão:** 1.14.0 (build nova). Reproduzido 3 vezes. Celular com **giro automático desligado**, o caso comum de quem não quer que a tela vire.
- **Passos:** `settings put system accelerometer_rotation 0`, `user_rotation 0` → Filmes → detalhes de um filme → Assistir → (continuar ou do início) → BACK → BACK.
- **Esperado:** voltar aos detalhes e à tela inicial **em pé**. **Obtido:** detalhes e tela inicial continuam em paisagem. `settings get system user_rotation` passa de 0 para **1** e fica assim (`mCurrentRotation=1`). Na prática, a Dona Maria tocou onde ficava "Assistir" e acertou "Buscar trailer", que abriu o navegador (WebView) numa busca do YouTube.
- **Evidência:** `n_det2.png` (detalhes deitados depois do player); log dos comandos: `user_rotation` 0 → 1 durante e depois do player.
- **Suspeito:** o app não grava essa configuração (nenhum `USER_ROTATION`/`requestedOrientation` no código). Ela aparece quando o `PlayerActivity` com `screenOrientation="sensorLandscape"` (`AndroidManifest.xml:82`) abre com o giro travado no Android 7. No caminho TV ao vivo → player → lista ela voltou a 0 numa das vezes. No caminho Detalhes → player → Detalhes ficou 1 em todas.
- **Correção sugerida:** confirmar num aparelho real com Android 7/8 e giro travado. Ao sair do player (`finish()`/`onDestroy`), devolver a orientação com `setRequestedOrientation(SCREEN_ORIENTATION_UNSPECIFIED)` antes de fechar, ou usar `userLandscape`. Também dá para fixar `DetailsActivity`/`MainActivity` no celular em `fullUser`/`unspecified` e testar se o sistema volta ao retrato.

### D03 — MÉDIA — Girar a tela fecha as janelas abertas e perde o que foi digitado
- **Versão:** 1.14.0.
- **Passos:** (a) Gerenciar perfis → Novo perfil (PIN) → digitar "Neto" → girar a tela. (b) Configurações → Medir velocidade → girar.
- **Esperado:** a janela continua com o texto. **Obtido:** (a) a janela some, o nome se perde e, ao tocar em Novo perfil de novo, o **PIN dos pais é pedido outra vez**, porque a liberação `pinOk` se perde quando a tela é recriada. Quem já tinha digitado o nome digitou "Neto" no campo do PIN. (b) a janela some e a lista volta ao topo. Não houve janela vazada nem travamento.
- **Evidência:** `f_rot_dialog.png` (em paisagem, sem a janela), `f_add6a.png` (print vazio = janela de PIN com FLAG_SECURE pedida de novo), `s_rot.png`.
- **Suspeito:** `AndroidManifest.xml:39/62/66` (`MainActivity`, `SettingsActivity` e `ProfilesActivity` sem `configChanges`, ou seja, são recriadas ao girar). `ui/DialogTracker.kt:16-27` fecha as janelas no `ON_DESTROY`, de propósito, para não vazar. O estado (`pinOk`, texto) não é salvo.
- **Correção sugerida:** no celular, usar `DialogFragment` (sobrevive à recriação) ou salvar o estado em `onSaveInstanceState`/ViewModel (`pinOk`, nome, cor, janela aberta) e reabrir. Alternativa simples: `configChanges="orientation|screenSize|…"` nessas três telas, já que elas não trocam de layout entre retrato e paisagem.

### D04 — MÉDIA — Lista com problema: a tela inicial não avisa e a lista ruim fica salva
- **Versão:** 1.14.0.
- **Passos:** Minhas listas (PIN) → + Adicionar nova lista → Link → URL `http://10.0.2.2:9999/x.m3u` (ou `vazia.m3u`, `html.m3u`) → Salvar.
- **Esperado:** aviso na hora ("Não foi possível conectar…", "A lista está vazia", "O endereço não devolveu uma lista") e, de preferência, não trocar para a lista ruim. **Obtido:** a lista é salva e selecionada. A tela inicial mostra "0 canais / 0 filmes / 0 séries…" e "Procurando eventos no guia…" (ou "A lista não tem guia"), sem nenhum aviso de erro. A mensagem só aparece se a pessoa entrar em TV AO VIVO, e ali o título diz **"Nenhum canal encontrado"** mesmo quando o problema é conexão.
- **Evidência:** `g_vazia.png`, `g_9999.png`, `g_9999b.png`, `g_html.png`, `g_v_combo.png`.
- **Suspeito:** `ui/MainViewModel.kt:168-174` (`savePlaylist` salva e seleciona antes de carregar). `ui/MainActivity.kt:950-957`: o aviso de erro existe só no `emptyView` das seções, e o título usa sempre `empty_no_channels`. A tela inicial (cartões/rodapé) não lê `state.error`.
- **Correção sugerida:** mostrar `state.error` na tela inicial (faixa ou cartão "Não foi possível carregar a lista: … [Tentar de novo] [Trocar lista]"). Na primeira inclusão, testar a lista antes de selecioná-la (ou voltar para a lista anterior com um aviso). Usar um título conforme o erro ("Não foi possível conectar").

### D05 — BAIXA — Botão "Tentar novamente" com ícone de "+"
- **Versão:** 1.14.0. **Passos:** lista com erro → TV AO VIVO. **Obtido:** botão "＋ Tentar novamente", que parece "adicionar" (`g_v_combo.png`).
- **Suspeito:** `res/layout/view_empty.xml:46` (`app:icon="@drawable/ic_add"` fixo) e `ui/MainActivity.kt:956`, que troca só o texto.
- **Correção:** trocar o ícone junto (`btnEmptyAction.setIconResource(R.drawable.ic_refresh)`) quando for "Tentar novamente".

### D06 — BAIXA — Busca de filmes e séries diz "Buscar canal"
- **Versão:** 1.14.0. **Passos:** FILMES → lupa. **Obtido:** dica "Buscar canal" (e descrição de acessibilidade "Buscar canal") dentro de Filmes e Séries.
- **Suspeito:** `res/values/strings.xml:15` (`action_search`), usado fixo em `ui/MainActivity.kt:972`.
- **Correção:** dica por seção ("Buscar filme", "Buscar série", "Buscar canal").

### D07 — BAIXA — Senha do perfil: erro fala em "PIN" e o campo vazio conta como tentativa
- **Versão:** 1.14.0. **Passos:** perfil Joao → OK sem digitar nada. **Obtido:** "PIN incorreto", e o clique conta no limite de 5 tentativas (quem aperta OK sem querer gasta tentativas). A janela chama de "senha", mas o erro diz "PIN".
- **Suspeito:** `ui/PinDialog.kt:63-74` (`check()` chama `verify("")` e cai no `verifyWithLockout`) e `strings.xml:232` (`pin_wrong`), usado também para a senha do perfil.
- **Correção:** com o campo vazio, mostrar "Digite a senha" sem contar tentativa. Para `requireProfile`, usar "Senha incorreta".

### D08 — BAIXA — Nome do perfil cortado em 20 letras sem aviso
- **Versão:** 1.14.0. **Passos:** Novo perfil → colar/digitar 60 letras. **Obtido:** fica "MariaAparecidaMariaA" sem contador nem aviso; o erro anterior "Digite um nome" continua visível com o texto preenchido (`f02_20.png`).
- **Suspeito:** `ui/profiles/ProfilesActivity.kt:257` (`LengthFilter(20)`, sem `counterEnabled`). O erro só é limpo ao salvar.
- **Correção:** `til.isCounterEnabled = true; til.counterMaxLength = 20` e limpar `til.error` no `doAfterTextChanged`.

### D09 — BAIXA — Toque duplo no cartão abre também o filme em destaque
- **Versão:** 1.14.0. **Passos:** tela inicial → dois toques rápidos em FILMES. **Obtido:** abre Filmes e o 2º toque cai no destaque da tela nova, abrindo os detalhes de "Noite Perdido 0374". O BACK volta para Filmes, não para a tela inicial.
- **Suspeito:** os cartões da tela inicial (`ui/MainActivity.kt`, seção da home) abrem a seção na hora, sem bloquear cliques repetidos.
- **Correção:** ignorar cliques repetidos por ~600 ms (debounce) nos cartões e no destaque, ou só aceitar toques na seção nova depois da animação de entrada.

### D10 — BAIXA — Guia: data do cabeçalho cortada
- **Versão:** 1.14.0. **Obtido:** "ter, 1 de dez 05:…" cortado na coluna dos canais (`l_guia.png`).
- **Suspeito:** cabeçalho da grade em `ui/epg/EpgGridView.kt`/`EpgFragment.kt` (largura da coluna dos canais).
- **Correção:** mostrar só a data ("ter, 1/12") ou deixar a hora atual fora dessa coluna (ela já aparece na linha azul).

### D11 — BAIXA — Título do episódio repete o nome da série
- **Versão:** 1.14.0. **Obtido:** "Coração Proibido — Série 0001 · T1:E1 · Coração Proibido — Série 0001 - S01E01" (`n_ep1.png`), uma linha comprida e repetida no player.
- **Suspeito:** `ui/vod/VodRows.kt:228` junta `"${s.name} · " + ep_label(e.title)` mesmo quando o título do episódio já começa com o nome da série (comum em painéis Xtream).
- **Correção:** se `e.title` começar com `s.name`, tirar o prefixo (e o " - ") antes de montar; ou mostrar só "T1:E1 · Episódio 1".

---

## Achados da 1.13.2 já corrigidos na 1.14.0 (build nova)

| ID | Achado na 1.13.2 | Situação na 1.14.0 |
|---|---|---|
| C1 | Erros de PIN antigos nunca "esfriavam": a **1ª** tentativa errada ao sair do KIDS já deu "Tente de novo em 900 s" (15 min, em segundos) | Conferido no aparelho: as 4 primeiras erradas dão "PIN incorreto" e a 5ª "30 s". O texto em minutos está no código (`PinDialog.lockText`), mas não cheguei aos 15 min no aparelho. |
| C2 | Erro do player mostrava `ERROR_CODE_IO_NETWORK_CONNECTION_FAILED` (inglês técnico) | Corrigido no código (`PlayerActivity.kt:770`, "Código do erro: …"). Não reconferido no aparelho: precisaria derrubar a rede de novo. |
| C3 | Caixa de erro ficava por cima do painel de canais (k15.png) | Corrigido no código (`openPanel` esconde o erro e `showError` não aparece com o painel aberto). Não reconferido no aparelho, pelo mesmo motivo. |
| C4 | Coluna do guia do painel transparente sobre vídeo claro (l_grp.png) | Conferido: fundo escurecido, legível (n_panel.png). |
| C5 | "Adicionar perfil" cortado em "Adicionar" no retrato (p01.png, r_p01.png na 1.14.0 da 1ª build) | Conferido: "Novo perfil" inteiro (n_p01.png). |

---

## Suspeitas (não confirmadas)

- **S1 — Rodapé "Nenhum evento esportivo no guia nas próximas 24 horas".** Na 1.13.2, ao sair do KIDS para o Principal, apareceu "Nenhum evento" por uns 20 s e depois "41 ao vivo · 14 em breve" (o certo seria "Procurando eventos no guia…"). Na 1.14.0, às 05:15, ficou "Nenhum evento" por mais de 2 min, embora o guia tivesse jogos (por exemplo "Champions League: Athletico x …" 09:30 e "Brasileirão: Ceará x Internacional" 13:30 no Esporte Total 16). Pode ser correto: o guia guardado é de ontem e `SportsEvents.select` descarta como reprise o confronto que já passou mais de 20 min antes, e no servidor simulado os confrontos se repetem. Também pode haver uma janela em que `_sports` fica vazio enquanto o índice é recalculado (`MainViewModel.kt:310-327`, `MainActivity.kt:653-655`). Vale um teste JVM com o guia simulado.
- **S2 — Toques "perdidos" no player.** Na 1.13.2, vários toques no painel e nos botões não surtiram efeito. Num teste controlado (z7a–z7c) funcionou, então atribuo à lentidão do emulador e ao sumiço automático dos controles (7 s). Não relato como defeito.
- **S3 — Rede do emulador cai com vídeo contínuo.** É ambiente, não o app. Mas o player só mostra "Reconectando… (n/4)" e depois o erro. Para a Dona Maria, uma frase como "Sem internet. Confira o Wi-Fi" ajudaria a saber o que fazer.

---

## Dificuldades de uso (o que confunde uma pessoa leiga, mesmo sem ser erro)

1. **O teclado cobre o botão Salvar** na janela "Adicionar perfil" (a janela é comprida). A Dona Maria tocou onde estava "Salvar" e digitou um "m" no nome (`f02_vazio.png`). Precisa fechar o teclado antes, coisa que ela não sabe.
2. **BACK no canal ao vivo não sai do player:** abre a lista de grupos. Ela aperta voltar e "aparece outra tela". São precisos 2 ou 3 BACKs. Sugestão: no celular, o 1º BACK sai, ou mostrar "Aperte voltar de novo para sair".
3. **Os controles do player somem rápido (7 s)** e o 1º toque só faz eles aparecerem. Ela toca em "próximo" e nada acontece. Sugestão: no celular, 10 s ou mais e botões maiores.
4. **Favoritos vazio mostra só "0 canais".** Não diz como favoritar (segurar o dedo no canal). Também não há aviso ao favoritar, só a estrelinha.
5. **Recentes numera pela posição:** o canal "3" aparece como "1" na lista de Recentes. Quem decora o número do canal se perde.
6. **Para excluir uma lista**, é preciso entrar em TV AO VIVO → ⋮ → "Excluir lista atual". Na tela "Minhas listas" não há como excluir nem editar.
7. **Limite de 6 perfis:** o cartão "Novo perfil" simplesmente some, sem frase dizendo que o máximo é 6.
8. **Depois de excluir um perfil**, a tela sai do modo "Gerenciar" sozinha. Para excluir outro é preciso entrar de novo, e os cartões mudam de lugar.
9. **"Esqueceu o PIN? … fale com o suporte pelo Telegram"** aparece sem o número. O número só está em Configurações → Sobre.
10. **Mensagens técnicas:** "URL", "http://", "User-Agent", "EPG", "XMLTV", "DNS-over-HTTPS" na adição de lista e nas configurações. Sugestão: "Endereço da lista (link que começa com http)" e esconder as opções avançadas.
11. **Botão atualizar** da tela inicial não dá retorno visível (nem "Atualizando…" nem "Lista atualizada").
12. **Pôsteres de demonstração** com outro título ("CIDADE DE VIDRO" no cartão de "Sombra Proibido") vêm do servidor simulado, não do app. Numa lista real com capas erradas, porém, isso confundiria muito.
13. **Na série bloqueada**, o botão "Assistir" mostra só um cadeado. A explicação ("sem classificação…") só aparece depois de tocar.
14. **Prévia do Guia** (quadro preto com o logo) parece um vídeo que não carregou.
15. **Linha "0:16 de 1:30"** na pergunta de continuar: num filme de "1h 30min", ela lê "1 minuto e meio".
16. **Bloqueio do PIN em segundos** ("Tente de novo em 30 s") é aceitável. Corrigido para minutos nos bloqueios longos.

---

## Estado deixado no aparelho

- Lista **Painel** ativa; as 5 listas "Maria …" foram removidas. Outras listas que já estavam lá (Mix, Teste24h, Vazia, Html, Quebrada, NaoExiste, SemServidor) não foram mexidas.
- Perfil **Principal** em uso; perfis Principal, Joao (senha **5678**, não alterada) e Ana (KIDS). Os 3 perfis de teste foram excluídos.
- PIN dos pais **1234**: foi trocado via recuperação 8888 e gravado de novo como 1234.
- Rotação em retrato: `accelerometer_rotation=1` e `user_rotation=0`, como no início.
- Efeitos colaterais dos testes: os **Recentes do Principal foram limpos** (caso C05; antes eram 30, ficaram 2 dos testes seguintes). "Continuar assistindo" do Principal ganhou "Vento Dourado 0002" e o episódio T1:E2 de "Coração Proibido — Série 0001". O favorito de teste foi desfeito.
