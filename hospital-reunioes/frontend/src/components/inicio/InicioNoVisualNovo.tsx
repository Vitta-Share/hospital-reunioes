"use client";

import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { CalendarDays, CircleAlert, CircleCheck, Clock } from "lucide-react";

import { classeDoBotao } from "@/components/ui/Botao";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { useMovimentoReduzido } from "@/hooks/useMovimentoReduzido";

import { temODashboard } from "./atalhos";
import { ColunaDoInicio } from "./ColunaDoInicio";
import { useMeusNumeros, type NumerosDe90Dias } from "./MeusNumeros";
import type { GrupoDoInicio, InicioDaPessoa } from "./MinhaFila";
import { MinhasPendencias, type AbaDasPendencias } from "./MinhasPendencias";
import type { ItemDoTrilho } from "./Trilho";

/** A margem da grade, a mesma da faixa do topo. */
const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

const ICONE = { size: 20, strokeWidth: 1.75 } as const;

const DIAS_DA_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** O número do cartão em dois dígitos, como na referência ("03"). */
function emDoisDigitos(numero: number): string {
  return String(numero).padStart(2, "0");
}

/** "No prazo em 90 dias": a porcentagem das entregas, ou um traço sem entrega. */
function porcentagemNoPrazo(numeros: NumerosDe90Dias | null | undefined): string {
  const total = numeros ? numeros.no_prazo + numeros.fora_do_prazo : 0;
  return numeros && total > 0 ? `${Math.round((numeros.no_prazo / total) * 100)}%` : "-";
}

/** "Hoje, 14:00" ou "sex, 20/11, 09:00", sem passar por fuso. */
function quandoDaReuniao(reuniao: ItemDoTrilho, hoje: string): string {
  const dia = reuniao.data.slice(0, 10);
  const [ano, mes, data] = dia.split("-").map(Number);
  const quando =
    dia === hoje
      ? "Hoje"
      : `${DIAS_DA_SEMANA[new Date(ano, mes - 1, data).getDay()]}, ${String(data).padStart(2, "0")}/${String(mes).padStart(2, "0")}`;
  return reuniao.hora ? `${quando}, ${reuniao.hora}` : quando;
}

/**
 * A caixa de apoio da faixa (o `.prox-reuniao` da referência): a próxima
 * Reunião, o papel da pessoa nela e o botão branco largo que a abre.
 */
function CaixaDaProximaReuniao({ reuniao, hoje }: { reuniao: ItemDoTrilho; hoje: string }) {
  return (
    <section aria-label="Próxima Reunião" style={CAIXA}>
      <h2 style={ROTULO_DA_CAIXA}>{`Próxima Reunião · ${quandoDaReuniao(reuniao, hoje)}`}</h2>
      <p style={NOME_DA_REUNIAO}>{reuniao.titulo}</p>
      <p style={PAPEL}>{reuniao.papel === "facilitador" ? "Você conduz esta Reunião" : "Você participa desta Reunião"}</p>
      <Link
        href={reuniao.destino}
        className={`${classeDoBotao({ variante: "clara", tamanho: "padrao" })} w-full`}
        style={{ marginTop: "var(--espaco-3)" }}
      >
        Abrir a Reunião
      </Link>
    </section>
  );
}

interface Props {
  inicio: InicioDaPessoa | null;
  falhouAoAbrir: boolean;
  /** Pede o Início de novo: a linha resolvida sai e a frase é refeita. */
  aoResolver: () => void;
  aoAbrirPendencia: (id: string) => void;
}

/**
 * O Início igual ao site de referência (issue #2405, ADR 0118, o `pInicio`
 * do `app.js`): a faixa com a saudação, a frase do servidor e a próxima
 * Reunião; os quatro cartões de número na passagem do azul para o claro; o
 * bloco "Minhas pendências" à esquerda e, numa coluna estreita, as Ações
 * rápidas e Quem responde a você. No celular, tudo numa coluna, nessa ordem.
 */
export function InicioNoVisualNovo({ inicio, falhouAoAbrir, aoResolver, aoAbrirPendencia }: Props) {
  const [aba, setAba] = useState<AbaDasPendencias>("todas");
  const bloco = useRef<HTMLElement>(null);
  const movimentoReduzido = useMovimentoReduzido();
  const { participante } = useCurrentParticipante();
  const numeros = useMeusNumeros();

  /** O cartão escolhe a aba e leva a pessoa até o bloco. */
  function irParaAba(grupo: GrupoDoInicio) {
    setAba(grupo);
    bloco.current?.scrollIntoView?.({ behavior: movimentoReduzido ? "auto" : "smooth", block: "start" });
  }

  const proximaReuniao = inicio?.trilho.find((item) => item.tipo === "reuniao");
  const contadores = inicio?.contadores;
  const cartoes: NumeroDoModulo[] | undefined = contadores
    ? [
        {
          rotulo: "Prazos vencidos",
          valor: emDoisDigitos(contadores.passou_do_prazo),
          icone: <CircleAlert {...ICONE} />,
          tom: contadores.passou_do_prazo > 0 ? "critico" : "neutro",
          aoClicar: () => irParaAba("passou_do_prazo"),
        },
        {
          rotulo: "Vencem em até 48 horas",
          valor: emDoisDigitos(contadores.ate_48_horas),
          icone: <Clock {...ICONE} />,
          aoClicar: () => irParaAba("ate_48_horas"),
        },
        {
          rotulo: "Próximos 7 dias",
          valor: emDoisDigitos(contadores.proximos_7_dias),
          icone: <CalendarDays {...ICONE} />,
          aoClicar: () => irParaAba("proximos_7_dias"),
        },
        {
          rotulo: "No prazo em 90 dias",
          valor: porcentagemNoPrazo(numeros.dados?.numeros_90_dias),
          icone: <CircleCheck {...ICONE} />,
          ...(temODashboard(participante) ? { href: "/dashboard" } : {}),
        },
      ]
    : undefined;

  return (
    // A faixa vai de borda a borda da área de conteúdo, como na referência:
    // a margem negativa desfaz o respiro do <main> só no topo e nos lados.
    <div data-inicio-visual-novo="" className="-mx-4 -mt-4 md:-mx-8 md:-mt-8 flex flex-col">
      <FaixaDoTopo
        modulo="inicio"
        titulo={inicio?.saudacao || "Início"}
        saudacao
        cartoes={cartoes}
        situacao={
          // A frase mora numa região anunciada que já existe enquanto a tela
          // carrega: quando ela chega, o leitor de tela a lê (issue #1935).
          <span aria-live="polite">
            {inicio ? inicio.frase.situacao || `${inicio.frase.titulo} ${inicio.frase.apoio}` : "Carregando o seu Início"}
          </span>
        }
        apoio={inicio && proximaReuniao ? <CaixaDaProximaReuniao reuniao={proximaReuniao} hoje={inicio.hoje} /> : undefined}
      />

      {inicio && (
        <div className={`${MARGEM_DA_GRADE} pt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]`}>
          <MinhasPendencias
            refDoBloco={bloco}
            inicio={inicio}
            aba={aba}
            aoTrocarAba={setAba}
            entregues={inicio.em_dia ? (numeros.dados?.entregues_7_dias ?? null) : null}
            falhouAoAbrir={falhouAoAbrir}
            aoResolver={aoResolver}
            aoAbrirPendencia={aoAbrirPendencia}
          />
          <ColunaDoInicio participante={participante} />
        </div>
      )}

      {/* O Registro de acesso (issue #1941, ADR 0104 decisão 10). */}
      <p className={`${MARGEM_DA_GRADE} pt-6 text-xs text-text-secondary`}>
        O dia em que você abre o Início fica registrado.
      </p>
    </div>
  );
}

/** O `.prox-reuniao` do `hsm.css`: branco translúcido sobre a faixa, com contorno claro. */
const CAIXA: CSSProperties = {
  padding: "var(--espaco-4)",
  borderRadius: "var(--raio)",
  background: "var(--cor-realce-sobre-marca)",
  border: "var(--espessura-borda) solid var(--cor-borda-sobre-marca)",
  color: "var(--cor-texto-sobre-marca)",
};

const ROTULO_DA_CAIXA: CSSProperties = {
  margin: 0,
  font: "var(--texto-rotulo)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-sobre-marca-secundario)",
};

const NOME_DA_REUNIAO: CSSProperties = {
  margin: "var(--espaco-1) 0 0",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto-sobre-marca)",
  overflowWrap: "anywhere",
};

const PAPEL: CSSProperties = {
  margin: "var(--espaco-1) 0 0",
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-sobre-marca-secundario)",
};
