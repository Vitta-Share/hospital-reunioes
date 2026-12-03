"use client";

/**
 * PROTÓTIPO, descartável (#2480). As peças que as variantes dividem: o estado
 * em memória da Fila, a Conferência da peça, as decisões, a prévia e a faixa
 * da Pausa geral. Cada variante é livre para montar a tela do seu jeito.
 */

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  CircleAlert,
  CircleCheck,
  ExternalLink,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  UserRound,
} from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta, type TomDaEtiqueta } from "@/components/ui/Etiqueta";

import {
  CUSTO_CAPRICHO,
  MODELO_CAPRICHO,
  PECAS,
  aprovavel,
  dataCurta,
  diaDaSemana,
  type Formato,
  type Peca,
  type PontoDaConferencia,
} from "./dados";

/* ------------------------------------------------------------- estilos */

export const LEGENDA: CSSProperties = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };
export const CORPO: CSSProperties = { font: "var(--texto-corpo)", color: "var(--cor-texto)" };
export const LEITURA: CSSProperties = { font: "var(--texto-leitura)", color: "var(--cor-texto)", maxWidth: "var(--largura-leitura-max)" };
export const ROTULO: CSSProperties = {
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};
export const TITULO_BLOCO: CSSProperties = { ...ROTULO, font: "var(--texto-titulo-bloco)" };
export const TITULO_SECAO: CSSProperties = { ...ROTULO, font: "var(--texto-titulo-secao)" };
export const NUMERO: CSSProperties = { font: "var(--texto-numero)", color: "var(--cor-texto-titulo)", fontVariantNumeric: "tabular-nums" };
export const CARTAO: CSSProperties = {
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda, 1px) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
};

/** A tela do protótipo sangra até a borda do `main`, para a faixa do topo ocupar a largura. */
export function Sangria({ children }: { children: ReactNode }) {
  return (
    <div className="-m-4 md:-m-8" style={{ background: "var(--cor-fundo-tela)", minHeight: "100%", paddingBottom: "96px" }}>
      {children}
    </div>
  );
}

export function Miolo({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`px-5 md:px-6 lg:px-8 pt-6 space-y-6 ${className}`}>{children}</div>;
}

/* ------------------------------------------------------- aviso breve */

export function useAvisoBreve(): [ReactNode, (texto: string) => void] {
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    if (!texto) return;
    const t = setTimeout(() => setTexto(null), 3200);
    return () => clearTimeout(t);
  }, [texto]);
  const no = texto ? (
    <div
      role="status"
      style={{
        position: "fixed",
        right: "24px",
        bottom: "88px",
        zIndex: 55,
        padding: "12px 16px",
        background: "var(--cor-superficie-invertida)",
        color: "var(--cor-texto-sobre-invertida)",
        borderRadius: "var(--raio)",
        boxShadow: "var(--sombra-elevada)",
        font: "var(--texto-corpo)",
        display: "flex",
        alignItems: "center",
        gap: "8px",
      }}
    >
      <CircleCheck size={18} />
      {texto}
    </div>
  ) : null;
  return [no, setTexto];
}

/* ------------------------------------------------------ estado da Fila */

export interface Fila {
  pecas: Peca[];
  pausada: boolean;
  alternarPausa: () => void;
  aprovar: (ids: string[]) => void;
  pedirAjuste: (id: string, nota: string) => void;
  recusar: (id: string, motivo: string) => void;
  refazer: (id: string) => void;
  liberar: (id: string, justificativa: string) => void;
  anexarTermo: (id: string) => void;
  tentarDeNovo: (id: string) => void;
  aviso: ReactNode;
}

export function useFila(): Fila {
  const [pecas, setPecas] = useState<Peca[]>(PECAS);
  const [pausada, setPausada] = useState(false);
  const [aviso, avisar] = useAvisoBreve();

  const mudar = useCallback((id: string, f: (p: Peca) => Peca) => {
    setPecas((atual) => atual.map((p) => (p.id === id ? f(p) : p)));
  }, []);

  return {
    pecas,
    pausada,
    aviso,
    alternarPausa: () => {
      setPausada((p) => !p);
      avisar(pausada ? "Publicações soltas" : "Publicações pausadas");
    },
    aprovar: (ids) => {
      setPecas((atual) =>
        atual.map((p) => {
          if (!ids.includes(p.id)) return p;
          if (p.estado === "passou-da-data")
            return { ...p, estado: "aprovada", motivo: undefined, data: "2026-12-06" };
          return { ...p, estado: "aprovada", motivo: undefined };
        }),
      );
      avisar(ids.length === 1 ? "Peça aprovada" : `${ids.length} peças aprovadas`);
    },
    pedirAjuste: (id) => {
      mudar(id, (p) => ({ ...p, estado: "em-conferencia", conferencia: null, motivo: "Ajuste pedido; volta à conferência" }));
      avisar("Ajuste pedido");
    },
    recusar: (id) => {
      setPecas((atual) => atual.filter((p) => p.id !== id));
      avisar("Peça recusada; o motivo fica guardado");
    },
    refazer: (id) => {
      mudar(id, (p) => ({ ...p, estado: "em-conferencia", conferencia: null, motivo: `Refazendo no ${MODELO_CAPRICHO}` }));
      avisar(`Refazendo com mais capricho (${CUSTO_CAPRICHO})`);
    },
    liberar: (id) => {
      mudar(id, (p) => ({
        ...p,
        motivo: undefined,
        conferencia: p.conferencia?.map((c) => (c.resultado === "vedado" ? { ...c, liberado: true } : c)) as PontoDaConferencia[],
      }));
      avisar("Vedado liberado com justificativa");
    },
    anexarTermo: (id) => {
      mudar(id, (p) => ({ ...p, motivo: undefined, termo: "Termo de uso de imagem anexado (3 pessoas, do Acervo)" }));
      avisar("Termo anexado");
    },
    tentarDeNovo: (id) => {
      mudar(id, (p) => ({ ...p, estado: "aprovada", falha: undefined, data: "2026-12-03" }));
      avisar("Nova tentativa agendada para hoje, 18:00");
    },
  };
}

/** Pronta e liberada: o vedado liberado conta como liberado. */
export function podeAprovar(peca: Peca): boolean {
  if (peca.estado === "passou-da-data") return true;
  if (peca.estado !== "pronta" || peca.motivo) return false;
  return !peca.conferencia?.some((p) => p.resultado === "vedado" && !(p as { liberado?: boolean }).liberado);
}

export { aprovavel };

/* ------------------------------------------------------ Pausa geral */

export function FaixaDaPausa({ fila }: { fila: Fila }) {
  if (!fila.pausada) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 px-5 md:px-6 lg:px-8 py-3"
      style={{ background: "var(--cor-alerta-solido)", color: "var(--cor-alerta-sobre-solido)" }}
    >
      <span className="flex items-center gap-2" style={{ font: "var(--texto-corpo)" }}>
        <Pause size={18} />
        <span style={{ ...ROTULO, color: "inherit", font: "var(--texto-titulo-bloco)" }}>Publicações pausadas</span>
        <span>Nada vai ao ar no Instagram nem no blog até alguém soltar. Peça que passar da data volta à Fila.</span>
      </span>
      <button
        type="button"
        onClick={fila.alternarPausa}
        className="inline-flex items-center gap-2 h-8 px-4"
        style={{
          ...ROTULO,
          color: "inherit",
          border: "1px solid currentColor",
          borderRadius: "var(--raio)",
          background: "transparent",
          cursor: "pointer",
        }}
      >
        <Play size={16} /> Soltar
      </button>
    </div>
  );
}

export function BotaoDaPausa({ fila, variante = "vidro" }: { fila: Fila; variante?: "vidro" | "contorno" }) {
  return (
    <Botao variante={variante} onClick={fila.alternarPausa}>
      {fila.pausada ? <Play size={18} /> : <Pause size={18} />}
      {fila.pausada ? "Soltar publicações" : "Pausar tudo"}
    </Botao>
  );
}

/* ------------------------------------------------------ etiquetas */

const TOM_DO_FORMATO: Record<Formato, TomDaEtiqueta> = {
  Post: "violeta",
  Carrossel: "magenta",
  Reels: "coral",
  Story: "dourado",
  Blog: "turquesa",
};

export function EtiquetaDoFormato({ formato }: { formato: Formato }) {
  return <Etiqueta tom={TOM_DO_FORMATO[formato]}>{formato}</Etiqueta>;
}

export function quandoVaiAoAr(peca: Peca): string {
  return `${diaDaSemana(peca.data)}, ${dataCurta(peca.data)}, ${peca.hora}`;
}

/* ------------------------------------------------------ conferência */

const ICONE_DO_PONTO = { ok: CircleCheck, atencao: TriangleAlert, vedado: ShieldAlert } as const;
const COR_DO_PONTO = {
  ok: "var(--cor-sucesso-texto)",
  atencao: "var(--cor-atencao-texto)",
  vedado: "var(--cor-critico-texto)",
} as const;
const NOME_DO_PONTO = { ok: "Ok", atencao: "Atenção", vedado: "Vedado" } as const;

export function ConferenciaDaPeca({
  peca,
  fila,
  compacta = false,
}: {
  peca: Peca;
  fila: Fila;
  compacta?: boolean;
}) {
  const [justificativa, setJustificativa] = useState("");
  const [abrindo, setAbrindo] = useState(false);

  if (!peca.conferencia) {
    return (
      <p style={LEGENDA} className="flex items-center gap-2">
        <span
          aria-hidden
          className="inline-block h-3 w-3 animate-spin"
          style={{ border: "2px solid var(--cor-borda)", borderTopColor: "var(--cor-acao)", borderRadius: "var(--raio-pequeno)" }}
        />
        Conferindo a peça pelas regras do CFM…
      </p>
    );
  }

  const pontos = peca.conferencia as (PontoDaConferencia & { liberado?: boolean })[];
  const mostrados = compacta ? pontos.filter((p) => p.resultado !== "ok") : pontos;

  return (
    <div className="space-y-3">
      {compacta && mostrados.length === 0 && (
        <p className="flex items-center gap-2" style={{ ...CORPO, color: "var(--cor-sucesso-texto)" }}>
          <CircleCheck size={18} /> Conferida: nada a apontar
        </p>
      )}
      <ul className="space-y-3">
        {mostrados.map((p) => {
          const Icone = ICONE_DO_PONTO[p.resultado];
          return (
            <li key={p.regra} className="flex gap-3">
              <Icone size={20} style={{ color: COR_DO_PONTO[p.resultado], flex: "none", marginTop: 2 }} />
              <div className="space-y-1 min-w-0">
                <p style={CORPO}>
                  <span style={{ ...ROTULO, color: COR_DO_PONTO[p.resultado] }}>{NOME_DO_PONTO[p.resultado]}</span>
                  {"  "}
                  {p.regra}
                  {p.liberado ? " · liberado com justificativa" : ""}
                </p>
                {p.trecho && (
                  <p style={{ ...CORPO, background: "var(--cor-superficie-rebaixada)", padding: "4px 8px", borderRadius: "var(--raio-pequeno)" }}>
                    “{p.trecho}”
                  </p>
                )}
                {p.explicacao && <p style={LEGENDA}>{p.explicacao}</p>}
                {p.artigo && <p style={LEGENDA}>{p.artigo}</p>}
                {p.resultado === "vedado" && !p.liberado && (
                  <div className="space-y-2 pt-1">
                    {!abrindo ? (
                      <Botao variante="texto" tamanho="linha" onClick={() => setAbrindo(true)}>
                        Liberar com justificativa
                      </Botao>
                    ) : (
                      <div className="space-y-2">
                        <label style={ROTULO} htmlFor={`just-${peca.id}`}>
                          Por que liberar?
                        </label>
                        <textarea
                          id={`just-${peca.id}`}
                          rows={2}
                          value={justificativa}
                          onChange={(e) => setJustificativa(e.target.value)}
                          className="w-full px-3 py-2"
                          style={CAMPO_TEXTO}
                          placeholder="A gestante do vídeo é a própria médica; o texto foi revisto."
                        />
                        <p style={LEGENDA}>Fica registrado na peça, com o seu nome. Só o Super admin libera.</p>
                        <div className="flex gap-2">
                          <Botao variante="texto" tamanho="linha" onClick={() => setAbrindo(false)}>
                            Cancelar
                          </Botao>
                          <Botao
                            variante="contorno"
                            tamanho="linha"
                            desabilitado={justificativa.trim().length < 10}
                            onClick={() => fila.liberar(peca.id, justificativa)}
                          >
                            Liberar
                          </Botao>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {!compacta && <p style={LEGENDA}>Protótipo: os artigos citados são ilustrativos.</p>}
    </div>
  );
}

export function PessoaIdentificavel({ peca, fila }: { peca: Peca; fila: Fila }) {
  if (peca.formato === "Blog" || peca.pessoaIdentificavel === undefined) return null;
  return (
    <div className="flex gap-3">
      <UserRound size={20} style={{ color: "var(--cor-texto-secundario)", flex: "none", marginTop: 2 }} />
      <div className="space-y-1">
        <p style={CORPO}>
          Aparece pessoa identificável?{" "}
          <span style={ROTULO}>
            {peca.pessoaIdentificavel === "sim" ? "Sim" : peca.pessoaIdentificavel === "nao" ? "Não" : "Sem resposta"}
          </span>
        </p>
        {peca.pessoaIdentificavel === "sim" && peca.termo && <p style={LEGENDA}>{peca.termo}</p>}
        {peca.pessoaIdentificavel === "sim" && !peca.termo && (
          <div className="flex flex-wrap items-center gap-2">
            <p style={{ ...LEGENDA, color: "var(--cor-critico-texto)" }}>Sem o termo, a peça não pode ser aprovada.</p>
            <Botao variante="contorno" tamanho="linha" onClick={() => fila.anexarTermo(peca.id)}>
              Anexar do Acervo
            </Botao>
          </div>
        )}
        {peca.pessoaIdentificavel === null && <p style={LEGENDA}>Quem cadastrou ainda vai responder, ao enviar.</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------ decisões */

export const CAMPO_TEXTO: CSSProperties = {
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
  background: "var(--cor-superficie-rebaixada)",
  border: "1px solid var(--cor-borda-controle)",
  borderRadius: "var(--raio)",
};

type Modo = null | "ajuste" | "recusa" | "capricho";

export function DecisoesDaPeca({
  peca,
  fila,
  aoDecidir,
  empilhadas = false,
}: {
  peca: Peca;
  fila: Fila;
  aoDecidir?: () => void;
  empilhadas?: boolean;
}) {
  const [modo, setModo] = useState<Modo>(null);
  const [nota, setNota] = useState("");
  const decidido = () => {
    setModo(null);
    setNota("");
    aoDecidir?.();
  };

  if (peca.estado === "publicada") {
    return <p style={LEGENDA}>Foi ao ar em {peca.publicadaEm}. {peca.resultado}</p>;
  }
  if (peca.estado === "aprovada") {
    return (
      <p style={LEGENDA}>
        Aprovada. Vai ao ar sozinha em {quandoVaiAoAr(peca)}
        {fila.pausada ? ", se a pausa for solta antes." : "."}
      </p>
    );
  }
  if (peca.estado === "falhou") {
    return (
      <div className="space-y-3">
        <Aviso estado="critico" titulo="A publicação falhou">
          {peca.falha} O aviso também está na Visão Geral e na sua Minha Fila.
        </Aviso>
        <Botao onClick={() => { fila.tentarDeNovo(peca.id); decidido(); }}>Tentar de novo</Botao>
      </div>
    );
  }

  const pode = podeAprovar(peca);
  const ehBlog = peca.formato === "Blog";

  return (
    <div className="space-y-3">
      {peca.estado === "passou-da-data" && (
        <Aviso estado="alerta" titulo="A data passou sem aprovação">
          A peça não foi ao ar. Data nova sugerida: {peca.dataSugerida}.
        </Aviso>
      )}
      <div className={`flex gap-2 ${empilhadas ? "flex-col *:w-full" : "flex-wrap"}`}>
        <Botao
          desabilitado={!pode}
          onClick={() => {
            fila.aprovar([peca.id]);
            decidido();
          }}
        >
          {peca.estado === "passou-da-data" ? `Aprovar para ${peca.dataSugerida?.slice(0, 5)}` : "Aprovar"}
        </Botao>
        <Botao variante="contorno" onClick={() => setModo(modo === "ajuste" ? null : "ajuste")}>
          Pedir ajuste
        </Botao>
        <Botao variante="contorno" onClick={() => setModo(modo === "capricho" ? null : "capricho")}>
          <Sparkles size={18} /> Refazer com mais capricho
        </Botao>
        {ehBlog && (
          <a
            href="#sanity"
            onClick={(e) => e.preventDefault()}
            className="inline-flex items-center justify-center gap-2 h-10 px-5"
            style={{ ...ROTULO, font: "var(--texto-botao)", color: "var(--cor-acao)", textDecoration: "underline" }}
          >
            Abrir no Sanity <ExternalLink size={16} />
          </a>
        )}
        <Botao variante="texto" onClick={() => setModo(modo === "recusa" ? null : "recusa")}>
          Recusar
        </Botao>
      </div>
      {!pode && peca.motivo && (
        <p className="flex items-center gap-2" style={LEGENDA}>
          <CircleAlert size={16} /> Ainda não dá para aprovar: {peca.motivo.toLowerCase()}.
        </p>
      )}
      {ehBlog && (
        <p style={LEGENDA}>
          Aprovada, vira rascunho no Sanity com a diagramação do Site. O app publica na data, se ninguém publicar antes.
        </p>
      )}
      {modo === "ajuste" && (
        <CaixaDeNota
          rotulo="O que ajustar?"
          exemplo="Trocar a frase final por um convite para o pré-natal."
          apoio="A peça volta ao autor com a nota e passa de novo pela conferência."
          acao="Pedir ajuste"
          nota={nota}
          setNota={setNota}
          aoCancelar={() => setModo(null)}
          aoConfirmar={() => {
            fila.pedirAjuste(peca.id, nota);
            decidido();
          }}
        />
      )}
      {modo === "recusa" && (
        <CaixaDeNota
          rotulo="Por que recusar?"
          exemplo="Tema fora do momento: a campanha da gripe ainda não começou."
          apoio="O motivo fica guardado para a Efetividade. A peça sai da Fila."
          acao="Recusar peça"
          destrutiva
          nota={nota}
          setNota={setNota}
          aoCancelar={() => setModo(null)}
          aoConfirmar={() => {
            fila.recusar(peca.id, nota);
            decidido();
          }}
        />
      )}
      {modo === "capricho" && (
        <div className="space-y-2 p-4" style={{ ...CARTAO, background: "var(--cor-superficie-rebaixada)" }}>
          <p style={CORPO}>
            Refaz só esta peça no {MODELO_CAPRICHO}, o modelo mais caprichado. Custa cerca de{" "}
            <span style={ROTULO}>{CUSTO_CAPRICHO}</span>, contra R$ 0,12 da versão de hoje.
          </p>
          <label style={ROTULO} htmlFor={`capricho-${peca.id}`}>
            Quer dizer o que melhorar? (opcional)
          </label>
          <textarea
            id={`capricho-${peca.id}`}
            rows={2}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            className="w-full px-3 py-2"
            style={CAMPO_TEXTO}
            placeholder="Mais leve, menos técnico."
          />
          <div className="flex gap-2">
            <Botao variante="texto" tamanho="linha" onClick={() => setModo(null)}>
              Cancelar
            </Botao>
            <Botao
              variante="contorno"
              tamanho="linha"
              onClick={() => {
                fila.refazer(peca.id);
                decidido();
              }}
            >
              Refazer por {CUSTO_CAPRICHO}
            </Botao>
          </div>
        </div>
      )}
    </div>
  );
}

function CaixaDeNota({
  rotulo,
  exemplo,
  apoio,
  acao,
  destrutiva = false,
  nota,
  setNota,
  aoCancelar,
  aoConfirmar,
}: {
  rotulo: string;
  exemplo: string;
  apoio: string;
  acao: string;
  destrutiva?: boolean;
  nota: string;
  setNota: (v: string) => void;
  aoCancelar: () => void;
  aoConfirmar: () => void;
}) {
  return (
    <div className="space-y-2 p-4" style={{ ...CARTAO, background: "var(--cor-superficie-rebaixada)" }}>
      <label style={ROTULO}>
        {rotulo}
        <textarea
          rows={3}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          className="mt-2 w-full px-3 py-2"
          style={{ ...CAMPO_TEXTO, textTransform: "none", letterSpacing: "normal", background: "var(--cor-superficie)" }}
          placeholder={exemplo}
        />
      </label>
      <p style={LEGENDA}>{apoio}</p>
      <div className="flex gap-2">
        <Botao variante="texto" tamanho="linha" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao
          variante={destrutiva ? "destrutivo" : "contorno"}
          tamanho="linha"
          desabilitado={nota.trim().length < 5}
          onClick={aoConfirmar}
        >
          {acao}
        </Botao>
      </div>
    </div>
  );
}

/* ------------------------------------------------------ prévia */

export function PreviaDaPeca({ peca, grande = false }: { peca: Peca; grande?: boolean }) {
  if (peca.formato === "Blog") {
    return (
      <article className="p-6 space-y-3" style={{ ...CARTAO }}>
        <p style={LEGENDA}>Blog do Site · {dataCurta(peca.data)}</p>
        <h3 className="normal-case" style={{ font: grande ? "var(--texto-saudacao)" : "var(--texto-titulo-secao)", color: "var(--cor-texto-titulo)" }}>
          {peca.titulo}
        </h3>
        <p style={LEITURA}>{peca.texto}</p>
        <p style={LEGENDA}>Revisão médica: {peca.revisor ?? "a definir"}</p>
      </article>
    );
  }
  const vertical = peca.formato === "Reels" || peca.formato === "Story";
  return (
    <div className="space-y-3" style={{ maxWidth: grande ? (vertical ? 320 : 440) : vertical ? 200 : 280 }}>
      <div
        className="flex flex-col justify-end p-5"
        style={{
          aspectRatio: vertical ? "9 / 16" : "1 / 1",
          background: "var(--degrade-marca)",
          color: "var(--cor-texto-sobre-marca)",
          borderRadius: "var(--raio)",
        }}
      >
        <span style={{ ...ROTULO, color: "var(--cor-dourado-vivo)" }}>{peca.formato}</span>
        <span style={{ font: grande ? "var(--texto-titulo-pagina)" : "var(--texto-titulo-bloco)", textTransform: "uppercase", letterSpacing: "var(--entreletra-caixa-alta)" }}>
          {peca.titulo}
        </span>
      </div>
      <p style={CORPO}>{peca.texto}</p>
    </div>
  );
}

export function Secao({ titulo, children, acoes }: { titulo: string; children: ReactNode; acoes?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 style={TITULO_BLOCO}>{titulo}</h3>
        {acoes}
      </div>
      {children}
    </section>
  );
}
