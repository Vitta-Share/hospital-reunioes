import type { MouseEvent } from "react";

import { createClient } from "@/lib/supabase/client";

export async function tokenDeAcesso(): Promise<string | null> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  return session?.access_token ?? null;
}

export async function cabecalhoDeAcesso(): Promise<Record<string, string>> {
  const token = await tokenDeAcesso();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** O clique comum abre o pop-up; o clique com Ctrl, Cmd, Shift ou Alt e o do
 * botão do meio seguem o link, para abrir o quadro em outra aba. */
export function eCliqueComum(evento: MouseEvent): boolean {
  return evento.button === 0 && !evento.ctrlKey && !evento.metaKey && !evento.shiftKey && !evento.altKey;
}
