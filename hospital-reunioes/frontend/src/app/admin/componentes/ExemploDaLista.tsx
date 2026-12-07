"use client";

// O miolo da seção Linha de lista da vitrine (issue #2398, PRD #2342, ADR
// 0118), como o `componentes.html` do pacote do diretor mostra: os quatro
// cabeçalhos de grupo, um por etapa, e uma fila em grupos com selos de
// vários níveis. A ação cheia cai sozinha na primeira linha vencida.

import { CabecalhoDeGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { ListaDeLinhas, type GrupoDaLista } from "@/components/ui/ListaDeLinhas";

const LEGENDA = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" } as const;
const TITULO_DO_BLOCO = { font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" } as const;

const nada = () => {};

const GRUPOS: readonly GrupoDaLista[] = [
  {
    chave: "validacao",
    titulo: "Aguardando validação",
    etapa: "aguarda-comecar",
    itens: [
      {
        chave: "1",
        nivel: 5,
        situacao: "Vencido há 12 dias",
        titulo: "Manifestação sobre tempo de espera",
        contexto: "Ouvidoria · Emergência",
        etiqueta: <Etiqueta>Reclamação</Etiqueta>,
        acao: { rotulo: "Validar", aoClicar: nada },
        aoAbrirMaisOpcoes: nada,
      },
      {
        chave: "2",
        nivel: 4,
        situacao: "Vence hoje",
        titulo: "Revisão do procedimento de higienização das salas do centro cirúrgico",
        contexto: "Qualidade · Centro Cirúrgico",
        acao: { rotulo: "Revisar", aoClicar: nada },
        aoAbrirMaisOpcoes: nada,
      },
    ],
  },
  {
    chave: "area",
    titulo: "Com a área",
    etapa: "em-andamento",
    itens: [
      {
        chave: "3",
        nivel: 5,
        situacao: "Vencido há 2 dias",
        titulo: "Queda de paciente no corredor",
        contexto: "NSP · Internação",
        etiqueta: <Etiqueta tom="alerta">Moderada</Etiqueta>,
        acao: { rotulo: "Cobrar", aoClicar: nada },
        aoAbrirMaisOpcoes: nada,
      },
      {
        chave: "4",
        nivel: 2,
        situacao: "No prazo",
        titulo: "Elogio à equipe da recepção",
        contexto: "Ouvidoria · Recepção",
        etiqueta: <Etiqueta tom="sucesso">Elogio</Etiqueta>,
        acao: { rotulo: "Encaminhar", aoClicar: nada },
      },
    ],
  },
];

export function ExemploDaLista() {
  return (
    <>
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Cabeçalho de grupo</h3>
        <p style={LEGENDA}>
          A cor vem da etapa do grupo. Aguarda começar em amarelo, em andamento em azul, pronto para
          concluir em verde e encerrado em cinza. Grupo que não é etapa fica neutro.
        </p>
        <div className="flex flex-col gap-2">
          <CabecalhoDeGrupo etapa="pronto-para-concluir" titulo="Aguardando o seu encerramento" contador={2} />
          <CabecalhoDeGrupo etapa="aguarda-comecar" titulo="Aguardando validação" contador={3} />
          <CabecalhoDeGrupo etapa="em-andamento" titulo="Com a área" contador={4} />
          <CabecalhoDeGrupo etapa="encerrado" titulo="Encerrados" contador={2} />
          <CabecalhoDeGrupo titulo="Emergência" contador={5} />
        </div>
      </div>
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Fila em grupos</h3>
        <p style={LEGENDA}>
          Selo e botão com a largura do rótulo mais longo da lista, de 96 a 152 px. A ação cheia fica só
          na primeira linha vencida. Abaixo de 768 px cada linha vira um cartão, com o verbo na largura
          toda.
        </p>
        <ListaDeLinhas rotulo="Fila de exemplo" grupos={GRUPOS} />
      </div>
    </>
  );
}
