# 🏍️ MotoGestão PRO v6.0

App de gestão financeira para mototaxistas e entregadores de aplicativo (Uber Moto, 99Moto, iFood...).
Funciona 100% offline — os dados ficam somente no aparelho.

## 📲 Instalar no Android

1. Baixe **[`dist/MotoGestaoPRO-v6.0.apk`](dist/MotoGestaoPRO-v6.0.apk)** no celular.
2. Abra o arquivo. Se o Android pedir, permita **"Instalar apps desconhecidos"** para o navegador/gerenciador de arquivos.
3. Toque em **Instalar**. Requer Android 7.0 ou superior.

> Já usava a versão web (v5.2)? Os dados do navegador não passam automaticamente para o app.
> No navegador, vá em **💾 Backup → Download**, e no app use **💾 Backup → Importar**.

## 🆕 Novidades da v6.0

**Correções**
- Datas usavam o fuso UTC: corridas registradas após as 21h caíam no dia seguinte (afetava também Mapa de Calor, MEI e Resumo Anual).
- Login aceitava qualquer senha e guardava a senha em texto puro. Agora há contas locais com senha criptografada (SHA-256 + salt); senhas antigas são migradas automaticamente.
- Cronômetro: pausar/retomar perdia o tempo ao reabrir o app; "Encerrar" não parava o contador; ganhos da sessão contavam o dia inteiro.
- Salvar um documento escondia a lista de multas.
- Metas nunca avançavam (valor atual sempre zero).
- Água, pausas e checklist nunca zeravam por dia.
- Lucro anual era estimado como 70% da receita; agora usa taxas e custos reais.
- Tema noturno automático sobrescrevia a preferência do usuário.
- Textos digitados com `<` ou `"` quebravam a tela.

**Novos recursos**
- Dashboard com filtro (Hoje / 7 dias / Mês / Tudo), meta diária com barra de progresso, gráfico dos últimos 7 dias e central de **alertas** (manutenção vencida, documentos/multas/DAS a vencer, EPIs vencidos, limite do MEI, checklist do dia).
- **Editar e excluir** corridas, abastecimentos, manutenções, despesas, documentos, multas, clientes, EPIs, sessões e metas.
- Corridas com **hora**, prévia de lucro antes de salvar e lista das corridas de hoje.
- Calculadora diz se a corrida **vale a pena** (com base no seu R$/km mínimo) e registra a corrida com um toque.
- **Taxas dos apps configuráveis**; ranking de lucro por app.
- Combustível: histórico, **consumo real** (km/L) pelo odômetro, atualização automática do preço e do km atual.
- Manutenção mostra "faltam X km / Y dias"; marcar como feito pede o km.
- Metas com depósitos/retiradas e quanto guardar por dia até o prazo.
- MEI: barra de uso do limite anual, valor do DAS e limite configuráveis, virada de ano automática.
- Multas com pontos na CNH; despesas com totais do mês.
- Histórico com busca e filtros; **CSV para Excel** (ponto e vírgula, acentos corretos).
- Relatório PDF com resumo financeiro, taxas, lucro por app e despesas; atalhos de período.
- Clientes com botões de WhatsApp e ligação e total por cliente.
- Assistente analisa seus melhores horários, apps, meta, consumo e manutenções.
- Botão ➕ de registro rápido; perfil (alterar nome/senha); redefinição de senha.

**No app Android**
- Backup é salvo em `Downloads/MotoGestao` ou compartilhado direto para Drive, WhatsApp, e-mail...
- Backup automático diário (opcional).
- PDF pela impressão do Android ("Salvar como PDF").
- Tela fica ligada enquanto a jornada está em andamento.
- Botão **voltar** fecha janelas/menu e volta ao Dashboard antes de sair.
- Atalhos no ícone (toque longo): Nova corrida, Abastecer, Jornada.

## 🛠️ Estrutura

```
www/            App web (index.html único) + manifest/service worker para PWA
android/        Projeto Android (WebView + ponte nativa em MainActivity.java)
dist/           APK pronto para instalar
tests/          Testes automatizados (Playwright)
tools/          Geração dos ícones
build-apk.sh    Script de build do APK
```

O mesmo `www/index.html` roda no navegador (pode ser instalado como PWA) e dentro do app Android.

## 🔨 Gerar o APK

Requisitos: JDK 17+, Android SDK com `platforms;android-35` e `build-tools;35.0.0`.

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
node tests/e2e_web.js             # fluxo completo no navegador (fuso de São Paulo, 22h30)
node tests/e2e_android_bridge.js  # caminhos do app Android com ponte simulada
```
