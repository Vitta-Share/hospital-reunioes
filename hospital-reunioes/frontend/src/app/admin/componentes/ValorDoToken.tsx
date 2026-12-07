"use client";

import { useEffect, useState } from "react";

/**
 * O valor de um token como o navegador o calculou, lido do CSS carregado. A
 * vitrine não repete número nenhum do `tokens.css`: se o pacote mudar, ela
 * mostra o valor novo sem ninguém mexer aqui.
 */
export function ValorDoToken({ token }: { token: string }) {
  const [valor, setValor] = useState("");

  useEffect(() => {
    setValor(getComputedStyle(document.documentElement).getPropertyValue(token).trim());
  }, [token]);

  return (
    <span style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
      {valor}
    </span>
  );
}
