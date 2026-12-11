"use client";

import { useState } from "react";

import { acessoDoCookie, ACESSOS, COOKIE_VER_COMO, PESSOAS, type Acesso } from "./acessos";

/*
 * O seletor "Ver como" (issue #2485): só existe com a camada de dados
 * fictícios ligada. Grava o acesso num cookie, que o login fictício lê no
 * navegador e no servidor, e recarrega a página para a tela inteira, com o
 * menu, abrir como aquela pessoa.
 */

function recarregarAPagina() {
  window.location.reload();
}

export function VerComo({ recarregar = recarregarAPagina }: { recarregar?: () => void }) {
  const [acesso, setAcesso] = useState<Acesso>(() => acessoDoCookie(document.cookie));

  function escolher(valor: Acesso) {
    document.cookie = `${COOKIE_VER_COMO}=${encodeURIComponent(valor)}; path=/; max-age=31536000; samesite=lax`;
    setAcesso(valor);
    recarregar();
  }

  return (
    <div
      data-dados-ficticios
      className="fixed bottom-3 right-3 z-[9999] flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-xs shadow-premium print:hidden"
    >
      <label htmlFor="ver-como" className="font-semibold text-slate-600">
        Ver como
      </label>
      <select
        id="ver-como"
        value={acesso}
        onChange={(e) => escolher(e.target.value as Acesso)}
        className="rounded border border-border bg-white px-1 py-0.5"
      >
        {ACESSOS.map((a) => (
          <option key={a} value={a}>
            {PESSOAS[a].rotulo}
          </option>
        ))}
      </select>
      <span className="text-slate-500">dados fictícios</span>
    </div>
  );
}
