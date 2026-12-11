"use client";

/**
 * MINHA VEZ no visual novo (issue #2410, PRD #2342): a faixa do módulo e,
 * abaixo das abas, duas colunas. Na larga, a tabela "Esperando você"; na
 * estreita, "O que fazer agora" (o caso que vence antes, com o prazo em
 * número grande) e os Atalhos. No celular a ordem é a mesma do código:
 * tabela, O que fazer agora, Atalhos. A ordem dos casos é a do servidor.
 *
 * Com o Termo pendente, sem cartões de número e sem casos: só o cartão do
 * Termo.
 */

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, BookOpen, ClipboardList, FileText, Inbox, Loader2, Users } from "lucide-react";

import { AtalhoRapido } from "@/components/ui/AtalhoRapido";
import { Aviso } from "@/components/ui/Aviso";
import { classeDoBotao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { CartaoDeApoio, OQueFazerAgora } from "@/components/ui/OQueFazerAgora";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import { chamarComite, rotuloDaEtapa, type ItemDaMinhaVez } from "@/lib/conduta/comite";
import {
  ENDERECO_DA_TELA,
  fraseDaMinhaVez,
  legendaDoPrazoGrande,
  prazoGrande,
  rotuloCurtoDoRito,
} from "@/lib/conduta/modulo";

import { colunasDoComite, enderecoDoCaso, SECUNDARIO } from "./TabelaDoComite";
import { useTelasDoComite } from "./TelasDoComite";
import { AvisoDeSigilo, CARTAO_BRANCO, CorpoDoComite, TopoDoComite } from "./TopoDoComite";

interface RespostaDaMinhaVez {
  itens: ItemDaMinhaVez[];
  termo_pendente?: boolean;
  ve_a_fila_do_comite?: boolean;
  aviso_da_fila_do_comite?: string | null;
}

const TITULO_DO_CARTAO: CSSProperties = {
  margin: 0,
  font: "var(--texto-titulo-secao)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-titulo)",
};

/** O botão "Guia dos ritos" da faixa: claro, sobre o azul; largura total no celular. */
function AcaoDoGuia() {
  return (
    <Link href={ENDERECO_DA_TELA.guia} className={classeDoBotao({ variante: "clara", className: "max-md:w-full" })}>
      Guia dos ritos
    </Link>
  );
}

/** A ação inteira cabe em até duas linhas num botão estreito, como na referência. */
const ACAO_EM_DUAS_LINHAS = {
  whiteSpace: "normal",
  height: "auto",
  minHeight: "var(--altura-botao-linha)",
  paddingBlock: "var(--espaco-1)",
  textAlign: "center",
} as const;

const COLUNAS: ColunaDaTabela<ItemDaMinhaVez>[] = [
  ...colunasDoComite<ItemDaMinhaVez>((item) =>
    item.rito === "especial" ? <span style={SECUNDARIO}>Rota Especial</span> : null,
  ),
  {
    chave: "acao",
    titulo: "Ação",
    tipo: "acao",
    celula: (item) => (
      <Link
        href={enderecoDoCaso(item.id)}
        data-variante="contorno"
        className={classeDoBotao({
          variante: "contorno",
          tamanho: "linha",
          className: "md:max-w-40 max-md:w-full max-md:min-h-[var(--altura-botao-celular)]",
        })}
        style={ACAO_EM_DUAS_LINHAS}
      >
        {item.acao}
      </Link>
    ),
  },
];

/** O cartão do Termo pendente: o único da tela, sem casos. */
function TermoPendente() {
  return (
    <section style={{ ...CARTAO_BRANCO, maxWidth: "760px" }} aria-labelledby="termo-pendente">
      <Etiqueta tom="atencao">Termo pendente</Etiqueta>
      <h2 id="termo-pendente" style={{ ...TITULO_DO_CARTAO, marginTop: "var(--espaco-3)", textTransform: "none" }}>
        Assine o Termo de sigilo para ver os casos
      </h2>
      <p style={{ margin: "var(--espaco-2) 0 0", font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>
        Ele chegou no seu e-mail profissional pela ClickSign. Depois da assinatura, os casos em que você está
        designado abrem aqui.
      </p>
      <div className="flex flex-wrap gap-(--espaco-2)" style={{ marginTop: "var(--espaco-4)" }}>
        <Link href={ENDERECO_DA_TELA.guia} className={classeDoBotao({ variante: "contorno", className: "max-md:w-full" })}>
          Ler o Guia dos ritos
        </Link>
      </div>
    </section>
  );
}

/** O caso que vence antes, no cartão lateral. */
function OMaisUrgente({ item }: { item: ItemDaMinhaVez }) {
  const vencido = item.faltam_dias !== null && item.faltam_dias < 0;
  return (
    <OQueFazerAgora
      titulo={item.acao}
      acoes={[{ rotulo: "Abrir o mais urgente", href: enderecoDoCaso(item.id) }]}
      antes={
        <>
          <p style={{ ...SECUNDARIO, marginTop: "var(--espaco-1)" }}>
            {`${item.protocolo} · ${rotuloCurtoDoRito(item.rito)} · ${rotuloDaEtapa(item.etapa)}`}
          </p>
          <p
            data-prazo-grande=""
            data-vencido={vencido ? "" : undefined}
            style={{
              margin: "var(--espaco-3) 0 0",
              font: "var(--texto-numero)",
              color: vencido ? "var(--cor-critico-texto)" : "var(--cor-texto-titulo)",
            }}
          >
            {prazoGrande(item.faltam_dias)}
          </p>
          <p style={{ ...SECUNDARIO, marginTop: 0 }}>{legendaDoPrazoGrande(item.faltam_dias)}</p>
        </>
      }
    />
  );
}

/** Os atalhos para as telas que a pessoa abre. */
function Atalhos() {
  const telas = useTelasDoComite();
  const atalhos = [
    { tela: "casos", rotulo: "Casos", icone: <ClipboardList size={20} /> },
    { tela: "recomendacoes", rotulo: "Recomendações", icone: <FileText size={20} /> },
    { tela: "membros", rotulo: "Membros", icone: <Users size={20} /> },
    { tela: "guia", rotulo: "Guia dos ritos", icone: <BookOpen size={20} /> },
  ] as const;
  const visiveis = atalhos.filter((a) => telas[a.tela]);
  if (visiveis.length === 0) return null;
  return (
    <CartaoDeApoio rotulo="Atalhos" titulo>
      <nav aria-label="Atalhos do Comitê" className="flex flex-col gap-(--espaco-2)">
        {visiveis.map((a) => (
          <AtalhoRapido key={a.tela} href={ENDERECO_DA_TELA[a.tela]} rotulo={a.rotulo} icone={a.icone} />
        ))}
      </nav>
    </CartaoDeApoio>
  );
}

/** A fila Gravações do Comitê sem destino (issue #2608), para quem tem o que gravar. */
function FilaDoComite({ aviso }: { aviso: string | null }) {
  return (
    <CartaoDeApoio rotulo="Fila do Comitê" texto={aviso ?? undefined}>
      <AtalhoRapido href="/comite-de-conduta/fila-do-comite" rotulo="Abrir a fila" icone={<Inbox size={20} />} />
    </CartaoDeApoio>
  );
}

export function MinhaVezNoVisualNovo() {
  const [resposta, setResposta] = useState<RespostaDaMinhaVez | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    chamarComite<RespostaDaMinhaVez>("/minha-vez")
      .then((corpo) => vivo && setResposta(corpo))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  if (resposta?.termo_pendente) {
    return (
      <>
        <TopoDoComite
          tela="minha-vez"
          titulo="Minha vez"
          situacao="Falta o seu Termo de sigilo. Sem ele, o Comitê não mostra nenhum caso."
          semNumeros
        />
        <CorpoDoComite>
          <TermoPendente />
        </CorpoDoComite>
      </>
    );
  }

  const itens = resposta?.itens ?? null;
  return (
    <>
      <TopoDoComite
        tela="minha-vez"
        titulo="Minha vez"
        situacao={itens ? fraseDaMinhaVez(itens) : ""}
        acao={<AcaoDoGuia />}
      />
      <CorpoDoComite>
        {erro ? (
          <Aviso estado="critico">{erro}</Aviso>
        ) : itens === null ? (
          <Loader2 className="w-5 h-5 animate-spin" aria-label="Carregando" />
        ) : (
          <div data-duas-colunas="" className="grid gap-(--espaco-4) lg:grid-cols-[minmax(0,1fr)_300px] items-start">
            <section aria-labelledby="esperando-voce" style={CARTAO_BRANCO}>
              <div className="flex flex-wrap items-center justify-between gap-(--espaco-3)">
                <h2 id="esperando-voce" className="inline-flex items-center gap-(--espaco-2)" style={TITULO_DO_CARTAO}>
                  <ClipboardList size={20} aria-hidden />
                  Esperando você
                </h2>
                <Link
                  href={ENDERECO_DA_TELA.casos}
                  className="inline-flex items-center gap-(--espaco-1) no-underline"
                  style={{ font: "var(--texto-rotulo)", color: "var(--cor-acao)", textTransform: "uppercase" }}
                >
                  Ver todos os casos
                  <ArrowRight size={16} aria-hidden />
                </Link>
              </div>
              <div style={{ marginTop: "var(--espaco-4)" }}>
                {itens.length === 0 ? (
                  <p style={{ margin: 0, font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
                    Nada espera você. Quando um caso chegar à sua etapa, ele aparece aqui com o prazo do rito.
                  </p>
                ) : (
                  <Tabela legenda="Esperando você" colunas={COLUNAS} linhas={itens} chaveDaLinha={(item) => item.id} />
                )}
              </div>
              <AvisoDeSigilo>
                A lista mostra só o protocolo, o rito, a etapa e o prazo. O relato aparece dentro do caso, e cada leitura
                fica na Trilha do caso.
              </AvisoDeSigilo>
            </section>
            <aside aria-label="Ao lado da lista" className="flex flex-col gap-(--espaco-4) min-w-0">
              {itens.length > 0 ? <OMaisUrgente item={itens[0]} /> : null}
              <Atalhos />
              {resposta?.ve_a_fila_do_comite ? <FilaDoComite aviso={resposta.aviso_da_fila_do_comite ?? null} /> : null}
            </aside>
          </div>
        )}
      </CorpoDoComite>
    </>
  );
}
