# 🏍️ MotoGestão PRO v7.0

App para controlar a **manutenção e os gastos da sua moto**: combustível, revisões e trocas,
documentos e multas, peças, acessórios, seguro e muito mais.
Funciona 100% offline: os dados ficam somente no aparelho.

## 📲 Instalar no Android

1. Baixe **[`dist/MotoGestaoPRO-v7.0.apk`](dist/MotoGestaoPRO-v7.0.apk)** no celular.
2. Abra o arquivo. Se o Android pedir, permita **"Instalar apps desconhecidos"** para o navegador/gerenciador de arquivos.
3. Toque em **Instalar**. Requer Android 7.0 ou superior.

Quem já tem a v6.0 instalada pode instalar por cima: o app é atualizado e os dados são mantidos.

## 🆕 O que mudou na v7.0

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
- Tipo (comum, aditivada, etanol), posto e "tanque cheio".
- **Consumo real** pelo método tanque cheio → tanque cheio, km/L de cada abastecimento e autonomia do tanque.
- Prévia do preço do litro comparado ao último; editar e excluir.

**Manutenção**
- Itens padrão: troca de óleo, pneus, relação, freios, bateria, revisão geral, filtro de ar e vela.
  Dá para criar, editar ou remover itens (prazo em km e/ou em dias).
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
src/            Código-fonte do app web (styles.css, body.html, app.js, crypto.js)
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
node tests/e2e_android_bridge.js  # ponte nativa simulada: arquivos, PDF, lembretes
```
