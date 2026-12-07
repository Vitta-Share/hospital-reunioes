"use client";

// O exemplo da faixa do topo na vitrine (issue #2402): um módulo com abas. A
// aba escolhida mora em estado, no cliente; a página da vitrine é do servidor.
// Os cartões são do módulo, não da aba: ficam fora do estado e são os mesmos
// em todas as abas. Dados inventados.

import { useState } from "react";
import { CalendarDays, CircleCheck, Clock, TriangleAlert } from "lucide-react";

import { Abas, type AbaDoGrupo } from "@/components/ui/Abas";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";

const TAMANHO_DO_ICONE = 20;

const NUMEROS_DO_MODULO: readonly NumeroDoModulo[] = [
  { rotulo: "Prazos vencidos", valor: "2", icone: <TriangleAlert size={TAMANHO_DO_ICONE} /> },
  { rotulo: "Vencem hoje", valor: "1", icone: <Clock size={TAMANHO_DO_ICONE} /> },
  { rotulo: "Próximos 7 dias", valor: "6", icone: <CalendarDays size={TAMANHO_DO_ICONE} /> },
  {
    rotulo: "Respondidas no prazo nos últimos 90 dias",
    valor: "87%",
    icone: <CircleCheck size={TAMANHO_DO_ICONE} />,
  },
];

const ABAS_DO_MODULO: readonly AbaDoGrupo[] = [
  { id: "faixa-fila", rotulo: "Fila", contador: 9 },
  { id: "faixa-painel", rotulo: "Painel" },
  { id: "faixa-responsaveis", rotulo: "Responsáveis" },
];

const CONTEUDO_DA_ABA: Record<string, string> = {
  "faixa-fila": "As manifestações em aberto, agrupadas pela etapa.",
  "faixa-painel": "Os números do mês, com o tempo médio de resposta.",
  "faixa-responsaveis": "Quem responde por cada setor e quem substitui.",
};

const ID_DO_PAINEL = "vitrine-faixa-painel";

export function ExemploDaFaixa() {
  const [aba, setAba] = useState(ABAS_DO_MODULO[0].id);
  return (
    <div
      className="overflow-hidden"
      style={{
        borderRadius: "var(--raio)",
        border: "var(--espessura-borda) solid var(--cor-borda-sutil)",
        background: "var(--cor-fundo-tela)",
      }}
    >
      <FaixaDoTopo
        nivel={2}
        modulo="ouvidoria"
        titulo="Ouvidoria"
        situacao="9 manifestações em aberto; a mais antiga venceu há 2 dias."
        cartoes={NUMEROS_DO_MODULO}
      />
      <div className="space-y-4 px-5 pt-4 pb-6 md:px-6 lg:px-8">
        <Abas
          rotulo="Abas do módulo"
          abas={ABAS_DO_MODULO}
          ativa={aba}
          aoTrocar={setAba}
          variante="encaixada"
          idDoPainel={ID_DO_PAINEL}
        />
        <div
          role="tabpanel"
          id={ID_DO_PAINEL}
          aria-labelledby={`aba-${aba}`}
          style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}
        >
          {CONTEUDO_DA_ABA[aba]}
        </div>
      </div>
    </div>
  );
}
