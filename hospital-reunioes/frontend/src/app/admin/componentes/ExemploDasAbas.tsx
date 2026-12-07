"use client";

// O exemplo das abas na vitrine (issue #2393): as abas guardam a escolhida em
// estado, que mora no cliente; a página da vitrine é do servidor. Dados
// inventados.

import { useState } from "react";

import { Abas, type AbaDoGrupo } from "@/components/ui/Abas";

const DA_LISTA: readonly AbaDoGrupo[] = [
  { id: "minhas", rotulo: "Minhas", contador: 4 },
  { id: "setor", rotulo: "Do setor", contador: 11 },
  { id: "vencidas", rotulo: "Vencidas", contador: 1 },
];

const DA_VISAO: readonly AbaDoGrupo[] = [
  { id: "mes", rotulo: "Mês" },
  { id: "semana", rotulo: "Semana" },
  { id: "lista", rotulo: "Lista" },
];

export function ExemploDasAbas() {
  const [daLista, setDaLista] = useState("minhas");
  const [daVisao, setDaVisao] = useState("mes");
  return (
    <div className="space-y-4">
      <Abas rotulo="Agrupamento da lista" abas={DA_LISTA} ativa={daLista} aoTrocar={setDaLista} />
      <Abas
        rotulo="Visão do calendário"
        abas={DA_VISAO}
        ativa={daVisao}
        aoTrocar={setDaVisao}
        variante="encaixada"
      />
    </div>
  );
}
