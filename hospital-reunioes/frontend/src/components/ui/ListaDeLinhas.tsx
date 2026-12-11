"use client";

// A linha de lista do design system do hospital (issue #2398, PRD #2342, ADR
// 0118, `PLATAFORMA.md` 4.7). A tela passa os itens, cada um com o Nível do
// prazo que o servidor calculou, e a lista cuida do resto: a largura enxuta
// do selo e do botão, igual em toda a lista; a ação cheia, só na primeira
// linha vencida; e a forma, linha a partir do tablet e cartão abaixo dele.

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import Link from "next/link";
import { Calendar, Ellipsis } from "lucide-react";

import { useTelaEstreita } from "@/hooks/useTelaEstreita";

import { Botao, classeDoBotao } from "./Botao";
import { CabecalhoDeGrupo, type EtapaDoGrupo } from "./CabecalhoDeGrupo";
import { MenuDeMaisOpcoes, type ItemDoMenu } from "./MenuDeMaisOpcoes";
import { ROTULO_EM_CAIXA_ALTA } from "./rotulo";
import { SeloDeSituacao, type NivelDoPrazo } from "./SeloDeSituacao";

export interface AcaoDaLinha {
  /** Um verbo, em até 20 letras ("Resolver", "Encaminhar"). */
  rotulo: string;
  /**
   * A tela dona do item. Com ele, a ação é um link com a cara do botão: abre
   * em outra aba com Ctrl, Cmd ou o botão do meio (issue #2405).
   */
  href?: string;
  /** No link, o `aoClicar` pode impedir a navegação (o pop-up do Início). */
  aoClicar?: (evento: MouseEvent<HTMLElement>) => void;
  /** O nome lido pelo leitor de tela, quando o verbo sozinho não diz o que abre. */
  rotuloAcessivel?: string;
  /** A ação já foi pedida e espera o servidor: não aceita segundo clique. */
  carregando?: boolean;
  /** A ação já foi feita e não se repete (a cobrança reenviada): sem giro, sem clique. */
  desabilitado?: boolean;
}

/** A segunda ação da linha: só texto, sem contorno (`PLATAFORMA.md` 4.7). */
export interface SegundaAcaoDaLinha {
  rotulo: string;
  /** A tela dona do item: a segunda ação vira link (o Início, issue #2405). */
  href?: string;
  /** Sem `href`, o clique na própria tela (as Rotinas, issue #2406). */
  aoClicar?: (evento: MouseEvent<HTMLElement>) => void;
  rotuloAcessivel?: string;
}

export interface ItemDaLista {
  chave: string;
  /** O Nível do prazo que o servidor calculou. Nunca a cor. */
  nivel: NivelDoPrazo;
  /** O que o selo diz ("Vencido há 4 dias"). */
  situacao: string;
  titulo: string;
  /**
   * Uma linha pequena acima do título (issue #2407): o protocolo do caso da
   * Ouvidoria ("OUV-2026-0481").
   */
  sobrelinha?: string;
  /**
   * O ponto azul de novidade antes do título (issue #2407): houve movimento
   * desde a última visita de quem lê. O nome vai ao leitor de tela.
   */
  novidade?: boolean;
  /** Uma linha de legenda, com "·": "Ouvidoria · Emergência". */
  contexto?: string;
  /** A etiqueta do tipo ou da classificação, já montada. */
  etiqueta?: ReactNode;
  /** O verbo da linha. Sem ele (a Rotina encerrada), a linha não tem botão. */
  acao?: AcaoDaLinha;
  /**
   * A segunda ação, só texto, ao lado do verbo: o "Não realizada" da Rotina.
   * Com `href`, é um link para a tela dona do item (o Início, issue #2405);
   * com `aoClicar`, um botão na própria tela (as Rotinas, issue #2406). No
   * celular, as duas ficam lado a lado.
   */
  segundaAcao?: SegundaAcaoDaLinha;
  /**
   * Um conteúdo a mais entre o título e as ações (issue #2406): os últimos
   * ciclos da Rotina. No celular, ganha uma linha própria.
   */
  extra?: ReactNode;
  /** O `id` da linha, para um link chegar nela (`/rotinas#rotina-<id>`, issue #2406). */
  ancora?: string;
  /** O "⋯" com as outras ações. Sem ele, a linha mostra só o verbo. */
  aoAbrirMaisOpcoes?: () => void;
  /**
   * As outras ações no "⋮" do `MenuDeMaisOpcoes` (issue #2464), com a
   * destrutiva separada no fim. Vence o `aoAbrirMaisOpcoes`.
   */
  menu?: readonly ItemDoMenu[];
  /**
   * A data do item, já formatada ("13/11", "Sem prazo"). Só aparece no
   * cartão do celular: na linha do computador a coluna da data fica
   * escondida, como no Início da referência (issue #2464).
   */
  data?: string;
  /**
   * A caixa de data à esquerda (issue #2413, as Reuniões): o dia grande e o
   * mês abreviado; no dia de hoje, "hoje" e a caixa cheia na cor de ação. No
   * cartão do celular, fica no topo, à direita do selo.
   */
  caixaDeData?: CaixaDeData;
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

export interface CaixaDeData {
  /** "13". */
  dia: string;
  /** "nov". A caixa alta vem do estilo. */
  mes: string;
  hoje: boolean;
}

export interface GrupoDaLista {
  chave: string;
  titulo: string;
  /** A etapa que dá a cor do cabeçalho. Sem etapa (um setor), neutro. */
  etapa?: EtapaDoGrupo;
  /** A ação sobre o grupo inteiro, à direita do cabeçalho (issue #2407). */
  acao?: ReactNode;
  itens: readonly ItemDaLista[];
  /** A mensagem do grupo sem item (issue #2413): o cabeçalho fica e ela entra no lugar das linhas. */
  vazio?: string;
}

type ListaDeLinhasProps = {
  /** O nome da lista, lido pelo leitor de tela. */
  rotulo: string;
  /**
   * Para a tela que tem o painel "O que fazer agora": a ação cheia é a do
   * painel e nenhuma linha repete (`PLATAFORMA.md` 4.7).
   */
  semAcaoCheia?: boolean;
  /** A lista sem prazo (definições, cadastros): nenhuma linha desenha o selo (issue #2464). */
  semSelo?: boolean;
} & (
  | { itens: readonly ItemDaLista[]; grupos?: never }
  | { grupos: readonly GrupoDaLista[]; itens?: never }
);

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
  const comRespiro =
    Math.ceil((larguraDoTexto + 2 * RESPIRO) / MULTIPLO) * MULTIPLO;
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
function medirTextoMaisLongo(
  dentro: HTMLElement,
  rotulos: readonly string[],
): number {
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
export function useLarguraEnxuta(
  rotulos: readonly string[],
  raiz: RefObject<HTMLElement | null>,
): number {
  const estimada = larguraEnxuta(
    Math.max(0, ...rotulos.map(estimarLarguraDoRotulo)),
  );
  const [medida, setMedida] = useState<number | null>(null);
  const chave = rotulos.join("\n");

  useEffect(() => {
    let viva = true;
    const fontes =
      typeof document !== "undefined" && document.fonts
        ? document.fonts.ready
        : Promise.resolve();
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
  /** A linha sem o selo (issue #2464); no cartão, o título sobe para o lugar dele. */
  semSelo?: boolean;
}

/**
 * Uma linha da lista: o selo à esquerda, o título em até duas linhas e o
 * contexto, a etiqueta, o verbo de contorno com 32 px e o "⋯". No cartão
 * (abaixo de 768 px) o verbo ocupa a largura toda, com 48 px.
 */
export function LinhaDeLista({
  item,
  larguraDoSelo,
  larguraDoBotao,
  acaoCheia,
  forma,
  semSelo = false,
}: LinhaDeListaProps) {
  const cartao = forma === "cartao";
  const selecionada = item.selecionada || item.marcacao?.marcada;
  // O cartão do caso (issue #2407): quando a linha tem a sobrelinha, o cartão
  // segue a ordem da referência, uma coisa por linha: selo com o ponto de
  // novidade à direita, protocolo e título, etiquetas, contexto e, embaixo,
  // o botão em largura total com o "⋮" ao lado.
  const ficha = cartao && Boolean(item.sobrelinha);
  const novidade = item.novidade ? (
    <span
      data-novidade=""
      role="img"
      aria-label="Novidade desde a sua última visita"
      title="Novidade desde a sua última visita"
      style={
        ficha
          ? {
              ...PONTO_DE_NOVIDADE,
              gridRow: 1,
              gridColumn: 3,
              justifySelf: "end",
            }
          : PONTO_DE_NOVIDADE
      }
    />
  ) : null;
  const lugarDoTexto: CSSProperties = ficha
    ? { gridRow: 2, gridColumn: "1 / -1" }
    : cartao
      ? semSelo
        ? { gridRow: 1, gridColumn: 1 }
        : { gridColumn: "1 / -1" }
      : { flex: "1 1 200px" };
  return (
    <li
      id={item.ancora}
      data-forma={forma}
      className={
        "transition-colors duration-(--tempo-hover) motion-reduce:transition-none " +
        (selecionada ? "" : "hover:bg-(--cor-superficie-rebaixada)")
      }
      style={{
        ...(cartao ? CARTAO : LINHA),
        background: selecionada
          ? "var(--cor-superficie-selecionada)"
          : cartao
            ? "var(--cor-superficie)"
            : undefined,
      }}
    >
      {item.caixaDeData ? <CaixaDeDataDaLinha data={item.caixaDeData} cartao={cartao} /> : null}
      {semSelo ? null : (
        <span
          style={
            cartao
              ? { gridRow: 1, gridColumn: 1, ...SELO_COM_CAIXA }
              : { flex: "none", ...SELO_COM_CAIXA }
          }
        >
          {item.marcacao && (
            <label style={CAIXA_DE_MARCAR}>
              <input
                type="checkbox"
                aria-label={item.marcacao.rotulo}
                checked={item.marcacao.marcada}
                onChange={item.marcacao.aoAlternar}
                className="accent-(--cor-acao)"
                style={{
                  width: "var(--espaco-5)",
                  height: "var(--espaco-5)",
                  margin: 0,
                }}
              />
            </label>
          )}
          <SeloDeSituacao
            nivel={item.nivel}
            rotulo={item.situacao}
            largura={larguraDoSelo}
          />
        </span>
      )}
      <span style={{ ...TEXTO, ...lugarDoTexto }}>
        {item.sobrelinha ? (
          <span data-sobrelinha="" style={SOBRELINHA}>
            {item.sobrelinha}
          </span>
        ) : null}
        <span
          style={{
            position: "relative",
            display: "flex",
            alignItems: "baseline",
            minWidth: 0,
          }}
        >
          {ficha ? null : novidade ? (
            // Na linha, o ponto fica pendurado à esquerda do título, para o
            // título seguir alinhado ao protocolo, como na referência.
            <span
              style={{
                position: "absolute",
                left: "calc(-1 * var(--espaco-3))",
                top: 0,
                bottom: 0,
                display: "flex",
              }}
            >
              {novidade}
            </span>
          ) : null}
          <span title={item.titulo} style={TITULO}>
            {item.titulo}
          </span>
        </span>
        {item.contexto && !ficha && (
          <span style={CONTEXTO}>{item.contexto}</span>
        )}
      </span>
      {ficha ? novidade : null}
      {ficha && item.contexto ? (
        <span style={{ ...CONTEXTO, gridRow: 4, gridColumn: "1 / -1" }}>
          {item.contexto}
        </span>
      ) : null}
      {cartao && item.data ? (
        <span data-data-da-linha="" style={DATA}>
          <Calendar aria-hidden size={16} style={{ flex: "none" }} />
          <span>{item.data}</span>
        </span>
      ) : null}
      {item.etiqueta && (
        <span
          style={
            ficha
              ? { ...ETIQUETA_NO_CARTAO, gridRow: 3 }
              : cartao
                ? ETIQUETA_NO_CARTAO
                : { flex: "none" }
          }
        >
          {item.etiqueta}
        </span>
      )}
      {item.extra ? (
        <span
          data-extra-da-linha=""
          style={
            cartao ? { gridColumn: "1 / -1", minWidth: 0 } : { flex: "none" }
          }
        >
          {item.extra}
        </span>
      ) : null}
      {item.acao && item.segundaAcao ? (
        <span
          style={
            cartao
              ? {
                  gridColumn: "1 / -1",
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "var(--espaco-3)",
                }
              : { flex: "none", display: "flex", gap: "var(--espaco-2)" }
          }
        >
          <AcaoDaLinhaNaTela
            acao={item.acao}
            cheia={acaoCheia}
            cartao={cartao}
            largura={larguraDoBotao}
            soltoNoCartao={false}
          />
          <SegundaAcaoNaTela acao={item.segundaAcao} cartao={cartao} />
        </span>
      ) : item.acao ? (
        <AcaoDaLinhaNaTela
          acao={item.acao}
          cheia={acaoCheia}
          cartao={cartao}
          largura={larguraDoBotao}
          soltoNoCartao
          lugar={
            ficha
              ? { gridRow: 5, gridColumn: item.menu ? "1 / 3" : "1 / -1" }
              : undefined
          }
        />
      ) : null}
      {item.menu ? (
        <span
          style={
            ficha
              ? { gridRow: 5, gridColumn: 3, display: "flex" }
              : cartao
                ? { gridRow: 1, gridColumn: 3, display: "flex" }
                : { flex: "none", display: "flex" }
          }
        >
          <MenuDeMaisOpcoes
            rotulo={`Mais opções: ${item.titulo}`}
            itens={item.menu}
            tamanho={cartao ? "celular" : "linha"}
          />
        </span>
      ) : null}
      {!item.menu && item.aoAbrirMaisOpcoes && (
        <button
          type="button"
          aria-label={`Mais ações: ${item.titulo}`}
          title="Mais ações"
          onClick={item.aoAbrirMaisOpcoes}
          className="inline-flex shrink-0 items-center justify-center rounded-(--raio) text-(--cor-texto-secundario) hover:bg-(--cor-superficie-rebaixada)"
          style={{
            width: cartao
              ? "var(--altura-toque-min)"
              : "var(--altura-botao-linha)",
            height: cartao
              ? "var(--altura-toque-min)"
              : "var(--altura-botao-linha)",
            ...(cartao ? { gridRow: 1, gridColumn: 3 } : {}),
          }}
        >
          <Ellipsis aria-hidden size={20} />
        </button>
      )}
    </li>
  );
}

const ROTULO_DO_BOTAO: CSSProperties = {
  font: "var(--texto-rotulo)",
  letterSpacing: "var(--entreletra-caixa-alta)",
};

/**
 * A caixa de data (`.caixa-data` do site do diretor): 64 por 56 px, superfície
 * rebaixada, o dia no tamanho do título da seção e o mês em rótulo de caixa
 * alta. Hoje, a caixa cheia na cor de ação e "hoje" no lugar do mês.
 */
function CaixaDeDataDaLinha({ data, cartao }: { data: CaixaDeData; cartao: boolean }) {
  return (
    <span
      data-caixa-de-data=""
      data-hoje={data.hoje ? "" : undefined}
      style={{
        ...CAIXA_DE_DATA,
        background: data.hoje ? "var(--cor-acao)" : "var(--cor-superficie-rebaixada)",
        color: data.hoje ? "var(--cor-texto-sobre-cor)" : "var(--cor-texto-titulo)",
        ...(cartao ? { gridRow: 1, gridColumn: "2 / -1", justifySelf: "end" } : { flex: "none" }),
      }}
    >
      <span style={{ font: "var(--texto-titulo-secao)", fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
        {data.dia}
      </span>
      <span
        style={{
          ...ROTULO_EM_CAIXA_ALTA,
          color: data.hoje ? "var(--cor-texto-sobre-cor)" : "var(--cor-texto-secundario)",
        }}
      >
        {data.hoje ? "hoje" : data.mes}
      </span>
    </span>
  );
}

const CAIXA_DE_DATA: CSSProperties = {
  display: "inline-flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: "var(--espaco-1)",
  width: "var(--espaco-10)",
  minHeight: "var(--espaco-9)",
  borderRadius: "var(--raio)",
};

/**
 * O verbo da linha: botão, ou link com a cara do botão quando leva à tela
 * dona do item. Cheio só na primeira vencida, de contorno nas outras, com 32
 * px na linha; no cartão, 48 px, na linha inteira quando sozinho e em metade
 * ao lado da segunda ação.
 */
function AcaoDaLinhaNaTela({
  acao,
  cheia,
  cartao,
  largura,
  soltoNoCartao,
  lugar,
}: {
  acao: AcaoDaLinha;
  cheia: boolean;
  cartao: boolean;
  largura: number;
  soltoNoCartao: boolean;
  /** O lugar do botão na grade do cartão, quando não é a linha inteira (o cartão do caso, issue #2407). */
  lugar?: CSSProperties;
}) {
  const variante = cheia ? "cheio" : "contorno";
  const tamanho = cartao ? "celular" : "linha";
  const estilo: CSSProperties = {
    ...ROTULO_DO_BOTAO,
    width: cartao ? "100%" : `${largura}px`,
    minWidth: 0,
    padding: "0 var(--espaco-2)",
    ...(cartao
      ? soltoNoCartao
        ? (lugar ?? { gridColumn: "1 / -1" })
        : {}
      : { flex: "none" }),
  };
  const comum = {
    "data-acao": cheia ? "cheia" : "contorno",
    "aria-label": acao.rotuloAcessivel,
  };

  if (acao.href) {
    return (
      <Link
        href={acao.href}
        onClick={acao.aoClicar}
        className={classeDoBotao({ variante, tamanho })}
        style={estilo}
        {...comum}
      >
        {acao.rotulo}
      </Link>
    );
  }
  return (
    <Botao
      variante={variante}
      tamanho={tamanho}
      carregando={acao.carregando}
      desabilitado={acao.desabilitado}
      onClick={acao.aoClicar}
      style={estilo}
      {...comum}
    >
      {acao.rotulo}
    </Botao>
  );
}

/**
 * A segunda ação, só texto: link para a tela dona do item quando tem `href`,
 * botão de texto quando tem `aoClicar`.
 */
function SegundaAcaoNaTela({
  acao,
  cartao,
}: {
  acao: SegundaAcaoDaLinha;
  cartao: boolean;
}) {
  if (acao.href) {
    return (
      <Link
        href={acao.href}
        aria-label={acao.rotuloAcessivel}
        data-segunda-acao=""
        className="underline-offset-4 hover:underline"
        style={{
          ...ROTULO_EM_CAIXA_ALTA,
          justifyContent: "center",
          color: "var(--cor-acao)",
          minHeight: cartao ? "var(--altura-toque-min)" : undefined,
        }}
      >
        {acao.rotulo}
      </Link>
    );
  }
  return (
    <Botao
      variante="texto"
      tamanho={cartao ? "celular" : "linha"}
      data-acao="texto"
      aria-label={acao.rotuloAcessivel}
      onClick={acao.aoClicar}
      style={{
        ...ROTULO_DO_BOTAO,
        width: cartao ? "100%" : undefined,
        minWidth: 0,
        padding: "0 var(--espaco-2)",
      }}
    >
      {acao.rotulo}
    </Botao>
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

const TEXTO: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
};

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
const SELO_COM_CAIXA: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--espaco-1)",
};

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

/** A mensagem do grupo vazio: corpo secundário, no respiro da linha. */
const VAZIO: CSSProperties = {
  margin: 0,
  padding: "var(--espaco-3) var(--espaco-4)",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto-secundario)",
};

/** O protocolo acima do título: legenda em algarismos de largura igual. */
const SOBRELINHA: CSSProperties = {
  font: "var(--texto-legenda)",
  fontVariantNumeric: "tabular-nums",
  color: "var(--cor-texto-secundario)",
};

/** O ponto de 8 px na cor de ação, alinhado ao meio da primeira linha do título. */
const PONTO_DE_NOVIDADE: CSSProperties = {
  flex: "none",
  width: "var(--espaco-2)",
  height: "var(--espaco-2)",
  borderRadius: "50%",
  background: "var(--cor-acao)",
  alignSelf: "center",
};

/** A data no cartão: legenda com o calendário, numa linha própria abaixo do título. */
const DATA: CSSProperties = {
  gridColumn: "1 / -1",
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--espaco-2)",
  font: "var(--texto-legenda)",
  fontVariantNumeric: "tabular-nums",
  color: "var(--cor-texto-secundario)",
  whiteSpace: "nowrap",
};

/** Corpo 15/24 em até duas linhas; o texto inteiro fica no `title`. */
const TITULO: CSSProperties = {
  minWidth: 0,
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
  semSelo,
}: {
  itens: readonly ItemDaLista[];
  rotulo?: string;
  idDoRotulo?: string;
  forma: FormaDaLinha;
  larguraDoSelo: number;
  larguraDoBotao: number;
  itemCheio: ItemDaLista | null;
  semSelo?: boolean;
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
          semSelo={semSelo}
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
  const todos = props.grupos
    ? props.grupos.flatMap((grupo) => grupo.itens)
    : props.itens;
  const larguraDoSelo = useLarguraEnxuta(
    todos.map((item) => item.situacao),
    raiz,
  );
  const larguraDoBotao = useLarguraEnxuta(
    todos.flatMap((item) => (item.acao ? [item.acao.rotulo] : [])),
    raiz,
  );
  // Uma só por tela: a da primeira linha vencida (nível 5), na ordem da fila.
  // Compara o próprio item, não a chave: a chave só é única dentro do grupo.
  const itemCheio = props.semAcaoCheia
    ? null
    : (todos.find((item) => item.nivel === 5) ?? null);
  const comum = {
    forma,
    larguraDoSelo,
    larguraDoBotao,
    itemCheio,
    semSelo: props.semSelo,
  };

  return (
    <div ref={raiz} style={{ position: "relative" }}>
      {props.grupos ? (
        <div
          role="group"
          aria-label={rotulo}
          className="flex flex-col"
          style={{ gap: "var(--espaco-7)" }}
        >
          {props.grupos.map((grupo) => {
            const id = `${prefixo}-${grupo.chave}`;
            return (
              <div
                key={grupo.chave}
                className="flex flex-col"
                style={{ gap: "var(--espaco-1)" }}
              >
                <CabecalhoDeGrupo
                  id={id}
                  titulo={grupo.titulo}
                  etapa={grupo.etapa}
                  contador={grupo.itens.length}
                  acao={grupo.acao}
                />
                {grupo.itens.length === 0 && grupo.vazio ? (
                  <p data-grupo-vazio="" style={VAZIO}>
                    {grupo.vazio}
                  </p>
                ) : (
                  <Linhas itens={grupo.itens} idDoRotulo={id} {...comum} />
                )}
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
