"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import { formatarData, StatusDaNotificacaoExterna, type EncaminhamentoExterno } from "./NotificacoesDoNucleo";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

interface Encaminhamento extends EncaminhamentoExterno {
  protocolo: string | null;
  setor: string;
  prazo_em: string | null;
}

/**
 * O ok da notificação externa (issue #2533): quem responde pelo setor (ou a
 * Presidência, na transfusão) informa o número da notificação no sistema de
 * destino. O servidor decide quem pode; a tela mostra a recusa como veio.
 */
export function OkDaNotificacaoExterna({ id }: { id: string }) {
  const [encaminhamento, setEncaminhamento] = useState<Encaminhamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [numero, setNumero] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vivo = true;
    chamarNsp<Encaminhamento>(`/api/nsp/notificacao-externa/${id}`)
      .then((corpo) => vivo && setEncaminhamento(corpo))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [id]);

  async function darOOk(evento: React.FormEvent) {
    evento.preventDefault();
    if (!encaminhamento) return;
    setEnviando(true);
    setErro(null);
    try {
      const novo = await chamarNsp<EncaminhamentoExterno>(`/api/nsp/notificacao-externa/${id}/ok`, {
        method: "POST",
        body: { numero },
      });
      setEncaminhamento({ ...encaminhamento, ...novo });
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (!encaminhamento) {
    if (erro) {
      return (
        <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
          <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
          <p className="text-sm text-red-700">{erro}</p>
        </div>
      );
    }
    return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  }

  return (
    <article aria-label={encaminhamento.protocolo ?? "Encaminhamento"} className={`${CARTAO} px-4 py-4 space-y-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base text-slate-900 tabular-nums">{encaminhamento.protocolo}</h2>
        <StatusDaNotificacaoExterna externo={encaminhamento} />
      </div>
      <p className="text-sm text-slate-600">
        {`Encaminhada a ${encaminhamento.setor} para notificar no ${encaminhamento.sistema}.`}
        {encaminhamento.prazo_em ? ` Prazo: ${formatarData(encaminhamento.prazo_em)}.` : ""}
      </p>
      {encaminhamento.status === "ok" ? (
        <p className="flex items-center gap-2 text-sm text-slate-900">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden />
          {`Ok registrado com o número ${encaminhamento.numero}.`}
        </p>
      ) : (
        <form onSubmit={darOOk} className="space-y-2">
          <label htmlFor="numero-no-destino" className="block text-sm text-slate-900">
            {`Número da notificação no ${encaminhamento.sistema}`}
          </label>
          <input
            id="numero-no-destino"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            maxLength={60}
            className="w-full min-h-[44px] rounded-xl border border-border px-3 py-2 text-sm"
          />
          {erro && (
            <p role="alert" className="text-sm text-red-700">
              {erro}
            </p>
          )}
          <button
            type="submit"
            disabled={enviando || !numero.trim()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm text-white hover:bg-primary/90 disabled:opacity-50"
          >
            Dar o ok
          </button>
        </form>
      )}
    </article>
  );
}
