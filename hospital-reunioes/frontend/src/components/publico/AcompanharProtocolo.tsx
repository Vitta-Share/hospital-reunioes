"use client";

/**
 * O Acompanhar único das telas públicas (issue #2463, PRD #2342,
 * `T.acompanhar` do protótipo): uma página para a Ouvidoria e o Núcleo de
 * Segurança do Paciente. O tipo sai do formato do protocolo que o app já gera
 * (o da Ouvidoria é "2026-0042", o do Núcleo começa com "NSP-"), e a tela chama
 * o endpoint público de acompanhamento de cada módulo, sem mudança no
 * backend. A mesma recusa do servidor vale para todo dado que não confere.
 *
 * Só existe no visual novo: sem a chave, `/acompanhar` e
 * `/notificar/acompanhar` ficam como hoje.
 */

import { useEffect, useState } from "react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import {
  PerguntasDeEsclarecimento,
  usePerguntasDeEsclarecimento,
  type ChaveDoAcompanhamento,
} from "@/components/seguranca-do-paciente/PerguntasDeEsclarecimento";

import { BlocoPublico, CLASSE_DO_LINK_DO_PE, CLASSE_DO_ROTULO_PUBLICO, CartaoDePasso } from "./CartaoDePasso";
import { CascaPublica } from "./CascaPublica";
import { OpcoesGrandes } from "./OpcoesGrandes";

export type ModuloDoProtocolo = "ouvidoria" | "nsp";

/** O módulo do protocolo, pelo formato que o app gera; `null` quando não é de nenhum dos dois. */
export function tipoDoProtocolo(protocolo: string): ModuloDoProtocolo | null {
  const limpo = protocolo.trim();
  if (/^NSP-/i.test(limpo)) return "nsp";
  if (/^\d{4}-\d+$/.test(limpo)) return "ouvidoria";
  return null;
}

interface DoModulo {
  nome: string;
  ajuda: string;
  endpoint: string;
  etapas: string[];
  /** O estado que o servidor devolve, na etapa da linha. */
  etapaDoEstado: Record<string, number>;
  /** O que o estado quer dizer, no bloco da última movimentação. */
  significado: Record<string, string>;
  naoEncontrado: string;
}

const MODULOS: Record<ModuloDoProtocolo, DoModulo> = {
  ouvidoria: {
    nome: "Ouvidoria",
    ajuda: "Protocolo da Ouvidoria.",
    endpoint: "/api/ouvidoria/publico/acompanhamento",
    etapas: ["Recebida", "Com a área", "Respondida", "Encerrada"],
    etapaDoEstado: { Recebida: 0, "Em análise": 1, Respondida: 2, Encerrada: 3 },
    significado: {
      Recebida: "A Ouvidoria recebeu e está lendo o seu relato.",
      "Em análise": "A área do hospital está apurando o que aconteceu. Assim que a resposta chegar, ela aparece aqui.",
      Respondida: "A área respondeu, e a Ouvidoria está conferindo.",
      Encerrada: "O caso terminou, e a resposta está aqui embaixo.",
    },
    naoEncontrado: "Não encontramos uma manifestação com esses dados.",
  },
  nsp: {
    nome: "Notificação ao Núcleo de Segurança do Paciente",
    ajuda: "Notificação ao Núcleo de Segurança do Paciente.",
    endpoint: "/api/nsp/publico/acompanhamento",
    etapas: ["Recebida", "Em análise", "Em ação", "Concluída"],
    etapaDoEstado: { Recebida: 0, "Em análise": 1, Concluída: 3 },
    significado: {
      Recebida: "O Núcleo recebeu e vai ler o seu relato. Obrigado por notificar: é assim que o hospital fica mais seguro.",
      "Em análise": "O Núcleo está analisando o que aconteceu.",
      Concluída: "O Núcleo terminou de tratar a notificação.",
    },
    naoEncontrado: "Não encontramos uma notificação com esses dados.",
  },
};

interface Situacao {
  protocolo: string;
  estado: string;
  ultima_movimentacao?: string | null;
  resposta?: string | null;
  orientacao?: string | null;
}

type Jeito = "anonimo" | "identificado";

function formatarData(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
}

export function AcompanharProtocolo() {
  const [protocolo, setProtocolo] = useState("");
  const [jeito, setJeito] = useState<Jeito>("anonimo");
  const [chave, setChave] = useState("");
  const [consultando, setConsultando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ modulo: ModuloDoProtocolo; situacao: Situacao; chave: ChaveDoAcompanhamento } | null>(
    null,
  );

  // O protocolo que a tela final manda no link ("Acompanhar o caso").
  useEffect(() => {
    const vindo = new URLSearchParams(window.location.search).get("protocolo");
    if (vindo) setProtocolo(vindo);
  }, []);

  const tipo = tipoDoProtocolo(protocolo);

  async function consultar(evento: React.FormEvent) {
    evento.preventDefault();
    if (consultando) return;
    setErro(null);
    if (!tipo) {
      setErro("Não reconhecemos esse protocolo. O da Ouvidoria é como 2026-0042; o do Núcleo começa com NSP.");
      return;
    }
    if (!chave.trim()) {
      setErro(jeito === "anonimo" ? "Escreva o código de acompanhamento." : "Escreva o e-mail ou o telefone que você deixou.");
      return;
    }
    const modulo = MODULOS[tipo];
    const corpo: ChaveDoAcompanhamento =
      jeito === "anonimo"
        ? { protocolo: protocolo.trim(), codigo: chave.trim() }
        : { protocolo: protocolo.trim(), contato: chave.trim() };
    setConsultando(true);
    try {
      const res = await fetch(modulo.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      if (res.status === 429) {
        setErro("Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.");
        return;
      }
      if (res.status === 404) {
        const { detail } = (await res.json().catch(() => ({}))) as { detail?: string };
        setErro(detail ?? modulo.naoEncontrado);
        return;
      }
      if (!res.ok) {
        setErro("Não foi possível consultar agora. Tente novamente em instantes.");
        return;
      }
      setResultado({ modulo: tipo, situacao: (await res.json()) as Situacao, chave: corpo });
    } catch {
      setErro("Não foi possível falar com o hospital agora. Verifique sua conexão e tente de novo.");
    } finally {
      setConsultando(false);
    }
  }

  function consultarOutro() {
    setResultado(null);
    setProtocolo("");
    setChave("");
    setErro(null);
  }

  return (
    <CascaPublica
      classeDeHoje=""
      titulo="Acompanhar"
      proposito="Cuidar bem."
      apoio="Veja em que pé está a sua manifestação ou notificação."
    >
      {resultado ? (
        <Resultado {...resultado} aoConsultarOutro={consultarOutro} />
      ) : (
        <form onSubmit={consultar} noValidate className="min-w-0">
          <CartaoDePasso
            titulo="Acompanhe o seu protocolo"
            texto="Serve para a Ouvidoria e para as notificações de incidente ao Núcleo de Segurança do Paciente."
            voltar={
              <a href="/manifestacao" className={CLASSE_DO_LINK_DO_PE}>
                Não tenho protocolo
              </a>
            }
            principal={
              <Botao type="submit" carregando={consultando}>
                Consultar
              </Botao>
            }
          >
            <Campo
              rotulo="Protocolo"
              id="acompanhar-protocolo"
              value={protocolo}
              onChange={(e) => {
                setProtocolo(e.target.value);
                setErro(null);
              }}
              placeholder="2026-0042 ou NSP-2026-0233"
              autoComplete="off"
              ajuda={tipo ? MODULOS[tipo].ajuda : "O tipo aparece aqui quando você digitar."}
            />
            <OpcoesGrandes<Jeito>
              rotulo="Como você registrou"
              opcoes={[
                { valor: "anonimo", titulo: "Fiz anônimo", explicacao: "Tenho o código de acompanhamento" },
                { valor: "identificado", titulo: "Me identifiquei", explicacao: "Uso o e-mail ou telefone que deixei" },
              ]}
              escolhida={jeito}
              aoEscolher={(valor) => {
                setJeito(valor);
                setChave("");
                setErro(null);
              }}
            />
            {jeito === "anonimo" ? (
              <Campo
                key="codigo"
                rotulo="Código de acompanhamento"
                id="acompanhar-codigo"
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
              />
            ) : (
              <Campo
                key="contato"
                rotulo="E-mail ou telefone que você deixou"
                id="acompanhar-contato"
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                autoComplete="email"
              />
            )}
            {erro && (
              <Aviso estado="critico" titulo="Não deu para consultar">
                {erro}
              </Aviso>
            )}
          </CartaoDePasso>
        </form>
      )}
    </CascaPublica>
  );
}

function Resultado({
  modulo,
  situacao,
  chave,
  aoConsultarOutro,
}: {
  modulo: ModuloDoProtocolo;
  situacao: Situacao;
  chave: ChaveDoAcompanhamento;
  aoConsultarOutro: () => void;
}) {
  const doModulo = MODULOS[modulo];
  const agora = doModulo.etapaDoEstado[situacao.estado] ?? 0;
  const data = formatarData(situacao.ultima_movimentacao);

  return (
    <CartaoDePasso
      sobretitulo={
        <p data-modulo-do-protocolo className={`mb-[var(--espaco-1)] ${CLASSE_DO_ROTULO_PUBLICO}`}>
          {doModulo.nome}
        </p>
      }
      titulo={situacao.protocolo}
      voltar={
        <Botao variante="contorno" onClick={aoConsultarOutro}>
          Consultar outro protocolo
        </Botao>
      }
    >
      <Etapas etapas={doModulo.etapas} agora={agora} />
      <BlocoPublico titulo={data ? `Última movimentação, ${data}` : `Última movimentação: ${situacao.estado}`}>
        {doModulo.significado[situacao.estado] ?? situacao.estado}
      </BlocoPublico>
      {situacao.resposta && <BlocoPublico titulo="Resposta da Ouvidoria">{situacao.resposta}</BlocoPublico>}
      {situacao.orientacao && <BlocoPublico titulo="Orientação do Núcleo">{situacao.orientacao}</BlocoPublico>}
      {modulo === "nsp" && <PerguntasEmAberto chave={chave} />}
    </CartaoDePasso>
  );
}

function PerguntasEmAberto({ chave }: { chave: ChaveDoAcompanhamento }) {
  const perguntas = usePerguntasDeEsclarecimento(chave);
  return <PerguntasDeEsclarecimento chave={chave} perguntas={perguntas} />;
}

/** As etapas do caso em linha: as feitas com o certo, a atual na cor de ação. No celular, a linha rola dentro do cartão. */
function Etapas({ etapas, agora }: { etapas: string[]; agora: number }) {
  return (
    <ol
      data-etapas
      className="m-0 flex min-w-0 list-none overflow-x-auto p-0 [scrollbar-width:none] max-sm:flex-nowrap"
    >
      {etapas.map((etapa, i) => {
        const feita = i < agora;
        const atual = i === agora;
        return (
          <li
            key={etapa}
            aria-current={atual ? "step" : undefined}
            className={`relative min-w-0 flex-[1_1_120px] px-[6px] pt-[32px] text-center [font:var(--texto-rotulo)] uppercase tracking-[var(--entreletra-caixa-alta)] max-sm:flex-[0_0_88px] ${
              atual ? "text-[color:var(--cor-acao)]" : "text-[color:var(--cor-texto-secundario)]"
            }`}
          >
            <span
              aria-hidden
              data-marca={feita ? "✓" : String(i + 1)}
              className={`before:content-[attr(data-marca)] absolute left-1/2 top-0 z-[1] flex size-[24px] -translate-x-1/2 items-center justify-center rounded-[var(--raio-pequeno)] [font:var(--texto-rotulo)] ${
                feita
                  ? "bg-[var(--cor-sucesso-solido)] text-[color:var(--cor-texto-sobre-cor)]"
                  : atual
                    ? "bg-[var(--cor-acao)] text-[color:var(--cor-texto-sobre-cor)]"
                    : "bg-[var(--cor-borda-sutil)] text-[color:var(--cor-texto)]"
              }`}
            >
            </span>
            {i < etapas.length - 1 && (
              <span
                aria-hidden
                className={`absolute left-1/2 top-[11px] h-[2px] w-full ${
                  feita ? "bg-[var(--cor-sucesso-solido)]" : "bg-[var(--cor-borda-sutil)]"
                }`}
              />
            )}
            {etapa}
          </li>
        );
      })}
    </ol>
  );
}
