"use client";

/**
 * A legenda das cores e dos estados da Ouvidoria (issue #1629, PRD #1527,
 * regra T8 da especificação da Diretoria).
 *
 * Nasce fechada: aberta todo dia, ela empurraria a lista para baixo e o olho
 * aprenderia a pular a região. Fechada, ela é um botão que a pessoa nova acha
 * e a experiente ignora. As cores saem das mesmas constantes que pintam o card
 * e a fila, para a legenda não contar uma cor que a tela já trocou.
 */

import { useState } from "react";
import { Info } from "lucide-react";

import { useVisualNovo } from "@/hooks/useVisualNovo";
import { COR_DA_GRAVIDADE } from "@/components/ouvidoria/CardDeCaso";
import { Botao } from "@/components/ui/Botao";
import { CabecalhoDeGrupo, type EtapaDoGrupo } from "@/components/ui/CabecalhoDeGrupo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { SeloDeSituacao, type NivelDoPrazo } from "@/components/ui/SeloDeSituacao";
import { ORDEM_DA_FILA, classeDoStatus, rotuloDoStatus, tomDaGravidade } from "@/lib/ouvidoria/fila";
import type { StatusManifestacao } from "@/lib/ouvidoria/prazo";
import { ALTURA_DE_TOQUE } from "@/lib/toque";
import { AJUDA_GRAVIDADE, GRAVIDADES, LABEL_GRAVIDADE } from "@/lib/ouvidoria/validacao";

/** O que cada estado quer dizer, em uma frase. */
const SIGNIFICADO_DO_ESTADO: Record<StatusManifestacao, string> = {
  novo: "Registrada e ainda não aberta pela Ouvidoria.",
  em_classificacao: "A Ouvidoria confere tipo, setor e gravidade antes de enviar à área.",
  aguardando_area: "Enviado à área, com o prazo correndo.",
  aguardando_manifestante: "Parado, esperando quem manifestou responder.",
  respondido: "A área respondeu. Falta a Ouvidoria revisar e encerrar.",
  encerrado: "Desfecho registrado. O caso saiu do trabalho.",
};

/**
 * O que o selo de cada Nível do prazo diz na fila (`PLATAFORMA.md` 4.3),
 * do mais urgente ao que não tem prazo.
 */
const NIVEIS_DA_LEGENDA: { nivel: NivelDoPrazo; rotulo: string; significado: string }[] = [
  { nivel: 5, rotulo: "Vencido", significado: "O prazo da área já passou." },
  { nivel: 4, rotulo: "Vence hoje", significado: "Precisa de resposta ainda hoje." },
  {
    nivel: 3,
    rotulo: "Vence logo",
    significado: "Vence em até 2 dias úteis, ou o caso está parado esperando alguém.",
  },
  { nivel: 2, rotulo: "No prazo", significado: "Com folga, em andamento." },
  { nivel: 1, rotulo: "Encerrado", significado: "Desfecho registrado." },
  { nivel: 0, rotulo: "Sem prazo", significado: "O caso não vence, como o elogio." },
];

/** A cor de cada grupo da fila, pela etapa do trabalho (`PLATAFORMA.md` 5.1). */
const ETAPAS_DA_LEGENDA: { etapa: EtapaDoGrupo; titulo: string; significado: string }[] = [
  { etapa: "aguarda-comecar", titulo: "Aguarda começar", significado: "Nova ou em classificação na Ouvidoria." },
  { etapa: "em-andamento", titulo: "Em andamento", significado: "Com a área ou esperando o manifestante." },
  { etapa: "pronto-para-concluir", titulo: "Pronto para concluir", significado: "A área respondeu; falta encerrar." },
  { etapa: "encerrado", titulo: "Encerrado", significado: "O caso saiu do trabalho." },
];

const TITULO_DA_SECAO = {
  font: "var(--texto-titulo-bloco)",
  textTransform: "uppercase",
  letterSpacing: "var(--entreletra-caixa-alta)",
  color: "var(--cor-texto-secundario)",
  marginBottom: "var(--espaco-2)",
} as const;

const SIGNIFICADO = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" } as const;

/**
 * A legenda no visual novo (issue #2407): o selo de cada Nível do prazo, a
 * cor de cada etapa dos grupos e a etiqueta de cada gravidade, desenhados
 * pelos mesmos componentes que pintam a fila.
 */
function LegendaNova() {
  const [aberta, setAberta] = useState(false);
  return (
    <div>
      <Botao variante="texto" aria-expanded={aberta} onClick={() => setAberta((antes) => !antes)}>
        <Info aria-hidden="true" className="w-4 h-4 shrink-0" />
        Legenda
      </Botao>
      {aberta && (
        <section
          aria-label="Legenda das cores e dos estados"
          className="mt-2 grid gap-(--espaco-5) md:grid-cols-3 p-(--espaco-4)"
          style={{
            border: "var(--espessura-borda) solid var(--cor-borda)",
            borderRadius: "var(--raio)",
            background: "var(--cor-superficie)",
          }}
        >
          <div>
            <h3 id="legenda-prazo" style={TITULO_DA_SECAO}>
              Prazo
            </h3>
            <ul aria-labelledby="legenda-prazo" className="flex flex-col gap-(--espaco-2)">
              {NIVEIS_DA_LEGENDA.map(({ nivel, rotulo, significado }) => (
                <li key={nivel} className="flex items-center gap-(--espaco-2)">
                  <SeloDeSituacao nivel={nivel} rotulo={rotulo} largura={120} />
                  <span style={SIGNIFICADO}>{significado}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 id="legenda-etapa" style={TITULO_DA_SECAO}>
              Grupo
            </h3>
            <ul aria-labelledby="legenda-etapa" className="flex flex-col gap-(--espaco-2)">
              {ETAPAS_DA_LEGENDA.map(({ etapa, titulo, significado }) => (
                <li key={etapa} className="flex flex-col gap-(--espaco-1)">
                  <CabecalhoDeGrupo etapa={etapa} titulo={titulo} contador={1} />
                  <span style={SIGNIFICADO}>{significado}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 id="legenda-gravidade" style={TITULO_DA_SECAO}>
              Gravidade
            </h3>
            <ul aria-labelledby="legenda-gravidade" className="flex flex-col gap-(--espaco-2)">
              {GRAVIDADES.map((nivel) => (
                <li key={nivel} className="flex items-start gap-(--espaco-2)">
                  <Etiqueta tom={tomDaGravidade(nivel)}>{LABEL_GRAVIDADE[nivel]}</Etiqueta>
                  <span style={SIGNIFICADO}>{AJUDA_GRAVIDADE[nivel]}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}

export function Legenda() {
  return useVisualNovo() ? <LegendaNova /> : <LegendaDeHoje />;
}

function LegendaDeHoje() {
  const [aberta, setAberta] = useState(false);
  return (
    <div>
      <button
        type="button"
        aria-expanded={aberta}
        onClick={() => setAberta((antes) => !antes)}
        className={`inline-flex items-center gap-1.5 px-3 rounded-full text-sm font-medium normal-case tracking-normal whitespace-nowrap bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors ${ALTURA_DE_TOQUE}`}
      >
        <Info aria-hidden="true" className="w-4 h-4 shrink-0" />
        Legenda
      </button>
      {aberta && (
        <section
          aria-label="Legenda das cores e dos estados"
          className="mt-2 grid gap-4 sm:grid-cols-2 p-4 rounded-xl border border-border bg-white text-sm"
        >
          <div>
            <h3 id="legenda-gravidade" className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Gravidade
            </h3>
            <ul aria-labelledby="legenda-gravidade" className="space-y-1.5">
              {GRAVIDADES.map((nivel) => (
                <li key={nivel} className="flex items-start gap-2">
                  <span
                    data-cor={nivel}
                    aria-hidden="true"
                    className={`inline-block w-2.5 h-2.5 mt-1.5 shrink-0 rounded-full ${COR_DA_GRAVIDADE[nivel]}`}
                  />
                  <span className="text-slate-600">
                    <strong className="font-semibold text-slate-800">{LABEL_GRAVIDADE[nivel]}</strong>.{" "}
                    {AJUDA_GRAVIDADE[nivel]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 id="legenda-estado" className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Estado do caso
            </h3>
            <ul aria-labelledby="legenda-estado" className="space-y-1.5">
              {ORDEM_DA_FILA.map((status) => (
                <li key={status} className="flex flex-wrap items-baseline gap-x-2">
                  <strong
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide ${classeDoStatus(status)}`}
                  >
                    {rotuloDoStatus(status)}
                  </strong>
                  <span className="text-slate-600">{SIGNIFICADO_DO_ESTADO[status]}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
