"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { Select } from "@/components/ui/Select";
import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

interface Pessoa {
  id: string;
  nome: string;
}

export interface OpcoesDaDesignacao {
  faixa: string;
  sugestao: Pessoa | null;
  candidatos: Pessoa[];
  /** Faixas A e B: só a Presidência, a diretora médica e o diretor técnico. */
  so_os_candidatos: boolean;
  colaborador: Pessoa | null;
  impedidos: string[];
  faltam: string[];
  pessoas: Pessoa[];
  designacao: {
    investigador_id: string;
    colaborador_id: string | null;
    faixa: string;
  } | null;
  /** A investigação vista pela Presidência (issue #2538). */
  investigacao?: SituacaoDaInvestigacao | null;
}

export interface SituacaoDaInvestigacao {
  concluida_em: string | null;
  veredito_da_revisao: string | null;
  concluida_apos_aviso: boolean;
  motivos_do_aviso: string[];
  devolvida_em: string | null;
  motivo_da_devolucao: string | null;
  pode_devolver: boolean;
}

/**
 * O quadro Quem investiga, na tela do caso, para a Presidência e o Acesso
 * pleno (issue #2536). A Presidência marca quem foi citado; a tela pede de
 * novo as opções, porque a sugestão e os impedidos mudam com os citados.
 */
export function DesignacaoDoCaso({ id }: { id: string }) {
  const [citados, setCitados] = useState<string[]>([]);
  const [opcoes, setOpcoes] = useState<OpcoesDaDesignacao | null>(null);
  const [escolhido, setEscolhido] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [todos, setTodos] = useState<Pessoa[]>([]);
  const [motivo, setMotivo] = useState("");
  const [devolvida, setDevolvida] = useState(false);

  useEffect(() => {
    let vivo = true;
    const busca = citados
      .map((c) => `citados=${encodeURIComponent(c)}`)
      .join("&");
    chamarNsp<OpcoesDaDesignacao>(
      `/api/nsp/designacao/${encodeURIComponent(id)}${busca ? `?${busca}` : ""}`,
    )
      .then((corpo) => {
        if (!vivo) return;
        setOpcoes(corpo);
        setErro(null);
        setTodos((antes) => (antes.length ? antes : corpo.pessoas));
        setEscolhido((atual) =>
          atual && !corpo.impedidos.includes(atual)
            ? atual
            : (corpo.sugestao?.id ?? ""),
        );
      })
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [id, citados]);

  if (erro && opcoes === null) {
    return (
      <section
        role="alert"
        className={`${CARTAO} flex gap-2 items-start px-4 py-4`}
      >
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </section>
    );
  }
  if (opcoes === null) {
    return (
      <Loader2
        className="w-5 h-5 animate-spin text-slate-400"
        aria-label="Carregando a designação"
      />
    );
  }

  const escolhas = opcoes.so_os_candidatos ? opcoes.candidatos : opcoes.pessoas;
  const travada = opcoes.faltam.length > 0;
  const situacao = opcoes.investigacao;
  const nomeDe = (pid: string) => todos.find((p) => p.id === pid)?.nome ?? pid;

  async function pedirAsSecoes() {
    setEnviando(true);
    setAviso(null);
    setErro(null);
    try {
      await chamarNsp(
        `/api/nsp/designacao/${encodeURIComponent(id)}/secoes-completas`,
        { method: "POST" },
      );
      setAviso("Quem investiga vai preencher também as seções 5 a 10.");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function devolver() {
    setEnviando(true);
    setAviso(null);
    setErro(null);
    try {
      await chamarNsp(`/api/nsp/designacao/${encodeURIComponent(id)}/devolucao`, {
        method: "POST",
        body: { motivo },
      });
      setDevolvida(true);
      setAviso("A investigação voltou para quem investiga, com o seu motivo.");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function designar() {
    setEnviando(true);
    setAviso(null);
    setErro(null);
    try {
      await chamarNsp(`/api/nsp/designacao/${encodeURIComponent(id)}`, {
        method: "POST",
        body: { investigador_id: escolhido, citados },
      });
      setAviso(
        `${nomeDe(escolhido)} foi designado e recebeu o aviso por e-mail.`,
      );
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      data-testid="designacao-do-caso"
      className={`${CARTAO} px-4 py-4 md:px-6 md:py-5 space-y-3`}
    >
      <h3 className="text-sm uppercase tracking-wide text-slate-900">
        Quem investiga
      </h3>
      <p className="text-sm text-slate-600">
        {opcoes.so_os_candidatos
          ? `Faixa ${opcoes.faixa}: uma pessoa só, entre a Presidência, a diretora médica e o diretor técnico.`
          : `Faixa ${opcoes.faixa}: o app sugere o titular do setor da ocorrência. Confirme ou troque.`}
      </p>
      {opcoes.designacao && (
        <p className="text-sm text-slate-700">{`Investiga hoje: ${nomeDe(opcoes.designacao.investigador_id)}.`}</p>
      )}
      {situacao?.concluida_em && !devolvida && (
        <div className="space-y-2 rounded-xl border border-border px-3 py-3">
          <p className="text-sm text-slate-700">Investigação concluída.</p>
          {situacao.concluida_apos_aviso && (
            <div className="space-y-1">
              <p className="inline-block rounded-lg bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                Concluída depois de aviso
              </p>
              <p className="text-xs text-slate-600">
                O agente achou o retorno insuficiente e quem investiga concluiu assim mesmo:
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {situacao.motivos_do_aviso.map((m) => (
                  <li key={m} className="text-sm text-slate-700">
                    {m}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {situacao.pode_devolver ? (
            <div className="space-y-1">
              <label htmlFor={`motivo-devolucao-${id}`} className="text-xs uppercase tracking-wide text-slate-500">
                Motivo da devolução
              </label>
              <textarea
                id={`motivo-devolucao-${id}`}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={4000}
                rows={2}
                className="block w-full min-h-[44px] rounded-xl border border-border px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={devolver}
                disabled={!motivo.trim() || enviando}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-5 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Devolver a investigação
              </button>
              <p className="text-xs text-slate-500">A Presidência devolve uma vez só.</p>
            </div>
          ) : (
            situacao.devolvida_em && (
              <p className="text-xs text-slate-500">Esta investigação já foi devolvida uma vez.</p>
            )
          )}
        </div>
      )}

      <div className="space-y-1">
        <label
          htmlFor={`citado-${id}`}
          className="text-xs uppercase tracking-wide text-slate-500"
        >
          Quem foi citado
        </label>
        <Select
          id={`citado-${id}`}
          value=""
          onChange={(valor) =>
            valor && setCitados((antes) => [...new Set([...antes, valor])])
          }
          options={[
            { value: "", label: "Marcar uma pessoa citada" },
            ...todos
              .filter((p) => !citados.includes(p.id))
              .map((p) => ({ value: p.id, label: p.nome })),
          ]}
        />
        {citados.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {citados.map((c) => (
              <li
                key={c}
                className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
              >
                {nomeDe(c)}{" "}
                <button
                  type="button"
                  aria-label={`Tirar ${nomeDe(c)} dos citados`}
                  onClick={() =>
                    setCitados((antes) => antes.filter((x) => x !== c))
                  }
                >
                  x
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">
          Quem foi citado e a chefia direta dele não aparecem para investigar.
        </p>
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`investigador-${id}`}
          className="text-xs uppercase tracking-wide text-slate-500"
        >
          Quem investiga
        </label>
        <Select
          id={`investigador-${id}`}
          value={escolhido}
          onChange={setEscolhido}
          options={[
            { value: "", label: "Escolha quem investiga" },
            ...escolhas.map((p) => ({
              value: p.id,
              label:
                p.id === opcoes.sugestao?.id ? `${p.nome} (sugestão)` : p.nome,
            })),
          ]}
        />
        {opcoes.colaborador && (
          <p className="text-xs text-slate-500">{`${opcoes.colaborador.nome}, titular do setor, colabora sem concluir.`}</p>
        )}
      </div>

      {travada && (
        <p
          role="status"
          className="text-sm text-amber-800"
        >{`Complete antes de designar: ${opcoes.faltam.join(", ")}.`}</p>
      )}
      {erro && (
        <p role="alert" className="text-sm text-red-700">
          {erro}
        </p>
      )}
      {aviso && (
        <p role="status" className="text-sm text-emerald-700">
          {aviso}
        </p>
      )}

      <button
        type="button"
        onClick={designar}
        disabled={!escolhido || travada || enviando}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm text-white hover:bg-primary/90 disabled:opacity-50"
      >
        Designar
      </button>
      {opcoes.designacao && opcoes.designacao.faixa !== "A" && (
        <button
          type="button"
          onClick={pedirAsSecoes}
          disabled={enviando}
          className="ml-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-5 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Pedir as seções 5 a 10
        </button>
      )}
    </section>
  );
}
