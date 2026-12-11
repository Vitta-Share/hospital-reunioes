"use client";

import { Select } from "@/components/ui/Select";
import { OPCOES_DE_LOCAL, OUTRO } from "@/lib/reunioes/local";

// A lista do local e, em Outro, o espaço para escrever (issue #2458). O rótulo
// fica com a tela, no estilo dela.
export function CampoLocal({
  id,
  opcao,
  outro,
  onOpcao,
  onOutro,
}: {
  id: string;
  opcao: string;
  outro: string;
  onOpcao: (v: string) => void;
  onOutro: (v: string) => void;
}) {
  return (
    <>
      <Select id={id} value={opcao} onChange={onOpcao} placeholder="Selecione o local" options={OPCOES_DE_LOCAL} />
      {opcao === OUTRO && (
        <input
          type="text"
          aria-label="Qual local"
          value={outro}
          onChange={(e) => onOutro(e.target.value)}
          maxLength={120}
          placeholder="Escreva o local"
          className="mt-2 w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400 transition-all"
        />
      )}
    </>
  );
}
