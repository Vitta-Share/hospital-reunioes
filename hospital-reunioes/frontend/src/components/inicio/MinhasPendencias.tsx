"use client";

import { useState, type CSSProperties, type MouseEvent, type RefObject } from "react";
import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";

import { Abas, type AbaDoGrupo } from "@/components/ui/Abas";
import { ANEL_NO_FOCO } from "@/components/ui/anelDeFoco";
import { Aviso } from "@/components/ui/Aviso";
import { classeDoBotao } from "@/components/ui/Botao";
import { CabecalhoDeGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FiltroEmPilula } from "@/components/ui/FiltroEmPilula";
import { ListaDeLinhas, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import type { ItemDoMenu } from "@/components/ui/MenuDeMaisOpcoes";
import { Paginador, totalDePaginas } from "@/components/ui/Paginador";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";

import { cabecalhoDeAcesso, eCliqueComum } from "./acesso";
import type { Entrega } from "./MeusNumeros";
import type { GrupoDoInicio, GrupoSemPrazo, InicioDaPessoa, ItemDoInicio } from "./MinhaFila";

/** A aba do bloco: todas, ou um grupo de prazo. */
export type AbaDasPendencias = "todas" | GrupoDoInicio | GrupoSemPrazo;

type Ordem = "urgente" | "distante";

const TODAS_AS_AREAS = "todas";
const POR_PAGINA_DE_SAIDA = 10;

/**
 * O nível que o servidor mandou, ou 0 (sem prazo, cinza) quando o item não
 * tem nível. A tela não calcula nível nenhum (CONTEXT.md, Nível do prazo).
 */
function nivelDoItem(nivel: number | null | undefined): NivelDoPrazo {
  return nivel != null && Number.isInteger(nivel) && nivel >= 0 && nivel <= 5 ? (nivel as NivelDoPrazo) : 0;
}

/**
 * O que o selo diz. O item sem prazo diz há quantos dias espera, como a coluna
 * "dias esperando" da tela de hoje (a ata a assinar, a ata em validação); o
 * resto usa o rótulo do servidor.
 */
function situacaoDoItem(item: ItemDoInicio): string {
  if (item.grupo === "sem_prazo" && item.dias_esperando != null) {
    return `Espera há ${item.dias_esperando} ${item.dias_esperando === 1 ? "dia" : "dias"}`;
  }
  return item.nivel_do_prazo == null ? "Sem prazo" : (item.rotulo_do_selo ?? "Sem prazo");
}

/**
 * A legenda da linha: de onde o item veio e o andamento que o servidor manda
 * (o motivo da contestação, o responsável da revisão de 90 dias, a instrução
 * da Rotina, o andamento da Pendência). A origem já fecha com ponto.
 */
function legendaDoItem(item: ItemDoInicio): string {
  return item.contexto ? `${item.origem} ${item.contexto}` : item.origem;
}

/** "2026-11-09" vira "09/11/2026", sem passar por fuso; sem prazo, "Sem prazo". */
function dataDoItem(item: ItemDoInicio): string {
  if (!item.prazo) return "Sem prazo";
  const [ano, mes, dia] = item.prazo.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** O módulo de cada tela dona, para o "Ir para <módulo>" do menu da linha. */
const MODULO_DA_TELA: Record<string, [nome: string, href: string]> = {
  pendencias: ["Pendências", "/pendencias"],
  reunioes: ["Reuniões", "/reunioes"],
  rotinas: ["Rotinas", "/rotinas"],
  pops: ["POPs", "/pops"],
  ouvidoria: ["Ouvidoria", "/ouvidoria"],
  "seguranca-do-paciente": ["o NSP", "/seguranca-do-paciente"],
  "contas-medicas": ["Contas médicas", "/contas-medicas"],
  "comite-de-conduta": ["o Comitê de Conduta", "/comite-de-conduta"],
};

/** O "⋮ Mais opções" da linha: abrir, a Reunião de origem quando há e o módulo. */
function menuDoItem(item: ItemDoInicio): ItemDoMenu[] {
  const segmento = item.destino.split(/[?#]/)[0].split("/")[1] ?? "";
  const modulo = MODULO_DA_TELA[segmento];
  return [
    { rotulo: "Abrir", href: item.destino },
    ...(item.id_reuniao ? [{ rotulo: "Ver a Reunião de origem", href: `/reunioes/${item.id_reuniao}` }] : []),
    ...(modulo ? [{ rotulo: `Ir para ${modulo[0]}`, href: modulo[1] }] : []),
  ];
}

const ICONE_DO_TITULO = { size: 20, strokeWidth: 1.75 } as const;

interface Props {
  refDoBloco: RefObject<HTMLElement | null>;
  inicio: InicioDaPessoa;
  aba: AbaDasPendencias;
  aoTrocarAba: (aba: AbaDasPendencias) => void;
  /** O que a pessoa em dia entregou nos últimos 7 dias; `null` fora disso. */
  entregues: Entrega[] | null;
  falhouAoAbrir: boolean;
  aoResolver: () => void;
  aoAbrirPendencia: (id: string) => void;
}

/**
 * O bloco "Minhas pendências" do Início (issue #2405, o `#minhas-pendencias`
 * do `pInicio`): o cabeçalho com os filtros de área e de prioridade e o Ver
 * todas, as abas por prazo com o contador do servidor, a lista corrida sem
 * cabeçalho de grupo, o paginador e o aviso do pé. A Fila do papel, que a
 * referência não tem, fica logo abaixo da lista.
 */
export function MinhasPendencias({
  refDoBloco,
  inicio,
  aba,
  aoTrocarAba,
  entregues,
  falhouAoAbrir,
  aoResolver,
  aoAbrirPendencia,
}: Props) {
  const [area, setArea] = useState(TODAS_AS_AREAS);
  const [ordem, setOrdem] = useState<Ordem>("urgente");
  const [porPagina, setPorPagina] = useState(POR_PAGINA_DE_SAIDA);
  // A página vale para a aba em que foi escolhida: trocar de aba (aqui ou
  // pelo cartão do topo) volta para a primeira.
  const [paginaDaAba, setPaginaDaAba] = useState<{ aba: AbaDasPendencias; pagina: number }>({ aba, pagina: 1 });
  const [enviando, setEnviando] = useState<string | null>(null);
  const [falhouUmClique, setFalhouUmClique] = useState(false);

  async function umClique(chave: string, acao: { endpoint: string }) {
    setEnviando(chave);
    setFalhouUmClique(false);
    try {
      const res = await fetch(acao.endpoint, { method: "POST", headers: await cabecalhoDeAcesso() });
      if (!res.ok) throw new Error(String(res.status));
      aoResolver();
    } catch {
      setFalhouUmClique(true);
    } finally {
      setEnviando(null);
    }
  }

  function paraLinha(item: ItemDoInicio): ItemDaLista {
    const chave = `${item.tipo}:${item.id}`;
    const acaoDeUmClique = item.acao_de_um_clique;
    return {
      chave,
      nivel: nivelDoItem(item.nivel_do_prazo),
      situacao: situacaoDoItem(item),
      titulo: item.titulo,
      contexto: legendaDoItem(item),
      etiqueta: <Etiqueta>{item.area}</Etiqueta>,
      data: dataDoItem(item),
      menu: menuDoItem(item),
      acao: acaoDeUmClique
        ? {
            rotulo: acaoDeUmClique.rotulo,
            rotuloAcessivel: `${acaoDeUmClique.rotulo}: ${item.titulo}`,
            carregando: enviando === chave,
            aoClicar: () => void umClique(chave, acaoDeUmClique),
          }
        : {
            rotulo: item.acao,
            href: item.destino,
            rotuloAcessivel: `${item.acao}: ${item.titulo}`,
            // A Pendência abre em pop-up no próprio Início; o destino continua no link.
            aoClicar:
              item.tipo === "pendencia"
                ? (evento: MouseEvent<HTMLElement>) => {
                    if (!eCliqueComum(evento)) return;
                    evento.preventDefault();
                    aoAbrirPendencia(item.id);
                  }
                : undefined,
          },
      segundaAcao: item.acao_secundaria
        ? {
            rotulo: item.acao_secundaria.rotulo,
            href: item.acao_secundaria.destino,
            rotuloAcessivel: `${item.acao_secundaria.rotulo}: ${item.titulo}`,
          }
        : undefined,
    };
  }

  // Só o que está na fila: o item além de 7 dias vem do servidor sem grupo.
  const naFila = inicio.itens.filter((item) => item.grupo != null);
  const abas: AbaDoGrupo[] = [
    { id: "todas", rotulo: "Todas", contador: naFila.length },
    { id: "passou_do_prazo", rotulo: "Atrasadas", contador: inicio.contadores.passou_do_prazo },
    { id: "ate_48_horas", rotulo: "48 horas", contador: inicio.contadores.ate_48_horas },
    { id: "proximos_7_dias", rotulo: "Próximas", contador: inicio.contadores.proximos_7_dias },
    { id: "sem_prazo", rotulo: "Sem prazo", contador: naFila.filter((item) => item.grupo === "sem_prazo").length },
  ];
  const areas = [...new Set(naFila.map((item) => item.area))];
  // A área escolhida que sai da lista depois de uma ação (a única Rotina
  // realizada, a única Pendência concluída no pop-up) volta o filtro para
  // Todas: sem isso a lista ficaria vazia dizendo que a pessoa está em dia.
  if (area !== TODAS_AS_AREAS && !areas.includes(area)) setArea(TODAS_AS_AREAS);

  const filtrada = naFila
    .filter((item) => aba === "todas" || item.grupo === aba)
    .filter((item) => area === TODAS_AS_AREAS || item.area === area);
  // O servidor manda do mais vencido ao mais distante, com o Sem prazo no fim.
  const lista = ordem === "urgente" ? filtrada : [...filtrada].reverse();
  const paginas = totalDePaginas(lista.length, porPagina);
  const pagina = Math.min(paginaDaAba.aba === aba ? paginaDaAba.pagina : 1, paginas);
  const daPagina = lista.slice((pagina - 1) * porPagina, pagina * porPagina);
  // Uma ação cheia só, na primeira linha vencida da lista: a página que não a
  // tem fica toda de contorno.
  const primeiraVencida = lista.find((item) => nivelDoItem(item.nivel_do_prazo) === 5);
  const linhas = daPagina.map(paraLinha);

  const irParaPagina = (nova: number) => setPaginaDaAba({ aba, pagina: nova });
  const vencidas = inicio.contadores.passou_do_prazo;

  return (
    <section
      ref={refDoBloco}
      id="minhas-pendencias"
      aria-labelledby="titulo-minhas-pendencias"
      className="min-w-0 flex flex-col gap-4 bg-surface rounded-(--raio) border border-border p-5 max-md:p-4 scroll-mt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-minhas-pendencias" className="flex items-center gap-2" style={TITULO}>
          <ClipboardList aria-hidden {...ICONE_DO_TITULO} style={{ color: "var(--cor-acao)", flex: "none" }} />
          Minhas pendências
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <FiltroEmPilula
            rotulo="Área"
            opcoes={[
              { valor: TODAS_AS_AREAS, texto: "Todas" },
              ...areas.map((nome) => ({ valor: nome, texto: nome })),
            ]}
            valor={area}
            aoEscolher={(valor) => {
              setArea(valor);
              irParaPagina(1);
            }}
          />
          <FiltroEmPilula
            rotulo="Prioridade"
            opcoes={[
              { valor: "urgente", texto: "Mais urgente primeiro" },
              { valor: "distante", texto: "Prazo mais distante primeiro" },
            ]}
            valor={ordem}
            aoEscolher={(valor) => {
              setOrdem(valor as Ordem);
              irParaPagina(1);
            }}
          />
          <Link href="/pendencias" className={CLASSE_DO_VER_TODAS} style={ROTULO}>
            Ver todas
            <ArrowRight aria-hidden size={16} strokeWidth={2} />
          </Link>
        </div>
      </div>

      <Abas rotulo="Filtrar as pendências" abas={abas} ativa={aba} aoTrocar={(id) => aoTrocarAba(id as AbaDasPendencias)} idDoPainel="painel-das-pendencias" />

      <div id="painel-das-pendencias" role="tabpanel" aria-labelledby={`aba-${aba}`} className="min-w-0 flex flex-col gap-4">
        {inicio.avisos.map((aviso) => (
          <Aviso key={aviso.fonte} estado="atencao" titulo="Parte do Início não carregou">
            {aviso.mensagem}
          </Aviso>
        ))}
        {falhouAoAbrir && (
          <Aviso estado="critico" titulo="A Pendência não abriu">
            Tente de novo em instantes.
          </Aviso>
        )}
        {falhouUmClique && (
          <Aviso estado="critico" titulo="Não deu para confirmar agora">
            Tente de novo.
          </Aviso>
        )}

        {lista.length === 0 ? (
          <p className="text-base text-text">
            {aba === "todas" ? "Nenhuma pendência aberta. Você está em dia." : "Nenhuma pendência nesta aba."}
          </p>
        ) : (
          <>
            <ListaDeLinhas
              rotulo="Minhas pendências"
              itens={linhas}
              semAcaoCheia={!primeiraVencida || !daPagina.includes(primeiraVencida)}
            />
            <Paginador
              total={lista.length}
              pagina={pagina}
              porPagina={porPagina}
              aoMudarPagina={irParaPagina}
              aoMudarPorPagina={(novo) => {
                setPorPagina(novo);
                irParaPagina(1);
              }}
              nomeDoItem={["pendência", "pendências"]}
            />
          </>
        )}

        {entregues && <EntreguesNaSemana entregues={entregues} />}
      </div>

      {/* A Fila do papel fica à parte e fora da frase e dos números
          (ADR 0104, decisão 6): a fila é do papel, não da pessoa. */}
      {inicio.filas_do_papel.length > 0 && (
        <section aria-label="Fila do papel" className="flex flex-col gap-1">
          <CabecalhoDeGrupo titulo="Fila do papel" contador={inicio.filas_do_papel.length} etapa="neutro" />
          <ul className="flex flex-col">
            {inicio.filas_do_papel.map((fila) => (
              <li key={fila.fila} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-base text-text break-words">{fila.titulo}</p>
                  <p className="text-xs text-text-secondary break-words">{fila.resumo}</p>
                </div>
                <Link href={fila.destino} className={`${classeDoBotao({ variante: "contorno", tamanho: "linha" })} max-md:w-full`}>
                  Abrir a fila
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Aviso estado="informacao">
        {vencidas > 0
          ? `Você possui ${vencidas} ${vencidas === 1 ? "pendência atrasada" : "pendências atrasadas"}. Recomendamos regularizar o quanto antes.`
          : "Nenhuma pendência atrasada. Continue assim."}
      </Aviso>
    </section>
  );
}

/** "2026-11-17" vira "17/11", sem passar por fuso. */
function diaEMes(iso: string): string {
  const [, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}`;
}

const TITULO_DA_SEMANA = "Entregue nos últimos 7 dias";

/** Quem está em dia vê o que entregou nos últimos 7 dias (issue #1946). */
function EntreguesNaSemana({ entregues }: { entregues: Entrega[] }) {
  return (
    <div className="flex flex-col gap-1">
      <CabecalhoDeGrupo titulo={TITULO_DA_SEMANA} contador={entregues.length} etapa="neutro" />
      {entregues.length === 0 ? (
        <p className="px-4 py-3 text-sm text-text-secondary">Nada entregue nos últimos 7 dias.</p>
      ) : (
        <ul aria-label={TITULO_DA_SEMANA} className="flex flex-col">
          {entregues.map((entrega, indice) => (
            <li key={`${entrega.id}:${indice}`} className="px-4 py-3">
              <p className="text-base text-text break-words">{entrega.titulo}</p>
              <p className="text-xs text-text-secondary">
                {`Entregue em ${diaEMes(entrega.concluida_em)}, ${entrega.no_prazo ? "no prazo" : "fora do prazo"}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const TITULO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const ROTULO: CSSProperties = {
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

/** O `.filtro-link` da referência: um link de 40 px no fundo rebaixado, ao lado dos filtros. */
const CLASSE_DO_VER_TODAS =
  "inline-flex items-center gap-(--espaco-2) whitespace-nowrap no-underline px-(--espaco-3) " +
  "h-(--altura-campo) max-md:h-(--altura-aba-celular) rounded-(--raio) " +
  "bg-(--cor-superficie-rebaixada) hover:bg-(--cor-superficie-selecionada) " +
  "transition-colors duration-(--tempo-hover) motion-reduce:transition-none " +
  ANEL_NO_FOCO;
