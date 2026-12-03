"use client";

/**
 * PROTÓTIPO, descartável (#2481, ADR 0121). Três variantes da Pauta do mês na
 * rota /admin/central-de-comando/pauta-do-mes, pelo `?variant=`:
 *
 * - A, Lista com decisão na linha: os temas em lista, cada um com os seus três
 *   botões, e o mix ao lado, conferindo a pauta contra a configuração.
 * - B, Planilha: todos os temas numa tabela densa, decisões marcadas e
 *   confirmadas de uma vez, com o custo total no rodapé fixo.
 * - C, Dossiê por tema: um cartão por tema, com o dado que o justificou em
 *   destaque, decidido um a um; o mix fica numa folha lateral.
 *
 * As três começam sem pauta, no botão "Montar a pauta de janeiro" com o custo.
 */

import { useState, type CSSProperties } from "react";
import { Check, Loader2, PenLine, Settings2, Sparkles, X } from "lucide-react";

import { Botao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import { BarraDeVariantes, useVariante, type VarianteDoPrototipo } from "@/components/prototipo/BarraDeVariantes";

import { CAMPO_TEXTO, CARTAO, CORPO, EtiquetaDoFormato, LEGENDA, Miolo, NUMERO, ROTULO, Sangria, TITULO_BLOCO, TITULO_SECAO, useAvisoBreve } from "./comum";
import {
  CUSTO_PAUTA,
  CUSTO_PRODUCAO_POR_PECA,
  MIX_INICIAL,
  PAUTA_DE_JANEIRO,
  dataCurta,
  diaDaSemana,
  type Decisao,
  type ItemDoMix,
  type TemaDaPauta,
} from "./dados";

export const VARIANTES_DA_PAUTA: readonly VarianteDoPrototipo[] = [
  { chave: "A", nome: "Lista com decisão na linha" },
  { chave: "B", nome: "Planilha" },
  { chave: "C", nome: "Dossiê por tema" },
];

/* ------------------------------------------------------------ estado */

type Etapa = "vazia" | "montando" | "pronta";

interface Pauta {
  etapa: Etapa;
  montar: () => void;
  decisoes: Record<string, Decisao>;
  notas: Record<string, string>;
  decidir: (id: string, d: Decisao, nota?: string) => void;
  mix: ItemDoMix[];
  mudarMix: (chave: string, valor: number) => void;
}

function usePauta(): [Pauta, React.ReactNode] {
  const [etapa, setEtapa] = useState<Etapa>("vazia");
  const [decisoes, setDecisoes] = useState<Record<string, Decisao>>({});
  const [notas, setNotas] = useState<Record<string, string>>({});
  const [mix, setMix] = useState(MIX_INICIAL);
  const [aviso, avisar] = useAvisoBreve();
  return [
    {
      etapa,
      montar: () => {
        setEtapa("montando");
        setTimeout(() => setEtapa("pronta"), 2600);
      },
      decisoes,
      notas,
      decidir: (id, d, nota) => {
        setDecisoes((atual) => ({ ...atual, [id]: d }));
        if (nota !== undefined) setNotas((atual) => ({ ...atual, [id]: nota }));
        if (d === "aprovado") avisar(`Tema aprovado; a produção custa cerca de ${CUSTO_PRODUCAO_POR_PECA}`);
        if (d === "ajuste") avisar("Ajuste pedido; o tema volta refeito");
        if (d === "recusado") avisar("Tema recusado; o motivo fica guardado");
      },
      mix,
      mudarMix: (chave, valor) => setMix((atual) => atual.map((m) => (m.chave === chave ? { ...m, valor } : m))),
    },
    aviso,
  ];
}

function reais(n: number): string {
  return `R$ ${n.toFixed(2).replace(".", ",")}`;
}

const SITUACAO = "A pauta de janeiro precisa estar aprovada até 20/12. Desde o dia 10, o lembrete está na sua Minha Fila.";

export function PautaDoMesPrototipo() {
  const variante = useVariante(VARIANTES_DA_PAUTA);
  const [pauta, aviso] = usePauta();
  return (
    <Sangria>
      {variante === "A" && <VarianteA pauta={pauta} />}
      {variante === "B" && <VarianteB pauta={pauta} />}
      {variante === "C" && <VarianteC pauta={pauta} />}
      {aviso}
      <BarraDeVariantes variantes={VARIANTES_DA_PAUTA} />
    </Sangria>
  );
}

/* ------------------------------------------------------ peças comuns */

function BotaoMontar({ pauta, variante = "clara" }: { pauta: Pauta; variante?: "clara" | "cheio" }) {
  if (pauta.etapa === "pronta") return null;
  return (
    <Botao variante={variante} carregando={pauta.etapa === "montando"} onClick={pauta.montar}>
      {pauta.etapa === "montando" ? "Montando a pauta…" : <><Sparkles size={18} /> Montar a pauta de janeiro · {CUSTO_PAUTA}</>}
    </Botao>
  );
}

function AntesDeMontar({ pauta }: { pauta: Pauta }) {
  return (
    <section className="p-6 space-y-4" style={{ ...CARTAO, maxWidth: 760 }}>
      <h2 style={TITULO_SECAO}>Pauta de janeiro</h2>
      {pauta.etapa === "vazia" ? (
        <>
          <p style={CORPO}>
            A agência lê o que o público procura e o que engaja, e propõe de 10 a 14 temas para janeiro, cada um com o
            dado que o justificou. Nada é produzido antes de você aprovar o tema.
          </p>
          <ul className="space-y-1" style={CORPO}>
            <li>· Buscas no Google (aguardando acesso: entra quando o acesso existir)</li>
            <li>· Google Analytics: as Áreas do site e a Origem do público</li>
            <li>· Instagram do hospital: as Principais publicações do ano</li>
            <li>· Calendário de saúde de janeiro</li>
            <li>· Assuntos da Ouvidoria de novembro, só contados</li>
          </ul>
          <p style={CORPO}>
            Custo estimado: <span style={ROTULO}>{CUSTO_PAUTA}</span> no Sonnet. Leva cerca de dois minutos.
          </p>
          <BotaoMontar pauta={pauta} variante="cheio" />
        </>
      ) : (
        <ol className="space-y-2" style={CORPO}>
          {["Lendo o Google Analytics", "Lendo o Instagram do hospital", "Cruzando com o calendário de saúde", "Escrevendo os temas"].map(
            (passo, i) => (
              <li key={passo} className="flex items-center gap-2">
                {i < 2 ? <Check size={18} style={{ color: "var(--cor-sucesso-texto)" }} /> : <Loader2 size={18} className="animate-spin" />}
                {passo}
              </li>
            ),
          )}
        </ol>
      )}
    </section>
  );
}

const TOM_DA_TRILHA = { "Agente faz": "neutro", "Gravação": "coral", "Instrução": "dourado" } as const;

function EtiquetaDaTrilha({ trilha }: { trilha: TemaDaPauta["trilha"] }) {
  return <Etiqueta tom={TOM_DA_TRILHA[trilha]}>{trilha}</Etiqueta>;
}

/** A pauta contra o mix: quantos de cada, e se passa do teto. */
function conferenciaDoMix(temas: TemaDaPauta[], decisoes: Record<string, Decisao>, mix: ItemDoMix[]) {
  const vivos = temas.filter((t) => decisoes[t.id] !== "recusado");
  const feed = vivos.filter((t) => ["Post", "Carrossel", "Reels"].includes(t.formato)).length;
  const blog = vivos.filter((t) => t.formato === "Blog").length;
  const venda = vivos.filter((t) => t.vendeServico).length;
  const teste = vivos.filter((t) => t.teste).length;
  const v = (c: string) => mix.find((m) => m.chave === c)?.valor ?? 0;
  const pct = (n: number) => (vivos.length ? Math.round((n / vivos.length) * 100) : 0);
  return [
    { rotulo: "Feed", texto: `${feed} de ${v("feed")}`, ok: feed >= v("feed"), falta: v("feed") - feed },
    { rotulo: "Blog", texto: `${blog} de ${v("blog")}`, ok: blog >= v("blog"), falta: v("blog") - blog },
    { rotulo: "Stories", texto: `${v("stories")} dias por semana, por instrução`, ok: true, falta: 0 },
    { rotulo: "Vende serviço", texto: `${pct(venda)}%, teto de ${v("venda")}%`, ok: pct(venda) <= v("venda"), falta: 0 },
    { rotulo: "Teste", texto: `${pct(teste)}%, meta de ${v("teste")}%`, ok: pct(teste) >= v("teste"), falta: 0 },
  ];
}

function ConfigDoMix({ pauta }: { pauta: Pauta }) {
  return (
    <div className="space-y-4">
      {pauta.mix.map((m) => (
        <div key={m.chave} className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p style={CORPO}>{m.rotulo}</p>
            <p style={LEGENDA}>{m.ajuda}</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              aria-label={m.rotulo}
              value={m.valor}
              min={0}
              onChange={(e) => pauta.mudarMix(m.chave, Number(e.target.value))}
              className="h-10 w-20 px-3 text-right"
              style={{ ...CAMPO_TEXTO, fontVariantNumeric: "tabular-nums" }}
            />
            <span style={{ ...LEGENDA, width: 84 }}>{m.unidade}</span>
          </div>
        </div>
      ))}
      <p style={LEGENDA}>Proposta do documento de expectativas. Vale para a próxima pauta montada.</p>
    </div>
  );
}

function ResumoDoMix({ pauta }: { pauta: Pauta }) {
  const linhas = conferenciaDoMix(PAUTA_DE_JANEIRO, pauta.decisoes, pauta.mix);
  return (
    <ul className="space-y-2">
      {linhas.map((l) => (
        <li key={l.rotulo} className="flex items-center justify-between gap-3" style={CORPO}>
          <span style={ROTULO}>{l.rotulo}</span>
          <span className="flex items-center gap-2" style={{ color: l.ok ? "var(--cor-texto)" : "var(--cor-alerta-texto)" }}>
            {l.texto}
            {l.ok ? <Check size={16} style={{ color: "var(--cor-sucesso-texto)" }} /> : <span style={LEGENDA}>{l.falta > 0 ? `faltam ${l.falta}` : "fora"}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function NotaDeAjuste({ aoConfirmar, aoCancelar }: { aoConfirmar: (nota: string) => void; aoCancelar: () => void }) {
  const [nota, setNota] = useState("");
  return (
    <div className="space-y-2 pt-2">
      <label style={ROTULO}>
        O que mudar no tema?
        <textarea
          rows={2}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          className="mt-2 w-full px-3 py-2"
          style={{ ...CAMPO_TEXTO, textTransform: "none", letterSpacing: "normal" }}
          placeholder="Falar da recepção sem prometer tempo de espera."
        />
      </label>
      <div className="flex gap-2">
        <Botao variante="texto" tamanho="linha" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao variante="contorno" tamanho="linha" desabilitado={nota.trim().length < 5} onClick={() => aoConfirmar(nota)}>
          Pedir ajuste
        </Botao>
      </div>
    </div>
  );
}

function SeloDaDecisao({ d }: { d: Decisao }) {
  if (d === "aprovado") return <Etiqueta tom="sucesso">Aprovado</Etiqueta>;
  if (d === "ajuste") return <Etiqueta tom="atencao">Ajuste pedido</Etiqueta>;
  if (d === "recusado") return <Etiqueta tom="critico">Recusado</Etiqueta>;
  return null;
}

function cabecalho(pauta: Pauta, apoio?: React.ReactNode) {
  const aprovados = Object.values(pauta.decisoes).filter((d) => d === "aprovado").length;
  const decididos = Object.values(pauta.decisoes).filter(Boolean).length;
  return (
    <FaixaDoTopo
      modulo="admin"
      sobre="Central de Comando"
      titulo="Pauta do mês"
      situacao={
        pauta.etapa === "pronta"
          ? `Janeiro: ${PAUTA_DE_JANEIRO.length} temas propostos, ${decididos} decididos, ${aprovados} aprovados. Prazo para aprovar: 20/12.`
          : SITUACAO
      }
      acao={<BotaoMontar pauta={pauta} />}
      acaoDeApoio={apoio}
    />
  );
}

/* ======================================================== Variante A */

function VarianteA({ pauta }: { pauta: Pauta }) {
  const [ajustando, setAjustando] = useState<string | null>(null);
  const pendentes = PAUTA_DE_JANEIRO.filter((t) => !pauta.decisoes[t.id]);
  return (
    <>
      {cabecalho(pauta)}
      <Miolo>
        {pauta.etapa !== "pronta" ? (
          <AntesDeMontar pauta={pauta} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className="space-y-2 min-w-0" aria-label="Temas de janeiro">
              {[...PAUTA_DE_JANEIRO]
                .sort((a, b) => a.data.localeCompare(b.data))
                .map((t) => {
                  const d = pauta.decisoes[t.id];
                  return (
                    <article
                      key={t.id}
                      className="flex gap-4 p-4"
                      style={{ ...CARTAO, opacity: d === "recusado" ? 0.6 : 1 }}
                    >
                      <div className="flex flex-col items-center justify-center w-14 h-14 flex-none" style={{ background: "var(--cor-superficie-rebaixada)", borderRadius: "var(--raio)" }}>
                        <span style={ROTULO}>{diaDaSemana(t.data)}</span>
                        <span style={{ font: "var(--texto-titulo-secao)", color: "var(--cor-texto-titulo)" }}>{t.data.slice(8)}</span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <EtiquetaDoFormato formato={t.formato} />
                          <EtiquetaDaTrilha trilha={t.trilha} />
                          {t.vendeServico && <Etiqueta tom="laranja">Vende serviço</Etiqueta>}
                          {t.teste && <Etiqueta tom="violeta">Teste</Etiqueta>}
                          <SeloDaDecisao d={d} />
                        </div>
                        <h3 className="normal-case" style={{ ...CORPO, color: "var(--cor-texto-titulo)" }}>{t.titulo}</h3>
                        <p style={LEGENDA}>
                          Por quê: {t.dado} <span style={ROTULO}>{t.numero}</span> · {t.fonte}
                        </p>
                        <p style={LEGENDA}>Previsão: {t.previsao}</p>
                        {pauta.notas[t.id] && <p style={LEGENDA}>Sua nota: {pauta.notas[t.id]}</p>}
                        {ajustando === t.id && (
                          <NotaDeAjuste
                            aoCancelar={() => setAjustando(null)}
                            aoConfirmar={(nota) => {
                              pauta.decidir(t.id, "ajuste", nota);
                              setAjustando(null);
                            }}
                          />
                        )}
                      </div>
                      <div className="flex flex-col gap-2 flex-none">
                        {!d ? (
                          <>
                            <Botao variante="contorno" tamanho="linha" onClick={() => pauta.decidir(t.id, "aprovado")}>
                              Aprovar
                            </Botao>
                            <Botao variante="texto" tamanho="linha" onClick={() => setAjustando(t.id)}>
                              Ajustar
                            </Botao>
                            <Botao variante="texto" tamanho="linha" onClick={() => pauta.decidir(t.id, "recusado", "")}>
                              Recusar
                            </Botao>
                          </>
                        ) : (
                          <Botao variante="texto" tamanho="linha" onClick={() => pauta.decidir(t.id, null)}>
                            Desfazer
                          </Botao>
                        )}
                      </div>
                    </article>
                  );
                })}
            </section>
            <aside className="space-y-4 self-start lg:sticky lg:top-4">
              <section className="p-5 space-y-3" style={CARTAO}>
                <h2 style={TITULO_BLOCO}>Aprovar o resto</h2>
                <p style={CORPO}>
                  {pendentes.length} temas sem decisão. Aprovar paga a produção: cerca de{" "}
                  <span style={ROTULO}>{reais(pendentes.length * 0.6)}</span>.
                </p>
                <Botao desabilitado={pendentes.length === 0} onClick={() => pendentes.forEach((t) => pauta.decidir(t.id, "aprovado"))}>
                  Aprovar {pendentes.length} temas
                </Botao>
              </section>
              <section className="p-5 space-y-3" style={CARTAO}>
                <h2 style={TITULO_BLOCO}>A pauta contra o mix</h2>
                <ResumoDoMix pauta={pauta} />
              </section>
              <details className="p-5" style={CARTAO}>
                <summary style={{ ...TITULO_BLOCO, cursor: "pointer" }}>Mudar o mix</summary>
                <div className="pt-4">
                  <ConfigDoMix pauta={pauta} />
                </div>
              </details>
            </aside>
          </div>
        )}
      </Miolo>
    </>
  );
}

/* ======================================================== Variante B */

const CELULA: CSSProperties = { padding: "12px 8px", verticalAlign: "top", font: "var(--texto-corpo)", color: "var(--cor-texto)" };
const CABECA: CSSProperties = { ...ROTULO, padding: "8px", textAlign: "left", borderBottom: "1px solid var(--cor-borda)" };

function VarianteB({ pauta }: { pauta: Pauta }) {
  const [marcadas, setMarcadas] = useState<Record<string, Decisao>>({});
  const [notas, setNotas] = useState<Record<string, string>>({});
  const aprovar = Object.entries(marcadas).filter(([, d]) => d === "aprovado").length;
  const ajustar = Object.entries(marcadas).filter(([, d]) => d === "ajuste").length;
  const recusar = Object.entries(marcadas).filter(([, d]) => d === "recusado").length;
  const total = aprovar + ajustar + recusar;

  return (
    <>
      {cabecalho(pauta)}
      <Miolo>
        <section className="p-4 flex flex-wrap items-end gap-6" style={CARTAO} aria-label="Mix do mês">
          <h2 style={TITULO_BLOCO} className="w-full">
            Mix do mês
          </h2>
          {pauta.mix.map((m) => (
            <label key={m.chave} className="space-y-1">
              <span style={{ ...ROTULO, display: "block" }}>{m.rotulo}</span>
              <span className="flex items-center gap-2">
                <input
                  type="number"
                  value={m.valor}
                  min={0}
                  onChange={(e) => pauta.mudarMix(m.chave, Number(e.target.value))}
                  className="h-10 w-16 px-2 text-right"
                  style={{ ...CAMPO_TEXTO, fontVariantNumeric: "tabular-nums" }}
                />
                <span style={LEGENDA}>{m.unidade}</span>
              </span>
            </label>
          ))}
        </section>

        {pauta.etapa !== "pronta" ? (
          <AntesDeMontar pauta={pauta} />
        ) : (
          <>
            <div className="flex flex-wrap gap-4" style={LEGENDA}>
              {conferenciaDoMix(PAUTA_DE_JANEIRO, { ...pauta.decisoes, ...marcadas }, pauta.mix).map((l) => (
                <span key={l.rotulo} style={{ color: l.ok ? "var(--cor-texto-secundario)" : "var(--cor-alerta-texto)" }}>
                  {l.rotulo}: {l.texto}
                </span>
              ))}
            </div>
            <div className="overflow-x-auto" style={CARTAO}>
              <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 980 }}>
                <thead>
                  <tr>
                    <th style={CABECA}>Data</th>
                    <th style={CABECA}>Tema</th>
                    <th style={{ ...CABECA, textAlign: "center" }}>Formato</th>
                    <th style={{ ...CABECA, textAlign: "center" }}>Trilha</th>
                    <th style={CABECA}>O dado</th>
                    <th style={CABECA}>Previsão</th>
                    <th style={{ ...CABECA, textAlign: "center" }}>Decisão</th>
                  </tr>
                </thead>
                <tbody>
                  {[...PAUTA_DE_JANEIRO]
                    .sort((a, b) => a.data.localeCompare(b.data))
                    .map((t) => {
                      const confirmada = pauta.decisoes[t.id];
                      const d = confirmada ?? marcadas[t.id] ?? null;
                      return (
                        <tr key={t.id} style={{ background: d === "recusado" ? "var(--cor-superficie-rebaixada)" : undefined }}>
                          <td style={{ ...CELULA, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                            {diaDaSemana(t.data)}, {dataCurta(t.data)}
                          </td>
                          <td style={CELULA}>
                            {t.titulo}
                            {(t.vendeServico || t.teste) && (
                              <span className="block pt-1">
                                {t.vendeServico && <Etiqueta tom="laranja">Vende serviço</Etiqueta>}
                                {t.teste && <Etiqueta tom="violeta">Teste</Etiqueta>}
                              </span>
                            )}
                            {d === "ajuste" && !confirmada && (
                              <input
                                value={notas[t.id] ?? ""}
                                onChange={(e) => setNotas({ ...notas, [t.id]: e.target.value })}
                                placeholder="O que mudar?"
                                aria-label={`O que mudar em ${t.titulo}`}
                                className="mt-2 h-8 w-full px-2"
                                style={CAMPO_TEXTO}
                              />
                            )}
                          </td>
                          <td style={{ ...CELULA, textAlign: "center" }}>
                            <EtiquetaDoFormato formato={t.formato} />
                          </td>
                          <td style={{ ...CELULA, textAlign: "center" }}>
                            <EtiquetaDaTrilha trilha={t.trilha} />
                          </td>
                          <td style={{ ...CELULA, ...LEGENDA }}>
                            <span style={{ ...ROTULO, display: "block" }}>{t.numero}</span>
                            {t.dado} ({t.fonte})
                          </td>
                          <td style={{ ...CELULA, ...LEGENDA }}>{t.previsao}</td>
                          <td style={{ ...CELULA, textAlign: "center" }}>
                            {confirmada ? (
                              <SeloDaDecisao d={confirmada} />
                            ) : (
                              <div
                                role="radiogroup"
                                aria-label={`Decisão sobre ${t.titulo}`}
                                className="inline-flex p-1 gap-1"
                                style={{ border: "1px solid var(--cor-borda-controle)", borderRadius: "16px" }}
                              >
                                {(
                                  [
                                    ["aprovado", <Check key="a" size={16} />, "Aprovar"],
                                    ["ajuste", <PenLine key="b" size={16} />, "Ajustar"],
                                    ["recusado", <X key="c" size={16} />, "Recusar"],
                                  ] as const
                                ).map(([valor, icone, rotulo]) => {
                                  const ativo = marcadas[t.id] === valor;
                                  return (
                                    <button
                                      key={valor}
                                      type="button"
                                      role="radio"
                                      aria-checked={ativo}
                                      title={rotulo}
                                      onClick={() => setMarcadas({ ...marcadas, [t.id]: ativo ? null : valor })}
                                      className="inline-flex items-center gap-1 h-8 px-2"
                                      style={{
                                        ...ROTULO,
                                        borderRadius: "var(--raio)",
                                        cursor: "pointer",
                                        background: ativo
                                          ? valor === "aprovado"
                                            ? "var(--cor-sucesso-solido)"
                                            : valor === "ajuste"
                                              ? "var(--cor-atencao-solido)"
                                              : "var(--cor-critico-solido)"
                                          : "transparent",
                                        color: ativo
                                          ? valor === "ajuste"
                                            ? "var(--cor-atencao-sobre-solido)"
                                            : "var(--cor-texto-sobre-cor)"
                                          : "var(--cor-texto-secundario)",
                                      }}
                                    >
                                      {icone}
                                      {rotulo}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
            <div
              className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 p-4"
              style={{ ...CARTAO, boxShadow: "var(--sombra-elevada)" }}
            >
              <p style={CORPO}>
                {total === 0
                  ? "Marque a decisão de cada tema e confirme de uma vez."
                  : `${aprovar} para aprovar, ${ajustar} para ajustar, ${recusar} para recusar. A produção dos aprovados custa cerca de ${reais(aprovar * 0.6)}.`}
              </p>
              <Botao
                desabilitado={total === 0}
                onClick={() => {
                  Object.entries(marcadas).forEach(([id, d]) => d && pauta.decidir(id, d, notas[id]));
                  setMarcadas({});
                }}
              >
                Confirmar {total} decisões
              </Botao>
            </div>
          </>
        )}
      </Miolo>
    </>
  );
}

/* ======================================================== Variante C */

function VarianteC({ pauta }: { pauta: Pauta }) {
  const [mixAberto, setMixAberto] = useState(false);
  const [ajustando, setAjustando] = useState<string | null>(null);
  const decididos = PAUTA_DE_JANEIRO.filter((t) => pauta.decisoes[t.id]).length;

  return (
    <>
      {cabecalho(
        pauta,
        <Botao variante="vidro" onClick={() => setMixAberto(true)}>
          <Settings2 size={18} /> Mix do mês
        </Botao>,
      )}
      <Miolo>
        {pauta.etapa !== "pronta" ? (
          <AntesDeMontar pauta={pauta} />
        ) : (
          <div className="space-y-6" style={{ maxWidth: 880 }}>
            <div className="space-y-2">
              <div className="flex justify-between" style={LEGENDA}>
                <span>
                  {decididos} de {PAUTA_DE_JANEIRO.length} temas decididos
                </span>
                <span>Aprovar paga a produção, {CUSTO_PRODUCAO_POR_PECA} por tema</span>
              </div>
              <div style={{ height: 8, background: "var(--cinza-100)", borderRadius: "4px", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${(decididos / PAUTA_DE_JANEIRO.length) * 100}%`,
                    background: "var(--cor-acao)",
                    transition: "width 200ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
              </div>
            </div>
            {[...PAUTA_DE_JANEIRO]
              .sort((a, b) => a.data.localeCompare(b.data))
              .map((t) => {
                const d = pauta.decisoes[t.id];
                return (
                  <article key={t.id} className="grid gap-6 p-6 md:grid-cols-[200px_minmax(0,1fr)]" style={{ ...CARTAO, opacity: d === "recusado" ? 0.6 : 1 }}>
                    <div className="space-y-1 md:pr-6" style={{ borderRight: "1px solid var(--cor-borda-sutil)" }}>
                      <p style={ROTULO}>{t.fonte}</p>
                      <p style={NUMERO}>{t.numero}</p>
                      <p style={LEGENDA}>{t.dado}</p>
                    </div>
                    <div className="space-y-3 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span style={LEGENDA}>
                          {diaDaSemana(t.data)}, {dataCurta(t.data)}
                        </span>
                        <EtiquetaDoFormato formato={t.formato} />
                        <EtiquetaDaTrilha trilha={t.trilha} />
                        {t.vendeServico && <Etiqueta tom="laranja">Vende serviço</Etiqueta>}
                        {t.teste && <Etiqueta tom="violeta">Teste</Etiqueta>}
                      </div>
                      <h3 className="normal-case" style={{ font: "var(--texto-titulo-secao)", color: "var(--cor-texto-titulo)" }}>{t.titulo}</h3>
                      <p style={CORPO}>Previsão: {t.previsao}.</p>
                      {t.trilha === "Gravação" && (
                        <p style={LEGENDA}>Aprovado, vira Tarefa de gravação com roteiro para quem você escolher.</p>
                      )}
                      {t.trilha === "Instrução" && <p style={LEGENDA}>Aprovado, vira instrução na Minha Fila de quem posta.</p>}
                      {pauta.notas[t.id] && <p style={LEGENDA}>Sua nota: {pauta.notas[t.id]}</p>}
                      {d ? (
                        <div className="flex items-center gap-3">
                          <SeloDaDecisao d={d} />
                          <Botao variante="texto" tamanho="linha" onClick={() => pauta.decidir(t.id, null)}>
                            Desfazer
                          </Botao>
                        </div>
                      ) : ajustando === t.id ? (
                        <NotaDeAjuste
                          aoCancelar={() => setAjustando(null)}
                          aoConfirmar={(nota) => {
                            pauta.decidir(t.id, "ajuste", nota);
                            setAjustando(null);
                          }}
                        />
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Botao onClick={() => pauta.decidir(t.id, "aprovado")}>Aprovar tema</Botao>
                          <Botao variante="contorno" onClick={() => setAjustando(t.id)}>
                            Pedir ajuste
                          </Botao>
                          <Botao variante="texto" onClick={() => pauta.decidir(t.id, "recusado", "")}>
                            Recusar
                          </Botao>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </Miolo>
      <FolhaLateral aberta={mixAberto} aoFechar={() => setMixAberto(false)} titulo="Mix do mês" sobre="Quantas peças de cada formato a agência propõe">
        <div className="space-y-6">
          <ConfigDoMix pauta={pauta} />
          {pauta.etapa === "pronta" && (
            <div className="space-y-3">
              <h3 style={TITULO_BLOCO}>A pauta de janeiro contra o mix</h3>
              <ResumoDoMix pauta={pauta} />
            </div>
          )}
        </div>
      </FolhaLateral>
    </>
  );
}
