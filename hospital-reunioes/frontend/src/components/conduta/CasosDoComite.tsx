"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { AlertCircle, Inbox, Loader2 } from "lucide-react";

import { Botao } from "@/components/ui/Botao";
import { Select } from "@/components/ui/Select";

import { PedidosDeAfastamento } from "@/components/conduta/AfastamentoCautelar";
import { ListaDosCasos } from "@/components/conduta/ListasDoComite";
import { OQueFazerAgora } from "@/components/conduta/OQueFazerAgora";
import { ContagemDaRotaEspecialNaLista } from "@/components/conduta/RotaEspecial";
import {
  RITOS,
  SITUACOES,
  chamarComite,
  rotuloDaEtapa,
  rotuloDoRito,
  textoDoPrazo,
  type CasoDaLista,
} from "@/lib/conduta/comite";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { useVisualNovo } from "@/hooks/useVisualNovo";

const CARTAO = "bg-white rounded-2xl border border-border shadow-premium";
const CAIXA_DOS_CASOS = {
  frase: "Filtre por situação e rito e abra o caso pelo protocolo.",
  botao: "VER O QUE DEPENDE DE MIM",
  como_fazer: [
    "Escolha a situação e o rito",
    "Abra o caso pelo protocolo",
    "Prazo vencido fica marcado na lista",
  ],
  acao: "minha_vez",
  bloqueio: null,
};

/**
 * Casos (issue #1824; especificação, seção 5.2): todos os casos a que a
 * pessoa tem acesso, com filtro por situação e rito. Sem nome e sem trecho de
 * relato: a lista mostra protocolo, rito, etapa e prazo.
 */
export function CasosDoComite() {
  const [situacao, setSituacao] = useState("");
  const [rito, setRito] = useState("");
  const idDaSituacao = useId();
  const idDoRito = useId();
  const [casos, setCasos] = useState<CasoDaLista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const visualNovo = useVisualNovo();
  const telaEstreita = useTelaEstreita();
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const idDosFiltros = useId();
  // No visual novo, o celular guarda os filtros atrás do botão "Filtros", para
  // o primeiro caso aparecer logo (`PLATAFORMA.md` 5.1).
  const filtrosAtras = visualNovo && telaEstreita;

  useEffect(() => {
    let vivo = true;
    const consulta = new URLSearchParams();
    if (situacao) consulta.set("situacao", situacao);
    if (rito) consulta.set("rito", rito);
    const sufixo = consulta.toString() ? `?${consulta}` : "";
    setCasos(null);
    chamarComite<{ casos: CasoDaLista[] }>(`/casos${sufixo}`)
      .then((corpo) => vivo && setCasos(corpo.casos))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [situacao, rito]);

  return (
    <div className="space-y-4">
      <OQueFazerAgora caixa={CAIXA_DOS_CASOS} href="/comite-de-conduta" />
      <ContagemDaRotaEspecialNaLista />
      <PedidosDeAfastamento />
      {filtrosAtras && (
        <Botao
          variante="contorno"
          aria-expanded={filtrosAbertos}
          aria-controls={idDosFiltros}
          onClick={() => setFiltrosAbertos((aberto) => !aberto)}
          className="w-full"
        >
          Filtros
        </Botao>
      )}
      {(!filtrosAtras || filtrosAbertos) && (
        <div id={idDosFiltros} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="text-sm font-semibold text-slate-700 space-y-1">
            <label htmlFor={idDaSituacao}>Situação</label>
            <Select
              id={idDaSituacao}
              value={situacao}
              onChange={setSituacao}
              options={[{ value: "", label: "Todas" }, ...SITUACOES.map((s) => ({ value: s.valor, label: s.rotulo }))]}
            />
          </div>
          <div className="text-sm font-semibold text-slate-700 space-y-1">
            <label htmlFor={idDoRito}>Rito</label>
            <Select
              id={idDoRito}
              value={rito}
              onChange={setRito}
              options={[
                { value: "", label: "Todos" },
                ...RITOS.map((r) => ({ value: r.valor, label: r.rotulo })),
                { value: "sem_rito", label: "Sem rito ainda" },
              ]}
            />
          </div>
        </div>
      )}

      {erro ? (
        <div role="alert" className={`${CARTAO} flex gap-2 items-start px-4 py-4`}>
          <AlertCircle className="w-5 h-5 shrink-0 text-red-500" aria-hidden />
          <p className="text-sm text-red-700">{erro}</p>
        </div>
      ) : casos === null ? (
        <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-label="Carregando" />
      ) : casos.length === 0 ? (
        <div className={`${CARTAO} flex flex-col items-center text-center gap-2 px-4 py-10`}>
          <Inbox className="w-8 h-8 text-slate-300" aria-hidden />
          <p className="text-sm font-semibold text-slate-900">Nenhum caso com esse filtro.</p>
        </div>
      ) : visualNovo ? (
        <ListaDosCasos casos={casos} />
      ) : (
        <ul aria-label="Casos" className="space-y-3">
          {casos.map((caso) => (
            <li key={caso.id}>
              <Link
                href={`/comite-de-conduta/casos/${caso.id}`}
                className={`${CARTAO} flex flex-col gap-1 px-4 py-3 hover:border-marca`}
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-base font-bold text-slate-900 tabular-nums">{caso.protocolo}</span>
                  <span className={`text-sm font-semibold ${caso.prazo_vencido ? "text-red-700" : "text-slate-700"}`}>
                    {textoDoPrazo(caso.faltam_dias, caso.situacao === "encerrado")}
                  </span>
                </span>
                <span className="text-sm text-slate-600">
                  {`${rotuloDoRito(caso.rito)}, ${rotuloDaEtapa(caso.etapa).toLowerCase()}`}
                </span>
                {caso.prazo_vencido && (
                  <span className="text-xs font-semibold text-red-700">Prazo vencido registrado</span>
                )}
                {caso.eliminado_em && (
                  <span className="text-xs font-semibold text-slate-600">
                    Guarda vencida: conteúdo eliminado, elimine o envelope de papel
                  </span>
                )}
                {caso.origem === "ouvidoria" && (
                  <span className="text-xs font-semibold text-slate-600">Origem: Ouvidoria</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
