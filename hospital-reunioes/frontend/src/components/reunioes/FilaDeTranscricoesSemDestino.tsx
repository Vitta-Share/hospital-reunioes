"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

import { Select } from "@/components/ui/Select";
import { createClient } from "@/lib/supabase/client";

/**
 * A fila Transcrições sem destino (issue #2599, ADR 0114).
 *
 * A gravação do Fireflies que chegou sem um Código da gravação válido espera
 * aqui. A lista traz só data, hora, duração e título; o texto não vem do
 * servidor. O app sugere a Reunião agendada de quem olha pelo horário, e a
 * pessoa confirma: Puxar, Escolher outra Reunião, Criar Reunião com esta
 * Transcrição, Juntar e refazer a Ata (a segunda gravação, antes de validar)
 * ou Descartar.
 */

export interface ReuniaoResumo {
  id_reuniao: string;
  titulo: string | null;
  data: string;
  hora_inicio: string | null;
}

export interface TranscricaoSemDestino {
  id: number;
  data: string | null;
  hora: string | null;
  duracao_minutos: number | null;
  titulo: string | null;
  expira_em: string | null;
  sugestao: ReuniaoResumo | null;
  segunda_gravacao: ReuniaoResumo | null;
}

interface Fila {
  itens: TranscricaoSemDestino[];
  reunioes_agendadas: ReuniaoResumo[];
}

/** "2026-12-09" vira "09/12/2026", sem passar por fuso. */
function dataBr(iso: string | null): string {
  if (!iso) return "sem data";
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

function horaBr(hora: string | null): string {
  return hora ? hora.slice(0, 5) : "";
}

function duracaoBr(minutos: number | null): string {
  if (minutos === null || minutos === undefined) return "";
  return `${Math.max(1, Math.round(minutos))} min`;
}

function descreverReuniao(r: ReuniaoResumo): string {
  const quando = [dataBr(r.data), horaBr(r.hora_inicio)].filter(Boolean).join(" às ");
  return `${r.titulo || "Reunião sem título"}, ${quando}`;
}

async function cabecalho(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

type Acao = "puxar" | "criar-reuniao" | "juntar" | "descartar";

function Item({
  item,
  agendadas,
  aoAgir,
}: {
  item: TranscricaoSemDestino;
  agendadas: ReuniaoResumo[];
  aoAgir: (id: number, acao: Acao, corpo?: object) => Promise<void>;
}) {
  const [aberto, setAberto] = useState<"outra" | "criar" | "descartar" | null>(null);
  const [escolhida, setEscolhida] = useState("");
  const [titulo, setTitulo] = useState(item.titulo || "");
  const [enviando, setEnviando] = useState(false);

  async function agir(acao: Acao, corpo?: object) {
    setEnviando(true);
    await aoAgir(item.id, acao, corpo);
    setEnviando(false);
  }

  const detalhes = [dataBr(item.data), horaBr(item.hora), duracaoBr(item.duracao_minutos)].filter(Boolean);

  return (
    <li className="py-4 space-y-3" aria-label={item.titulo || "Transcrição sem título"}>
      <div>
        <p className="text-sm text-text break-words">{item.titulo || "Transcrição sem título"}</p>
        <p className="text-xs text-text-secondary mt-0.5">{detalhes.join(" · ")}</p>
      </div>

      {item.segunda_gravacao && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
          <p className="text-sm text-text">
            Segunda gravação de {descreverReuniao(item.segunda_gravacao)}. A Ata ainda não foi validada.
          </p>
          <button
            type="button"
            disabled={enviando}
            onClick={() => agir("juntar", { id_reuniao: item.segunda_gravacao!.id_reuniao })}
            className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm disabled:opacity-40"
          >
            Juntar e refazer a Ata
          </button>
        </div>
      )}

      {item.sugestao ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-text">Sugestão pelo horário: {descreverReuniao(item.sugestao)}</p>
          <button
            type="button"
            disabled={enviando}
            onClick={() => agir("puxar", { id_reuniao: item.sugestao!.id_reuniao })}
            className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm disabled:opacity-40"
          >
            Puxar
          </button>
        </div>
      ) : (
        <p className="text-sm text-text-secondary">Nenhuma Reunião agendada sua no dia desta gravação.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setAberto(aberto === "outra" ? null : "outra")}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
        >
          Escolher outra Reunião
        </button>
        <button
          type="button"
          onClick={() => setAberto(aberto === "criar" ? null : "criar")}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
        >
          Criar Reunião com esta Transcrição
        </button>
        <button
          type="button"
          onClick={() => setAberto(aberto === "descartar" ? null : "descartar")}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-red-600 hover:bg-red-50"
        >
          Descartar
        </button>
      </div>

      {aberto === "outra" && (
        <div className="rounded-lg border border-slate-200 p-3 space-y-2">
          {agendadas.length === 0 ? (
            <p className="text-sm text-text-secondary">Você não tem Reunião agendada sem Transcrição.</p>
          ) : (
            <>
              <Select
                label="Reunião agendada sua"
                placeholder="Escolha a Reunião"
                value={escolhida}
                onChange={setEscolhida}
                options={agendadas.map((r) => ({ value: r.id_reuniao, label: descreverReuniao(r) }))}
              />
              <button
                type="button"
                disabled={!escolhida || enviando}
                onClick={() => agir("puxar", { id_reuniao: escolhida })}
                className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm disabled:opacity-40"
              >
                Puxar para esta Reunião
              </button>
            </>
          )}
        </div>
      )}

      {aberto === "criar" && (
        <div className="rounded-lg border border-slate-200 p-3 space-y-2">
          <label className="block">
            <span className="text-xs text-slate-600">Título da Reunião</span>
            <input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </label>
          <p className="text-xs text-text-secondary">A Reunião nasce com a data e a hora da gravação, e a Ata é gerada.</p>
          <button
            type="button"
            disabled={!titulo.trim() || enviando}
            onClick={() => agir("criar-reuniao", { titulo: titulo.trim() })}
            className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm disabled:opacity-40"
          >
            Criar Reunião
          </button>
        </div>
      )}

      {aberto === "descartar" && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2">
          <p className="text-sm text-red-700">Descartar apaga o texto desta Transcrição de vez.</p>
          <button
            type="button"
            disabled={enviando}
            onClick={() => agir("descartar")}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm disabled:opacity-40"
          >
            Confirmar descarte
          </button>
        </div>
      )}
    </li>
  );
}

export function FilaDeTranscricoesSemDestino() {
  const [fila, setFila] = useState<Fila | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [entregue, setEntregue] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const res = await fetch("/api/transcricoes-sem-destino", { headers: await cabecalho() });
    if (!res.ok) {
      const dados = await res.json().catch(() => ({}));
      setErro(typeof dados.detail === "string" ? dados.detail : "Não deu para abrir a fila agora.");
      setFila({ itens: [], reunioes_agendadas: [] });
      return;
    }
    setFila((await res.json()) as Fila);
  }, []);

  useEffect(() => {
    carregar().catch(() => setFila({ itens: [], reunioes_agendadas: [] }));
  }, [carregar]);

  async function agir(id: number, acao: Acao, corpo?: object) {
    setErro(null);
    setEntregue(null);
    try {
      const res = await fetch(`/api/transcricoes-sem-destino/${id}/${acao}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await cabecalho()) },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(typeof dados.detail === "string" ? dados.detail : "Não deu para concluir agora. Tente de novo.");
        return;
      }
      if (acao !== "descartar" && typeof dados.id_reuniao === "string") setEntregue(dados.id_reuniao);
      await carregar();
    } catch {
      setErro("Sem conexão. Tente de novo.");
    }
  }

  if (fila === null) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando a fila...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {erro && (
        <p role="alert" className="text-sm text-red-600">
          {erro}
        </p>
      )}
      {entregue && (
        <p role="status" className="text-sm text-emerald-700">
          A Transcrição entrou na Reunião e a Ata está sendo gerada.{" "}
          <Link href={`/reunioes/${entregue}`} className="underline">
            Abrir a Reunião
          </Link>
        </p>
      )}
      {fila.itens.length === 0 ? (
        <p className="text-sm text-text-secondary">
          Nenhuma Transcrição sem destino. As gravações que chegam do Fireflies sem um Código da gravação válido
          esperam aqui por 15 dias.
        </p>
      ) : (
        <ul aria-label="Transcrições sem destino" className="rounded-xl border border-border bg-white px-4 divide-y divide-border">
          {fila.itens.map((item) => (
            <Item key={item.id} item={item} agendadas={fila.reunioes_agendadas} aoAgir={agir} />
          ))}
        </ul>
      )}
    </div>
  );
}
