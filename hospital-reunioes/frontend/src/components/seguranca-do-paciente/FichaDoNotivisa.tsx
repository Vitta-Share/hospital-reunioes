"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Check, Copy, Loader2 } from "lucide-react";

import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import type { CampoDaFicha, FichaDoNotivisa as Ficha } from "@/lib/seguranca-do-paciente/notivisa";
import { formatarDataHora } from "@/lib/seguranca-do-paciente/prazos";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <button
      type="button"
      onClick={copiar}
      aria-label={`Copiar ${rotulo}`}
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
    >
      {copiado ? <Check className="w-4 h-4 text-emerald-600" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
      {copiado ? "Copiado" : "Copiar"}
    </button>
  );
}

function CampoDaFichaNaTela({ campo }: { campo: CampoDaFicha }) {
  const mostraRotulo = campo.rotulo !== campo.pergunta;
  return (
    <li className="py-3 space-y-1.5">
      {campo.grupo && <p className="text-xs uppercase tracking-wide text-slate-500">{campo.grupo}</p>}
      {mostraRotulo && <p className="text-sm text-slate-900">{campo.rotulo}</p>}
      <p className={mostraRotulo ? "text-sm text-slate-600" : "text-sm text-slate-900"}>
        {campo.pergunta}
        {campo.obrigatorio && <span aria-label="obrigatório"> (*)</span>}
      </p>
      {campo.resposta ? (
        <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
          <p className="min-w-0 whitespace-pre-wrap text-sm text-slate-900">{campo.resposta}</p>
          <BotaoCopiar texto={campo.resposta} rotulo={campo.pergunta} />
        </div>
      ) : campo.quem_traz ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Falta. Quem traz: <span className="uppercase tracking-wide">{campo.quem_traz}</span>
        </p>
      ) : (
        <p className="text-sm text-slate-400">Sem resposta.</p>
      )}
    </li>
  );
}

/**
 * A Ficha do Notivisa de um caso (issue #2535): as seções do formulário do
 * Núcleo, na ordem e com as palavras do Notivisa, a resposta de cada pergunta
 * com o botão Copiar e, na pergunta obrigatória sem resposta, quem deve
 * trazê-la. No fim, o número do Notivisa, que tira o caso da fila.
 */
export function FichaDoNotivisa({ id }: { id: string }) {
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [numero, setNumero] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroDoNumero, setErroDoNumero] = useState<string | null>(null);
  const [gravado, setGravado] = useState<string | null>(null);
  const [complementoEnviado, setComplementoEnviado] = useState(false);

  useEffect(() => {
    let vivo = true;
    chamarNsp<Ficha>(`/api/nsp/notivisa/${id}`)
      .then((corpo) => vivo && setFicha(corpo))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [id]);

  async function gravar(evento: FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setErroDoNumero(null);
    try {
      const corpo = await chamarNsp<{ numero_notivisa: string }>(`/api/nsp/notivisa/${id}/numero`, {
        method: "POST",
        body: { numero },
      });
      setGravado(corpo.numero_notivisa);
    } catch (e) {
      setErroDoNumero((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function marcarComplemento() {
    setEnviando(true);
    setErroDoNumero(null);
    try {
      await chamarNsp(`/api/nsp/notivisa/${id}/complemento`, { method: "POST" });
      setComplementoEnviado(true);
    } catch (e) {
      setErroDoNumero((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (erro) {
    return (
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (ficha === null) {
    return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  }

  const jaNotificado = gravado ?? ficha.caso.numero_notivisa;

  return (
    <div className="space-y-4">
      <div className={`${CARTAO} px-4 py-3`}>
        <p className="text-base text-slate-900 tabular-nums">{ficha.caso.protocolo}</p>
        <p className="text-sm text-slate-500">
          Prazo legal: <span className="tabular-nums">{formatarDataHora(ficha.caso.prazo_legal)}</span>
        </p>
      </div>

      {ficha.secoes.map((secao) => (
        <section key={secao.numero} aria-label={`${secao.numero}. ${secao.titulo}`} className={`${CARTAO} px-4 py-3`}>
          <h2 className="text-base text-slate-900">
            {secao.numero}. {secao.titulo}
          </h2>
          <ul className="divide-y divide-border">
            {secao.campos.map((campo) => (
              <CampoDaFichaNaTela key={`${campo.grupo ?? ""}${campo.rotulo}${campo.pergunta}`} campo={campo} />
            ))}
          </ul>
        </section>
      ))}

      <div className={`${CARTAO} px-4 py-4 space-y-3`}>
        <h2 className="text-base text-slate-900">Número do Notivisa</h2>
        {jaNotificado && ficha.caso.complemento_pendente ? (
          complementoEnviado ? (
            <p role="status" className="text-sm text-emerald-700">
              Seções 5 a 10 enviadas. O caso saiu da fila.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-700">
                A investigação terminou. Complete as seções 5 a 10 na notificação {jaNotificado} do Notivisa e marque aqui.
              </p>
              {erroDoNumero && (
                <p role="alert" className="text-sm text-red-700">
                  {erroDoNumero}
                </p>
              )}
              <button
                type="button"
                onClick={marcarComplemento}
                disabled={enviando}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm text-white hover:bg-primary/90 disabled:opacity-50"
              >
                {enviando && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                Seções 5 a 10 enviadas
              </button>
            </div>
          )
        ) : jaNotificado ? (
          <p role="status" className="text-sm text-emerald-700">
            Notificação registrada com o número {jaNotificado}. O caso saiu da fila.
          </p>
        ) : (
          <form onSubmit={gravar} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm text-slate-700">Cole o número que o Notivisa deu à notificação.</span>
              <input
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                maxLength={40}
                className="block w-full min-h-[44px] rounded-xl border border-border px-3 py-2 text-sm"
              />
            </label>
            {erroDoNumero && (
              <p role="alert" className="text-sm text-red-700">
                {erroDoNumero}
              </p>
            )}
            <button
              type="submit"
              disabled={!numero.trim() || enviando}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {enviando && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
              Gravar o número
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
