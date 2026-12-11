"use client";

// A barra de ferramentas das três abas de Pendências no visual novo (issue
// #2406, o `ferramentas()` do site do diretor): à esquerda o "De quem" e os
// filtros de hoje em pílula, só para quem já os tem; à direita a busca. No
// celular os filtros ficam atrás do botão "Filtros" e a busca fica à vista.

import type { CSSProperties } from "react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Busca } from "@/components/ui/Busca";
import { FiltroEmPilula, type OpcaoDoFiltro } from "@/components/ui/FiltroEmPilula";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";

import { EtiquetaDaReuniao } from "../EtiquetaDaReuniao";
import { FiltrosNoCelular } from "../FiltrosNoCelular";
import { LIMITE_DA_LISTA, type DeQuem, type ModuloDasPendencias } from "./usePendenciasDoModulo";

const DE_QUEM: readonly OpcaoDoFiltro[] = [
  { valor: "meu", texto: "No meu nome" },
  { valor: "reunioes", texto: "Das minhas Reuniões" },
  { valor: "todas", texto: "Todas" },
];

const CRITICAS: readonly OpcaoDoFiltro[] = [
  { valor: "sim", texto: "Só as críticas" },
  { valor: "nao", texto: "Todas" },
];

const PILULA_DE_DATA =
  "inline-flex max-w-full items-center gap-(--espaco-2) px-(--espaco-3) h-(--altura-campo) max-md:h-(--altura-aba-celular) " +
  "rounded-(--raio) border-solid border-(length:--espessura-borda) bg-(--cor-superficie)";

const ROTULO_DA_PILULA: CSSProperties = {
  font: "var(--texto-rotulo)",
  letterSpacing: "var(--entreletra-caixa-alta)",
  textTransform: "uppercase",
  color: "var(--cor-texto-secundario)",
  whiteSpace: "nowrap",
};

/** O prazo de/até, na mesma pílula dos outros filtros, com o seletor de data do navegador. */
function FiltroDePrazo({ id, rotulo, valor, aoMudar }: { id: string; rotulo: string; valor: string; aoMudar: (v: string) => void }) {
  return (
    <label
      htmlFor={id}
      className={PILULA_DE_DATA}
      style={{ borderColor: valor ? "var(--cor-acao)" : "var(--cor-borda-controle)" }}
    >
      <span style={ROTULO_DA_PILULA}>{rotulo}:</span>
      <input
        id={id}
        type="date"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        className="min-w-0 border-0 bg-transparent"
        style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}
      />
    </label>
  );
}

export function BarraDasPendencias({ modulo }: { modulo: ModuloDasPendencias }) {
  const { filtros, mudarFiltros, superAdmin, participantes, facilitadores } = modulo;
  const estreita = useTelaEstreita();
  const setores = Array.from(new Set(participantes.map((p) => p.setor).filter((s): s is string => Boolean(s))))
    .sort()
    .map((s) => ({ valor: s, texto: s }));
  const algumFiltro = Boolean(
    filtros.setor.length ||
      filtros.responsavel.length ||
      filtros.facilitador.length ||
      filtros.prazo_de ||
      filtros.prazo_ate ||
      filtros.criticas ||
      filtros.reuniao,
  );

  const filtrosDaEsquerda = (
    <div data-filtros-da-barra="" className="flex flex-wrap items-center gap-(--espaco-2) min-w-0 md:flex-1">
      <FiltroEmPilula
        rotulo="De quem"
        opcoes={DE_QUEM}
        valor={filtros.de}
        aoEscolher={(valor) => mudarFiltros({ de: valor as DeQuem })}
      />
      {superAdmin && (
        <FiltroEmPilula
          rotulo="Setor"
          multiplo
          opcoes={setores}
          valores={filtros.setor}
          todos="Todos os setores"
          aoMudar={(setor) => mudarFiltros({ setor, responsavel: [] })}
        />
      )}
      {superAdmin && (
        <FiltroEmPilula
          rotulo="Responsável"
          multiplo
          opcoes={participantes
            .filter((p) => !filtros.setor.length || (p.setor && filtros.setor.includes(p.setor)))
            .map((p) => ({ valor: p.id, texto: p.nome_completo || "Sem nome" }))}
          valores={filtros.responsavel}
          todos="Equipe inteira"
          aoMudar={(responsavel) => mudarFiltros({ responsavel })}
        />
      )}
      <FiltroEmPilula
        rotulo="Facilitador"
        multiplo
        opcoes={facilitadores.map((f) => ({ valor: f.id, texto: f.nome_completo }))}
        valores={filtros.facilitador}
        todos="Todos"
        aoMudar={(facilitador) => mudarFiltros({ facilitador })}
      />
      <FiltroDePrazo
        id="filtro-prazo-de"
        rotulo="A partir de"
        valor={filtros.prazo_de}
        aoMudar={(prazo_de) => mudarFiltros({ prazo_de })}
      />
      <FiltroDePrazo
        id="filtro-prazo-ate"
        rotulo="Até"
        valor={filtros.prazo_ate}
        aoMudar={(prazo_ate) => mudarFiltros({ prazo_ate })}
      />
      {filtros.criticas && (
        <FiltroEmPilula
          rotulo="Críticas"
          opcoes={CRITICAS}
          valor="sim"
          aoEscolher={(valor) => mudarFiltros({ criticas: valor === "sim" })}
        />
      )}
      {filtros.reuniao && (
        <EtiquetaDaReuniao idReuniao={filtros.reuniao} onTirar={() => mudarFiltros({ reuniao: "" })} />
      )}
      {algumFiltro && (
        <Botao
          variante="texto"
          tamanho={estreita ? "celular" : "linha"}
          onClick={() =>
            mudarFiltros({
              setor: [],
              responsavel: [],
              facilitador: [],
              prazo_de: "",
              prazo_ate: "",
              criticas: false,
              reuniao: "",
            })
          }
        >
          Limpar os filtros
        </Botao>
      )}
    </div>
  );

  // A busca fica à direita, na linha do "De quem" (a captura): a barra não
  // quebra, e o bloco dos filtros ocupa o que sobra e quebra dentro dele, em
  // vez de pedir a largura de todas as pílulas e empurrar a busca para baixo.
  return (
    <div className="flex flex-col gap-(--espaco-3)">
      <div
        data-barra-de-ferramentas=""
        className="flex items-start justify-between gap-(--espaco-3) max-md:flex-col max-md:items-stretch"
      >
        <FiltrosNoCelular>{filtrosDaEsquerda}</FiltrosNoCelular>
        <div data-busca-da-barra="" className="w-full md:w-85 md:shrink-0">
          <Busca rotulo="Buscar por título, pessoa ou setor" valor={modulo.busca} aoMudar={modulo.setBusca} />
        </div>
      </div>
      {modulo.total > LIMITE_DA_LISTA && (
        <Aviso estado="atencao" titulo="A lista veio cortada">
          {`Mostrando ${modulo.todas.length} de ${modulo.total} Pendências. Use os filtros para refinar a busca e não deixar nenhuma de fora.`}
        </Aviso>
      )}
    </div>
  );
}
