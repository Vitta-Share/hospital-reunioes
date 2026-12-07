# NÚCLEO DA MARCA: HOSPITAL SÃO MATHEUS

Versão 1.9, de 28/11/2026 (sólido do alerta e da atenção revistos na auditoria do site). Situação: **paleta aprovada pelo diretor em 28/11/2026**.

Este documento reúne as regras que valem para tudo o que o hospital produz: plataforma de gestão, site, apresentações, redes sociais e peças gráficas. Cada saída tem uma camada própria, que acrescenta regras do seu meio e nunca contradiz o núcleo.

Os valores estão em `tokens.json` e `tokens.css`, na mesma pasta. Eles são a fonte única: para mudar um valor, muda-se lá.

---

## 1. COMO O SISTEMA SE ORGANIZA

| Camada | Arquivo | Conteúdo | Situação |
|---|---|---|---|
| Núcleo da marca | `NUCLEO.md` + `tokens.json` | Cores, tipografia, forma, espaço, elementos da marca, texto | Este documento |
| Plataforma de gestão | `PLATAFORMA.md` | Componentes, listas, estados, navegação, pontos de quebra | A escrever |
| Apresentações | `APRESENTACOES.md` | Formatos de slide, grade, gráficos, capa | A escrever |
| Redes sociais | `REDES_SOCIAIS.md` | Formatos, margens de segurança, uso de foto | A escrever |
| Peças gráficas | `PECAS_GRAFICAS.md` | Papelaria, placas, impressos | A escrever |
| Site público | `SITE.md` | Critérios do paciente, ainda não levantados | Por último |

**Origem das regras:** a marca vem do trabalho do designer da marca; as regras de interface vêm da pesquisa de referências (`DEPURACAO_INSTAGRAM.md`, `CONCEITOS_MEMORISELY.md`); as escolhas entre as duas são decisões do diretor (`CLAUDE.md`).

---

## 2. PRINCÍPIOS

| # | Princípio | Na prática |
|---|---|---|
| 1 | **Uma paleta só, usada com intenção** | A paleta inteira serve a todas as aplicações. Cada cor entra pelo tom da peça e pela atenção que ela precisa (seção 3.10). Nas telas de trabalho, vermelho, laranja, amarelo e verde significam estado. Nenhuma cor entra como enfeite |
| 2 | **A cor nunca informa sozinha** | Todo estado traz texto ou ícone junto. Vale para selo, aviso, gráfico e placa |
| 3 | **A base é neutra; a cor aparece onde há algo a dizer** | Nas telas de trabalho, branco e cinzas na maior parte da superfície. Nas peças de comunicação, a cor ganha espaço conforme o nível de atenção |
| 4 | **Uma só forma** | O mesmo canto em todos os elementos, com qualquer comprimento |
| 5 | **Uma só voz tipográfica** | HP Simplified Regular, sem negrito. A hierarquia vem da caixa alta, do tamanho e da cor |
| 6 | **Âncora à esquerda** | Ícone ou pictograma à esquerda, depois o rótulo. É o padrão das placas, das lixeiras e das regras de higiene |
| 7 | **O que já foi produzido não muda** | Arquivos FINAL, APROVADO e BASE da pasta da marca são intocáveis. Peça nova parte de cópia |

---

## 3. CORES

### 3.1 Cores da marca

| Nome | Valor | Uso |
|---|---|---|
| Azul-escuro (`marinho-900`) | `#252158` | Títulos, texto de destaque, superfícies de marca (menu, capa, faixa) |
| Azul (`azul-600`) | `#1E4694` | Ação principal, item ativo, link, estrutura |

São os valores exatos dos vetores do designer da marca. Substituem `#282760` e `#1E4394`.

**Para impressão**, o vetor do logotipo (`hsm_logo_principal_vetor.ai`) traz as cores em CMYK: azul-escuro C100 M98 Y27 K15 e azul C99 M81 Y4 K0. Falta o Pantone, a confirmar com o designer da marca.

Os arquivos do designer da marca trazem pequenas diferenças entre si na tela, porque vêm de conversões diferentes do CMYK: o PNG do logotipo usa `#2B2B6A` e `#154D9C`. O logotipo é aplicado como está no arquivo; os tokens da interface continuam em `#252158` e `#1E4694`.

### 3.2 Escalas

Cada família tem dez degraus, de 50 (mais claro) a 900 (mais escuro). O mesmo degrau tem o mesmo peso visual em todas as famílias, e a matiz é fixa dentro de cada uma.

| Degrau | Azul | Cinza | Vermelho | Laranja | Amarelo | Verde |
|---|---|---|---|---|---|---|
| 50 | `#F2F7FF` | `#F9FAFD` | `#FFF4F2` | `#FFF4EE` | `#FEF7DF` | `#F1F9F3` |
| 100 | `#E3EDFF` | `#F2F3F8` | `#FFE6E3` | `#FFE8DA` | `#FCECBC` | `#E1F2E4` |
| 200 | `#C8DCFE` | `#E3E6ED` | `#FFCDC6` | `#FFCFB3` | `#F9D86F` | `#C4E5CB` |
| 300 | `#A4C2F6` | `#D0D4DE` | `#FFA69B` | `#FFAA75` | `#E7BC00` | `#9BD0A8` |
| 400 | `#749BE3` | `#A6ABB7` | `#F6665C` | `#ED7400` | `#BB9700` | `#63AF79` |
| 500 | `#446FC0` | `#818694` | `#D01D21` | `#AF5400` | `#896E00` | `#22864A` |
| 600 | **`#1E4694`** | `#5D6373` | `#91000C` | `#763700` | `#5C4900` | `#005B2B` |
| 700 | `#12357A` | `#424757` | `#730007` | `#5E2A00` | `#483900` | `#004721` |
| 800 | `#0A2964` | `#2A3040` | `#5D0004` | `#4B2000` | `#392C00` | `#003918` |
| 900 | `#051D4F` | `#151A29` | `#470002` | `#391700` | `#2A2000` | `#002A10` |

Azul-escuro: `marinho-700` `#403D80`, `marinho-800` `#312D6C`, `marinho-900` **`#252158`**.

O cinza é levemente azulado, para conversar com a marca. As matizes de vermelho, amarelo e verde foram medidas nas placas de segurança do designer da marca; o laranja é novo e fica entre o amarelo e o vermelho.

### 3.3 Papéis: o que cada cor faz

Componentes e peças usam o **papel**, nunca o degrau. Assim um tema futuro (escuro, alto contraste) troca os valores sem refazer telas.

| Papel | Token | Valor |
|---|---|---|
| Fundo da tela | `cor-fundo-tela` | `cinza-50` |
| Superfície (cartão, painel, modal) | `cor-superficie` | branco |
| Superfície rebaixada (campo, apoio) | `cor-superficie-rebaixada` | `cinza-100` |
| Item selecionado | `cor-superficie-selecionada` | `azul-50` |
| Superfície de marca (menu, capa) | `cor-superficie-marca` | `marinho-900` |
| Título e subtítulo | `cor-texto-titulo` | `marinho-900` |
| Texto corrido | `cor-texto` | `cinza-900` |
| Texto secundário | `cor-texto-secundario` | `cinza-600` |
| Texto indisponível | `cor-texto-desabilitado` | `cinza-400` |
| Link (sempre sublinhado) | `cor-texto-link` | `azul-600` |
| Divisória | `cor-borda-sutil` | `cinza-200` |
| Contorno de cartão | `cor-borda` | `cinza-300` |
| Contorno de campo | `cor-borda-controle` | `cinza-500` |
| Anel de foco | `cor-foco` | `azul-500` |
| Ação principal | `cor-acao` | `azul-600` |
| Ação com ponteiro em cima | `cor-acao-hover` | `azul-700` |
| Ação pressionada | `cor-acao-pressionado` | `azul-800` |

### 3.4 Cores de estado

São cinco. Vêm da sinalização de segurança do hospital, que o funcionário já conhece no prédio.

| Estado | Família | Significa | Na sinalização do designer da marca |
|---|---|---|---|
| **Crítico** | Vermelho | Erro, vencido, perigo, ação destrutiva | PERIGO |
| **Alerta** | Laranja | Risco alto, vence hoje | (novo, intermediário) |
| **Atenção** | Amarelo | Cuidado, vence em breve, parado aguardando alguém | CUIDADO |
| **Sucesso** | Verde | Concluído, em dia, seguro | SEGURANÇA, SAÍDA |
| **Informação** | Azul | Aviso neutro, novidade | AVISO |

Cada estado tem os mesmos quatro tons:

| Tom | Degrau | Uso |
|---|---|---|
| Fundo | 100 | Fundo de aviso (faixa com texto) |
| Borda | 300 | Contorno de aviso |
| Texto | 800 | Texto e ícone sobre o fundo do estado ou sobre branco |
| Sólido | 500 (vermelho `#D01D21`, verde `#22864A`, azul `#446FC0`); laranja `#C25200` (`laranja-450`); amarelo `#FAD02C` (`amarelo-250`) | **Selo de situação**, faixa, contador, botão destrutivo. O selo tem só preenchimento, em cor viva, sem contorno (decisão do diretor em 28/11/2026) |

Sobre o sólido, o texto é branco no vermelho, no laranja, no verde e no azul, e `cinza-900` no amarelo.

**Dois degraus intermediários, só para o sólido de estado** (auditoria do site, 28/11/2026). O laranja de tom médio (`laranja-400`, `#ED7400`) passava na conta de contraste com texto escuro, mas era o par mais difícil de ler na tela, e com texto branco reprova (3,0). O sólido do alerta passou a `#C25200`, entre os degraus 400 e 500: continua laranja, separa do vermelho e lê com branco (4,7). O sólido da atenção passou a `#FAD02C`, entre os degraus 200 e 300, um amarelo mais limpo, com texto `cinza-900` (11,7). As escalas de 50 a 900 não mudam; `laranja-400` e `amarelo-300` continuam valendo como cores de expressão (3.10).

**A ordem da gravidade no selo de situação** é: vencido (crítico), vence hoje (alerta), vence em breve ou aguarda alguém (atenção), no prazo (informação), concluído (sucesso), sem prazo (cinza). O uso está em `PLATAFORMA.md`, 4.3.

O vermelho de tela (`#D01D21`) é um pouco mais escuro que o vermelho impresso das placas (≈ `#E82828`), para o texto branco passar no contraste. As placas produzidas não mudam.

**Cartões de alerta do paciente.** As seis peças produzidas (`12-alertas-paciente/`, na pasta da marca) usam um código de cor próprio, por tipo de alerta. Avaliação de 28/11/2026: a paleta não precisa mudar, porque todas as cores caem nas famílias que já existem.

| Alerta | Cor do cartão | Família na paleta |
|---|---|---|
| Alergia | Vermelho `#FE0500` | Vermelho |
| Precaução de contato | Laranja `#FF5800` | Laranja |
| Risco de queda | Amarelo-limão `#D7EC07` | Amarelo |
| Dieta zero | Verde-escuro `#135201` | Verde |
| Risco de broncoaspiração | Azul-marinho `#000292` | Azul |
| Centro cirúrgico | Azul vivo `#3547FF` | Azul |

Se um dia esses alertas aparecerem na plataforma, entram com pictograma e nome, nos tons de selo da família correspondente, e não com as cores cheias do cartão: elas são mais saturadas que a escala e três delas não dão contraste para texto branco (queda 1,3; precaução de contato 3,2; alergia 4,0; o mínimo é 4,5). Esse ponto de leitura fica anotado para quando os cartões forem revistos.

### 3.5 Escala de gravidade

Para classificações ordenadas, como a gravidade de um evento no Núcleo de Segurança do Paciente. Vai do mais claro ao mais escuro, então a ordem se lê também em preto e branco e por quem tem daltonismo.

| Grau | Fundo | Texto | Rótulo de exemplo |
|---|---|---|---|
| 1 | `cinza-200` | `cinza-800` | Sem dano |
| 2 | `amarelo-200` | `amarelo-900` | Leve |
| 3 | `laranja-300` | `laranja-900` | Moderado |
| 4 | `vermelho-500` | branco | Grave |
| 5 | `vermelho-800` | branco | Óbito |

Os rótulos são exemplos. A classificação oficial é a que o Núcleo de Segurança adota; a escala comporta de 3 a 5 graus.

### 3.6 Cores de gráfico

Seis cores, em ordem fixa, para identificar séries (operadoras, setores, tipos de conta).

| Ordem | Nome | Valor |
|---|---|---|
| 1 | Azul | `#446FC0` |
| 2 | Coral | `#DD6D45` |
| 3 | Turquesa | `#00999F` |
| 4 | Violeta | `#7444B4` |
| 5 | Ocre | `#BB881A` |
| 6 | Magenta | `#C74C8E` |

| Regra | Detalhe |
|---|---|
| Ordem fixa | A primeira série é sempre azul, a segunda coral, e assim por diante. A cor segue a série, não a posição no ranking |
| Limite de seis | A partir da sétima série, agrupar em "Outros" |
| Estado não é série | Vermelho, laranja, amarelo e verde de estado não entram como cor de série |
| Grandeza | Um só tom, do claro ao escuro: azul 200, 300, 400, 500, 600, 800 |
| Acima e abaixo de uma meta | Azul de um lado, laranja do outro, cinza no meio. Sempre com o sinal e o valor escritos |
| Legenda | Sempre presente com duas séries ou mais; texto na cor do texto, nunca na cor da série |

A ordem foi testada para os três tipos de daltonismo e para contraste com o fundo branco: todos os testes passaram.

### 3.7 Contraste

Só entram nos tokens os pares aprovados. A matriz completa, com 33 pares, está em `tokens.json` (`contraste-aprovado`). Todos passam.

| Par | Contraste | Mínimo |
|---|---|---|
| Texto sobre superfície | 17,3 | 4,5 |
| Título sobre superfície | 14,6 | 4,5 |
| Texto secundário sobre superfície | 6,0 | 4,5 |
| Texto secundário sobre superfície rebaixada | 5,4 | 4,5 |
| Branco sobre botão principal | 8,9 | 4,5 |
| Branco sobre superfície de marca | 14,6 | 4,5 |
| Contorno de campo sobre superfície | 3,6 | 3,0 |
| Texto de estado sobre o fundo do estado (pior caso) | 11,3 | 4,5 |
| Branco sobre verde sólido (o par mais justo) | 4,6 | 4,5 |

### 3.8 O que não fazer

| Não | Por quê |
|---|---|
| Vermelho em título ou enfeite nas telas de trabalho | Faz a tela parecer erro e gasta o sinal de perigo. Em peça de comunicação, o vermelho entra quando o tom é de urgência |
| Texto em `cinza-400` ou `cinza-500` | Não passa no contraste. O mais claro permitido para texto é `cinza-600` |
| Cor de estado sem texto | Quem tem daltonismo não distingue |
| Criar um tom fora da escala | Se faltar um tom, ele entra em `tokens.json` primeiro |
| Faixa escura decorativa em tela de trabalho | Um modo por tela. O azul-escuro é para o menu e para peças de marca |
| Foto de fundo em tela da plataforma, interna ou pública | Decisão do diretor em 28/11/2026. No lugar entra a superfície de marca |
| Degradê entre os dois azuis da marca, ou entre famílias | O único degradê permitido é o da superfície de marca (seção 3.9) |
| Trabalhar só com azul, ou só com azul e uma cor | A paleta é inteira; a escolha da cor segue o tom da peça (seção 3.10) |

### 3.9 Superfície de marca

É o fundo dos momentos de marca: telas públicas, entrada da plataforma, capas de apresentação e de documento.

| Regra | Valor |
|---|---|
| Fundo | Azul-escuro com degradê discreto dentro da própria família: de `marinho-900` (`#252158`) a `marinho-800` (`#312D6C`), a 160° (`degrade-marca`) |
| Texto | Branco para título e frase; `azul-200` para o texto de apoio |
| Botão | Fundo branco com texto em azul-escuro |
| Contraste | Medido no ponto mais claro do degradê: branco 12,2 e texto de apoio 8,8 |
| Onde entra na plataforma | Na faixa do topo de cada tela e nas telas públicas. O corpo da tela (listas, casos, formulários) continua claro |

### 3.10 A paleta em cada aplicação

Situação: **conceito confirmado pelo diretor em 28/11/2026**. A paleta aprovada é **uma só e inteira**, e serve a todas as aplicações (plataforma de gestão, site, apresentações, posts, vídeos curtos, vídeos institucionais, avisos e documentos). Nenhuma aplicação trabalha só com azul, nem só com azul e dourado. As cores entram conforme o tom da peça e a necessidade de chamar atenção.

**Os grupos da paleta**

| Grupo | Famílias | Papel |
|---|---|---|
| Marca | Azul-escuro e azul | Base e assinatura de toda peça |
| Neutros | Cinza e branco | Fundo e texto |
| Expressão | Dourado, coral, magenta, violeta, turquesa, verde, azul, vermelho, laranja e amarelo | Dão o tom e chamam atenção |

As famílias de expressão vêm da paleta aprovada: vermelho, laranja, amarelo, verde e azul são as escalas da seção 3.2; coral, turquesa, violeta e magenta são as cores de gráfico da seção 3.6, agora com escala completa; o dourado é o âmbar que já era usado nas apresentações (a cor de gráfico "ocre" é um tom dele). Nenhum valor aprovado mudou.

**Cinco tons por família** (tokens `cor-<família>-<tom>`)

| Tom | Degrau | Uso |
|---|---|---|
| Suave | 100 | Fundo claro de painel, etiqueta ou seção |
| Claro | 300 | Texto, número ou forma sobre o azul-escuro |
| Vivo | O valor aprovado | Forma, faixa, número grande, fundo cheio |
| Profundo | 600 | Fundo cheio com texto branco; texto colorido sobre branco |
| Texto | 800 | Texto sobre o tom suave |

Texto sobre o vivo: branco em violeta, verde, azul e vermelho; `cinza-900` em dourado, coral, turquesa, laranja e amarelo. No magenta, o branco só passa em texto grande (24 px ou mais); para texto corrido, usar o profundo.

**O tom de cada família**

| Família | Vivo | Diz |
|---|---|---|
| Dourado | `#E8A020` | Conquista, celebração, calor, energia |
| Coral | `#DD6D45` | Proximidade, acolhimento, infância, convite |
| Magenta | `#C74C8E` | Campanha, causa, celebração |
| Violeta | `#7444B4` | Ensino, pesquisa, inovação, tecnologia |
| Turquesa | `#00999F` | Saúde, bem-estar, cuidado, prevenção |
| Verde | `#22864A` | Segurança, resultado bom, vida saudável |
| Azul | `#446FC0` | Informação, confiança, institucional |
| Vermelho | `#D01D21` | Urgência, emergência, doação de sangue, proibição |
| Laranja | `#ED7400` | Alerta, chamada forte, movimento |
| Amarelo | `#E7BC00` | Atenção, cuidado, otimismo |

**Quanto de cor: quatro níveis de atenção**

| Nível | Nome | Como a cor aparece |
|---|---|---|
| 1 | Discreto | Marca e neutros; cor só em detalhe: ícone, filete, selo |
| 2 | Acento | Um elemento no tom vivo ou claro: número, palavra, forma |
| 3 | Bloco | Um painel, faixa ou seção na cor (suave ou viva) |
| 4 | Dominante | O fundo inteiro na cor (vivo ou profundo) |

**Por aplicação**

| Aplicação | Objetivo | Nível típico | Como a paleta entra |
|---|---|---|---|
| Plataforma: telas de trabalho | Cumprir tarefas, por horas | 1 a 2 | Estados nos selos; gráficos; cor de identidade de cada módulo em tom suave; avatares |
| Plataforma: entrada, vazio, conclusão de rito | Momento de marca | 2 a 4 | A cor do módulo ou do momento, com a frase do propósito |
| Site | Informar e trazer o paciente | 2 a 3 | Seções neutras alternadas com blocos de cor por área de cuidado; chamadas no tom vivo |
| Apresentações | Convencer, decidir, ensinar | 2 a 4 | Base em azul-escuro; destaque na cor do tom; abertura de seção em cor dominante |
| Posts e carrosséis | Parar o dedo no feed | 3 a 4 | Uma família por peça ou por série, escolhida pelo tom |
| Vídeos curtos | Atenção em segundos | 2 a 4 | Cartelas em cor dominante; palavra-chave da legenda em acento |
| Vídeos institucionais | Imagem e confiança | 1 a 2 | Marca na base; uma cor de acento por vídeo |
| Avisos | Ser visto e cumprido | 3 | A cor do tipo de aviso, como nas placas |
| Documentos formais | Leitura, arquivo, impressão | 1 | Marca e neutros; cor só na situação |
| Documentos institucionais | Imagem do hospital | 2 a 3 | Capa e aberturas de capítulo em cor |

**Regras de combinação**, tiradas da pesquisa de referências

| Regra | Detalhe |
|---|---|
| Cada cor com intenção | A cor é escolhida pelo tom da peça (tabela acima), nunca para enfeitar |
| Uma família de expressão por peça | Mais a marca e os neutros. A segunda cor, quando precisa, vem dos outros tons da mesma família (suave, claro, profundo) |
| Duas famílias na mesma peça | Só com motivo: categorias lado a lado, antes e depois, pediatria. No mesmo tom (as duas vivas, ou as duas suaves), porque o mesmo degrau tem o mesmo peso visual |
| A base domina | Neutros e marca ocupam a maior parte; a cor de expressão, a menor. Só o nível 4 inverte isso |
| Série mantém a cor | Uma campanha, um carrossel ou um módulo usa a mesma família do começo ao fim |
| Cor nunca sozinha | Toda informação dada por cor vem também em texto ou ícone |
| Só pares aprovados | Texto sobre cor segue a matriz de contraste de `tokens.json` |
| Sem degradê entre famílias | O único degradê é o do azul-escuro da superfície de marca |

**Estado e expressão**

Vermelho, laranja, amarelo e verde têm dois usos, e a forma separa um do outro.

| Onde | Regra |
|---|---|
| Telas de trabalho da plataforma | Essas quatro famílias significam estado (prazo, gravidade, erro, sucesso) e aparecem em selo e aviso, com texto. A identidade de módulo usa as outras: dourado, coral, magenta, violeta, turquesa e azul |
| Peças de comunicação | Qualquer família entra pelo tom: vermelho numa campanha de doação de sangue, verde numa peça de vida saudável. Quando a peça também mostra um estado (um indicador bom ou ruim), ele vem em selo, com texto |

**Cor de identidade por módulo da plataforma** (proposta, a confirmar com o diretor)

| Módulo | Família |
|---|---|
| Ouvidoria | Turquesa |
| Segurança do Paciente | Violeta |
| Análise de contas | Dourado |
| Reuniões e ritos | Coral |
| Pessoas e ponto | Magenta |
| Procedimentos e qualidade | Azul |
| Canal de Conduta | Neutro, por ser tema sensível |

---

## 4. TIPOGRAFIA## 4. TIPOGRAFIA

| Regra | Valor |
|---|---|
| Fonte | HP Simplified Regular é a fonte principal, sempre e em tudo: plataforma, apresentações, redes sociais, vídeo, avisos e documentos. Liberada para uso irrestrito, inclusive na web. Montserrat, Open Sans e Roboto, do manual anterior, deixam de ser usadas |
| Negrito | Não se usa, em nenhum lugar |
| Caixa alta | Títulos, subtítulos, botões, abas, cabeçalhos de tabela e selos |
| Maiúsculas e minúsculas | Texto corrido, textos longos, nomes próprios, a saudação ("Bom dia, [nome]") e tudo o que o usuário digita |
| Exceção à caixa alta | As três frases do propósito, sempre com maiúscula inicial, minúsculas e ponto final (seção 7.1) |
| Espaço entre letras na caixa alta | +5% (`0.05em`) |
| Altura da linha | 1,5 no texto corrido; 1,2 nos títulos |
| Algarismos | A fonte já tem algarismos de largura fixa (conferido no arquivo): as colunas de números alinham sem ajuste |
| Fonte de reserva | `'Segoe UI', 'Helvetica Neue', Arial, sans-serif`, só para quando a HP Simplified não carregar |

**Como criar hierarquia sem negrito:**

| Recurso | Uso |
|---|---|
| Caixa alta | Separa rótulo (título, botão) de conteúdo (texto, dado) |
| Tamanho | Entre dois níveis em caixa alta, a diferença de tamanho precisa ser visível à primeira vista |
| Cor | Título em azul-escuro, texto em `cinza-900`, apoio em `cinza-600` |
| Espaço | Mais espaço antes de um título do que depois dele |
| Item ativo | Marcado por cor e barra, não por peso |

**Na implementação:** a caixa alta é aplicada pelo estilo (`text-transform: uppercase`). O texto é gravado em maiúsculas e minúsculas, para leitores de tela, busca e cópia funcionarem. Rótulo de botão com até três palavras.

Os tamanhos de cada meio (tela, slide, post, impresso) ficam na camada correspondente.

---

## 5. FORMA

| Regra | Valor |
|---|---|
| Raio único | **12 px** em todos os elementos com 32 px de altura ou mais: botão, campo, aba, cartão, modal, imagem. Não muda com o comprimento |
| Encaixe | Quando um elemento fica dentro de outro com margem de até 8 px, o de fora recebe 12 px mais a margem, para as curvas correrem paralelas. É o caso do painel branco dentro do azul na assinatura de e-mail |
| Caixa de seleção e elementos com menos de 24 px | 4 px. Na caixa de seleção, também para não se confundir com o botão de opção, que é redondo |
| Nunca | Ponta totalmente redonda (pílula) em selo, botão ou campo |
| Elementos baixos | Com menos de 32 px de altura (selo, etiqueta), o raio é **8 px**. Assim o canto mantém o mesmo desenho dos elementos maiores, em vez de virar uma ponta redonda. Decisão do diretor em 28/11/2026, ao ver a paleta |
| Borda | 1 px. Divisória só entre blocos de natureza diferente; o espaço em branco agrupa |
| Sombra | Uma só receita, suave, apenas em superfície elevada (modal, menu suspenso). Peça de marca não usa sombra |
| Imagem | Sempre recortada na proporção, nunca esticada |

Em peças impressas e de outras escalas, o raio é proporcional: entre 15% e 30% da altura do elemento, igual em todos os elementos da mesma peça. É o que se mede nas placas (27 a 29% no painel da placa de porta) e na assinatura de e-mail (15 a 16%).

---

## 6. ESPAÇO

A base é 4 px. Todo espaço é um múltiplo dela.

| Token | Valor | Uso típico |
|---|---|---|
| `espaco-1` | 4 | Campo e texto de ajuda |
| `espaco-2` | 8 | Ícone e texto; rótulo e campo; botão e botão |
| `espaco-3` | 12 | Dentro de selos e controles |
| `espaco-4` | 16 | Respiro interno de cartão |
| `espaco-5` | 20 | Entre campos; margem lateral no celular |
| `espaco-6` | 24 | Entre grupos |
| `espaco-7` a `espaco-10` | 32, 40, 48, 64 | Entre seções |

---

## 7. ELEMENTOS DA MARCA

| Elemento | O que é | Regra de uso |
|---|---|---|
| **Logotipo** | Arcos + "Hospital São Matheus" | Obrigatório em toda peça e em toda tela: no topo do menu da plataforma, nas telas públicas, na capa de apresentações e documentos. Usar os arquivos da biblioteca (`01-logotipo/`, na pasta da marca, com vetor, PNG de fundo transparente e JPG), sem redesenhar |
| **Logotipo sobre o azul** | Todo branco | Sobre o azul-escuro ou o azul, o logotipo é aplicado todo branco, direto no fundo, sem painel (decisão do diretor em 28/11/2026). Sobre fundo claro, nas cores originais. Cópias de trabalho em `design-system/assets/` |
| **Tamanho mínimo do logotipo** | 56 px de altura em tela | Abaixo disso o nome fica com menos de 10 px e perde a leitura |
| **Alinhamento do logotipo** | Pela borda real do desenho | A ponta esquerda do arco fica na mesma linha-guia do texto abaixo dele (no menu, a do rótulo dos itens). Margem livre em volta de pelo menos um quarto da altura do logotipo, em múltiplos de 4 px. Nunca centralizado sobre conteúdo alinhado à esquerda |
| **Arco** | A forma do logotipo, usada como moldura de pictogramas e números | Assinatura discreta do sistema. Não vira enfeite repetido |
| **Braços** | Um símbolo geométrico para cada área física (Pediatria, Emergência, CTI etc.) | Identificam o **setor**. Módulos da plataforma (Ouvidoria, Contas) não são áreas físicas e não ganham braço sem novo desenho do designer da marca |
| **Linha com âncora** | Ícone à esquerda, separador, rótulo | Componente oficial: aparece nas lixeiras, nas regras de higiene e no aviso de temperatura |
| **Painel sobre moldura** | Superfície branca dentro de moldura azul, com o mesmo canto | Estrutura das placas e da assinatura de e-mail |
| **✓ e ✗** | Azul para o permitido, vermelho para o proibido | Sempre à esquerda, formando uma coluna legível |

### 7.1 Propósito

Situação: **aprovado pelo diretor em 28/11/2026** (ideia dele).

O propósito do hospital tem três frases: **Cuidar bem.** **Agir certo.** **Crescer juntos.**

| Regra | Detalhe |
|---|---|
| Uma frase por peça ou tela | Nunca as três juntas, exceto em peça institucional sobre o próprio propósito |
| A frase segue o assunto | A escolha é fixa por assunto (tabela abaixo), não sorteada |
| Onde aparece | Na superfície de marca: a faixa do topo de cada tela da plataforma, as telas públicas, capas e fechamentos. Uma por tela |
| Grafia | Maiúscula inicial, minúsculas e ponto final: "Cuidar bem.", "Agir certo.", "Crescer juntos." **É a única exceção à caixa alta dos títulos** (decisão do diretor em 28/11/2026). Vale mesmo quando a frase ocupa o lugar de um título |
| Forma | HP Simplified Regular, branco sobre a superfície de marca ou azul-escuro sobre branco |
| Texto de apoio | Uma linha que liga a frase à ação daquela tela |
| Não fazer | Usar como enfeite repetido em toda tela, nem ao lado de conteúdo sensível (relato de conduta em apuração, evento grave) |

| Frase | Assuntos |
|---|---|
| Cuidar bem. | Ouvidoria, Segurança do Paciente, procedimentos assistenciais |
| Agir certo. | Canal de Conduta, análise de contas, ponto, assinatura de atas, permissões |
| Crescer juntos. | Ritos e reuniões, metas e indicadores, equipe, desenvolvimento de lideranças, entrada da plataforma |

A pedir ao designer da marca: se existe desenho oficial das três frases (lettering, símbolo). Até lá, valem em texto.

**Ícones:** os pictogramas e braços do designer da marca pertencem à identidade (placas, peças, identificação de setor). Na interface entra uma única biblioteca de ícones de traço, a mesma no desenho e no código (a pesquisa de referências indica a Lucide). Ícone sozinho nunca é a ação principal: a ação principal tem rótulo.

---

## 8. TEXTO

| Regra | Exemplo |
|---|---|
| Verbo + substantivo no botão; dizer o que acontece | "Fechar caso", não "Submeter" |
| Rótulo específico do contexto | "E-mail do hospital", não "E-mail" |
| Opção de decisão com uma linha que explica o efeito | "Compensar: o saldo entra no banco de horas" |
| Mensagem de erro diz o que houve e como resolver | Escritas antes do desenvolvimento |
| Carregamento diz o que está acontecendo | "Gerando relatório…" |
| Termo fixo | "Parecer jurídico", sem nome de quem o emitiu |

---

## 9. O QUE AINDA FALTA NO NÚCLEO

| Item | Depende de |
|---|---|
| Braços em vetor; Pantone das duas cores (o CMYK já está no vetor do logotipo); versão oficial do logotipo em branco, se existir | Designer da marca |
| Equivalência de impressão para as cores de estado e de gráfico | Designer da marca, depois da aprovação |
| Tema escuro | Não previsto agora; os papéis da seção 3.3 já permitem |
| Decisões de produto em aberto: foto nas telas públicas, Central de Comando | O diretor, na camada da plataforma |
