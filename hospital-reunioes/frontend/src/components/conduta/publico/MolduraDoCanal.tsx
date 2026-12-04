"use client";

/**
 * A moldura de toda tela pública do Canal de Conduta (issue #1846): o logo em
 * cima e o rodapé do canal embaixo, só com o canal aberto.
 *
 * Com o canal fechado a rota de abertura responde 404 e a moldura não mostra
 * nada do canal (decisão 11 da ADR 0097): fica só a tela, que diz que a página
 * não existe. No visual de hoje, enquanto a abertura não responde, também
 * nada; no visual novo, a faixa já abre (veja abaixo).
 */

import { useEffect, useState } from "react";

import { FaixaDeMarca, MoldeDaTelaPublica } from "@/components/publico/CascaPublica";
import { Logo } from "@/components/ui/Logo";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { ROTA_DA_ABERTURA, lerDoCanal } from "@/lib/conduta/publico";

import { RodapeDoCanal } from "./RodapeDoCanal";

export function MolduraDoCanal({ children }: { children: React.ReactNode }) {
  // `null` enquanto a abertura não responde.
  const [abertura, setAbertura] = useState<boolean | null>(null);
  const aberto = abertura === true;
  const visualNovo = useVisualNovo();

  useEffect(() => {
    let vivo = true;
    lerDoCanal<{ aberto: boolean }>(ROTA_DA_ABERTURA)
      .then((corpo) => {
        if (vivo) setAbertura(corpo?.aberto === true);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  // No visual novo (issue #2404, PLATAFORMA.md 5.6), o canal ganha a faixa de
  // marca com o nome do canal e "Agir certo."; o título de cada passo desce a
  // h2. A estrutura em volta da tela é a mesma antes e depois da resposta da
  // abertura: trocar a raiz faria o React montar a tela de novo, e o relato em
  // passos perderia o passo e o rascunho (revisão do PR #2446). A faixa já
  // abre no primeiro desenho, porque o layout de `/conduta` só chega aqui com
  // o canal aberto no servidor; sai se a abertura responder fechada, e o
  // rodapé só entra com ela confirmada.
  if (visualNovo) {
    return (
      <MoldeDaTelaPublica
        faixa={
          abertura !== false && (
            <FaixaDeMarca
              titulo="Canal de Conduta"
              proposito="Agir certo."
              apoio="Sigiloso, com proteção contra retaliação. Vai direto ao Comitê de Conduta."
            />
          )
        }
        depois={aberto && <RodapeDoCanal />}
        rodape={aberto}
      >
        <div className="flex min-w-0 flex-col gap-[var(--espaco-5)]">{children}</div>
      </MoldeDaTelaPublica>
    );
  }

  return (
    <div className="min-h-screen bg-bg">
      <main className="max-w-lg mx-auto px-4 py-8 space-y-5">
        {aberto && (
          <div className="flex items-center justify-center">
            <Logo variant="default" size="sm" />
          </div>
        )}
        {children}
      </main>
      {aberto && <RodapeDoCanal />}
    </div>
  );
}
