# CAMADA DA PLATAFORMA DE GESTÃO

Versão 1.5, de 29/11/2026 (revista após a auditoria do site, `plataforma/AUDITORIA_SITE.md`, e os ajustes do diretor sobre a versão de teste: selo e botão da linha com largura enxuta, etiquetas centralizadas). Situação: **aprovada pelo diretor em 28/11/2026**. A escala de texto ainda precisa ser conferida em tela real.

Esta camada vale para a plataforma interna de gestão, desenvolvida pela VITTA. Ela acrescenta ao núcleo (`NUCLEO.md`) as regras de interface e nunca o contradiz. Os valores estão em `tokens.json` (seção `plataforma`) e em `tokens.css`.

| Origem | O que trouxe |
|---|---|
| `NUCLEO.md` | Cores, tipografia, forma, espaço, elementos da marca |
| `DEPURACAO_INSTAGRAM.md` e `CONCEITOS_MEMORISELY.md` | Regras de interface da pesquisa de referências (297 reels aplicáveis) |
| `BRIEFING_CLAUDE_CODE_PLATAFORMA_HSM.md` | Decisões de arquitetura e os 19 achados da auditoria do protótipo |
| `CLAUDE.md` | Decisões do diretor sobre botão, navegação, raio, caixa alta e fonte |

Onde a pesquisa de referências diverge de uma decisão do diretor, vale a decisão. Os dois casos principais: a pesquisa pede caixa de frase e hierarquia por negrito; a plataforma usa caixa alta nos rótulos e nenhum negrito.

---

## 1. PARA QUE SERVE A TELA

| Princípio | Na prática |
|---|---|
| A tela dirige a atenção para rito, processo e prazo | O prazo é o que mais chama atenção em qualquer lista |
| Menos cliques | Tarefa principal em 1 ou 2 cliques; a ação fica na própria linha |
| A tela se explica | Rótulo que se entende sozinho, mais a ajuda "?" |
| Resultado primeiro, caminho depois | O caso abre com situação e próxima ação; o histórico vem abaixo |
| O trabalho começa no topo | Nenhuma faixa com foto nas telas internas. O primeiro item de trabalho aparece sem rolar |
| Uma ação principal por tela | Em lugar fixo. O resto é secundário ou fica no menu "⋯" |
| Antes de desenhar, três perguntas | Por quê, para quem (cargo), como medir o sucesso |

---

## 2. FUNDAMENTOS

### 2.1 Escala de texto

HP Simplified Regular em tudo. O piso é 12 px.

| Papel | Tamanho/entrelinha | Caixa | Cor | Uso |
|---|---|---|---|---|
| Saudação | 28/36 | Maiúsculas e minúsculas | `cor-texto-titulo` | "Bom dia, [nome]" |
| Título de página | 24/28 | Alta | `cor-texto-titulo` | Nome da tela |
| Título de seção | 18/24 | Alta | `cor-texto-titulo` | Blocos da tela |
| Título de bloco | 14/20 | Alta | `cor-texto-titulo` | Cartão, grupo de campos |
| Corpo | 15/24 | Maiúsculas e minúsculas | `cor-texto` | Texto e título de linha |
| Leitura | 16/24 | Maiúsculas e minúsculas | `cor-texto` | Texto longo: POP, dossiê, ata |
| Legenda | 13/20 | Maiúsculas e minúsculas | `cor-texto-secundario` | Contexto, ajuda de campo |
| Rótulo | 12/16 | Alta | `cor-texto-titulo` | Campo, cabeçalho de tabela, selo |
| Botão | 14/20 | Alta | Conforme o botão | Botões e abas |
| Número de destaque | 32/36 |  | `cor-texto-titulo` | Indicador; a unidade vem ao lado em 15 px |

| Regra | Detalhe |
|---|---|
| Hierarquia sem negrito | Caixa alta separa rótulo de conteúdo; depois, tamanho e cor. Os níveis em caixa alta têm 24, 18, 14 e 12 px: sem negrito, o salto de tamanho precisa ser visível. Não existe caixa alta de 13 px |
| Texto secundário | Suavizar a cor, nunca reduzir abaixo de 12 px |
| Texto longo na lista | Até 2 linhas, depois "…". O texto completo fica no detalhe |
| Alinhamento | Sempre à esquerda. Números em coluna, à direita |
| Horário e data | 24 horas ("14:30"); data curta ("28/11") |
| Largura de leitura | Texto corrido com até 720 px de largura |

### 2.2 Alturas

| Elemento | Desktop | Celular |
|---|---|---|
| Botão | 40 px; 32 px dentro da linha de lista | 48 px, nunca abaixo de 44 px |
| Campo | 40 px | 48 px |
| Aba | 40 px | 44 px |
| Item do menu lateral | 40 px |  |
| Selo de situação | 32 px (a mesma do botão da linha) | 32 px |
| Etiqueta | 24 px | 24 px |
| Linha de lista | Mínimo de 56 px | Vira cartão |
| Barra inferior |  | 56 px, mais a área segura do aparelho |
| Qualquer alvo de toque |  | Mínimo de 44 × 44 px |

O raio segue a altura, conforme o núcleo: 12 px a partir de 32 px de altura, 8 px abaixo disso, 4 px abaixo de 24 px.

### 2.3 Grade e pontos de quebra

| Largura | Faixa | Colunas | Margem | Medianiz | Navegação |
|---|---|---|---|---|---|
| Celular | Até 489 px | 4 | 20 px | 16 px | Barra inferior |
| Tablet | 490 a 767 px | 8 | 24 px | 16 px | Barra inferior |
| Tablet largo | 768 a 1039 px | 8 | 24 px | 24 px | Menu lateral recolhido |
| Desktop | A partir de 1040 px | 12 | 32 px | 24 px | Menu lateral de 240 px |

A largura máxima do conteúdo é 1440 px. Desenha-se primeiro na menor tela. Toda tela é entregue nas três larguras: celular, tablet e desktop.

### 2.4 Superfície, borda e sombra

| Regra | Detalhe |
|---|---|
| Fundo da tela em `cor-fundo-tela`; conteúdo em `cor-superficie` | Um modo por tela: sem faixa escura decorativa |
| O espaço agrupa | Sem borda linha a linha e sem caixa dentro de caixa |
| Divisória | Só entre blocos de natureza diferente, em `cor-borda-sutil` |
| Sombra | Uma receita (`sombra-elevada`), em modal, menu suspenso, folha, aviso breve e nos cartões de número que ficam sobre a faixa do topo |
| Cartão | Contorno de 1 px em `cor-borda`, sem sombra e sem cabeçalho cinza |

### 2.5 Cor na plataforma

A paleta inteira vale também aqui (núcleo, seção 3.10). O que muda é o nível de atenção: nas telas de trabalho a cor fica nos níveis 1 e 2, para o prazo continuar sendo o que mais chama atenção.

| Onde | Como a cor entra |
|---|---|
| Estado | Vermelho, laranja, amarelo e verde, em selo e aviso, com texto |
| Identidade do módulo | Uma família por módulo, no tom suave: etiqueta do módulo na linha, ícone do menu, faixa fina no cabeçalho da tela. Usa dourado, coral, magenta, violeta, turquesa ou azul, nunca as quatro de estado |
| Gráficos | As seis cores de gráfico, em ordem fixa |
| Indicadores | Tendência com seta e texto, em verde ou laranja |
| Momentos de marca | Entrada, tela vazia e conclusão de rito podem usar a cor do módulo em bloco ou dominante, com a frase do propósito |
| Avatares | Neutros, para não disputar com a ação |

A proposta de cor por módulo está no núcleo, seção 3.10, e depende da confirmação do diretor.

### 2.6 Ícones

| Regra | Detalhe |
|---|---|
| Uma biblioteca de traço na interface | A indicada pela pesquisa é a Lucide; a mesma no desenho e no código |
| Tamanho | Igual à entrelinha do texto ao lado (20 px com texto 15/20 ou 14/20); 8 px até o texto |
| Ativo e inativo | Ativo preenchido ou na cor de ação; inativo em contorno |
| Ícone no botão | À esquerda para ação; à direita para "seguir" |
| Ícone sozinho | Nunca é a ação principal. Botão só com ícone tem dica com a descrição, após 500 ms |
| Braços e pictogramas do designer da marca | Identificam setor. Não substituem ícones de ação |

### 2.7 Movimento

| Regra | Valor |
|---|---|
| Toda animação tem função | Retorno, orientação ou continuidade. Enfeite não entra |
| Tempos | Hover 100 ms; menu 150 ms; transição de tela ou painel 200 ms; giro de carregamento 500 ms por volta, linear |
| Curva | `cubic-bezier(0.22, 1, 0.36, 1)`. Sem mola e sem recuo |
| O que se anima | Posição, escala e opacidade. Nunca altura |
| Volta | Toda transição tem caminho de volta; a saída é mais rápida que a entrada |
| Menos movimento | Respeitar a preferência do sistema do usuário |

---

## 3. ESTRUTURA DA TELA

### 3.1 Esqueleto

| Região | Desktop | Celular |
|---|---|---|
| Navegação | Menu lateral fixo de 240 px, em `cor-superficie-marca` | Barra inferior com 4 destinos do cargo e o item "Menu" |
| Faixa do topo | Azul, sem foto: título, frase de situação, frase do propósito e uma ação principal | A mesma, mais baixa |
| Conteúdo | Coluna com até 1440 px | Coluna única, rolável |

### 3.2 Menu lateral

| Parte | Regra |
|---|---|
| Topo | Logotipo do hospital (arcos e nome), sempre presente, todo branco sobre o azul-escuro do menu. Altura de 60 px (mínimo de 56). A ponta esquerda do arco fica na linha-guia do rótulo dos itens, a 24 px da borda |
| Meio | Módulos do cargo, em grupos de até 5 itens. O menu muda conforme o cargo |
| Rodapé | "Notificar incidente", Manual, perfil da pessoa e cargo ocupado |

Uma regra só de texto e de altura por nível (auditoria do site, 28/11/2026):

| Nível | Caixa | Texto | Altura | Raio |
|---|---|---|---|---|
| Item, grupo, "Notificar incidente", "Buscar" | Alta | 14/20; quebra em duas linhas se precisar, nunca é cortado | 40 px | 12 |
| Subitem, "em breve", Manual | Alta | 12/16 | 32 px | 12 |
| Título de seção | Alta | 12/16, em azul claro (`azul-300`) | 24 px | 8 |
| Contador |  | 12/16 | 24 px | 8 |

| Regra | Detalhe |
|---|---|
| Item ativo | Fundo branco (`cor-menu-ativo`) com texto em azul-escuro (`cor-menu-ativo-texto`). Decisão do diretor em 28/11/2026. Marcado no código com `aria-current` |
| Um só elemento branco por vez | O item ou o subitem da tela aberta. Nunca dois ao mesmo tempo |
| Grupo com a tela aberta dentro dele | Aberto: só o rótulo do grupo fica branco, e o subitem leva o fundo branco. Fechado: o grupo inteiro fica branco |
| Clique no grupo | Abre a lista e leva ao primeiro subitem. Um clique sempre muda a tela |
| Item ativo sempre à vista | O menu rola sozinho até o item da tela aberta. Nas duas pontas da área que rola, os itens somem aos poucos, em vez de aparecerem cortados ao meio |
| Ponteiro em cima | Fundo translúcido (`cor-menu-hover`); o item ativo não muda |
| Contador e "em breve" | Só preenchimento, sem contorno. O contador de atraso é vermelho |
| Foco no menu | Anel branco (`cor-foco-sobre-marca`): o anel azul não dá contraste sobre o azul-escuro |
| Rótulos | Pelo conteúdo: "Minhas pendências", não "Explorar" |
| Recolhido (tablet largo) | Só ícones, com dica do nome |

### 3.3 Barra inferior (celular)

| Regra | Detalhe |
|---|---|
| Destinos | Os 4 mais usados pelo cargo, mais "Menu", que abre a lista completa agrupada |
| Item | Ícone acima do rótulo em 12 px; ativo na cor de ação |
| Só navega | Nenhuma ação dentro dela e nada flutuando sobre ela (sem botão flutuante) |
| Largura | Ocupa a tela toda e respeita a área segura do aparelho |

### 3.4 Faixa do topo

Decisão do diretor em 28/11/2026, ao ver o site: a tela abre com uma faixa azul, como na versão anterior do protótipo, mas sem foto. Substitui a faixa com foto e o cabeçalho claro que chegou a ser testado.

| Parte | Regra |
|---|---|
| Fundo | Superfície de marca: azul-escuro com degradê discreto. Sem foto |
| Volta | Toda tela interna tem "‹ Nome da tela anterior" |
| Título | Em caixa alta, 24/28, branco. Diz o conteúdo, não a tarefa. Na tela inicial é a saudação, em maiúsculas e minúsculas |
| Frase de situação | Uma linha: a situação e o prazo mais antigo. "4 pendências; a mais antiga venceu há 2 dias." |
| Frase do propósito | Logo abaixo, em dourado, conforme o módulo (seção 5.7) |
| Ação principal | Uma só, à direita no desktop e em largura total no celular. Sobre a faixa, o botão principal é branco com texto em azul-escuro; o de apoio é branco translúcido |
| Caixa de apoio | Quando existe (a próxima reunião, na tela inicial), é branco translúcido com contorno claro, sobre o azul |
| Cartões de número | Ficam na passagem do azul para a parte clara, metade sobre cada um, com sombra leve. Até quatro. No celular, uma linha rolável |
| Altura | A faixa é baixa: 24 px de respiro em cima e 64 px embaixo (para os cartões entrarem). Sem cartões, 24 px embaixo |
| Meta | O primeiro item de trabalho aparece sem rolar, em 1440 × 900 |
| Topo estável | Dentro de um módulo, a faixa, os cartões de número e as abas ficam no mesmo lugar em todas as abas. Os cartões são do módulo, não da aba: aparecem em todas. A frase de situação reserva duas linhas. Só o conteúdo abaixo das abas muda |

### 3.5 Início por tipo de trabalho

O mesmo esqueleto serve aos três tipos. Bloco sem parametrização não aparece.

| Tipo | O que o Início mostra, nesta ordem |
|---|---|
| Liderança | Saudação e situação · o trabalho do próprio líder (ritos e pendências) · metas e indicadores do cargo (até 5) · exceções da equipe |
| Operador de fila | A fila é o Início (o faturista vê as contas paradas) |
| Membro de comissão | Agenda e itens da comissão |

O Início pertence ao **cargo**. A saudação usa o nome da pessoa em maiúsculas e minúsculas.

---

## 4. COMPONENTES

Cada componente tem uma ficha para a VITTA (seção 9). Abaixo, as regras de cada um.

### 4.1 Botão

| Variante | Aparência | Uso |
|---|---|---|
| Principal | Fundo `cor-acao`, texto branco | Um por tela |
| Secundário | Fundo `cor-superficie`, contorno e texto em `cor-acao` | Ações de apoio |
| Terciário | Só texto em `cor-acao` | Ações de menor peso; "Cancelar" |
| Destrutivo | Contorno e texto em `cor-critico-texto`; sólido em `cor-critico-solido` só no modal de confirmação | Excluir, desativar |

| Estado | Regra |
|---|---|
| Padrão | Conforme a variante |
| Ponteiro em cima | Fundo um degrau mais escuro (`cor-acao-hover`), em 100 ms. Nada se move |
| Foco | Anel de 2 px em `cor-foco`, afastado 2 px |
| Pressionado | `cor-acao-pressionado` |
| Desabilitado | Fundo `cor-acao-desabilitado`, texto `cor-texto-sobre-desabilitado` (contraste de 6,2); marcado no código (`aria-disabled`); não reage ao ponteiro |
| Carregando | Mantém as cores da variante, com giro e o texto do que acontece ("Excluindo…"); marcado com `aria-busy`; não aceita segundo clique. Não usa a aparência do desabilitado |

| Regra | Detalhe |
|---|---|
| Rótulo | Caixa alta, 14/20, até 3 palavras, verbo + substantivo: "Fechar caso", nunca "OK" ou "Enviar" sozinhos |
| Largura | Pelo conteúdo, com largura mínima; no celular, o principal ocupa a largura |
| Respiro lateral | 20 px (16 px no botão de 32 px) |
| Entre botões | 8 px |
| Ordem | Quando há "Cancelar", ele vem primeiro e a ação vem depois, no formulário e na confirmação |
| Principal na lista | Em tela de lista, a ação cheia fica só na linha vencida mais antiga; a ação do cabeçalho ("Criar pendência") e as das demais linhas são secundárias |
| Andamento | O botão mostra o próprio andamento: carregando e depois um visto. Sem modal de sucesso |
| Texto de apoio | Decisão importante leva uma linha ao lado: "Fica registrado no histórico e avisa o responsável" |

### 4.2 Campo de formulário

| Parte | Regra |
|---|---|
| Rótulo | Fixo, acima do campo, em caixa alta 12/16. O texto de exemplo nunca substitui o rótulo |
| Campo | 40 px (48 no celular), raio de 12 px, fundo `cor-superficie-rebaixada`, contorno `cor-borda-controle` |
| Texto de exemplo | Um exemplo direto ("204518"), em `cor-texto-secundario`. Sem "Ex.:" e sem "Digite aqui" |
| Ajuda | Abaixo, em legenda 13/20 |
| Estados | Inativo, ponteiro em cima, foco (anel), inválido (contorno e mensagem em crítico, com ícone), confirmado (visto), somente leitura (sem fundo) e desabilitado (cinza) |
| Número de identificação | O exemplo vai na linha de ajuda ("Seis algarismos, como 204518."), não dentro do campo, para não parecer valor digitado |

| Espaço | Valor |
|---|---|
| Rótulo → campo | 8 px |
| Campo → ajuda | 4 px |
| Campo → campo | 20 px |
| Entre grupos | 24 px |
| Título → legenda do formulário | 8 px |
| Último campo → botão | 24 px |

| Regra | Detalhe |
|---|---|
| De 2 a 7 opções | Opções visíveis, não lista suspensa |
| Múltipla escolha | Chips visíveis |
| Rótulo como pergunta | "Qual foi o desfecho?" |
| Agrupar por decisão | Não por tipo de campo |
| Formato fixo | O campo bloqueia o excesso e mostra contador (número de guia, matrícula) |
| Retorno ao vivo | Requisitos conferidos enquanto a pessoa digita |
| Categoria | Onde existe categoria, não se usa texto livre |

### 4.3 Selo de situação

Três componentes, no lugar de um "selo" para tudo: o **selo de situação** (prazo e situação do item), a **etiqueta** (tipo, papel, classificação) e a **gravidade** (4.4). Decisões do diretor em 28/11/2026: só preenchimento, em cor viva, sem contorno; todos do mesmo tamanho; a cor segue a gravidade do cenário.

| Regra | Detalhe |
|---|---|
| Forma | **32 px de altura** (`altura-selo`), raio de 12 px, texto em caixa alta 12/16, centralizado. A mesma altura e o mesmo canto do botão da linha |
| Largura enxuta | A do rótulo mais longo da tela, com 16 px de respiro de cada lado, arredondada para cima em múltiplo de 8; **mínimo de 96 px, máximo de 152 px** (`largura-selo-min`, `largura-selo`). Decisão do diretor em 29/11/2026: com 152 px fixos, um rótulo curto ("Hoje") ficava num bloco largo demais. É a mesma regra do botão: largura pelo conteúdo, com largura mínima |
| Todos iguais na tela | Todos os selos da mesma tela têm a mesma largura. Onde os blocos não podem ter o mesmo tamanho (etiquetas), ficam centralizados na coluna |
| Um por linha | É a âncora da linha, à esquerda. Uma linha não tem dois selos |
| Uma linha de texto | Rótulo com até 20 letras. O que passa disso é reescrito: "Prazo estourou há 4 dias" vira "Vencido há 4 dias"; "Aguardando assinatura" vira "Aguarda assinatura" |
| Altura única | A mesma altura em todo o site; a largura é única dentro de cada tela |
| Atributo não é selo | "Ativo", "Tem login", "Assinado" são texto simples. Marca-se só a exceção ("Sem login"), como etiqueta |
| Selo que diz o andamento | Quando o rótulo é o andamento ("Em andamento", "Pendente", "Em elaboração") e a linha tem prazo, a cor é a do prazo da linha: a mesma pendência tem a mesma cor no Início e na lista de Pendências |
| Prazo com dia da semana | "Vence seg, 30/11, 16:00" vira "Vence 30/11, 16:00"; com data próxima é amarelo, com data distante é azul |

A cor é a da gravidade do prazo. "Vence hoje" e "vence em 2 dias" não têm a mesma cor.

| Nível | Quando | Cor | Token | Texto sobre a cor |
|---|---|---|---|---|
| 5 | Vencido, atrasado | Vermelho `#D01D21` | `cor-critico-solido` | Branco (5,4) |
| 4 | Vence hoje | Laranja `#C25200` | `cor-alerta-solido` | Branco (4,7) |
| 3 | Vence em até 2 dias úteis; ou parado, aguardando alguém | Amarelo `#FAD02C` | `cor-atencao-solido` | `cinza-900` (11,7) |
| 2 | No prazo, em andamento, programado | Azul `#446FC0` | `cor-informacao-solido` | Branco (4,9) |
| 1 | Concluído, vigente, assinado | Verde `#22864A` | `cor-sucesso-solido` | Branco (4,6) |
| 0 | Sem prazo, rascunho, a iniciar | Cinza `#E3E6ED` | `cinza-200` | `cinza-800` (10,5) |

| Por quê | Detalhe |
|---|---|
| Laranja `#C25200` | O laranja de tom médio (`#ED7400`) não lê bem nem com texto escuro nem com branco: era o par mais fraco e a cor mais usada. O `#C25200` continua laranja, separa do vermelho e lê com branco |
| "No prazo" é azul | Numa lista em dia, o azul informa sem parecer alerta. Vermelho, laranja e amarelo ficam para o que pede ação |
| Um destaque por linha | Na linha, só o selo tem cor viva. O botão é de contorno (4.7) e a etiqueta é de tom claro (4.4) |

### 4.4 Etiqueta e gravidade

| Componente | Para quê | Forma |
|---|---|---|
| **Etiqueta** | Tipo ("Reclamação", "Reunião"), papel, frequência ("Semanal"), classificação ("Moderada", "Alta") | 24 px de altura, raio de 8 px, largura do texto, caixa alta 12/16, **tom claro** da família: fundo 100 e texto 800. Numa coluna de lista ou de tabela, a etiqueta fica **centralizada** (o cabeçalho da coluna também), porque as etiquetas não têm todas a mesma largura |
| **Gravidade em letra** (faixa do NSP) | Classificação ordenada do evento | Quadrado de 24 px, raio de 8 px, na escala de gravidade do núcleo: A `gravidade-5`, B `gravidade-4`, C laranja `#C25200` com branco, D `gravidade-2`, E `gravidade-1` |

A etiqueta de classificação usa o tom claro do estado correspondente (alta em vermelho claro, moderada em laranja claro, baixa em cinza). A cor cheia fica para o selo de situação e para a letra da faixa.

### 4.5 Aviso

Faixa com fundo, contorno e texto do estado (crítico, alerta, atenção, sucesso, informação), ícone à esquerda e raio de 12 px. Título e texto a 4 px um do outro. Diz o que houve e o que fazer.

### 4.6 Abas

| Regra | Detalhe |
|---|---|
| Função | Agrupar a lista: "Minhas · Do setor · Vencidas" |
| Forma | Rótulo em caixa alta 14/20; 40 px de altura (44 no celular); contador ao lado |
| Ativa | Texto em `cor-acao` e barra de 2 px embaixo, que desliza para a aba escolhida |
| Limite | Várias linhas de números ou filtros viram abas |

### 4.7 Linha de lista e cartão

| Parte | Regra |
|---|---|
| Âncora | Selo de situação à esquerda, com 32 px de altura e largura enxuta (4.3). Onde a linha começa por uma data (Reuniões), a caixa da data vem primeiro e o selo logo depois |
| Título | Corpo 15/24, em `cor-texto`, até 2 linhas |
| Contexto | Uma linha em legenda, com "·": "Ouvidoria · Emergência" |
| Responsável | Avatar de 24 a 32 px, com situação (férias, ausente) |
| Ação | Um verbo visível à direita e "⋯" com o resto. Botão de **contorno**, 32 px, raio de 12 px, texto em caixa alta 12/16. Na lista, todos os botões da tela têm a mesma largura: a do rótulo mais longo, com 16 px de respiro de cada lado, de 96 a 152 px (`largura-botao-linha`), como o selo. Na tabela, o botão tem a largura do texto |
| Ação cheia | Uma só por tela: na primeira linha vencida. Assim o olho vai ao selo e, depois, à ação mais urgente. Se a tela tem o painel "O que fazer agora", a ação cheia é a do painel e nenhuma linha repete |
| Segunda ação | Só texto, sem contorno ("Não realizada", "Recusar") |
| Avatar | Neutro (`cor-avatar-*`), para o azul ficar só na ação; nome do responsável na dica e no rótulo acessível |
| Título longo | Corta em duas linhas e mostra o texto inteiro ao passar o ponteiro |
| Separação | Sem divisória entre as linhas; o espaço separa |
| Ponteiro em cima | Fundo sutil em 100 ms |
| Selecionada | Fundo `cor-superficie-selecionada` |
| Celular | A linha vira cartão: 16 px de respiro, ação em largura total. Ação nunca fica só no ponteiro |

Cartão de navegação (indicador, módulo, atalho) é clicável por inteiro, sem botão "Ver", com rótulo acessível.

### 4.8 Tabela

| Regra | Detalhe |
|---|---|
| Cabeçalho | Caixa alta 12/16, em `cor-texto-titulo` |
| Números | À direita, com algarismos de largura fixa |
| Coluna de elementos | Quando toda célula de uma coluna tem só um elemento (selo, etiqueta, atributo, interruptor, letra da faixa, campo de número, ou selo com uma linha de apoio embaixo), a coluna fica **centralizada, com o cabeçalho junto**. Coluna de texto fica à esquerda; coluna de ação, à direita. Decisão do diretor em 29/11/2026: o cabeçalho à esquerda e o elemento no meio deixavam a coluna desalinhada |
| Divisória | Só a linha sob o cabeçalho. Sem divisória linha a linha; o ponteiro em cima destaca a linha |
| Celular | Cada linha vira um cartão: o nome da coluna à esquerda (caixa alta 12/16, em cinza) e o valor à direita; a ação em largura total, com 48 px. Tabela não rola de lado na tela inteira |
| Paginação | Só em filas longas; botões quadrados, de mesma largura e altura |

### 4.9 Opções de desfecho

Para a baixa de item e as exceções de ponto.

| Regra | Detalhe |
|---|---|
| Forma | Opções visíveis, cada uma com título e uma linha que explica o efeito |
| Título da opção | Em caixa alta ("ABONAR", "COMPENSAR"), 14/20, em `cor-texto-titulo`. Decisão do diretor em 28/11/2026 |
| Linha de explicação | Em maiúsculas e minúsculas, em legenda |
| Exemplo | "Compensar: o saldo entra no banco de horas" |
| Desfechos | Concretos, nunca "tratado". No ponto: abonar, compensar, descontar, orientar, solicitar advertência, dado incorreto |
| Texto | Obrigatório só onde tem valor de prova (no ponto: descontar e solicitar advertência); o campo aparece quando a opção é escolhida |
| Sem opção pré-marcada | Nenhum desfecho vem escolhido; o botão fica desabilitado, com a linha "Escolha um desfecho." |
| Contexto | Acima da pergunta, de quem e de que é o item: "[nome] · atraso de 2 h 10 em 24/11" |
| Prévia | Antes de confirmar, a tela mostra o efeito da escolha com os dados do caso, não a frase genérica da opção |

### 4.10 Painel "O que fazer agora"

Já existe no protótipo e passa a ser padrão em toda página de caso: uma ação principal, o prazo em destaque e as ações secundárias abaixo. Fica acima do histórico.

### 4.11 Ajuda "?"

| Regra | Detalhe |
|---|---|
| Abre por clique | Não por ponteiro em cima. Abre abaixo do cartão, sem cobrir o número que explica; fecha com Esc ou clique fora |
| Conteúdo | Três linhas: o que é, como é calculado, o que fazer |
| Origem do texto | Catálogo único |
| Onde começa | Nos cartões de indicador |
| Limite | O rótulo deve se explicar sozinho; a ajuda complementa |

### 4.12 Indicador

| Parte | Regra |
|---|---|
| Conteúdo | Rótulo, valor, ajuda e comparação: "18 dias, 5 acima da meta" |
| Valor | Número em 32/36, com a unidade ao lado em 15 px |
| Hierarquia | Um número principal por painel; os outros menores |
| Tendência | Em texto, com direção e juízo ("5 dias acima da meta"), seta e cor de sucesso ou de alerta. Não usa o selo de prazo nem o vermelho |
| Limite | Até 5 por cargo. Começar pelos que a plataforma gera sozinha: ritos cumpridos, entregas no prazo, exceções tratadas no prazo |
| Gráfico | Dentro de cartão, com eixos rotulados e período informado; cores do núcleo. No celular, vira valor simples |

### 4.13 Filtros e busca

| Regra | Detalhe |
|---|---|
| Busca | Uma só, no topo da lista, acima das abas |
| Filtros | Chips visíveis, e só aparecem acima de um número de itens |
| Agrupamento | Por abas, antes de filtros |
| Busca de comandos | Atalho de teclado que encontra telas, casos e ações, filtrados pelo cargo |

### 4.14 Modal, folha e confirmação

| Regra | Detalhe |
|---|---|
| Título | Verbo + substantivo: "Excluir ata?". Sem "Tem certeza?" |
| Texto | A consequência: "A ata será apagada e não poderá ser recuperada." |
| Ações | Duas, em ordem fixa: "Cancelar" e o verbo crítico |
| Alinhamento | Conteúdo e ações à esquerda; ícone de fechar |
| Celular | Sobe de baixo, como folha. Fecha ao tocar fora, exceto com dados digitados |
| Largura | 480 px no desktop |

### 4.15 Estados do sistema

Toda tela é entregue com todos eles.

| Estado | Regra |
|---|---|
| Vazio | Uma frase do que significa e a próxima ação |
| Carregando | Esqueleto das linhas ou dos cartões |
| Em processamento | Giro com o texto do que acontece: "Gerando relatório…". Com duração conhecida, progresso por etapas |
| Erro | Diz o que houve e como resolver, sem humor |
| Sucesso | Aviso breve: "Pendência baixada", "Link copiado" |
| Sem permissão | Diz por que a pessoa não vê e a quem pedir |
| Casos-limite | Texto longo, campo vazio, nome de setor comprido |
| Página não encontrada | Leva a algo útil: Minha vez e busca |

### 4.16 Outros

| Componente | Regra |
|---|---|
| Avatar | Um desenho só: redondo, neutro. Altura igual à soma das entrelinhas do texto ao lado (24 + 20 = 44 px com nome e cargo); 32 px na linha. Grupo de até 3, depois "+2" |
| Controles da barra de ferramentas | Filtro, busca, paginação e alternador de visão com 40 px de altura e raio de 12 px; 32 px quando ficam dentro da linha ou no paginador |
| Controle encaixado | Um grupo de botões dentro de uma caixa (abas do módulo, "Mês · Semana · Lista") tem 4 px de margem; a caixa recebe raio de 16 px e os botões de 12 px, para as curvas ficarem paralelas |
| Cartões de número | Quatro por linha, todos com a mesma altura (104 px): o rótulo reserva duas linhas. Ao trocar de aba no módulo, a faixa e os cartões não mudam de tamanho. No celular viram uma faixa que rola de lado, com o terceiro cartão aparecendo pela metade para mostrar que há mais |
| Linha de etapas | Mostra onde o caso está. Etapa feita em verde, etapa atual na cor de ação, as demais em cinza. No celular fica em uma linha só, que rola de lado dentro do cartão |
| Título que é conteúdo | Nome de pessoa, título de caso (texto digitado) e título de item ficam em maiúsculas e minúsculas, mesmo quando são o título da página |
| Aviso breve | Fixo no canto inferior direito (no celular, na largura da tela), com sombra elevada. Depois de uma baixa, traz "Desfazer" por 8 segundos. É anunciado a leitores de tela (`role="status"`) |
| Seletor de data | Campos "De" e "Até" visíveis; dias da semana com 1 letra; intervalo em tom claro; dias com vencimento marcados |

### 4.17 Calendário

| Parte | Regra |
|---|---|
| Grade | Uma grade única, com linhas finas (`cinza-200`) e contorno de raio 12. Não é um conjunto de caixas soltas |
| Dia da semana | Caixa alta 12/16, alinhado à esquerda, sobre `cinza-50` |
| Hoje | Fundo `azul-50` na célula e o número em caixa de 24 px na cor de ação, com texto branco |
| Fim de semana e dias de outro mês | Fundo `cinza-50`; o número do dia de outro mês em cinza claro |
| Evento | Até duas linhas, 12/16, raio de 8 px. A cor é a do papel de quem está vendo: conduz (`azul-100` com `azul-800`), participa (`cinza-100` com `cinza-900`), ata parada, a assinar ou a validar (amarelo claro), já aconteceu (sem fundo, texto secundário) |
| Legenda | Embaixo da grade, com os quatro papéis |
| Celular | Abre em "Lista". A grade do mês no celular mostra só a marca do evento |

---

## 5. PADRÕES DE PRODUTO

### 5.1 Lista com prazo

| Elemento | Regra |
|---|---|
| Ordem | Por prazo. Vencidos sempre no topo |
| Forma | Sempre lista, uma linha por item. Fila não é quadro de cartões lado a lado (decisão do diretor em 28/11/2026, sobre a fila da Ouvidoria). Vale para Ouvidoria, Rotinas, Validação de contas e Definições de processo |
| Grupo | Quando a fila tem grupos, cada grupo abre com um **cabeçalho de grupo**: barra na largura toda, 40 px, raio de 12 px, contador (24 px) antes do título em caixa alta 14/20; 32 px acima do grupo e 4 px até a primeira linha |
| Cor do grupo | É a da **etapa** do grupo, não a do prazo: aguarda começar em amarelo ("Aguardando validação", "Precisam de você"); em andamento em azul ("Com a área", "Próximas"); pronto para concluir em verde ("Aguardando o seu encerramento"); encerrado em cinza. Fundo no tom claro (100), título no tom escuro (800), contador na cor viva. Grupo que não é etapa (um setor) fica neutro. Decisão do diretor em 28/11/2026: cada etapa significa uma coisa e não pode ter a mesma cor |
| Filtros no celular | Ficam atrás de um botão "Filtros", para o primeiro caso aparecer logo |
| Topo | Título · frase de situação · uma ação principal · busca única · abas |
| Linha | Conforme 4.7 |
| Cor | Na linha, só o selo leva cor viva |
| Filtros | Conforme 4.13 |
| Carregamento e vazio | Conforme 4.15 |
| Teclado | Setas percorrem; Enter abre; foco visível |
| Endereço | Cada caso tem link próprio, para mandar na ata ou por mensagem |

### 5.2 Baixa com desfecho

Padrão único em todos os módulos. O item não some com um clique.

1. A pessoa escolhe o desfecho (4.9).
2. A tela mostra a prévia do efeito.
3. O botão vira "carregando" e depois um visto.
4. Aparece o aviso breve "Pendência baixada".
5. A linha sai da lista por continuidade.

### 5.3 Página de caso

| Parte | Regra |
|---|---|
| Topo | Cabeçalho compacto, linha de etapas, abas |
| Primeiro bloco | Painel "O que fazer agora" |
| Títulos | Descritivos: "Prazo e responsável", não "Informações" |
| Histórico | Abaixo da ação |
| Página longa | Introdução, "como usar" e sumário com links (dossiê, POP, relatório de comissão) |

### 5.4 Organograma e permissões

| Tela | Regra |
|---|---|
| Organograma | É a origem da configuração. Mudança mostra a prévia de impacto e a data de vigência antes de confirmar |
| Cargo | Acessos padrão por nível, em caixas de seleção |
| Pessoa | A ficha mostra só as exceções, com o motivo |
| Substituto | Do cargo, válido em todos os módulos |
| Módulo sigiloso | Canal de Conduta fora da herança hierárquica. Quem não é do comitê vê o estado "sem permissão", sem pista do conteúdo |
| Impedimento | Quem é parte do caso não o vê na própria fila |

### 5.5 Os três módulos sensíveis

| Módulo | Regra de cor e de tom |
|---|---|
| Núcleo de Segurança | Gravidade no selo de fundo cheio; situação da apuração nos estados; prazo no selo de prazo |
| Canal de Conduta | Visual sóbrio. Sem vermelho de alarme e sem selo de gravidade. A cor marca só a situação do relato: recebido (neutro), em apuração (informação), concluído (sucesso) |
| Análise de contas | Séries nas cores de gráfico. Glosa e diferença sempre com sinal e valor, não só com cor |

### 5.6 Telas públicas

Manifestação, Canal de Conduta, notificação de incidente e entrada da plataforma.

| Regra | Detalhe |
|---|---|
| Sem foto | Decisão do diretor em 28/11/2026 |
| Fundo | Superfície de marca do núcleo: azul-escuro com degradê discreto |
| Conteúdo | Logotipo todo branco no topo (64 px de altura, alinhado à esquerda com o texto), nome da tela, uma frase do propósito, uma linha de apoio e uma ação só. Sem navegação |
| Botão | Branco com texto em azul-escuro, 48 px de altura |
| Link do responsável sem login | Mostra o tempo restante em destaque |
| Aba do navegador | O nome do hospital e da tela, não "Hospital Reuniões" |

### 5.7 Propósito na plataforma

Situação: **aprovado pelo diretor em 28/11/2026**. As regras gerais estão no núcleo (seção 7.1).

| Onde entra | Como |
|---|---|
| Grafia | Maiúscula inicial, minúsculas e ponto final. É a única exceção à caixa alta |
| Faixa do topo de cada tela | A frase do módulo, em dourado, 18/24, abaixo da frase de situação e separada dela por 16 px, alinhada à esquerda com o título. É a assinatura da faixa: fica sempre no mesmo lugar, em todas as telas. Decisão do diretor em 28/11/2026 |
| Telas públicas | A frase do assunto, em destaque: Ouvidoria "Cuidar bem."; Canal de Conduta "Agir certo." |
| Entrada da plataforma | "Crescer juntos." |
| Estado vazio | Depois da frase funcional, a frase do módulo em uma linha: "Nenhuma pendência no setor." e, abaixo, "Cuidar bem." |
| Conclusão de um rito | Na confirmação de uma reunião encerrada ou de uma meta batida: "Crescer juntos." |
| Rodapé do menu lateral | Opcional: a frase do módulo aberto, em 12 px |

| Onde não entra | Por quê |
|---|---|
| Dentro de listas, formulários e páginas de caso | Disputa a atenção com o prazo |
| Caso do Canal de Conduta em apuração e evento grave do NSP | O tom ficaria fora de lugar |
| Mais de uma frase por tela | Uma por tela, a do módulo |

---

## 6. ACESSIBILIDADE

| Regra | Detalhe |
|---|---|
| Contraste | Só os pares aprovados do núcleo |
| Cor nunca sozinha | Todo estado com texto ou ícone |
| Toque | Mínimo de 44 × 44 px no celular |
| Teclado | Tudo se opera sem mouse; ordem de foco anotada na entrega; foco sempre visível |
| Pular para o conteúdo | Mantido do protótipo |
| Link | Sempre sublinhado |
| Caixa alta | Aplicada pelo estilo; o texto é gravado em maiúsculas e minúsculas, para leitores de tela |
| Cenários | Celular com uma mão no corredor; plantão noturno com pouca luz |

---

## 7. O QUE CADA ACHADO DA AUDITORIA VIRA

| Achado | Regra desta camada |
|---|---|
| 1 e 2: Início sem visão do cargo e igual para todos | 3.5, Início por tipo de trabalho |
| 3: indicadores medem o errado | 4.12, Indicador |
| 4 e 9: faixa com foto e quatro cartões | 3.4, Faixa do topo: sem foto e mais baixa; os quatro cartões foram mantidos, por decisão do diretor |
| 5 e 14: excesso de filtros | 4.13 e 4.6 |
| 6 e 16: vermelho para tudo | 4.3 (prazo), 4.4 (gravidade) e botão destrutivo em 4.1, três coisas separadas |
| 7: "Hospital Reuniões" | Rótulos pelo conteúdo; o nome do produto sai da aba do navegador das telas públicas |
| 8: rotina cumprida com um clique | 5.2, Baixa com desfecho |
| 10 e 11: tabelas e páginas estourando no celular | 4.8, 2.3 e linha de etapas em 4.16 |
| 12: alvos pequenos | 2.2, Alturas |
| 13: fila por etapa | 5.1, ordem por prazo |
| 15: ação repetida | Uma ação principal por tela, em lugar fixo |
| 17: ajuda inexistente | 4.11, Ajuda "?" |
| 18: texto abaixo de 12 px | 2.1, piso de 12 px |
| 19: "Central de Comando" | Renomear pelo conteúdo (seção 10) |

---

## 8. O QUE MANTER DO PROTÓTIPO

| Item | Onde |
|---|---|
| Frase de abertura com a situação e o prazo mais antigo | Todas as listas |
| Ação na própria linha | Início, NSP, Esteira |
| Tarefas principais em 1 ou 2 cliques | Início, NSP, Contas |
| Menu que muda conforme o perfil | Barra lateral |
| "Continue de onde parou" | Esteira das contas |
| Painel "O que fazer agora" | Páginas de caso |
| Páginas de caso sem faixa de foto | Ouvidoria, NSP, Comitê, Ata Guiada |
| Telas públicas com uma ação só | Manifestação, Canal de Conduta, incidente |

---

## 9. ENTREGA À VITTA

### 9.1 O que cada tela traz

| # | Item |
|---|---|
| 1 | Ficha da tela: por quê, para quem (cargo), como medir o sucesso |
| 2 | Todos os estados da seção 4.15 |
| 3 | As três larguras: celular (primeiro), tablet, desktop |
| 4 | Fluxo anotado, ordem de foco e movimento |
| 5 | Mensagens de erro escritas antes do desenvolvimento |
| 6 | Dados de exemplo realistas, de uma fonte única, sem dados reais de paciente |

### 9.2 Ficha de componente

Anatomia · propriedades · variantes · espaçamento · quando usar e quando não usar · faça e não faça · tabela de combinações · checagem de acessibilidade.

Nome do componente: base + finalidade + tamanho + estado (`Botao/Principal/M/Foco`), em português, com o nome de mercado ao lado.

### 9.3 Lista de revisão

| # | Conferir |
|---|---|
| 1 | Só tokens semânticos; nenhuma cor escrita direto no componente |
| 2 | Nenhum negrito; caixa alta pelo estilo |
| 3 | Raio conforme a altura (12, 8 ou 4 px); nenhuma ponta totalmente redonda |
| 4 | Os seis estados de cada botão; os cinco de cada campo |
| 5 | Espaços na base 4 |
| 6 | Texto com 12 px ou mais |
| 7 | Toque com 44 px ou mais no celular |
| 8 | Uma ação principal por tela |
| 9 | Vermelho só em vencido, erro e ação destrutiva |
| 10 | Primeiro item de trabalho visível sem rolar |
| 11 | Estado de cor sempre com texto |
| 12 | Contraste pela matriz do núcleo |
| 13 | Selo de situação e botão da mesma linha com a mesma altura (32 px) e o mesmo raio (12 px) |
| 14 | Um selo por linha; cor do selo pela gravidade do prazo; cor do cabeçalho de grupo pela etapa |
| 15 | Zero rolagem lateral em 390 px, em todas as telas |
| 16 | Item ativo do menu visível sem rolar; um só elemento branco no menu |
| 17 | Conferência em captura de tamanho real, em 1440 e em 390 px, antes de publicar. Miniatura não serve |

### 9.4 A camada de exemplo e o que ela ensina

O site de referência (`plataforma/`, publicado em https://plataforma-hsm-ds.vercel.app) é o protótipo da VITTA com duas peças por cima, sem alterar o código original:

| Arquivo | O que é |
|---|---|
| `design-system/tokens.css` e `tokens.json` | Fonte única de valores. Entram no topo da camada de estilo |
| `plataforma/hsm.css` | Camada de estilo: aplica o design system sobre o protótipo |
| `plataforma/site/hsm.js` (gerado por `construir.py`) | Camada de comportamento: dez regras de produto, cada uma comentada |
| `plataforma/AUDITORIA_SITE.md` | Os 25 achados e a proposta que deu origem à versão 1.4 |

Três cuidados técnicos, que causaram os defeitos da primeira versão do site:

| # | Cuidado | O que acontecia |
|---|---|---|
| 1 | Usar o seletor real do componente | A camada escrevia `.menu a` e o protótipo `.menu .nv-item`: a regra do protótipo vencia, e o menu ficou com quatro tamanhos de letra |
| 2 | Nenhum token com o nome de uma variável do protótipo | `--borda` era a espessura nos tokens e uma cor no protótipo: oito contornos sumiram. O token passou a `--espessura-borda` |
| 3 | Regras de celular no fim, e nenhuma regra de desktop depois delas | Uma grade de desktop escrita depois do bloco de celular fez duas telas rolarem de lado em 390 px |

O que a camada de comportamento faz hoje e deve passar para o código da plataforma:

| # | Regra | Como está no exemplo | Como deve ficar no produto |
|---|---|---|---|
| 1 | Cor do selo pela gravidade do prazo | Lida no texto do rótulo | Vem do dado: dias até o prazo e situação |
| 11 | Largura do selo e do botão da linha pelo rótulo mais longo da tela | Medida na tela, depois de a fonte carregar | Calculada pelo componente de lista, ou fixada por tela |
| 12 | Coluna de elementos centralizada, com o cabeçalho | Reconhecida pelo conteúdo das células | Propriedade da coluna na definição da tabela |
| 13 | Avatar redondo de 32 px na linha | Iniciais desenhadas na linha são trocadas na tela | Um componente de avatar |
| 2 | Rótulo do selo com até 20 letras | Reescrito na tela | Escrito curto na origem |
| 3 | Atributo como texto | Reconhecido pelo rótulo | Campo próprio, sem componente de selo |
| 4 | Ação cheia só na primeira linha vencida | Marcada na tela | Calculada na lista |
| 5 | Cor do cabeçalho de grupo pela etapa | Lida no título do grupo | Propriedade da etapa no fluxo |
| 6 | Fila em lista | Cartões reposicionados por estilo | Marcação de lista desde a origem |
| 7 | Tabela em cartão no celular | Nome da coluna copiado para cada célula | Componente de lista responsivo |
| 8 | Evento do calendário pela cor do papel | Lido na prévia do evento | Papel vem do dado |
| 9 | Filtros atrás de um botão no celular | Botão inserido na tela | Componente de filtros |
| 10 | Clique no grupo do menu leva ao primeiro subitem; item ativo sempre à vista | Acrescentado por cima | Comportamento do menu |

Erros do protótipo que a camada não corrige: em "Contas médicas, Validação" o menu marca "Operadoras"; em "Comitê, Casos" marca "Minha vez"; a visão "Semana" do calendário não tem horas; o Faturista e o Super admin veem os mesmos destinos com menus diferentes.

---

## 10. EM ABERTO

| Item | Situação | Recomendação |
|---|---|---|
| Vermelho como cor funcional (decisão em aberto 2 do briefing) | Resolvida pela paleta aprovada: prazo, gravidade e ação destrutiva são três coisas separadas |  |
| Caixa alta no produto (decisão em aberto 1) | Resolvida: caixa alta em rótulos curtos, com piso de 12 px |  |
| Foto nas telas públicas (decisão em aberto 3) | Resolvida em 28/11/2026: sem foto; superfície de marca com degradê discreto (5.6) |  |
| "Central de Comando" (decisão em aberto 4) | Resolvida em 28/11/2026: renomear pelo conteúdo; a visão do diretor é o painel de aderência por cargo | Nome sugerido: "Presença digital" (site, Instagram e avaliações). Falta o diretor confirmar o nome |
| Frases do propósito na plataforma | Resolvida em 28/11/2026: aprovada (seção 5.7) |  |
| Biblioteca de ícones | A confirmar com a VITTA | Lucide, se for compatível com o código deles |
| Organograma | Tabela a ser entregue pelo diretor | A camada já prevê as telas; o conteúdo depende da tabela |
| Escala de texto em tela real | Não testada | Conferir a HP Simplified em 12 e 13 px na página de referência, antes de fechar |
| Tema escuro | Fora do escopo agora | Os papéis de cor já permitem |
