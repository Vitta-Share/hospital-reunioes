"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import type { NavItem } from "./itensDoMenu";

/** Um item da Minha Fila, como a busca o mostra. */
export interface ItemDaFila {
  id: string;
  titulo: string;
  origem: string;
  destino: string;
}

/** Quantos itens da fila a busca mostra (o site de referência, `buscaNoMenu`). */
const MAXIMO_DA_FILA = 6;

/** A fila guardada na primeira abertura, por pessoa: a busca não pergunta de novo. */
let filaGuardada: { deQuem: string; itens: ItemDaFila[] } | null = null;

/** Joga fora a fila guardada. Existe para os testes começarem limpos. */
export function esquecerFilaDaBusca(): void {
  filaGuardada = null;
}

/** Sem acento e sem caixa: "pendencias" acha "Pendências". */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Os itens do Início (`GET /api/inicio`), lidos uma vez. A Secretária não tem Início. */
function useFilaDaBusca(deQuem: string, comFila: boolean): ItemDaFila[] {
  const [itens, setItens] = useState<ItemDaFila[]>(() =>
    filaGuardada && filaGuardada.deQuem === deQuem ? filaGuardada.itens : [],
  );
  useEffect(() => {
    if (!comFila || !deQuem || (filaGuardada && filaGuardada.deQuem === deQuem)) return;
    let cancelado = false;
    (async () => {
      try {
        const {
          data: { session },
        } = await createClient().auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch("/api/inicio", { headers: { Authorization: `Bearer ${session.access_token}` } });
        if (!res.ok || cancelado) return;
        const corpo = (await res.json()) as { itens?: ItemDaFila[] };
        if (cancelado) return;
        filaGuardada = { deQuem, itens: corpo.itens ?? [] };
        setItens(filaGuardada.itens);
      } catch {
        // Sem a fila, a busca segue com as telas.
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [deQuem, comFila]);
  return itens;
}

interface Props {
  /** As telas do menu da pessoa (`telasDaBusca`). */
  telas: NavItem[];
  /** Quem busca: a chave da fila guardada. */
  deQuem: string;
  /** Se a pessoa tem Início (a Secretária não tem). */
  comFila: boolean;
  /** Volta ao menu: Esc e o X. */
  aoFechar: () => void;
  /** Depois de abrir uma tela (fecha a gaveta do celular). */
  onNavigate?: () => void;
}

/**
 * A busca no próprio menu (issue #2462, `buscaNoMenu` do site de referência):
 * o campo troca a lista do menu pelos resultados em dois grupos, "Telas" (as
 * do menu da pessoa, pelo rótulo) e "Na sua fila" (até 6 itens do Início,
 * pelo título e pela origem). Enter abre o primeiro, Esc volta ao menu.
 */
export function BuscaDoMenu({ telas, deQuem, comFila, aoFechar, onNavigate }: Props) {
  const [texto, setTexto] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const idDoCampo = useId();
  const fila = useFilaDaBusca(deQuem, comFila);

  useEffect(() => {
    campo.current?.focus();
  }, []);

  const termo = normalizar(texto.trim());
  const telasAchadas = telas.filter((tela) => !termo || normalizar(tela.label).includes(termo));
  const filaAchada = termo
    ? fila.filter((item) => normalizar(`${item.titulo} ${item.origem}`).includes(termo)).slice(0, MAXIMO_DA_FILA)
    : [];
  const primeiro = telasAchadas[0]?.href ?? filaAchada[0]?.destino;

  const abrir = () => {
    aoFechar();
    onNavigate?.();
  };

  const aoApertar = (evento: KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === "Escape") {
      evento.preventDefault();
      evento.stopPropagation();
      aoFechar();
    } else if (evento.key === "Enter" && primeiro) {
      evento.preventDefault();
      router.push(primeiro);
      abrir();
    }
  };

  const nada = telasAchadas.length === 0 && filaAchada.length === 0;

  return (
    <div data-busca-do-menu="" className="flex flex-col gap-1">
      <div data-campo-da-busca="" className="flex items-center gap-2">
        <Search className="w-4 h-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
        <label htmlFor={idDoCampo} className="sr-only">
          Buscar telas e pendências
        </label>
        <input
          ref={campo}
          id={idDoCampo}
          type="search"
          autoComplete="off"
          placeholder="Buscar"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={aoApertar}
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
        <button type="button" onClick={aoFechar} aria-label="Fechar a busca" className="shrink-0 cursor-pointer">
          <X className="w-3.5 h-3.5" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
      <div aria-live="polite">
        {telasAchadas.length > 0 && (
          <>
            <p data-titulo-do-resultado="">Telas</p>
            <ul className="flex flex-col gap-1">
              {telasAchadas.map((tela) => {
                const Icone = tela.icon;
                return (
                  <li key={tela.href}>
                    <Link href={tela.href} onClick={abrir} data-item-menu="item" className="flex items-center gap-3">
                      <Icone className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
                      <span>{tela.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {filaAchada.length > 0 && (
          <>
            <p data-titulo-do-resultado="">Na sua fila</p>
            <ul className="flex flex-col gap-1">
              {filaAchada.map((item) => (
                <li key={item.id}>
                  <Link href={item.destino} onClick={abrir} data-item-menu="item" className="flex flex-col items-start">
                    <span className="normal-case">{item.titulo}</span>
                    <small data-origem-do-resultado="">{item.origem}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {nada && <p data-busca-sem-resultado="">Nada encontrado com esse texto.</p>}
      </div>
      <p data-dica-da-busca="">Enter abre o primeiro · Esc volta ao menu</p>
    </div>
  );
}
