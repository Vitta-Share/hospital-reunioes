"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, FileSignature, Inbox, Lock } from "lucide-react";

import { Abas, type AbaDeLink } from "@/components/ui/Abas";
import { useCurrentParticipante } from "@/hooks/useCurrentParticipante";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { CabecalhoDoCaso } from "@/components/ui/CabecalhoDoCaso";
import { chamarNsp } from "@/lib/seguranca-do-paciente/membros";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

/** Para onde o link do alto da tela volta (issue #2249). */
export interface VoltarDoNucleo {
  href: string;
  texto: string;
}

const VOLTAR_PADRAO: VoltarDoNucleo = { href: "/seguranca-do-paciente", texto: "Núcleo de Segurança do Paciente" };

/**
 * As telas do Núcleo, que o menu de hoje lista no subgrupo Núcleo. No menu em
 * seções do visual novo o Núcleo é um subitem só (issue #2462): a troca entre
 * elas fica nestas abas, no alto de cada uma.
 */
const TELAS_DO_NUCLEO: readonly AbaDeLink[] = [
  { id: "membros", rotulo: "Membros", href: "/seguranca-do-paciente/membros" },
  { id: "documentos", rotulo: "Documentos", href: "/seguranca-do-paciente/documentos" },
  { id: "capacitacoes", rotulo: "Capacitações", href: "/seguranca-do-paciente/capacitacoes" },
  { id: "agenda", rotulo: "Agenda regulatória", href: "/seguranca-do-paciente/agenda" },
];

/**
 * As abas do Núcleo, só com a chave ligada. Com ela desligada a tela não
 * pergunta nem pelo endereço, e fica como hoje.
 */
function AbasDoNucleo() {
  return useVisualNovo() ? <AbasDaTelaAberta /> : null;
}

/** As abas, numa tela do Núcleo; fora delas, nada. */
function AbasDaTelaAberta() {
  const pathname = usePathname() ?? "";
  const atual = TELAS_DO_NUCLEO.find((tela) => pathname === tela.href || pathname.startsWith(`${tela.href}/`));
  if (!atual) return null;
  return (
    <div className="mb-5">
      <Abas variante="link" rotulo="Telas do Núcleo" abas={TELAS_DO_NUCLEO} atual={atual.id} />
    </div>
  );
}

interface MeuTermo {
  pendente: boolean;
  documento_url: string | null;
}

/** O Termo pendente de quem não tem a tela liberada (issue #1768). */
function useMeuTermo(perguntar: boolean): MeuTermo | null {
  const [termo, setTermo] = useState<MeuTermo | null>(null);
  useEffect(() => {
    if (!perguntar) return;
    let vivo = true;
    chamarNsp<MeuTermo>("/api/nsp/meu-termo")
      .then((corpo) => vivo && setTermo(corpo))
      .catch(() => vivo && setTermo(null));
    return () => {
      vivo = false;
    };
  }, [perguntar]);
  return termo;
}

/** A faixa das telas bloqueadas para quem ainda não assinou o Termo. */
function FaixaDoTermo({ documentoUrl }: { documentoUrl: string | null }) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 flex flex-col sm:flex-row gap-3 sm:items-center px-4 py-4">
      <FileSignature className="w-5 h-5 shrink-0 text-amber-700" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-amber-900">Assine o Termo de Adesão para liberar este acesso</p>
        <p className="text-sm text-amber-800 mt-0.5">
          {documentoUrl
            ? "O link para assinar foi para o seu e-mail."
            : "O documento ainda não saiu. Fale com a Presidência do Núcleo."}
        </p>
      </div>
      {documentoUrl && (
        <a
          href={documentoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
        >
          Abrir o Termo de Adesão
        </a>
      )}
    </div>
  );
}

/** A tela que não está liberada para quem a abriu. */
function TelaTrancada() {
  return (
    <div className={`${CARTAO} flex gap-3 items-start px-4 py-4`}>
      <Lock className="w-5 h-5 shrink-0 text-slate-400" aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900">Esta tela ainda não está liberada para você.</p>
        <p className="text-sm text-slate-600 mt-0.5">
          Quem está no Núcleo libera as telas ao assinar o Termo de Adesão.
        </p>
      </div>
    </div>
  );
}

interface Props {
  titulo: string;
  /** A linha no topo dizendo o que fazer ali (seção 17 da especificação). */
  orientacao: string;
  /** O recurso da permissão efetiva que abre a tela (ADR 0095). Com uma
   * lista, qualquer um deles abre. */
  recurso: string | readonly string[];
  /** O conteúdo da tela. Sem ele, o estado vazio. */
  children?: ReactNode;
  /** A tela de duas colunas (a triagem, issue #1992) ocupa mais largura. */
  larga?: boolean;
  /** O link de voltar no alto (issue #2249): por padrão, a Visão geral do
   * Núcleo. `null` tira o link (a própria Visão geral, a triagem do caso). */
  voltar?: VoltarDoNucleo | null;
  /**
   * A página de um caso (issue #2408): no visual novo, o conteúdo desenha o
   * cabeçalho do caso e ocupa a largura da tela. Fora dele, ou para quem não
   * tem a tela liberada, a moldura de sempre.
   */
  paginaDeCaso?: boolean;
}

/**
 * A moldura de toda tela de Segurança do Paciente (issue #1765): título,
 * linha de orientação e o conteúdo, ou o estado vazio enquanto a fatia da tela
 * não chega.
 *
 * Quem decide o acesso é o servidor: o layout já barrou quem não entra no
 * módulo, e cada rota da API barra o recurso dela. Aqui a tela só deixa de se
 * mostrar a quem não tem o recurso (o membro sem Termo, por exemplo, não abre
 * Membros), em vez de mostrar uma tela que a API vai recusar. Quem ainda não
 * assinou o Termo vê, no lugar da recusa, a faixa com o documento pendente
 * (issue #1768).
 */
export function TelaDoNucleo({
  titulo,
  orientacao,
  recurso,
  children,
  larga = false,
  voltar = VOLTAR_PADRAO,
  paginaDeCaso = false,
}: Props) {
  const visualNovo = useVisualNovo();
  const { participante } = useCurrentParticipante();
  const aceitos = typeof recurso === "string" ? [recurso] : recurso;
  const liberada = participante?.recursos_nsp?.some((r) => aceitos.includes(r)) ?? false;
  const meuTermo = useMeuTermo(Boolean(participante) && !liberada);

  if (visualNovo && paginaDeCaso && liberada) return <>{children}</>;
  if (visualNovo && paginaDeCaso && voltar) {
    return (
      <div data-pagina-do-caso="" className="min-w-0">
        <CabecalhoDoCaso voltar={voltar} titulo={titulo} detalhe={orientacao} />
        <div className="px-5 md:px-6 lg:px-8 py-(--espaco-6) min-w-0">
          {participante && meuTermo?.pendente ? (
            <FaixaDoTermo documentoUrl={meuTermo.documento_url} />
          ) : participante ? (
            <TelaTrancada />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={`p-4 md:p-8 ${larga ? "max-w-6xl" : "max-w-3xl"} mx-auto w-full`}>
      {voltar && (
        <Link
          href={voltar.href}
          className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-2"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {voltar.texto}
        </Link>
      )}
      <h1 className="text-2xl font-bold text-slate-900">{titulo}</h1>
      <p className="text-slate-500 text-sm mt-0.5 mb-5">{orientacao}</p>
      <AbasDoNucleo />

      {participante && !liberada && meuTermo?.pendente ? (
        <FaixaDoTermo documentoUrl={meuTermo.documento_url} />
      ) : participante && !liberada ? (
        <TelaTrancada />
      ) : (
        (children ?? (
          <div className={`${CARTAO} flex flex-col items-center text-center gap-2 px-4 py-10`}>
            <Inbox className="w-8 h-8 text-slate-300" aria-hidden />
            <p className="text-sm font-semibold text-slate-900">Nada por aqui ainda.</p>
            <p className="text-sm text-slate-600">Esta tela chega nas próximas entregas do módulo.</p>
          </div>
        ))
      )}
    </div>
  );
}
