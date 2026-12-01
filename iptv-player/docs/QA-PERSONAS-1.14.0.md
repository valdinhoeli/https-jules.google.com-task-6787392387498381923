# Relatório de QA com personas — Eli Player 4K 1.14.0

Cinco agentes de teste, cada um com uma persona, escreveram e executaram casos de teste (incluindo
matrizes de combinações) e relataram os defeitos. Todos os defeitos confirmados foram corrigidos e
retestados. Relatórios completos de cada persona: [`qa/relatorios/`](../qa/relatorios/).

| Persona | Foco | Como testou | Casos | Defeitos |
|---|---|---|---|---|
| **Marcos**, técnico de listas IPTV | M3U, Xtream, XMLTV, classificação filme/série/canal, esportes, classificação etária | 37 testes JVM (~1.130 combinações) | 37 | 12 |
| **Dra. Helena**, mãe e auditora de segurança infantil | Controle dos pais, perfis, KIDS, todos os caminhos que abrem conteúdo | 17 testes JVM com matriz de **69.120 combinações** + auditoria de 19 caminhos | 36 | 11 (4 críticos) |
| **Rafael**, pentester e dev Android sênior | Segurança, travamentos, vazamentos, entradas maliciosas | 26 testes JVM de fuzz (milhares de entradas) + revisão + lint | 49 | 16 |
| **Dona Maria**, 68 anos, celular | Uso comum: toques errados, voltar, girar, senha errada, interrupções, listas, perfis | Emulador de celular | 87 | 16 |
| **Seu João**, TV box com controle remoto | Foco em todas as telas × todas as direções, voltar, listas longas | Emulador de Android TV | 100 | 13 |
| **Total** | | | **309** | **68** |

## Resultado final (1.14.0)
- **129 testes automáticos, 0 falhas** (49 originais + 80 escritos pelas personas).
- A matriz de 69.120 combinações do controle dos pais bate **100%** com as regras de negócio
  (nada liberado indevidamente, nada bloqueado a mais).
- Lint: 0 erros. Estresse aleatório: celular 1.500 eventos e TV 1.200 teclas, **0 travamentos**.
- **64 de 68 defeitos corrigidos**; 3 riscos aceitos por decisão de produto e 1 sem causa confirmada (abaixo).

## Principais correções
**Controle dos pais (críticos):** adulto também pelo nome ("Brasileirinhas XXX") e por grupos "Hot/Privê";
classificação escrita no nome ("[18]") vale em listas, KIDS e player; o player confere cada canal ao vivo
na hora do play (fila de outro perfil, evento esportivo e fim dos 30 min não liberam nada; CH+/CH− pula
os bloqueados); KIDS sem saída para o YouTube e sem multi-tela; perfis ilegíveis com KIDS em uso
continuam restritos; telas recriadas pelo sistema pedem a senha do perfil.

**Listas:** "John Wick: Capítulo 4" fica em Filmes; atributos com aspas simples/sem aspas; `#EXTINF` sem
URL não contamina o próximo; URL relativa; guia tolerante a `&nbsp;` e sem `stop`; datas impossíveis
recusadas; "Aquecimento: A x B" e "Corrida Maluca" não são eventos; "TV-MA"/"Rated R" reconhecidos.

**Segurança/robustez:** JSON Xtream aninhado não derruba o app; regex lineares e limites de tamanho
(lista de 50 MB numa linha não estoura a memória); usuário/senha com `#`, `?`, `/` funcionam em
filmes/episódios; cabeçalhos e User-Agent saneados; Keystore com defeito não fecha o app.

**Celular:** PIN não bloqueia 15 min por um engano isolado; erro do player sem inglês técnico; lista com
erro avisa na tela inicial; girar não perde o que foi digitado; busca diz "Buscar filme/série"; avatar
com emoji; nome do perfil com contador; data do guia legível.

**TV (controle):** multi-tela alcançável; aba Guia não abre sozinha; listas vazias não "somem" com o foco;
fim das fileiras não foge para os grupos; voltar dos detalhes devolve o foco ao pôster; favoritar
(OK segurado) mantém o foco e não abre o canal; ◀ volta ao grupo selecionado; temporadas sem pular para
"Minha lista"; foco bem visível; mais margem da área segura da TV.

## Não corrigido (com motivo)
| Item | Motivo |
|---|---|
| Código de recuperação do PIN (8888) | Decisão do produto. Agora respeita o bloqueio por tentativas e saiu da documentação. |
| Redirecionamento https → http | Muitos servidores IPTV redirecionam para servidores de vídeo http; bloquear quebraria a reprodução. |
| Android 5.x sem Keystore AES | Limite do sistema: nessas versões a cifra só ofusca. |
| Bloqueio do PIN após reiniciar + mudar o relógio | Sem servidor não há relógio confiável depois de reiniciar o aparelho. |
| Celular fica deitado após o player com giro automático desligado (Android 7) | Causa não confirmada; o app não grava a rotação. Conferir em aparelho real. |
| Alguns itens de foco (rodapé ▲ volta a outro pôster; bordas em telas raras) | Baixa gravidade; parcialmente melhorado. |

## Limites do ambiente de teste
- Emuladores Android 7.0 sem aceleração: a rede do emulador do celular caiu 3 vezes com vídeo contínuo
  (problema do emulador) e o decodificador de vídeo da TV falhou depois de um reinício (sem vídeo na TV).
- Um "não responde" apareceu só na multi-tela (4 vídeos decodificados por software) com a máquina em
  carga 10,8; o mesmo ocorria na 1.13.1. Em aparelho real o vídeo é decodificado por hardware.
