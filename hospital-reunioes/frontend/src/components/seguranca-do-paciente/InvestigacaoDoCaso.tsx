"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

interface Investigacao {
  protocolo: string;
  relato: string;
  setor: string | null;
  data_ocorrencia: string | null;
  papel: "investigador" | "colaborador";
  pode_concluir: boolean;
  faixa_da_designacao: string;
  paciente?: {
    nome: string | null;
    leito: string | null;
    atendimento: string | null;
    envolveu: boolean | null;
  };
}

/**
 * A investigação, para quem foi designado ou colabora (issue #2536). Abre só
 * com login: o e-mail traz apenas o link, e o servidor recusa quem a
 * designação não aponta. O roteiro e a conclusão chegam na fatia seguinte.
 */
export function InvestigacaoDoCaso({ id }: { id: string }) {
  const [caso, setCaso] = useState<Investigacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    chamarNsp<Investigacao>(`/api/nsp/investigacoes/${encodeURIComponent(id)}`)
      .then((corpo) => vivo && setCaso(corpo))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [id]);

  if (erro) {
    return (
      <div
        role="alert"
        className={`${CARTAO} flex gap-2 items-start px-4 py-4`}
      >
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (caso === null) {
    return (
      <Loader2
        className="w-5 h-5 animate-spin text-slate-400"
        aria-label="Carregando"
      />
    );
  }

  const paciente = caso.paciente;
  const dadosDoPaciente = [
    paciente?.nome,
    paciente?.leito,
    paciente?.atendimento,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <article className={`${CARTAO} px-4 py-4 md:px-6 md:py-5 space-y-4`}>
      <header className="space-y-1">
        <h2 className="text-lg text-slate-900 tabular-nums">
          {caso.protocolo}
        </h2>
        <p className="text-sm text-slate-600">
          {`Faixa ${caso.faixa_da_designacao}. ${caso.setor ?? "Setor não informado"}.`}
        </p>
        <p className="text-sm text-slate-700">
          {caso.pode_concluir
            ? "Você investiga este caso."
            : "Você colabora nesta investigação. Quem conclui é quem foi designado."}
        </p>
      </header>
      <section className="space-y-1">
        <h3 className="text-xs uppercase tracking-wide text-slate-500">
          O que aconteceu
        </h3>
        <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">
          {caso.relato}
        </p>
      </section>
      {paciente && (
        <section className="space-y-1">
          <h3 className="text-xs uppercase tracking-wide text-slate-500">
            Paciente
          </h3>
          <p className="text-sm text-slate-800">
            {paciente.envolveu === false
              ? "Não envolveu paciente."
              : dadosDoPaciente || "Sem nome, leito ou atendimento."}
          </p>
        </section>
      )}
    </article>
  );
}
