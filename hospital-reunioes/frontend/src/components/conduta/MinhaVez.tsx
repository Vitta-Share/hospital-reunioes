"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileSignature, Inbox, Loader2 } from "lucide-react";

import { ListaDaMinhaVez } from "@/components/conduta/ListasDoComite";
import { OQueFazerAgora } from "@/components/conduta/OQueFazerAgora";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { chamarComite, rotuloDaEtapa, textoDoPrazo, type Caixa, type ItemDaMinhaVez } from "@/lib/conduta/comite";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";

function caixaDaMinhaVez(vazia: boolean): Caixa {
  return {
    frase: "Comece pelo caso do topo: é o que vence antes.",
    botao: "ABRIR O MAIS URGENTE",
    como_fazer: [
      "A lista segue o prazo que vence antes",
      "Cada linha diz o que falta você fazer",
      "Feito o passo, o caso sai da sua lista",
    ],
    acao: "abrir",
    bloqueio: vazia ? "Não há caso esperando por você." : null,
  };
}

/**
 * O caminho para a fila Gravações do Comitê sem destino (issue #2608), só para
 * quem tem depoimento ou reunião em aberto, com o aviso do sétimo dia.
 */
function FilaDoComiteNaMinhaVez({ aviso }: { aviso: string | null }) {
  return (
    <Link
      href="/comite-de-conduta/fila-do-comite"
      className={`${CARTAO} flex gap-3 items-start px-4 py-3 hover:border-marca`}
    >
      <Inbox className={`w-5 h-5 shrink-0 ${aviso ? "text-amber-600" : "text-slate-400"}`} aria-hidden />
      <span className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-marca">FILA DO COMITÊ</span>
        {aviso && <span className="text-sm text-slate-700">{aviso}</span>}
      </span>
    </Link>
  );
}

/**
 * MINHA VEZ (issue #1824; especificação, seção 5.1): só o que depende da
 * pessoa, do mais urgente ao menos urgente. Cada linha tem protocolo, etapa,
 * ação pendente e prazo, sem nome e sem trecho de relato. A ordem vem do
 * servidor.
 *
 * Quem está no Comitê e ainda não assinou o Termo de Confidencialidade e
 * Posse (`termo_pendente`, issue #1823) vê a tela, com o aviso de que falta
 * assinar, e nenhum caso.
 */
export function MinhaVez() {
  const [itens, setItens] = useState<ItemDaMinhaVez[] | null>(null);
  const [termoPendente, setTermoPendente] = useState(false);
  const [fila, setFila] = useState<{ ve: boolean; aviso: string | null }>({ ve: false, aviso: null });
  const [erro, setErro] = useState<string | null>(null);
  const visualNovo = useVisualNovo();

  useEffect(() => {
    let vivo = true;
    chamarComite<{
      itens: ItemDaMinhaVez[];
      termo_pendente?: boolean;
      ve_a_fila_do_comite?: boolean;
      aviso_da_fila_do_comite?: string | null;
    }>("/minha-vez")
      .then((corpo) => {
        if (!vivo) return;
        setTermoPendente(Boolean(corpo.termo_pendente));
        setFila({ ve: Boolean(corpo.ve_a_fila_do_comite), aviso: corpo.aviso_da_fila_do_comite ?? null });
        setItens(corpo.itens);
      })
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  if (erro) {
    return (
      <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
        <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
        <p className="text-sm text-red-700">{erro}</p>
      </div>
    );
  }
  if (termoPendente) {
    return (
      <div role="status" className={`${CARTAO} flex gap-3 items-start px-4 py-5`}>
        <FileSignature className="w-6 h-6 shrink-0 text-amber-600" aria-hidden />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-900">Falta assinar o Termo de Confidencialidade e Posse.</p>
          <p className="text-sm text-slate-600">
            Ele chegou no seu e-mail profissional pela ClickSign. Depois da assinatura, os casos em que você está
            designado abrem aqui.
          </p>
        </div>
      </div>
    );
  }
  if (itens === null) return <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />;
  const filaDoComite = fila.ve ? <FilaDoComiteNaMinhaVez aviso={fila.aviso} /> : null;
  if (itens.length === 0) {
    return (
      <>
        <OQueFazerAgora caixa={caixaDaMinhaVez(true)} />
        {filaDoComite}
        <div className={`${CARTAO} flex flex-col items-center text-center gap-2 px-4 py-10`}>
          <CheckCircle2 className="w-8 h-8 text-slate-300" aria-hidden />
          <p className="text-sm font-semibold text-slate-900">Nada depende de você agora.</p>
        </div>
      </>
    );
  }

  if (visualNovo) {
    return (
      <>
        <OQueFazerAgora caixa={caixaDaMinhaVez(false)} href={`/comite-de-conduta/casos/${itens[0].id}`} />
        <ListaDaMinhaVez itens={itens} />
      </>
    );
  }

  return (
    <>
    <OQueFazerAgora caixa={caixaDaMinhaVez(false)} href={`/comite-de-conduta/casos/${itens[0].id}`} />
    {filaDoComite}
    <ol aria-label="O que depende de você" className="space-y-3">
      {itens.map((item) => (
        <li key={item.id}>
          <Link
            href={`/comite-de-conduta/casos/${item.id}`}
            className={`${CARTAO} flex flex-col gap-1 px-4 py-3 hover:border-marca`}
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-base font-bold text-slate-900 tabular-nums">{item.protocolo}</span>
              <span className={`text-sm font-semibold ${item.prazo_vencido ? "text-red-700" : "text-slate-700"}`}>
                {textoDoPrazo(item.faltam_dias)}
              </span>
            </span>
            <span className="text-sm text-slate-600">{rotuloDaEtapa(item.etapa)}</span>
            <span className="text-sm font-semibold text-marca">{item.acao}</span>
          </Link>
        </li>
      ))}
    </ol>
    </>
  );
}
