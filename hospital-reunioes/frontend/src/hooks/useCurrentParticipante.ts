"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  AccessProfile,
  PapelOuvidoria,
  PerfilContasMedicas,
  PerfilOuvidoria,
  PerfilPop,
} from "@/types";

export interface CurrentParticipante {
  id: string;
  nome_completo: string;
  email: string;
  cargo?: string | null;
  area?: string | null;
  setor?: string | null;
  role?: string | null;
  ativo?: boolean;
  is_externo?: boolean;
  is_super_admin?: boolean;
  // NULL = sem papel no contexto Reuniões (ADR 0007).
  access_profile?: AccessProfile | null;
  // Eixo de permissão do contexto POPs, ortogonal ao access_profile.
  perfil_pop?: PerfilPop | null;
  // Eixo de permissão do contexto Ouvidoria: quem lê o Dossiê (ADR 0034).
  perfil_ouvidoria?: PerfilOuvidoria | null;
  // Eixo de permissão do contexto Contas médicas (ADR 0070).
  perfil_contas_medicas?: PerfilContasMedicas | null;
  // O que a pessoa alcança em Segurança do Paciente (ADR 0095), calculado no
  // servidor pela Participação vigente, pelo Acesso pleno e pelo cargo.
  recursos_nsp?: string[];
  // O papel na Ouvidoria (ADR 0099): decide o item do menu e a rota. Nulo
  // quando o servidor não conseguiu ler o cadastro de responsáveis.
  papel_ouvidoria?: PapelOuvidoria | null;
  // A tela Membros do Comitê de Conduta (issues #1822 e #2318): quem está no
  // Comitê hoje ou é da diretoria executiva. Calculado no servidor.
  ve_membros_do_comite?: boolean;
  // A Minha equipe (issue #2610, ADR 0126): quem lidera Setor com a visão
  // liberada. Calculado no servidor; a rota decide de novo.
  ve_minha_equipe?: boolean;
  // O perfil nominal do Canal de Conduta (ADR 0097, decisão 3; issue #1835):
  // o Presidente e a diretoria executiva leem a Recomendação do Comitê, e a
  // diretoria executiva nomeia os membros (issue #2318).
  perfil_conduta?: "presidente" | "diretoria_executiva" | null;
  // A tela Setor das pessoas do DP/RH (issue #2612). Calculado no servidor.
  preenche_setores?: boolean;
}

interface State {
  participante: CurrentParticipante | null;
  loading: boolean;
  error: string | null;
}

// Cache por sessao do browser, evita re-fetch em cada navegacao SPA.
// A promise e deduplicada para que multiplos consumidores renderizados no
// mesmo tick compartilhem uma unica requisicao. cachedSessionEmail guarda
// o email do user pra detectar mismatch após logout+login na mesma aba.
let cachedPromise: Promise<CurrentParticipante | null> | null = null;
let cachedValue: CurrentParticipante | null = null;
let cachedSessionEmail: string | null = null;

async function fetchMe(): Promise<CurrentParticipante | null> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) return null;

  const res = await fetch("/api/participantes/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    // 401/404 -> tratamos como "nao ha participante" e deixamos a UI decidir.
    return null;
  }
  const data = (await res.json()) as CurrentParticipante;
  cachedValue = data;
  cachedSessionEmail = session?.user?.email ?? null;
  return data;
}

async function getCurrentSessionEmail(): Promise<string | null> {
  try {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.user?.email ?? null;
  } catch {
    return null;
  }
}

/**
 * Hook que retorna o participante logado (GET /api/participantes/me).
 *
 * Fonte unica de verdade para is_super_admin, role, setor do usuario atual.
 * Evita dependencia de user_metadata do JWT (que pode ficar stale apos
 * promote/demote via painel /admin).
 *
 * A primeira chamada faz fetch; chamadas subsequentes na mesma sessao
 * reaproveitam o valor cacheado. Chame `invalidateCurrentParticipante()`
 * se precisar forcar refresh (ex: apos self-service que muda flags).
 */
export function useCurrentParticipante(): State {
  const [state, setState] = useState<State>({
    participante: cachedValue,
    loading: cachedValue === null,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      // Detecta logout+login na mesma aba: se a session atual aponta pra um
      // email diferente do cacheado, invalida o cache pra forçar refetch.
      const currentEmail = await getCurrentSessionEmail();
      if (
        cachedValue &&
        currentEmail &&
        cachedSessionEmail &&
        cachedSessionEmail !== currentEmail
      ) {
        cachedValue = null;
        cachedPromise = null;
        cachedSessionEmail = null;
      }

      if (cachedValue) {
        if (!cancelled) {
          setState({ participante: cachedValue, loading: false, error: null });
        }
        return;
      }

      if (!cachedPromise) {
        cachedPromise = fetchMe().catch((err) => {
          cachedPromise = null;
          throw err;
        });
      }

      try {
        const p = await cachedPromise;
        if (cancelled) return;
        setState({ participante: p, loading: false, error: null });
      } catch (err: unknown) {
        if (cancelled) return;
        setState({
          participante: null,
          loading: false,
          error: err instanceof Error ? err.message : "Erro ao buscar participante",
        });
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

/**
 * Limpa o cache do participante logado. Use apos acoes que mudam o
 * proprio participante (ex: auto-promote via /admin/super-admins).
 */
export function invalidateCurrentParticipante(): void {
  cachedPromise = null;
  cachedValue = null;
  cachedSessionEmail = null;
}
