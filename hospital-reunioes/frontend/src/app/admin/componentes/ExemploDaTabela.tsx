"use client";

// O exemplo da tabela na vitrine (issue #2394): a definição das colunas leva
// função de célula, que não atravessa do servidor para o cliente, por isso o
// exemplo inteiro mora num componente do cliente. Dados inventados.

import type { CSSProperties } from "react";

import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";

type Estado = "sucesso" | "alerta" | "critico";

interface Exemplo {
  id: string;
  assunto: string;
  setor: string;
  dias: number;
  situacao: { estado: Estado; rotulo: string };
}

const LINHAS: readonly Exemplo[] = [
  { id: "1", assunto: "Revisar o fluxo de alta", setor: "Internação", dias: 12, situacao: { estado: "sucesso", rotulo: "Em dia" } },
  { id: "2", assunto: "Atualizar a escala do plantão", setor: "Emergência", dias: 2, situacao: { estado: "alerta", rotulo: "Vence em breve" } },
  { id: "3", assunto: "Responder a manifestação", setor: "Ouvidoria", dias: -3, situacao: { estado: "critico", rotulo: "Vencida" } },
];

const CAIXA_ALTA: CSSProperties = {
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
};

function Selo({ estado, rotulo }: Exemplo["situacao"]) {
  return (
    <span
      className="inline-flex items-center justify-center"
      style={{
        ...CAIXA_ALTA,
        minHeight: "var(--altura-selo)",
        minWidth: "var(--largura-selo-min)",
        padding: "0 var(--espaco-3)",
        borderRadius: "var(--raio-pequeno)",
        background: `var(--cor-${estado}-fundo)`,
        border: `var(--espessura-borda) solid var(--cor-${estado}-borda)`,
        color: `var(--cor-${estado}-texto)`,
      }}
    >
      {rotulo}
    </span>
  );
}

const COLUNAS: readonly ColunaDaTabela<Exemplo>[] = [
  { chave: "assunto", titulo: "Assunto", celula: (l) => l.assunto },
  { chave: "setor", titulo: "Setor", celula: (l) => l.setor },
  { chave: "dias", titulo: "Dias para o prazo", tipo: "numero", celula: (l) => l.dias },
  { chave: "situacao", titulo: "Situação", tipo: "elementos", celula: (l) => <Selo {...l.situacao} /> },
  {
    chave: "acao",
    titulo: "Ação",
    tipo: "acao",
    celula: () => (
      <button
        type="button"
        className="min-h-(--altura-botao-celular) md:min-h-(--altura-botao-linha)"
        style={{
          ...CAIXA_ALTA,
          padding: "0 var(--espaco-3)",
          borderRadius: "var(--raio)",
          border: "var(--espessura-borda) solid var(--cor-acao)",
          background: "var(--cor-superficie)",
          color: "var(--cor-acao)",
        }}
      >
        Abrir
      </button>
    ),
  },
];

export function ExemploDaTabela() {
  return (
    <Tabela
      legenda="Exemplo de pendências"
      colunas={COLUNAS}
      linhas={LINHAS}
      chaveDaLinha={(linha) => linha.id}
    />
  );
}
