"use client";

import { MinhaEquipe } from "@/components/minha-equipe/MinhaEquipe";

/** A Minha equipe do Líder de Setor (issue #2610, ADR 0126, decisão 12). */
export default function MinhaEquipePage() {
  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl text-text">Minha equipe</h1>
        <p className="text-sm text-text-secondary mt-1">
          Os Setores abaixo de você, quem lidera cada um e as pessoas lotadas neles.
        </p>
      </div>
      <MinhaEquipe />
    </div>
  );
}
