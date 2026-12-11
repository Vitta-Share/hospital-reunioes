"use client";

import Link from "next/link";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { Lock } from "lucide-react";

import { CabecalhoDeGrupo, type EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Dica } from "@/components/ui/Dica";
import { useLarguraEnxuta } from "@/components/ui/ListaDeLinhas";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { nomeDaCompetencia } from "@/lib/contas-medicas/arquivo";
import { trechoAchado } from "@/lib/contas-medicas/busca";
import { detalheDaConta, rotuloDaSituacao, type ItemDaFila } from "@/lib/contas-medicas/envio";
import { dataCurta } from "@/lib/contas-medicas/guia";
import { nivelDoServidor } from "@/lib/contas-medicas/selo";
import { COLUNAS, DICA_DO_PEGAR, dicaDaContaAlheia } from "@/lib/contas-medicas/textos";

import { COR_DO_TOM, tomDaSituacao } from "./situacao";

/**
 * A lista de contas da etapa aberta (issue #1951): uma linha por conta, com o
 * número do atendimento em destaque e o rótulo do paciente ao lado, operadora,
 * período, andamento, com quem está e a ação. A palavra "Atendimento" fica só
 * no cabeçalho da coluna. Da tela média para cima as colunas se alinham; na
 * estreita, cada linha empilha os campos, sem rolagem lateral.
 */

const GRADE = "md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)_7rem] md:items-center md:gap-4";

export function periodoDaConta(conta: ItemDaFila): string | null {
  return conta.periodo_inicio && conta.periodo_fim
    ? `${dataCurta(conta.periodo_inicio)} a ${dataCurta(conta.periodo_fim)}`
    : null;
}

/** Quantos itens e eventos a análise achou, só na conta pronta (issue #1419). */
function contagensDaConta(conta: ItemDaFila): string | null {
  if (conta.itens_lidos == null || conta.eventos_lidos == null) return null;
  const itens = `${conta.itens_lidos} ${conta.itens_lidos === 1 ? "item" : "itens"}`;
  return `${itens}, ${conta.eventos_lidos} ${conta.eventos_lidos === 1 ? "evento" : "eventos"}`;
}

/** O texto com o trecho buscado marcado (issue #1956); sem busca, o texto como é. */
export function Marcado({ texto, marcar }: { texto: string; marcar?: string }) {
  const partes = marcar ? trechoAchado(texto, marcar) : null;
  if (!partes) return <>{texto}</>;
  const [antes, achado, depois] = partes;
  return (
    <>
      {antes}
      <mark className="rounded-sm bg-aviso-fundo px-0.5 text-inherit">{achado}</mark>
      {depois}
    </>
  );
}

/** O número em destaque, com algarismos tabulares, e o rótulo do paciente ao lado. */
export function NumeroEPaciente({ conta, marcar }: { conta: ItemDaFila; marcar?: string }) {
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
      <span className="text-base font-semibold tabular-nums text-slate-900">
        <Marcado texto={conta.numero_atendimento ?? ""} marcar={marcar} />
      </span>
      {conta.paciente_rotulo && (
        <span className="text-sm text-slate-600">
          <Marcado texto={conta.paciente_rotulo} marcar={marcar} />
        </span>
      )}
    </span>
  );
}

const BOTAO = "inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wide";

/**
 * O verbo da linha no visual novo (`PLATAFORMA.md` 4.7): de contorno, 32 px
 * (48 no celular), raio de 12 px e caixa alta 12/16. É link, porque leva ao
 * Guia; a forma é a do `Botao` de contorno.
 */
const VERBO_DO_VISUAL_NOVO =
  "inline-flex items-center justify-center whitespace-nowrap h-(--altura-botao-linha) max-md:h-(--altura-botao-celular) " +
  "px-(--espaco-2) rounded-(--raio) border border-(--cor-acao) bg-(--cor-superficie) text-(--cor-acao) " +
  "hover:bg-(--cor-acao-suave-hover) [font:var(--texto-rotulo)] uppercase tracking-(--entreletra-caixa-alta) " +
  "transition-colors duration-(--tempo-hover) motion-reduce:transition-none";

/** Com que forma a ação desenha: a de hoje ou o verbo do visual novo, na largura da lista. */
interface FormaDaAcao {
  visualNovo: boolean;
  /** A largura do verbo na linha; sem ela (no cartão), a largura toda. */
  largura?: number;
}

/** O verbo visível da conta, o mesmo que a ação desenha; `null` sem verbo. */
function verboDaConta(conta: ItemDaFila, abreAlheias: boolean): string | null {
  if (conta.pode_abrir === false) return null;
  if (conta.situacao === "A_FAZER") return "Pegar";
  const emAnalise = conta.situacao === "EM_CORRECAO" || conta.situacao === "RETORNO";
  if (!emAnalise && !conta.situacao.startsWith("CONCLUIDA")) return null;
  if (!conta.minha && !abreAlheias) return null;
  return conta.minha && emAnalise ? "Continuar" : "Abrir";
}

function classeDoVerbo(
  forma: FormaDaAcao,
  antiga: string,
): { className: string; style?: CSSProperties; "data-variante"?: "contorno" } {
  if (!forma.visualNovo) return { className: antiga };
  return {
    "data-variante": "contorno",
    className: VERBO_DO_VISUAL_NOVO,
    style: { width: forma.largura === undefined ? "100%" : `${forma.largura}px` },
  };
}

/**
 * A ação da linha. A conta livre tem "Pegar": abrir o Guia dela é pegar (ADR
 * 0105, decisão 3). A conta da própria pessoa tem a ação sempre visível. A de
 * outra faturista mostra "Abrir" no hover e no foco do teclado para quem tem
 * o painel completo; para quem não tem, não há ação, só a dica de com quem a
 * conta está (ADR 0105, decisão 2, issue #1955).
 */
function AcaoDaConta({
  conta,
  abreAlheias,
  forma = { visualNovo: false },
}: {
  conta: ItemDaFila;
  abreAlheias: boolean;
  forma?: FormaDaAcao;
}) {
  const guia = `/contas-medicas/guia/${conta.id}`;
  // Ver não é abrir (ADR 0105, decisão 2): a busca mostra a conta da colega sem botão.
  if (conta.pode_abrir === false) return null;
  if (conta.situacao === "A_FAZER") {
    return (
      <span data-acao="principal">
        <Dica texto={DICA_DO_PEGAR}>
          <Link href={guia} {...classeDoVerbo(forma, `${BOTAO} bg-primary text-white hover:bg-primary/90`)}>
            Pegar
          </Link>
        </Dica>
      </span>
    );
  }
  const emAnalise = conta.situacao === "EM_CORRECAO" || conta.situacao === "RETORNO";
  if (!emAnalise && !conta.situacao.startsWith("CONCLUIDA")) return null;
  if (!conta.minha && !abreAlheias) {
    return (
      <span data-acao="nenhuma">
        <Dica texto={dicaDaContaAlheia(conta.com)} abrePara="esquerda">
          <span
            tabIndex={0}
            role="img"
            aria-label="Conta de outra faturista"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
        </Dica>
      </span>
    );
  }
  if (!conta.minha) {
    return (
      <span
        data-acao="secundaria"
        className="md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:group-focus-within:opacity-100"
      >
        <Link href={guia} {...classeDoVerbo(forma, `${BOTAO} border border-border text-primary hover:bg-slate-50`)}>
          Abrir
        </Link>
      </span>
    );
  }
  return (
    <span data-acao="principal">
      <Link
        href={guia}
        {...classeDoVerbo(
          forma,
          `${BOTAO} ${emAnalise ? "bg-primary text-white hover:bg-primary/90" : "border border-border text-primary hover:bg-slate-50"}`,
        )}
      >
        {emAnalise ? "Continuar" : "Abrir"}
      </Link>
    </span>
  );
}

function LinhaDaConta({
  conta,
  abreAlheias,
  marcar,
  extra,
}: {
  conta: ItemDaFila;
  abreAlheias: boolean;
  marcar?: string;
  extra?: (conta: ItemDaFila) => ReactNode;
}) {
  // O valor da conta fica fora da lista (issue #1419): a Fila nunca anda por valor.
  const andamento = [detalheDaConta({ ...conta, valor_apontado: null }), contagensDaConta(conta)]
    .filter(Boolean)
    .join(", ");
  const periodo = periodoDaConta(conta);
  return (
    <li className={`group flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 ${GRADE}`}>
      <div className="min-w-0 basis-full md:basis-auto">
        <NumeroEPaciente conta={conta} marcar={marcar} />
        {conta.numero_conta && <p className="text-xs text-slate-500">conta {conta.numero_conta}</p>}
      </div>
      <span className="min-w-0 text-sm text-slate-700">{conta.operadora ?? ""}</span>
      <span className="min-w-0 text-sm text-slate-700">{periodo ?? ""}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span
          data-tom={tomDaSituacao(conta.situacao)}
          className={`etiqueta rounded-pilula px-2.5 py-0.5 text-xs font-medium ${COR_DO_TOM[tomDaSituacao(conta.situacao)]}`}
        >
          {rotuloDaSituacao(conta)}
        </span>
        {conta.arquivada_em && (
          <span className="text-xs text-slate-600">Arquivada, {nomeDaCompetencia(conta.competencia)}</span>
        )}
        {andamento && <span className="text-xs text-slate-600">{andamento}</span>}
      </div>
      <span className="min-w-0 text-sm text-slate-600">{conta.com ? `com ${conta.com}` : ""}</span>
      <div className="flex flex-col items-end gap-1 md:justify-self-end">
        <AcaoDaConta conta={conta} abreAlheias={abreAlheias} />
        {extra?.(conta)}
      </div>
    </li>
  );
}

/**
 * A linha da conta no visual novo (issue #2411, `PLATAFORMA.md` 4.7 e 5.1): o
 * selo de situação à esquerda, cinza porque a conta não tem prazo; o número e
 * o paciente, com o contexto numa linha; e o verbo de contorno. Abaixo do
 * tablet vira cartão, com o verbo na largura toda. Nada tem largura fixa:
 * em 390 px a linha quebra e a tela não rola de lado.
 */
function LinhaDaContaDoVisualNovo({
  conta,
  abreAlheias,
  marcar,
  extra,
  larguraDoSelo,
  larguraDoBotao,
  cartao,
}: {
  conta: ItemDaFila;
  abreAlheias: boolean;
  marcar?: string;
  extra?: (conta: ItemDaFila) => ReactNode;
  larguraDoSelo: number;
  larguraDoBotao: number;
  cartao: boolean;
}) {
  const andamento = [detalheDaConta({ ...conta, valor_apontado: null }), contagensDaConta(conta)]
    .filter(Boolean)
    .join(", ");
  const contexto = [
    conta.operadora,
    periodoDaConta(conta),
    conta.com ? `com ${conta.com}` : null,
    conta.arquivada_em ? `Arquivada, ${nomeDaCompetencia(conta.competencia)}` : null,
    andamento,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li
      data-forma={cartao ? "cartao" : "linha"}
      className={`group flex flex-wrap items-center gap-x-4 gap-y-2 ${cartao ? CARTAO_DA_CONTA : LINHA_DA_CONTA}`}
    >
      <span className="flex flex-none">
        <SeloDeSituacao
          nivel={nivelDoServidor(conta.nivel_do_prazo)}
          rotulo={rotuloDaSituacao(conta)}
          largura={larguraDoSelo}
        />
      </span>
      <div className="flex min-w-0 flex-[1_1_200px] flex-col">
        <NumeroEPaciente conta={conta} marcar={marcar} />
        {conta.numero_conta && (
          <span className="text-xs text-(--cor-texto-secundario)">conta {conta.numero_conta}</span>
        )}
        {contexto && <span className="text-xs text-(--cor-texto-secundario)">{contexto}</span>}
      </div>
      <div className={cartao ? "flex basis-full flex-col gap-2" : "flex flex-none flex-col items-end gap-1"}>
        <AcaoDaConta
          conta={conta}
          abreAlheias={abreAlheias}
          forma={{ visualNovo: true, largura: cartao ? undefined : larguraDoBotao }}
        />
        {extra?.(conta)}
      </div>
    </li>
  );
}

const LINHA_DA_CONTA =
  "rounded-(--raio) px-(--espaco-4) py-(--espaco-3) hover:bg-(--cor-superficie-rebaixada) " +
  "transition-colors duration-(--tempo-hover) motion-reduce:transition-none";
const CARTAO_DA_CONTA = "rounded-(--raio) border border-(--cor-borda) bg-(--cor-superficie) p-(--espaco-4)";

/** O cabeçalho de grupo da lista: o título e a etapa, que dá a cor (`PLATAFORMA.md` 5.1). */
export interface GrupoDaListaDeContas {
  titulo: string;
  etapa: EtapaDoGrupo;
}

function ListaDeContasDoVisualNovo({
  contas,
  abreAlheias,
  marcar,
  extra,
  grupo,
}: {
  contas: ItemDaFila[];
  abreAlheias: boolean;
  marcar?: string;
  extra?: (conta: ItemDaFila) => ReactNode;
  grupo?: GrupoDaListaDeContas;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const cartao = useTelaEstreita();
  // Selo e verbo com uma largura só na lista, a do rótulo mais longo de cada um.
  const larguraDoSelo = useLarguraEnxuta(
    contas.map((conta) => rotuloDaSituacao(conta)),
    raiz,
  );
  const larguraDoBotao = useLarguraEnxuta(
    contas.flatMap((conta) => verboDaConta(conta, abreAlheias) ?? []),
    raiz,
  );
  return (
    <div ref={raiz} className="relative flex flex-col gap-(--espaco-1) p-(--espaco-3)">
      {grupo && <CabecalhoDeGrupo titulo={grupo.titulo} etapa={grupo.etapa} contador={contas.length} />}
      <ul className={cartao ? "flex flex-col gap-(--espaco-3)" : "flex flex-col"}>
        {contas.map((conta) => (
          <LinhaDaContaDoVisualNovo
            key={conta.id}
            conta={conta}
            abreAlheias={abreAlheias}
            marcar={marcar}
            extra={extra}
            larguraDoSelo={larguraDoSelo}
            larguraDoBotao={larguraDoBotao}
            cartao={cartao}
          />
        ))}
      </ul>
    </div>
  );
}

/**
 * `abreAlheias`: a pessoa tem o painel completo e abre a conta de qualquer faturista.
 * `marcar` é o texto da busca (issue #1956), marcado no número e no nome de cada linha.
 * `extra` é a segunda ação da linha, embaixo da principal: "Arquivar" ou "Desarquivar" (issue #1958).
 * `grupo` abre a lista com o cabeçalho da etapa, só no visual novo (issue #2411).
 */
export function ListaDeContas({
  contas,
  abreAlheias,
  marcar,
  extra,
  grupo,
}: {
  contas: ItemDaFila[];
  abreAlheias: boolean;
  marcar?: string;
  extra?: (conta: ItemDaFila) => ReactNode;
  grupo?: GrupoDaListaDeContas;
}) {
  const visualNovo = useVisualNovo();
  if (visualNovo) {
    return (
      <ListaDeContasDoVisualNovo contas={contas} abreAlheias={abreAlheias} marcar={marcar} extra={extra} grupo={grupo} />
    );
  }
  return (
    <div>
      <div
        className={`etiqueta flex border-b border-border px-5 py-2 text-xs font-semibold text-slate-500 ${GRADE}`}
      >
        {COLUNAS.map((coluna, i) => (
          <span key={coluna || "acao"} className={i === 0 ? "" : "hidden md:block"}>
            {coluna}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-border">
        {contas.map((conta) => (
          <LinhaDaConta key={conta.id} conta={conta} abreAlheias={abreAlheias} marcar={marcar} extra={extra} />
        ))}
      </ul>
    </div>
  );
}
