/**
 * Um caso da fila da Ouvidoria como linha do design system (issue #2407): o
 * que a `ListaDeLinhas` do kit desenha, montado a partir do índice. A linha
 * é a do kit (selo, protocolo, ponto de novidade, título, contexto,
 * etiquetas, botão e "⋮"); aqui só se decide o que vai em cada lugar.
 */

import { Etiqueta } from "@/components/ui/Etiqueta";
import type { ItemDaLista } from "@/components/ui/ListaDeLinhas";
import type { ItemDoMenu } from "@/components/ui/MenuDeMaisOpcoes";
import { acaoPrimariaDoStatus, acoesSecundariasDoStatus, ROTULO_ACAO, type ChaveDeAcao } from "@/lib/ouvidoria/acoes";
import type { ResultadoDaCobranca } from "@/lib/ouvidoria/cobranca";
import { ASSUNTO_NAO_GERADO, seloDoCaso, tomDaGravidade, type ManifestacaoIndice } from "@/lib/ouvidoria/fila";
import { canalDoCaso } from "@/lib/ouvidoria/modulo";
import { estaComONucleo, SELO_DO_NUCLEO } from "@/lib/ouvidoria/nucleo";
import { rotuloDoTipo } from "@/lib/ouvidoria/taxonomia";
import { rotuloDaGravidade, responsavelDoSetor, type Responsavel } from "@/lib/ouvidoria/validacao";

export interface AtosDaLinha {
  onValidar: (m: ManifestacaoIndice) => void;
  onEncerrar: (m: ManifestacaoIndice) => void;
  onCobrar: (m: ManifestacaoIndice) => void;
  onRedirecionar: (m: ManifestacaoIndice) => void;
  onArquivar: (m: ManifestacaoIndice) => void;
  onDesarquivar: (m: ManifestacaoIndice) => void;
}

interface OpcoesDaLinha extends AtosDaLinha {
  hoje: string | null;
  /** `null` é o cadastro que a tela não leu: a linha não afirma nome nenhum. */
  responsaveis: Responsavel[] | null;
  podeAbrirDossie: boolean;
  cobranca?: ResultadoDaCobranca;
}

/** O nome de quem responde pelo setor do caso hoje, quando a tela leu o cadastro. */
export function nomeDoResponsavel(
  m: Pick<ManifestacaoIndice, "setor">,
  responsaveis: Responsavel[] | null,
  hoje: string | null
): string | null {
  if (!responsaveis || !hoje) return null;
  return responsavelDoSetor(responsaveis, m.setor, hoje)?.nome ?? null;
}

/** O tipo e a gravidade, lado a lado. Sem tipo, "A classificar". */
export function EtiquetasDoCaso({ m }: { m: Pick<ManifestacaoIndice, "tipo_manifestacao" | "gravidade"> }) {
  const gravidade = rotuloDaGravidade(m.gravidade);
  return (
    <span data-etiquetas-do-caso="" style={{ display: "inline-flex", flexWrap: "wrap", gap: "var(--espaco-1)" }}>
      <Etiqueta>{m.tipo_manifestacao ? rotuloDoTipo(m.tipo_manifestacao) : "A classificar"}</Etiqueta>
      {gravidade ? <Etiqueta tom={tomDaGravidade(m.gravidade)}>{gravidade}</Etiqueta> : null}
    </span>
  );
}

const ROTULO_NO_MENU: Record<ChaveDeAcao, string> = {
  ...ROTULO_ACAO,
  abrir: "Abrir o dossiê",
  redirecionar: "Redirecionar para outra área",
};

export function itemDaFila(m: ManifestacaoIndice, opcoes: OpcoesDaLinha): ItemDaLista {
  const { podeAbrirDossie } = opcoes;
  const selo = seloDoCaso(m);
  const responsavel = nomeDoResponsavel(m, opcoes.responsaveis, opcoes.hoje);
  const doDossie = `/ouvidoria/m/${m.protocolo}`;
  // Quem está fora da Ouvidoria não recebe o assunto: o protocolo é o título.
  const daOuvidoria = m.assunto !== undefined;
  const titulo = daOuvidoria ? m.assunto || ASSUNTO_NAO_GERADO : m.protocolo;

  const contexto = [
    m.setor,
    opcoes.responsaveis === null ? null : (responsavel ?? "área a definir"),
    canalDoCaso(m),
    m.sigilo_reforcado ? "Sigiloso" : null,
    estaComONucleo(m) ? SELO_DO_NUCLEO : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const base = {
    chave: m.id,
    nivel: selo.nivel,
    situacao: selo.rotulo,
    titulo,
    sobrelinha: daOuvidoria ? m.protocolo : undefined,
    novidade: m.tem_novidade,
    contexto,
    etiqueta: <EtiquetasDoCaso m={m} />,
  };

  if (!podeAbrirDossie) {
    return {
      ...base,
      acao: m.pode_responder
        ? { rotulo: "Responder", href: `/ouvidoria/responder/${m.id}` }
        : undefined,
    };
  }

  const arquivado = Boolean(m.arquivado);
  const primaria = acaoPrimariaDoStatus(m.status, arquivado);
  const acionar: Record<Exclude<ChaveDeAcao, "abrir">, (m: ManifestacaoIndice) => void> = {
    validar: opcoes.onValidar,
    cobrar: opcoes.onCobrar,
    redirecionar: opcoes.onRedirecionar,
    encerrar: opcoes.onEncerrar,
    arquivar: opcoes.onArquivar,
    desarquivar: opcoes.onDesarquivar,
  };
  const rotulo =
    primaria === "cobrar" && responsavel ? `Cobrar ${responsavel.split(" ")[0]}` : ROTULO_ACAO[primaria];
  const acao =
    primaria === "abrir"
      ? { rotulo: "Abrir", href: doDossie, rotuloAcessivel: `Abrir o dossiê de ${m.protocolo}` }
      : {
          rotulo,
          aoClicar: () => acionar[primaria](m),
          carregando: primaria === "cobrar" && opcoes.cobranca?.fase === "enviando",
          // Reenviada, a cobrança não sai de novo: cada clique a mais manda o
          // relato e um token novo do portal (como a fila de hoje).
          desabilitado: primaria === "cobrar" && opcoes.cobranca?.fase === "reenviada",
        };

  const menu: ItemDoMenu[] = acoesSecundariasDoStatus(m.status, arquivado).map((chave) =>
    chave === "abrir"
      ? { rotulo: ROTULO_NO_MENU.abrir, href: doDossie }
      : {
          rotulo:
            chave === "encerrar" && m.status === "aguardando_area" ? "Encerrar sem resposta da área" : ROTULO_NO_MENU[chave],
          aoEscolher: () => acionar[chave](m),
        }
  );
  // O dossiê abre o menu, como na referência; o resto vem na ordem do domínio.
  menu.sort((a, b) => Number(b.href === doDossie) - Number(a.href === doDossie));

  return { ...base, acao, menu };
}
