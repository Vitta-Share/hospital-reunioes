"use client";

import { useState } from "react";

import { Logo } from "@/components/ui/Logo";
import { CascaPublica, SoNoVisualDeHoje } from "@/components/publico/CascaPublica";
import { FormularioDeNotificacao } from "@/components/seguranca-do-paciente/FormularioDeNotificacao";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/**
 * A página pública da notificação de incidente (issue #1987), sem login. A
 * porta diz a origem: o QR abre `/notificar/qr`, e o endereço (o ícone nos
 * computadores do hospital) abre `/notificar`.
 */
export function NotificacaoPublica({ porta }: { porta: "qr" | "endereco" }) {
  // "Notificar outro incidente" monta o formulário de novo, do zero (issue #2463).
  const [vez, setVez] = useState(0);

  if (useVisualNovo()) {
    return (
      <CascaPublica
        classeDeHoje=""
        titulo="Notificar incidente"
        proposito="Cuidar bem."
        apoio="Núcleo de Segurança do Paciente. Toda notificação ajuda a evitar o próximo erro."
      >
        <FormularioDeNotificacao key={vez} porta={porta} aoRecomecar={() => setVez((v) => v + 1)} />
      </CascaPublica>
    );
  }

  return (
    <CascaPublica
      classeDeHoje="min-h-screen bg-bg"
      titulo="Notificar incidente"
      proposito="Cuidar bem."
      apoio="Conte ao Núcleo de Segurança do Paciente o que aconteceu e receba o protocolo na hora."
    >
      <div className="max-w-lg mx-auto px-4 py-8 space-y-5">
        <SoNoVisualDeHoje>
        <div className="flex items-center justify-center">
          <Logo variant="default" size="sm" />
        </div>
        <div className="text-center space-y-1">
          <h1 className="text-xl font-bold text-slate-900">Notificar incidente</h1>
          <p className="text-sm text-slate-500">
            Conte ao Núcleo de Segurança do Paciente o que aconteceu e receba o protocolo na hora.
          </p>
        </div>
        </SoNoVisualDeHoje>
        <FormularioDeNotificacao porta={porta} />
      </div>
    </CascaPublica>
  );
}
