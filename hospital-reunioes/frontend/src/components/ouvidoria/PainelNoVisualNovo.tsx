"use client";

/**
 * O Painel da Ouvidoria igual à referência (issue #2407, PRD #2342): o topo
 * do módulo com a aba Painel marcada e, de cima para baixo, Críticos,
 * Números de agora, Atrasos das áreas e da Ouvidoria, No prazo em 90 dias,
 * Notas externas e Por área. A página continua dona da leitura (polling,
 * perda de acesso, degradação); aqui só se desenha o que ela leu.
 *
 * Fora da referência, e por isso fora desta tela com a chave ligada:
 * Próximos vencimentos, os números "Respondido no prazo no mês" e "Para
 * revisar" (que vira o link do bloco de 90 dias), a Legenda e as colunas
 * Responsável e Atraso do pior caso da tabela.
 */

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";

import { BarraDeProgresso } from "@/components/ui/BarraDeProgresso";
import { classeDoBotao } from "@/components/ui/Botao";
import { CartaoDeNumero } from "@/components/ui/CartaoDeNumero";
import { ListaDeLinhas, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import { textoDaCobranca, tomDaCobranca, type ResultadoDaCobranca } from "@/lib/ouvidoria/cobranca";
import { ASSUNTO_NAO_GERADO, seloDoCaso, type ManifestacaoIndice } from "@/lib/ouvidoria/fila";
import { doisAlgarismos } from "@/lib/ouvidoria/modulo";
import { formatarNota, ROTULO_FONTE, type FonteExterna } from "@/lib/ouvidoria/nota-externa";
import {
  atrasosDaOuvidoria,
  atrasosDasAreas,
  casosDoNumero,
  criticosAbertos,
  rotuloDoSetor,
  type NumeroDoAgora,
  type PendenciaDeArea,
} from "@/lib/ouvidoria/painel";
import { createClient } from "@/lib/supabase/client";

import { CARTAO_BRANCO, MARGEM_DA_GRADE, TopoDaOuvidoria } from "./TopoDaOuvidoria";

/** O que o Painel lê das métricas em 90 dias. */
export interface MetricasDos90Dias {
  pendencias_por_area: PendenciaDeArea[];
  prazo_por_area: { setor: string; medidos: number; cumpridos: number; percentual_cumprido: number | null; total?: number }[];
  prazo: { trechos?: { trecho: string; medidos?: number; cumpridos?: number; percentual_cumprido: number | null }[] } | null;
}

interface NotaExterna {
  fonte: FonteExterna;
  nota: number | null;
  escala: number;
  registrada_em: string | null;
}

interface PainelNoVisualNovoProps {
  perfil: string | null | undefined;
  casos: ManifestacaoIndice[] | null;
  hoje: string | null;
  metricas: MetricasDos90Dias | null;
  paraRevisar: number | null;
  atualizadoEm: string | null;
  /** Os avisos de leitura incompleta e de instabilidade, já montados pela página. */
  avisos: ReactNode;
  cobrancas: Record<string, ResultadoDaCobranca>;
  aoCobrar: (caso: ManifestacaoIndice) => void;
}

const NUMEROS: { chave: NumeroDoAgora; rotulo: string }[] = [
  { chave: "atrasados", rotulo: "Atrasados" },
  { chave: "vencem", rotulo: "Vencem em até 2 dias úteis" },
  { chave: "triagem", rotulo: "Aguardando validação" },
];

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

/** "3 casos atrasados agora. 1 caso grave em andamento." */
export function situacaoDoPainel(atrasados: number, graves: number): string {
  return (
    `${plural(atrasados, "caso atrasado agora", "casos atrasados agora")}. ` +
    `${plural(graves, "caso grave em andamento", "casos graves em andamento")}.`
  );
}

function useNotasExternas(): NotaExterna[] | null {
  const [notas, setNotas] = useState<NotaExterna[] | null>(null);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const {
        data: { session },
      } = await createClient().auth.getSession();
      if (!session?.access_token) return;
      try {
        const res = await fetch("/api/ouvidoria/nota-externa", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        if (res.ok && vivo) setNotas(((await res.json()) as { notas: NotaExterna[] }).notas ?? []);
      } catch {
        // Sem a nota, o bloco diz que não carregou.
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);
  return notas;
}

function Bloco({ titulo, apoio, critico = false, children }: { titulo: string; apoio?: ReactNode; critico?: boolean; children: ReactNode }) {
  return (
    <section
      data-bloco-do-painel={titulo}
      className="flex flex-col gap-(--espaco-3) min-w-0"
      style={
        critico
          ? {
              ...CARTAO_BRANCO,
              background: "var(--cor-critico-fundo)",
              borderColor: "var(--cor-critico-borda)",
              boxShadow: "inset 4px 0 0 var(--cor-critico-solido)",
            }
          : CARTAO_BRANCO
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-(--espaco-2)">
        <h2 style={TITULO_DO_BLOCO}>{titulo}</h2>
        {apoio ? <span style={LEGENDA}>{apoio}</span> : null}
      </div>
      {children}
    </section>
  );
}

function NaoCarregou() {
  return <p style={LEGENDA}>Não foi possível carregar. Este bloco não está dizendo que não há nada.</p>;
}

function Vazio({ texto }: { texto: string }) {
  return <p style={LEGENDA}>{texto}</p>;
}

export function PainelNoVisualNovo({
  perfil,
  casos,
  hoje,
  metricas,
  paraRevisar,
  atualizadoEm,
  avisos,
  cobrancas,
  aoCobrar,
}: PainelNoVisualNovoProps) {
  const [numero, setNumero] = useState<NumeroDoAgora | null>(null);
  const notas = useNotasExternas();
  const prontos = casos && hoje ? { casos, hoje } : null;
  const responsavelPorSetor = new Map((metricas?.pendencias_por_area ?? []).map((l) => [l.setor, l.responsavel]));
  const nomeDe = (setor: string) => responsavelPorSetor.get(setor) ?? null;

  const criticos = prontos ? criticosAbertos(prontos.casos) : null;
  const daArea = prontos ? atrasosDasAreas(prontos.casos, prontos.hoje) : null;
  const daOuvidoria = prontos ? atrasosDaOuvidoria(prontos.casos, prontos.hoje) : null;
  const atrasados = prontos ? casosDoNumero("atrasados", prontos.casos, prontos.hoje).length : 0;

  const area = metricas?.prazo?.trechos?.find((t) => t.trecho === "area");
  const percentual = typeof area?.percentual_cumprido === "number" ? area.percentual_cumprido : null;

  /**
   * O botão Cobrar e o que a cobrança deu, na linha do caso. Gira só enquanto
   * espera; reenviada, fica travado, porque cada clique a mais manda de novo o
   * relato e um token novo do portal. A recusa e a falha aparecem na linha,
   * como no card do Painel de hoje: setor sem responsável não fica em silêncio.
   */
  function cobrancaDaLinha(caso: ManifestacaoIndice): Pick<ItemDaLista, "extra"> & {
    carregando: boolean;
    desabilitado: boolean;
  } {
    const cobranca = cobrancas[caso.id];
    return {
      carregando: cobranca?.fase === "enviando",
      desabilitado: cobranca?.fase === "reenviada",
      extra:
        cobranca && cobranca.fase !== "enviando" ? (
          <p role="status" data-cobranca={tomDaCobranca(cobranca)} style={{ ...LEGENDA, color: COR_DA_COBRANCA[tomDaCobranca(cobranca)] }}>
            {textoDaCobranca(cobranca)}
          </p>
        ) : undefined,
    };
  }

  function linhaDoCaso(caso: ManifestacaoIndice, comCobrar: boolean): ItemDaLista {
    const selo = seloDoCaso(caso);
    const responsavel = nomeDe(caso.setor);
    const podeCobrar = comCobrar && caso.status === "aguardando_area";
    const { extra, carregando, desabilitado } = cobrancaDaLinha(caso);
    return {
      chave: caso.id,
      nivel: selo.nivel,
      situacao: selo.rotulo,
      sobrelinha: caso.protocolo,
      titulo: caso.assunto || ASSUNTO_NAO_GERADO,
      contexto: [rotuloDoSetor(caso.setor), responsavel ?? "área a definir"].join(" · "),
      extra: podeCobrar ? extra : undefined,
      acao: podeCobrar
        ? {
            rotulo: responsavel ? `Cobrar ${responsavel.split(" ")[0]}` : "Cobrar",
            aoClicar: () => aoCobrar(caso),
            carregando,
            desabilitado,
          }
        : { rotulo: "Abrir", href: `/ouvidoria/m/${caso.protocolo}` },
    };
  }

  const colunasPorArea: ColunaDaTabela<LinhaDaArea>[] = [
    { chave: "area", titulo: "Área", celula: (l) => rotuloDoSetor(l.setor) },
    { chave: "aberto", titulo: "Em aberto", tipo: "numero", celula: (l) => l.emAberto },
    {
      chave: "atrasados",
      titulo: "Atrasados",
      tipo: "numero",
      celula: (l) => (
        <span data-atrasados={l.atrasados} style={l.atrasados > 0 ? { color: "var(--cor-critico-texto)" } : undefined}>
          {l.atrasados}
        </span>
      ),
    },
    { chave: "total", titulo: "Total em 90 dias", tipo: "numero", celula: (l) => (l.total === null ? "-" : l.total) },
    {
      chave: "respondidos",
      titulo: "Respondidos",
      celula: (l) =>
        l.noPrazo === null ? (
          "-"
        ) : (
          <span style={{ display: "block", width: "140px", maxWidth: "100%" }}>
            <BarraDeProgresso rotulo={`${rotuloDoSetor(l.setor)}: respondidos no prazo`} valor={l.noPrazo} />
          </span>
        ),
    },
  ];

  return (
    <div data-painel-da-ouvidoria="" className="min-w-0">
      <TopoDaOuvidoria
        aba="painel"
        perfil={perfil}
        titulo="Painel da Ouvidoria"
        situacao={
          prontos && criticos ? situacaoDoPainel(atrasados, criticos.length) : "Carregando o painel"
        }
        manifestacoes={casos}
        noPrazo90={percentual}
        acao={
          <Link href="/ouvidoria" className={classeDoBotao({ variante: "clara" })}>
            Ir para a fila
          </Link>
        }
      />
      <div className={`${MARGEM_DA_GRADE} py-(--espaco-6) flex flex-col gap-(--espaco-4) min-w-0`}>
        {avisos}

        {criticos && criticos.length === 0 ? (
          <section data-bloco-do-painel="Críticos" style={{ ...CARTAO_BRANCO, padding: "var(--espaco-3) var(--espaco-5)" }}>
            <p style={LEGENDA}>
              <strong style={TITULO_DO_BLOCO}>Críticos</strong> Nenhum caso crítico aberto.
            </p>
          </section>
        ) : (
          <Bloco titulo="Críticos" apoio="casos graves em andamento" critico>
            {criticos === null ? (
              <NaoCarregou />
            ) : (
              <ListaDeLinhas rotulo="Críticos" itens={criticos.map((c) => linhaDoCaso(c, true))} />
            )}
          </Bloco>
        )}

        <Bloco titulo="Números de agora" apoio={atualizadoEm ? `Atualizado às ${atualizadoEm} · atualiza sozinho` : undefined}>
          <div className="grid gap-(--espaco-3) md:grid-cols-3">
            {NUMEROS.map(({ chave, rotulo }) => {
              const quantos = prontos ? casosDoNumero(chave, prontos.casos, prontos.hoje).length : null;
              return (
                <CartaoDeNumero
                  key={chave}
                  rotulo={rotulo}
                  valor={quantos === null ? "-" : doisAlgarismos(quantos)}
                  tom={chave === "atrasados" && (quantos ?? 0) > 0 ? "critico" : "neutro"}
                  destaque={numero === chave}
                  aoClicar={() => setNumero((antes) => (antes === chave ? null : chave))}
                />
              );
            })}
          </div>
          <p style={LEGENDA}>{numero ? "Mostrando a lista abaixo. Clique de novo para fechar." : "Clique para ver os casos."}</p>
          {numero && prontos ? (
            casosDoNumero(numero, prontos.casos, prontos.hoje).length === 0 ? (
              <Vazio texto="Nenhum caso aqui agora." />
            ) : (
              <ListaDeLinhas
                rotulo={NUMEROS.find((n) => n.chave === numero)?.rotulo ?? "Casos"}
                itens={casosDoNumero(numero, prontos.casos, prontos.hoje).map((c) => linhaDoCaso(c, true))}
                semAcaoCheia
              />
            )
          ) : null}
        </Bloco>

        <div className="grid gap-(--espaco-4) lg:grid-cols-2 min-w-0">
          <Bloco titulo="Atrasos das áreas">
            {daArea === null ? (
              <NaoCarregou />
            ) : daArea.length === 0 ? (
              <Vazio texto="Nenhuma área com resposta vencida agora." />
            ) : (
              <ListaDeLinhas
                rotulo="Atrasos das áreas"
                semAcaoCheia
                itens={daArea.map((caso) => {
                  const selo = seloDoCaso(caso);
                  const { extra, carregando, desabilitado } = cobrancaDaLinha(caso);
                  return {
                    chave: caso.id,
                    nivel: selo.nivel,
                    situacao: selo.rotulo,
                    titulo: nomeDe(caso.setor) ?? rotuloDoSetor(caso.setor),
                    contexto: `${rotuloDoSetor(caso.setor)} · ${caso.protocolo}`,
                    extra,
                    acao: {
                      rotulo: "Cobrar",
                      rotuloAcessivel: `Cobrar ${caso.protocolo}`,
                      aoClicar: () => aoCobrar(caso),
                      carregando,
                      desabilitado,
                    },
                  };
                })}
              />
            )}
          </Bloco>
          <Bloco titulo="Atrasos da Ouvidoria" apoio="Validação dentro de 1 dia útil.">
            {daOuvidoria === null ? (
              <NaoCarregou />
            ) : daOuvidoria.length === 0 ? (
              <Vazio texto="Tudo validado no prazo." />
            ) : (
              <ListaDeLinhas
                rotulo="Atrasos da Ouvidoria"
                semAcaoCheia
                itens={daOuvidoria.map((caso) => {
                  const selo = seloDoCaso(caso);
                  return {
                    chave: caso.id,
                    nivel: selo.nivel,
                    situacao: selo.rotulo,
                    titulo: caso.protocolo,
                    contexto: caso.assunto || ASSUNTO_NAO_GERADO,
                    acao: { rotulo: "Validar", href: `/ouvidoria/m/${caso.protocolo}`, rotuloAcessivel: `Validar ${caso.protocolo}` },
                  };
                })}
              />
            )}
          </Bloco>
        </div>

        <div className="grid gap-(--espaco-4) lg:grid-cols-2 min-w-0">
          <Bloco titulo="No prazo em 90 dias">
            {metricas === null ? (
              <NaoCarregou />
            ) : (
              <>
                <p data-no-prazo-90="" style={NUMERO_GRANDE}>
                  {percentual === null ? "-" : `${Math.round(percentual)}%`}
                </p>
                <BarraDeProgresso rotulo="Respondidos no prazo em 90 dias" valor={percentual ?? 0} tom="sucesso" />
                <p style={LEGENDA}>
                  {typeof area?.medidos === "number" && typeof area.cumpridos === "number"
                    ? `${area.cumpridos} de ${area.medidos} casos respondidos dentro do prazo. `
                    : ""}
                  <Link href="/ouvidoria/avaliacoes?revisar=1" style={{ color: "var(--cor-acao)" }}>
                    {paraRevisar === null
                      ? "Avaliações para revisar"
                      : plural(paraRevisar, "avaliação para revisar", "avaliações para revisar")}
                  </Link>
                  .
                </p>
              </>
            )}
          </Bloco>
          <Bloco titulo="Notas externas">
            {notas === null ? (
              <NaoCarregou />
            ) : (
              <dl className="flex flex-col gap-(--espaco-3)" style={{ margin: 0 }}>
                {notas.map((nota) => (
                  <div key={nota.fonte} className="flex flex-wrap items-center gap-x-(--espaco-3) gap-y-(--espaco-1)">
                    <dt style={{ ...LEGENDA, minWidth: "120px" }}>{ROTULO_FONTE[nota.fonte] ?? nota.fonte}</dt>
                    <dd className="flex flex-wrap items-center gap-(--espaco-2)" style={{ margin: 0 }}>
                      <strong style={{ font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" }}>
                        {nota.nota === null ? "Sem registro" : formatarNota(nota.nota, nota.escala)}
                      </strong>
                      {nota.fonte === "google" && nota.nota !== null ? <Estrelas nota={nota.nota} /> : null}
                      {nota.registrada_em ? (
                        <span style={LEGENDA}>
                          registrado em {new Date(nota.registrada_em).toLocaleDateString("pt-BR")}
                        </span>
                      ) : null}
                      {nota.fonte === "reclame_aqui" ? (
                        <Link href="/ouvidoria/nota-externa" className={classeDoBotao({ variante: "contorno", tamanho: "linha" })}>
                          Registrar nova nota
                        </Link>
                      ) : null}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </Bloco>
        </div>

        <Bloco titulo="Por área">
          {metricas === null ? (
            <NaoCarregou />
          ) : (
            <Tabela
              legenda="Casos por área"
              colunas={colunasPorArea}
              linhas={linhasDaArea(metricas)}
              chaveDaLinha={(l) => l.setor}
            />
          )}
        </Bloco>
      </div>
    </div>
  );
}

interface LinhaDaArea {
  setor: string;
  emAberto: number;
  atrasados: number;
  total: number | null;
  noPrazo: number | null;
}

/**
 * A tabela Por área: o que cada área deve agora (`pendencias_por_area`) ao
 * lado do que entrou nos 90 dias (`prazo_por_area`, com o `total`). Dois
 * universos, e nenhum soma com o outro; a área com mais em aberto vem antes.
 */
export function linhasDaArea(metricas: MetricasDos90Dias): LinhaDaArea[] {
  const doPeriodo = new Map(metricas.prazo_por_area.map((l) => [l.setor, l]));
  const setores = [...new Set([...metricas.pendencias_por_area.map((l) => l.setor), ...doPeriodo.keys()])];
  const pendencia = new Map(metricas.pendencias_por_area.map((l) => [l.setor, l]));
  return setores
    .map((setor) => ({
      setor,
      emAberto: pendencia.get(setor)?.pendentes ?? 0,
      atrasados: pendencia.get(setor)?.vencidas ?? 0,
      total: doPeriodo.get(setor)?.total ?? null,
      noPrazo: doPeriodo.get(setor)?.percentual_cumprido ?? null,
    }))
    .sort((a, b) => b.emAberto - a.emAberto || a.setor.localeCompare(b.setor, "pt-BR"));
}

/** As estrelas da nota do Google: as cheias e, em cinza, as que faltam. */
function Estrelas({ nota }: { nota: number }) {
  const cheias = Math.round(nota);
  return (
    <span role="img" aria-label={`${nota.toLocaleString("pt-BR")} de 5 estrelas`} style={{ letterSpacing: "1px" }}>
      <span aria-hidden style={{ color: "var(--cor-dourado-vivo)" }}>
        {"★".repeat(cheias)}
      </span>
      <span aria-hidden style={{ color: "var(--cor-borda)" }}>
        {"★".repeat(Math.max(0, 5 - cheias))}
      </span>
    </span>
  );
}

const TITULO_DO_BLOCO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

const LEGENDA: CSSProperties = {
  margin: 0,
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};

/** A cor da frase da cobrança, pelo tom que a resposta afirmou. */
const COR_DA_COBRANCA: Record<"ok" | "alerta" | "neutro", string> = {
  ok: "var(--cor-sucesso-texto)",
  alerta: "var(--cor-atencao-texto)",
  neutro: "var(--cor-texto-secundario)",
};

const NUMERO_GRANDE: CSSProperties = {
  margin: 0,
  font: "var(--texto-numero)",
  fontVariantNumeric: "tabular-nums",
  color: "var(--cor-sucesso-texto)",
};
