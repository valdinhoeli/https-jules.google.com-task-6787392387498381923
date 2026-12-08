# Eli Player 4K (Android)

Player de listas IPTV para **celular, tablet, Android TV e TV Box**, com reprodução
em **SD, HD, Full HD e 4K** (incluindo HDR10/HLG/Dolby Vision quando o aparelho suporta).

> **O Eli Player 4K é somente um player de vídeo.** Não vem com canais, filmes ou séries e
> **não vendemos listas de canais**. Use apenas listas às quais você tem direito.
>
> **Nenhuma permissão:** o app não pede acesso a câmera, microfone, contatos, localização,
> fotos, arquivos, telefone ou SMS. Contato: **(81) 99763-1866 via Telegram**.

| Tela inicial (Android TV, sem rolar) | ESPORTES | NOVELAS |
|---|---|---|
| ![](docs/home.png) | ![](docs/esportes-tv.png) | ![](docs/novelas-tv.png) |
| **KIDS** | **Trocar de grupo sem sair do canal** | **Ajustes → Sobre o aplicativo** |
| ![](docs/kids-tv.png) | ![](docs/player-grupos.png) | ![](docs/sobre-tv.png) |
| **Perfis: quem está assistindo?** | **Controle dos pais e senha do perfil** | |
| ![](docs/perfis-tv.png) | ![](docs/perfil-controle-pais-tv.png) | |
| **Medir velocidade** | **Player: Favoritos e Recentes nos grupos** | |
| ![](docs/velocidade-celular.png) | ![](docs/player-favoritos.png) | |

| Filmes (destaque) | Guia de programação | Ao vivo com EPG |
|---|---|---|
| ![](docs/filmes-destaque.png) | ![](docs/guia-tv.png) | ![](docs/ao-vivo-epg.png) |
| **Fileiras por categoria** | **Série: temporadas e episódios** | **Player com guia** |
| ![](docs/filmes-fileiras.png) | ![](docs/serie-episodios.png) | ![](docs/player-epg.png) |

| Multi-tela | Controle dos pais | Grupos e classificação |
|---|---|---|
| ![](docs/multitela.png) | ![](docs/controle-pais.png) | ![](docs/classificacao.png) |

| Celular: Filmes | Celular: Guia | Player 4K |
|---|---|---|
| ![](docs/filmes-celular.png) | ![](docs/guia-celular.png) | ![](docs/player-4k.png) |

## Instalar

1. Baixe o APK `Eli-Player-4K-v1.30.0.apk` (pasta `release/`). Ele atualiza por cima das versões
   anteriores (IPTV Player 4K): o pacote e a assinatura são os mesmos, listas e ajustes são mantidos.
2. No Android, permita "Instalar apps desconhecidos" para o navegador/gerenciador de arquivos.
3. Abra o APK e instale. Na Android TV / TV Box, copie o APK via pendrive ou use
   um app como *Downloader* / *Send Files to TV*.

Requisitos: Android 5.0 (API 21) ou superior.

## Recursos

**Listas**
- Link M3U / M3U8 (`http://…/lista.m3u`)
- Login **Xtream Codes** (servidor + usuário + senha, saída MPEG-TS ou HLS)
- Arquivo `.m3u` do aparelho
- Várias listas salvas, atualização manual, User-Agent configurável por lista
- Parser tolerante: `tvg-logo`, `group-title`, `#EXTGRP`, `#EXTVLCOPT` (user-agent/referrer),
  `#EXTHTTP` e cabeçalhos estilo Kodi (`url|User-Agent=…`)

**1.30.0 — Gravação (pendrive, aparelho ou rede)**
- No canal ao vivo, barra de baixo → **● Gravar**: **até o fim do programa** (pelo guia), 30 min, 1 h, 2 h,
  3 h ou **até eu parar**. A gravação continua sozinha com o player fechado, outro canal na tela ou a tela
  apagada (aviso "Gravando…" com o botão Parar). Dá para gravar mais de um canal ao mesmo tempo
- O botão fica **vermelho** enquanto o canal grava; tocar de novo mostra o tempo, o tamanho e **Parar gravação**
- **Onde salvar** (menu ⋮ → Gravações, ou Ajustes → Gravações): **pendrive/cartão** aparecem sozinhos; dá para
  escolher qualquer pasta no seletor do Android (inclusive pasta de rede, se o aparelho tiver um app que mostre
  a rede no seletor). Sem escolher nada, vai para onde tiver mais espaço livre
- **Gravações**: lista das prontas com **Assistir**, **Abrir em outro player** e **Apagar**
- Lista que permite **só 1 conexão**: o app avisa e oferece **Gravar e sair do canal** (gravar + assistir usa 2)
- Grava canais TS (Xtream) e HLS (.m3u8, juntando os pedaços); conexão que cai é reaberta sem perder o arquivo
- Permissões novas são só de instalação (serviço em primeiro plano e manter o Wi-Fi ligado ao gravar):
  nada é pedido na tela e o app continua sem acesso a fotos, arquivos, câmera etc.

**1.29.0 — Replay (programas que já passaram) e pausar o ao vivo**
- Funciona com listas **Xtream** cujo servidor guarda a programação (canais com "replay"/catch-up). O app
  descobre sozinho quais canais guardam e por quantos dias, e o fuso horário do servidor
- **Guia**: num programa que já passou, em canal com replay, aparece **Assistir (replay)** — toca desde o começo
- **Player ao vivo** (canal com replay): **⏮ Do início** (o programa atual desde o começo), **◀◀ / ▶▶**
  (1 min por toque; apertando seguido anda 2, 5 e 10 min) e **● AO VIVO** para voltar para agora. Mostra
  o programa e o horário que está passando ("Replay 21:34 · 12min atrás"). As teclas ◀◀/▶▶ do controle também funcionam
- **Pausar o ao vivo**: pausou por mais de 20 s num canal com replay, ao dar play continua **de onde parou**
  (pelo arquivo do servidor). Ao alcançar o horário atual, volta sozinho para o ao vivo
- Sem replay no canal, a pausa usa só o buffer do aparelho (como antes)
- Se o servidor não abrir o replay, o app avisa e volta para o ao vivo

**1.28.0 — Janela (PiP) e multi-tela mais fáceis**
- **Entrar**: no player, o botão de multi-tela pergunta o modo — **Janela** (este canal grande e outro
  pequeno no canto), **2 telas** ou **4 telas** — e já abre a lista para escolher o próximo canal. O botão
  PiP também aparece na TV: lá abre a Janela (no celular continua a janela flutuante do Android)
- **Adicionar telas**: barra no topo (▲) com Janela / 2 telas / 4 telas; ao passar para um modo com quadro
  vazio, a lista de canais abre sozinha. Também em "OK" no quadro → "Adicionar mais um canal"
- **Mexer em um quadro**: OK = ouvir este quadro; OK de novo = **Tela cheia**, **Trocar canal**, **Trocar com
  a tela grande** (na Janela) ou **Fechar este quadro** — sem precisar segurar botão nem tecla MENU
- **Sair**: **Voltar** sai da multi-tela continuando no canal que está com o áudio, em tela cheia; o botão
  **Sair** da barra volta ao menu. Fechar a janela pequena também volta para tela cheia
- A janela pequena toca até 540p e a grande até 1080p, para não pesar no aparelho

**1.27.0 — decodificação HW/SW, outro player e buffer ajustável**
- **Decodificação de vídeo**: Automática, Hardware (chip de vídeo) ou Software (processador). Troca na
  hora pelo botão HQ do player ("Decodificação: … · em uso: HW/SW") ou em Ajustes → Reprodução. Software
  resolve canal com tela preta ou imagem com defeito; o modo escolhido fica salvo
- **Abrir em outro player** (VLC, MX Player…): no botão HQ e no botão "Outro player" da tela de erro. Leva o
  título, o User-Agent da lista e, em filmes/séries, o ponto onde parou
- **Tamanho do buffer**: Pequeno, Normal, Grande ou Muito grande (Ajustes → Reprodução), no lugar do
  antigo liga/desliga "Buffer maior" (quem tinha ligado fica no Grande). Grande e Muito grande respeitam a
  memória do aparelho para o app não fechar em 4K
- H.265/HEVC e AV1 já tocavam pelo decodificador do aparelho (Ajustes → Aparelho mostra o que ele aceita);
  com "Software", o Android usa o decodificador próprio dele quando o chip não tem o formato

**1.26.0 — movimento mais liso e som Dolby/DTS em qualquer TV Box**
- **TV na taxa do canal** (Ajustes → Reprodução, ligado por padrão): canal a 25/50 quadros por segundo
  põe a TV em 50 Hz, 29,97/59,94 em 59,94 Hz, filme 23,976 em 23,976 Hz — sem os "trancos" de movimento
  de uma TV fixa em 60 Hz (futebol, letreiros). Quando o canal não informa a taxa, o app mede pelos
  quadros. Não muda a resolução (isso continua na opção "Mudar a TV para 4K"). A tela pode ficar preta
  1 a 2 s ao trocar para um canal de outra taxa; dá para desligar
- **Som AC3, E-AC3 (Dolby), DTS e TrueHD** em aparelhos sem esses decodificadores (canais que ficavam
  mudos ou sem áudio dublado): decodificador FFmpeg, usado só quando o do aparelho não serve — o do
  aparelho continua primeiro e o Dolby segue para receiver/soundbar quando ele aceita

**1.25.0 — editar e excluir listas pelos Ajustes**
- Nova seção **LISTAS IPTV** no topo dos Ajustes: cada lista cadastrada aparece com as opções **Usar esta
  lista**, **Editar** (nome, endereço, usuário, senha), **Atualizar agora** e **Excluir**, além de
  **Adicionar lista**. Antes essas opções ficavam só no menu ⋮ do topo da tela, difícil de achar no controle
- "Minhas listas" ganhou o botão **Editar ou excluir**
- Com "Proteger listas com PIN" ligado, editar, excluir e adicionar continuam pedindo o PIN

**1.24.2 — canal FHD/4K que "volta e trava logo" passa para a versão HD/SD**
- Canal FHD ou 4K que trava 3 vezes em 10 minutos (o servidor da lista não entrega a qualidade alta a
  tempo; reconectar só dava alguns segundos de folga): o app passa sozinho para a melhor versão abaixo
  do mesmo canal que a lista tiver (HD, SD…) e avisa. A troca vale por 2 horas; o menu "Versões deste
  canal" volta para a qualidade alta quando quiser. Sem versão menor na lista, o app avisa uma vez
- "Sincronizando o canal…" agora diz o motivo: "o vídeo parou de chegar" (servidor/internet) ou
  "a imagem parou" (aparelho)

**1.24.1 — canal ao vivo não trava mais depois de muito tempo assistindo**
- Canal que já estava tocando e cai depois de um tempo (link do servidor vence, conexão derrubada, painel
  recusa porque a conexão antiga ainda não fechou, pacote corrompido): o app reabre o canal sozinho, com
  espera crescente (2, 4, 8, 16, 30 s…, por uns 3,5 minutos), mostrando "Reconectando…". Antes parava
  na tela de erro na primeira falha de acesso, ou depois de 4 tentativas rápidas
- Erro no meio da transmissão não troca mais o tipo do canal (TS ↔ HLS): antes um pacote corrompido
  depois de 1 hora fazia o app tentar abrir o canal como outro formato e falhar
- Imagem congelada com o som andando (o decodificador de vídeo da TV Box trava): detectada pela contagem
  de quadros e o canal é reaberto em ~8 s. Rádio com foto fixa não é afetada

**1.24.0 — carrega mais rápido e Ajustes mais curtos**
- Listas M3U com links no padrão Xtream cujo painel não responde: o catálogo de filmes e séries montado da
  própria lista agora fica salvo. Antes era refeito do zero a cada abertura (minutos em listas grandes);
  agora aparece na hora. O painel só é consultado de novo quando vence o prazo de atualização
- Leitura da lista salva mais leve (a classificação indicativa não é recalculada a cada abertura)
- Abertura com lista grande bem mais rápida (teste com 30 mil canais + 20 mil filmes + 1 mil séries: catálogo
  na tela inicial em ~36 s em vez de ~2–3 min no emulador lento usado nos testes):
  - o filtro dos canais é reaproveitado quando só chega o catálogo (antes passava duas vezes pelos 30 mil canais)
  - KIDS, ESPORTES, NOVELAS, versões SD/HD/4K e eventos do guia rodam numa fila de fundo de prioridade baixa
    e param na hora quando não servem mais — não seguram mais a lista e as contagens
  - tirar acentos dos nomes ficou muito mais rápido (mesmo resultado) e a chave de cada nome é calculada uma vez só
  - guia que falhou não é baixado de novo a cada abertura: nova tentativa sozinha depois de 30 min
    (o botão Atualizar tenta na hora)
- Tela inicial mostra "Carregando…" enquanto conta os filmes, em vez de "0 filmes" por alguns segundos
- Ajustes: a lista fixa com todos os canais do YouTube saiu. No lugar, a linha **Meus canais do YouTube**
  mostra o total e abre a tela de canais na aba "Meus canais" (ligar/desligar; **segure o canal para renomear**)

**1.23.0 — lista abre na hora, atualização no prazo que você escolher**
- Ao sair e entrar no app, a lista **não é baixada de novo**: abre na hora com o que está salvo no aparelho
- Novo ajuste **Atualizar a lista sozinha** (Ajustes → Atualização da lista): toda vez que abrir, todo dia,
  a cada **3** (padrão), **5**, **7**, **15** ou **30 dias**, ou **só manual**. O resumo mostra quando a lista
  foi baixada e quando será a próxima
- Quando vence o prazo, a lista é baixada em segundo plano, sem tela de "carregando"; se a internet falhar,
  continua a lista salva. O catálogo de filmes e séries (Xtream) segue o mesmo prazo
- O botão **Atualizar** da tela inicial continua baixando na hora. O guia de programação continua a cada 12 h

**1.22.0 — adicionar lista pelo celular (QR code)**
- Na janela "Adicionar lista", botão **Adicionar pelo celular (QR code)**: a TV mostra um QR code; com o
  celular no mesmo Wi-Fi, aponte a câmera, cole o link M3U ou o login Xtream (servidor, usuário, senha) e
  toque em "Enviar para a TV". A lista entra e começa a carregar sozinha — sem digitar com o controle
- Se a câmera não abrir o link, o endereço curto aparece na tela para digitar no navegador do celular
- Seguro: o mini servidor só existe enquanto a tela do QR está aberta, só escuta na rede de casa, só
  aceita quem tem o código secreto do QR, recebe uma lista e se desliga (ou após 10 minutos). Nada passa
  por servidores de fora. Sem permissão nova (nem câmera na TV)

**1.21.0 — guia automático e muito mais canais do YouTube**
- **Guia automático de outras fontes** (Ajustes → Guia de programação, ligado): os canais que ficam sem
  programação recebem o guia de fontes públicas do Brasil (open-epg, epgshare01, Pluto TV), sozinhos,
  sem precisar mexer em nada — vale até para listas que não informam guia nenhum. O guia da própria lista
  aparece primeiro; o das fontes extras chega logo depois. Atualiza a cada 12 h
- O guia da lista nunca é trocado; as fontes extras só preenchem quem está vazio. Entre fontes, fica a de
  programação mais detalhada (blocos falsos de 24 h no fim dos dados são ignorados)
- Nomes com cidade na frente ("São Paulo/SP  AMC") agora casam com o canal da lista
- **Canais do YouTube**: de 90 para 209 canais, 119 novos só do Brasil, todos conferidos (ao vivo e
  liberados para tocar dentro do app). Notícias (rádios Bandeirantes, Tupi, Gaúcha, TV Justiça,
  Metrópoles, Estadão, Folha…), Economia (CNN Money, Canal Rural, Terraviva…), Viagem (câmeras ao vivo
  de praias, cidades, aeroportos e trens do Brasil), Cultura e música (sertanejo, modão, forró, pagode,
  MPB, bossa nova…), Conhecimento, e três categorias novas: **Esportes**, **Infantil** e **Fé e religião**
- **Tela própria "Canais do YouTube"** (primeiro item dos Ajustes, com o PIN dos pais): uma aba por
  categoria e a aba "Meus canais"; cada canal com chave liga/desliga que salva na hora, "Marcar todos" e
  "+ Link" para outro canal. Funciona com o controle remoto da TV
- Canais do YouTube "Infantil" entram também na aba KIDS

**1.20.1 — correção: canal tocando só o som**
- O player percebe quando o canal toca o som mas nenhuma imagem aparece (7 s) e se corrige sozinho, nesta
  ordem: volta para a outra versão do canal → tira o nível Máximo → desliga o filtro de imagem neste
  aparelho → se nada resolver, avisa que o aparelho não decodifica o vídeo daquele canal (e o formato)
- "Melhor versão do canal": versões H.265/HEVC só são escolhidas se o aparelho tiver decodificador de
  H.265; com a mesma qualidade, a versão H.264 vem primeiro (abre em mais aparelhos)
- Nível Máximo: em placas de vídeo sem precisão alta (ex.: Mali-400/450 de TV Box), a ampliação bicúbica
  é pulada em vez de arriscar a imagem

**1.20.0 — imagem melhor nos canais**
- **Melhor versão do canal automática** (Ajustes → Reprodução, ligado): quando a lista tem o mesmo canal
  em SD, HD, FHD ou 4K ("Globo SP SD", "BR: Globo SP FHD [H265]"…), o player toca sozinho a melhor que o
  aparelho e a tela aguentam (4K só com decodificador e tela 4K). Se ela não abrir ou travar seguido,
  volta sozinho para a próxima, até a versão escolhida. No CH+/CH-, as versões repetidas do mesmo canal
  são puladas. No botão HQ: **Versões deste canal** para fixar uma versão ou voltar ao automático
- **Começa em alta qualidade**: o player lembra a velocidade da internet da última vez e já abre os
  canais adaptativos (HLS/DASH) nessa qualidade, em vez de começar em SD; sobe de qualidade mais rápido
- **Melhorar imagem** refeito: nitidez inteligente (estilo CAS), que reforça contornos sem realçar chiado e
  blocos de compressão, com mais precisão de cálculo nas TVs. Novo nível **Máximo**: vídeo SD/HD é ampliado
  para Full HD com interpolação bicúbica antes da nitidez; se o aparelho perder quadros, desce sozinho para Forte
- **YouTube em alta definição**: o player do YouTube abre como navegador de computador e em tela de
  1920 pixels ou mais (antes, em "tamanho de celular", o YouTube costumava limitar a 360p–720p);
  a barra de cima mostra a qualidade atual (ex.: "Full HD 1080p")

**1.19.0 — catálogo de canais do YouTube por categoria**
- **Ajustes → Canais do YouTube → Escolher canais do YouTube**: mais de 80 canais com transmissão ao vivo,
  conferidos um a um (transmitem ao vivo e permitem exibição dentro do app), em 6 categorias:
  **Notícias** (CNN Brasil, Jovem Pan News, Record News, SBT News, CanalGov, TV Senado, Euronews em Português…),
  **Notícias do mundo** (Al Jazeera, DW, France 24, Sky News, NBC, ABC, CBS, RTVE…),
  **Economia** (Times Brasil, InfoMoney, Valor, Exame, Bloomberg, Yahoo Finance, CNBC…),
  **Viagem e natureza** (câmeras ao vivo: EarthCam, safári, vulcões, trens, aves…),
  **Cultura e música** (TV Cultura, Rede Minas, Canal Curta!, ARTE, Lofi Girl, jazz, clássica…),
  **Conhecimento e ciência** (NASA, National Geographic, Terra vista do espaço, foguetes, TV USP, UNIVESP…)
- Em cada categoria: marcar/desmarcar os canais (ou "Marcar todos"); mostra o idioma e quais são 24 h
- Nos canais ao vivo, um grupo por categoria: "YouTube · Notícias", "YouTube · Economia"…
- Canal adicionado por link: o app pergunta em qual categoria colocar
- Player do YouTube: a barra de cima mostra a categoria e volta ao tocar na tela (celular)
- Correções: busca do canal pelo link e da live no ar mais confiáveis (o YouTube mandava a versão de
  celular da página; e o app nunca pega mais um vídeo recomendado no lugar da live)

**1.18.0 — canais do YouTube ao vivo**
- Novo grupo **YouTube** nos canais ao vivo, com canais gratuitos que transmitem 24 h: CNN Brasil,
  Jovem Pan News, Record News, SBT News, BandNews TV, TV Cultura, TV Brasil, CanalGov e Lofi Girl
- Tocam no **player oficial do YouTube** dentro do app (pode haver os anúncios do próprio YouTube); o app
  procura a transmissão que está no ar agora. Canal fora do ar: mensagem com "Tentar de novo"/"Abrir no YouTube"
- **CH+/CH− e ▲/▼ trocam de canal** como nos outros canais (passa do YouTube para a lista e volta)
- **Ajustes → Canais do YouTube**: adicionar pelo link do canal (`youtube.com/@nome`) ou de uma live,
  renomear, remover e restaurar os sugeridos (pede o PIN dos pais quando houver)
- Valem as regras de sempre: perfis só veem o grupo YouTube se o responsável liberar; no KIDS nada abre fora do app
- Links do YouTube dentro de listas M3U também tocam pelo player do YouTube

**1.17.0 — "Quem está assistindo?" com o que cada perfil assiste**
- Perfis **um embaixo do outro** (celular e TV) e, **na frente de cada perfil, o que ele assiste**:
  CONTINUAR (com a barra do quanto falta), **PRÓXIMO EPISÓDIO**, **EPISÓDIO NOVO** (série atualizada no
  painel depois que ele assistiu), canais **AO VIVO** com o programa de agora, MINHA LISTA e
  "Porque assiste…" (mais títulos da categoria que ele mais vê)
- Perfil sem nada assistido mostra o que o responsável liberou para ele
- **Tocar num título entra no perfil e já abre o título** (filme continua de onde parou, episódio toca,
  canal abre). Perfil com senha pede a senha; sair do KIDS pede o PIN dos pais, como antes
- **Fundo animado**: atrás do perfil marcado, as capas do que ele gosta vão trocando; os outros perfis ficam
  um pouco apagados
- A tela é vista por todos: só aparece o que cada perfil pode assistir, **nunca conteúdo adulto**, e com o
  app num perfil KIDS os outros perfis só mostram títulos até 10 anos
- Detalhes da série: botão "Próximo T1:E3" quando o episódio anterior terminou

**1.16.0 — legendas em português, troca de áudio e imagem melhorada**
- **Legendas** (botão no player, sempre visível): Desligadas, Automática (mostra qual está ativa),
  cada legenda do conteúdo com nome em português ("Português (Brasil)", "Inglês", "forçada", "para surdos")
- Legenda em **português do Brasil liga sozinha** quando o filme, a série ou o canal tiver uma (pode desligar em Ajustes)
- **Abrir legenda do aparelho (.srt / .vtt / .ass)**: acentos corrigidos sozinhos em legendas antigas
  (Windows-1252 → "ação, avó, pão" certinho); volta ao vídeo no mesmo ponto
- **Aparência da legenda**: tamanho (pequena → muito grande) e fundo (contorno, faixa escura, caixa preta)
- **Áudio** (botão no player): troca de faixa (dublado/original/outros idiomas) com nomes em português;
  a escolha vira preferência para os próximos. Em Ajustes: Português (dublado), Original, Inglês, Espanhol
- **Melhorar imagem** (Qualidade → Melhorar imagem, ou Ajustes): Desligado, Leve (padrão) ou Forte —
  mais nitidez, contraste e cor em canais, filmes e séries até Full HD (4K fica como está). Se o aparelho
  não aguentar, desliga sozinho e o vídeo continua
- Nova seção em Ajustes: **Imagem, áudio e legendas**
- Voltar do seletor de arquivo ou de outro app mantém áudio/legenda/qualidade escolhidos e continua sem perguntar de novo
- TV: no controle remoto o foco começa no play e ◀/▶ andam botão a botão (antes pulavam para a barra de tempo)
- 143 testes automáticos (6 novos), lint sem erros

**1.15.0 — o responsável escolhe o que cada perfil assiste**
- Perfil **Principal** continua com tudo (todos os menus e todo o conteúdo)
- **Perfis adicionados** (inclusive KIDS) mostram só o que o responsável liberar em
  Perfis → Gerenciar perfis → editar → **Conteúdo liberado**: pastas inteiras de canais ou canais soltos,
  pastas inteiras de filmes/séries ou títulos soltos (com busca e botão "Sugerir infantis")
- Perfil novo nasce vazio; os perfis que já existiam também ficaram vazios até o responsável escolher
- Senhas, PIN dos pais, faixa etária, bloqueio de adultos e grupos bloqueados continuam valendo por cima
- O player confere de novo na hora de tocar (canal, filme e episódio) — nada fora da lista abre
- KIDS mantém a tela simples, agora com o conteúdo escolhido (não só o detectado automaticamente)
- TV: edição de perfil sem o teclado "prender" o controle; tela de conteúdo toda navegável pelo controle
- Perfis/conteúdo liberado decifrados uma vez (mais leve em TV Box)
- 137 testes automáticos (8 novos), lint sem erros

**1.14.1 — novidades estáveis em qualquer celular**
- Capas de "Novos filmes/Novas séries" não somem nem piscam mais em celular de tela menor (antes eram
  escondidas quando não cabiam e voltavam a cada atualização); agora ficam em tamanho legível e a tela rola
- Cabeçalho em celular estreito: "Eli Player 4K" inteiro, data curta, botões menores
- Contadores dos cartões ("300 títulos · 120 canais") em uma linha, sem vazar do cartão
- Tela de perfis: avatares não ficam espremidos/cortados em tela estreita
- Testado em 3 tamanhos de tela de celular e na TV

**1.14.0 — testado por 5 personas: 64 correções** ([relatório](docs/QA-PERSONAS-1.14.0.md))
- 5 agentes de teste com personas (técnico de listas, mãe auditora do controle dos pais, pentester,
  Dona Maria no celular, Seu João na TV com controle): 309 casos, 68 defeitos encontrados, 64 corrigidos
- Controle dos pais: adulto pelo nome e grupos "Hot/Privê"; idade escrita no nome vale em tudo; player
  confere cada canal ao vivo; KIDS sem YouTube/multi-tela; matriz de 69.120 combinações 100% correta
- Listas mais robustas (aspas simples, URL relativa, guia com `&nbsp;`/sem fim, "Capítulo 4" em Filmes)
- Segurança: JSON malicioso, linhas gigantes, senha com `#`/`?`, cabeçalhos inválidos, Keystore com defeito
- Celular e TV: dezenas de ajustes de uso e de foco do controle remoto
- 129 testes automáticos (80 novos), lint sem erros

**1.13.2 — capas maiores na tela inicial**
- Rodapé "Esporte ao vivo" mais compacto (cabeçalho menor, cartões de uma linha com selo e canal juntos)
- O espaço liberado vai para as capas de "Novos filmes" e "Novas séries": **+75% na TV, +41% no celular**
  ([TV](docs/home-tv-1.13.2.png), [celular](docs/home-celular-1.13.2.png))
- Ajuste fino medido na tela: as capas ocupam todo o espaço livre sem rolar, também depois de girar o aparelho
- TV: "Novos filmes" não invade mais "Novas séries" (cada fileira corta as capas na própria borda)

**1.13.1 — bateria completa de testes antes da entrega** ([relatório](docs/TESTES-1.13.1.md))
- Android 5.0/5.1: corrigidas 30 chamadas que fechariam o app em TV Box antiga (cores das telas)
- Painel Xtream com resposta vazia/cortada não derruba mais o catálogo inteiro
- Diálogos fecham junto com a tela (girar/sair) — sem janelas "vazadas"
- Erros de rede e de lista em português claro (servidor fora do ar, lista não encontrada, acesso negado…)
- Lint sem erros; 49 testes automáticos; 16 mil eventos aleatórios sem travar (celular e TV)

**1.13.0 — listas no controle, mais esporte ao vivo e novidades separadas**
- Controle remoto: nas listas longas (grupos, canais, busca, episódios, painel do player) o foco
  anda item a item até o fim — não pula mais de "Filmes/Documentários" para os canais nem do meio
  dos canais para a aba "Ao vivo"
- Esporte ao vivo: reconhece muito mais canais (BandSports, TNTSports, ESPNews, Eurosport, CazéTV,
  DAZN…) e, em canal de esporte, títulos sem "x" ("NBA", "Futebol: Campeonato Inglês", "Tênis:
  ATP Finals"); programas de estúdio (Seleção SporTV, Linha de Passe…) continuam fora
- Tela inicial: "Novos filmes" e "Novas séries" separados (lado a lado na TV, um embaixo do outro
  no celular), com títulos destacados — tudo ainda cabe sem rolar; ▶ no fim dos filmes passa para as séries

**1.12.1 — correções: TV, canais 24h e Android 7**
- Android TV 12: na tela inicial o foco não passava de SÉRIES para KIDS (trava de foco do layout
  antigo no meio da linha nova) — agora percorre os 6 cartões e só para nas pontas
- Canais 24h que "passam uma parte e travam na seguinte": quando o servidor fecha a conexão
  entre episódios, o canal reconecta sozinho; um vigia reconecta também se a imagem ficar parada
  6 s ou carregando 12 s ("Sincronizando o canal…"), no máximo 8 vezes por minuto
- Android 7: a filtragem da lista (controle dos pais, grupos) saiu da thread da tela — com listas
  de 50–100 mil itens ela travava a tela em TV Box fraca; e o app passa a confiar nas raízes do
  Let's Encrypt (ISRG X1/X2), que o Android 7.0 não tem (listas, guias e logos em HTTPS falhavam)

**1.12.0 — tela inicial sem rolar e esportes ao vivo mais certeiros**
- Tela inicial: os 6 cartões (uma linha na TV/paisagem, 2 linhas de 3 no celular), "Adicionados
  recentemente" e "Eventos esportivos" ficam todos na tela, sem rolar; as capas se ajustam ao
  espaço livre (em capa pequena aparece só a classificação)
- Eventos esportivos: filme de esporte não entra mais (guia marcando filme + esporte, descrição
  com elenco/direção, ano no título) e canais de filme com nome abreviado (TC Action, TC Pipoca,
  A&E…) são reconhecidos
- Prioridade para o que está ao vivo: transmissões confirmadas AO VIVO e canais de esporte
  primeiro; na aba ESPORTES, os canais passando jogo agora aparecem no topo

**1.11.2 — títulos sem classificação e remoção do PIN**
- Nova opção (ligada por padrão, em Ajustes e em cada perfil): **Pedir PIN para títulos sem
  classificação** — filme/série sem idade informada pelo servidor só toca com o PIN quando o
  perfil tem limite de idade (as listas continuam mostrando o título, com cadeado no Assistir)
- A classificação também é lida de mais campos do painel (classification, age_rating,
  content_rating…) e do nome do título ("[16]", "(14+)", "+16", "16+")
- **Remover PIN** e **Alterar PIN** sempre pedem o PIN atual, mesmo que ele já tenha sido digitado
  na tela. Esqueceu? há um **código de recuperação** (fornecido pelo suporte via Telegram) que remove/troca o PIN dos pais (não libera conteúdo)

**1.11.1 — classificação etária conferida na hora do play**
- Corrigido: filme acima da classificação tocava quando o servidor não informa a idade na
  lista (só nos detalhes). Agora o player confere a classificação antes de carregar o vídeo
  (busca nos detalhes se precisar); bloqueado → pede o PIN dos pais, sem PIN não toca.
  Nem o primeiro quadro aparece atrás do pedido de PIN; série liberada vale para os próximos episódios
- Detalhes mostram um cadeado no "Assistir" quando o título está acima do limite
- Perfil Principal: classificação e grupos bloqueados valem mesmo sem PIN dos pais

**1.11.0 — velocidade da internet, favoritos no player e limpeza**
- Ajustes → Internet → **Medir velocidade da internet**: ping, download e upload
  (speed.cloudflare.com) e **velocidade até o servidor da lista** (baixa um canal por 10 s),
  com o resultado em SD / HD / Full HD / 4K
- Player: na coluna de grupos, **★ Favoritos** e **Recentes** sempre logo abaixo de "Todos os canais";
  segurar OK (ou tocar e segurar) num canal adiciona/remove dos favoritos (★ ao lado do nome)
- Ajustes → Favoritos e histórico: **Limpar favoritos**, **Limpar recentes** e **Limpar
  Continuar assistindo** (só do perfil em uso, com confirmação)

**1.10.0 — controle dos pais e senha por perfil**
- Gerenciar perfis → editar: "Controle dos pais deste perfil" com classificação etária,
  bloqueio de categorias adultas e escolha dos grupos de canais bloqueados (cada perfil tem os seus)
- "Bloquear perfil com senha": sempre que alguém sair do perfil e voltar para ele, ou abrir
  o app nele, a senha é pedida (Voltar na tela de perfis fecha o app; 5 erros → espera crescente)
- Esqueceu a senha? Com PIN dos pais, Gerenciar perfis permite removê-la
- Ajustes → Controle dos pais mostra e altera as regras do perfil em uso

**1.9.0 — perfis**
- "Quem está assistindo?" ao abrir o app (quando há mais de um perfil) e no botão com a inicial
  do perfil, no topo da tela inicial. Até 6 perfis, com nome e cor
- Cada perfil tem seus favoritos, recentes, Continuar assistindo, Minha lista e último canal.
  O perfil Principal continua com tudo o que já existia
- Perfil KIDS: tela inicial só com KIDS (canais, filmes e séries infantis, até 10 anos), sem
  listas, ajustes, busca ou multi-tela; no player, os grupos mostram só canais infantis
- Com PIN dos pais: criar/editar/excluir perfis e sair do perfil KIDS pedem o PIN

**1.8.2 — continuar ou começar do início**
- Filme ou episódio já começado: o player pergunta "Continuar de 1:05" ou "Começar do início"
  (vale para Assistir, Detalhes, Continuar assistindo e próximo episódio). O vídeo fica parado
  até a escolha; no controle remoto o foco começa em Continuar e Voltar também continua
- Filme/episódio assistido até o fim (95 %) recomeça direto, sem perguntar

**1.8.1 — seções totalmente separadas**
- Ao voltar de um filme ou episódio, o app continua em FILMES/SÉRIES: a barra "Ao vivo | Guia"
  não aparece mais fora de TV AO VIVO, e o controle remoto não consegue abrir canais ou o guia
  a partir de Filmes, Séries, KIDS, ESPORTES ou NOVELAS

**1.8.0 — Eli Player 4K**
- Novo nome: **Eli Player 4K** (ícone na TV, tela inicial, barra e banner da Android TV)
- Filmes e Séries não se misturam mais com os canais: canais de filmes/séries (HBO, Telecine,
  Warner, "Filmes 24h"…) ficam só em TV AO VIVO, mesmo quando o grupo da lista se chama "Filmes"
  ou "Séries"; arquivos de vídeo (.mp4, .mkv…) nunca aparecem como canal
- Ajustes → **Sobre o aplicativo**: somente player de vídeo, não vendemos listas de canais,
  nenhuma permissão, contato (81) 99763-1866 via Telegram
- Sem permissões: o APK só declara internet (concedida na instalação, nada é pedido ao usuário);
  o estado da rede e a permissão interna do androidx foram removidos
- Controles do PiP aceitam só os botões do próprio app

**1.7.2 — performance verificada**
- CPU com o app parado: de 22 % para 0,3 % (esportes não reclassificam o guia inteiro a cada minuto)
- Abertura mais rápida (seções criadas só quando abertas), menos memória (63 MB com tudo aberto, antes 95 MB),
  libera memória quando o sistema pede
- Correções: player não fechava com Voltar no celular (canal ao vivo); travamento da troca automática do
  destaque com a tela escondida — relatório em [docs/PERFORMANCE.md](docs/PERFORMANCE.md)

**1.7.1 — teste com 1000 canais, 1000 filmes e 1000 séries**
- Teste de funcionamento completo na Android TV e no celular: 27 de 27 verificações passaram —
  relatório em [docs/TESTE-1000.md](docs/TESTE-1000.md) (painel simulado em `tools/mock_xtream_1000.py`)
- Correção: a busca de canais procura na lista inteira (antes, dentro de um grupo, não achava canais de
  outros grupos)
- Correção: o rodapé/aba de esportes mostra até 100 jogos ao vivo (antes parava em 30)

**1.7.0 — mais fluido e tela inicial configurável**
- Ajustes → **Tela inicial**: ligar/desligar o rodapé **Eventos esportivos ao vivo** e a fileira
  **Filmes e séries adicionados recentemente**
- Fluidez (teste na Android TV com lista de 50 mil itens / 20 mil canais ao vivo):
  - controle dos pais não refaz a verificação de "adulto" em cada canal (memoriza por grupo):
    o filtro que travava a tela por vários segundos com listas grandes ficou instantâneo
  - contagens e "adicionados recentemente" calculados em segundo plano (antes ordenava o
    catálogo inteiro na thread da tela a cada mudança)
  - contagem de grupos em segundo plano; telas escondidas atrás da tela inicial não se redesenham
  - ao voltar do player/ajustes, só refaz o que mudou

  | Quadros pulados (tela travada) | 1.6.0 | 1.7.0 |
  |---|---|---|
  | Navegar na tela inicial | 739 | 0 |
  | Trocar de grupo na lista | 34 | 0 |
  | Voltar de Ajustes para a tela inicial | travava | 0 |

**1.6.0 — ESPORTES e NOVELAS**
- Tela inicial com 6 cartões (grade 3×2 na TV, 2×3 no celular): TV AO VIVO, FILMES, SÉRIES,
  KIDS, **ESPORTES** e **NOVELAS**
- **ESPORTES** reúne tudo de esporte: jogos ao vivo agora e próximos (do guia), canais de esporte
  (ESPN, SporTV, Premiere, TNT Sports…) e filmes/séries das categorias de esporte (Lutas, Futebol,
  documentários esportivos). Jogo ao vivo abre direto no canal
- **NOVELAS** reúne tudo de novela: novelas no ar agora em qualquer canal (pelo guia), canais de
  novelas (Viva, TLNovelas…) e novelas do catálogo (turcas, mexicanas, bíblicas…, por categoria)
- Correção: o rodapé "Eventos esportivos" não mostra mais canais de filmes passando filmes de esporte
  (Telecine, HBO, Cine… com "Rocky", "Creed"); programas marcados como filme no guia também ficam de fora

**1.5.0 — KIDS, esportes só ao vivo, último canal e segurança**
- Cartão **KIDS** na tela inicial: canais, filmes e séries infantis extraídos da lista
  (grupos/categorias Infantil, Kids, Desenhos, Animação, Família e canais conhecidos);
  conteúdo adulto ou acima de 12 anos nunca entra
- Rodapé de esportes mostra só o evento de verdade: ignora reprise, VT, compacto,
  melhores momentos, "(R)" e a reexibição de um jogo que já passou (usa as marcas
  `<live/>` e `<previously-shown/>` do guia quando existem)
- Ajustes → **Abrir no último canal assistido** (liga/desliga)
- Correção: ao voltar para a tela inicial a prévia do Guia não continua tocando; na TV/TV
  Box o botão "início" do controle para o vídeo (sem janela flutuante escondida com som)
- Android TV / TV Box testado só com o controle remoto (emulador oficial Android TV):
  - player ao vivo: ◀/▶ abrem a barra de controles e as setas/OK agora andam e acionam os botões
    (antes o player "engolia" as teclas e qualidade, áudio, legenda, formato e multi-tela ficavam
    inalcançáveis sem tecla MENU); barra fica 7 s na tela; Voltar fecha a barra
  - foco não "pula" mais para o outro lado da tela (fim de fileiras, menu do topo, botões das pontas)
  - textos e botões dentro da área segura da TV (overscan: 48dp nas laterais, 27dp em cima/embaixo)
- Segurança (testada no aparelho, inclusive com root): catálogo e guia cifrados, PIN cifrado com bloqueio
  após 5 erros, tela segura em todas as telas, sem links da lista no log do sistema, senha/PIN ocultos
  para serviços de acessibilidade — relatório completo em [docs/SEGURANCA.md](docs/SEGURANCA.md)

**1.4.0 — tela inicial com esportes, novidades e validade**
- Rodapé **Eventos esportivos**: jogos e transmissões encontrados no guia (EPG) da lista,
  ao vivo (com progresso e horário de término) e os que começam nas próximas 24 h.
  Evento ao vivo: OK/toque abre **direto no canal**; evento futuro avisa dia, hora e canal
- Fileira **Adicionados recentemente** com filmes e séries mais novos (data do painel Xtream;
  em listas M3U, os últimos itens da lista)
- **Validade da lista** no topo (painel Xtream): data de vencimento e dias que faltam,
  em verde, amarelo (≤ 15 dias) ou vermelho (≤ 3 dias / vencida); "sem vencimento" e
  "não informada" para listas M3U sem painel (consultada no máximo a cada 6 h e no Atualizar)
- Atalhos Listas, Atualizar e Ajustes viraram botões no topo
- Controle remoto: ▼ desce dos cartões para as novidades e para o rodapé de esportes;
  ▲ volta. Os eventos se atualizam sozinhos a cada minuto

**1.3.0 — tela inicial e correções para TV**
- Ao abrir, tela inicial com 3 opções grandes: **TV AO VIVO**, **FILMES** e **SÉRIES**
  (com quantidade de canais/filmes/séries, data e hora, e atalhos Listas, Atualizar e Ajustes)
- Voltar dentro de uma seção retorna à tela inicial; na tela inicial pergunta antes de sair
- Filmes e Séries agora são acessados direto pela tela inicial (no controle remoto a barra
  de abas não recebia foco em alguns aparelhos)
- Lista de grupos/canais não corta mais o item selecionado quando passa da tela
- No canal ao vivo, **Voltar** (ou ◀ na lista) abre a coluna de **Grupos** sem parar o canal
  atual: escolha o grupo, depois o canal; Voltar nos grupos sai do player

**1.2.6 — player com visual limpo**
- Sem título, linha técnica (resolução/codec/fps) e selo de qualidade sobre o vídeo;
  fica só a seta de voltar em cima. A qualidade continua no botão HQ

**1.2.5 — guia com pré-visualização e lista de canais no OK**
- Guia: pré-visualização ao vivo do canal focado (canto superior esquerdo), programa,
  horário, progresso, minutos restantes e sinopse ao lado, favorito; grade com célula
  focada em branco, linha do "agora" azul, data e hora em português e ▶ no canal tocando
- Canal ao vivo em tela cheia + OK: lista de canais do grupo sobre o vídeo (com o programa
  atual e progresso), programação do canal focado e cartão do programa; OK troca de canal,
  Voltar fecha. Também pelo botão de lista nos controles
- Filme/episódio em tela cheia + OK: capa, ficha (ano, nota, duração, gênero) e sinopse

**1.2.4 — faixa do programa embaixo**
- Ao tocar na tela ou apertar OK, a faixa com o programa atual aparece na parte de baixo:
  logo, número e nome do canal, AO VIVO, programa, horário com barra de progresso,
  "Restam X min", sinopse e "A seguir"
- Na troca de canal aparece só a faixa, por ~6 s
- Canal ao vivo: anterior / play-pausa / próximo ficam na linha de botões de baixo,
  deixando o centro da tela livre

**1.2.3 — trailer**
- Botão **Trailer** nos detalhes de filmes e séries, com o trailer informado pelo painel
  Xtream (`youtube_trailer`) ou pela lista M3U (`trailer`, `tvg-trailer`, `youtube-trailer`)
- Toca no player oficial do YouTube incorporado, em tela cheia; se o vídeo não puder ser
  incorporado, oferece **Abrir no YouTube**
- Sem trailer informado: **Buscar trailer** abre a busca "nome + ano + trailer" no YouTube

**1.2.2 — abertura rápida**
- A partir da segunda vez, a lista abre do "retrato" já processado (binário compacto e
  cifrado) em vez de reinterpretar o M3U: numa lista de 50 mil itens, a segunda abertura
  caiu de ~150 s para ~6 s no emulador sem aceleração (num aparelho real é bem menos)
- Pré-carregamento: a lista salva começa a ser lida assim que o app abre; a tela de
  abertura espera até 2 s para já mostrar os canais
- Catálogo e guia salvos aparecem na hora; a atualização pela internet acontece em
  segundo plano (lista a cada 24 h, catálogo 24 h, guia 12 h) sem tela de "Carregando"
- Leitura criptografada em blocos de 64 KB (a padrão do Android usa 512 bytes)

**Correções da 1.2.1**
- Listas adicionadas como **Link** de painel Xtream (`get.php`) ou com links de canais no
  padrão Xtream agora usam a API do servidor: séries em catálogo (uma capa por série, com
  temporadas e episódios), sinopse, elenco e guia (`xmltv.php`)
- Séries em listas M3U comuns: reconhece S01E02, S01 E02, T1 EP2, 1x02,
  "Temporada 1 Episódio 2", "Episódio 3", "Capítulo 12" e grupos em que cada grupo é a série
- Guia combina todas as fontes (sua URL + painel + `url-tvg` da lista); uma com erro não
  derruba as outras; casa nomes como "BR: GLOBO ᴴᴰ" com "Globo.br"
- Sinopse lida de `plot`/`description` em listas M3U

**Novidades da 1.2**
- **Multi-tela**: 2 ou 4 canais ao vivo ao mesmo tempo; o quadro selecionado tem o áudio,
  OK de novo abre em tela cheia, segurar/MENU troca o canal do quadro
- **Picture-in-Picture** com botões de canal anterior, play/pausa e próximo na janelinha
- **Dicas**: Dica do dia, Recomendados para você (pelo que você assiste e salva)
  e "Porque você assistiu…"
- **Filmes e Séries por grupo** (categorias com contagem) além da tela inicial
- **Capas e logos para tudo**: quando a lista não traz imagem, o app usa o logo do guia
  (XMLTV) ou gera uma arte com as iniciais/título
- **Guia extraído da lista**: lê `url-tvg`/`x-tvg-url`/`url-epg` e, em links `get.php`
  de painéis Xtream, encontra o `xmltv.php` sozinho
- **Controle dos pais**: PIN, classificação indicativa (L, 10, 12, 14, 16, 18) com selos nas
  capas, bloqueio automático de categorias adultas, grupos bloqueados, listas protegidas
  por PIN e desbloqueio temporário (30 min) pelo cadeado
- **Segurança**: listas, servidor, usuário, senha, favoritos, histórico e cache da lista
  cifrados com chave do Android Keystore; backup/cópia para outro aparelho desativados;
  certificados instalados pelo usuário recusados (impede interceptar o HTTPS);
  telas de PIN/senha sem captura; opção de bloquear prints do app todo; código ofuscado
- **DNS seguro (DNS-over-HTTPS)**: Cloudflare, Google ou Quad9, contra bloqueio por DNS da
  operadora (não é VPN)
- Visual novo: tela de abertura, marca na barra, fundo em gradiente, abas em pílula,
  tela de Configurações completa

**Filmes e Séries (estilo streaming)**
- Abas separadas: Ao vivo · Filmes · Séries · Guia
- Destaque grande no topo (troca sozinho), com nota, ano, gênero e botões Assistir / Mais informações
- Fileiras horizontais: Continuar assistindo, Minha lista, Adicionados recentemente,
  Mais bem avaliados e uma fileira por categoria; pôsteres com zoom no foco (controle remoto)
- Tela de detalhes com fundo, sinopse, elenco, direção, duração e "Minha lista"
- Séries com temporadas e episódios (miniatura, duração, progresso)
- Retoma de onde parou ("Continuar de 12:34") e passa sozinho para o próximo episódio
- Listas Xtream: catálogo completo via API (`player_api.php`); listas M3U: separa pelo link
  (`/movie/`, `/series/`), pelo grupo ("Filmes", "Séries") e pelo nome (`S01E02`)

**Guia de programação (EPG / XMLTV)**
- Grade de programação com linha vermelha "AGORA", selo AO VIVO e barra de progresso
- Cabeçalho com o programa selecionado: horário, "Restam X min" / "Começa em…", sinopse
- Na lista de canais: "● programa atual" + barra de progresso + "A seguir"
- No player: linha do guia no topo e no aviso de troca de canal
- Fonte do guia: `url-tvg` da lista M3U, `xmltv.php` do Xtream ou URL própria (aceita `.xml.gz`);
  canais casados por `tvg-id` ou pelo nome; atualização automática a cada 12 h

**Navegação**
- Grupos/categorias com contagem, Todos, ★ Favoritos e Recentes
- Busca instantânea (ignora acentos)
- Logos dos canais e selo de qualidade (4K/FHD/HD/SD) detectado pelo nome
- Toque longo (ou OK longo no controle) para favoritar
- Layout lateral em TV/paisagem, navegável pelo D-pad

**Player (Media3 / ExoPlayer)**
- HLS, MPEG-TS, DASH, SmoothStreaming, RTSP, MP4/MKV
- Detecção automática do formato (tenta HLS se a URL não tiver extensão)
- Selo de resolução ao vivo (SD/HD/Full HD/4K + HDR) com codec, fps e bitrate
- Seletor de **qualidade**, **faixa de áudio** e **legendas**
- Sem limite pela resolução da tela: chega a 4K quando a banda permite
- Reconexão automática em quedas de rede
- Troca de canal: botões ◀ ▶, CH+/CH−, ou ▲/▼ no controle remoto
- Proporção: ajustar / zoom / esticar
- Picture-in-Picture (Android 8+)

**Configurações**
- Forçar sempre a qualidade máxima
- Buffer maior para internet instável
- Mudar a TV para 4K automaticamente ao abrir conteúdo 4K
- Menu *Compatibilidade 4K do aparelho*: mostra se o aparelho decodifica HEVC/H.264/AV1/VP9
  em 4K e quais formatos HDR a tela suporta

## Compilar

Requer JDK 17+ e Android SDK (platform 35).

```bash
cd iptv-player
./gradlew testDebugUnitTest assembleRelease
# APK: app/build/outputs/apk/release/app-release.apk
```

Sem `keystore.properties`, o APK release é assinado com a chave de debug. Para publicar com
a sua própria chave, crie `iptv-player/keystore.properties`:

```properties
storeFile=minha-chave.jks
storePassword=****
keyAlias=iptv
keyPassword=****
```

O workflow `.github/workflows/android-iptv-apk.yml` compila o APK no GitHub Actions a cada push
(o arquivo fica em *Actions → execução → Artifacts*).

## Estrutura

```
app/src/main/java/com/iptv/player4k/
├── App.kt                    # Coil (logos) com OkHttp compartilhado
├── data/
│   ├── M3uParser.kt          # parser M3U/M3U8 estendido
│   ├── Playlist.kt           # modelo de lista (URL, Xtream, arquivo)
│   ├── PlaylistRepository.kt # download + cache local
│   ├── PlaylistStore.kt      # listas, favoritos, recentes, progresso, minha lista
│   ├── XtreamApi.kt          # API Xtream Codes (filmes, séries, detalhes)
│   ├── LibraryRepository.kt  # catálogo de filmes/séries com cache
│   └── Channel.kt            # canal + selo de qualidade
├── epg/                      # parser XMLTV, cache e dados do guia
├── ui/                       # abas, ao vivo, filmes/séries, detalhes, guia (EpgGridView)
├── player/PlayerActivity.kt  # ExoPlayer, qualidade, PiP, controle remoto
└── util/                     # rótulos de vídeo, diagnóstico 4K
```
