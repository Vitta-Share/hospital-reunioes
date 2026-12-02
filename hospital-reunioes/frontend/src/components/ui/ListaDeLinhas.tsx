"use client";

// A linha de lista do design system do hospital (issue #2398, PRD #2342, ADR
// 0118, `PLATAFORMA.md` 4.7). A tela passa os itens, cada um com o Nível do
// prazo que o servidor calculou, e a lista cuida do resto: a largura enxuta
// do selo e do botão, igual em toda a lista; a ação cheia, só na primeira
// linha vencida; e a forma, linha a partir do tablet e cartão abaixo dele.

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Ellipsis } from "lucide-react";

import { useTelaEstreita } from "@/hooks/useTelaEstreita";

import { Botao } from "./Botao";
import { CabecalhoDeGrupo, type EtapaDoGrupo } from "./CabecalhoDeGrupo";
import { ROTULO_EM_CAIXA_ALTA } from "./rotulo";
import { SeloDeSituacao, type NivelDoPrazo } from "./SeloDeSituacao";

export interface AcaoDaLinha {
  /** Um verbo, em até 20 letras ("Resolver", "Encaminhar"). */
  rotulo: string;
  aoClicar: () => void;
}

export interface ItemDaLista {
  chave: string;
  /** O Nível do prazo que o servidor calculou. Nunca a cor. */
  nivel: NivelDoPrazo;
  /** O que o selo diz ("Vencido há 4 dias"). */
  situacao: string;
  titulo: string;
  /** Uma linha de legenda, com "·": "Ouvidoria · Emergência". */
  contexto?: string;
  /** A etiqueta do tipo ou da classificação, já montada. */
  etiqueta?: ReactNode;
  acao: AcaoDaLinha;
  /** O "⋯" com as outras ações. Sem ele, a linha mostra só o verbo. */
  aoAbrirMaisOpcoes?: () => void;
  selecionada?: boolean;
  /**
   * A caixa de marcar da linha que entra numa ação em lote (issue #2409),
   * antes do selo. A linha marcada fica selecionada.
   */
  marcacao?: MarcacaoDaLinha;
}

export interface MarcacaoDaLinha {
  /** O nome da caixa para o leitor de tela ("Marcar NSP-2026-0001 para confirmar em lote"). */
  rotulo: string;
  marcada: boolean;
  aoAlternar: () => void;
}

export interface GrupoDaLista {
  chave: string;
  titulo: string;
  /** A etapa que dá a cor do cabeçalho. Sem etapa (um setor), neutro. */
  etapa?: EtapaDoGrupo;
  itens: readonly ItemDaLista[];
}

type ListaDeLinhasProps = {
  /** O nome da lista, lido pelo leitor de tela. */
  rotulo: string;
  /**
   * Para a tela que tem o painel "O que fazer agora": a ação cheia é a do
   * painel e nenhuma linha repete (`PLATAFORMA.md` 4.7).
   */
  semAcaoCheia?: boolean;
} & ({ itens: readonly ItemDaLista[]; grupos?: never } | { grupos: readonly GrupoDaLista[]; itens?: never });

/** Os limites da largura enxuta (`largura-selo-min`, `largura-selo`, `largura-botao-linha`). */
const LARGURA_MINIMA = 96;
const LARGURA_MAXIMA = 152;
const RESPIRO = 16;
const MULTIPLO = 8;

/**
 * A largura enxuta do selo e do botão da linha (`PLATAFORMA.md` 4.3 e 4.7): a
 * do texto mais longo com 16 px de respiro de cada lado, arredondada para
 * cima em múltiplo de 8, de 96 a 152 px.
 */
export function larguraEnxuta(larguraDoTexto: number): number {
  const comRespiro = Math.ceil((larguraDoTexto + 2 * RESPIRO) / MULTIPLO) * MULTIPLO;
  return Math.min(LARGURA_MAXIMA, Math.max(LARGURA_MINIMA, comRespiro));
}

/**
 * A largura do rótulo em caixa alta 12/16, estimada pelas letras: 8 px por
 * letra ou algarismo, com o espaço entre letras, e 4 px por espaço. Vale até
 * a fonte carregar e a lista medir de verdade, e no servidor.
 */
function estimarLarguraDoRotulo(rotulo: string): number {
  let largura = 0;
  for (const letra of rotulo) largura += letra === " " ? 4 : 8;
  return largura;
}

/** O texto mais longo, medido numa régua escondida dentro da lista. */
function medirTextoMaisLongo(dentro: HTMLElement, rotulos: readonly string[]): number {
  const regua = document.createElement("span");
  Object.assign(regua.style, ROTULO_EM_CAIXA_ALTA, {
    position: "absolute",
    visibility: "hidden",
    left: "-9999px",
  });
  dentro.appendChild(regua);
  let maior = 0;
  for (const rotulo of rotulos) {
    regua.textContent = rotulo;
    maior = Math.max(maior, regua.getBoundingClientRect().width);
  }
  regua.remove();
  return maior;
}

/**
 * A largura enxuta dos rótulos da lista. Começa pela estimativa e, depois de
 * a fonte carregar, passa à medida na tela (`PLATAFORMA.md` 6, item 11). Sem
 * layout (o jsdom mede zero), fica a estimativa.
 */
function useLarguraEnxuta(rotulos: readonly string[], raiz: RefObject<HTMLElement | null>): number {
  const estimada = larguraEnxuta(Math.max(0, ...rotulos.map(estimarLarguraDoRotulo)));
  const [medida, setMedida] = useState<number | null>(null);
  const chave = rotulos.join("\n");

  useEffect(() => {
    let viva = true;
    const fontes = typeof document !== "undefined" && document.fonts ? document.fonts.ready : Promise.resolve();
    void fontes.then(() => {
      if (!viva || !raiz.current) return;
      const texto = medirTextoMaisLongo(raiz.current, chave.split("\n"));
      setMedida(texto > 0 ? larguraEnxuta(texto) : null);
    });
    return () => {
      viva = false;
    };
  }, [chave, raiz]);

  return medida ?? estimada;
}

type FormaDaLinha = "linha" | "cartao";

interface LinhaDeListaProps {
  item: ItemDaLista;
  larguraDoSelo: number;
  larguraDoBotao: number;
  /** A única ação cheia da tela: a da primeira linha vencida. */
  acaoCheia: boolean;
  forma: FormaDaLinha;
}

/**
 * Uma linha da lista: o selo à esquerda, o título em até duas linhas e o
 * contexto, a etiqueta, o verbo de contorno com 32 px e o "⋯". No cartão
 * (abaixo de 768 px) o verbo ocupa a largura toda, com 48 px.
 */
export function LinhaDeLista({ item, larguraDoSelo, larguraDoBotao, acaoCheia, forma }: LinhaDeListaProps) {
  const cartao = forma === "cartao";
  const selecionada = item.selecionada || item.marcacao?.marcada;
  return (
    <li
      data-forma={forma}
      className={
        "transition-colors duration-(--tempo-hover) motion-reduce:transition-none " +
        (selecionada ? "" : "hover:bg-(--cor-superficie-rebaixada)")
      }
      style={{
        ...(cartao ? CARTAO : LINHA),
        background: selecionada ? "var(--cor-superficie-selecionada)" : cartao ? "var(--cor-superficie)" : undefined,
      }}
    >
      <span style={cartao ? { gridRow: 1, gridColumn: 1, ...SELO_COM_CAIXA } : { flex: "none", ...SELO_COM_CAIXA }}>
        {item.marcacao && (
          <label style={CAIXA_DE_MARCAR}>
            <input
              type="checkbox"
              aria-label={item.marcacao.rotulo}
              checked={item.marcacao.marcada}
              onChange={item.marcacao.aoAlternar}
              className="accent-(--cor-acao)"
              style={{ width: "var(--espaco-5)", height: "var(--espaco-5)", margin: 0 }}
            />
          </label>
        )}
        <SeloDeSituacao nivel={item.nivel} rotulo={item.situacao} largura={larguraDoSelo} />
      </span>
      <span style={cartao ? { ...TEXTO, gridColumn: "1 / -1" } : { ...TEXTO, flex: "1 1 200px" }}>
        <span title={item.titulo} style={TITULO}>
          {item.titulo}
        </span>
        {item.contexto && <span style={CONTEXTO}>{item.contexto}</span>}
      </span>
      {item.etiqueta && <span style={cartao ? ETIQUETA_NO_CARTAO : { flex: "none" }}>{item.etiqueta}</span>}
      <Botao
        variante={acaoCheia ? "cheio" : "contorno"}
        tamanho={cartao ? "celular" : "linha"}
        data-acao={acaoCheia ? "cheia" : "contorno"}
        onClick={item.acao.aoClicar}
        style={{
          font: "var(--texto-rotulo)",
          letterSpacing: "var(--entreletra-caixa-alta)",
          width: cartao ? "100%" : `${larguraDoBotao}px`,
          minWidth: 0,
          padding: "0 var(--espaco-2)",
          ...(cartao ? { gridColumn: "1 / -1" } : { flex: "none" }),
        }}
      >
        {item.acao.rotulo}
      </Botao>
      {item.aoAbrirMaisOpcoes && (
        <button
          type="button"
          aria-label={`Mais ações: ${item.titulo}`}
          title="Mais ações"
          onClick={item.aoAbrirMaisOpcoes}
          className="inline-flex shrink-0 items-center justify-center rounded-(--raio) text-(--cor-texto-secundario) hover:bg-(--cor-superficie-rebaixada)"
          style={{
            width: cartao ? "var(--altura-toque-min)" : "var(--altura-botao-linha)",
            height: cartao ? "var(--altura-toque-min)" : "var(--altura-botao-linha)",
            ...(cartao ? { gridRow: 1, gridColumn: 3 } : {}),
          }}
        >
          <Ellipsis aria-hidden size={20} />
        </button>
      )}
    </li>
  );
}

const LINHA: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--espaco-4)",
  minHeight: "var(--altura-linha-lista-min)",
  padding: "var(--espaco-3) var(--espaco-4)",
  borderRadius: "var(--raio)",
};

const CARTAO: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr auto auto",
  alignItems: "center",
  gap: "var(--espaco-3)",
  padding: "var(--espaco-4)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
};

const TEXTO: CSSProperties = { display: "flex", flexDirection: "column", minWidth: 0 };

/**
 * No cartão, a etiqueta tem uma faixa própria, abaixo do texto e na largura
 * toda, e quebra linha: ao lado do selo de 152 px, uma etiqueta longa ("Grave
 * ou houve morte") passaria dos 324 px que o cartão tem em 390 px e a tela
 * rolaria de lado.
 */
const ETIQUETA_NO_CARTAO: CSSProperties = {
  gridColumn: "1 / -1",
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--espaco-2)",
  minWidth: 0,
};

/** O selo, com a caixa de marcar à esquerda quando a linha entra no lote. */
const SELO_COM_CAIXA: CSSProperties = { display: "flex", alignItems: "center", gap: "var(--espaco-1)" };

/** A caixa de 20 px dentro de um alvo de toque de 44 px (`PLATAFORMA.md` 9.3, item 7). */
const CAIXA_DE_MARCAR: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "none",
  width: "var(--altura-toque-min)",
  height: "var(--altura-toque-min)",
  cursor: "pointer",
};

/** Corpo 15/24 em até duas linhas; o texto inteiro fica no `title`. */
const TITULO: CSSProperties = {
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
};

const CONTEXTO: CSSProperties = {
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

function Linhas({
  itens,
  rotulo,
  idDoRotulo,
  forma,
  larguraDoSelo,
  larguraDoBotao,
  itemCheio,
}: {
  itens: readonly ItemDaLista[];
  rotulo?: string;
  idDoRotulo?: string;
  forma: FormaDaLinha;
  larguraDoSelo: number;
  larguraDoBotao: number;
  itemCheio: ItemDaLista | null;
}) {
  const cartao = forma === "cartao";
  return (
    <ul
      aria-label={rotulo}
      aria-labelledby={idDoRotulo}
      className="flex flex-col"
      style={
        cartao
          ? { gap: "var(--espaco-3)" }
          : {
              border: "var(--espessura-borda) solid var(--cor-borda)",
              borderRadius: "var(--raio)",
              background: "var(--cor-superficie)",
            }
      }
    >
      {itens.map((item) => (
        <LinhaDeLista
          key={item.chave}
          item={item}
          forma={forma}
          larguraDoSelo={larguraDoSelo}
          larguraDoBotao={larguraDoBotao}
          acaoCheia={item === itemCheio}
        />
      ))}
    </ul>
  );
}

/**
 * A lista de linhas, solta (`itens`) ou em grupos com o cabeçalho da etapa
 * (`grupos`). Selo e botão têm uma largura só em toda a lista, a do rótulo
 * mais longo de cada um.
 */
export function ListaDeLinhas(props: ListaDeLinhasProps) {
  const { rotulo } = props;
  const raiz = useRef<HTMLDivElement>(null);
  const prefixo = useId();
  const forma: FormaDaLinha = useTelaEstreita() ? "cartao" : "linha";
  const todos = props.grupos ? props.grupos.flatMap((grupo) => grupo.itens) : props.itens;
  const larguraDoSelo = useLarguraEnxuta(
    todos.map((item) => item.situacao),
    raiz,
  );
  const larguraDoBotao = useLarguraEnxuta(
    todos.map((item) => item.acao.rotulo),
    raiz,
  );
  // Uma só por tela: a da primeira linha vencida (nível 5), na ordem da fila.
  // Compara o próprio item, não a chave: a chave só é única dentro do grupo.
  const itemCheio = props.semAcaoCheia ? null : (todos.find((item) => item.nivel === 5) ?? null);
  const comum = { forma, larguraDoSelo, larguraDoBotao, itemCheio };

  return (
    <div ref={raiz} style={{ position: "relative" }}>
      {props.grupos ? (
        <div role="group" aria-label={rotulo} className="flex flex-col" style={{ gap: "var(--espaco-7)" }}>
          {props.grupos.map((grupo) => {
            const id = `${prefixo}-${grupo.chave}`;
            return (
              <div key={grupo.chave} className="flex flex-col" style={{ gap: "var(--espaco-1)" }}>
                <CabecalhoDeGrupo id={id} titulo={grupo.titulo} etapa={grupo.etapa} contador={grupo.itens.length} />
                <Linhas itens={grupo.itens} idDoRotulo={id} {...comum} />
              </div>
            );
          })}
        </div>
      ) : (
        <Linhas itens={props.itens} rotulo={rotulo} {...comum} />
      )}
    </div>
  );
}
