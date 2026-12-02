"use client";

/**
 * A moldura de toda tela pública do Canal de Conduta (issue #1846): o logo em
 * cima e o rodapé do canal embaixo, só com o canal aberto.
 *
 * Com o canal fechado a rota de abertura responde 404 e a moldura não mostra
 * nada do canal (decisão 11 da ADR 0097): fica só a tela, que diz que a página
 * não existe. Enquanto a abertura não responde, também nada.
 */

import { useEffect, useState } from "react";

import { CascaPublica } from "@/components/publico/CascaPublica";
import { Logo } from "@/components/ui/Logo";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { ROTA_DA_ABERTURA, lerDoCanal } from "@/lib/conduta/publico";

import { RodapeDoCanal } from "./RodapeDoCanal";

export function MolduraDoCanal({ children }: { children: React.ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const visualNovo = useVisualNovo();

  useEffect(() => {
    let vivo = true;
    lerDoCanal<{ aberto: boolean }>(ROTA_DA_ABERTURA)
      .then((corpo) => {
        if (vivo) setAberto(corpo?.aberto === true);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  // No visual novo (issue #2404, PLATAFORMA.md 5.6), o canal aberto ganha a
  // faixa de marca com o nome do canal e "Agir certo."; o título de cada
  // passo desce a h2. Fechado, a tela segue sem nada do canal.
  if (visualNovo && aberto) {
    return (
      <CascaPublica
        classeDeHoje=""
        titulo="Canal de Conduta"
        proposito="Agir certo."
        apoio="Você pode relatar sem dizer quem é."
      >
        <div className="max-w-lg mx-auto px-4 py-8 space-y-5">{children}</div>
        <RodapeDoCanal />
      </CascaPublica>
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
