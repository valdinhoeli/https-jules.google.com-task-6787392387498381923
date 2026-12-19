# 🏍️🚗 MotoGestão PRO v10.3

App para controlar a **manutenção e os gastos das suas motos e carros**: combustível, revisões e trocas,
documentos e multas, peças, acessórios, seguro e muito mais.
Funciona offline e os dados ficam somente no aparelho. A internet só é usada no mapa das viagens (fundo do mapa, pesquisa de endereço, cálculo de rota, postos e radares) e no botão do manual.

## 📲 Instalar no Android

1. Baixe **[`dist/MotoGestaoPRO-v10.3.apk`](dist/MotoGestaoPRO-v10.3.apk)** no celular.
2. Abra o arquivo. Se o Android pedir, permita **"Instalar apps desconhecidos"** para o navegador/gerenciador de arquivos.
3. Toque em **Instalar**. Requer Android 7.0 ou superior.

Quem já tem uma versão anterior (v6.0 ou mais nova) instalada pode instalar por cima: o app é atualizado e os dados são mantidos.

## 🆕 O que mudou na v10.3

**Satélite: data da foto e opção de foto do Google**

- **De quando é a foto:** no mapa "Satélite", os créditos embaixo do mapa mostram "🛰️ Foto de mês/ano" do lugar que você está vendo (catálogo de imagens da Esri). Fotos com mais de 2 anos aparecem em vermelho como "(antiga)".
- **Foto antiga?** Tocando na data, o app explica e leva até a opção do Google em Configurações.
- **Foto do Google (opcional):** em Configurações → "Foto de satélite", cole uma chave do Google (Map Tiles API) e toque em Testar. O satélite passa a usar a foto do Google com nomes de ruas, que costuma ser mais recente nas cidades. Os créditos mostram "Google Maps" e os direitos das imagens.
- O Google pede cartão para ativar o faturamento e dá uma cota grátis por mês (confira os preços atuais). Se a chave falhar, o app volta sozinho para a foto grátis da Esri.
- A consulta da data é leve: só com zoom de rua, quando o mapa muda de lugar, no máximo a cada 2,5 s.
- A Política de Privacidade lista o Google (só quando você usa a chave). Créditos da Esri atualizados (Vantor, a antiga Maxar).

## O que mudou na v10.2

**Modo viagem com mapa de perto e botão "Centralizar"**, como nos apps de mapa:

- **Mapa mais perto ao navegar:** ao iniciar a viagem com rota, o mapa chega perto da rua. O zoom acompanha a velocidade: bem perto parado ou devagar, um pouco mais longe até 60 km/h e até 90 km/h, e mais aberto acima disso. Só muda depois de duas leituras seguidas, para não ficar pulando.
- **Mais estrada à frente:** o veículo fica um pouco atrás do centro, no lado oposto ao sentido em que você vai, para mostrar mais do caminho adiante. O mapa continua com o norte para cima e o símbolo do veículo gira.
- **Botão "Centralizar":** se você arrastar o mapa ou der zoom com os dedos durante a viagem, o mapa para de seguir e aparece o botão "Centralizar", acima do painel. Um toque volta para você, de perto e olhando à frente. Os movimentos do próprio app não desligam o seguir.
- Funciona no mapa maior e com a tela deitada (TFT/central multimídia). O botão some ao encerrar a viagem.

## O que mudou na v10.1

**🔧 Correção: botões do mapa um por cima do outro**
- Navegando, em telas mais baixas ou com a letra do celular maior, o botão 🆘 ficava por cima do botão de
  tipo de mapa. Agora o app mede o espaço livre: quando não cabe tudo numa coluna, os botões de voz e de
  tipo de mapa vão para uma segunda coluna, ao lado. Nenhum botão fica por cima do outro, e o menu do
  tipo de mapa abre inteiro.

**⤢ Mapa maior (tela cheia) na navegação**
- No painel da rota, o botão **⤢** deixa o mapa em tela cheia:
  - esconde o topo, a barra de baixo e as barras do Android (deslizar da borda mostra de novo);
  - o painel fica só com a chegada (tempo, distância e horário), o **⤡** para voltar e o ✕.
- Num celular de 412×800, a parte visível do mapa passa de ~410 para ~707 px.
- A escolha fica salva para as próximas rotas. O botão **voltar** sai do mapa maior sem cancelar a rota.
  Trocar de tela ou cancelar a rota volta ao normal.
- Na tela deitada (central do carro), o mapa maior esconde a barra lateral e estreita o painel.

## O que mudou na v10.0

**🛡️ Viagem acima de 90 km: dicas de segurança e prevenção**
- Ao traçar uma rota com mais de **90 km**, abre o checklist **"Antes de pegar a estrada"** com:
  - **Moto:** pneus (pressão com garupa e bagagem), freios, corrente, óleo, luzes e buzina, retrovisores,
    bagagem presa, tanque e documentos;
  - **Carro:** pneus e estepe, óleo e água, freios, luzes, palhetas, tanque e documentos;
  - **Equipamentos:** capacete com selo do Inmetro e bem afivelado, jaqueta, luvas e botas, capa de chuva,
    refletivo (moto); triângulo, macaco, cintos e cadeirinha (carro);
  - **a validade dos seus equipamentos** cadastrados em Equipamentos: 🚨 vencido, ⚠️ vence em breve,
    ✅ dentro da validade;
  - **manutenções vencidas** ou que vencem durante a viagem, para resolver antes;
  - **você:** sono, álcool (tolerância zero), paradas de descanso, água, celular carregado, previsão do
    tempo e evitar estrada à noite.
- **📤 Avisar alguém do trajeto:** manda pelo WhatsApp (ou outro app) o destino, a saída, a chegada prevista
  e o link da rota.
- O que você marcou fica salvo com a rota. No plano da viagem, o botão **🛡️ Checklist de segurança (x/y)**
  reabre o checklist.
- **Iniciar viagem** numa rota longa ainda não conferida mostra o checklist antes, com **Tudo certo,
  iniciar** ou **Iniciar sem conferir**. O modo trabalho não pede o checklist.
- O recálculo da rota e a atualização do trânsito não reabrem o checklist.

## O que mudou na v9.9

**🚪 Pergunta antes de sair**
- No app Android, o botão **voltar** no Painel (ou na tela de entrada) pergunta "Sair do MotoGestão?", com
  os botões **Ficar** e **Sair**. Nas outras telas, voltar continua levando ao Painel.
- Se uma viagem estiver gravando, o app avisa que a gravação continua em segundo plano.

**👆 Entrar com a impressão digital** (app Android)
- **Como ligar:** em **Configurações → Perfil → Pedir a impressão digital para abrir o app**. O app pede a
  digital uma vez para confirmar.
- **Ao abrir o app,** e ao voltar depois de **5 minutos** em segundo plano, aparece a tela de bloqueio e o
  leitor de digital do Android abre sozinho. Os dados ficam escondidos até desbloquear.
- **Usar senha** sempre funciona (a senha da conta). Ele é usado também depois de muitas tentativas com a
  digital ou se a digital foi apagada do celular. **Sair da conta** também fica na tela de bloqueio.
- **Na tela de entrada:** botão **Entrar com a digital** para a última conta usada.
- **Privacidade:** quem confere a digital é o próprio Android. O app não recebe nem guarda a digital, só a
  resposta "confere" ou "não confere". A digital trava o acesso ao app neste aparelho; ela não criptografa
  os dados.
- Usa a biblioteca oficial de biometria do Android (androidx.biometric).

## O que mudou na v9.8

**🚨 Aviso por voz de excesso de velocidade**
- Gravando a viagem, se você passar do limite por cerca de 3 segundos, o app fala "Atenção, velocidade acima
  do limite. Limite de 60 quilômetros por hora.", vibra e deixa o velocímetro vermelho.
- **Limite usado:**
  - **o da via onde você está**, pela etiqueta de limite do OpenStreetMap. Ele aparece na placa ao lado do
    velocímetro. No cruzamento, vale a via do seu sentido;
  - **radar com limite à frente:** quem avisa é o próprio aviso do radar ("Reduza!"), sem repetir;
  - **o seu limite pessoal** (opcional, em Configurações): "Atenção, você passou de 100 quilômetros por hora."
- **Sem alarme falso:** tem uma folga de 5% (mínimo 3 km/h), espera ~3 s acima do limite, repete no máximo a
  cada 30 s e só volta ao normal ao ficar 2 km/h abaixo.
- **Configurações:** liga e desliga o aviso e define o seu limite. Com a voz desligada, o aviso fica só na
  tela e na vibração.
- **Uso moderado do OpenStreetMap (Overpass):** busca as vias em volta no máximo a cada ~350 m e 15 s, só
  gravando e andando, com a posição arredondada (~100 m). A Política de Privacidade foi atualizada (novo
  aceite dos termos).
- O limite do OpenStreetMap pode faltar ou estar desatualizado. As placas da via sempre valem mais.

## O que mudou na v9.7

**🔊 Navegação por voz em português**
- Com uma rota e a viagem iniciada, o app fala as instruções:
  - "Iniciando a rota até Recife. Chegada em cerca de 1 hora e 50 minutos." e "Siga por 2 quilômetros.";
  - antes de cada manobra, um aviso de longe ("Em 400 metros, vire à direita na Avenida Boa Viagem.") e
    outro perto ("Vire à direita na Avenida Boa Viagem."). Quanto mais rápido, mais cedo vêm os avisos;
  - "Você saiu da rota", "Rota recalculada", radar ("Radar em 300 metros. Limite de 60 quilômetros por
    hora.", "Reduza!") e "Você chegou ao destino";
  - cada aviso é falado uma vez só. A atualização do trânsito não repete o começo da rota.
- **No Android:** usa o leitor de voz do próprio celular em português do Brasil e abaixa a música enquanto
  fala. Se faltar a voz em português, o app avisa e o botão **Instalar voz** abre as configurações de voz.
- **No navegador:** usa a voz pt-BR do navegador.
- **Botão 🔊/🔇 no mapa** liga e desliga a voz. Também está em **Configurações → Navegação por voz**, com o
  botão **▶️ Testar**.
- **Durante a navegação a tela fica ligada:** a voz depende do app aberto na tela.

## O que mudou na v9.6

**⌨️ Sugestões enquanto você digita (autocompletar)**
- A partir de 3 letras, a busca já mostra sugestões ("rec" → 🏙️ Recife, 🛣️ Rua Recife, 🚆 estação...),
  com ícone, endereço e distância. Toque numa sugestão para traçar a rota.
- No fim da lista, **🔍 Buscar "…"** faz a busca completa (mais resultados). O **Enter** também faz.
- **Fontes:**
  - **Photon** (komoot, dados do OpenStreetMap): grátis, feito para buscar enquanto digita;
  - com a chave da TomTom: sugestões da **TomTom**, que costuma ter mais lojas e postos. Se a chave falhar,
    volta para o Photon.
- **Uso moderado dos servidores grátis:** só pede quando você para de digitar (0,45 s), a partir de 3
  letras, no máximo 1 pedido por segundo, e guarda as respostas (voltar a um texto já digitado não pede de
  novo). Manda só a posição aproximada (~1 km).
- O Nominatim (busca completa) **não** é usado para autocompletar, porque a política de uso dele proíbe.

**🗺️ Botão OsmAnd**
- Na rota, ao lado de Google Maps e Waze: abre o destino no **OsmAnd** (mapas offline do OpenStreetMap). No
  Android, abre direto no app (OsmAnd+ ou grátis). Se não houver, o Android oferece os apps de mapa.
- O OsmAnd não tem um serviço de busca na internet para outros apps. A integração possível é abrir o app
  instalado no celular.

**Privacidade:** a Política lista o Photon (texto digitado e posição aproximada), e o app pede o aceite dos
termos de novo.

## O que mudou na v9.5

**🔍 Busca de destino melhor**
- **Correção:** quem está em Caruaru e pesquisa "recife" agora vê **Recife (a capital)** em 1º. Antes, a busca
  parava na "Rua Recife" da própria cidade.
- A busca procura sempre **perto de você e no Brasil todo** e junta os resultados por uma nota:
  - nome igual ao pesquisado vale mais, e mais ainda quando é uma cidade ou um estado;
  - lugares com o mesmo nome (ruas, postos, lojas): **o mais perto vem primeiro**;
  - também conta a relevância do lugar no OpenStreetMap.
- Cada resultado mostra o **tipo**: 🏙️ cidade, 🗺️ estado, 🏘️ bairro, 🛣️ rua, ⛽ posto, 🏥 saúde,
  ✈️ aeroporto, 🛒 comércio, 📸 turismo...
- A lista aparece logo com o que está perto ("Procurando também em outras cidades...") e se completa em
  seguida. Ruas repetidas (trechos da mesma rua) aparecem uma vez só.
- Pesquisar de novo, ou escolher um resultado antes de terminar, cancela a busca anterior: a lista não
  reaparece por cima.
- Testado com o serviço real: "recife" a partir de Caruaru traz Recife em 1º, depois as ruas de Caruaru e
  Toritama.

## O que mudou na v9.4

**🏍️🚗 Símbolo do veículo na navegação**
- Com uma rota no mapa ou uma viagem gravando, a sua posição aparece como uma **moto** ou um **carro**
  (vista de cima, conforme o veículo em uso), no lugar do ponto azul.
- O símbolo **gira para a direção** em que você está indo: pela bússola do GPS, pelo deslocamento ou, parado,
  pelo sentido da rota.
- Sem rota e sem viagem, volta o ponto azul.

**🧭 Correção: sair da rota pesquisada**
- Depois de pesquisar um destino (mesmo sem iniciar a viagem), o botão **✕ Cancelar rota** fica sempre
  visível no canto do painel. Antes ele ficava escondido no fim da fileira de botões.
- Cancelar apaga a rota guardada (ela não volta ao reabrir o app) e limpa a pesquisa.
- O botão **voltar** do Android (ou Esc) também cancela a rota pesquisada que não foi iniciada.
- Navegando, o ✕ cancela só a rota e a viagem continua gravando. O voltar não cancela a navegação por
  engano.

## O que mudou na v9.3

**🚦 Trânsito ao vivo com a TomTom (opcional e grátis)**
- Em **Configurações → Trânsito ao vivo (TomTom)**, cole a sua chave grátis da TomTom (crie a conta em
  developer.tomtom.com, sem cartão), toque em **Testar** e salve.
- **Mapa:** no botão de tipo de mapa, ligue **🚦 Trânsito ao vivo**. As ruas ficam verdes (livre),
  amarelas/laranja (lento) ou vermelhas (parado). No mapa escuro, o trânsito usa as cores escuras.
- **Rotas com trânsito:** a rota desvia dos congestionamentos e o painel mostra o tempo com o trânsito de
  agora e o atraso ("🚦 +7 min de trânsito"). O passo a passo vem em português. Moto e carro usam o modo
  certo, e "navegar de novo" passa pelos pontos do percurso gravado.
- **Navegando:** o trânsito e a hora de chegada são atualizados a cada 10 minutos.
- **Sempre funciona:** sem chave, com a chave recusada, com o limite grátis do dia atingido ou com a TomTom
  fora do ar, o app avisa e usa a rota grátis (OSRM/OpenStreetMap).
- Mapa, radares, postos e busca continuam grátis pelo OpenStreetMap.
- A Política de Privacidade lista a TomTom (só para quem cadastrar a chave). Por isso o app pede o aceite
  dos termos de novo.

## O que mudou na v9.2

**📺 Tela deitada: central multimídia Android do carro, tela de guidão da moto e tablet**
- Na tela Android do carro ou da moto, instale o mesmo APK, como no celular. Com a tela deitada (a partir de
  640 px de largura), o app muda sozinho:
  - o menu de baixo vira uma **barra lateral** à esquerda, com botões grandes;
  - em **Viagens**, o painel (destino, rota, passo a passo, gravação, plano da viagem) fica **fixo à
    esquerda** e o **mapa ocupa o resto**, com a busca, a próxima manobra, o velocímetro e os botões em
    cima do mapa;
  - o **Painel** aparece em 2 colunas e as outras telas usam uma largura confortável.
- Se a tela girar para em pé, volta o layout de celular, sem perder a viagem nem a rota.
- Testado em 1024×600, 1280×720, 800×480 (telas de guidão) e celular deitado.
- O plano da viagem com carro mostra textos de carro (tempo estimado, estepe, sem corrente).

## O que mudou na v9.1

**📜 Termos de Uso e Política de Privacidade** (☰ Menu → Termos e privacidade, Configurações e tela de cadastro)
- Escritos para o que o app faz hoje: gratuito, sem assinatura, sem anúncios, sem rastreadores, sem
  marketing, sem uso dos dados para treinar IA, e com tudo guardado no aparelho.
- **Aceite obrigatório** no cadastro, com caixinha e links para ler os termos. O app registra a data, a
  versão aceita e a idade declarada (18+ ou menor com autorização do responsável).
- Quem já usava o app aceita uma vez ao abrir. Se os termos mudarem, o app pede o aceite de novo, e o
  histórico de aceites fica guardado (e vai no backup).
- **Seus dados** (Configurações): 📥 baixar os dados (backup) e 🗑️ apagar todos os dados do app no
  aparelho (contas, veículos, registros, viagens e fotos).
- A Política lista os **serviços de terceiros** que recebem algum dado ao usar o mapa, a busca, as rotas e
  os radares, e as **licenças de código aberto** (Leaflet, MapLibre, OpenStreetMap/ODbL).
- Avisos claros: não mexer no celular dirigindo, radares e limites podem estar desatualizados, estimativas e
  dicas não substituem o mecânico, lojas e links são de terceiros (sem comissão), sem promessa de
  funcionamento ininterrupto.

> **Antes de publicar na loja:** preencha em `src/legal.js` (objeto `LEGAL`) o nome ou razão social, o
> CNPJ (se houver), o endereço e o e-mail de contato de privacidade e denúncias. Enquanto estiverem vazios,
> os termos dizem que esses dados "serão informados aqui". Recomenda-se a revisão por um advogado.

## O que mudou na v9.0

**🚘 Vários veículos: motos e carros**
- Toque no veículo no topo da tela (ou em ☰ Menu → 🚘 Meus veículos) para **trocar** ou **adicionar** outro.
  Ao adicionar, escolha **🏍️ Moto** ou **🚗 Carro** e informe o apelido, o modelo, a placa, o ano, o km
  atual e o consumo.
- Cada veículo tem os **próprios** abastecimentos, manutenções, despesas, documentos e multas, km, viagens,
  checklist e configurações (consumo, tanque, preço do combustível, limite do mês). Postos, reservas,
  equipamentos e lojas valem para todos.
- No **Painel**, o card "Meus veículos" mostra o km, os alertas e o gasto do mês de cada veículo, e o total
  de todos.
- Os **lembretes** no Android chegam para todos os veículos, com o nome de cada um.
- O **backup** leva todos os veículos (e as fotos). Backup de versão anterior vira uma moto.
- Sua moto atual vira o 1º veículo automaticamente, com todos os dados.

**🚗 Categoria carro**
- Itens de manutenção de carro: correia dentada, correia de acessórios, velas, filtro de cabine, óleo do
  câmbio, embreagem, rodízio, alinhamento e balanceamento, amortecedores, palhetas, higienização do
  ar-condicionado e mais (com intervalos de referência e dicas).
- **Especialista**, **Socorro** (chupeta, pneu furado e estepe, superaquecimento, triângulo) e **Manual de
  reparos** (níveis, estepe, palhetas, filtro de cabine e os guias que valem para os dois) adaptados ao carro.
- Checklist de carro, combustível Diesel, velocidade econômica de carro no GPS e lojas procurando para o
  carro.
- O diagnóstico pelo som e pela foto continua sendo só para moto.

## O que mudou na v8.5

**📷 Foto da peça** (em "Registrar manutenção", "Serviço feito" e "Nova despesa", como a compra de peça)
- Até 3 fotos por registro, tiradas na hora (📷 câmera) ou da 🖼️ galeria: a peça nova e a velha, a nota
  fiscal ou a embalagem com o código.
- A miniatura aparece no histórico. Tocar abre a foto grande, com o botão 📤 para mandar (por exemplo, para
  a loja conferir a peça).
- As fotos ficam só no celular, reduzidas (~1280 px), fora do armazenamento principal. Vão junto no arquivo
  de backup e voltam ao restaurar. Excluir o registro apaga as fotos dele.

**🛒 Lojas de peças** (menu e atalho na Manutenção)
- Procurar a peça já com o modelo da sua moto no Mercado Livre, na Amazon, no Magalu e no comparador de
  preços, mais concessionária da marca perto e vídeo de como trocar.
- Lojas grandes, com proteção ao comprador, e o site oficial da marca (Honda, Yamaha).
- **Minhas lojas de confiança**: salve a loja ou a autopeças do bairro (site ou telefone).
- **Essa loja é confiável?**: abre a reputação da loja no Reclame Aqui.
- Dicas para comprar sem cair em golpe (pagamento, nota fiscal, selo do Inmetro, 7 dias para desistir de
  compra pela internet).
- O app não "garante" lojas pequenas, porque a reputação muda com o tempo. Por isso ele leva à consulta.

**📘 Manual de pequenos reparos** (menu e atalho na Manutenção)
- 12 guias passo a passo para fazer em casa: corrente, óleo, pneus, lâmpadas, fusível, bateria, vela, filtro
  de ar, pastilhas de freio, freio a tambor, embreagem e acelerador, e fluido de freio.
- Cada guia tem o que você vai precisar, o passo a passo, os cuidados, quando levar à oficina e os botões
  ▶️ vídeo do modelo, 🛒 comprar a peça e ✅ "Fiz, registrar" (já com "Eu mesmo" e a foto).
- **🛡️ Oficina honesta**: seus direitos (orçamento prévio por escrito, peça nova e original, peça velha de
  volta, 90 dias de garantia) e sinais de alerta.
- **📄 Baixar em PDF** com todos os guias, e atalho para o manual oficial da moto.
- Os valores exatos do seu modelo (folgas, torque, pressão) estão no manual do proprietário.

## O que mudou na v8.4

**📍 Pontos da viagem no mapa, com hora e velocidade**
- Na janela da viagem, toque em **"📍 Ver no mapa: pontos com hora e velocidade"**.
- O mapa mostra o percurso com uma bolinha a cada trecho, colorida pela velocidade (verde até 30,
  laranja de 30 a 60, vermelho acima de 60 km/h), e etiquetas fixas na **saída 🟢**, na **chegada 🏁**,
  nas **paradas ⏸️** (com quanto tempo ficou parado) e no ponto **mais rápido 🔺**.
- Chegando mais perto (zoom), aparecem a hora e a velocidade de cada ponto. Etiquetas que se encostam
  são escondidas, ficando as mais importantes.
- Tocar numa bolinha abre o balão com hora, velocidade e distância desde o início. No painel, a lista
  dos pontos leva direto a cada um no mapa.
- Ao navegar de novo por uma viagem salva, o percurso pontilhado também tem os pontos (tocar mostra a
  hora e a velocidade da outra vez).
- Viagens gravadas antes desta versão não guardaram a hora de cada ponto: os horários aparecem
  estimados (≈) pela distância, sem a velocidade de cada ponto.

**🛰️ Viagens na barra principal**
- A barra de baixo agora tem **Painel, Combustível, Viagens, Lembretes e Menu**.
- **Manutenção** continua no **☰ Menu**.

## O que mudou na v8.3

**🗺️ Ver no mapa por onde você já passou**
- Com uma rota no mapa, o **trecho que você já percorreu fica cinza** e o que falta continua azul, como
  nos apps de mapa. Se você sair da rota, o trecho feito continua marcado.
- Ao navegar de novo por uma viagem salva, o **percurso que você gravou aparece pontilhado em roxo**,
  com uma bolinha no ponto de partida. Assim dá para comparar a rota com o caminho que você fez antes.
- O painel da rota mostra a legenda (pontilhado = percurso gravado, cinza = trecho já feito).

## O que mudou na v8.2

**🧭 Navegar de novo por uma viagem salva**
- Abra uma viagem na lista (Viagens) e escolha em **"Navegar de novo pelo mapa"**:
  - **🔁 Mesmo caminho**: refaz o percurso gravado, pelas mesmas ruas;
  - **↩️ Caminho de volta**: o mesmo percurso no sentido contrário. Se o nome é "Casa → Oficina", a
    volta aparece como "Oficina → Casa";
  - **🏁 Só até o destino**: vai ao ponto final pela rota mais rápida, sem seguir o percurso antigo.
- Na lista de viagens, o botão **🧭** ao lado de cada uma já abre o "mesmo caminho".
- Usa a mesma navegação do mapa: passo a passo, radares e lombadas, paradas no caminho e
  recálculo se você sair da rota.
- O app marca pontos de passagem tirados do percurso gravado, para a rota não "cortar caminho".
  Se você já está no meio do percurso, segue só pelos pontos que faltam. Se está longe, leva até o
  caminho primeiro.
- Onde o GPS estava ruim na gravação, a rota pode ficar um pouco diferente do percurso gravado.

**🔧 Correções**
- O mapa vetorial não gera mais erro quando a camada é trocada (por exemplo, sem internet) durante
  uma animação de zoom.

## O que mudou na v8.1

**⛽ Próximo abastecimento** (no Painel e no topo da tela de Combustível)
- Marcador do tanque (% e km de autonomia) calculado pelo **consumo real** e pelos **km rodados desde o
  último tanque cheio**.
- "Abasteça em ~40 km (no km 10.340) • previsão amanhã": a data vem da sua média de km por dia.
- Quanto cabe para encher agora (litros e R$) e o **posto mais barato** dos últimos 60 dias.
- Perto da reserva aparece o alerta "Abasteça em breve"; na reserva, "Abasteça agora" com o botão
  **📍 Posto mais perto**.

**🆘 Socorro na estrada** (menu, botão 🆘 no mapa e no Especialista): para sair do prego
- **Atalhos**: enviar sua localização (WhatsApp/SMS), oficina de moto, borracharia, posto, auto-elétrica e
  guincho perto de você; ligar para 193, 192, 191 (PRF) e 190.
- **"A moto não pega?"**: diagnóstico passo a passo com perguntas (painel acende? a partida gira? tem
  gasolina? cheiro de gasolina? molhou?) até a causa provável.
- **Guia de problemas** com busca, de mecânico e eletricista de moto: partida, fusível, bateria/carga,
  luzes, falha em buraco, não pega, afogou, pane seca, superaquecimento, luz da injeção, fumaça, barulhos,
  pneu furado, corrente, embreagem, acelerador, freio, alagamento, queda e chave. Cada um com
  "Confira agora", "Para sair do prego", "Não faça" e "Na oficina".
- As dicas se ajustam à moto: scooter (CVT, freio para dar partida), **carburador** (torneira RES,
  afogador) ou **injeção** (bomba, não acelerar na partida). Dá para escolher em Configurações → Alimentação.
- **Conceitos rápidos** (combustível + ar + faísca + compressão, tensões da bateria, fusível, massa,
  calço hidráulico) e o **kit para não ficar no prego**.

**🎧 Ouvir o motor**
- Grava 6 s do motor em marcha lenta pelo microfone e mostra **rotação (rpm)**, **regularidade**,
  **falhas de queima**, possível **ruído metálico (tec-tec)** e **chiado/assobio**, com o que fazer.
- O som é analisado no próprio celular, sem internet, e não é salvo. É uma análise aproximada: orienta,
  mas não substitui o mecânico.

**📷 Diagnóstico por foto**
- Vela de ignição, fumaça, pneu, bateria, corrente/coroa e óleo: tire a foto e compare com os exemplos.
- Na **vela**, toque na foto e o app estima a cor (marrom = ok, preta = mistura rica, branca = pobre/
  superaquecendo, oleosa = queimando óleo). A foto fica só no celular.

## O que mudou na v8.0

**🔧 Tela corrigida**
- A janela de detalhes da viagem (Fechar / Salvar) ficava **atrás** da busca e do painel do mapa.
  Agora as janelas sempre ficam por cima.
- Removido o botão "Iniciar viagem" repetido no painel: fica só o da barra sobre o mapa.

**🏍️ Velocímetro e radares**
- **Velocímetro no mapa** durante a viagem, com cor pela **velocidade ideal da sua moto** (calculada pela
  cilindrada cadastrada): verde na faixa ideal, amarelo acima, vermelho muito acima ou acima do limite.
- **Alerta de radar / lombada eletrônica** até 600 m à frente (na direção em que a moto anda), com a placa
  do limite e vibração. Fica vermelho com "Reduza!" se você estiver acima do limite. Dá para desligar em
  Configurações.
- Painel da viagem com mais dados: **média**, **combustível gasto (L e R$)**, **autonomia restante** e
  velocidade ideal.

**💼 Modo trabalho**
- Botão **💼 Trabalho** ao lado de "Iniciar viagem". Fica ligado o dia todo e **não desliga sozinho**.
- Só marca o percurso **acima de uma velocidade mínima** (padrão 10 km/h, ajustável em Configurações):
  parado, no semáforo ou andando a pé não conta.
- Se o Android encerrar o serviço (ou o celular reiniciar), o app salva o trecho e **religa sozinho**.
- O percurso é salvo como "Trabalho dd/mm", tipo 💼 Trabalho.

**🛣️ Viagem do ponto A ao ponto B**
- Ao traçar uma rota, o botão **"🛣️ Paradas e radares"** abre o plano da viagem:
  - **Abastecimento**: pela autonomia (tanque × consumo, descontando o que já rodou desde o último tanque
    cheio), indica em qual posto do caminho abastecer, com 15% de reserva. Avisa trechos sem posto.
  - **Paradas para descanso** a cada ~2 h (ou ~120 km até 175 cc / ~180 km acima), sugerindo um posto ou
    área de descanso perto.
  - **Radares e lombadas eletrônicas** no caminho, com o km e o limite.
  - **Antes de sair**: manutenções vencidas ou que vencem durante a viagem, calibragem, corrente e óleo.
- Postos (⛽), paradas (☕) e radares (placa com o limite) aparecem no mapa.
- Dados do OpenStreetMap pela API Overpass (podem estar incompletos em algumas regiões).

**🧑‍🔧 Especialista (novo menu)**
- Reconhece a moto cadastrada pelo nome (ex.: "CG 150 Fan" → 150 cc, street, Honda; "PCX 160" → scooter).
  Também dá para informar a cilindrada e o tipo em Configurações.
- **Próximos cuidados** com dica de mecânico para cada item (óleo, corrente, pneus, freios, velas...).
- **Ajustar intervalos** para a moto: scooter sem corrente/embreagem e com correia CVT; motor a líquido com
  arrefecimento; **uso severo** (muitos km por mês ou muito modo trabalho) encurta óleo e filtro de ar.
- **Referências técnicas** por categoria: óleo (viscosidade/norma), calibragem, folga da corrente, fluido
  de freio, vela e velocidade ideal.
- Botão **📖 Manual do proprietário**: busca o PDF oficial do manual do seu modelo e ano.
- Cartão **"Dica do especialista"** no Painel com o cuidado mais urgente.

Os valores do Especialista são referências para a categoria da moto; o manual do proprietário tem os
valores exatos do seu modelo.

## O que mudou na v7.7

**🗺️ Tela de Viagens no estilo dos apps de mapa**
- **Mapa em tela cheia**, com visual novo: ruas, nomes, prédios e pontos de interesse mais nítidos
  (mapa vetorial), e zoom sem ficar borrado.
- **Barra "Pesquise aqui"** flutuando no topo, com resultados em lista (📍 nome, endereço e distância).
- **Botões redondos**: tipo de mapa, ver tudo e minha localização.
- **Tipo de mapa**: **Padrão**, **Escuro** ou **Satélite** (com nomes de ruas). A escolha fica salva.
- **Painel inferior deslizante**: arraste para cima (ou toque na alça) para ver o passo a passo, os números
  da viagem e o histórico; arraste para baixo para voltar ao mapa.
- **Toque no mapa** marca o ponto com um alfinete vermelho e mostra "🧭 Traçar rota até aqui".
- Rota em azul, destino com alfinete e tempo em destaque ("**5 min** (3,0 km) • ⛽ ~R$ 0,51").
- **Navegando**: faixa verde no topo com a próxima manobra ("em 370 m — Continue pela Av. Nove de Julho");
  embaixo, tempo restante, km e horário de chegada. O ponto azul mostra para onde a moto está indo.
- O mapa centraliza a moto na parte visível (entre a busca e o painel).

Mapas: [OpenFreeMap](https://openfreemap.org) (© OpenMapTiles, dados © OpenStreetMap), desenhado com
[MapLibre](https://maplibre.org) 5.24.1 (embutido no app, licenças em `src/vendor/maplibre/`), e Esri
(satélite, e mapa de ruas de reserva quando o celular não suporta mapa vetorial ou o servidor está fora).
O MapLibre só é carregado ao abrir Viagens, então o resto do app continua abrindo rápido.

## O que mudou na v7.6

- **▶️ Iniciar viagem** agora fica **em cima do mapa**. Na v7.5, em celulares menores, o mapa ocupava a tela
  e o botão ficava escondido atrás do menu de baixo.
- Durante a gravação, a mesma faixa mostra **km e tempo** e o botão **⏹️ Encerrar**.
- O mapa se ajusta à altura da tela, e o botão ➕ (registro rápido) fica oculto na tela de Viagens para não
  cobrir os controles.

## O que mudou na v7.5

**🧭 Mapa em tempo real e rotas na tela de Viagens**
- O mapa aparece **assim que você abre Viagens**, antes de iniciar a viagem, com um ponto azul na sua posição
  (e o círculo de precisão do GPS). **📍** volta a seguir a moto e **🗺️** enquadra tudo.
- **Pesquisa "Para onde?"**: digite um endereço, lugar ou cidade. Os resultados aparecem do mais perto
  para o mais longe, com a distância de cada um.
- **Toque no mapa** e escolha "🧭 Traçar rota até aqui" para ir até um ponto qualquer.
- **Rota calculada**: distância, tempo estimado e custo de combustível (pelo consumo médio da moto), mais o
  **passo a passo** em português ("Vire à direita na Avenida Paulista…").
- Ao **iniciar a viagem** com uma rota, o painel vira navegação: próxima manobra e distância até ela,
  quanto falta e horário previsto de chegada. Se você sair da rota, o app avisa e **recalcula sozinho**
  (ou toque em "Recalcular"). Ao chegar, mostra "Você chegou ao destino" e o destino fica salvo na viagem.
- Botões **Google Maps** e **Waze** abrem a mesma rota com navegação por voz.
- O GPS do mapa só fica ligado enquanto a tela de Viagens está aberta (a gravação da viagem continua em
  segundo plano como antes).
- O mini mapa da v7.4 foi substituído por este mapa único, que também mostra o trajeto gravado.

Serviços usados: fundo do mapa © [OpenStreetMap](https://www.openstreetmap.org/copyright), pesquisa pelo
[Nominatim](https://nominatim.org/) e rotas pelo [OSRM](https://project-osrm.org/) da FOSSGIS. O mapa usa o
[Leaflet](https://leafletjs.com/) 1.9.4, embutido no app (licença em `src/vendor/LEAFLET-LICENSE.txt`).
Os tempos são estimados para carro.

## O que mudou na v7.4

**🗺️ Mini mapa durante a gravação da viagem**, logo abaixo dos números ao vivo:
- **📍 Seguir** (padrão): zoom de rua centrado na moto, com um ponto azul onde você está e o caminho já percorrido.
- **🗺️ Percurso**: mostra todo o trajeto desde a saída (ponto verde).
- Só os pontos novos são buscados a cada atualização, e o fundo do mapa só é refeito quando você sai
  da área visível, então o mapa não pisca.
- **Ocultar mapa** economiza internet e bateria. A escolha fica salva no aparelho.
- Sem internet, o traçado aparece sobre uma grade.

## O que mudou na v7.3

**🛰️ Viagens (rastreamento do percurso pelo GPS)**: no menu, no botão ➕ e no atalho do ícone (toque longo).
- **▶️ Iniciar viagem**: o app grava o percurso. No Android a gravação continua **com a tela desligada**
  ou com outro app aberto, e fica uma notificação "Gravando viagem" com km, tempo e o botão **Encerrar**.
- Ao vivo: km, tempo, velocidade atual e máxima e qualidade do sinal do GPS. Uma barra vermelha
  aparece nas outras telas enquanto grava.
- No fim de cada viagem: **mapa do percurso**, distância, tempo total e em movimento, velocidade média e máxima,
  e **custo estimado de combustível** (pelo seu consumo e preço do litro). Dá para dar nome, escolher o tipo
  (🏠 Pessoal, 💼 Trabalho, 🏞️ Passeio) e abrir o trajeto no Google Maps.
- Os km da viagem **entram sozinhos no odômetro**, então as previsões de troca e os lembretes se atualizam sem
  digitar o km. O arredondamento passa de uma viagem para a outra, e ao excluir uma viagem os km saem do odômetro.
  Dá para desligar em Configurações.
- Resumo do mês: número de viagens, km, tempo em movimento, custo e km por tipo.
- Filtros contra erro do GPS: ignora posições imprecisas, saltos e o "tremido" com a moto parada.
- Viagens de menos de 100 m não são salvas.

**Permissões novas no Android**
- Localização: só "durante o uso do app".
- Serviço em primeiro plano, para gravar com a tela desligada.
- Internet: só para o fundo do mapa (OpenStreetMap). Sem internet, o percurso aparece sobre uma grade.
- Pedido para ignorar a economia de bateria: o app mostra um botão para liberar, porque alguns celulares
  (Xiaomi, Samsung, Motorola) param apps em segundo plano.

## O que mudou na v7.2

**GPS dos postos corrigido.** No app Android a localização agora vem direto do Android
(GPS + rede/Wi-Fi + última posição conhecida), no lugar do GPS da WebView, que podia
não responder dentro de casa ou sob cobertura.
- Mostra "Buscando sua localização..." enquanto espera o sinal, por até 30 segundos.
- **Localização do celular desligada:** avisa e oferece abrir a tela para ligar.
- **Permissão bloqueada:** oferece abrir as configurações do app.
- **Só "localização aproximada" permitida:** avisa que é preciso permitir a "localização precisa"
  para o app reconhecer o posto.
- No navegador, se a alta precisão falhar, tenta a localização aproximada.

## O que mudou na v7.1

**Manutenção completa:** a lista passou de 8 para **34 itens**, agrupados em 8 categorias:
- **Motor:** óleo, filtros de óleo, ar e combustível, válvulas, bicos/carburador, cabo do acelerador, arrefecimento.
- **Transmissão:** relação, lubrificação e ajuste da corrente, embreagem, cabo de embreagem, correia CVT e roletes (scooter).
- **Freios:** pastilhas, fluido, lona/sapata, disco.
- **Rodas e pneus:** pneus, calibragem, rolamentos das rodas e da caixa de direção.
- **Suspensão:** óleo da bengala, retentores, amortecedor traseiro.
- **Elétrica:** bateria, vela, lâmpadas e setas.
- **Geral:** revisão, lubrificação de cabos, reaperto de parafusos.
- **Limpeza:** **lavagem** (lava-jato, a cada 15 dias) e polimento/cera.

Itens que não existem em toda moto (arrefecimento, correia CVT, roletes) começam **desativados** e podem ser
ligados em ✏️. Ao atualizar, os itens novos são **acrescentados** sem mexer nos itens, prazos e registros que você já tinha.

**🔔 Lembretes** (nova aba na barra inferior): mostra **quanto falta** para cada troca, em km e em dias,
com barra de progresso, % usado, data prevista e filtros (vencidos, próximos, em dia, sem registro).
Também lista documentos, multas e equipamentos a vencer. A aba mostra quantos itens estão vencidos.
A aba "Despesas" saiu da barra, mas continua no menu e no botão ➕.

**⛽ Postos:** no abastecimento, digite o nome do posto ou toque em 📍 para marcar pelo **GPS**.
Se você já está num posto salvo, ele é reconhecido sozinho, num raio de 300 m.
A tela de Postos mostra, por tipo de combustível:
- o **mais barato**, o que **rende mais** (km/L) e o de **menor custo por km**;
- o preço médio e o último preço de cada posto, além do rendimento medido de tanque cheio a tanque cheio;
- ordenação por preço, km/L, custo por km, visitas, nota ou **mais perto**;
- nota de 1 a 5 estrelas, observações e um botão que abre o posto no mapa.

**Botão ➕:** novo atalho **Lavagem**.

No Android, o app pede a permissão de **localização** só quando você usa o GPS pela primeira vez.

## O que mudou na v7.0

O app deixou de ser voltado a corridas de aplicativo (Uber, 99, iFood, mototáxi) e passou a ser
um controle de **manutenção e gastos da moto**.

**Removido:** corridas, comparativo de apps e taxas, calculadora de corrida, meta diária de faturamento,
mapa de calor, previsão de ganhos, ponto de equilíbrio, jornada/cronômetro, MEI/DAS, clientes particulares,
saúde/descanso, férias, mural de dicas e assistente.
Os dados dessas funções **não foram apagados**: ficam guardados à parte no aparelho
(`mg5_legacy_v6`), e os backups antigos continuam podendo ser restaurados.

**Painel**
- Cartão da moto (modelo, placa, ano) com o **odômetro** e o botão "Atualizar km".
- **Orçamento mensal** com barra de progresso, alerta de estouro e projeção do mês.
- Gasto total, **custo por km**, combustível, manutenção, documentos e outras despesas por período
  (Mês / 3 meses / Ano / Tudo), consumo médio e preço médio do litro.
- Gráfico dos últimos 6 meses com a linha do orçamento, próximas manutenções e últimos lançamentos.
- Alertas: manutenção vencida ou próxima, documentos e multas a vencer, equipamentos vencidos, orçamento estourado.

**Combustível**
- Tipo (comum, aditivada, etanol), posto (nome ou GPS) e "tanque cheio".
- **Consumo real** pelo método tanque cheio → tanque cheio, km/L de cada abastecimento e autonomia do tanque.
- Prévia do preço do litro comparado ao último; editar e excluir.

**Manutenção**
- 34 itens padrão por categoria (veja v7.1). Dá para criar, editar, desativar ou remover itens
  (prazo em km e/ou em dias).
- **Previsão da data** da próxima troca pela sua média de km por dia.
- Registro com oficina e observações; o custo médio acompanha o preço real; editar e excluir.

**Outros gastos**
- Despesas por categoria: peças, acessórios, seguro, financiamento, estacionamento, pedágio, lavagem e outros.
- Documentos (IPVA, licenciamento, seguro, CNH) e multas com pontos na CNH. Ao marcar como pago,
  o valor entra nos gastos do dia.
- Equipamentos (capacete, luvas, jaqueta...) com validade; o valor pago entra nos gastos.

**Ferramentas e relatórios**
- Calculadoras: **custo de uma viagem** (combustível + desgaste por km) e **etanol ou gasolina** (regra dos 70% ou por consumo).
- Reservas para juntar dinheiro (IPVA, pneus...) com quanto guardar por mês.
- Simulador "trocar de moto?" preenchido com seus dados reais.
- Resumo anual por mês e por categoria, histórico com busca e filtros, **CSV para Excel**
  e **relatório PDF** com todas as manutenções (útil para mostrar ao vender a moto).
- Checklist de inspeção antes de rodar, conquistas, backup (arquivo, compartilhar, automático).

**No app Android**
- **Lembretes com notificação** às 9h: 7 dias antes e no dia do vencimento de documentos e multas,
  da manutenção prevista e 15 dias antes de um equipamento vencer. São reagendados após reiniciar o celular.
  Podem ser desligados em Configurações.
- Atalhos no ícone (toque longo): Abastecer, Manutenção, Despesa.
- Backup em `Downloads/MotoGestao` ou compartilhado para Drive, WhatsApp, e-mail; PDF pela impressão do Android.
- Botão **voltar** fecha janelas/menu e volta ao Painel antes de sair.

## 🛠️ Estrutura

```
src/            Código-fonte do app web (styles.css, body.html, app.js, crypto.js, vendor/leaflet)
www/            App montado (index.html único) + manifest/service worker para PWA
android/        Projeto Android (WebView + ponte nativa e lembretes)
dist/           APK pronto para instalar
tests/          Testes automatizados (Playwright)
tools/          build_html.py (monta www/index.html) e geração dos ícones
build-apk.sh    Script de build do APK
```

Edite os arquivos em `src/` e rode `python3 tools/build_html.py` para gerar `www/index.html`.
O mesmo `www/index.html` roda no navegador (pode ser instalado como PWA) e dentro do app Android.

## 🔨 Gerar o APK

Requisitos: Python 3, JDK 17+, Android SDK com `platforms;android-35` e `build-tools;35.0.0`.

```bash
export ANDROID_HOME=/caminho/do/android-sdk
./build-apk.sh
```

### Assinatura

Para que novas versões **atualizem** o app instalado (sem desinstalar e perder dados), todas
precisam ser assinadas com a **mesma chave**. Crie `android/keystore.properties`
(não é enviado ao Git):

```properties
storeFile=keystore/motogestao-release.jks
storePassword=SUA_SENHA
keyAlias=motogestao
keyPassword=SUA_SENHA
```

Sem esse arquivo o build usa a chave de debug da máquina.

## ✅ Testes

```bash
cd www && python3 -m http.server 8765 &
node tests/e2e_web.js             # fluxo completo no navegador (fuso de São Paulo)
node tests/e2e_android_bridge.js  # ponte nativa simulada: arquivos, PDF, lembretes, GPS, viagens
node tests/e2e_rides.js           # gravação de viagem com GPS simulado e cálculos do percurso
```
