"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";

import { Logo } from "@/components/ui/Logo";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { useMenuRecolhido } from "@/hooks/useMenuRecolhido";
import { useTelaAbaixoDoComputador } from "@/hooks/useTelaAbaixoDoComputador";
import type { ContadoresDoMenu } from "@/hooks/useContadoresDoMenu";
import { isSecretaria } from "@/lib/auth";
import { BuscaDoMenu } from "./BuscaDoMenu";
import { CartaoDaPessoa } from "./CartaoDaPessoa";
import { ContadorDoMenu } from "./ContadorDoMenu";
import { folhas, type NavItem } from "./itensDoMenu";
import {
  ITEM_DE_NOTIFICAR,
  ITEM_DO_MANUAL,
  ativoDasSecoes,
  secoesDoMenu,
  telasDaBusca,
  type SecaoDoMenu,
} from "./secoesDoMenu";

const VERSAO = process.env.NEXT_PUBLIC_APP_VERSION ?? "?";

/** Onde fica guardado quais seções a pessoa recolheu pelo título. */
const CHAVE_DAS_SECOES = "menu-secoes-fechadas";

interface Props {
  variant?: "desktop" | "drawer";
  onNavigate?: () => void;
  contadores?: ContadoresDoMenu | null;
  onAbrirAssistente?: () => void;
}

/** As seções que a pessoa recolheu, guardadas no navegador; sem armazenamento, valem só na página. */
function useSecoesFechadas(): [Set<string>, (chave: string) => void] {
  const [fechadas, setFechadas] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const guardadas = JSON.parse(window.localStorage.getItem(CHAVE_DAS_SECOES) ?? "[]");
      if (Array.isArray(guardadas)) setFechadas(new Set(guardadas.filter((c) => typeof c === "string")));
    } catch {
      // Sem armazenamento, todas abertas.
    }
  }, []);
  const alternar = (chave: string) => {
    setFechadas((antes) => {
      const novas = new Set(antes);
      if (novas.has(chave)) novas.delete(chave);
      else novas.add(chave);
      try {
        window.localStorage.setItem(CHAVE_DAS_SECOES, JSON.stringify([...novas]));
      } catch {
        // Sem armazenamento a escolha vale só para a página aberta.
      }
      return novas;
    });
  };
  return [fechadas, alternar];
}

/**
 * O menu em seções do design system (issue #2462, PLATAFORMA.md 3.1 e 3.2,
 * `menuNovo` e `rodapeNovo` do site de referência), igual no computador e na
 * gaveta do celular: logotipo, Buscar (Ctrl K), Início, as seções com título
 * que recolhem, contadores, e o rodapé fixo com Notificar incidente, Manual,
 * recolher, "desenvolvido por VITTA", a versão e o cartão da pessoa. Só a
 * lista do meio rola. Um só elemento branco: o item da tela aberta, ou o
 * grupo fechado que o guarda.
 */
export function MenuDoVisualNovo({ variant = "desktop", onNavigate, contadores, onAbrirAssistente }: Props) {
  const pathname = usePathname();
  const { participante } = useCurrentParticipante();
  const [preferenciaRecolhido, alternarRecolhido] = useMenuRecolhido();
  // O tablet largo (768 a 1039 px) recolhe sozinho (PLATAFORMA.md 2.3).
  const telaAbaixoDoComputador = useTelaAbaixoDoComputador();
  const noComputador = variant === "desktop";
  const recolhidoPelaLargura = noComputador && telaAbaixoDoComputador;
  const [buscando, setBuscando] = useState(false);
  // Recolhido, a busca abre o menu antes de mostrar o campo.
  const recolhido = noComputador && (preferenciaRecolhido || recolhidoPelaLargura) && !buscando;
  const [secoesFechadas, alternarSecao] = useSecoesFechadas();
  const [gruposAbertos, setGruposAbertos] = useState<Record<string, boolean>>({});
  const [emBreveAberto, setEmBreveAberto] = useState<string | null>(null);
  const idDoMenu = useId();
  const listaRef = useRef<HTMLElement>(null);

  const secoes = secoesDoMenu(participante);
  const ativo = ativoDasSecoes(secoes, pathname);
  const inicio = isSecretaria(participante) ? "/secretaria" : "/inicio";

  // Ctrl K (Cmd K no Mac) abre a busca de qualquer tela. Só o menu do
  // computador ouve: a gaveta está montada junto, escondida.
  useEffect(() => {
    if (!noComputador) return;
    const aoApertar = (evento: KeyboardEvent) => {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "k") {
        evento.preventDefault();
        setBuscando(true);
      }
    };
    document.addEventListener("keydown", aoApertar);
    return () => document.removeEventListener("keydown", aoApertar);
  }, [noComputador]);

  // Trocar de tela fecha a busca; o item ativo fica à vista (PLATAFORMA.md 3.2).
  useEffect(() => {
    setBuscando(false);
  }, [pathname]);
  useEffect(() => {
    if (listaRef.current) rolarOMenuAteOAtivo(listaRef.current);
  }, [pathname, buscando]);

  const nivel = (profundidade: number) => (profundidade === 0 ? "item" : "subitem");

  const link = (item: NavItem, profundidade: number) => {
    const Icone = item.icon;
    const marcado = item.href === ativo;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          title={recolhido ? item.label : undefined}
          aria-current={marcado ? "page" : undefined}
          data-item-menu={nivel(profundidade)}
          data-menu-ativo={marcado ? "" : undefined}
          className="flex w-full items-center gap-3"
        >
          <Icone
            className={profundidade === 0 ? "w-[18px] h-[18px] shrink-0" : "w-4 h-4 shrink-0"}
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <span className={recolhido ? "sr-only" : "min-w-0 flex-1"}>{item.label}</span>
          {item.contador && <ContadorDoMenu chave={item.contador} contadores={contadores} />}
        </Link>
      </li>
    );
  };

  const emBreve = (item: NavItem) => {
    const aberto = emBreveAberto === item.href;
    const idDaExplicacao = `${idDoMenu}-${item.href}`;
    return (
      <li key={item.href}>
        <button
          type="button"
          aria-disabled="true"
          aria-expanded={aberto}
          aria-describedby={idDaExplicacao}
          onClick={() => setEmBreveAberto(aberto ? null : item.href)}
          data-item-menu="subitem"
          data-em-breve=""
          className="flex w-full items-center gap-2 text-left"
        >
          <span className="min-w-0 flex-1">{item.label}</span>
          <span data-selo-em-breve="">Em breve</span>
        </button>
        <p id={idDaExplicacao} hidden={!aberto} data-explicacao-do-menu="" className="px-3 pb-2">
          {item.emBreve}
        </p>
      </li>
    );
  };

  // O grupo (PLATAFORMA.md 3.2): o clique abre a lista e leva ao primeiro
  // subitem, porque um clique sempre muda a tela; quem só abre ou fecha a
  // lista é a seta ao lado. Com a tela aberta dentro dele, fechado, o grupo
  // inteiro é o elemento branco; aberto, só o rótulo fica claro.
  const grupo = (item: NavItem) => {
    const Icone = item.icon;
    const filhos = folhas(item, 0);
    const comAtivo = ativo !== null && filhos.some(({ item: f }) => f.href === ativo);
    const aberto = gruposAbertos[item.href] ?? comAtivo;
    const nome = item.nomeCompleto ?? item.label;
    return (
      <li key={item.href}>
        <div className="relative">
          <Link
            href={filhos[0]?.item.href ?? item.href}
            aria-expanded={aberto}
            aria-label={item.nomeCompleto}
            title={item.nomeCompleto}
            data-item-menu="item"
            data-grupo-do-menu=""
            data-grupo-com-ativo={comAtivo ? "" : undefined}
            data-menu-ativo={comAtivo && !aberto ? "" : undefined}
            onClick={() => {
              setGruposAbertos((antes) => ({ ...antes, [item.href]: true }));
              onNavigate?.();
            }}
            className="flex w-full items-center gap-3 pr-10"
          >
            <Icone className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span className="min-w-0 flex-1">{item.label}</span>
            {item.contador && <ContadorDoMenu chave={item.contador} contadores={contadores} />}
          </Link>
          <button
            type="button"
            aria-label={`Lista de ${nome}`}
            aria-expanded={aberto}
            data-abre-grupo=""
            onClick={() => setGruposAbertos((antes) => ({ ...antes, [item.href]: !aberto }))}
            className="absolute inset-y-0 right-1 flex items-center px-2 cursor-pointer"
          >
            {aberto ? (
              <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            )}
          </button>
        </div>
        {aberto && (
          <ul data-subitens-do-menu="" className="flex flex-col gap-1">
            {item.subItems!.map((sub) => (sub.emBreve ? emBreve(sub) : link(sub, 1)))}
          </ul>
        )}
      </li>
    );
  };

  const secao = (s: SecaoDoMenu) => {
    // Recolhido, os ícones de cada seção aparecem sempre, sem os grupos.
    if (recolhido) {
      return (
        <div key={s.chave} data-secao-do-menu={s.chave}>
          {s.titulo && <hr data-divisa-da-secao="" aria-hidden="true" />}
          <ul className="flex flex-col gap-1">
            {s.itens.flatMap((item) => folhas(item, 0)).map(({ item }) => link(item, 0))}
          </ul>
        </div>
      );
    }
    const fechada = Boolean(s.titulo) && secoesFechadas.has(s.chave);
    return (
      <div key={s.chave} data-secao-do-menu={s.chave}>
        {s.titulo && (
          <button
            type="button"
            data-titulo-da-secao=""
            aria-expanded={!fechada}
            onClick={() => alternarSecao(s.chave)}
            className="flex w-full items-center justify-between text-left"
          >
            <span>{s.titulo}</span>
            {fechada ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
        <ul hidden={fechada} className="flex flex-col gap-1">
          {s.itens.map((item) => (item.subItems ? grupo(item) : link(item, 0)))}
        </ul>
      </div>
    );
  };

  const corpo = (
    <>
      <div data-menu-topo="" className="flex shrink-0 items-center">
        <Link href={inicio} onClick={onNavigate} aria-label="Início" className="block">
          {recolhido ? <SimboloDaMarca /> : <Logo variant="white" size="sm" />}
        </Link>
      </div>

      <nav ref={listaRef} aria-label="Menu principal" data-menu-rolagem="" className="flex-1 overflow-y-auto overflow-x-hidden">
        {buscando ? (
          <BuscaDoMenu
            telas={telasDaBusca(secoes)}
            deQuem={participante?.id ?? ""}
            comFila={!isSecretaria(participante)}
            aoFechar={() => setBuscando(false)}
            onNavigate={onNavigate}
          />
        ) : (
          <>
            <button
              type="button"
              data-item-menu="item"
              data-botao-buscar=""
              aria-keyshortcuts="Control+K Meta+K"
              title={recolhido ? "Buscar (Ctrl K)" : undefined}
              onClick={() => setBuscando(true)}
              className="flex w-full items-center gap-3 text-left"
            >
              <Search className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span className={recolhido ? "sr-only" : "min-w-0 flex-1"}>Buscar</span>
              {!recolhido && <kbd aria-hidden="true">Ctrl K</kbd>}
            </button>
            {secoes.map(secao)}
          </>
        )}
      </nav>

      <div data-rodape-do-menu="" className="flex shrink-0 flex-col">
        <ul className="flex flex-col">{link(ITEM_DE_NOTIFICAR, 0)}</ul>
        <div data-linha-de-baixo="" className={`flex items-center gap-1 ${recolhido ? "flex-col" : ""}`}>
          <ul className="min-w-0 flex-1">{link(ITEM_DO_MANUAL, 1)}</ul>
          {!noComputador && onAbrirAssistente && (
            <button
              type="button"
              data-item-menu="subitem"
              onClick={() => {
                onNavigate?.();
                onAbrirAssistente();
              }}
              className="flex items-center gap-2"
            >
              <Bot className="w-4 h-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span>Assistente</span>
            </button>
          )}
          {noComputador && !recolhidoPelaLargura && (
            <button
              type="button"
              data-item-menu="subitem"
              data-botao-recolher=""
              onClick={alternarRecolhido}
              aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
              title={recolhido ? "Expandir menu" : "Recolher menu"}
              aria-expanded={!recolhido}
              className="flex items-center justify-center"
            >
              {recolhido ? (
                <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
        {!recolhido && (
          <p data-desenvolvido-por="" className="flex items-center gap-2">
            <span>desenvolvido por</span>
            <LogotipoVitta />
          </p>
        )}
        {!recolhido && (
          <p data-versao-do-app="">
            <span aria-label={`Versão ${VERSAO}`}>v{VERSAO}</span>
          </p>
        )}
        {participante && (
          <CartaoDaPessoa
            nome={participante.nome_completo}
            cargo={participante.cargo}
            recolhido={recolhido}
            onNavigate={onNavigate}
          />
        )}
      </div>
    </>
  );

  if (noComputador) {
    return (
      <aside
        data-menu-lateral=""
        data-recolhido={recolhido ? "" : undefined}
        className="hidden md:flex flex-col shrink-0"
      >
        {corpo}
      </aside>
    );
  }
  return (
    <div data-menu-lateral="" data-menu-da-gaveta="" className="flex h-full flex-col">
      {corpo}
    </div>
  );
}

/** O símbolo dos dois arcos, no lugar do logotipo com o menu recolhido. */
function SimboloDaMarca() {
  return (
    <svg data-simbolo-da-marca="" role="img" aria-label="Hospital São Matheus" width="40" height="22" viewBox="0 0 46 24">
      <path d="M3 22A10 10 0 0 1 23 22" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
      <path
        d="M19 22A12 12 0 0 1 43 22"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
        opacity=".7"
      />
    </svg>
  );
}

/** O logotipo da VITTA, do pé do menu do site de referência. */
function LogotipoVitta() {
  return (
    <svg viewBox="40 36 930 125" role="img" aria-label="VITTA" width="54" height="8" fill="currentColor">
      <path d="M40 40 L64 40 L122 127 L180 40 L204 40 L134 151 C126 159 118 159 110 151 Z" />
      <path d="M279 40 L301 40 L301 157 L279 157 Z" />
      <path d="M385 40 L525 40 L525 62 L385 62 Z" />
      <path d="M444 40 L466 40 L466 157 L444 157 Z" />
      <path d="M610 40 L750 40 L750 62 L610 62 Z" />
      <path d="M669 40 L691 40 L691 157 L669 157 Z" />
      <path d="M810 157 L874 47 C882.667 33.667 891.333 33.667 900 47 L964 157 L939 157 L887 68 L835 157 Z" />
      <path d="M864 157 C864 140 874 133 887 133 C900 133 910 140 910 157 Z" />
    </svg>
  );
}

// O esmaecimento nas pontas da área que rola (globals.css, data-menu-rolagem).
const ESMAECIMENTO_DO_MENU = 16;

/**
 * Desce ou sobe a área que rola do menu até o elemento branco caber inteiro,
 * fora do esmaecimento das pontas. Mexe só no `scrollTop` dela: o
 * `scrollIntoView` rolaria também a página.
 */
function rolarOMenuAteOAtivo(area: HTMLElement) {
  const ativo = area.querySelector<HTMLElement>("[data-menu-ativo]");
  if (!ativo) return;
  const caixa = area.getBoundingClientRect();
  const alvo = ativo.getBoundingClientRect();
  if (alvo.top < caixa.top + ESMAECIMENTO_DO_MENU) {
    area.scrollTop -= caixa.top + ESMAECIMENTO_DO_MENU - alvo.top;
  } else if (alvo.bottom > caixa.bottom - ESMAECIMENTO_DO_MENU) {
    area.scrollTop += alvo.bottom - (caixa.bottom - ESMAECIMENTO_DO_MENU);
  }
}
