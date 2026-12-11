---
status: accepted
amends: 0098, 0104, 0033
---

# Organograma de postos sobre a taxonomia de Setores

Decisão do diretor (06/12/2026, comentário no PRD #1910) e do Pedro (09/12/2026, grill técnico em lote, todas as recomendações aceitas). O PRD #1910 tinha suposto um Líder por pessoa (`participantes.lider_id`). O organograma que o diretor mandou (#2225) é uma árvore de 54 unidades com um ou mais líderes cada: sete unidades têm mais de um líder, quatro pessoas lideram mais de uma unidade e 92 pessoas têm uma dupla como chefe. O chefe de cada pessoa é sempre o líder da unidade dela. O desenho de pessoa a pessoa não cabe nisso, e o diretor pediu que a árvore seja a lista de Setores que o app já usa, sem um segundo cadastro de áreas.

## Decisões

1. **A árvore mora em `setores`.** O Setor ganha `responde_a_id` (o Setor de cima) e `visao_liberada`, e uma tabela nova `setor_lideres` liga cada Setor aos seus Líderes do Setor. A pessoa continua com o Setor dela em `participantes.setor_id`. Um Setor está no Organograma quando tem Setor de cima ou Setor abaixo; o Setor solto (o do Núcleo, os criados para a Ouvidoria) fica fora e não dá visão a ninguém.
2. **Lotação e liderança não dependem uma da outra.** Quem lidera um Setor com visão liberada vê a Equipe: as pessoas lotadas nele e em todos os Setores abaixo, sem a própria pessoa. Quem lidera vários Setores vê a soma. Ser lotado num Setor não dá visão; a pessoa é vista pelos Líderes do Setor dela e pelos de cima. Num Setor com vários Líderes, cada um vê o Setor inteiro, o outro Líder incluído se estiver lotado ali.
3. **Visão liberada por Setor.** O nome da unidade não diz o nível (a Farmácia responde direto à Diretoria Médica, ao lado da Gerência de Enfermagem), então a liberação não é por nível. Os Líderes de um Setor sem visão liberada não ganham visão, mas continuam vistos por quem está acima. A aba tem o atalho "liberar esta e as de baixo". Na largada, a importação vem marcada nos Setores cujo nome começa com Presidência, Diretoria ou Gerência, e o diretor confere antes de gravar.
4. **O que segue a hierarquia.** Pendência e Rotina seguem o Setor atual do responsável ou do co-responsável. A Definição de processo segue o Setor da Reunião, e a Reunião antiga sem Setor fica fora. O painel de Reuniões, Quem responde a você e o Conector seguem a mesma regra. A Ata e a gravação seguem só com quem participou. O cadastro de quem responde por setor na Ouvidoria continua separado.
5. **O Líder acompanha.** Ele lê e comenta a Pendência e vê a Rotina com as Verificações. Concluir, repactuar, cancelar, reabrir, marcar, revisar, encerrar e tirar da lista continuam com o vínculo (responsável e Facilitador). Ninguém perde a visão que tem hoje. Supervisor e líder de turno não ganham visão: quando precisarem, o diretor os inclui como mais um Líder do Setor. Em férias ou afastamento, nada é automático.
6. **Marca do hospital inteiro.** `participantes.ve_hospital_inteiro` fica como exceção, sem ninguém marcado, mexida só na aba Organograma. O sigilo do Núcleo (ADR 0095) vale para todos, para a marca e para o topo da árvore.
7. **A Equipe é calculada em Python, e o filtro é por Setor.** Uma função pura lê a árvore inteira numa consulta e devolve os Setores sob a pessoa, com guarda contra círculo. As listas filtram por esses Setores, nunca por lista de pessoas: a Equipe do topo tem perto de 500 pessoas e estouraria a URL do PostgREST. Para isso o banco ganha uma view, só para o service role, com o Setor atual do responsável e do co-responsável.
8. **Quem mantém.** O Super admin mantém o Organograma na aba Organograma: criar, renomear, mover e desativar Setor (sem apagar), incluir e tirar Líder, a marca, a visão liberada, "Ver como" (um resumo do que a pessoa enxerga, sem entrar no app como ela), importar a planilha com prévia e exportar. Mover recusa círculo; desativar recusa Setor com Setor ativo abaixo ou pessoa lotada; renomear atualiza as cópias em texto que casam pelo nome.
9. **O DP/RH preenche só o Setor.** `participantes.perfil_cadastro = 'dp_rh'` dá a lista de pessoas (nome, cargo, Setor) e uma rota que troca só o Setor, sem ver a árvore. A própria pessoa deixa de trocar o próprio Setor, porque isso a tiraria da vista do Líder dela. Toda troca de Setor atualiza `setor_id`.
10. **Registro de mudanças.** `organograma_registro` guarda, só por inclusão, quem mudou o quê, quando, antes e depois: aba, importação e troca de Setor pelo DP/RH. Aparece só na aba.
11. **Importação sem renomear.** A importação casa cada unidade com um Setor existente pelo nome sem acento e sem diferença de maiúscula; sem casamento, sugere os parecidos e quem importa escolhe casar ou criar. O Setor casado mantém o id e o nome do app, para Reuniões, Ouvidoria, Núcleo e pontos de escuta continuarem ligados. Setor do app fora da planilha continua ativo, fora da árvore. Pessoa casada recebe o Setor da planilha; a que não casa é listada e ignorada. Líder sem cadastro deixa a unidade sem esse Líder, com aviso; a importação não cria pessoa. O arquivo é lido em memória e não fica guardado.
12. **Minha equipe.** Quem lidera Setor com visão liberada vê, numa tela só de leitura, os Setores abaixo dele, os Líderes de cada um e as pessoas, com nome e cargo. Nada acima nem ao lado. A tela mostra o cargo, nunca o `role`.

## Emendas

- **ADR 0098, decisão 7.** Além do vínculo, a Equipe vê as Pendências pela regra da decisão 4 desta ADR, só para ler e comentar.
- **ADR 0104, decisão 9.** Quem responde a você lista a união da Equipe com os responsáveis das Reuniões que a pessoa conduziu, cada pessoa uma vez. Quem tem a marca vê todas as pessoas com item.
- **ADR 0033.** O `role` continua escondido. A emenda é que a Minha equipe mostra ao Líder quem lidera cada Setor abaixo dele; o diretor decidiu sabendo que a tela revela quem lidera. A faixa hierárquica, que é o risco da ADR 0033, não aparece.
- **Definições de processo.** A regra "até o organograma" (só o Facilitador vê os Setores em que conduz Reunião) ganha a Equipe: o Líder vê as Definições dos Setores sob ele.

## Rejeitado

- **`lider_id` por pessoa**, o desenho original do PRD. Não representa a unidade com dois líderes nem quem lidera duas.
- **Cadastro de unidades separado dos Setores.** Seriam duas listas de áreas para manter em par.
- **Liberação por nível da árvore.** A profundidade não bate com o nome do cargo.
- **Função recursiva no banco.** A árvore cabe numa consulta e a função pura em Python é testável pela borda.
- **Filtro por lista de pessoas.** Estoura a URL com a Equipe do topo.
- **Importação que renomeia.** Os responsáveis da Ouvidoria e os pontos de escuta guardam o nome em texto e quebrariam em silêncio.
- **"Ver como" entrando no app como a pessoa.** Abre uma porta de personificação sem necessidade.
- **DP/RH como Super admin.** Daria a árvore inteira e as ações de bypass para quem só precisa preencher um campo.
