"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { Busca } from "@/components/ui/Busca";
import { Select } from "@/components/ui/Select";

/*
 * O DP/RH preenche o Setor das pessoas (issue #2612, ADR 0126, decisão 9): o
 * nome, o cargo e o Setor de cada pessoa ativa, e só o Setor se troca. A tela
 * não mostra o Organograma; quem decide quem passa é o servidor.
 */

interface Pessoa {
  id: string;
  nome_completo: string | null;
  cargo: string | null;
  setor: string | null;
  setor_id: string | null;
}

interface Setor {
  id: string;
  nome: string;
}

const SEM_SETOR = "";

function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export default function SetorDasPessoasPage() {
  const { token, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [setores, setSetores] = useState<Setor[]>([]);
  const [estado, setEstado] = useState<"carregando" | "pronto" | "sem-acesso" | "erro">("carregando");
  const [busca, setBusca] = useState("");

  const carregar = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/cadastro/setores", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 403) {
        setEstado("sem-acesso");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const corpo = await res.json();
      setPessoas(corpo.pessoas);
      setSetores(corpo.setores);
      setEstado("pronto");
    } catch {
      setEstado("erro");
    }
  }, [token]);

  useEffect(() => {
    if (!authLoading && token) carregar();
  }, [authLoading, token, carregar]);

  async function trocar(pessoa: Pessoa, setorId: string) {
    if (!token) return;
    const res = await fetch(`/api/cadastro/setores/${pessoa.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ setor_id: setorId || null }),
    });
    if (!res.ok) {
      toast("Não deu para trocar o Setor. Tente de novo.", "error");
      return;
    }
    const gravada: Pessoa = await res.json();
    setPessoas((atuais) => atuais.map((p) => (p.id === gravada.id ? { ...p, ...gravada } : p)));
    toast(`Setor de ${pessoa.nome_completo ?? "a pessoa"} atualizado`, "success");
  }

  const visiveis = useMemo(() => {
    const termo = semAcento(busca.trim());
    if (!termo) return pessoas;
    return pessoas.filter((p) =>
      semAcento(`${p.nome_completo ?? ""} ${p.cargo ?? ""} ${p.setor ?? ""}`).includes(termo),
    );
  }, [pessoas, busca]);

  const opcoes = useMemo(
    () => [{ value: SEM_SETOR, label: "Sem Setor" }, ...setores.map((s) => ({ value: s.id, label: s.nome }))],
    [setores],
  );

  return (
    <div className="animate-fade-in-up space-y-6">
      <div>
        <h1 className="text-xl text-text">Setor das pessoas</h1>
        <p className="text-sm text-text-secondary mt-1">
          Escolha o Setor de cada pessoa. A troca vale na hora e fica registrada.
        </p>
      </div>

      {estado === "carregando" && (
        <div className="flex items-center justify-center min-h-[40vh]">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      )}

      {estado === "sem-acesso" && (
        <p className="text-sm text-text-secondary">
          Só quem é do DP/RH preenche o Setor das pessoas. Peça o acesso ao Super Admin.
        </p>
      )}

      {estado === "erro" && (
        <p className="text-sm text-text-secondary">Não deu para carregar as pessoas. Recarregue a página.</p>
      )}

      {estado === "pronto" && (
        <>
          <Busca rotulo="Buscar por nome, cargo ou Setor" valor={busca} aoMudar={setBusca} />
          <div className="bg-white rounded-2xl border border-border shadow-premium overflow-hidden">
            {visiveis.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">Nenhuma pessoa encontrada.</p>
            ) : (
              <ul className="divide-y divide-slate-50">
                {visiveis.map((pessoa) => (
                  <li key={pessoa.id} className="px-6 py-3 flex items-center justify-between gap-4 max-md:flex-col max-md:items-stretch">
                    <div className="min-w-0">
                      <p className="text-sm text-text normal-case">{pessoa.nome_completo}</p>
                      <p className="text-xs text-slate-500">{pessoa.cargo || "Sem cargo"}</p>
                    </div>
                    <div className="w-72 max-md:w-full shrink-0">
                      <Select
                        aria-label={`Setor de ${pessoa.nome_completo ?? pessoa.id}`}
                        options={opcoes}
                        value={pessoa.setor_id ?? SEM_SETOR}
                        onChange={(valor) => trocar(pessoa, valor)}
                        size="sm"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
