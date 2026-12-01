# Relatório de QA — Seu João (Android TV, só controle remoto)

**Testador:** Seu João, 55 anos, caminhoneiro aposentado: TV box com controle simples (setas, OK, Voltar, Menu).
**Aparelho:** `emulator-5556` (Android TV 7.0, 1920x1080). Só teclas (`input keyevent`), nenhum toque na tela.
**Versões:** a 1.13.2 até o caso C-EPG-06. Depois o container reiniciou e a **1.14.0** foi instalada por cima, com os dados mantidos. Todos os defeitos abaixo foram **confirmados na 1.14.0**, exceto quando a linha diz outra coisa.
**Evidências:** `/tmp/claude-0/-home-user-https-jules-google-com-task-6787392387498381923/67fba44d-5a0a-555a-9933-6e313064494c/scratchpad/qa/joao/` (prints `NN_*.png`). Os scripts de apoio estão em `bin/` (`k` = tecla + foco, `burst` = N teclas numa chamada só, para simular o botão segurado).
**Como medi o foco:** depois de cada tecla, espera de 2 a 5 s e `uiautomator dump`, para ver qual item está com `focused=true`. Nos casos visuais, conferi também pelo print.
**Estado final restaurado:** perfil Principal, tela inicial, foco em "TV AO VIVO". Favoritos 0 e Recentes 0, como estavam no começo. "Minha lista" ficou vazia (desfiz o item adicionado sem querer, ver D07). O switch "Eventos esportivos" foi desligado e religado, e ficou ligado.
**Falhas/ANR:** nenhuma `FATAL EXCEPTION` nem `ANR in com.iptv` em todos os casos. A carga da máquina ficou entre 1 e 4.

> **Bloqueio de ambiente (1.14.0):** depois do reinício, **nenhum vídeo toca no emulador da TV**. O decodificador H.264 do próprio sistema
> cai com `Fatal signal 4 (SIGILL) ... libstagefright_soft_avcdec.so (ih264d_init_decoder)`, o processo `media.codec` morre
> e o app mostra corretamente "O aparelho não consegue decodificar este vídeo / ERROR_CODE_DECODING_FAILED".
> A falha é do emulador (CPU nova do host), não do app. Por isso **não deu para testar**: OK mostrar/esconder controles com vídeo
> tocando, ◀/▶ avançar, ▲/▼ trocar canal com imagem, "continuar de onde parou" e "próximo episódio". Testei o player só no
> estado de erro, junto com o painel de canais.

---

## Casos de teste

Legenda das teclas: ▲▼◀▶ = setas, OK = DPAD_CENTER, ⟲ = BACK, ☰ = MENU. "×N" = segurado / N vezes seguidas.

### Perfis e senha
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-PRF-01 | "Quem está assistindo?": ◀ e ▲ em Principal (1º) | Foco fica | Fica em Principal | PASSOU |
| C-PRF-02 | ▶ até "Adicionar perfil", ▶ e ▲ de novo | Foco fica no último | Fica | PASSOU |
| C-PRF-03 | ▼ dos cartões → "Gerenciar perfis", ▼ de novo | Vai ao botão e fica | OK | PASSOU |
| C-PRF-04 | ◀ em "Gerenciar perfis" | Fica ou sobe para o cartão de cima | Vai para Principal (canto) | PASSOU (estranho, mas aceitável) |
| C-PRF-05 | ⟲ na tela de perfis da abertura (perfil com senha) | Comportamento claro | Fecha o app sem perguntar (é intencional: ProfilesActivity.kt:85-89) | PASSOU (ver "Dificuldades") |
| C-PRF-06 | Senha errada 1111 + ENTER no perfil Principal | Mensagem de erro, continua no diálogo | "PIN incorreto", continua no diálogo | PASSOU |
| C-PRF-07 | Com teclado virtual aberto: ⟲ fecha o teclado; ▼ → Cancelar, ▶ → OK, ▲ volta ao campo | Alcança tudo | OK | PASSOU |
| C-PRF-08 | Senha certa 2468 | Entra na tela inicial com foco em TV AO VIVO | OK | PASSOU |
| C-PRF-09 | Tela inicial → "P" → perfis → ⟲ | Volta à tela inicial no "P" | OK | PASSOU |
| C-PRF-10 | Trocar para Ana (KIDS) pelo controle | Entra no perfil infantil | OK, a tela mostra só o cartão KIDS | PASSOU |
| C-PRF-11 | No KIDS: "A" → perfis → Principal | Pede a senha do Principal (ou o PIN dos pais) | Pede a senha do perfil. O PIN dos pais da TV **não está definido**: nada além da senha do Principal protege a saída | PASSOU (anotado) |
| C-PRF-12 | No KIDS: cancelar a senha (⟲ ⟲) | Continua no KIDS | Continua | PASSOU |
| C-PRF-13 | No KIDS: ⟲ na tela inicial | Pergunta antes de sair | "Sair do Eli Player?" | PASSOU |
| C-PRF-14 | No KIDS: cartão KIDS → seção → ⟲ | Volta ao cartão | OK | PASSOU |

### Tela inicial
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-HOME-01 | ◀ em TV AO VIVO (1º cartão) | Fica | Fica | PASSOU |
| C-HOME-02 | ▲ dos cartões → linha do topo | Vai aos botões | Vai ao "P" (ou ao botão mais perto) | PASSOU |
| C-HOME-03 | Topo: ◀ em "P", ▶ até "Ajustes", ▶ e ▲ em Ajustes | Passa por todos e fica no último | P → Minhas listas → Atualizar → Ajustes, e fica | PASSOU |
| C-HOME-04 | ▼ de Ajustes / Minhas listas | Cartão logo abaixo | NOVELAS | PASSOU |
| C-HOME-05 | Cartões: ▶ até NOVELAS (6º), ▶ de novo | Fica no último | Fica | PASSOU |
| C-HOME-06 | ▼ de TV AO VIVO / SÉRIES / NOVELAS | Pôster logo abaixo | 1º filme / 4º filme / última série visível | PASSOU |
| C-HOME-07 | "Novos filmes" ▶ ×30 até o fim (30 itens), ▶ de novo | Passa para "Novas séries" | Vai para a Série 0001; ◀ volta ao Filme 0030 | PASSOU |
| C-HOME-08 | "Novas séries" até o fim (0030), ▶ | Fica | Fica | PASSOU |
| C-HOME-09 | ◀ no 1º filme | Fica | Fica | PASSOU |
| C-HOME-10 | ▼ das prateleiras → rodapé de esportes (1.13.2) | Vai ao evento mais perto | OK | PASSOU |
| C-HOME-11 | Rodapé ▶ ×75 até o último evento (55), ▶ de novo | Chega ao último e fica | Chega a "Vitória x Sport" e fica, sem travar | PASSOU |
| C-HOME-12 | ▲ do rodapé (1.13.2) | Volta ao pôster de onde saí | Vai a outro pôster (Série 0029 em vez da 0030) | FALHOU (D12) |
| C-HOME-13 | ⟲ na tela inicial | Pergunta antes de sair | "Sair do Eli Player?" com foco em Cancelar; ⟲ fecha o diálogo e o foco volta ao item | PASSOU |
| C-HOME-14 | ☰ na tela inicial | Menu dentro da área visível | 1.13.2: menu colado no canto (x=0). **1.14.0: canto direito, dentro da área segura** | PASSOU na 1.14.0 (corrigido) |
| C-HOME-15 | ☰ → ▼ até o último item → ⟲ | Fecha e o foco volta | Volta ao "P" | PASSOU |
| C-HOME-16 | Foco no "P" visível? | Anel visível | Anel branco visível (print 08) | PASSOU |
| C-HOME-17 | 1.14.0: rodapé de esportes | Eventos | "Nenhum evento esportivo… 24 horas" às 05:30, sem itens para navegar | NÃO TESTADO (ver Suspeitas S3) |

### TV ao vivo (abas, grupos, canais, barra)
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-LIVE-01 | ◀ em "Todos" | Fica | Fica | PASSOU |
| C-LIVE-02 | ▲ de "Todos" → aba "Ao vivo" | Vai à aba | OK | PASSOU |
| C-LIVE-03 | Aba "Ao vivo" ▶ → "Guia" | Abre o Guia | Abre (a aba abre ao receber o foco) | PASSOU |
| C-LIVE-04 | ▲ da aba → barra (lupa, Multi-tela, Minhas listas, ⋮); ▶ até ⋮ e ▶ de novo | Chega ao ⋮ e fica | OK | PASSOU |
| C-LIVE-05 | **◀ na lupa** | Fica | **Cai na aba Guia e a tela muda para o Guia** | FALHOU (D01) |
| C-LIVE-06 | **▼ da lupa / Multi-tela / ⋮** | Volta para "Ao vivo" ou para a lista | **Cai na aba Guia e a tela muda para o Guia** | FALHOU (D01) |
| C-LIVE-07 | Grupos ▼ ×20 até "Adultos" (último), ▼ de novo | Fica no último | Fica | PASSOU |
| C-LIVE-08 | ▶ dos grupos → canais | Canal na mesma altura | OK (canal 2 ou 4, conforme a altura) | PASSOU |
| C-LIVE-09 | ◀ dos canais → grupos | Volta ao grupo selecionado | Vai ao grupo vizinho na mesma altura ("Filmes" em vez de "Abertos") | FALHOU (D12) |
| C-LIVE-10 | Grupo Adultos: ▼ ×25 até o canal 20, ▼ e ▶ de novo | Fica no último | Fica | PASSOU |
| C-LIVE-11 | Canais ▲ ×25 a partir do fim | Para no 1º, ou sobe para a aba | Passa pela aba e para na **lupa**; o ▼ seguinte leva ao Guia (D01) | FALHOU (D01) |
| C-LIVE-12 | Grupo "Abertos" (100): ▼ ×150 | Para no 100 | Para no 100 | PASSOU |
| C-LIVE-13 | **Todos (1000): ▼ ×1050 seguidas (~5 teclas/s, 201 s)** | Foco acompanha, chega ao 1000, sem pular grupo | Chega ao canal **1000** e fica; sem travar nem falhar | PASSOU |
| C-LIVE-14 | Grupo ★ Favoritos (0) → ▶ | Mensagem de lista vazia ou foco fica nos grupos | **O foco vai para a lista vazia: nada fica destacado** | FALHOU (D02) |
| C-LIVE-15 | Na lista vazia: ▼ / ◀ | Volta ao grupo selecionado | ▼ → "Séries"; ◀ → "Notícias" | FALHOU (D02) |
| C-LIVE-16 | OK segurado de verdade (1,5 s) num canal | Favorita, foco continua no canal | Favorita ("Favoritos 1"), mas **o foco pula para a lupa** | FALHOU (D05) |
| C-LIVE-17 | OK segurado de novo | Desfavorita | Desfavorita; o foco vai de novo para a lupa | FALHOU (D05) |
| C-LIVE-18 | Lupa → OK → ⟲ | Fecha o teclado e depois a busca | Um ⟲ fechou teclado e busca juntos; o foco foi para Multi-tela | PASSOU (ver S2) |
| C-LIVE-19 | ⟲ na TV ao vivo (no Guia ou nos canais) | Volta à tela inicial no cartão TV AO VIVO | OK | PASSOU |
| C-LIVE-20 | Entrar de novo na TV ao vivo | Abre em "Ao vivo" | OK; o foco vai ao 1º grupo visível, não ao grupo selecionado | PASSOU (S5) |

### Guia (EPG em grade)
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-EPG-01 | ▶ da aba Guia → ★; ◀ → prévia; ▼ → grade | Alcança tudo | OK | PASSOU |
| C-EPG-02 | Grade ▶ ×5 (um programa por tecla) | Anda programa a programa | OK, o cabeçalho acompanha | PASSOU |
| C-EPG-03 | Grade ◀ até programas já exibidos, ◀ no começo | Para no início | Para em "20:00 JÁ EXIBIDO", o foco fica na grade | PASSOU |
| C-EPG-04 | ▲ na 1ª linha | Sobe para a prévia / ★ | Prévia | PASSOU |
| C-EPG-05 | Grade ▼ ×50 seguidas | Linha 51, sem travar | Rede Aberta 51 em 12 s | PASSOU |
| C-EPG-06 | Programa futuro no cabeçalho | "00:30 — 01:30  Começa em 44min" | "00:30 — 01:30**Começa em** 44min" (sem espaço) | FALHOU (D10) |
| C-EPG-07 | ⟲ no Guia | Tela inicial | Cartão TV AO VIVO | PASSOU |

### Filmes / Séries / Detalhes
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-VOD-01 | Filmes: ▶ de "Início" → Assistir → Detalhes | OK | OK | PASSOU |
| C-VOD-02 | **▶ em "Detalhes" (último botão do destaque)** | Fica | Pula para o 3º pôster da fileira de baixo | FALHOU (D08) |
| C-VOD-03 | Fileira "Adicionados recentemente" ▶ ×45 até o 40º, ▶ de novo | Fica no último | Fica | PASSOU |
| C-VOD-04 | **▼ ×20 até a última fileira ("Adultos +18"), ▼ de novo** | Fica na última fileira | **Sai para a coluna de grupos ("Adultos +18")** | FALHOU (D03) |
| C-VOD-05 | Grupo "Minha lista" (0) → ▶ | Mensagem ou foco nos grupos | O foco vai para a grade vazia, invisível | FALHOU (D02) |
| C-VOD-06 | Grupo Infantil (grade de 5): ▶ no fim da linha, ▼ ×25 até o 100º, ▼ e ▶ | Fica | Fica no "0750" (último) | PASSOU |
| C-VOD-07 | Grade ▲ ×25 a partir do fim | Volta ao topo | Passa da 1ª linha e para na barra ("Minhas listas") | PASSOU |
| C-VOD-08 | ⟲ em Filmes | Tela inicial no cartão FILMES | OK | PASSOU |
| C-VOD-09 | Séries: ▼ ×20 até a última fileira, ▼ | Fica | **Sai para o grupo "Esportes"** | FALHOU (D03) |
| C-VOD-10 | Detalhes da série: ▲ em Assistir → ⟵; ▲ de novo | Fica no ⟵ | OK | PASSOU |
| C-VOD-11 | Assistir ▶ Minha lista, ▶ de novo; ▼ Buscar trailer; ▼ Temporada 1; ▶ Temporada 2 | Alcança tudo | OK | PASSOU |
| C-VOD-12 | **▶ em "Temporada 2" (última)** | Fica | **Sobe para "Minha lista"** (o OK seguinte adicionou a série à Minha lista) | FALHOU (D07) |
| C-VOD-13 | Episódios ▼ ×30 até o último (S01E05), ▼ de novo | Fica no último | Fica | PASSOU |
| C-VOD-14 | ▲ do episódio 1 | Volta à temporada selecionada (T1) | Vai à Temporada 2 | FALHOU (D07) |
| C-VOD-15 | Temporada 2 + OK → ▼ | Episódios S02 | S02E01 | PASSOU |
| C-VOD-16 | **⟲ dos detalhes da série** | Volta ao pôster aberto (Série 0003) | **O foco vai para a lupa da barra** | FALHOU (D04) |
| C-VOD-17 | **⟲ dos detalhes do filme** (Noite Azul 0657) | Volta ao pôster | **O foco vai para a lupa** | FALHOU (D04) |
| C-VOD-18 | Episódio focado / itens perto das bordas da TV | Dentro da área segura | Encostam em y=1080 e y=0 | FALHOU (D11) |

### KIDS / ESPORTES / NOVELAS
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-TEMA-01 | KIDS: ◀ no 1º canal; ▲ → barra; ▼ volta | Volta ao canal de onde saí | Volta ao Kids Fun 5 (não ao 1) | PASSOU (pequeno) |
| C-TEMA-02 | KIDS canais ▶ ×125 até o 120º, ▶ de novo | Fica | Kids Fun 120 e fica | PASSOU |
| C-TEMA-03 | KIDS: ▶ em Detalhes do destaque | Fica | Pula para a fileira de baixo | FALHOU (D08) |
| C-TEMA-04 | KIDS: ▼ ×20 até a última fileira, ▼ | Fica | Fica | PASSOU |
| C-TEMA-05 | ESPORTES: ▲, ▼ ×20 até o fim, ▲ ×25, ⟲ | Sem fuga; ⟲ volta ao cartão | OK | PASSOU |
| C-TEMA-06 | NOVELAS: "No ar agora" ▶ ×85 até o fim (34), ▼ ×20, ⟲ | OK | OK | PASSOU |

### Configurações
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-CFG-01 | Abrir; ◀ e ▲ no ⟵ | Fica | Fica | PASSOU |
| C-CFG-02 | ▼ por todas as 18 opções até "Contato via Telegram", ▼ ▶ ◀ no fim | Todas alcançáveis, fica no fim | Todas alcançadas | PASSOU |
| C-CFG-03 | OK num switch ("Eventos esportivos") ×2 | ON → OFF → ON | OK | PASSOU |
| C-CFG-04 | Limpar recentes / favoritos: Cancelar ↔ Limpar com ◀▶ | Alcança tudo | OK | PASSOU |
| C-CFG-05 | Item focado e botão ⟵ dentro da área segura | Sim | O item focado encosta em y=1080; o círculo do ⟵ está cortado embaixo e fica em x=48 | FALHOU (D11) |
| C-CFG-06 | ⟲ das Configurações | Tela inicial em "Ajustes" | OK | PASSOU |

### Player, painel de canais e multi-tela
| ID | O que foi feito | Esperado | Obtido | Resultado |
|---|---|---|---|---|
| C-PLY-01 | OK num canal | Toca, ou mostra erro com saída | Erro de decodificação (emulador) com "Tentar novamente / Próximo canal" | PASSOU (o app trata bem) |
| C-PLY-02 | Botões do erro: ◀ ▶ ▲ ▼ | Alcança os 2 e fica | OK | PASSOU |
| C-PLY-03 | Foco em "Próximo canal" visível? | Claro | Quase igual ao estado sem foco | FALHOU (D13) |
| C-PLY-04 | ⟲ no player ao vivo | Abre os grupos (painel) | Abre, mas a caixa de erro fica por cima do painel | FALHOU (D09) |
| C-PLY-05 | Painel: ▲ no 1º grupo | Fica | Vai para a coluna de canais (968) | FALHOU (D09) |
| C-PLY-06 | Painel com erro: ▶ | Abre o grupo / anda na lista | Sai do painel para "Próximo canal" e o painel some | FALHOU (D09) |
| C-PLY-07 | ⟲ com o painel nos grupos | Fecha o player | Fecha; o foco volta ao canal que abri (972), não ao que tocava (973) | PASSOU (pequeno) |
| C-PLY-08 | OK segurado (`--longpress` do adb) | — | O adb não segura de verdade: abre o canal | NÃO É DEFEITO (limitação da ferramenta; com toque segurado real, C-LIVE-16 funcionou) |
| C-PLY-09 | Controles / ◀▶ / ▲▼ / continuar de onde parou / próximo episódio | — | Não testável: nenhum vídeo decodifica no emulador | BLOQUEADO |
| C-MV-01 | Multi-tela: quadros ◀▶▲▼ entre os 4 | Alcança todos | OK | PASSOU |
| C-MV-02 | **Chegar a "2 telas", "4 telas", "Sair"** | Alcançáveis | **Nenhuma seta chega neles** (▲ dos quadros de cima não sai do lugar) | FALHOU (D06) |
| C-MV-03 | ☰ num quadro → lista "Escolher canal"; ▲ chega ao filtro; ⟲ ⟲ | Abre e fecha | OK; ⟲ sai da multi-tela para o botão Multi-tela | PASSOU |

**Total: 100 casos.** 71 passaram (alguns com observação), 26 falharam, 1 não testado, 1 bloqueado e 1 não é defeito.

---

## Defeitos encontrados

### D06 — ALTA — Multi-tela: "2 telas", "4 telas" e "Sair" não são alcançáveis pelo controle
- **Versão:** 1.14.0
- **Passos:** Tela inicial → TV AO VIVO → ▲ ▲ (lupa) → ▶ (Multi-tela) → OK. No quadro 1: ▲, ▲, ◀, ▶… Nos quadros 2, 3 e 4: todas as direções.
- **Esperado:** o ▲ dos quadros de cima sobe para a barra "2 telas / 4 telas / Sair".
- **Obtido:** o foco só anda entre os 4 quadros. A barra aparece, mas nenhuma seta chega nela. Na TV não dá para trocar entre 2 e 4 telas; para sair, só com ⟲.
- **Evidência:** print `45_multitela.png` e foco preso em `slot0`/`slot1` depois de ▲.
- **Suspeito:** `res/layout/activity_multiview.xml:39-65` (a `mvBar` fica sobreposta à linha 1 e não há `nextFocusUp` nos quadros) e `ui/multiview/MultiViewActivity.kt:92-100`.
- **Sugestão:** `slot0/slot1.nextFocusUpId = btnMode2/btnMode4` e `btnMode*.nextFocusDownId = slot0`; ou ☰ abrir a barra. Hoje o ☰ abre a escolha de canal.

### D01 — MÉDIA — Na TV ao vivo, sair da barra de cima com as setas abre o Guia sem querer
- **Versão:** 1.14.0 (também na 1.13.2)
- **Passos:** TV AO VIVO → ▲ ▲ (lupa) → **◀** ⇒ a tela muda para o Guia. Ou: ▲ ▲ → ▶ (Multi-tela) → **▼** ⇒ Guia. Ou: no fim de uma lista, ▲ segurado → para na lupa → ▼ ⇒ Guia.
- **Esperado:** ◀ na lupa não sai do lugar; ▼ da barra volta para "Ao vivo" ou para a lista.
- **Obtido:** o foco cai na aba "Guia", que abre ao receber o foco. Seu João perde a lista de canais várias vezes por sessão. Nos meus testes isso aconteceu 6 vezes sem eu querer.
- **Evidência:** `14_v114_toolbar_down_vira_guia.png`, `15_v114_multitela_down.png`.
- **Suspeito:** `ui/MainActivity.kt:207-212` (a aba seleciona ao receber o foco) somado à busca de foco geométrica da barra (a aba Guia é a mais perto da lupa).
- **Sugestão:** `nextFocusDown` dos itens da barra para a aba selecionada e `nextFocusLeft` da lupa para ela mesma. Ou só trocar de aba quando o foco vier de outra aba.

### D02 — MÉDIA — Lista vazia "rouba" o foco e nada fica destacado
- **Versão:** 1.14.0
- **Passos:** TV AO VIVO → grupo "★ Favoritos" (0) → OK → ▶. Também: FILMES → "Minha lista" (0) → OK → ▶.
- **Esperado:** mensagem "Nenhum favorito — segure OK num canal" e foco nos grupos, ou o ▶ não faz nada.
- **Obtido:** o foco vai para o próprio RecyclerView vazio (`rvChannels` / `rvSearch`) e a tela não mostra foco nenhum. Depois disso, ▼ cai num grupo qualquer ("Séries") e ◀ em outro ("Notícias"), não no grupo selecionado.
- **Evidência:** `20_favoritos_vazio_foco.png`, `31_minhalista_vazia_foco.png`.
- **Suspeito:** `res/layout-land/fragment_live.xml:32-38` (RecyclerView focável mesmo vazio) e a grade `rvSearch` de `ui/vod/VodFragment.kt:70`.
- **Sugestão:** `rv.isFocusable = adapter.itemCount > 0` (e `descendantFocusability`) e uma visão de "lista vazia".

### D03 — MÉDIA — Filmes/Séries ("Início"): ▼ na última fileira joga o foco para a coluna de grupos
- **Versão:** 1.14.0
- **Passos:** FILMES → ▶ (Assistir) → ▼ segurado (×20) até a última fileira "Adultos +18" → ▼. Também SÉRIES: o foco termina no grupo "Esportes".
- **Esperado:** o foco fica na última fileira.
- **Obtido:** o foco sai para a coluna de grupos, no último grupo. Segurando ▼, Seu João vai parar nos grupos sem perceber.
- **Evidência:** `30_filmes_ultima_fileira.png`. Foco antes em "Cidade Eterno 0971", depois em "Adultos +18 / 30".
- **Suspeito:** `ui/vod/VodFragment.kt:50`: `b.rvHome.layoutManager = LinearLayoutManager(requireContext())`, sem o `FocusLinearLayoutManager` de `ui/FocusLists.kt`, que segura o foco no fim da lista. `ui/kids/ThemeFragment.kt:82` faz o mesmo, mas lá não há coluna para onde fugir.
- **Sugestão:** usar `FocusLinearLayoutManager` em `rvHome` e em `rvThemeVod`.

### D04 — MÉDIA — Voltar dos Detalhes não devolve o foco ao pôster aberto
- **Versão:** 1.14.0
- **Passos:** SÉRIES → ▶ → ▼ (pôster "Vento Secreto — Série 0003") → OK → ⟲. Igual em FILMES → grupo Infantil → "Noite Azul 0657" → OK → ⟲.
- **Esperado:** o foco volta para o pôster que foi aberto.
- **Obtido:** o foco vai para a lupa ("Buscar canal") da barra. Seu João tem que achar de novo onde estava; num grupo com 200 filmes, isso é tortura.
- **Evidência:** dumps de foco (`BACK x1 -> FOCUS Button action_search`), casos C-VOD-16 e C-VOD-17.
- **Suspeito:** `ui/MainActivity.kt:170-180` (`onResume` → `vm.onScreenResumed()` reenvia as listas e `invalidateOptionsMenu()` refaz a barra; o item focado é recriado e o foco cai no primeiro focável).
- **Sugestão:** guardar a posição/ID do item focado antes de abrir os detalhes e chamar `requestFocus` nele depois de refazer a lista. Também evitar reenviar a lista quando nada mudou.

### D05 — MÉDIA — Favoritar canal com OK segurado tira o foco do canal
- **Versão:** 1.14.0
- **Passos:** TV AO VIVO → lista de canais → segurar OK por 1,5 s num canal (simulado com `sendevent` KEY 232 por 1,5 s) → olhar o foco.
- **Esperado:** aviso "Adicionado aos favoritos" e foco continua no mesmo canal.
- **Obtido:** o favorito é salvo, mas o foco pula para a lupa. O ◀ seguinte abre o Guia (D01).
- **Evidência:** `47_apos_longpress.png`, foco `action_search` logo depois do toque segurado.
- **Suspeito:** `ui/LiveFragment.kt:42-45` (`vm.toggleFavorite` → lista e contadores redesenhados; o ViewHolder focado é trocado).
- **Sugestão:** atualizar só o item (payload/`notifyItemChanged`) e devolver o foco à mesma posição.

### D07 — MÉDIA — Detalhes da série: ▶ na última temporada sobe para "Minha lista"
- **Versão:** 1.14.0
- **Passos:** Detalhes de uma série com 2 temporadas → ▼ até "Temporada 1" → ▶ "Temporada 2" → **▶**.
- **Esperado:** fica na Temporada 2.
- **Obtido:** o foco sobe para "Minha lista". No teste, o OK seguinte **adicionou a série à Minha lista sem eu querer**. Além disso, ▲ do episódio 1 vai para a Temporada 2 e não para a temporada selecionada (T1).
- **Evidência:** dumps de C-VOD-12 ("Na minha lista" depois do OK) e `36_temporada_topo.png`.
- **Suspeito:** `ui/details/DetailsActivity.kt:245-253` (os chips são criados sem `nextFocusRight`/`nextFocusUp`).
- **Sugestão:** no último chip, `nextFocusRightId = id` dele mesmo. Nos episódios, `nextFocusUp` para o chip marcado.

### D09 — MÉDIA — Player com erro: o painel de canais abre por baixo da caixa de erro e o foco foge dele
- **Versão:** 1.14.0
- **Passos:** abrir um canal que dá erro (no emulador atual, todos) → ⟲ (abre os grupos) → ▲ no 1º grupo / ▶.
- **Esperado:** com o painel aberto, a caixa de erro some ou fica atrás, e as setas só andam no painel.
- **Obtido:** a caixa de erro fica **por cima** do painel e cobre canais e programação. ▲ no 1º grupo pula para a coluna de canais. ▶ sai do painel para "Próximo canal" e o painel fecha. Para escolher outro canal pelo painel, Seu João fica dando voltas.
- **Evidência:** `24_player_back_painel.png`, `25_painel_erro_foco.png`, `27_painel_right_vai_erro.png`.
- **Suspeito:** `player/PlayerActivity.kt:1049-1058` (com o painel aberto, as teclas vão para `super.dispatchKeyEvent` e a busca de foco alcança o `errorView`) e `player/ChannelPanel.kt:255-298`.
- **Sugestão:** ao abrir o painel, esconder `errorView` (ou deixá-lo `focusable=false`/`descendantFocusability=blocked`) e reexibir ao fechar.

### D08 — BAIXA — ▶ no último botão do destaque ("Detalhes") pula para a fileira de baixo
- **Versão:** 1.14.0 (FILMES, SÉRIES e KIDS)
- **Passos:** FILMES → ▶ (Assistir) → ▶ (Detalhes) → **▶**.
- **Esperado:** fica em Detalhes.
- **Obtido:** vai para o 3º pôster de "Adicionados recentemente" e a tela rola. Depois, ▲ volta ao destaque com o título escondido, porque a tela não rola de volta.
- **Evidência:** dumps de C-VOD-02 e C-TEMA-03; `29_filmes_detalhes_right.png`.
- **Suspeito:** `ui/vod/VodHomeAdapter.kt:159` (`btnHeroInfo` sem `nextFocusRight`).
- **Sugestão:** `btnHeroInfo.nextFocusRightId = btnHeroInfo.id`. Ao focar um botão do destaque, rolar a lista até o topo.

### D10 — BAIXA — Guia: falta espaço entre o horário e "Começa em…"
- **Versão:** visto na 1.13.2. O código atual não mudou.
- **Passos:** TV AO VIVO → Guia → ▼ (grade) → ▶ até um programa futuro.
- **Obtido:** "00:30 — 01:30Começa em 44min".
- **Evidência:** `12_epg_right3.png`.
- **Suspeito:** `res/layout-land/fragment_epg.xml:98-118` (o espaço vem só da margem da barra `epgHeaderProgress`) e `ui/epg/EpgFragment.kt:192` (a barra some quando o programa não é ao vivo).
- **Sugestão:** `marginStart` no `tvEpgRemain`.

### D11 — BAIXA — Itens focados encostam nas bordas da TV (fora da área segura)
- **Versão:** 1.14.0
- **Obtido:**
  - episódio focado em `[96,886][1824,1080]` (print 34);
  - itens das Configurações a partir do 6º focados em `…[1824,1080]` (print 42);
  - chips de temporada e episódios rolados até y=0 (print 36);
  - círculo do botão ⟵ das Configurações cortado e em x=48 (print 41);
  - foco da multi-tela em x=8 (print 45);
  - cartão KIDS do perfil infantil com zoom de 32 a 1888 px (print 44).

  Em TV com overscan, a borda do item fica cortada e o foco "some".
- **Suspeito:** `ScrollView`/`NestedScrollView` dos detalhes e das configurações sem `paddingBottom`/`clipToPadding=false` da área segura (`ui/TvSafeArea.kt` não é aplicado nessas telas).
- **Sugestão:** aplicar `TvSafeArea.pad` também nessas telas e rolar com folga (`requestChildRectangleOnScreen` com margem).

### D12 — BAIXA — O foco não volta para o item de onde se saiu
- **Versão:** 1.14.0 (canais); 1.13.2 (rodapé)
- **Passos:**
  - (a) TV AO VIVO → grupo Abertos → canal 100 → ◀: o foco cai em "Filmes" (o grupo na mesma altura), não em "Abertos".
  - (b) Tela inicial, foco na Série 0030 → ▼ (rodapé) → ▲: volta à Série 0029.
  - (c) KIDS: canal 1 → ▲ (barra) → ▼: volta ao canal 5.
- **Suspeito:** busca de foco geométrica padrão; `ui/MainActivity.kt:832-837` (`nearestOf` pela distância horizontal).
- **Sugestão:** lembrar o último item focado de cada área (`nextFocusLeft` dinâmico, ou o grupo selecionado receber o foco ao entrar na coluna).

### D13 — BAIXA — Foco pouco visível em botões contornados
- **Versão:** 1.14.0
- **Obtido:** "Próximo canal" (erro do player) focado é quase igual ao sem foco (compare os prints 25 e 27). No chip de temporada, "focado" (contorno) e "selecionado" (preenchido) se confundem (print 36).
- **Sugestão:** estado `focused` com contorno grosso branco ou zoom, como nos cartões.

---

## Suspeitas (não confirmadas)
- **S1** (1.13.2) Guia: depois de ▲ (prévia) e ▼ (grade), 3 ▶ andaram só um programa. Não reproduzi depois (C-EPG-02 andou um por tecla). Pode ter sido lentidão do emulador.
- **S2** Busca da TV ao vivo: o 1º ⟲ fechou teclado e busca juntos e o 2º ⟲ pareceu não fazer nada. Na repetição não consegui reabrir a busca do mesmo jeito.
- **S3** 1.14.0: o rodapé "Eventos esportivos" mostra "Nenhum evento esportivo no guia nas próximas 24 horas" às 05:30, e o cartão ESPORTES perdeu o "ao vivo". Pode ser o horário e os dados do servidor simulado depois do reinício. Não deu para conferir de novo a navegação do rodapé na 1.14.0.
- **S4** Na TV, o grupo "Adultos" (canais) e a fileira "Adultos +18" (filmes) abrem sem PIN, porque o PIN dos pais da TV não está definido. É assunto de configuração, coberto pela Helena.
- **S5** Ao entrar de novo na TV ao vivo, o foco vai para o 1º grupo visível ("Abertos"), não para o grupo selecionado ("Adultos").

## Corrigido na 1.14.0 (visto na 1.13.2)
- ☰ (MENU) na tela inicial abria o menu colado no canto superior esquerdo (x=0, y=17), fora da área segura. Na 1.14.0 abre no canto direito (`[1366,87][1800,567]`).

---

## Dificuldades de uso com controle (opinião do Seu João)
1. **"Mexi pra cima e a tela mudou sozinha!"** Na TV ao vivo, qualquer seta que passa pela barra de cima abre o Guia (D01). É o que mais irrita: estou na lista de canais, aperto ▲ umas vezes a mais e, quando aperto ▼, estou no Guia.
2. **"Cadê o quadradinho?"** Em Favoritos ou Minha lista vazios, o foco some (D02). Também fica difícil saber quem tem foco no botão "Próximo canal" e nas temporadas (D13).
3. **"Voltei e perdi o lugar."** Depois de ver os detalhes de um filme, o Voltar me joga lá em cima na lupa (D04). Favoritar canal também (D05).
4. **"Quero a tela dividida em 2 e não consigo."** Na multi-tela, os botões de cima não aceitam o controle (D06).
5. **"Apertei pro lado e foi parar em outro lugar."** ▶ na última temporada sobe para "Minha lista" (D07), ▶ em "Detalhes" desce para os pôsteres (D08), ◀ da lista de canais cai num grupo qualquer (D12). Com a seta segurada nas fileiras de Filmes/Séries, termino na coluna de grupos (D03).
6. **Voltar na abertura fecha o app sem perguntar**, quando aparece "Quem está assistindo?" num perfil com senha. É de propósito (ProfilesActivity.kt:85-89), mas pega de surpresa. Na tela inicial o Voltar pergunta, e isso está bom.
7. **Teclado na tela de senha:** com o teclado virtual aberto, as setas andam no teclado. É preciso um ⟲ para fechá-lo e chegar a "OK/Cancelar". Funciona, mas não é óbvio. O ENTER do teclado entra direto, e isso ajuda.
8. **Listas longas:** pontos positivos. 1000 canais, 100 filmes por grade, 120 canais KIDS e 55 eventos: segurando a seta, o foco acompanha até o último sem pular de grupo, sem travar e sem falhar.
9. **No perfil KIDS**, a única proteção para sair é a senha do Principal. O PIN dos pais da TV não está definido, então o app não pede PIN para trocar de perfil nem para sair do app.
