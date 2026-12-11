"use client";

/**
 * A linha de filtros do Quadro e das Entregas no visual novo (issue #2414,
 * `PLATAFORMA.md` 4.13): os filtros em pílula ("TIPO: BUG E MELHORIA") e a
 * busca à direita, num cartão claro. O que o app tem e a referência não (o
 * recorte Para mim, Minhas, Todas; o Só envio falhou; o Mostrar as que não
 * serão feitas) entra como mais duas pílulas na mesma linha, Ver e Mostrar.
 * No celular, tudo fica atrás do botão "Filtros" (`FiltrosAtrasDoBotao`).
 */

import { X } from "lucide-react";

import { Busca } from "@/components/ui/Busca";
import { FiltroEmPilula, type OpcaoDoFiltro } from "@/components/ui/FiltroEmPilula";
import { FiltrosAtrasDoBotao } from "@/components/ui/FiltrosAtrasDoBotao";

import {
  CLASSIFICACAO_ROTULO,
  type Classificacao,
  type Desenvolvedor,
  ETAPA_ROTULO,
  type EtapaDemanda,
  ORIGEM_ROTULO,
  type Origem,
  type Projeto,
} from "./demandas";

export const BUSCAR_PELO_TITULO_OU_NUMERO = "Buscar pelo título ou número";

/** As escolhas da pílula Mostrar: só as que a tela tem para quem está logado. */
export type Mostrar = "envio_falhou" | "nao_sera_feita";

export type Recorte = "para_mim" | "minhas" | "todas";

const RECORTES: OpcaoDoFiltro[] = [
  { valor: "para_mim", texto: "Para mim" },
  { valor: "minhas", texto: "Minhas" },
  { valor: "todas", texto: "Todas" },
];

function opcoes<T extends string>(rotulos: Record<T, string>, todos: string): OpcaoDoFiltro[] {
  return [{ valor: "", texto: todos }, ...(Object.keys(rotulos) as T[]).map((valor) => ({ valor, texto: rotulos[valor] }))];
}

const OPCOES_DE_TIPO = opcoes<Classificacao>(CLASSIFICACAO_ROTULO, "Bug e Melhoria");
const OPCOES_DE_ORIGEM = opcoes<Origem>(ORIGEM_ROTULO, "Toda origem");
const OPCOES_DE_ETAPA = opcoes<EtapaDemanda>(ETAPA_ROTULO, "Toda etapa");

interface FiltrosDaTecnologiaProps {
  busca: string;
  aoBuscar: (texto: string) => void;
  tipo: Classificacao | null;
  aoEscolherTipo: (tipo: Classificacao | null) => void;
  /** Sem a Etapa no Quadro largo: lá ela é a coluna (ADR 0090, decisão 8). */
  etapa?: { valor: EtapaDemanda | null; aoEscolher: (etapa: EtapaDemanda | null) => void };
  origem: Origem | null;
  aoEscolherOrigem: (origem: Origem | null) => void;
  projeto: Projeto | null;
  aoEscolherProjeto: (projeto: Projeto | null) => void;
  projetos: readonly { valor: Projeto; nome: string }[];
  /** Responsável e Ver: só para o Desenvolvedor. */
  responsavel?: { valor: string | null; aoEscolher: (id: string | null) => void; desenvolvedores: Desenvolvedor[] };
  recorte?: { valor: Recorte | null; aoEscolher: (recorte: Recorte) => void };
  /** O que a pílula Mostrar oferece; vazio, ela não aparece. */
  mostrarOpcoes: readonly Mostrar[];
  mostrar: readonly Mostrar[];
  aoMostrar: (escolhas: Mostrar[]) => void;
  filtroAtivo: boolean;
  aoLimpar: () => void;
}

const ROTULO_DO_MOSTRAR: Record<Mostrar, string> = {
  envio_falhou: "Só envio falhou",
  nao_sera_feita: "As que não serão feitas",
};

export function FiltrosDaTecnologia(props: FiltrosDaTecnologiaProps) {
  const todosOsProjetos = props.projetos.length === 2 ? "Os dois projetos" : "Todos os projetos";
  return (
    <div className="flex flex-wrap items-center gap-(--espaco-2)">
      <FiltrosAtrasDoBotao>
        <FiltroEmPilula
          rotulo="Tipo"
          opcoes={OPCOES_DE_TIPO}
          valor={props.tipo ?? ""}
          aoEscolher={(valor) => props.aoEscolherTipo((valor || null) as Classificacao | null)}
        />
        {props.etapa && (
          <FiltroEmPilula
            rotulo="Etapa"
            opcoes={OPCOES_DE_ETAPA}
            valor={props.etapa.valor ?? ""}
            aoEscolher={(valor) => props.etapa?.aoEscolher((valor || null) as EtapaDemanda | null)}
          />
        )}
        <FiltroEmPilula
          rotulo="Origem"
          opcoes={OPCOES_DE_ORIGEM}
          valor={props.origem ?? ""}
          aoEscolher={(valor) => props.aoEscolherOrigem((valor || null) as Origem | null)}
        />
        <FiltroEmPilula
          rotulo="Projeto"
          opcoes={[{ valor: "", texto: todosOsProjetos }, ...props.projetos.map((p) => ({ valor: p.valor, texto: p.nome }))]}
          valor={props.projeto ?? ""}
          aoEscolher={(valor) => props.aoEscolherProjeto(valor || null)}
        />
        {props.responsavel && props.responsavel.desenvolvedores.length > 0 && (
          <FiltroEmPilula
            rotulo="Responsável"
            opcoes={[
              { valor: "", texto: "Todos" },
              ...props.responsavel.desenvolvedores.map((d) => ({ valor: d.id, texto: d.nome })),
            ]}
            valor={props.responsavel.valor ?? ""}
            aoEscolher={(valor) => props.responsavel?.aoEscolher(valor || null)}
          />
        )}
        {props.recorte && (
          <FiltroEmPilula
            rotulo="Ver"
            opcoes={RECORTES}
            valor={props.recorte.valor ?? "minhas"}
            aoEscolher={(valor) => props.recorte?.aoEscolher(valor as Recorte)}
          />
        )}
        {props.mostrarOpcoes.length > 0 && (
          <FiltroEmPilula
            rotulo="Mostrar"
            multiplo
            todos="O de sempre"
            opcoes={props.mostrarOpcoes.map((valor) => ({ valor, texto: ROTULO_DO_MOSTRAR[valor] }))}
            valores={props.mostrar}
            aoMudar={(valores) => props.aoMostrar(valores as Mostrar[])}
          />
        )}
        {props.filtroAtivo && (
          <button
            type="button"
            onClick={props.aoLimpar}
            className="inline-flex items-center gap-1 text-(--cor-acao) hover:underline"
            style={{ font: "var(--texto-rotulo)" }}
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
            Limpar filtros
          </button>
        )}
        <div className="min-w-0 md:ml-auto md:w-72">
          <Busca rotulo={BUSCAR_PELO_TITULO_OU_NUMERO} valor={props.busca} aoMudar={props.aoBuscar} />
        </div>
      </FiltrosAtrasDoBotao>
    </div>
  );
}
