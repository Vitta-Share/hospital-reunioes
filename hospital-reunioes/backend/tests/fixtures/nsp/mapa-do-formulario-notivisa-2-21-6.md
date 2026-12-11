## Mapa do formulário do Núcleo no Notivisa 2.21.6

Recuperado da sessão de 03/12/2026 em que lemos a tela, na conta do Núcleo, mudando cada campo sem salvar nem enviar. O texto abaixo é o da tela, copiado como veio (inclusive maiúsculas, barras e a marca "(Never event)").

**Como ler:**
- Os 22 tipos estão na ordem da lista da tela. Em cada tipo, o nome do campo em negrito e as opções embaixo.
- `↳` é a sublista que só abre quando a opção de cima é escolhida (eletricidade, mecanismo térmico, falha anestésica).
- **[NE]** marca as opções never event. São 30 ao todo. A marca já vem escrita no texto da opção.
- Só dois campos mudam a tela: o tipo de incidente (abre as sublistas) e o serviço de saúde (abre a unidade). Nas sublistas, só "Queda envolvendo / local do incidente" aceita mais de uma marcação.
- Não existe tipo para medicamento, sangue, hemocomponente ou produto: esses vão para o VigiMed e para o Notivisa 1.0 (destino externo: medicamento à Farmácia, infecção à CCIH, transfusão à Agência Transfusional).
- Atenção ao sanitizador: a opção "Lesão de Articulação Temporomandibular – ATM" vem com meia-risca na tela. Na tabela do app ela precisa de outro separador (ADR 0013).

## Seção 1. Os 22 tipos e as sublistas

### 1. Acidentes do paciente

**Qual foi o mecanismo do acidente? ***
- Ameaça à respiração (ameaça mecânica à respiração, afogamento / quase afogamento / confinamento a local com deficiência em oxigênio)
- Exposição a efeitos de condições climáticas, desastres naturais ou outras forças da natureza
- Exposição à substância química (envenenamento ou corrosão por substância química)
- Força contundente (esmagamento, abrasão ou fricção / cisalhamento)
- Força perfurante / penetrante (arranhão, corte, ruptura)
- Lesão de pele associada a adesivos
- Mecanismo de lesão por eletricidade
  - ↳ Óbito ou lesão grave de paciente associados a choque elétrico durante a assistência no serviço de saúde (Never event) **[NE]**
- Mecanismo de lesão por onda de choque
- Mecanismo de lesão por pressão do ar
- Mecanismo de lesão por radiação
- Mecanismo de lesão por ruído ou vibrações
- Mecanismo térmico (fogo / sobreaquecimento / congelamento / frio excessivo)
  - ↳ Hipotermia
  - ↳ Queimadura
  - ↳ Óbito ou lesão grave de paciente associado à queimadura decorrente de qualquer fonte durante a assistência no serviço de saúde (Never event) **[NE]**

### 2. Broncoaspiração

**Processo / dispositivo envolvido**
- Alimentação / hidratação oral
- Paciente em decúbito inadequado
- Procedimento endoscópico
- Traqueostomia
- Tubo orotraqueal
- Uso de sondas para dietas

### 3. Incidentes envolvendo intubação traqueal

**Problema ocorrido ***
- Estenose traqueal
- Extubação acidental
- Falhas na insuflação do balonete
- Lesão traqueal
- Múltiplas tentativas de intubação sem sucesso
- Obstrução do tubo
- Perfuração
- Traumas na cavidade oral
- Tubo inserido em local errado
- Ventilação unilateral

### 4. Incidentes relacionados a falhas em procedimentos cirúrgicos

**Problema ocorrido ***
- Abertura involuntária da ferida operatória (deiscência)
- Embolia pulmonar após a cirurgia
- Exodontia de dente errado (Never event) **[NE]**
- Exposição repentina de órgãos pela ferida operatória após a cirurgia (evisceração)
- Falhas durante procedimentos anestésicos
  - ↳ Complicações cardiovasculares
  - ↳ Complicações neurológicas
  - ↳ Hematoma
  - ↳ Parestesia / lesão de nervo
  - ↳ Reação alérgica
- Hemorragia durante / após a cirurgia
- Lesão de órgão durante a cirurgia / perfuração
- Lesão por posicionamento cirúrgico
- Perda de peça anatomopatológica
- Procedimento cirúrgico realizado em local errado (Never event) **[NE]**
- Procedimento cirúrgico realizado no lado errado do corpo (Never event) **[NE]**
- Procedimento cirúrgico realizado no paciente errado (Never event) **[NE]**
- Queimadura por bisturi elétrico
- Realização de cirurgia errada em um paciente (Never event) **[NE]**
- Retenção não intencional de corpo estranho em um paciente após a cirurgia (Never event) **[NE]**
- Trombose venosa profunda após cirurgia
- Óbito intra-operatório ou imediatamente pós-operatório / pós-procedimento em paciente ASA Classe 1 (Never event) **[NE]**

### 5. Incidentes relacionados a falhas em processo ou procedimento clínico

**Procedimento / Processo envolvido ***
- Triagem
- Consulta
- Diagnóstico Clínico
- Exame diagnóstico / exame invasivo
- Rastreio / prevenção / exame periódico
- Procedimento / tratamento
- Internação

**Problema ocorrido ***
- Incompleto / inadequado
- Indisponível
- Membro / lado / região anatômica errada
- Não efetuado quando indicado
- Paciente errado
- Perfuração de órgãos
- Procedimento / tratamento / intervenção errada
- Suspensão
- Suspensão / atraso falta de recursos humanos
- Suspensão / atraso por falta de recurso material/equipamento
- Óbito ou lesão grave de paciente associado ao uso de contenção física ou grades da cama durante a assistência no serviço de saúde (Never event) **[NE]**

### 6. Incidentes relacionados a falhas na administração de dietas

**Procedimento / Processo envolvido ***
- Prescrição
- Requisição
- Preparação
- Fornecimento
- Apresentação
- Distribuição
- Entrega
- Administração
- Armazenamento

**Problema ocorrido ***
- Armazenamento em condições inadequadas
- Atraso na prescrição
- Consistência errada
- Desabastecimento
- Dieta errada
- Dieta prescrita e não administrada
- Frequência errada
- Local errado / via de administração errada
- Não prescrita
- Paciente errado
- Quantidade errada

### 7. Incidentes relacionados a falhas na administração de oxigênio ou outros gases medicinais

**Procedimento / Processo envolvido ***
- Rotulagem dos cilindros / código de cores
- Prescrição
- Administração
- Entrega
- Fornecimento / requisição
- Armazenamento

**Problema ocorrido ***
- Armazenamento errado
- Concentração errada
- Contaminação do gás (Never event) **[NE]**
- Contraindicação
- Gás errado (Never event) **[NE]**
- Modo de administração errada
- Paciente errado
- Prescrito e não administrado
- Velocidade / fluxo errado

### 8. Incidentes relacionados a falhas na assistência ao parto e nascimento

**Problema ocorrido ***
- Complicações devido ao quadro de hipertensão arterial específica da gravidez, não identificada ou não tratada durante o pré-natal
- Desaparecimento do corpo do recém-nascido que foi à óbito (Never event) **[NE]**
- Hemorragia materna durante ou após o parto
- Lesão de recém-nascido associada ao trabalho de parto ou parto
- Near miss materno ou morbidade materna grave
- Perfuração de órgãos do recém-nascido durante o parto ou em outros procedimentos
- Perfuração de órgãos maternos durante o parto
- Queda do recém-nascido durante o parto (Never event) **[NE]**
- Rotura uterina
- Sofrimento fetal (por conduta / avaliação inadequada)
- Troca de bebês (Never event) **[NE]**
- Óbito neonatal por asfixia perinatal
- Óbito ou lesão grave de recém-nascido associado(a) ao trabalho de parto, ou parto em gestação de baixo risco (Never event) **[NE]**
- Óbito ou lesão materna associada ao trabalho de parto ou parto
- Óbito ou lesão materna grave associado(a) ao trabalho de parto ou parto em gestação de baixo risco (Never event) **[NE]**

### 9. Incidentes relacionados a falhas na assistência odontológica

**Problema ocorrido ***
- Comunicação buco-sinusal
- Extravasamento de substâncias químicas
- Fratura de dentes
- Fratura de instrumento durante o procedimento
- Fratura óssea
- Ingestão ou aspiração de objetos estranhos
- Laceração de tecidos
- Lesão de Articulação Temporomandibular – ATM
- Lesões nos nervos sensitivos ou motores
- Lesões oculares
- Luxação de dentes
- Necrose pulpar
- Osteonecrose
- Perfuração de furca
- Perfuração radicular
- Trismo
- Úlceras

### 10. Incidentes relacionados a falhas na assistência radiológica / radioterápica / medicina nuclear

**Procedimento / Processo envolvido ***
- Ultrassonografia
- Tomografia computadorizada
- Ressonância magnética
- Radiologia geral
- Radiologia odontológica
- Radiologia intervencionista
- Radioterapia
- Mamografia
- Exame ou tratamento com material radioativo (Medicina Nuclear)

**Problema ocorrido ***
- Alterações cardiológicas (arritmias, depressão da contratilidade miocárdica, edema pulmonar cardiogênico)
- Alterações da pele (alopecia transitória, eritema e necrose cutânea), do cristalino (cataratas) ou das gônadas (esterilidade)
- Aquecimento dos tecidos / queimadura
- Cavitação acústica
- Colisão com material ferromagnético
- Mutação celular
- Queda de peça ou parte do equipamento sobre o paciente
- Radiodermatite
- Reação alérgica ao contraste
- Reações vasovagais (hipotensão, bradicardia)
- Óbito ou lesão grave de paciente ou colaborador associado à introdução de objeto metálico em área de Ressonância Magnética (Never event) **[NE]**
- Óbito ou lesão grave resultante de falha no acompanhamento ou na comunicação dos resultados de exames radiológicos/de radiodiagnóstico (Never event) **[NE]**

### 11. Incidentes relacionados a falhas na diálise peritoneal

**Problema ocorrido ***
- Administração da solução em temperatura inadequada
- Administração da solução errada
- Administração de volume de solução de diálise errada
- Desconexão / deslocamento acidental do cateter de diálise peritoneal
- Extravasamento de líquido ao redor do cateter / tecido subcutâneo
- Granuloma do orifício de saída
- Lesões de pele na região do óstio do cateter de diálise peritoneal
- Obstrução do cateter de diálise peritoneal
- Perfuração intestinal

### 12. Incidentes relacionados a falhas na documentação

**Documento envolvido ***
- Formulários
- Instruções / informações / procedimentos / protocolos
- Listas de verificação / check lists
- Prontuário do paciente
- Relatórios / resultados / imagens
- Requisições / pedidos / prescrições
- Tabelas / registros de profissionais de saúde / avaliações / recomendações

**Problema ocorrido ***
- Atraso no acesso ao documento
- Ausência de registro
- Documento em falta ou indisponível
- Documento entregue para paciente errado ou documento errado
- Informação ambígua / ilegível / incompleta / incorreta

### 13. Incidentes relacionados a falhas na hemodiálise

**Problema ocorrido ***
- Coagulação do sistema extracorpóreo
- Desconexão acidental da agulha de punção da fístula arteriovenosa às linhas de hemodiálise
- Desconexão acidental do cateter às linhas de hemodiálise
- Embolia pulmonar relacionada à hemodiálise
- Exteriorização ou saída acidental da agulha de punção da fístula arteriovenosa
- Exteriorização ou saída acidental do cateter de hemodiálise
- Falha na identificação da máquina de hemodiálise
- Falha na identificação de dialisador ou das linhas de hemodiálise
- Falhas relacionadas ao fluxo de sangue na fístula arteriovenosa
- Falhas relacionadas ao fluxo de sangue no cateter de hemodiálise
- Hematoma durante a passagem do cateter de hemodiálise
- Hemólise relacionada à hemodiálise
- Hipotensão
- Infiltração, edema ou hematoma na fístula arteriovenosa
- Pirogenia
- Pneumotórax durante a passagem do cateter de hemodiálise
- Pseudoaneurisma na fístula arteriovenosa
- Punção arterial acidental durante inserção do cateter de hemodiálise
- Rotura da fístula arteriovenosa
- Sangramento pelo óstio do cateter de hemodiálise
- Tromboembolia relacionada à hemodiálise

### 14. Incidentes relacionados a falhas na identificação do paciente

**Mecanismo de identificação envolvido ***
- Pulseira de identificação
- Identificação do leito
- Etiquetas / rótulos
- Prontuário / fichas de atendimento
- Dois ou mais mecanismos de identificação

**Problema ocorrido ***
- Ausência de insumos para a identificação
- Incompleto / inadequado
- Incorreto
- Informação apagada / danificada / falha na impressão
- Não efetuada quando indicada
- Não realizada a conferência da identificação
- Troca de nome dos pacientes

### 15. Incidentes relacionados a falhas nas atividades administrativas

**Procedimento / Processo envolvido ***
- Marcação / agendamento
- Lista de espera
- Regulação / referenciamento
- Autorização de procedimentos por convênios de saúde
- Admissão
- Alta
- Transferência de paciente interinstitucional
- Transferência de paciente intersetorial
- Transferência entre equipes / transição de cuidado
- Consentimento informado

**Problema ocorrido ***
- Equivocado(a)
- Incompleto / inadequado
- Indisponível
- Não efetuado quando indicado
- Paciente errado

### 16. Incidentes relacionados a falhas no cuidado / proteção do paciente

**Problema ocorrido ***
- Agressão ao paciente (física / verbal)
- Alta ou liberação de paciente de qualquer idade que seja incapaz de tomar decisões, para outra pessoa não autorizada (Never event). **[NE]**
- Evasão do paciente
- Falta de adesão ao tratamento
- Inseminação artificial ou fertilização in vitro com o esperma do doador errado ou com o óvulo errado (Never event) **[NE]**
- Sequestro de paciente
- Suicídio de paciente, tentativa de suicídio, dano auto infligido que resulte em lesão grave durante a assistência dentro do serviço de saúde (Never event). **[NE]**
- Óbito ou lesão grave de paciente associado à fuga do paciente (Never event) **[NE]**

### 17. Incidentes relacionados a falhas nos procedimentos endoscópicos

**Problema ocorrido ***
- Abdome agudo perfurativo
- Dor e distensão abdominal
- Perfuração de órgãos após procedimentos endoscópicos
- Preparo inadequado para realização do exame
- Sangramento durante ou após procedimentos endoscópicos levando à internação, reintervenção endoscópica e/ou cirúrgica

### 18. Incidentes relacionados a falhas ocorridas em laboratórios clínicos ou de patologia

**Problema ocorrido ***
- Coleta errada
- Falha na identificação de espécime / amostra
- Falha no acondicionamento de espécime / amostra
- Paciente errado
- Perda / extravio de espécime / amostra
- Processamento errado
- Resultado errado
- Troca de espécime / amostra
- Óbito ou lesão grave de paciente resultante de perda irrecuperável de amostra biológica insubstituível (Never event) **[NE]**
- Óbito ou lesão grave resultante de falha no acompanhamento ou na comunicação dos resultados de exames laboratoriais ou de patologia clínica (Never event) **[NE]**

**Em que fase do processo ocorreu o incidente / evento adverso? ***
- Fase analítica
- Fase pré-analítica
- Fase pós-analítica

### 19. Incidentes relacionados à assistência à saúde envolvendo cateter / sonda / outros dispositivos

**Tipo de cateter / sonda / dispositivo ***
- Cateter venoso / arterial
- Dispositivo para incontinência urinária não invasivo
- Sonda / cateter de aspiração
- Sonda / cateter enteral
- Sonda / cateter gástrico
- Sonda / cateter vesical

**Problema ocorrido ***
- Embolia
- Flebite
- Hematoma durante tentativa de passagem de cateter
- Inapropriado para a função / calibre errado para o tipo de procedimento
- Infiltração / extravasamento de soluções próximo à região do cateter
- Inserção errada / local errado
- Isquemia local ou de extremidade
- Lesão acidental de vasos ou nervos durante passagem de cateter
- Obstrução
- Perda / deslocamento / desconexão acidental
- Perfuração de órgãos
- Pneumotórax durante a passagem do cateter
- Remoção traumática

### 20. Lesão por pressão

**Classificação da lesão por pressão: ***
- Em membranas mucosas
- Estágio 1 (pele íntegra com eritema que não embranquece)
- Estágio 2 (perda parcial da espessura da pele com exposição da derme)
- Estágio 3 (perda total da espessura da pele) - Never event **[NE]**
- Estágio 4 (perda total da espessura da pele e perda tissular) - Never event **[NE]**
- Não Classificável (perda total da espessura da pele e perda tissular não visível) - Never event **[NE]**
- Tissular Profunda (descoloração vermelho escura, marrom ou púrpura, persistente e que não embranquece)

**Envolveu dispositivo para a saúde (cateteres, sondas ou equipamentos): ***
- Não
- Sim, cateter intravenoso
- Sim, sonda / cateter enteral
- Sim, sonda / cateter gástrico
- Sim, sonda / cateter retal
- Sim, sonda / cateter vesical
- Sim, tubo orotraqueal / traqueostomia / cateter / cânula nasal

### 21. Queda do paciente

**Tipo de queda ***
- Desmaio
- Escorregar
- Perda do equilíbrio
- Tropeçar

**Queda envolvendo / local do incidente ***
- Banheiro
- Berço
- Cadeira / poltrona
- Cadeira de rodas
- Cadeira higiênica
- Cama / leito
- Consultório
- Corredor
- Enquanto transportado / apoiado por outro indivíduo
- Equipamento terapêutico / diagnóstico
- Escadas / degraus
- Incubadora
- Maca
- Mesa cirúrgica
- Própria altura
- Quarto / enfermaria
- Sala de espera
- Vaso sanitário

**Problema ocorrido**
- Lesão grave associada à queda do paciente durante prestação de cuidados / atendimento (Never event) **[NE]**
- Óbito associado à queda do paciente durante prestação de cuidados / atendimento (Never event) **[NE]**

### 22. Tromboembolismo venoso (TEV)
Só o relato (sem sublista).

## Seções 2 a 10 e unidades (texto da tela)

Cabeçalho do formulário: "Os campos marcados com (*) são de preenchimento obrigatório." e "(**) É obrigatório o preenchimento de pelo menos um desses campos."

Campo da seção 1: **Classificação do tipo de incidente / evento adverso \*** com a pergunta "Por favor, indique qual incidente / evento adverso ocorreu:". Relato em todos os tipos: **Descreva um breve relato do incidente ocorrido: \*** (2.000 caracteres; a tela avisa para não inserir nomes, instituição ou outras informações de identificação do paciente ou de profissionais).

### 2. Consequências para o Paciente
**Selecione o grau do dano \*** (Grau do dano): Nenhum (incidente sem dano) · Leve · Moderado · Grave · Óbito em decorrência do evento adverso
- Never event com dano Nenhum ou Leve abre a confirmação: "Você tem certeza que o Never event teve grau de dano nenhum ou leve?"

### 3. Características do Paciente \*
- **Sexo:** Feminino · Masculino
- **Idade** ("Informe a idade do paciente no momento que ocorreu o evento adverso dentro do serviço de saúde:"): menos de 28 dias · de 29 dias a 1 ano · de 2 a 4 anos · de 5 a 11 anos · de 12 a 17 anos · de 18 a 25 anos · de 26 a 35 anos · de 36 a 45 anos · de 46 a 55 anos · de 56 a 65 anos · de 66 a 75 anos · de 76 a 85 anos · de 86 a 95 anos · acima de 95 anos
- **Raça/cor:** Amarela · Branca · Indígena · Parda · Preta · Não informado
- **Data da Internação/Atendimento**
- **Motivo da busca pelo serviço de saúde:** Diagnóstico · Gestação, parto ou puerpério · Prevenção · Procedimento estético · Reabilitação · Tratamento

### 4. Características do Incidente / Evento Adverso
**Origem do incidente / evento adverso \***, "Em que serviço de saúde ocorreu o incidente / evento adverso?": Hospital · Ambulatório / Policlínicas / Clínicas · Centro de saúde / Unidade básica de saúde · Consultório individualizado · Serviço de hemoterapia · Radiologia / Serviço de diagnóstico por imagem · Laboratório de análises clínicas / microbiológicas / anatomia patológica · Medicina Nuclear · Serviço de diálise · Serviços ou instituições de saúde mental ou psiquiátrica · Serviço exclusivo de urgência / emergência (Ex.: UPA) · Serviço / Unidade móvel de urgência · Maternidade / Casas de parto · Serviço de odontologia · Farmácia / Drogaria · Serviço de atenção domiciliar · Clínica geriátrica / Unidade de internação geriátrica · Teleatendimento / Saúde digital · Serviço de endoscopia · Serviço de estética

**Unidade** (abre ao escolher o serviço; lista do serviço Hospital), "Indique em que unidade ocorreu o incidente / evento adverso":
Hospital dia · Ambulatório · Centro cirúrgico ambulatorial · Centro cirúrgico · Sala de recuperação pós-anestésica · Radiologia · Laboratório de análises clínicas / microbiológicas / anatomia patológica · Medicina nuclear · Setores / Unidades de internação · Serviço de diálise · Serviço de cardiologia intervencionista · Serviço de quimioterapia · Serviços de transporte (ambulância) · Unidade de Terapia Intensiva (adulto / pediátrico / neonatal) · Urgência / Emergência · Centro obstétrico · Quarto PPP · Alojamento conjunto · Banco de leite humano / Posto de coleta de leite humano · Serviço de endoscopia · Demais setores

**Fase da Assistência \***, "Em que fase da assistência ocorreu o incidente / evento adverso?": Na consulta · Na admissão · Durante a prestação de cuidados · Na transferência para outra unidade ou para outro serviço de saúde · Na alta · No acompanhamento pós-alta · Não estava internado

**Data do incidente / evento adverso \***, "Em que data ocorreu o incidente / evento adverso? \*"

"Em que período ocorreu o incidente / evento adverso? \*": Durante o dia (07:00h às 19:00h) · Durante a noite/madrugada (19:00h às 07:00h) · Não sei informar

### 5. Fatores Contribuintes
Anexar relatório de investigação: "Selecionar 1 arquivo de até 4MB no formato “.pdf”"

**Fatores do Profissional:**
- *Fatores Cognitivos:* Percepção / compreensão · Resolução de problemas baseada em conhecimento · Correlação ilusória · Efeitos de Halo
- *Fatores de Desempenho:* Erro técnico na execução · Baseado em regras · Seletividade · Parcialidade · Falta de habilidade · Doenças / Incapacidade física
- *Fatores de Comportamento:* Problemas de atenção · Sobrecarga de trabalho / fadiga / exaustão · Excesso de confiança · Não cumprimento de normas / protocolos · Violação de rotinas estabelecidas pelo serviço de saúde · Infrações sistemáticas · Comportamento arriscado / imprudente · Comportamento negligente · Ato de sabotagem / criminal · Problemas com uso / abuso de substâncias · Fatores emocionais

**Fatores da Comunicação:** Método de comunicação · Ausência ou inadequada transmissão de informações durante a passagem de plantão · Problema na compreensão das orientações (escritas ou verbais) · Ausência de anotações (prontuário / ficha do paciente) · Informações ilegíveis (prontuário / ficha do paciente) · Dificuldades linguísticas · Literacia em saúde · Falha na comunicação - pessoas envolvidas

**Fatores dirigidos ao paciente / familiar / acompanhante:** Percepção / compreensão · Problemas de atenção · Fadiga / exaustão · Excesso de confiança · Não cumprimento de orientações · Comportamento de risco · Comportamento negligente · Ato de sabotagem / criminal · Dificuldades linguísticas · Dificuldade de compreensão das orientações de saúde · Problemas com uso / abuso de substâncias · Fatores emocionais · Condições clínicas

**Fatores do Trabalho / Ambiente:** Infraestrutura / ambiente físico · Ausência de barreiras físicas · Interrupções / barulho excessivo · Afastado ou a longa distância do serviço · Avaliação de risco ambiental / avaliação de segurança · Manutenção, design e disponibilidade de equipamentos

**Fatores Organizacionais:** Problemas relacionados aos protocolos / políticas / procedimentos / processos · Decisões organizacionais / cultura · Organização das equipes · Gestão de recursos humanos / Dimensionamento de pessoal · Gestão de recursos financeiros · Gestão de recursos materiais e equipamentos · Apoio administrativo e gerencial

**Fatores Externos:** Ambiente natural · Produtos, tecnologia e infraestruturas · Serviços, sistemas e políticas de saúde

### 6. Consequências Organizacionais
Dano à propriedade · Aumento dos recursos necessários para o paciente · Atenção da mídia · Reclamação formal · Reputação comprometida · Implicações legais · Aumento de gastos financeiros institucionais · Não houve consequências

### 7. Detecção
**Como foi identificado o incidente / evento adverso:** Avaliação proativa de riscos · Por meio de máquina / sistema / alteração ambiental / alarme · Por meio de uma contagem / auditoria / revisão · Reconhecimento do erro · Por alteração do estado do paciente / exame físico do paciente · Na realização de um novo teste ou exame · Relato do paciente / familiar / cuidador / acompanhante

**Pessoas envolvidas na detecção do incidente / evento adverso:** Próprio paciente · Outro paciente · Familiar / Cuidador / Amigo / Visitante · Voluntário · Pessoa de assistência espiritual · Profissional de saúde · Profissional do serviço (exceto profissional de saúde)

### 8. Fatores Atenuantes do Dano
- **Dirigidos ao paciente / familiar / acompanhante:** Pedido de ajuda / envolvimento do paciente em processos de melhoria · Empreendidas medidas de gestão / tratamento / cuidado · Paciente encaminhado ao serviço / assistência necessária · Explicação / informação para o paciente · Pedido de desculpas · Disclosure
- **Dirigidos ao profissional:** Boa supervisão / liderança · Bom trabalho de equipe · Comunicação efetiva · Formação de pessoas-chave · Boa sorte / casualidade · Reconhecimento da ocorrência e notificação · Treinamento / capacitação das equipes · Participação ativa no processo de investigação · Execução do plano de ação elaborado pela instituição
- **Dirigidos à organização:** Protocolo eficaz disponível · Corrigido erro de documentação · Gestão / produto / equipamento e disponibilidade de instrumento / acessibilidade · Capacitação para implementação dos protocolos institucionais
- **Dirigidos a um agente:** Melhoria nas medidas de segurança / ambiente físico · Corrigido o erro de utilização do equipamento / produto

### 9. Ações de Melhoria
- **Relacionadas ao paciente:** Gestão da doença · Gestão da lesão · Gestão da incapacidade · Compensação · Revelação / desculpa pública / disclosure / pedido de desculpas · Ainda não foram realizadas ações de melhoria
- **Relacionadas à organização:** Gestão da mídia / relações públicas · Gestão de reclamações · Gestão de ação judicial / riscos · Gestão do stress / acompanhamento psicológico para os profissionais · Notificação local · Indenização · Reconciliação / mediação · Mudança da cultura organizacional · Formação / treinamento das equipes · Discussão sistemática dos incidentes / eventos adversos com equipes e gestores do serviço · Ainda não foram realizadas ações de melhoria

### 10. Ações para reduzir o risco
Anexar plano de ação elaborado: "Selecionar arquivo(s) de até 4MB no formato ".pdf""

**Estratégias para a redução do risco** (escolha única): Ainda não foram adotadas ações para reduzir o risco · As estratégias para a redução do risco estão em execução · Todas as estratégias previstas no plano de ação já foram implementadas
- **Fatores dirigidos ao paciente / familiar / acompanhante:** Disponibilização de cuidados / apoio adequado · Disponibilização de instrução / orientações para o paciente / familiar / acompanhante · Disponibilização de protocolos de apoio à decisão · Disponibilização de equipamento de monitorização · Disponibilização de espaço para inclusão de pacientes em conselhos consultivos
- **Fatores dirigidos ao Profissional:** Formação / capacitação · Orientação · Supervisão / assistência · Estratégias para gestão da fadiga / exaustão · Disponibilidade de checklist / protocolos / políticas · Número de profissionais adequado à demanda
- **Fatores Ambientais / Organizacionais:** Ambiente físico adequado às necessidades · Providenciar acesso a um serviço · Efetuar avaliações de risco / análise de causa-raiz · Cumprir códigos / especificações / regulamentos · Disponibilizar o rápido acesso a protocolos / políticas / apoio à decisão · Melhoria da liderança / orientação · Adequação dos profissionais às tarefas / aptidões · Melhoria da cultura de segurança · Realização de auditorias com feedback para as equipes · Melhoria na estrutura organizacional · Melhoria nos processos de trabalho · Criação de comitês e ambientes de discussão de melhorias com pacientes / familiares / cuidadores

As seções 5 a 10 não têm asterisco na tela; pela NT GVIMS/GGTES/ANVISA nº 09/2025 são obrigatórias para óbito e never event (prazo de 60 dias corridos).

