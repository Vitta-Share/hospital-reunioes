# ruff: noqa: E501
"""A tabela do formulário do Núcleo no Notivisa 2.21.6 (issue #2558, PRD #2475).

Um módulo só com o formulário que o Núcleo preenche no Notivisa: os 22 tipos de
incidente na ordem da tela, as sublistas de cada tipo, as opções never event,
as seções 2 a 10, a lista de unidades do serviço Hospital, o limite de 2.000
caracteres do relato e o destino externo do que não tem tipo no Notivisa 2.21.6
(medicamento, infecção e transfusão).

O texto é o da tela, copiado pelo diretor na conta do Núcleo (comentário de
08/12/2026 na issue #2558), para a trilha do QR e a triagem mostrarem as mesmas
palavras e a Presidência não traduzir nada. A única troca é a meia-risca da
opção da ATM, que vira hífen (ADR 0013). O teste
`tests/test_nsp_formulario_do_notivisa.py` confere a tabela contra o mapa.

Pura, sem banco.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Opcao:
    """Uma opção de uma pergunta da sublista. A `sublista` só abre quando ela é escolhida."""

    texto: str
    never_event: bool = False
    sublista: tuple[Opcao, ...] = ()


@dataclass(frozen=True)
class Campo:
    """Uma pergunta da sublista de um tipo. Só o local da queda aceita mais de uma marcação."""

    pergunta: str
    opcoes: tuple[Opcao, ...]
    obrigatorio: bool = True
    multipla: bool = False


@dataclass(frozen=True)
class Tipo:
    """Um dos 22 tipos de incidente da seção 1. Todo tipo tem o relato; o TEV só ele."""

    nome: str
    campos: tuple[Campo, ...]


@dataclass(frozen=True)
class CampoDaSecao:
    """Uma pergunta das seções 2 a 10.

    `grupo` é o título de cima quando a pergunta fica dentro de um bloco (os
    Fatores do Profissional da seção 5, por exemplo); `orientacao` é o aviso
    que a tela mostra junto (o do anexo em PDF).
    """

    rotulo: str
    opcoes: tuple[str, ...] = ()
    pergunta: str = ""
    obrigatorio: bool = False
    grupo: str = ""
    orientacao: str = ""


@dataclass(frozen=True)
class Secao:
    numero: int
    titulo: str
    campos: tuple[CampoDaSecao, ...]
    obrigatoria: bool = False


NE = True

LIMITE_DO_RELATO = 2000

CABECALHO = (
    "Os campos marcados com (*) são de preenchimento obrigatório.",
    "(**) É obrigatório o preenchimento de pelo menos um desses campos.",
)

CLASSIFICACAO_DO_TIPO = "Classificação do tipo de incidente / evento adverso"
PERGUNTA_DO_TIPO = "Por favor, indique qual incidente / evento adverso ocorreu:"
RELATO = "Descreva um breve relato do incidente ocorrido:"

# O que não tem tipo no Notivisa 2.21.6 vai ao VigiMed e ao Notivisa 1.0, pelo
# setor que responde por ele.
MEDICAMENTO = "medicamento"
INFECCAO = "infeccao"
TRANSFUSAO = "transfusao"
DESTINOS_EXTERNOS = {
    MEDICAMENTO: "Farmácia",
    INFECCAO: "CCIH",
    TRANSFUSAO: "Agência Transfusional",
}

CONFIRMACAO_DE_NEVER_EVENT_SEM_DANO = "Você tem certeza que o Never event teve grau de dano nenhum ou leve?"
# Os graus de dano que, num never event, pedem a confirmação acima.
GRAUS_QUE_PEDEM_CONFIRMACAO = ("Nenhum (incidente sem dano)", "Leve")

# As seções 5 a 10 não têm asterisco na tela, mas a NT GVIMS/GGTES/ANVISA
# nº 09/2025 as exige para óbito e never event, no prazo de 60 dias corridos.
SECOES_EXIGIDAS_EM_OBITO_E_NEVER_EVENT = (5, 6, 7, 8, 9, 10)
PRAZO_DAS_SECOES_EXIGIDAS_EM_DIAS_CORRIDOS = 60


def _o(texto: str, never_event: bool = False, sublista: tuple[Opcao, ...] = ()) -> Opcao:
    return Opcao(texto, never_event, sublista)


def _c(pergunta: str, opcoes: tuple[Opcao, ...], obrigatorio: bool = True, multipla: bool = False) -> Campo:
    return Campo(pergunta, opcoes, obrigatorio, multipla)


TIPOS: tuple[Tipo, ...] = (
    Tipo(
        "Acidentes do paciente",
        (
            _c(
                "Qual foi o mecanismo do acidente?",
                (
                    _o(
                        "Ameaça à respiração (ameaça mecânica à respiração, afogamento / quase afogamento / confinamento a local com deficiência em oxigênio)"
                    ),
                    _o("Exposição a efeitos de condições climáticas, desastres naturais ou outras forças da natureza"),
                    _o("Exposição à substância química (envenenamento ou corrosão por substância química)"),
                    _o("Força contundente (esmagamento, abrasão ou fricção / cisalhamento)"),
                    _o("Força perfurante / penetrante (arranhão, corte, ruptura)"),
                    _o("Lesão de pele associada a adesivos"),
                    _o(
                        "Mecanismo de lesão por eletricidade",
                        sublista=(
                            _o(
                                "Óbito ou lesão grave de paciente associados a choque elétrico durante a assistência no serviço de saúde (Never event)",
                                NE,
                            ),
                        ),
                    ),
                    _o("Mecanismo de lesão por onda de choque"),
                    _o("Mecanismo de lesão por pressão do ar"),
                    _o("Mecanismo de lesão por radiação"),
                    _o("Mecanismo de lesão por ruído ou vibrações"),
                    _o(
                        "Mecanismo térmico (fogo / sobreaquecimento / congelamento / frio excessivo)",
                        sublista=(
                            _o("Hipotermia"),
                            _o("Queimadura"),
                            _o(
                                "Óbito ou lesão grave de paciente associado à queimadura decorrente de qualquer fonte durante a assistência no serviço de saúde (Never event)",
                                NE,
                            ),
                        ),
                    ),
                ),
            ),
        ),
    ),
    Tipo(
        "Broncoaspiração",
        (
            _c(
                "Processo / dispositivo envolvido",
                (
                    _o("Alimentação / hidratação oral"),
                    _o("Paciente em decúbito inadequado"),
                    _o("Procedimento endoscópico"),
                    _o("Traqueostomia"),
                    _o("Tubo orotraqueal"),
                    _o("Uso de sondas para dietas"),
                ),
                obrigatorio=False,
            ),
        ),
    ),
    Tipo(
        "Incidentes envolvendo intubação traqueal",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Estenose traqueal"),
                    _o("Extubação acidental"),
                    _o("Falhas na insuflação do balonete"),
                    _o("Lesão traqueal"),
                    _o("Múltiplas tentativas de intubação sem sucesso"),
                    _o("Obstrução do tubo"),
                    _o("Perfuração"),
                    _o("Traumas na cavidade oral"),
                    _o("Tubo inserido em local errado"),
                    _o("Ventilação unilateral"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas em procedimentos cirúrgicos",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Abertura involuntária da ferida operatória (deiscência)"),
                    _o("Embolia pulmonar após a cirurgia"),
                    _o("Exodontia de dente errado (Never event)", NE),
                    _o("Exposição repentina de órgãos pela ferida operatória após a cirurgia (evisceração)"),
                    _o(
                        "Falhas durante procedimentos anestésicos",
                        sublista=(
                            _o("Complicações cardiovasculares"),
                            _o("Complicações neurológicas"),
                            _o("Hematoma"),
                            _o("Parestesia / lesão de nervo"),
                            _o("Reação alérgica"),
                        ),
                    ),
                    _o("Hemorragia durante / após a cirurgia"),
                    _o("Lesão de órgão durante a cirurgia / perfuração"),
                    _o("Lesão por posicionamento cirúrgico"),
                    _o("Perda de peça anatomopatológica"),
                    _o("Procedimento cirúrgico realizado em local errado (Never event)", NE),
                    _o("Procedimento cirúrgico realizado no lado errado do corpo (Never event)", NE),
                    _o("Procedimento cirúrgico realizado no paciente errado (Never event)", NE),
                    _o("Queimadura por bisturi elétrico"),
                    _o("Realização de cirurgia errada em um paciente (Never event)", NE),
                    _o("Retenção não intencional de corpo estranho em um paciente após a cirurgia (Never event)", NE),
                    _o("Trombose venosa profunda após cirurgia"),
                    _o(
                        "Óbito intra-operatório ou imediatamente pós-operatório / pós-procedimento em paciente ASA Classe 1 (Never event)",
                        NE,
                    ),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas em processo ou procedimento clínico",
        (
            _c(
                "Procedimento / Processo envolvido",
                (
                    _o("Triagem"),
                    _o("Consulta"),
                    _o("Diagnóstico Clínico"),
                    _o("Exame diagnóstico / exame invasivo"),
                    _o("Rastreio / prevenção / exame periódico"),
                    _o("Procedimento / tratamento"),
                    _o("Internação"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o("Incompleto / inadequado"),
                    _o("Indisponível"),
                    _o("Membro / lado / região anatômica errada"),
                    _o("Não efetuado quando indicado"),
                    _o("Paciente errado"),
                    _o("Perfuração de órgãos"),
                    _o("Procedimento / tratamento / intervenção errada"),
                    _o("Suspensão"),
                    _o("Suspensão / atraso falta de recursos humanos"),
                    _o("Suspensão / atraso por falta de recurso material/equipamento"),
                    _o(
                        "Óbito ou lesão grave de paciente associado ao uso de contenção física ou grades da cama durante a assistência no serviço de saúde (Never event)",
                        NE,
                    ),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na administração de dietas",
        (
            _c(
                "Procedimento / Processo envolvido",
                (
                    _o("Prescrição"),
                    _o("Requisição"),
                    _o("Preparação"),
                    _o("Fornecimento"),
                    _o("Apresentação"),
                    _o("Distribuição"),
                    _o("Entrega"),
                    _o("Administração"),
                    _o("Armazenamento"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o("Armazenamento em condições inadequadas"),
                    _o("Atraso na prescrição"),
                    _o("Consistência errada"),
                    _o("Desabastecimento"),
                    _o("Dieta errada"),
                    _o("Dieta prescrita e não administrada"),
                    _o("Frequência errada"),
                    _o("Local errado / via de administração errada"),
                    _o("Não prescrita"),
                    _o("Paciente errado"),
                    _o("Quantidade errada"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na administração de oxigênio ou outros gases medicinais",
        (
            _c(
                "Procedimento / Processo envolvido",
                (
                    _o("Rotulagem dos cilindros / código de cores"),
                    _o("Prescrição"),
                    _o("Administração"),
                    _o("Entrega"),
                    _o("Fornecimento / requisição"),
                    _o("Armazenamento"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o("Armazenamento errado"),
                    _o("Concentração errada"),
                    _o("Contaminação do gás (Never event)", NE),
                    _o("Contraindicação"),
                    _o("Gás errado (Never event)", NE),
                    _o("Modo de administração errada"),
                    _o("Paciente errado"),
                    _o("Prescrito e não administrado"),
                    _o("Velocidade / fluxo errado"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na assistência ao parto e nascimento",
        (
            _c(
                "Problema ocorrido",
                (
                    _o(
                        "Complicações devido ao quadro de hipertensão arterial específica da gravidez, não identificada ou não tratada durante o pré-natal"
                    ),
                    _o("Desaparecimento do corpo do recém-nascido que foi à óbito (Never event)", NE),
                    _o("Hemorragia materna durante ou após o parto"),
                    _o("Lesão de recém-nascido associada ao trabalho de parto ou parto"),
                    _o("Near miss materno ou morbidade materna grave"),
                    _o("Perfuração de órgãos do recém-nascido durante o parto ou em outros procedimentos"),
                    _o("Perfuração de órgãos maternos durante o parto"),
                    _o("Queda do recém-nascido durante o parto (Never event)", NE),
                    _o("Rotura uterina"),
                    _o("Sofrimento fetal (por conduta / avaliação inadequada)"),
                    _o("Troca de bebês (Never event)", NE),
                    _o("Óbito neonatal por asfixia perinatal"),
                    _o(
                        "Óbito ou lesão grave de recém-nascido associado(a) ao trabalho de parto, ou parto em gestação de baixo risco (Never event)",
                        NE,
                    ),
                    _o("Óbito ou lesão materna associada ao trabalho de parto ou parto"),
                    _o(
                        "Óbito ou lesão materna grave associado(a) ao trabalho de parto ou parto em gestação de baixo risco (Never event)",
                        NE,
                    ),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na assistência odontológica",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Comunicação buco-sinusal"),
                    _o("Extravasamento de substâncias químicas"),
                    _o("Fratura de dentes"),
                    _o("Fratura de instrumento durante o procedimento"),
                    _o("Fratura óssea"),
                    _o("Ingestão ou aspiração de objetos estranhos"),
                    _o("Laceração de tecidos"),
                    _o("Lesão de Articulação Temporomandibular - ATM"),
                    _o("Lesões nos nervos sensitivos ou motores"),
                    _o("Lesões oculares"),
                    _o("Luxação de dentes"),
                    _o("Necrose pulpar"),
                    _o("Osteonecrose"),
                    _o("Perfuração de furca"),
                    _o("Perfuração radicular"),
                    _o("Trismo"),
                    _o("Úlceras"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na assistência radiológica / radioterápica / medicina nuclear",
        (
            _c(
                "Procedimento / Processo envolvido",
                (
                    _o("Ultrassonografia"),
                    _o("Tomografia computadorizada"),
                    _o("Ressonância magnética"),
                    _o("Radiologia geral"),
                    _o("Radiologia odontológica"),
                    _o("Radiologia intervencionista"),
                    _o("Radioterapia"),
                    _o("Mamografia"),
                    _o("Exame ou tratamento com material radioativo (Medicina Nuclear)"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o(
                        "Alterações cardiológicas (arritmias, depressão da contratilidade miocárdica, edema pulmonar cardiogênico)"
                    ),
                    _o(
                        "Alterações da pele (alopecia transitória, eritema e necrose cutânea), do cristalino (cataratas) ou das gônadas (esterilidade)"
                    ),
                    _o("Aquecimento dos tecidos / queimadura"),
                    _o("Cavitação acústica"),
                    _o("Colisão com material ferromagnético"),
                    _o("Mutação celular"),
                    _o("Queda de peça ou parte do equipamento sobre o paciente"),
                    _o("Radiodermatite"),
                    _o("Reação alérgica ao contraste"),
                    _o("Reações vasovagais (hipotensão, bradicardia)"),
                    _o(
                        "Óbito ou lesão grave de paciente ou colaborador associado à introdução de objeto metálico em área de Ressonância Magnética (Never event)",
                        NE,
                    ),
                    _o(
                        "Óbito ou lesão grave resultante de falha no acompanhamento ou na comunicação dos resultados de exames radiológicos/de radiodiagnóstico (Never event)",
                        NE,
                    ),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na diálise peritoneal",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Administração da solução em temperatura inadequada"),
                    _o("Administração da solução errada"),
                    _o("Administração de volume de solução de diálise errada"),
                    _o("Desconexão / deslocamento acidental do cateter de diálise peritoneal"),
                    _o("Extravasamento de líquido ao redor do cateter / tecido subcutâneo"),
                    _o("Granuloma do orifício de saída"),
                    _o("Lesões de pele na região do óstio do cateter de diálise peritoneal"),
                    _o("Obstrução do cateter de diálise peritoneal"),
                    _o("Perfuração intestinal"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na documentação",
        (
            _c(
                "Documento envolvido",
                (
                    _o("Formulários"),
                    _o("Instruções / informações / procedimentos / protocolos"),
                    _o("Listas de verificação / check lists"),
                    _o("Prontuário do paciente"),
                    _o("Relatórios / resultados / imagens"),
                    _o("Requisições / pedidos / prescrições"),
                    _o("Tabelas / registros de profissionais de saúde / avaliações / recomendações"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o("Atraso no acesso ao documento"),
                    _o("Ausência de registro"),
                    _o("Documento em falta ou indisponível"),
                    _o("Documento entregue para paciente errado ou documento errado"),
                    _o("Informação ambígua / ilegível / incompleta / incorreta"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na hemodiálise",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Coagulação do sistema extracorpóreo"),
                    _o("Desconexão acidental da agulha de punção da fístula arteriovenosa às linhas de hemodiálise"),
                    _o("Desconexão acidental do cateter às linhas de hemodiálise"),
                    _o("Embolia pulmonar relacionada à hemodiálise"),
                    _o("Exteriorização ou saída acidental da agulha de punção da fístula arteriovenosa"),
                    _o("Exteriorização ou saída acidental do cateter de hemodiálise"),
                    _o("Falha na identificação da máquina de hemodiálise"),
                    _o("Falha na identificação de dialisador ou das linhas de hemodiálise"),
                    _o("Falhas relacionadas ao fluxo de sangue na fístula arteriovenosa"),
                    _o("Falhas relacionadas ao fluxo de sangue no cateter de hemodiálise"),
                    _o("Hematoma durante a passagem do cateter de hemodiálise"),
                    _o("Hemólise relacionada à hemodiálise"),
                    _o("Hipotensão"),
                    _o("Infiltração, edema ou hematoma na fístula arteriovenosa"),
                    _o("Pirogenia"),
                    _o("Pneumotórax durante a passagem do cateter de hemodiálise"),
                    _o("Pseudoaneurisma na fístula arteriovenosa"),
                    _o("Punção arterial acidental durante inserção do cateter de hemodiálise"),
                    _o("Rotura da fístula arteriovenosa"),
                    _o("Sangramento pelo óstio do cateter de hemodiálise"),
                    _o("Tromboembolia relacionada à hemodiálise"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas na identificação do paciente",
        (
            _c(
                "Mecanismo de identificação envolvido",
                (
                    _o("Pulseira de identificação"),
                    _o("Identificação do leito"),
                    _o("Etiquetas / rótulos"),
                    _o("Prontuário / fichas de atendimento"),
                    _o("Dois ou mais mecanismos de identificação"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o("Ausência de insumos para a identificação"),
                    _o("Incompleto / inadequado"),
                    _o("Incorreto"),
                    _o("Informação apagada / danificada / falha na impressão"),
                    _o("Não efetuada quando indicada"),
                    _o("Não realizada a conferência da identificação"),
                    _o("Troca de nome dos pacientes"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas nas atividades administrativas",
        (
            _c(
                "Procedimento / Processo envolvido",
                (
                    _o("Marcação / agendamento"),
                    _o("Lista de espera"),
                    _o("Regulação / referenciamento"),
                    _o("Autorização de procedimentos por convênios de saúde"),
                    _o("Admissão"),
                    _o("Alta"),
                    _o("Transferência de paciente interinstitucional"),
                    _o("Transferência de paciente intersetorial"),
                    _o("Transferência entre equipes / transição de cuidado"),
                    _o("Consentimento informado"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o("Equivocado(a)"),
                    _o("Incompleto / inadequado"),
                    _o("Indisponível"),
                    _o("Não efetuado quando indicado"),
                    _o("Paciente errado"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas no cuidado / proteção do paciente",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Agressão ao paciente (física / verbal)"),
                    _o(
                        "Alta ou liberação de paciente de qualquer idade que seja incapaz de tomar decisões, para outra pessoa não autorizada (Never event).",
                        NE,
                    ),
                    _o("Evasão do paciente"),
                    _o("Falta de adesão ao tratamento"),
                    _o(
                        "Inseminação artificial ou fertilização in vitro com o esperma do doador errado ou com o óvulo errado (Never event)",
                        NE,
                    ),
                    _o("Sequestro de paciente"),
                    _o(
                        "Suicídio de paciente, tentativa de suicídio, dano auto infligido que resulte em lesão grave durante a assistência dentro do serviço de saúde (Never event).",
                        NE,
                    ),
                    _o("Óbito ou lesão grave de paciente associado à fuga do paciente (Never event)", NE),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas nos procedimentos endoscópicos",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Abdome agudo perfurativo"),
                    _o("Dor e distensão abdominal"),
                    _o("Perfuração de órgãos após procedimentos endoscópicos"),
                    _o("Preparo inadequado para realização do exame"),
                    _o(
                        "Sangramento durante ou após procedimentos endoscópicos levando à internação, reintervenção endoscópica e/ou cirúrgica"
                    ),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados a falhas ocorridas em laboratórios clínicos ou de patologia",
        (
            _c(
                "Problema ocorrido",
                (
                    _o("Coleta errada"),
                    _o("Falha na identificação de espécime / amostra"),
                    _o("Falha no acondicionamento de espécime / amostra"),
                    _o("Paciente errado"),
                    _o("Perda / extravio de espécime / amostra"),
                    _o("Processamento errado"),
                    _o("Resultado errado"),
                    _o("Troca de espécime / amostra"),
                    _o(
                        "Óbito ou lesão grave de paciente resultante de perda irrecuperável de amostra biológica insubstituível (Never event)",
                        NE,
                    ),
                    _o(
                        "Óbito ou lesão grave resultante de falha no acompanhamento ou na comunicação dos resultados de exames laboratoriais ou de patologia clínica (Never event)",
                        NE,
                    ),
                ),
            ),
            _c(
                "Em que fase do processo ocorreu o incidente / evento adverso?",
                (
                    _o("Fase analítica"),
                    _o("Fase pré-analítica"),
                    _o("Fase pós-analítica"),
                ),
            ),
        ),
    ),
    Tipo(
        "Incidentes relacionados à assistência à saúde envolvendo cateter / sonda / outros dispositivos",
        (
            _c(
                "Tipo de cateter / sonda / dispositivo",
                (
                    _o("Cateter venoso / arterial"),
                    _o("Dispositivo para incontinência urinária não invasivo"),
                    _o("Sonda / cateter de aspiração"),
                    _o("Sonda / cateter enteral"),
                    _o("Sonda / cateter gástrico"),
                    _o("Sonda / cateter vesical"),
                ),
            ),
            _c(
                "Problema ocorrido",
                (
                    _o("Embolia"),
                    _o("Flebite"),
                    _o("Hematoma durante tentativa de passagem de cateter"),
                    _o("Inapropriado para a função / calibre errado para o tipo de procedimento"),
                    _o("Infiltração / extravasamento de soluções próximo à região do cateter"),
                    _o("Inserção errada / local errado"),
                    _o("Isquemia local ou de extremidade"),
                    _o("Lesão acidental de vasos ou nervos durante passagem de cateter"),
                    _o("Obstrução"),
                    _o("Perda / deslocamento / desconexão acidental"),
                    _o("Perfuração de órgãos"),
                    _o("Pneumotórax durante a passagem do cateter"),
                    _o("Remoção traumática"),
                ),
            ),
        ),
    ),
    Tipo(
        "Lesão por pressão",
        (
            _c(
                "Classificação da lesão por pressão:",
                (
                    _o("Em membranas mucosas"),
                    _o("Estágio 1 (pele íntegra com eritema que não embranquece)"),
                    _o("Estágio 2 (perda parcial da espessura da pele com exposição da derme)"),
                    _o("Estágio 3 (perda total da espessura da pele) - Never event", NE),
                    _o("Estágio 4 (perda total da espessura da pele e perda tissular) - Never event", NE),
                    _o(
                        "Não Classificável (perda total da espessura da pele e perda tissular não visível) - Never event",
                        NE,
                    ),
                    _o(
                        "Tissular Profunda (descoloração vermelho escura, marrom ou púrpura, persistente e que não embranquece)"
                    ),
                ),
            ),
            _c(
                "Envolveu dispositivo para a saúde (cateteres, sondas ou equipamentos):",
                (
                    _o("Não"),
                    _o("Sim, cateter intravenoso"),
                    _o("Sim, sonda / cateter enteral"),
                    _o("Sim, sonda / cateter gástrico"),
                    _o("Sim, sonda / cateter retal"),
                    _o("Sim, sonda / cateter vesical"),
                    _o("Sim, tubo orotraqueal / traqueostomia / cateter / cânula nasal"),
                ),
            ),
        ),
    ),
    Tipo(
        "Queda do paciente",
        (
            _c(
                "Tipo de queda",
                (
                    _o("Desmaio"),
                    _o("Escorregar"),
                    _o("Perda do equilíbrio"),
                    _o("Tropeçar"),
                ),
            ),
            _c(
                "Queda envolvendo / local do incidente",
                (
                    _o("Banheiro"),
                    _o("Berço"),
                    _o("Cadeira / poltrona"),
                    _o("Cadeira de rodas"),
                    _o("Cadeira higiênica"),
                    _o("Cama / leito"),
                    _o("Consultório"),
                    _o("Corredor"),
                    _o("Enquanto transportado / apoiado por outro indivíduo"),
                    _o("Equipamento terapêutico / diagnóstico"),
                    _o("Escadas / degraus"),
                    _o("Incubadora"),
                    _o("Maca"),
                    _o("Mesa cirúrgica"),
                    _o("Própria altura"),
                    _o("Quarto / enfermaria"),
                    _o("Sala de espera"),
                    _o("Vaso sanitário"),
                ),
                multipla=True,
            ),
            _c(
                "Problema ocorrido",
                (
                    _o(
                        "Lesão grave associada à queda do paciente durante prestação de cuidados / atendimento (Never event)",
                        NE,
                    ),
                    _o(
                        "Óbito associado à queda do paciente durante prestação de cuidados / atendimento (Never event)",
                        NE,
                    ),
                ),
                obrigatorio=False,
            ),
        ),
    ),
    Tipo(
        "Tromboembolismo venoso (TEV)",
        (),
    ),
)

# As unidades que abrem quando o serviço de saúde é Hospital (seção 4).
UNIDADES: tuple[str, ...] = (
    "Hospital dia",
    "Ambulatório",
    "Centro cirúrgico ambulatorial",
    "Centro cirúrgico",
    "Sala de recuperação pós-anestésica",
    "Radiologia",
    "Laboratório de análises clínicas / microbiológicas / anatomia patológica",
    "Medicina nuclear",
    "Setores / Unidades de internação",
    "Serviço de diálise",
    "Serviço de cardiologia intervencionista",
    "Serviço de quimioterapia",
    "Serviços de transporte (ambulância)",
    "Unidade de Terapia Intensiva (adulto / pediátrico / neonatal)",
    "Urgência / Emergência",
    "Centro obstétrico",
    "Quarto PPP",
    "Alojamento conjunto",
    "Banco de leite humano / Posto de coleta de leite humano",
    "Serviço de endoscopia",
    "Demais setores",
)

_FATORES_DO_PACIENTE = "Fatores dirigidos ao paciente / familiar / acompanhante"
_FATORES_DO_PROFISSIONAL = "Fatores do Profissional"
_ATENUANTES_DO_PACIENTE = "Dirigidos ao paciente / familiar / acompanhante"
_ESTRATEGIAS = "Estratégias para a redução do risco"

SECOES: tuple[Secao, ...] = (
    Secao(
        2,
        "Consequências para o Paciente",
        (
            CampoDaSecao(
                "Selecione o grau do dano",
                ("Nenhum (incidente sem dano)", "Leve", "Moderado", "Grave", "Óbito em decorrência do evento adverso"),
                obrigatorio=True,
            ),
        ),
    ),
    Secao(
        3,
        "Características do Paciente",
        (
            CampoDaSecao("Sexo", ("Feminino", "Masculino")),
            CampoDaSecao(
                "Idade",
                (
                    "menos de 28 dias",
                    "de 29 dias a 1 ano",
                    "de 2 a 4 anos",
                    "de 5 a 11 anos",
                    "de 12 a 17 anos",
                    "de 18 a 25 anos",
                    "de 26 a 35 anos",
                    "de 36 a 45 anos",
                    "de 46 a 55 anos",
                    "de 56 a 65 anos",
                    "de 66 a 75 anos",
                    "de 76 a 85 anos",
                    "de 86 a 95 anos",
                    "acima de 95 anos",
                ),
                pergunta="Informe a idade do paciente no momento que ocorreu o evento adverso dentro do serviço de saúde:",
            ),
            CampoDaSecao("Raça/cor", ("Amarela", "Branca", "Indígena", "Parda", "Preta", "Não informado")),
            CampoDaSecao("Data da Internação/Atendimento"),
            CampoDaSecao(
                "Motivo da busca pelo serviço de saúde",
                (
                    "Diagnóstico",
                    "Gestação, parto ou puerpério",
                    "Prevenção",
                    "Procedimento estético",
                    "Reabilitação",
                    "Tratamento",
                ),
            ),
        ),
        obrigatoria=True,
    ),
    Secao(
        4,
        "Características do Incidente / Evento Adverso",
        (
            CampoDaSecao(
                "Origem do incidente / evento adverso",
                (
                    "Hospital",
                    "Ambulatório / Policlínicas / Clínicas",
                    "Centro de saúde / Unidade básica de saúde",
                    "Consultório individualizado",
                    "Serviço de hemoterapia",
                    "Radiologia / Serviço de diagnóstico por imagem",
                    "Laboratório de análises clínicas / microbiológicas / anatomia patológica",
                    "Medicina Nuclear",
                    "Serviço de diálise",
                    "Serviços ou instituições de saúde mental ou psiquiátrica",
                    "Serviço exclusivo de urgência / emergência (Ex.: UPA)",
                    "Serviço / Unidade móvel de urgência",
                    "Maternidade / Casas de parto",
                    "Serviço de odontologia",
                    "Farmácia / Drogaria",
                    "Serviço de atenção domiciliar",
                    "Clínica geriátrica / Unidade de internação geriátrica",
                    "Teleatendimento / Saúde digital",
                    "Serviço de endoscopia",
                    "Serviço de estética",
                ),
                pergunta="Em que serviço de saúde ocorreu o incidente / evento adverso?",
                obrigatorio=True,
            ),
            CampoDaSecao(
                "Unidade",
                UNIDADES,
                pergunta="Indique em que unidade ocorreu o incidente / evento adverso",
            ),
            CampoDaSecao(
                "Fase da Assistência",
                (
                    "Na consulta",
                    "Na admissão",
                    "Durante a prestação de cuidados",
                    "Na transferência para outra unidade ou para outro serviço de saúde",
                    "Na alta",
                    "No acompanhamento pós-alta",
                    "Não estava internado",
                ),
                pergunta="Em que fase da assistência ocorreu o incidente / evento adverso?",
                obrigatorio=True,
            ),
            CampoDaSecao(
                "Data do incidente / evento adverso",
                pergunta="Em que data ocorreu o incidente / evento adverso?",
                obrigatorio=True,
            ),
            CampoDaSecao(
                "Em que período ocorreu o incidente / evento adverso?",
                (
                    "Durante o dia (07:00h às 19:00h)",
                    "Durante a noite/madrugada (19:00h às 07:00h)",
                    "Não sei informar",
                ),
                obrigatorio=True,
            ),
        ),
    ),
    Secao(
        5,
        "Fatores Contribuintes",
        (
            CampoDaSecao(
                "Anexar relatório de investigação",
                orientacao="Selecionar 1 arquivo de até 4MB no formato “.pdf”",
            ),
            CampoDaSecao(
                "Fatores Cognitivos",
                (
                    "Percepção / compreensão",
                    "Resolução de problemas baseada em conhecimento",
                    "Correlação ilusória",
                    "Efeitos de Halo",
                ),
                grupo=_FATORES_DO_PROFISSIONAL,
            ),
            CampoDaSecao(
                "Fatores de Desempenho",
                (
                    "Erro técnico na execução",
                    "Baseado em regras",
                    "Seletividade",
                    "Parcialidade",
                    "Falta de habilidade",
                    "Doenças / Incapacidade física",
                ),
                grupo=_FATORES_DO_PROFISSIONAL,
            ),
            CampoDaSecao(
                "Fatores de Comportamento",
                (
                    "Problemas de atenção",
                    "Sobrecarga de trabalho / fadiga / exaustão",
                    "Excesso de confiança",
                    "Não cumprimento de normas / protocolos",
                    "Violação de rotinas estabelecidas pelo serviço de saúde",
                    "Infrações sistemáticas",
                    "Comportamento arriscado / imprudente",
                    "Comportamento negligente",
                    "Ato de sabotagem / criminal",
                    "Problemas com uso / abuso de substâncias",
                    "Fatores emocionais",
                ),
                grupo=_FATORES_DO_PROFISSIONAL,
            ),
            CampoDaSecao(
                "Fatores da Comunicação",
                (
                    "Método de comunicação",
                    "Ausência ou inadequada transmissão de informações durante a passagem de plantão",
                    "Problema na compreensão das orientações (escritas ou verbais)",
                    "Ausência de anotações (prontuário / ficha do paciente)",
                    "Informações ilegíveis (prontuário / ficha do paciente)",
                    "Dificuldades linguísticas",
                    "Literacia em saúde",
                    "Falha na comunicação - pessoas envolvidas",
                ),
            ),
            CampoDaSecao(
                _FATORES_DO_PACIENTE,
                (
                    "Percepção / compreensão",
                    "Problemas de atenção",
                    "Fadiga / exaustão",
                    "Excesso de confiança",
                    "Não cumprimento de orientações",
                    "Comportamento de risco",
                    "Comportamento negligente",
                    "Ato de sabotagem / criminal",
                    "Dificuldades linguísticas",
                    "Dificuldade de compreensão das orientações de saúde",
                    "Problemas com uso / abuso de substâncias",
                    "Fatores emocionais",
                    "Condições clínicas",
                ),
            ),
            CampoDaSecao(
                "Fatores do Trabalho / Ambiente",
                (
                    "Infraestrutura / ambiente físico",
                    "Ausência de barreiras físicas",
                    "Interrupções / barulho excessivo",
                    "Afastado ou a longa distância do serviço",
                    "Avaliação de risco ambiental / avaliação de segurança",
                    "Manutenção, design e disponibilidade de equipamentos",
                ),
            ),
            CampoDaSecao(
                "Fatores Organizacionais",
                (
                    "Problemas relacionados aos protocolos / políticas / procedimentos / processos",
                    "Decisões organizacionais / cultura",
                    "Organização das equipes",
                    "Gestão de recursos humanos / Dimensionamento de pessoal",
                    "Gestão de recursos financeiros",
                    "Gestão de recursos materiais e equipamentos",
                    "Apoio administrativo e gerencial",
                ),
            ),
            CampoDaSecao(
                "Fatores Externos",
                (
                    "Ambiente natural",
                    "Produtos, tecnologia e infraestruturas",
                    "Serviços, sistemas e políticas de saúde",
                ),
            ),
        ),
    ),
    Secao(
        6,
        "Consequências Organizacionais",
        (
            CampoDaSecao(
                "Consequências Organizacionais",
                (
                    "Dano à propriedade",
                    "Aumento dos recursos necessários para o paciente",
                    "Atenção da mídia",
                    "Reclamação formal",
                    "Reputação comprometida",
                    "Implicações legais",
                    "Aumento de gastos financeiros institucionais",
                    "Não houve consequências",
                ),
            ),
        ),
    ),
    Secao(
        7,
        "Detecção",
        (
            CampoDaSecao(
                "Como foi identificado o incidente / evento adverso",
                (
                    "Avaliação proativa de riscos",
                    "Por meio de máquina / sistema / alteração ambiental / alarme",
                    "Por meio de uma contagem / auditoria / revisão",
                    "Reconhecimento do erro",
                    "Por alteração do estado do paciente / exame físico do paciente",
                    "Na realização de um novo teste ou exame",
                    "Relato do paciente / familiar / cuidador / acompanhante",
                ),
            ),
            CampoDaSecao(
                "Pessoas envolvidas na detecção do incidente / evento adverso",
                (
                    "Próprio paciente",
                    "Outro paciente",
                    "Familiar / Cuidador / Amigo / Visitante",
                    "Voluntário",
                    "Pessoa de assistência espiritual",
                    "Profissional de saúde",
                    "Profissional do serviço (exceto profissional de saúde)",
                ),
            ),
        ),
    ),
    Secao(
        8,
        "Fatores Atenuantes do Dano",
        (
            CampoDaSecao(
                _ATENUANTES_DO_PACIENTE,
                (
                    "Pedido de ajuda / envolvimento do paciente em processos de melhoria",
                    "Empreendidas medidas de gestão / tratamento / cuidado",
                    "Paciente encaminhado ao serviço / assistência necessária",
                    "Explicação / informação para o paciente",
                    "Pedido de desculpas",
                    "Disclosure",
                ),
            ),
            CampoDaSecao(
                "Dirigidos ao profissional",
                (
                    "Boa supervisão / liderança",
                    "Bom trabalho de equipe",
                    "Comunicação efetiva",
                    "Formação de pessoas-chave",
                    "Boa sorte / casualidade",
                    "Reconhecimento da ocorrência e notificação",
                    "Treinamento / capacitação das equipes",
                    "Participação ativa no processo de investigação",
                    "Execução do plano de ação elaborado pela instituição",
                ),
            ),
            CampoDaSecao(
                "Dirigidos à organização",
                (
                    "Protocolo eficaz disponível",
                    "Corrigido erro de documentação",
                    "Gestão / produto / equipamento e disponibilidade de instrumento / acessibilidade",
                    "Capacitação para implementação dos protocolos institucionais",
                ),
            ),
            CampoDaSecao(
                "Dirigidos a um agente",
                (
                    "Melhoria nas medidas de segurança / ambiente físico",
                    "Corrigido o erro de utilização do equipamento / produto",
                ),
            ),
        ),
    ),
    Secao(
        9,
        "Ações de Melhoria",
        (
            CampoDaSecao(
                "Relacionadas ao paciente",
                (
                    "Gestão da doença",
                    "Gestão da lesão",
                    "Gestão da incapacidade",
                    "Compensação",
                    "Revelação / desculpa pública / disclosure / pedido de desculpas",
                    "Ainda não foram realizadas ações de melhoria",
                ),
            ),
            CampoDaSecao(
                "Relacionadas à organização",
                (
                    "Gestão da mídia / relações públicas",
                    "Gestão de reclamações",
                    "Gestão de ação judicial / riscos",
                    "Gestão do stress / acompanhamento psicológico para os profissionais",
                    "Notificação local",
                    "Indenização",
                    "Reconciliação / mediação",
                    "Mudança da cultura organizacional",
                    "Formação / treinamento das equipes",
                    "Discussão sistemática dos incidentes / eventos adversos com equipes e gestores do serviço",
                    "Ainda não foram realizadas ações de melhoria",
                ),
            ),
        ),
    ),
    Secao(
        10,
        "Ações para reduzir o risco",
        (
            CampoDaSecao(
                "Anexar plano de ação elaborado",
                orientacao='Selecionar arquivo(s) de até 4MB no formato ".pdf"',
            ),
            CampoDaSecao(
                _ESTRATEGIAS,
                (
                    "Ainda não foram adotadas ações para reduzir o risco",
                    "As estratégias para a redução do risco estão em execução",
                    "Todas as estratégias previstas no plano de ação já foram implementadas",
                ),
            ),
            CampoDaSecao(
                _FATORES_DO_PACIENTE,
                (
                    "Disponibilização de cuidados / apoio adequado",
                    "Disponibilização de instrução / orientações para o paciente / familiar / acompanhante",
                    "Disponibilização de protocolos de apoio à decisão",
                    "Disponibilização de equipamento de monitorização",
                    "Disponibilização de espaço para inclusão de pacientes em conselhos consultivos",
                ),
                grupo=_ESTRATEGIAS,
            ),
            CampoDaSecao(
                "Fatores dirigidos ao Profissional",
                (
                    "Formação / capacitação",
                    "Orientação",
                    "Supervisão / assistência",
                    "Estratégias para gestão da fadiga / exaustão",
                    "Disponibilidade de checklist / protocolos / políticas",
                    "Número de profissionais adequado à demanda",
                ),
                grupo=_ESTRATEGIAS,
            ),
            CampoDaSecao(
                "Fatores Ambientais / Organizacionais",
                (
                    "Ambiente físico adequado às necessidades",
                    "Providenciar acesso a um serviço",
                    "Efetuar avaliações de risco / análise de causa-raiz",
                    "Cumprir códigos / especificações / regulamentos",
                    "Disponibilizar o rápido acesso a protocolos / políticas / apoio à decisão",
                    "Melhoria da liderança / orientação",
                    "Adequação dos profissionais às tarefas / aptidões",
                    "Melhoria da cultura de segurança",
                    "Realização de auditorias com feedback para as equipes",
                    "Melhoria na estrutura organizacional",
                    "Melhoria nos processos de trabalho",
                    "Criação de comitês e ambientes de discussão de melhorias com pacientes / familiares / cuidadores",
                ),
                grupo=_ESTRATEGIAS,
            ),
        ),
    ),
)


def tipo(nome: str) -> Tipo:
    """O tipo pelo nome exato da tela. Nome que não é da tela levanta KeyError."""
    for t in TIPOS:
        if t.nome == nome:
            return t
    raise KeyError(nome)


def never_events() -> tuple[str, ...]:
    """O texto das opções never event, na ordem da tela, sublistas incluídas."""

    def da_opcao(opcao: Opcao) -> list[str]:
        textos = [opcao.texto] if opcao.never_event else []
        for filha in opcao.sublista:
            textos.extend(da_opcao(filha))
        return textos

    return tuple(texto for t in TIPOS for c in t.campos for o in c.opcoes for texto in da_opcao(o))
