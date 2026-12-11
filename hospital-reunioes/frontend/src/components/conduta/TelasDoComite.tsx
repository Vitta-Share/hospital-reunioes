"use client";

import { createContext, useContext, type ReactNode } from "react";

import { TELAS_PADRAO, type TelasQueAbre } from "@/lib/conduta/modulo";

/**
 * As telas do Comitê que a pessoa abre (issue #2410), perguntadas no servidor
 * pelo layout (`telasDoComite`) e passadas às abas e aos atalhos do visual
 * novo. Sem o layout (num teste, por exemplo), valem só as telas do portão
 * dos casos.
 */
const Contexto = createContext<TelasQueAbre>(TELAS_PADRAO);

export function TelasDoComiteProvider({ telas, children }: { telas: TelasQueAbre; children: ReactNode }) {
  return <Contexto.Provider value={telas}>{children}</Contexto.Provider>;
}

export function useTelasDoComite(): TelasQueAbre {
  return useContext(Contexto);
}
