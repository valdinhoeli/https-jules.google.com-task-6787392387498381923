# Relatório de testes — Eli Player 4K 1.13.1

Bateria completa antes da entrega, em emulador de celular (Android 7.0) e de Android TV (Android 7.0),
com servidor Xtream simulado (1000 canais, 1000 filmes, 1000 séries) e listas de teste.

| # | Teste | Resultado |
|---|---|---|
| 1 | **Android Lint** (análise estática) | 4 tipos de erro encontrados → **corrigidos** (0 erros) |
| 2 | **Testes automáticos** (49) | 49/49 passando (4 novos de robustez) |
| 3 | **Monkey no celular** (12 mil toques/teclas aleatórios, 4 sementes) | 0 travamentos do app, 0 "não responde" |
| 4 | **Monkey na TV** (4 mil teclas do controle) | 0 travamentos, 0 "não responde" |
| 5 | **Girar a tela** em todas as telas e com diálogos abertos | 0 travamentos; janelas "vazadas" encontradas → **corrigidas** |
| 6 | **App morto pelo sistema** (kill -9 em segundo plano) | volta sem travar (pede o perfil de novo) |
| 7 | **Pouca memória** (trim-memory) | sem travamento |
| 8 | **Servidor fora do ar** | mantém os dados salvos, sem travar |
| 9 | **Listas quebradas** (vazia, página HTML, malformada, 404, servidor inexistente) | sem travar; mensagens claras em português (**novo**) |
| 10 | **Fluxos completos** (início, ao vivo, guia, favoritos, busca, filmes, séries, KIDS, ESPORTES, NOVELAS, multi-tela, ajustes, perfis, sair) | todos funcionando |
| 11 | **Segurança** | só permissão de internet; backup desligado; nada de senha/usuário/servidor em texto puro no aparelho (arquivos cifrados "IPE1", ajustes "enc1:"); nada nos logs |
| 12 | **Desempenho** | ~35 MB de memória; abertura 4,6–8 s no emulador sem aceleração (aparelho real: bem menos) |
| 13 | **Atualizar por cima** (1.13.0 → 1.13.1) | listas, perfis e ajustes mantidos |

## Problemas encontrados e corrigidos nesta bateria
1. **Android 5.0/5.1:** 30 chamadas a `getColor()` (só existe no Android 6+) — telas de perfis, ajustes,
   velocidade e a tela inicial fechariam com erro em TV Box antiga. Trocadas por `ContextCompat`.
2. **Resposta vazia/cortada do painel Xtream** derrubava o catálogo inteiro (filmes e séries) —
   agora lê o que der e ignora o resto.
3. **Janelas de diálogo "vazadas"** ao girar a tela ou fechar com diálogo aberto (WindowLeaked) —
   todos os 22 diálogos agora fecham junto com a tela.
4. **Mensagens de erro em inglês** ("No route to host", "HTTP 404") — agora em português claro.

## Observações
- Um "não responde" apareceu só com dois emuladores e dois testes de estresse ao mesmo tempo (máquina
  sobrecarregada, carga 10); repetido sozinho com a mesma sequência: 0 ocorrências.
- Não havia imagem de Android 8+ no ambiente de testes; o código foi verificado pelo Lint para todas as
  versões de 5.0 a 15 (minSdk 21, targetSdk 35).
