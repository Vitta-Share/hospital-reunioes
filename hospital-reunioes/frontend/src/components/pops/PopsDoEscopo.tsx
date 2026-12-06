"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";

import { Botao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { useLarguraEnxuta } from "@/components/ui/ListaDeLinhas";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import type { ColunaDaTabela } from "@/components/ui/Tabela";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import {
  ESTADOS,
  ESTADOS_COM_DOCUMENTO,
  ESTADOS_EXCLUIVEIS,
  ESTADOS_PAPEIS_EDITAVEIS,
} from "@/lib/pops/estados";
import {
  nivelDoServidor,
  ROTULO_DA_CRITICIDADE,
  SITUACAO_DA_VERSAO,
  SITUACAO_SEM_VERSAO,
  TOM_DA_CRITICIDADE,
} from "@/lib/pops/selo";
import type { EstadoVersaoPop, Pop } from "@/types";

import { TabelaDosPops } from "./TabelaDosPops";

interface PopsDoEscopoProps {
  /** Os POPs já filtrados pela etapa escolhida. */
  pops: readonly Pop[];
  carregando: boolean;
  estado: EstadoVersaoPop | null;
  aoFiltrar: (estado: EstadoVersaoPop | null) => void;
  participanteId: string | null;
  superadmin: boolean;
  nomePorId: ReadonlyMap<string, string>;
  aoCriar: () => void;
  aoEditarPapeis: (pop: Pop) => void;
  aoExcluir: (pop: Pop) => void;
  aoVerPdf: (pop: Pop) => void;
  aoBaixarPdf: (pop: Pop) => void;
}

const LEGENDA = "POPs do meu escopo";

function situacaoDoPop(pop: Pop): string {
  return pop.versao ? SITUACAO_DA_VERSAO[pop.versao.estado] : SITUACAO_SEM_VERSAO;
}

/**
 * Os POPs do escopo no visual novo (issue #2412, ADR 0118): a tabela do design
 * system com o selo de situação na primeira coluna, todos da mesma largura;
 * no celular cada POP vira cartão e os filtros ficam atrás do botão Filtros.
 * As regras de quem vê qual ação são as mesmas da tela de hoje; o servidor
 * garante os 403 e 400 de qualquer forma.
 */
export function PopsDoEscopo({
  pops,
  carregando,
  estado,
  aoFiltrar,
  participanteId,
  superadmin,
  nomePorId,
  aoCriar,
  aoEditarPapeis,
  aoExcluir,
  aoVerPdf,
  aoBaixarPdf,
}: PopsDoEscopoProps) {
  const router = useRouter();
  const estreita = useTelaEstreita();
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const idDosFiltros = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const larguraDoSelo = useLarguraEnxuta(pops.map(situacaoDoPop), raiz);

  /** O verbo da linha: a etapa que é da pessoa, ou ler a Versão. */
  function verbo(pop: Pop): { rotulo: string; destino: string } | null {
    const etapa = pop.versao?.estado;
    if (participanteId === pop.elaborador_id && (etapa === "A_ELABORAR" || etapa === "EM_ELABORACAO")) {
      return { rotulo: "Elaborar", destino: `/pops/${pop.id}/elaboracao` };
    }
    if (etapa && ESTADOS_COM_DOCUMENTO.includes(etapa)) {
      const minhaEtapa =
        (participanteId === pop.revisor_id && etapa === "EM_REVISAO" && "Revisar") ||
        (participanteId === pop.validador_id && etapa === "EM_VALIDACAO" && "Validar") ||
        "Ver";
      return { rotulo: minhaEtapa, destino: `/pops/${pop.id}/versao` };
    }
    return null;
  }

  function acoes(pop: Pop) {
    const etapa = pop.versao?.estado;
    const principal = verbo(pop);
    const comDocumento = etapa !== undefined && ESTADOS_COM_DOCUMENTO.includes(etapa);
    return (
      <div className="flex flex-wrap items-center justify-end gap-(--espaco-2) max-md:flex-col max-md:items-stretch">
        {principal && (
          <Botao variante="contorno" tamanho="linha" onClick={() => router.push(principal.destino)}>
            {principal.rotulo}
          </Botao>
        )}
        {etapa && ESTADOS_PAPEIS_EDITAVEIS.includes(etapa) && (
          <Botao variante="texto" tamanho="linha" onClick={() => aoEditarPapeis(pop)}>
            Papéis
          </Botao>
        )}
        {comDocumento && (
          <Botao variante="texto" tamanho="linha" onClick={() => aoVerPdf(pop)}>
            Ver PDF
          </Botao>
        )}
        {comDocumento && (
          <Botao variante="texto" tamanho="linha" onClick={() => aoBaixarPdf(pop)}>
            Baixar PDF
          </Botao>
        )}
        {superadmin && (!etapa || ESTADOS_EXCLUIVEIS.includes(etapa)) && (
          <Botao variante="destrutivo" tamanho="linha" onClick={() => aoExcluir(pop)}>
            Excluir
          </Botao>
        )}
      </div>
    );
  }

  const colunas: ColunaDaTabela<Pop>[] = [
    {
      chave: "situacao",
      titulo: "Situação",
      tipo: "elementos",
      celula: (pop) => (
        <SeloDeSituacao nivel={nivelDoServidor(pop.nivel_do_prazo)} rotulo={situacaoDoPop(pop)} largura={larguraDoSelo} />
      ),
    },
    {
      chave: "pop",
      titulo: "POP",
      celula: (pop) => (
        <span className="flex flex-col">
          <span>{pop.nome}</span>
          <span style={LEGENDA_DA_LINHA}>{pop.codigo}</span>
        </span>
      ),
    },
    { chave: "setor", titulo: "Setor", celula: (pop) => pop.setor_sigla || "-" },
    { chave: "versao", titulo: "Versão", celula: (pop) => (pop.versao ? `v${pop.versao.numero_versao}` : "-") },
    {
      chave: "criticidade",
      titulo: "Criticidade",
      tipo: "elementos",
      celula: (pop) => (
        <Etiqueta tom={TOM_DA_CRITICIDADE[pop.criticidade]}>{ROTULO_DA_CRITICIDADE[pop.criticidade]}</Etiqueta>
      ),
    },
    {
      chave: "elaborador",
      titulo: "Elaborador",
      celula: (pop) => nomePorId.get(pop.elaborador_id) || pop.elaborador_id,
    },
    { chave: "acoes", titulo: "Ações", tipo: "acao", celula: acoes },
  ];

  const filtros = (
    <div
      id={idDosFiltros}
      role="group"
      aria-label="Filtrar pela etapa"
      className="flex flex-wrap gap-(--espaco-2) max-md:flex-col max-md:items-stretch"
    >
      <Chip ativo={estado === null} aoClicar={() => aoFiltrar(null)}>
        Todos
      </Chip>
      {ESTADOS.map((e) => (
        <Chip key={e} ativo={estado === e} aoClicar={() => aoFiltrar(estado === e ? null : e)}>
          {SITUACAO_DA_VERSAO[e]}
        </Chip>
      ))}
    </div>
  );

  return (
    <div ref={raiz} className="flex flex-col gap-(--espaco-4)">
      <div className="flex flex-wrap items-center justify-between gap-(--espaco-3)">
        <div>
          <h2 style={{ font: "var(--texto-titulo-secao)", color: "var(--cor-texto-titulo)" }}>{LEGENDA}</h2>
          <p style={LEGENDA_DA_LINHA}>Código travado pelo sistema · Versão 1.0 nasce em A elaborar</p>
        </div>
        <Botao variante="contorno" onClick={aoCriar} className="max-md:w-full">
          Criar novo POP
        </Botao>
      </div>

      {estreita ? (
        <div className="flex flex-col gap-(--espaco-2)">
          <Botao
            variante="contorno"
            aria-expanded={filtrosAbertos}
            aria-controls={idDosFiltros}
            onClick={() => setFiltrosAbertos((aberto) => !aberto)}
          >
            Filtros
          </Botao>
          {filtrosAbertos && filtros}
        </div>
      ) : (
        filtros
      )}

      <TabelaDosPops
        legenda={LEGENDA}
        colunas={colunas}
        linhas={pops}
        chaveDaLinha={(pop) => pop.id}
        carregando={carregando}
        vazio={{
          titulo: estado ? "Nenhum POP nesta etapa" : "Nenhum POP no seu escopo",
          dica: "Crie um POP pelo formulário institucional. O código é gerado e travado automaticamente.",
        }}
      />
    </div>
  );
}

const LEGENDA_DA_LINHA: CSSProperties = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };

/**
 * O filtro da etapa: 32 px, raio de 8 px e caixa alta 12/16, com 48 px de
 * toque no celular. A escolhida fica no fundo da ação.
 */
function Chip({ ativo, aoClicar, children }: { ativo: boolean; aoClicar: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={aoClicar}
      className={
        "inline-flex items-center justify-center h-(--altura-botao-linha) px-(--espaco-3) " +
        "rounded-(--raio-pequeno) [font:var(--texto-rotulo)] uppercase tracking-(--entreletra-caixa-alta) " +
        "transition-colors duration-(--tempo-hover) max-md:h-(--altura-botao-celular) " +
        (ativo
          ? "bg-(--cor-acao) text-(--cor-texto-sobre-cor)"
          : "bg-(--cor-superficie-rebaixada) text-(--cor-texto) hover:bg-(--cor-acao-suave-hover)")
      }
    >
      {children}
    </button>
  );
}
