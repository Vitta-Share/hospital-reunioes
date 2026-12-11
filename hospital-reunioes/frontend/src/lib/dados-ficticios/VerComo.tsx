"use client";

import { useEffect, useState } from "react";

import { Select } from "@/components/ui/Select";

import { ACESSO_PADRAO, acessoDoCookie, ACESSOS, COOKIE_VER_COMO, PESSOAS, type Acesso } from "./acessos";

/*
 * O seletor "Ver como" (issue #2485): só existe com a camada de dados
 * fictícios ligada. Grava o acesso num cookie, que o login fictício lê no
 * navegador e no servidor, e recarrega a página para a tela inteira, com o
 * menu, abrir como aquela pessoa.
 */

const OPCOES = ACESSOS.map((a) => ({ value: a, label: PESSOAS[a].rotulo }));

function recarregarAPagina() {
  window.location.reload();
}

export function VerComo({ recarregar = recarregarAPagina }: { recarregar?: () => void }) {
  // O cookie só existe no navegador: o servidor desenha o padrão e o efeito
  // acerta logo depois de montar.
  const [acesso, setAcesso] = useState<Acesso>(ACESSO_PADRAO);
  useEffect(() => setAcesso(acessoDoCookie(document.cookie)), []);

  function escolher(valor: string) {
    const novo = acessoDoCookie(`${COOKIE_VER_COMO}=${valor}`);
    document.cookie = `${COOKIE_VER_COMO}=${encodeURIComponent(novo)}; path=/; max-age=31536000; samesite=lax`;
    setAcesso(novo);
    recarregar();
  }

  return (
    <div
      data-dados-ficticios
      className="fixed bottom-16 md:bottom-3 left-1/2 -translate-x-1/2 z-[9999] flex w-72 items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-xs shadow-premium print:hidden"
    >
      <span className="shrink-0 text-slate-600">Ver como</span>
      <Select
        aria-label="Ver como"
        options={OPCOES}
        value={acesso}
        onChange={escolher}
        size="sm"
        className="flex-1"
      />
    </div>
  );
}
