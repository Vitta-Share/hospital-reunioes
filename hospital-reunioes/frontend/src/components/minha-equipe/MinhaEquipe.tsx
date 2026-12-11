"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

interface PessoaDaEquipe {
  id: string;
  nome_completo: string;
  cargo: string | null;
}

interface SetorDaEquipe {
  id: string;
  nome: string;
  responde_a_id: string | null;
  lideres: PessoaDaEquipe[];
  pessoas: PessoaDaEquipe[];
}

const ROTA = "/api/minha-equipe";
const ERRO_PADRAO = "Não foi possível carregar a sua equipe. Tente de novo.";

async function carregarEquipe(): Promise<SetorDaEquipe[]> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  const res = await fetch(ROTA, { headers: { Authorization: `Bearer ${session?.access_token ?? ""}` } });
  if (!res.ok) {
    const corpo = await res.json().catch(() => null);
    throw new Error(typeof corpo?.detail === "string" ? corpo.detail : ERRO_PADRAO);
  }
  return ((await res.json()) as { setores: SetorDaEquipe[] }).setores;
}

/** Quantos Setores acima de cada um, dentro da própria Equipe. */
function niveis(setores: SetorDaEquipe[]): Map<string, number> {
  const pai = new Map(setores.map((s) => [s.id, s.responde_a_id]));
  const nivel = new Map<string, number>();
  for (const setor of setores) {
    let n = 0;
    let atual = setor.responde_a_id;
    const vistos = new Set<string>();
    while (atual && pai.has(atual) && !vistos.has(atual)) {
      vistos.add(atual);
      n += 1;
      atual = pai.get(atual) ?? null;
    }
    nivel.set(setor.id, n);
  }
  return nivel;
}

function ListaDePessoas({ titulo, pessoas, vazio }: { titulo: string; pessoas: PessoaDaEquipe[]; vazio: string }) {
  return (
    <div>
      <h3 className="text-xs uppercase tracking-wide text-text-secondary mb-1">{titulo}</h3>
      {pessoas.length === 0 ? (
        <p className="text-sm text-text-secondary">{vazio}</p>
      ) : (
        <ul className="divide-y divide-border">
          {pessoas.map((p) => (
            <li key={p.id} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
              <span className="text-text">{p.nome_completo}</span>
              {p.cargo && <span className="text-text-secondary text-right">{p.cargo}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * A Minha equipe (issue #2610, ADR 0126, decisão 12): os Setores abaixo do
 * Líder, de cima para baixo, cada um com quem o lidera e as pessoas lotadas,
 * com nome e cargo. Só leitura. O servidor decide quem vê e o quê.
 */
export function MinhaEquipe() {
  const [setores, setSetores] = useState<SetorDaEquipe[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    carregarEquipe()
      .then(setSetores)
      .catch((e) => setErro(e instanceof Error ? e.message : ERRO_PADRAO));
  }, []);

  if (erro) {
    return (
      <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
        <span>{erro}</span>
      </div>
    );
  }
  if (setores === null) {
    return (
      <div className="flex items-center gap-2 text-sm text-text-secondary">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
        Carregando a sua equipe
      </div>
    );
  }

  const nivel = niveis(setores);
  return (
    <div className="space-y-3">
      {setores.map((setor) => {
        const n = nivel.get(setor.id) ?? 0;
        const idDoTitulo = `setor-${setor.id}`;
        return (
          <section
            key={setor.id}
            aria-labelledby={idDoTitulo}
            data-nivel={n}
            style={{ marginLeft: `${n * 1.5}rem` }}
            className="bg-white rounded-2xl border border-border shadow-premium p-4 space-y-3"
          >
            <h2 id={idDoTitulo} className="text-base text-text">
              {setor.nome}
            </h2>
            <ListaDePessoas
              titulo="Quem lidera"
              pessoas={setor.lideres}
              vazio="Este Setor ainda não tem Líder."
            />
            <ListaDePessoas titulo="Pessoas" pessoas={setor.pessoas} vazio="Ninguém lotado neste Setor." />
          </section>
        );
      })}
    </div>
  );
}
