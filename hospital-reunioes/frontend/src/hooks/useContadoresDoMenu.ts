"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";

/** O que espera a pessoa em cada área do menu (`GET /api/inicio/contadores-do-menu`). */
export interface ContadoresDoMenu {
  pendencias_atrasadas: number;
  rotinas: number;
  pops: number;
  ouvidoria: number;
  nsp: number;
}

/** A última contagem e de quem ela é: a troca de conta não recarrega a aba. */
let ultima: { deQuem: string; caminho: string; contadores: ContadoresDoMenu } | null = null;

/** Joga fora a contagem guardada. Existe para os testes começarem limpos. */
export function esquecerContadoresDoMenu(): void {
  ultima = null;
}

/**
 * Os contadores do menu do visual novo (issue #2462). Buscados uma vez por
 * navegação, pela casca, e distribuídos ao menu, à gaveta e ao título da
 * aba: cada um perguntando por conta seriam três idas pela mesma resposta. A
 * contagem fica no módulo, e não no componente, para a troca de layout entre
 * seções (que remonta a casca) não perguntar de novo pela mesma tela.
 *
 * Desligado (a chave do visual novo fora), não pergunta nada. Falha de
 * leitura deixa o menu sem contador: zero não aparece, e um número velho
 * seria pior que nenhum.
 */
export function useContadoresDoMenu(ligado: boolean): ContadoresDoMenu | null {
  const { participante } = useCurrentParticipante();
  const pathname = usePathname();
  const dono = participante?.id ?? "";
  const [contadores, setContadores] = useState<ContadoresDoMenu | null>(() =>
    ultima && ultima.deQuem === dono ? ultima.contadores : null,
  );

  useEffect(() => {
    if (!ligado || !dono) {
      setContadores(null);
      return;
    }
    if (ultima && ultima.deQuem === dono && ultima.caminho === pathname) {
      setContadores(ultima.contadores);
      return;
    }
    let cancelado = false;
    (async () => {
      try {
        const {
          data: { session },
        } = await createClient().auth.getSession();
        const token = session?.access_token;
        if (!token) return;
        const res = await fetch("/api/inicio/contadores-do-menu", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelado) return;
        if (!res.ok) {
          setContadores(null);
          return;
        }
        const corpo = (await res.json()) as ContadoresDoMenu;
        if (cancelado) return;
        ultima = { deQuem: dono, caminho: pathname, contadores: corpo };
        setContadores(corpo);
      } catch {
        if (!cancelado) setContadores(null);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [ligado, dono, pathname]);

  return ligado ? contadores : null;
}
