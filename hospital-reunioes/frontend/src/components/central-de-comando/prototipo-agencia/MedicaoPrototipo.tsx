"use client";

/**
 * PROTÓTIPO, descartável (#2479, ADR 0119). Três variantes da Medição em
 * Dados do Google (Buscas no Google, Contatos por origem e o botão Gerar
 * link), na rota de hoje, pelo `?variant=`:
 *
 * - A, Blocos empilhados: as duas listas de buscas lado a lado, os contatos
 *   por origem em barras e o Gerar link numa folha lateral.
 * - B, O caminho do público: Aparições, Cliques e Contatos numa fileira, as
 *   buscas em abas (sem o nome primeiro) e o Gerar link sempre à vista.
 * - C, Por peça: a tabela das etiquetas que trouxeram contato é a tela; as
 *   buscas ficam resumidas, e o Gerar link é um passo a passo.
 *
 * A tela de hoje (Movimento, Áreas, Origem, Dispositivo) segue embaixo.
 */

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Copy, Link2, Lock } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import { Select } from "@/components/ui/Select";
import { BarraDeVariantes, useVariante, type VarianteDoPrototipo } from "@/components/prototipo/BarraDeVariantes";

import { CAMPO_TEXTO, CARTAO, CORPO, LEGENDA, Miolo, NUMERO, ROTULO, Sangria, TITULO_BLOCO, TITULO_SECAO, useAvisoBreve } from "./comum";
import {
  BUSCAS_COM_NOME,
  BUSCAS_SEM_NOME,
  CONTATOS_POR_ORIGEM,
  DESTINOS_DO_LINK,
  FORMAS_DO_LINK,
  ORIGENS_DO_LINK,
  PECAS_QUE_TROUXERAM,
  TOTAL_BUSCAS,
  etiquetaDoNome,
  fraseDeOrigem,
  linkComOrigem,
  type Busca,
} from "./dados";

export const VARIANTES_DA_MEDICAO: readonly VarianteDoPrototipo[] = [
  { chave: "A", nome: "Blocos empilhados" },
  { chave: "B", nome: "O caminho do público" },
  { chave: "C", nome: "Por peça" },
];

const n = (v: number) => v.toLocaleString("pt-BR");
const posicao = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function MedicaoPrototipo({ hoje }: { hoje: ReactNode }) {
  const variante = useVariante(VARIANTES_DA_MEDICAO);
  const [comAcesso, setComAcesso] = useState(true);
  const [aviso, avisar] = useAvisoBreve();
  const props = { comAcesso, setComAcesso, avisar };
  return (
    <Sangria>
      {variante === "A" && <VarianteA {...props} />}
      {variante === "B" && <VarianteB {...props} />}
      {variante === "C" && <VarianteC {...props} />}
      <Miolo>
        <details className="p-5" style={CARTAO}>
          <summary style={{ ...TITULO_BLOCO, cursor: "pointer" }}>A tela de hoje, sem mudança</summary>
          <p style={LEGENDA} className="pt-2">
            Movimento do site, Áreas do site, Origem do público e Por dispositivo continuam como estão. Sem o acesso ao Google
            Analytics nesta máquina, aparecem como não configurados.
          </p>
          <div className="pt-4">{hoje}</div>
        </details>
      </Miolo>
      {aviso}
      <BarraDeVariantes variantes={VARIANTES_DA_MEDICAO} />
    </Sangria>
  );
}

interface Props {
  comAcesso: boolean;
  setComAcesso: (v: boolean) => void;
  avisar: (t: string) => void;
}

/* ------------------------------------------------------ peças comuns */

function TrocaDeAcesso({ comAcesso, setComAcesso }: Pick<Props, "comAcesso" | "setComAcesso">) {
  return (
    <button
      type="button"
      onClick={() => setComAcesso(!comAcesso)}
      className="normal-case"
      style={{ ...LEGENDA, textDecoration: "underline", background: "none", border: 0, cursor: "pointer", letterSpacing: "normal" }}
    >
      Protótipo: ver {comAcesso ? "como fica sem o acesso" : "com dados de exemplo"}
    </button>
  );
}

function AguardandoAcesso() {
  return (
    <div className="flex gap-3 p-5" style={{ ...CARTAO, background: "var(--cor-superficie-rebaixada)" }}>
      <Lock size={20} style={{ color: "var(--cor-texto-secundario)", flex: "none", marginTop: 2 }} />
      <div className="space-y-1">
        <p style={TITULO_BLOCO}>Aguardando acesso</p>
        <p style={CORPO}>
          As Buscas no Google aparecem aqui quando o acesso do hospital ao Google for liberado para a Central. Nada é
          estimado enquanto isso.
        </p>
        <p style={LEGENDA}>Quando chegar, os números vêm com dois a três dias de atraso e guardam 16 meses.</p>
      </div>
    </div>
  );
}

function TabelaDeBuscas({ buscas, total }: { buscas: Busca[]; total: { aparicoes: number; cliques: number; posicao: number } }) {
  const cab = { ...ROTULO, padding: "8px 0", borderBottom: "1px solid var(--cor-borda)" } as const;
  const cel = { ...CORPO, padding: "8px 0", fontVariantNumeric: "tabular-nums" } as const;
  return (
    <table className="w-full" style={{ borderCollapse: "collapse" }}>
      <thead>
        <tr>
          <th style={{ ...cab, textAlign: "left" }}>Busca</th>
          <th style={{ ...cab, textAlign: "right" }}>Aparições</th>
          <th style={{ ...cab, textAlign: "right" }}>Cliques</th>
          <th style={{ ...cab, textAlign: "right" }}>Posição</th>
        </tr>
      </thead>
      <tbody>
        {buscas.map((b) => (
          <tr key={b.termo}>
            <td style={{ ...cel, paddingRight: 12 }}>{b.termo}</td>
            <td style={{ ...cel, textAlign: "right" }}>{n(b.aparicoes)}</td>
            <td style={{ ...cel, textAlign: "right" }}>{n(b.cliques)}</td>
            <td style={{ ...cel, textAlign: "right" }}>{posicao(b.posicao)}</td>
          </tr>
        ))}
        <tr style={{ borderTop: "1px solid var(--cor-borda-sutil)" }}>
          <td style={{ ...cel, ...ROTULO }}>Todas</td>
          <td style={{ ...cel, textAlign: "right" }}>{n(total.aparicoes)}</td>
          <td style={{ ...cel, textAlign: "right" }}>{n(total.cliques)}</td>
          <td style={{ ...cel, textAlign: "right" }}>{posicao(total.posicao)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function Variacao({ atual, anterior }: { atual: number; anterior: number }) {
  const dif = atual - anterior;
  if (dif === 0) return <span style={LEGENDA}>igual</span>;
  const sobe = dif > 0;
  return (
    <span className="inline-flex items-center gap-1" style={{ ...LEGENDA, color: sobe ? "var(--cor-sucesso-texto)" : "var(--cor-alerta-texto)" }}>
      {sobe ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
      {sobe ? "+" : ""}
      {dif} contra o período anterior
    </span>
  );
}

function BarrasPorOrigem() {
  const maior = Math.max(...CONTATOS_POR_ORIGEM.map((c) => c.contatos));
  return (
    <ul className="space-y-3">
      {CONTATOS_POR_ORIGEM.map((c, i) => (
        <li key={c.origem} className="grid grid-cols-[120px_minmax(0,1fr)_48px] items-center gap-3">
          <span style={CORPO}>{c.origem}</span>
          <span className="space-y-1">
            <span
              className="block h-4"
              style={{
                width: `${(c.contatos / maior) * 100}%`,
                background: c.origem === "Não identificado" ? "var(--cinza-200)" : `var(--cor-grafico-${i + 1})`,
                borderRadius: "4px",
              }}
            />
            <Variacao atual={c.contatos} anterior={c.anterior} />
          </span>
          <span style={{ ...CORPO, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{c.contatos}</span>
        </li>
      ))}
    </ul>
  );
}

function ListaDePecas() {
  return (
    <ol className="space-y-3">
      {PECAS_QUE_TROUXERAM.map((p, i) => (
        <li key={p.etiqueta} className="flex items-start gap-3">
          <span style={{ ...ROTULO, width: 20 }}>{i + 1}</span>
          <span className="min-w-0 flex-1">
            <span style={{ ...CORPO, display: "block" }}>{p.titulo}</span>
            <span style={{ ...LEGENDA, display: "block" }}>
              {p.origem} · {p.forma} · {p.etiqueta}
            </span>
          </span>
          <span style={{ ...CORPO, fontVariantNumeric: "tabular-nums" }}>{p.contatos} contatos</span>
        </li>
      ))}
    </ol>
  );
}

const TOTAL_CONTATOS = CONTATOS_POR_ORIGEM.reduce((s, c) => s + c.contatos, 0);

/* ------------------------------------------------------ Gerar link */

function Escolhas<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoEscolher,
  nomes,
}: {
  rotulo: string;
  opcoes: readonly T[];
  valor: T;
  aoEscolher: (v: T) => void;
  nomes?: Record<string, string>;
}) {
  return (
    <fieldset className="space-y-2">
      <legend style={ROTULO}>{rotulo}</legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={valor === o}
            onClick={() => aoEscolher(o)}
            className="h-10 px-4"
            style={{
              ...ROTULO,
              font: "var(--texto-botao)",
              borderRadius: "var(--raio)",
              cursor: "pointer",
              border: `1px solid ${valor === o ? "var(--cor-acao)" : "var(--cor-borda-controle)"}`,
              background: valor === o ? "var(--cor-acao)" : "var(--cor-superficie)",
              color: valor === o ? "var(--cor-texto-sobre-cor)" : "var(--cor-texto-titulo)",
            }}
          >
            {nomes?.[o] ?? o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const NOME_DA_ORIGEM = { instagram: "Instagram", google: "Google", blog: "Blog", whatsapp: "WhatsApp" };
const NOME_DA_FORMA: Record<string, string> = { post: "Post", carrossel: "Carrossel", reels: "Reels", story: "Story", bio: "Bio", anuncio: "Anúncio" };

function useGerador() {
  const [origem, setOrigem] = useState<(typeof ORIGENS_DO_LINK)[number]>("instagram");
  const [forma, setForma] = useState<(typeof FORMAS_DO_LINK)[number]>("post");
  const [destino, setDestino] = useState<string>(DESTINOS_DO_LINK[0].caminho);
  const [nome, setNome] = useState("Parto humanizado: o que muda na prática");
  const etiqueta = etiquetaDoNome(nome);
  const caminho = forma === "bio" ? "/links" : destino;
  const link = linkComOrigem(origem, forma, etiqueta, caminho);
  const frase = fraseDeOrigem(origem, forma, nome);
  return { origem, setOrigem, forma, setForma, destino, setDestino, nome, setNome, etiqueta, link, frase };
}

type Gerador = ReturnType<typeof useGerador>;

function CamposDoLink({ g, so }: { g: Gerador; so?: "origem" | "forma" | "nome" }) {
  return (
    <div className="space-y-5">
      {(!so || so === "origem") && (
        <Escolhas rotulo="Onde a peça vai sair?" opcoes={ORIGENS_DO_LINK} valor={g.origem} aoEscolher={g.setOrigem} nomes={NOME_DA_ORIGEM} />
      )}
      {(!so || so === "forma") && (
        <>
          <Escolhas rotulo="Em que forma?" opcoes={FORMAS_DO_LINK} valor={g.forma} aoEscolher={g.setForma} nomes={NOME_DA_FORMA} />
          {g.forma === "bio" ? (
            <p style={LEGENDA}>Link da bio leva à Página de links, onde ficam as peças recentes.</p>
          ) : (
            <div className="space-y-2">
              <span style={ROTULO}>Para qual página do Site?</span>
              <Select
                options={DESTINOS_DO_LINK.map((d) => ({ value: d.caminho, label: d.rotulo }))}
                value={g.destino}
                onChange={g.setDestino}
              />
            </div>
          )}
        </>
      )}
      {(!so || so === "nome") && (
        <label className="block space-y-2">
          <span style={ROTULO}>Título da peça</span>
          <input
            value={g.nome}
            onChange={(e) => g.setNome(e.target.value)}
            className="block h-10 w-full px-3 normal-case"
            style={CAMPO_TEXTO}
            placeholder="Parto humanizado: o que muda na prática"
          />
          <span className="normal-case" style={{ ...LEGENDA, display: "block", letterSpacing: "normal" }}>
            Vira a etiqueta {g.etiqueta || "nome-da-peca-2026-12"}, com o mês no fim, e entra na Frase de origem.
          </span>
        </label>
      )}
    </div>
  );
}

function ResultadoDoLink({ g, avisar }: { g: Gerador; avisar: (t: string) => void }) {
  const copiar = (texto: string, aviso: string) => {
    void navigator.clipboard?.writeText(texto).catch(() => undefined);
    avisar(aviso);
  };
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p style={ROTULO}>Link com origem</p>
        <p className="p-3" style={{ ...CORPO, background: "var(--cor-superficie-rebaixada)", borderRadius: "var(--raio)", wordBreak: "break-all" }}>
          {g.link}
        </p>
        <Botao variante="contorno" tamanho="linha" onClick={() => copiar(g.link, "Link copiado")}>
          <Copy size={16} /> Copiar link
        </Botao>
      </div>
      <div className="space-y-2">
        <p style={ROTULO}>Frase de origem</p>
        <p className="p-3" style={{ ...CORPO, background: "var(--cor-superficie-rebaixada)", borderRadius: "var(--raio)" }}>
          {g.frase}
        </p>
        <p style={LEGENDA}>É o que já vem escrito quando o botão do WhatsApp do Site abre a conversa.</p>
        <Botao variante="contorno" tamanho="linha" onClick={() => copiar(g.frase, "Frase copiada")}>
          <Copy size={16} /> Copiar frase
        </Botao>
      </div>
    </div>
  );
}

/* ======================================================== Variante A */

function VarianteA({ comAcesso, setComAcesso, avisar }: Props) {
  const [aberto, setAberto] = useState(false);
  const g = useGerador();
  return (
    <>
      <FaixaDoTopo
        modulo="admin"
        sobre="Central de Comando"
        titulo="Dados do Google"
        situacao={`${TOTAL_CONTATOS} contatos gerados nos últimos 28 dias; o Instagram trouxe 16 a mais que no período anterior.`}
        acao={
          <Botao variante="clara" onClick={() => setAberto(true)}>
            <Link2 size={18} /> Gerar link
          </Botao>
        }
      />
      <Miolo>
        <section className="p-5 space-y-4" style={CARTAO}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 style={TITULO_SECAO}>Buscas no Google</h2>
            <TrocaDeAcesso comAcesso={comAcesso} setComAcesso={setComAcesso} />
          </div>
          <p style={LEGENDA}>O que o público digitou no Google antes de chegar ao Site. Últimos 28 dias, até 30/11.</p>
          {comAcesso ? (
            <div className="grid gap-8 lg:grid-cols-2">
              <div className="space-y-2">
                <h3 style={{ ...TITULO_BLOCO }}>Com o nome do hospital</h3>
                <p style={LEGENDA}>Quem já conhece o hospital.</p>
                <TabelaDeBuscas buscas={BUSCAS_COM_NOME} total={TOTAL_BUSCAS.comNome} />
              </div>
              <div className="space-y-2">
                <h3 style={{ ...TITULO_BLOCO }}>Sem o nome do hospital</h3>
                <p style={LEGENDA}>Quem ainda não conhece o hospital. São as buscas que o blog pode ganhar.</p>
                <TabelaDeBuscas buscas={BUSCAS_SEM_NOME} total={TOTAL_BUSCAS.semNome} />
              </div>
            </div>
          ) : (
            <AguardandoAcesso />
          )}
        </section>

        <section className="p-5 space-y-4" style={CARTAO}>
          <h2 style={TITULO_SECAO}>Contatos gerados</h2>
          <p style={LEGENDA}>
            Quantas vezes alguém, no Site, clicou para falar com o hospital, pela origem da visita. {TOTAL_CONTATOS} nos últimos 28
            dias.
          </p>
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-3">
              <h3 style={TITULO_BLOCO}>Por origem</h3>
              <BarrasPorOrigem />
            </div>
            <div className="space-y-3">
              <h3 style={TITULO_BLOCO}>As peças que mais trouxeram contato</h3>
              <ListaDePecas />
              <p style={LEGENDA}>Só aparecem as peças com link gerado pela Central.</p>
            </div>
          </div>
        </section>
      </Miolo>
      <FolhaLateral aberta={aberto} aoFechar={() => setAberto(false)} titulo="Gerar link" sobre="O link de uma peça, com a etiqueta da origem">
        <div className="space-y-8">
          <CamposDoLink g={g} />
          <ResultadoDoLink g={g} avisar={avisar} />
        </div>
      </FolhaLateral>
    </>
  );
}

/* ======================================================== Variante B */

function VarianteB({ comAcesso, setComAcesso, avisar }: Props) {
  const [aba, setAba] = useState<"sem" | "com">("sem");
  const g = useGerador();
  const total = TOTAL_CONTATOS;
  const etapas = [
    { rotulo: "Aparições no Google", valor: comAcesso ? n(TOTAL_BUSCAS.semNome.aparicoes + TOTAL_BUSCAS.comNome.aparicoes) : "Aguardando acesso" },
    { rotulo: "Cliques do Google", valor: comAcesso ? n(TOTAL_BUSCAS.semNome.cliques + TOTAL_BUSCAS.comNome.cliques) : "Aguardando acesso" },
    { rotulo: "Visitantes no Site", valor: "4.812" },
    { rotulo: "Contatos gerados", valor: String(total) },
  ];
  return (
    <>
      <FaixaDoTopo
        modulo="admin"
        sobre="Central de Comando"
        titulo="Dados do Google"
        situacao="Do Google ao contato: o caminho do público nos últimos 28 dias."
      />
      <Miolo>
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6 min-w-0">
            <div className="flex flex-wrap items-stretch gap-2">
              {etapas.map((e, i) => (
                <div key={e.rotulo} className="flex items-center gap-2 flex-1 min-w-40">
                  <div className="flex-1 p-4 space-y-1" style={CARTAO}>
                    <p style={{ ...ROTULO, color: "var(--cor-texto-secundario)" }}>{e.rotulo}</p>
                    <p style={{ ...NUMERO, font: e.valor.length > 8 ? "var(--texto-corpo)" : "var(--texto-numero)" }}>{e.valor}</p>
                  </div>
                  {i < etapas.length - 1 && <ArrowRight size={18} style={{ color: "var(--cor-texto-secundario)", flex: "none" }} />}
                </div>
              ))}
            </div>

            <section className="p-5 space-y-4" style={CARTAO}>
              <h2 style={TITULO_SECAO}>De onde vieram os {total} contatos</h2>
              <div className="flex h-10 w-full overflow-hidden" style={{ borderRadius: "var(--raio)" }}>
                {CONTATOS_POR_ORIGEM.map((c, i) => (
                  <div
                    key={c.origem}
                    title={`${c.origem}: ${c.contatos}`}
                    style={{
                      width: `${(c.contatos / total) * 100}%`,
                      background: c.origem === "Não identificado" ? "var(--cinza-200)" : `var(--cor-grafico-${i + 1})`,
                    }}
                  />
                ))}
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {CONTATOS_POR_ORIGEM.map((c, i) => (
                  <li key={c.origem} className="space-y-1">
                    <span className="flex items-center gap-2" style={CORPO}>
                      <span
                        className="inline-block h-3 w-3"
                        style={{ background: c.origem === "Não identificado" ? "var(--cinza-200)" : `var(--cor-grafico-${i + 1})`, borderRadius: "4px" }}
                      />
                      {c.origem}
                    </span>
                    <span style={{ ...NUMERO, font: "var(--texto-titulo-secao)" }}>{c.contatos}</span>
                    <span className="block">
                      <Variacao atual={c.contatos} anterior={c.anterior} />
                    </span>
                  </li>
                ))}
              </ul>
              <details>
                <summary style={{ ...ROTULO, cursor: "pointer" }}>As peças que mais trouxeram contato</summary>
                <div className="pt-3">
                  <ListaDePecas />
                </div>
              </details>
            </section>

            <section className="p-5 space-y-4" style={CARTAO}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 style={TITULO_SECAO}>Buscas no Google</h2>
                <TrocaDeAcesso comAcesso={comAcesso} setComAcesso={setComAcesso} />
              </div>
              <div role="tablist" className="flex gap-6" style={{ borderBottom: "1px solid var(--cor-borda)" }}>
                {(
                  [
                    ["sem", "Sem o nome do hospital"],
                    ["com", "Com o nome do hospital"],
                  ] as const
                ).map(([chave, rotulo]) => (
                  <button
                    key={chave}
                    role="tab"
                    type="button"
                    aria-selected={aba === chave}
                    onClick={() => setAba(chave)}
                    className="h-10"
                    style={{
                      font: "var(--texto-botao)",
                      background: "none",
                      border: 0,
                      cursor: "pointer",
                      color: aba === chave ? "var(--cor-acao)" : "var(--cor-texto-secundario)",
                      borderBottom: aba === chave ? "2px solid var(--cor-acao)" : "2px solid transparent",
                    }}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
              {!comAcesso ? (
                <AguardandoAcesso />
              ) : (
                <>
                  <p style={LEGENDA}>
                    {aba === "sem"
                      ? "Quem ainda não conhece o hospital. Posição acima de 10 é a segunda página do Google: é onde o blog pode ganhar."
                      : "Quem já procura pelo hospital."}
                  </p>
                  <TabelaDeBuscas
                    buscas={aba === "sem" ? BUSCAS_SEM_NOME : BUSCAS_COM_NOME}
                    total={aba === "sem" ? TOTAL_BUSCAS.semNome : TOTAL_BUSCAS.comNome}
                  />
                </>
              )}
            </section>
          </div>

          <aside className="p-5 space-y-6 self-start lg:sticky lg:top-4" style={CARTAO} aria-label="Gerar link">
            <div className="space-y-1">
              <h2 style={TITULO_SECAO}>Gerar link</h2>
              <p style={LEGENDA}>Toda peça que sai do hospital leva um link daqui, para a Central saber de onde veio o contato.</p>
            </div>
            <CamposDoLink g={g} />
            <ResultadoDoLink g={g} avisar={avisar} />
          </aside>
        </section>
      </Miolo>
    </>
  );
}

/* ======================================================== Variante C */

function VarianteC({ comAcesso, setComAcesso, avisar }: Props) {
  const [filtro, setFiltro] = useState<string>("Todas");
  const [passo, setPasso] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [buscasAbertas, setBuscasAbertas] = useState(false);
  const g = useGerador();
  const pecas = PECAS_QUE_TROUXERAM.filter((p) => filtro === "Todas" || p.origem === filtro);
  const cab = { ...ROTULO, padding: "8px", borderBottom: "1px solid var(--cor-borda)" } as const;
  const cel = { ...CORPO, padding: "12px 8px", fontVariantNumeric: "tabular-nums" } as const;

  return (
    <>
      <FaixaDoTopo
        modulo="admin"
        sobre="Central de Comando"
        titulo="Dados do Google"
        situacao="Quais peças trouxeram contato nos últimos 28 dias."
        acao={
          <Botao variante="clara" onClick={() => setPasso(1)}>
            <Link2 size={18} /> Gerar link
          </Botao>
        }
        cartoes={[
          { rotulo: "Contatos gerados", valor: TOTAL_CONTATOS, destaque: true },
          { rotulo: "Vieram de peça com link", valor: PECAS_QUE_TROUXERAM.reduce((s, p) => s + p.contatos, 0) },
          { rotulo: "Buscas sem o nome: Aparições", valor: comAcesso ? n(TOTAL_BUSCAS.semNome.aparicoes) : "Sem acesso" },
          { rotulo: "Buscas com o nome: Aparições", valor: comAcesso ? n(TOTAL_BUSCAS.comNome.aparicoes) : "Sem acesso" },
        ]}
      />
      <Miolo>
        {passo > 0 && (
          <section className="p-6 space-y-5" style={{ ...CARTAO, boxShadow: "var(--sombra-elevada)", maxWidth: 640 }} aria-label="Gerar link">
            <div className="flex items-center justify-between">
              <h2 style={TITULO_SECAO}>Gerar link</h2>
              <span style={LEGENDA}>Passo {Math.min(passo, 4)} de 4</span>
            </div>
            {passo === 1 && <CamposDoLink g={g} so="origem" />}
            {passo === 2 && <CamposDoLink g={g} so="forma" />}
            {passo === 3 && <CamposDoLink g={g} so="nome" />}
            {passo === 4 && <ResultadoDoLink g={g} avisar={avisar} />}
            <div className="flex gap-2">
              <Botao variante="texto" onClick={() => setPasso(passo === 1 ? 0 : ((passo - 1) as 1 | 2 | 3))}>
                {passo === 1 ? "Cancelar" : "Voltar"}
              </Botao>
              {passo < 4 ? (
                <Botao onClick={() => setPasso((passo + 1) as 2 | 3 | 4)} desabilitado={passo === 3 && !g.etiqueta}>
                  {passo === 3 ? "Gerar" : "Seguir"}
                </Botao>
              ) : (
                <Botao variante="contorno" onClick={() => setPasso(0)}>
                  Fechar
                </Botao>
              )}
            </div>
          </section>
        )}

        <section className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por origem">
            {["Todas", ...CONTATOS_POR_ORIGEM.map((c) => c.origem)].map((o) => {
              const qtd = o === "Todas" ? TOTAL_CONTATOS : CONTATOS_POR_ORIGEM.find((c) => c.origem === o)?.contatos;
              return (
                <button
                  key={o}
                  type="button"
                  aria-pressed={filtro === o}
                  onClick={() => setFiltro(o)}
                  className="h-8 px-3"
                  style={{
                    ...ROTULO,
                    borderRadius: "var(--raio)",
                    cursor: "pointer",
                    border: "1px solid var(--cor-borda-controle)",
                    background: filtro === o ? "var(--cor-acao)" : "var(--cor-superficie)",
                    color: filtro === o ? "var(--cor-texto-sobre-cor)" : "var(--cor-texto-titulo)",
                  }}
                >
                  {o} · {qtd}
                </button>
              );
            })}
          </div>
          <div className="overflow-x-auto" style={CARTAO}>
            <table className="w-full" style={{ borderCollapse: "collapse", minWidth: 720 }}>
              <thead>
                <tr>
                  <th style={{ ...cab, textAlign: "left" }}>Peça</th>
                  <th style={{ ...cab, textAlign: "center" }}>Origem</th>
                  <th style={{ ...cab, textAlign: "center" }}>Forma</th>
                  <th style={{ ...cab, textAlign: "right" }}>Cliques no link</th>
                  <th style={{ ...cab, textAlign: "right" }}>Contatos</th>
                  <th style={{ ...cab, textAlign: "right" }}>Contatos a cada 100 cliques</th>
                </tr>
              </thead>
              <tbody>
                {pecas.map((p) => (
                  <tr key={p.etiqueta}>
                    <td style={cel}>
                      {p.titulo}
                      <span style={{ ...LEGENDA, display: "block" }}>{p.etiqueta}</span>
                    </td>
                    <td style={{ ...cel, textAlign: "center" }}>{p.origem}</td>
                    <td style={{ ...cel, textAlign: "center" }}>{NOME_DA_FORMA[p.forma] ?? p.forma}</td>
                    <td style={{ ...cel, textAlign: "right" }}>{p.cliques}</td>
                    <td style={{ ...cel, textAlign: "right" }}>{p.contatos}</td>
                    <td style={{ ...cel, textAlign: "right" }}>{((p.contatos / p.cliques) * 100).toFixed(1).replace(".", ",")}</td>
                  </tr>
                ))}
                {pecas.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ ...cel, ...LEGENDA }}>
                      Nenhuma peça com link desta origem trouxe contato no período. Os contatos daqui vieram sem etiqueta.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p style={LEGENDA}>
            Contato sem etiqueta conta na origem, mas não em peça nenhuma. O toque nos botões do perfil do Instagram fica de fora:
            é número do Instagram.
          </p>
        </section>

        <section className="p-5 space-y-3" style={CARTAO}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 style={TITULO_SECAO}>Buscas no Google</h2>
            <TrocaDeAcesso comAcesso={comAcesso} setComAcesso={setComAcesso} />
          </div>
          {!comAcesso ? (
            <AguardandoAcesso />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {(
                  [
                    ["Sem o nome do hospital", TOTAL_BUSCAS.semNome, "quem ainda não conhece"],
                    ["Com o nome do hospital", TOTAL_BUSCAS.comNome, "quem já conhece"],
                  ] as const
                ).map(([titulo, t, apoio]) => (
                  <div key={titulo} className="space-y-1">
                    <p style={TITULO_BLOCO}>{titulo}</p>
                    <p style={CORPO}>
                      {n(t.aparicoes)} Aparições · {n(t.cliques)} Cliques · Posição {posicao(t.posicao)}
                    </p>
                    <p style={LEGENDA}>{apoio}</p>
                  </div>
                ))}
              </div>
              <Botao variante="texto" tamanho="linha" onClick={() => setBuscasAbertas(!buscasAbertas)}>
                {buscasAbertas ? "Esconder as buscas" : "Ver as buscas"}
              </Botao>
              {buscasAbertas && (
                <div className="grid gap-8 lg:grid-cols-2">
                  <TabelaDeBuscas buscas={BUSCAS_SEM_NOME} total={TOTAL_BUSCAS.semNome} />
                  <TabelaDeBuscas buscas={BUSCAS_COM_NOME} total={TOTAL_BUSCAS.comNome} />
                </div>
              )}
            </>
          )}
        </section>
        {!comAcesso && (
          <Aviso estado="informacao" titulo="Sem o acesso, a pauta ainda sai">
            A agência monta a pauta com o Google Analytics, o Instagram e o calendário de saúde até as Buscas no Google chegarem.
          </Aviso>
        )}
      </Miolo>
    </>
  );
}
