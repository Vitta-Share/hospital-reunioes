"use client";

/**
 * O Encaminhar ao Canal de Conduta no Dossiê (issue #1849, ADR 0097 decisão
 * 14; issue #2371, ADR 0125, decisões 1, 4, 7 e 10).
 *
 * Manifestação de paciente sobre conduta grave de um profissional continua na
 * Ouvidoria. O botão abre um caso no Canal com o relato integral e os Dados
 * mínimos, e pede uma confirmação antes. Faltando dado, ou com a pergunta de
 * contato, abre a janela COMPLETAR PARA ENCAMINHAR. O nome e o contato de quem
 * manifestou só vão com o aceite. Depois de encaminhado, o bloco mostra o selo
 * e o botão some: nada do caso do Canal volta para o ouvidor.
 */

import { useState } from "react";
import { AlertCircle, Loader2, Scale } from "lucide-react";
import { conferirEncaminhamento, type CampoQueFalta, type DadosMinimos } from "@/lib/ouvidoria/dados-minimos";
import { CompletarParaEncaminhar } from "./CompletarParaEncaminhar";

const FALHA = "Não foi possível encaminhar o caso ao Canal de Conduta agora. Tente novamente.";
export const SELO_DO_CANAL = "Encaminhado ao Canal de Conduta";

export interface CamposDoCanalDeConduta {
  /** Quando o ouvidor sinalizou o caso ao Canal (migration 202). */
  conduta_sinalizada_em?: string | null;
}

interface BlocoDoCanalDeCondutaProps {
  caso: CamposDoCanalDeConduta & { id: string };
  token: string | null;
  /** A sinalização deu certo e o Dossiê na tela ficou velho. */
  onSinalizado: () => void;
}

export function BlocoDoCanalDeConduta({ caso, token, onSinalizado }: BlocoDoCanalDeCondutaProps) {
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [janela, setJanela] = useState<{ faltando: CampoQueFalta[]; perguntaContato: boolean } | null>(null);

  /** A conferência dos Dados mínimos do Canal vem antes do envio (ADR 0125, decisão 4). */
  async function confirmar() {
    if (!token) return;
    setEnviando(true);
    setErro(null);
    const conferido = await conferirEncaminhamento(caso.id, token, { destinos: ["canal"] });
    setEnviando(false);
    if (conferido && (conferido.faltando.length > 0 || conferido.perguntaContato)) {
      setJanela(conferido);
      return;
    }
    await sinalizar(null, false);
  }

  async function sinalizar(dadosMinimos: DadosMinimos | null, aceiteContato: boolean) {
    if (!token) return;
    setEnviando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/ouvidoria/manifestacoes/${caso.id}/canal-de-conduta`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(dadosMinimos ? { dados_minimos: dadosMinimos } : {}),
          aceite_contato: aceiteContato,
        }),
      });
      if (res.ok) {
        setConfirmando(false);
        setJanela(null);
        onSinalizado();
        return;
      }
      const corpo = await res.json().catch(() => ({}));
      setErro(typeof corpo.detail === "string" ? corpo.detail : FALHA);
    } catch {
      setErro(FALHA);
    } finally {
      setEnviando(false);
    }
  }

  if (caso.conduta_sinalizada_em) {
    return (
      <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-sm">
        <Scale className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p data-testid="sinalizado-ao-canal" className="font-semibold">
            {SELO_DO_CANAL}
          </p>
          <p className="text-xs mt-0.5 text-slate-600">
            O Comitê de Conduta recebeu o caso. A manifestação segue aberta na Ouvidoria.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {!confirmando ? (
          <button
            type="button"
            onClick={() => {
              setErro(null);
              setConfirmando(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-colors"
          >
            <Scale className="w-3.5 h-3.5" />
            Encaminhar ao Canal de Conduta
          </button>
        ) : (
          <div className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-2">
            <p>
              Abre um caso no Canal de Conduta com o relato integral, o profissional citado, a data, o
              setor e o fato. O nome e o contato de quem manifestou só vão se a pessoa aceitar ser
              procurada pelo Comitê. O Comitê apura a conduta do profissional, e a manifestação
              continua aberta aqui. Você não vê o caso do Canal depois.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void confirmar()}
                disabled={enviando || Boolean(janela)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide bg-marca text-white hover:opacity-90 disabled:opacity-60 transition-colors"
              >
                {enviando && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                Confirmar encaminhamento
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmando(false);
                  setJanela(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium uppercase tracking-wide text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {janela && (
        <CompletarParaEncaminhar
          faltando={janela.faltando}
          destinos={["canal"]}
          perguntaContato={janela.perguntaContato}
          enviando={enviando}
          onEncaminhar={(dados, aceite) => void sinalizar(dados, aceite)}
          onCancelar={() => setJanela(null)}
        />
      )}

      {erro && (
        <div
          role="alert"
          className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{erro}</span>
        </div>
      )}
    </div>
  );
}

export default BlocoDoCanalDeConduta;
