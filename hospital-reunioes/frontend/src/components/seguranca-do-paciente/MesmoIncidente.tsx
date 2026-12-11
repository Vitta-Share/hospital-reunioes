"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";
import { rotuloDoTurno } from "@/lib/seguranca-do-paciente/notificacao";
import { formatarData } from "./NotificacoesDoNucleo";

export interface ReferenciaDoCaso {
  id: string;
  protocolo: string;
}

export interface RelatoDoIncidente extends ReferenciaDoCaso {
  relato: string | null;
  setor: string | null;
  data_ocorrencia: string | null;
  turno: string | null;
}

interface Parecida extends ReferenciaDoCaso {
  setor: string | null;
  data_ocorrencia: string | null;
  turno: string | null;
  criterios: string[];
}

const CRITERIO: Record<string, string> = {
  setor: "setor",
  data: "data",
  plantao: "plantão",
  paciente: "paciente",
  tipo: "tipo",
};

const BOTAO =
  "rounded-lg border border-border px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50";

const linkDoCaso = (id: string) =>
  `/seguranca-do-paciente/notificacoes/${encodeURIComponent(id)}`;

function ondeEQuando(item: {
  setor: string | null;
  data_ocorrencia: string | null;
  turno: string | null;
}) {
  const turno = rotuloDoTurno(item.turno);
  return [
    item.setor ?? "Setor não informado",
    formatarData(item.data_ocorrencia),
    turno?.toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * O mesmo incidente no caso aberto (issue #2534): o link para o caso
 * principal, os relatos dos vinculados e, para a Presidência, as notificações
 * parecidas com os botões de vincular. Quem decide o que cada um vê é o
 * servidor (`pode_vincular`).
 */
export function MesmoIncidente({
  casoId,
  principal,
  relatos,
  podeVincular,
  aoMudar,
}: {
  casoId: string;
  principal: ReferenciaDoCaso | null;
  relatos: RelatoDoIncidente[];
  podeVincular: boolean;
  aoMudar: () => void;
}) {
  const [parecidas, setParecidas] = useState<Parecida[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const buscaAsParecidas = podeVincular && !principal;

  useEffect(() => {
    if (!buscaAsParecidas) return;
    let vivo = true;
    chamarNsp<{ parecidas: Parecida[] }>(
      `/api/nsp/notificacoes/${encodeURIComponent(casoId)}/parecidas`,
    )
      .then((corpo) => vivo && setParecidas(corpo.parecidas))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [casoId, buscaAsParecidas]);

  async function gravar(
    caminho: string,
    opcoes: { method: string; body?: unknown },
    juntada?: string,
  ) {
    setGravando(true);
    setErro(null);
    try {
      await chamarNsp(caminho, opcoes);
      // O CasoDoNucleo não remonta este bloco: a parecida que virou relato
      // sai da lista aqui, senão o segundo clique volta 409.
      if (juntada)
        setParecidas(
          (atuais) => atuais?.filter((p) => p.id !== juntada) ?? null,
        );
      aoMudar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setGravando(false);
    }
  }

  const vincular = (vinculado: string, casoPrincipal: string) =>
    gravar(
      `/api/nsp/notificacoes/${encodeURIComponent(vinculado)}/vinculo`,
      { method: "PUT", body: { caso_principal_id: casoPrincipal } },
      vinculado === casoId ? undefined : vinculado,
    );

  return (
    <div data-testid="mesmo-incidente" className="space-y-3">
      {principal && (
        <section className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900 space-y-1">
          <p>
            {"Este relato é do mesmo incidente do caso principal "}
            <Link
              href={linkDoCaso(principal.id)}
              className="underline tabular-nums"
            >
              {principal.protocolo}
            </Link>
            {
              ". A investigação, a notificação externa e a contagem ficam no caso principal."
            }
          </p>
          {podeVincular && (
            <button
              type="button"
              className={BOTAO}
              disabled={gravando}
              onClick={() =>
                gravar(
                  `/api/nsp/notificacoes/${encodeURIComponent(casoId)}/vinculo`,
                  { method: "DELETE" },
                )
              }
            >
              Desvincular
            </button>
          )}
        </section>
      )}

      {relatos.length > 0 && (
        <section data-testid="relatos-do-incidente" className="space-y-2">
          <h3 className="text-xs uppercase tracking-wide text-slate-500">
            Relatos do mesmo incidente
          </h3>
          <ul className="space-y-2">
            {relatos.map((relato) => (
              <li
                key={relato.id}
                className="rounded-lg border border-border px-3 py-2 text-sm space-y-1"
              >
                <p className="text-xs text-slate-500">
                  <Link
                    href={linkDoCaso(relato.id)}
                    className="text-slate-700 underline tabular-nums"
                  >
                    {relato.protocolo}
                  </Link>
                  {`, ${ondeEQuando(relato)}`}
                </p>
                <p className="whitespace-pre-wrap break-words text-slate-800">
                  {relato.relato}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {buscaAsParecidas && parecidas && parecidas.length > 0 && (
        <section data-testid="notificacoes-parecidas" className="space-y-2">
          <h3 className="text-xs uppercase tracking-wide text-slate-500">
            Notificações parecidas
          </h3>
          <p className="text-xs text-slate-500">
            O app só aponta. Confira o caso e junte só o que for o mesmo
            incidente.
          </p>
          <ul className="space-y-2">
            {parecidas.map((parecida) => (
              <li
                key={parecida.id}
                className="rounded-lg border border-border px-3 py-2 text-sm space-y-1"
              >
                <p>
                  <Link
                    href={linkDoCaso(parecida.id)}
                    className="underline tabular-nums"
                  >
                    {parecida.protocolo}
                  </Link>
                  <span className="text-slate-600">{`, ${ondeEQuando(parecida)}`}</span>
                </p>
                <p className="text-xs text-slate-500">
                  {`Bate em: ${parecida.criterios.map((c) => CRITERIO[c] ?? c).join(", ")}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={BOTAO}
                    disabled={gravando}
                    onClick={() => vincular(parecida.id, casoId)}
                  >
                    Juntar a este caso
                  </button>
                  {relatos.length === 0 && (
                    <button
                      type="button"
                      className={BOTAO}
                      disabled={gravando}
                      onClick={() => vincular(casoId, parecida.id)}
                    >
                      Usar como principal
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {erro && (
        <p role="alert" className="text-sm text-red-700">
          {erro}
        </p>
      )}
    </div>
  );
}
