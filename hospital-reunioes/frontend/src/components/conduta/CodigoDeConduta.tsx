"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { ErroDoCanal, chamarConduta } from "@/lib/conduta/configuracoes";
import { createClient } from "@/lib/supabase/client";

const ROTA = "/api/comite-de-conduta/codigo-de-conduta";
const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";
/** O mesmo teto do backend: um ano digitado errado travaria a publicação. */
const DIAS_A_FRENTE = 90;

interface VersaoDoCodigo {
  id: string;
  versao: number;
  vigente_desde: string;
  nome_arquivo: string;
  tamanho_bytes: number;
  autor: string;
  criado_em: string;
}

/** "2026-12-01" vira "01/12/2026", sem passar por fuso. */
function diaBr(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Hoje em São Paulo e o teto da vigência, como "AAAA-MM-DD". */
function faixaDaVigencia(agora: Date = new Date()): { min: string; max: string } {
  const min = agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const teto = new Date(`${min}T00:00:00Z`);
  teto.setUTCDate(teto.getUTCDate() + DIAS_A_FRENTE);
  return { min, max: teto.toISOString().slice(0, 10) };
}

function linha(v: VersaoDoCodigo): string {
  return `Versão ${v.versao}, vigente desde ${diaBr(v.vigente_desde)}, por ${v.autor || "autor sem nome"}`;
}

async function token(): Promise<string> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  return session?.access_token ?? "";
}

async function detalhe(res: Response, padrao: string): Promise<string> {
  const corpo = await res.json().catch(() => null);
  return typeof corpo?.detail === "string" ? corpo.detail : padrao;
}

const CARTAO_NOVO = {
  minWidth: 0,
  padding: "var(--espaco-5)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
} as const;

const TITULO_NOVO = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
} as const;

const LEGENDA_NOVA = { margin: 0, font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" } as const;

/** Baixa o PDF da versão; devolve o motivo quando não deu. */
async function baixarVersao(v: VersaoDoCodigo): Promise<string | null> {
  const res = await fetch(`${ROTA}/arquivo?versao=${v.versao}`, {
    headers: { Authorization: `Bearer ${await token()}` },
  });
  if (!res.ok) return detalhe(res, "Não foi possível baixar o PDF. Tente de novo.");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = v.nome_arquivo;
  link.click();
  URL.revokeObjectURL(url);
  return null;
}

/**
 * Uma versão no visual novo (issue #2410): o nome, a vigência embaixo, a
 * etiqueta "Vigente" ou "Arquivada" e o botão de contorno "Baixar". A
 * vigente é a mais nova que já começou a valer.
 */
function VersaoNoVisualNovo({
  v,
  vigente,
  aoErrar,
}: {
  v: VersaoDoCodigo;
  vigente: boolean;
  aoErrar: (m: string) => void;
}) {
  return (
    <li
      data-versao-do-codigo={v.versao}
      className="grid gap-(--espaco-3) items-center md:grid-cols-[minmax(0,1fr)_auto_auto]"
      style={{ padding: "var(--espaco-3) 0", borderTop: "var(--espessura-borda) solid var(--cor-borda-sutil)" }}
    >
      <span className="min-w-0">
        <span style={{ display: "block", font: "var(--texto-corpo)", color: "var(--cor-texto-titulo)" }}>
          {`Versão ${v.versao}`}
        </span>
        <span style={{ display: "block", font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
          {`Vigente desde ${diaBr(v.vigente_desde)}, por ${v.autor || "autor sem nome"}`}
        </span>
      </span>
      <Etiqueta tom={vigente ? "sucesso" : "neutro"}>{vigente ? "Vigente" : "Arquivada"}</Etiqueta>
      <Botao
        variante="contorno"
        tamanho="linha"
        className="max-md:w-full"
        aria-label={`Baixar o PDF da versão ${v.versao}`}
        onClick={async () => {
          const motivo = await baixarVersao(v);
          if (motivo) aoErrar(motivo);
        }}
      >
        <Download size={16} aria-hidden />
        Baixar
      </Botao>
    </li>
  );
}

function LinhaDaVersao({ v, aoErrar }: { v: VersaoDoCodigo; aoErrar: (m: string) => void }) {
  async function baixar() {
    const res = await fetch(`${ROTA}/arquivo?versao=${v.versao}`, {
      headers: { Authorization: `Bearer ${await token()}` },
    });
    if (!res.ok) {
      aoErrar(await detalhe(res, "Não foi possível baixar o PDF. Tente de novo."));
      return;
    }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = v.nome_arquivo;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-sm text-slate-700">{linha(v)}</p>
      <button
        type="button"
        onClick={baixar}
        aria-label={`Baixar o PDF da versão ${v.versao}`}
        className="shrink-0 rounded-xl border border-border px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        Baixar o PDF
      </button>
    </li>
  );
}

/**
 * O Código de Conduta na tela Configurações (issue #1841, decisão 37 do
 * diretor): a coordenação publica o PDF com a data em que passa a valer, e
 * cada publicação é uma versão nova; as anteriores ficam para consulta. Quem
 * não é da coordenação não vê o bloco: a recusa da tela já aparece acima.
 */
export function CodigoDeConduta() {
  const [versoes, setVersoes] = useState<VersaoDoCodigo[] | null>(null);
  const [recusado, setRecusado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [vigenteDesde, setVigenteDesde] = useState("");
  const [publicando, setPublicando] = useState(false);
  const visualNovo = useVisualNovo();
  const [folhaAberta, setFolhaAberta] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const corpo = await chamarConduta<{ versoes: VersaoDoCodigo[] }>(ROTA);
      setVersoes(corpo.versoes);
    } catch (e) {
      if (e instanceof ErroDoCanal && e.status === 403) setRecusado(true);
      else setErro(e instanceof Error ? e.message : "Não foi possível carregar. Tente de novo.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function publicar() {
    if (!arquivo) return;
    setPublicando(true);
    setErro(null);
    const corpo = new FormData();
    corpo.append("arquivo", arquivo);
    if (vigenteDesde) corpo.append("vigente_desde", vigenteDesde);
    try {
      const res = await fetch(ROTA, {
        method: "POST",
        headers: { Authorization: `Bearer ${await token()}` },
        body: corpo,
      });
      if (!res.ok) {
        setErro(await detalhe(res, "Não foi possível publicar. Tente de novo."));
        return;
      }
      setArquivo(null);
      setVigenteDesde("");
      setFolhaAberta(false);
      await carregar();
    } finally {
      setPublicando(false);
    }
  }

  if (recusado) return null;

  const faixa = faixaDaVigencia();

  if (visualNovo) {
    // A vigente é a mais nova que já começou a valer; as outras, arquivadas.
    const vigente = versoes?.find((v) => v.vigente_desde.slice(0, 10) <= faixa.min);
    return (
      <section aria-labelledby="codigo-de-conduta" data-codigo-de-conduta="" style={CARTAO_NOVO}>
        <div className="flex flex-wrap items-center justify-between gap-(--espaco-3)">
          <h2 id="codigo-de-conduta" style={TITULO_NOVO}>
            Código de Conduta
          </h2>
          <Botao className="max-md:w-full" onClick={() => setFolhaAberta(true)}>
            Publicar nova versão
          </Botao>
        </div>
        {erro ? (
          <div style={{ marginTop: "var(--espaco-3)" }}>
            <Aviso estado="critico">{erro}</Aviso>
          </div>
        ) : null}
        {versoes === null && !erro ? <p style={LEGENDA_NOVA}>Carregando...</p> : null}
        {versoes?.length === 0 ? <p style={LEGENDA_NOVA}>Ainda não publicado.</p> : null}
        {versoes && versoes.length > 0 ? (
          <ol style={{ listStyle: "none", margin: "var(--espaco-3) 0 0", padding: 0 }}>
            {versoes.map((v) => (
              <VersaoNoVisualNovo key={v.id} v={v} vigente={v.id === vigente?.id} aoErrar={setErro} />
            ))}
          </ol>
        ) : null}
        <FolhaLateral
          aberta={folhaAberta}
          aoFechar={() => setFolhaAberta(false)}
          titulo="Publicar nova versão do Código"
          pe={
            <>
              <Botao variante="contorno" onClick={() => setFolhaAberta(false)}>
                Cancelar
              </Botao>
              <Botao carregando={publicando} desabilitado={!arquivo} onClick={publicar}>
                Publicar
              </Botao>
            </>
          }
        >
          <div className="flex flex-col gap-(--espaco-2)">
            <label htmlFor="codigo-pdf" style={{ font: "var(--texto-rotulo)" }}>
              PDF do Código de Conduta
            </label>
            <input
              id="codigo-pdf"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            />
            <label htmlFor="codigo-vigencia" style={{ font: "var(--texto-rotulo)" }}>
              Vale a partir de
            </label>
            <input
              id="codigo-vigencia"
              type="date"
              value={vigenteDesde}
              min={faixa.min}
              max={faixa.max}
              onChange={(e) => setVigenteDesde(e.target.value)}
              style={{
                padding: "var(--espaco-2) var(--espaco-3)",
                borderRadius: "var(--raio)",
                border: "var(--espessura-borda) solid var(--cor-borda-controle)",
              }}
            />
            <p style={LEGENDA_NOVA}>
              {`Sem data, vale a partir de hoje. A data pode ser até ${DIAS_A_FRENTE} dias à frente. As versões anteriores continuam guardadas.`}
            </p>
          </div>
        </FolhaLateral>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-bold text-slate-900">Código de Conduta</h2>
      <article className={`${CARTAO} flex flex-col gap-3 px-4 py-4`}>
        {versoes === null && !erro && <p className="text-sm text-slate-500">Carregando...</p>}
        {versoes?.length === 0 && <p className="text-sm text-slate-500">Ainda não publicado.</p>}
        {versoes && versoes.length > 0 && (
          <ol className="flex flex-col gap-2">
            {versoes.map((v) => (
              <LinhaDaVersao key={v.id} v={v} aoErrar={setErro} />
            ))}
          </ol>
        )}

        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <label htmlFor="codigo-pdf" className="text-sm font-semibold text-slate-700">
            PDF do Código de Conduta
          </label>
          <input
            id="codigo-pdf"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            className="text-sm text-slate-700"
          />
          <label htmlFor="codigo-vigencia" className="text-sm font-semibold text-slate-700">
            Vale a partir de
          </label>
          <input
            id="codigo-vigencia"
            type="date"
            value={vigenteDesde}
            min={faixa.min}
            max={faixa.max}
            onChange={(e) => setVigenteDesde(e.target.value)}
            className="w-48 rounded-xl border border-border px-3 py-2 text-sm text-slate-900"
          />
          <p className="text-xs text-slate-500">Sem data, vale a partir de hoje. A data pode ser até {DIAS_A_FRENTE} dias à frente. As versões anteriores continuam guardadas.</p>
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <button
            type="button"
            onClick={publicar}
            disabled={publicando || !arquivo}
            className="self-start rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Publicar nova versão
          </button>
        </div>
      </article>
    </section>
  );
}
