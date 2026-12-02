"use client";

import { useState, type MouseEvent } from "react";
import Link from "next/link";
import { CalendarDays, CircleAlert, Clock } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { classeDoBotao } from "@/components/ui/Botao";
import { CabecalhoDeGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FaixaDoTopo, type NumeroDoModulo } from "@/components/ui/FaixaDoTopo";
import { ListaDeLinhas, type ItemDaLista } from "@/components/ui/ListaDeLinhas";
import type { NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";

import { cabecalhoDeAcesso, eCliqueComum } from "./acesso";
import type { GrupoDoInicio, GrupoSemPrazo, InicioDaPessoa, ItemDoInicio } from "./MinhaFila";
import { Trilho } from "./Trilho";

/** O grupo da Minha Fila já com os itens, na ordem do servidor. */
export interface GrupoComItens {
  chave: GrupoDoInicio | GrupoSemPrazo;
  titulo: string;
  itens: ItemDoInicio[];
}

/** A margem da grade, a mesma da faixa do topo. */
const MARGEM_DA_GRADE = "px-5 md:px-6 lg:px-8";

/**
 * O nível que o servidor mandou, ou 0 (sem prazo, cinza) quando o item não
 * tem nível. A tela não calcula nível nenhum (CONTEXT.md, Nível do prazo).
 */
function nivelDoItem(nivel: number | null | undefined): NivelDoPrazo {
  return nivel != null && Number.isInteger(nivel) && nivel >= 0 && nivel <= 5 ? (nivel as NivelDoPrazo) : 0;
}

/**
 * O que o selo diz. O item sem prazo diz há quantos dias espera, como a coluna
 * "dias esperando" da tela de hoje (a ata a assinar, a ata em validação); o
 * resto usa o rótulo do servidor.
 */
function situacaoDoItem(item: ItemDoInicio): string {
  if (item.grupo === "sem_prazo" && item.dias_esperando != null) {
    return `Espera há ${item.dias_esperando} ${item.dias_esperando === 1 ? "dia" : "dias"}`;
  }
  return item.nivel_do_prazo == null ? "Sem prazo" : (item.rotulo_do_selo ?? "Sem prazo");
}

/**
 * A legenda da linha: de onde o item veio e o andamento que o servidor manda
 * (o motivo da contestação, o responsável da revisão de 90 dias, a instrução
 * da Rotina, o andamento da Pendência). A origem já fecha com ponto.
 */
function legendaDoItem(item: ItemDoInicio): string {
  return item.contexto ? `${item.origem} ${item.contexto}` : item.origem;
}

const ICONE = { size: 20, strokeWidth: 1.75 } as const;

interface Props {
  inicio: InicioDaPessoa | null;
  grupos: GrupoComItens[];
  falhouAoAbrir: boolean;
  /** Pede o Início de novo: a linha resolvida sai e a frase é refeita. */
  aoResolver: () => void;
  aoAbrirPendencia: (id: string) => void;
}

/**
 * O Início no design system (issue #2405, ADR 0118): a faixa do topo com a
 * frase do servidor e os três números, e a Minha Fila na linha de lista, com
 * o selo pelo Nível do prazo. Os grupos são por prazo, não por etapa: o
 * cabeçalho fica neutro. No celular a linha vira cartão e os números saem da
 * faixa (cada grupo já diz quantos itens tem), para nada rolar de lado.
 */
export function MinhaFilaNoVisualNovo({ inicio, grupos, falhouAoAbrir, aoResolver, aoAbrirPendencia }: Props) {
  const estreita = useTelaEstreita();
  const [enviando, setEnviando] = useState<string | null>(null);
  const [falhouUmClique, setFalhouUmClique] = useState(false);

  async function umClique(chave: string, acao: { endpoint: string }) {
    setEnviando(chave);
    setFalhouUmClique(false);
    try {
      const res = await fetch(acao.endpoint, { method: "POST", headers: await cabecalhoDeAcesso() });
      if (!res.ok) throw new Error(String(res.status));
      aoResolver();
    } catch {
      setFalhouUmClique(true);
    } finally {
      setEnviando(null);
    }
  }

  function paraLinha(item: ItemDoInicio): ItemDaLista {
    const chave = `${item.tipo}:${item.id}`;
    const nivel = nivelDoItem(item.nivel_do_prazo);
    const acaoDeUmClique = item.acao_de_um_clique;
    return {
      chave,
      nivel,
      situacao: situacaoDoItem(item),
      titulo: item.titulo,
      contexto: legendaDoItem(item),
      etiqueta: <Etiqueta>{item.area}</Etiqueta>,
      acao: acaoDeUmClique
        ? {
            rotulo: acaoDeUmClique.rotulo,
            rotuloAcessivel: `${acaoDeUmClique.rotulo}: ${item.titulo}`,
            carregando: enviando === chave,
            aoClicar: () => void umClique(chave, acaoDeUmClique),
          }
        : {
            rotulo: item.acao,
            href: item.destino,
            rotuloAcessivel: `${item.acao}: ${item.titulo}`,
            // A Pendência abre em pop-up no próprio Início; o destino continua no link.
            aoClicar:
              item.tipo === "pendencia"
                ? (evento: MouseEvent<HTMLElement>) => {
                    if (!eCliqueComum(evento)) return;
                    evento.preventDefault();
                    aoAbrirPendencia(item.id);
                  }
                : undefined,
          },
      segundaAcao: item.acao_secundaria
        ? {
            rotulo: item.acao_secundaria.rotulo,
            href: item.acao_secundaria.destino,
            rotuloAcessivel: `${item.acao_secundaria.rotulo}: ${item.titulo}`,
          }
        : undefined,
    };
  }

  const cartoes: NumeroDoModulo[] | undefined =
    inicio && !estreita
      ? [
          { rotulo: "Prazos vencidos", valor: inicio.contadores.passou_do_prazo, icone: <CircleAlert {...ICONE} /> },
          { rotulo: "Vencem em até 48 horas", valor: inicio.contadores.ate_48_horas, icone: <Clock {...ICONE} /> },
          { rotulo: "Próximos 7 dias", valor: inicio.contadores.proximos_7_dias, icone: <CalendarDays {...ICONE} /> },
        ]
      : undefined;

  return (
    <div data-inicio-visual-novo="" className="bg-surface border border-border rounded-(--raio) overflow-hidden">
      <FaixaDoTopo
        modulo="inicio"
        titulo="Início"
        cartoes={cartoes}
        situacao={
          // A frase mora numa região anunciada que já existe enquanto a tela
          // carrega: quando ela chega, o leitor de tela a lê (issue #1935).
          <span aria-live="polite">
            {inicio ? (
              <>
                <span>{inicio.frase.titulo}</span> <span>{inicio.frase.apoio}</span>
              </>
            ) : (
              "Carregando o seu Início"
            )}
          </span>
        }
      />

      {inicio && (
        <div className={`${MARGEM_DA_GRADE} py-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_240px]`}>
          <div className="min-w-0 flex flex-col gap-8">
            {inicio.avisos.map((aviso) => (
              <Aviso key={aviso.fonte} estado="atencao" titulo="Parte do Início não carregou">
                {aviso.mensagem}
              </Aviso>
            ))}
            {falhouAoAbrir && (
              <Aviso estado="critico" titulo="A Pendência não abriu">
                Tente de novo em instantes.
              </Aviso>
            )}
            {falhouUmClique && (
              <Aviso estado="critico" titulo="Não deu para confirmar agora">
                Tente de novo.
              </Aviso>
            )}

            {grupos.length === 0 ? (
              <p className="text-base text-text">Nada vencido e nada para os próximos 7 dias.</p>
            ) : (
              <ListaDeLinhas
                rotulo="Minha Fila"
                grupos={grupos.map((grupo) => ({
                  chave: grupo.chave,
                  titulo: grupo.titulo,
                  // Prazo não é etapa: o grupo por prazo fica neutro (PLATAFORMA.md 5.1).
                  etapa: "neutro",
                  itens: grupo.itens.map(paraLinha),
                }))}
              />
            )}

            {/* A Fila do papel fica à parte e fora da frase e dos números
                (ADR 0104, decisão 6): a fila é do papel, não da pessoa. */}
            {inicio.filas_do_papel.length > 0 && (
              <section aria-label="Fila do papel" className="flex flex-col gap-1">
                <CabecalhoDeGrupo titulo="Fila do papel" contador={inicio.filas_do_papel.length} etapa="neutro" />
                <ul className="flex flex-col">
                  {inicio.filas_do_papel.map((fila) => (
                    <li key={fila.fila} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-base text-text break-words">{fila.titulo}</p>
                        <p className="text-xs text-text-secondary break-words">{fila.resumo}</p>
                      </div>
                      <Link
                        href={fila.destino}
                        className={`${classeDoBotao({ variante: "contorno", tamanho: "linha" })} max-md:w-full`}
                      >
                        Abrir a fila
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* O Registro de acesso (issue #1941, ADR 0104 decisão 10). */}
            <p className="text-xs text-text-secondary">O dia em que você abre o Início fica registrado.</p>
          </div>
          <Trilho itens={inicio.trilho} hoje={inicio.hoje} rotinas={inicio.rotinas_do_ciclo ?? []} />
        </div>
      )}
    </div>
  );
}
