"use client";

/**
 * O módulo da aba Tecnologia (issue #636, PRD #634, ADR 0050).
 *
 * Desde a issue #2279 (ADR 0113, decisões 6 e 7) a aba só informa: duas abas,
 * o Quadro, com a Etapa de cada Demanda, e as Entregas, o retrato do que foi
 * entregue (issue #1556, ADR 0084, decisão 8). Saíram o chat do Assistente, o
 * "Novo pedido" e a lista Esperando você: o pedido nasce no GitHub. O gate de
 * verdade é o `require_super_admin` do backend; a sidebar apenas esconde o item.
 *
 * Na tela larga, a partir de 1280px, o Quadro mostra as Demandas em colunas
 * pela Etapa (issue #1642, ADR 0090, decisão 1); no celular, a lista. O "Ver
 * todos nas Entregas", no pé da coluna Entregue, troca para a aba Entregas
 * (issue #1644). `demandaInicial` é o `?demanda=` do endereço, que um aviso
 * antigo do sino ou do e-mail ainda traz: o Quadro abre com o pedido.
 */

import { useState } from "react";
import { AlertCircle, CalendarDays, CircleCheck, Clock, Cpu } from "lucide-react";

import { Abas } from "@/components/ui/Abas";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { useAuth } from "@/hooks/useAuth";
import { useVisualNovo } from "@/hooks/useVisualNovo";

import { ConversasDaTecnologia } from "./ConversasDaTecnologia";
import { EntregasDaTecnologia } from "./EntregasDaTecnologia";
import { ModuloDaTecnologia } from "./ModuloDaTecnologia";
import { numerosDaTecnologia, type Demanda, type NumerosDaTecnologia } from "./demandas";

type Aba = "quadro" | "entregas";

export const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "quadro", rotulo: "Quadro" },
  { id: "entregas", rotulo: "Entregas" },
];

/** Dois algarismos, como os cartões da referência ("04"). */
function doisAlgarismos(n: number): string {
  return String(n).padStart(2, "0");
}

/** A frase de situação da faixa, com os números do Quadro (issue #2414). */
export function situacaoDaTecnologia(numeros: NumerosDaTecnologia | null): string {
  const final = "Esta aba só mostra: o pedido nasce e anda no GitHub.";
  if (!numeros) return final;
  const { emDesenvolvimento: n, entregues30Dias: m } = numeros;
  const demandas = n === 1 ? "Demanda" : "Demandas";
  const entregues = m === 1 ? "entregue" : "entregues";
  return `${n} ${demandas} em desenvolvimento e ${m} ${entregues} nos últimos 30 dias. ${final}`;
}

/** Os quatro cartões do módulo; o das entregas leva à aba Entregas. */
function cartoesDaTecnologia(numeros: NumerosDaTecnologia | null, verEntregas: () => void): NumeroDoModulo[] {
  const valor = (n: number | undefined) => (n === undefined ? "-" : doisAlgarismos(n));
  return [
    { rotulo: "Registradas e em análise", valor: valor(numeros?.registradasEAnalise), icone: <Clock size={20} /> },
    { rotulo: "Planejadas", valor: valor(numeros?.planejadas), icone: <CalendarDays size={20} /> },
    { rotulo: "Em desenvolvimento", valor: valor(numeros?.emDesenvolvimento), icone: <AlertCircle size={20} /> },
    {
      rotulo: "Entregues em 30 dias",
      valor: valor(numeros?.entregues30Dias),
      icone: <CircleCheck size={20} />,
      aoClicar: verEntregas,
    },
  ];
}

export function TecnologiaModulo({ demandaInicial = null }: { demandaInicial?: string | null }) {
  const { token } = useAuth();
  const visualNovo = useVisualNovo();
  const [aba, setAba] = useState<Aba>("quadro");
  /** As Entregas só pedem ao servidor quando abertas pela primeira vez. */
  const [entregasAbertas, setEntregasAbertas] = useState(false);
  /** A lista que o Quadro leu: dá os números da faixa e o contador das abas. */
  const [demandas, setDemandas] = useState<Demanda[] | null>(null);
  const numeros = demandas ? numerosDaTecnologia(demandas, new Date()) : null;

  function escolher(id: Aba) {
    setAba(id);
    if (id === "entregas") setEntregasAbertas(true);
  }

  return (
    <ModuloDaTecnologia>
      <div className="animate-fade-in-up space-y-6">
        {visualNovo ? (
          // O topo estável (`PLATAFORMA.md` 3.4, issue #2414): faixa, cartões
          // e abas no mesmo lugar nas duas abas; só o conteúdo de baixo muda.
          <>
            <FaixaDoTopo
              modulo="tecnologia"
              sobre="Administração"
              titulo="Tecnologia"
              situacao={situacaoDaTecnologia(numeros)}
              cartoes={cartoesDaTecnologia(numeros, () => escolher("entregas"))}
            />
            <Abas
              rotulo="Tecnologia"
              variante="encaixada"
              abas={ABAS.map((a) => ({
                ...a,
                contador: numeros ? (a.id === "quadro" ? numeros.noQuadro : numeros.entregues30Dias) : undefined,
              }))}
              ativa={aba}
              aoTrocar={(id) => escolher(id as Aba)}
            />
          </>
        ) : (
          <>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-text">Tecnologia</h1>
              <p className="text-sm text-text-secondary">
                Acompanhe a fase de cada pedido e o que a Vitta já entregou.
              </p>
            </div>
          </div>

            <div className="flex flex-wrap gap-1 border-b border-border" role="tablist" aria-label="Tecnologia">
              {ABAS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="tab"
                  aria-selected={aba === a.id}
                  onClick={() => escolher(a.id)}
                  className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                    aba === a.id ? "border-primary text-primary" : "border-transparent text-text-secondary hover:text-text"
                  }`}
                >
                  {a.rotulo}
                </button>
              ))}
            </div>
          </>
        )}

        {/* O Quadro fica montado atrás da aba: trocar de aba não perde os filtros. */}
        <div role="tabpanel" aria-label="Quadro" hidden={aba !== "quadro"}>
          <ConversasDaTecnologia
            token={token}
            demandaInicial={demandaInicial}
            onVerEntregas={() => escolher("entregas")}
            aoCarregar={setDemandas}
          />
        </div>
        {entregasAbertas && (
          <div role="tabpanel" aria-label="Entregas" hidden={aba !== "entregas"}>
            <EntregasDaTecnologia token={token} />
          </div>
        )}
      </div>
    </ModuloDaTecnologia>
  );
}
