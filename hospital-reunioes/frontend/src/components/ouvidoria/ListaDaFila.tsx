"use client";

/**
 * A linha da fila da Ouvidoria, em dois níveis (issue #495, PRD #471, RN-72).
 *
 * Era uma tabela de sete colunas com rolagem horizontal: o resumo quebrava
 * linha num corredor estreito e a ação principal ficava fora da área visível
 * (D-06, D-15). Aqui cada caso ocupa uma linha de duas alturas, com a ação do
 * estado sempre à direita, e nada sai para o lado: o que não cabe é truncado e
 * mora no Dossiê (RN-73).
 *
 * É UM componente para os dois lugares que desenham a fila (os grupos de
 * estado e o bloco "Aguardando seu encerramento", issue #486). Com o JSX
 * copiado, o botão novo de amanhã nasceria só num deles.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  CalendarDays,
  CheckCircle2,
  FileText,
  MoreHorizontal,
  Replace,
  Send,
} from "lucide-react";

import { useFecharFlutuante } from "@/hooks/useFecharFlutuante";
import { useTelaEstreita } from "@/hooks/useTelaEstreita";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { Botao, classeDoBotao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { posicaoDoFlutuante } from "@/lib/flutuante";
import { ALTURA_DE_TOQUE, ALVO_DE_TOQUE } from "@/lib/toque";
import {
  ROTULO_ACAO,
  acaoPrimariaDoStatus,
  acoesSecundariasDoStatus,
  type ChaveDeAcao,
} from "@/lib/ouvidoria/acoes";
import {
  textoDaCobranca,
  tomDaCobranca,
  type ResultadoDaCobranca,
} from "@/lib/ouvidoria/cobranca";
import { CardDeCaso } from "@/components/ouvidoria/CardDeCaso";
import {
  ASSUNTO_NAO_GERADO,
  MARCA_PRONTO_PARA_ENCERRAR,
  prontoParaEncerrar,
  seloDoCaso,
  tomDaGravidade,
  type ManifestacaoIndice,
} from "@/lib/ouvidoria/fila";
import { estaComONucleo, SELO_DO_NUCLEO } from "@/lib/ouvidoria/nucleo";
import type { TipoManifestacao } from "@/lib/ouvidoria/taxonomia";
import { classificarPrazoDaManifestacao, type ClassePrazo } from "@/lib/ouvidoria/prazo";
import { rotuloDaGravidade, responsavelDoSetor, type Responsavel } from "@/lib/ouvidoria/validacao";

function formatarData(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR");
}

function formatarDataHora(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * O prazo do nível 2, em linguagem natural e na cor da régua (issue #488,
 * RN-58). A régua vive em `lib/ouvidoria/prazo`; aqui só se pinta o que ela
 * decidiu.
 */
function Prazo({ m, classe }: { m: ManifestacaoIndice; classe: ClassePrazo }) {
  // Caso já classificado mostra o vencimento em data e hora, com a contagem
  // regressiva do motor ao lado. Caso ainda sem gravidade mostra o prazo de
  // referência da fundação, que é o que existe antes da validação.
  const label = m.prazo_area_em ? formatarDataHora(m.prazo_area_em) : formatarData(m.prazo_resposta);
  // Caso já respondido ou encerrado saiu das mãos de quem precisava correr: o
  // relógio para, e "vencido há 5 dias úteis" ali só assusta à toa.
  const rotulo = m.prazo_area_em && classe !== "respondido" ? m.rotulo_prazo : null;

  // Vencido e vence hoje dividem o vermelho (issue #488, RN-58): os dois
  // precisam de resposta ainda hoje. Quem separa um do outro é o carimbo,
  // porque a cor sozinha diria que o caso já rompeu quando ele ainda tem o dia
  // inteiro pela frente.
  if (classe === "estourado" || classe === "vence_hoje") {
    return (
      <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        {label}
        <span className="text-[10px] font-bold uppercase tracking-wide bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">
          {classe === "estourado" ? "Estourado" : "Vence hoje"}
        </span>
        {rotulo && <span className="text-red-500 font-normal">{rotulo}</span>}
      </span>
    );
  }
  if (classe === "perto") {
    return (
      <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
        <CalendarDays className="w-3.5 h-3.5 shrink-0" />
        {label}
        {rotulo && <span className="text-amber-600 font-normal">{rotulo}</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-slate-500">
      {label}
      {rotulo && <span className="text-slate-400">{rotulo}</span>}
    </span>
  );
}

const ICONE_DA_ACAO: Record<ChaveDeAcao, typeof Send> = {
  validar: Send,
  cobrar: Send,
  // Duas formas trocando de lugar, sem seta nem chevron: o ato é o caso mudar
  // de área, e a seta inline no meio de um menu de texto é o que o painel
  // evita em toda parte.
  redirecionar: Replace,
  encerrar: CheckCircle2,
  arquivar: Archive,
  desarquivar: ArchiveRestore,
  abrir: FileText,
};

/** A cor da ação primária. Só ela é cheia: o menu é a saída de tudo o mais. */
const CLASSE_DA_ACAO: Record<ChaveDeAcao, string> = {
  validar: "bg-primary text-white hover:bg-primary/90",
  cobrar: "bg-amber-500 text-white hover:bg-amber-600",
  // Nunca é a ação da linha (a primária de "aguardando área" é Cobrar e a de
  // "respondido" é Encerrar), então a cor cheia aqui só existe para o dia em
  // que o mapa de ações mudar de ideia e o botão nascer sem estilo nenhum.
  redirecionar: "bg-slate-100 text-slate-700 hover:bg-slate-200",
  encerrar: "bg-emerald-600 text-white hover:bg-emerald-700",
  // O arquivo é organização da lista, e não ato sobre o caso: fica no tom
  // neutro do "abrir", e não numa cor de estado, que o olho lê como desfecho.
  arquivar: "bg-slate-100 text-slate-700 hover:bg-slate-200",
  desarquivar: "bg-slate-100 text-slate-700 hover:bg-slate-200",
  abrir: "bg-slate-100 text-slate-700 hover:bg-slate-200",
};

/**
 * A ação, botão ou link conforme o que ela faz. Abrir é `<a href>` de verdade,
 * e não botão que navega (issue #476): é isso que faz o voltar do navegador, o
 * favorito e o link do email de cobrança funcionarem.
 */
function Acao({
  chave,
  m,
  className,
  onValidar,
  onEncerrar,
  onCobrar,
  onRedirecionar,
  onArquivar,
  onDesarquivar,
  onEscolher,
  cobrando,
}: {
  chave: ChaveDeAcao;
  m: ManifestacaoIndice;
  className: string;
  onValidar: (m: ManifestacaoIndice) => void;
  onEncerrar: (m: ManifestacaoIndice) => void;
  onCobrar: (m: ManifestacaoIndice) => void;
  onRedirecionar: (m: ManifestacaoIndice) => void;
  onArquivar: (m: ManifestacaoIndice) => void;
  onDesarquivar: (m: ManifestacaoIndice) => void;
  onEscolher?: () => void;
  cobrando?: boolean;
}) {
  const Icone = ICONE_DA_ACAO[chave];
  // Rótulo de ação é rótulo curto, e vai em caixa alta (issue #489, RN-76). A
  // maiúscula é do CSS: o DOM continua guardando "Encerrar", que é o que o
  // leitor de tela anuncia e o que a busca da página acha. Fica aqui, e não no
  // `className` de quem chama, porque a linha e o menu desenham a mesma ação:
  // separado, um dos dois nasceria em caixa mista amanhã.
  const caixa = `${className} uppercase tracking-wide`;
  if (chave === "abrir") {
    return (
      <Link href={`/ouvidoria/m/${m.protocolo}`} className={caixa} onClick={onEscolher}>
        <Icone className="w-3.5 h-3.5" />
        {ROTULO_ACAO.abrir}
      </Link>
    );
  }
  const acionar = {
    validar: onValidar,
    cobrar: onCobrar,
    redirecionar: onRedirecionar,
    encerrar: onEncerrar,
    arquivar: onArquivar,
    desarquivar: onDesarquivar,
  }[chave];
  return (
    <button
      type="button"
      disabled={chave === "cobrar" && cobrando}
      onClick={() => {
        onEscolher?.();
        acionar(m);
      }}
      className={`${caixa} disabled:opacity-60`}
    >
      <Icone className="w-3.5 h-3.5" />
      {ROTULO_ACAO[chave]}
    </button>
  );
}

/**
 * O menu do que sobra. Fecha ao clicar fora e no Escape, como o resto dos
 * flutuantes da casa (`components/ui/MultiSelect`).
 *
 * O painel sai por portal no `body`, e não `absolute` dentro da linha
 * (issue #777). Os dois cards que desenham a fila fecham em `overflow-hidden`
 * para clipar os filhos ao canto arredondado, e recorte acontece antes do
 * empilhamento: o menu do caso destacado no topo sumia inteiro atrás do bloco
 * de baixo, e nenhum `z-index` desfazia isso. Tirar o `overflow-hidden` de lá
 * não era saída, porque é ele que arredonda o cabeçalho colorido do grupo e a
 * linha de fundo vermelho do prazo estourado.
 */
function MenuDeAcoes({
  m,
  acoes,
  onValidar,
  onEncerrar,
  onCobrar,
  onRedirecionar,
  onArquivar,
  onDesarquivar,
  visualNovo = false,
  noCartao = false,
}: {
  m: ManifestacaoIndice;
  acoes: ChaveDeAcao[];
  onValidar: (m: ManifestacaoIndice) => void;
  onEncerrar: (m: ManifestacaoIndice) => void;
  onCobrar: (m: ManifestacaoIndice) => void;
  onRedirecionar: (m: ManifestacaoIndice) => void;
  onArquivar: (m: ManifestacaoIndice) => void;
  onDesarquivar: (m: ManifestacaoIndice) => void;
  /** No visual novo, o gatilho e o painel saem dos tokens do design system. */
  visualNovo?: boolean;
  /** No cartão do celular o gatilho tem 48 px; na linha, os 32 px do botão. */
  noCartao?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const [posicao, setPosicao] = useState<{ top: number; left: number } | null>(null);
  useFecharFlutuante(aberto, caixa, () => setAberto(false), painel);

  // A medida sai de um ref de callback, e não de um efeito: o painel nasce
  // dentro do portal, que só entrega conteúdo depois de montar, e um efeito
  // preso ao `aberto` correria antes de haver nó para medir. O callback roda
  // no commit, antes da pintura, então o painel nunca aparece no canto.
  const medir = useCallback((no: HTMLDivElement | null) => {
    painel.current = no;
    if (!no || !gatilho.current) return;
    const alvo = gatilho.current.getBoundingClientRect();
    setPosicao(
      posicaoDoFlutuante(
        { top: alvo.top, bottom: alvo.bottom, right: alvo.right },
        { altura: no.offsetHeight, largura: no.offsetWidth },
        { altura: window.innerHeight, largura: window.innerWidth }
      )
    );
  }, []);

  // Preso à janela, o painel não acompanha a linha que o abriu: rolando a fila
  // ele ficaria parado no ar, apontando para outro caso. A captura é o que
  // alcança a rolagem do `main`, que é onde esta tela rola de verdade.
  useEffect(() => {
    if (!aberto) return;
    const fechar = () => setAberto(false);
    window.addEventListener("scroll", fechar, true);
    return () => window.removeEventListener("scroll", fechar, true);
  }, [aberto]);

  // O painel mora no fim do `body`, longe do gatilho no DOM: o Tab nunca
  // chegaria nele, porque antes disso o foco anda pelas linhas seguintes, o
  // `main` rola e a rolagem fecha o menu. Então o foco vai ao primeiro item
  // quando o painel já tem lugar. O `preventScroll` é pelo mesmo motivo: uma
  // rolagem disparada pelo foco fecharia o menu que acabou de abrir.
  useEffect(() => {
    if (!aberto || !posicao) return;
    painel.current?.querySelector<HTMLElement>("a[href], button")?.focus({ preventScroll: true });
  }, [aberto, posicao]);

  function alternar() {
    setPosicao(null);
    setAberto((antes) => !antes);
  }

  return (
    <div className="relative" ref={caixa}>
      <button
        ref={gatilho}
        type="button"
        aria-haspopup="true"
        aria-expanded={aberto}
        aria-label={`Mais ações da manifestação ${m.protocolo}`}
        onClick={alternar}
        className={
          visualNovo
            ? "inline-flex shrink-0 items-center justify-center rounded-(--raio) text-(--cor-texto-secundario) hover:bg-(--cor-superficie-rebaixada)"
            : `inline-flex items-center justify-center shrink-0 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors ${ALVO_DE_TOQUE} md:w-8 md:h-8`
        }
        style={
          visualNovo
            ? {
                width: noCartao ? "var(--altura-botao-celular)" : "var(--altura-botao-linha)",
                height: noCartao ? "var(--altura-botao-celular)" : "var(--altura-botao-linha)",
              }
            : undefined
        }
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {aberto && (
        <ModalPortal>
          {/* Sem `role="menu"` de propósito: um menu ARIA espera filhos
              `menuitem`, e o papel explícito apagaria o que estas ações são de
              verdade, um botão e um link (issue #476). Agrupar e nomear basta. */}
          <div
            ref={medir}
            // O Escape fecha pelo `useFecharFlutuante`; aqui só se devolve o
            // foco ao gatilho, senão ele cai no `body` com o painel desmontado.
            onKeyDown={(e) => {
              if (e.key === "Escape") gatilho.current?.focus();
            }}
            aria-label={`Ações da manifestação ${m.protocolo}`}
            style={{
              top: posicao?.top ?? 0,
              left: posicao?.left ?? 0,
              // A medida chega no mesmo commit, então este estado não é pintado.
              // Fica como rede: painel visível no canto superior esquerdo seria
              // pior que painel que demora um quadro.
              visibility: posicao ? undefined : "hidden",
            }}
            // Acima da `BottomNav` do celular (`z-[150]`) e abaixo da gaveta e
            // dos modais (`z-[200]`). A conta usa a janela inteira, então numa
            // linha logo acima da barra o painel desce e os últimos itens
            // ficariam atrás dela.
            className={
              visualNovo
                ? "fixed z-[160] min-w-[13rem] py-1 rounded-(--raio) border border-(--cor-borda) bg-(--cor-superficie) shadow-premium"
                : "fixed z-[160] min-w-[13rem] py-1 rounded-xl border border-border bg-white shadow-premium"
            }
          >
            {acoes.map((chave) => (
              <Acao
                key={chave}
                chave={chave}
                m={m}
                onValidar={onValidar}
                onEncerrar={onEncerrar}
                onCobrar={onCobrar}
                onRedirecionar={onRedirecionar}
                onArquivar={onArquivar}
                onDesarquivar={onDesarquivar}
                onEscolher={() => setAberto(false)}
                className={
                  visualNovo
                    ? `flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-(--cor-texto) hover:bg-(--cor-superficie-rebaixada) ${ALTURA_DE_TOQUE}`
                    : `flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 ${ALTURA_DE_TOQUE}`
                }
              />
            ))}
          </div>
        </ModalPortal>
      )}
    </div>
  );
}

function LinhaDaFila({
  m,
  hoje,
  responsaveis,
  podeAbrirDossie,
  arquivados,
  cobranca,
  onValidar,
  onEncerrar,
  onCobrar,
  onRedirecionar,
  onArquivar,
  onDesarquivar,
}: {
  m: ManifestacaoIndice;
  hoje: string | null;
  responsaveis: Responsavel[] | null;
  podeAbrirDossie: boolean;
  arquivados: boolean;
  cobranca: ResultadoDaCobranca | undefined;
  onValidar: (m: ManifestacaoIndice) => void;
  onEncerrar: (m: ManifestacaoIndice) => void;
  onCobrar: (m: ManifestacaoIndice) => void;
  onRedirecionar: (m: ManifestacaoIndice) => void;
  onArquivar: (m: ManifestacaoIndice) => void;
  onDesarquivar: (m: ManifestacaoIndice) => void;
}) {
  const classe = hoje ? classificarPrazoDaManifestacao(m, hoje) : "normal";
  // Cadastro não lido é `null`, e disso não sai afirmação nenhuma sobre o
  // setor. A linha só fala de responsável quando ela leu o cadastro.
  //
  // Setor órfão é o que mais atrasa, e o branco ali não denuncia nada (issue
  // #325). Mas "Sem responsável" só pode ser dito por quem leu o cadastro:
  // para quem está fora da Ouvidoria, que nunca o lê, a frase apareceria em
  // TODA linha e deixaria de denunciar coisa alguma.
  const cadastroLido = responsaveis !== null && hoje !== null;
  const responsavel = cadastroLido ? responsavelDoSetor(responsaveis!, m.setor, hoje!) : null;
  // O modo da lista entra na régua junto com o estado (issue #592): a mesma
  // linha oferece Arquivar na lista de trabalho e Desarquivar na do arquivo.
  const primaria = acaoPrimariaDoStatus(m.status, arquivados);
  const secundarias = acoesSecundariasDoStatus(m.status, arquivados);

  // O card de caso padrão (issue #1628, seção 4.12), o mesmo do Painel. A fila
  // põe nele o semáforo do prazo (issue #488), a novidade (issue #484) e as
  // ações do estado; o nome do estado fica na faixa do grupo (RN-71).
  return (
    <CardDeCaso
      caso={m}
      novidade={m.tem_novidade}
      mostrarEstado={false}
      podeAbrir={podeAbrirDossie}
      className={classe === "estourado" || classe === "vence_hoje" ? "bg-red-50/50" : ""}
      prazo={<Prazo m={m} classe={classe} />}
      atrasado={classe === "estourado"}
      responsavel={cadastroLido ? (responsavel ? responsavel.nome : "Sem responsável") : null}
      acao={
        // O RESPONDER de quem responde pelo setor (issue #1886, ADR 0099): um
        // `<a href>` para a Tela do responsável dentro do app. O Perfil da
        // Ouvidoria age pelo Dossiê e não o recebe.
        !podeAbrirDossie && m.pode_responder ? (
          <Link
            href={`/ouvidoria/responder/${m.id}`}
            className={`inline-flex w-full md:w-auto items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide bg-primary text-white hover:bg-primary/90 transition-colors ${ALTURA_DE_TOQUE}`}
          >
            <Send className="w-3.5 h-3.5" />
            Responder
          </Link>
        ) : podeAbrirDossie && (
          // No celular as ações tomam a largura toda (issue #496, RN-75).
          <div className="w-full md:w-auto flex items-center gap-1.5">
            <Acao
              chave={primaria}
              m={m}
              onValidar={onValidar}
              onEncerrar={onEncerrar}
              onCobrar={onCobrar}
              onRedirecionar={onRedirecionar}
              onArquivar={onArquivar}
              onDesarquivar={onDesarquivar}
              cobrando={cobranca?.fase === "enviando" || cobranca?.fase === "reenviada"}
              className={`inline-flex flex-1 md:flex-none items-center justify-center md:justify-start gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${ALTURA_DE_TOQUE} ${CLASSE_DA_ACAO[primaria]}`}
            />
            {secundarias.length > 0 && (
              <MenuDeAcoes
                m={m}
                acoes={secundarias}
                onValidar={onValidar}
                onEncerrar={onEncerrar}
                onCobrar={onCobrar}
                onRedirecionar={onRedirecionar}
                onArquivar={onArquivar}
                onDesarquivar={onDesarquivar}
              />
            )}
          </div>
        )
      }
      aviso={
        podeAbrirDossie &&
        cobranca && (
          <p
            role="status"
            className={`mt-1 text-xs ${
              { ok: "text-emerald-600", alerta: "text-amber-700", neutro: "text-slate-500" }[
                tomDaCobranca(cobranca)
              ]
            }`}
          >
            {textoDaCobranca(cobranca)}
          </p>
        )
      }
    />
  );
}

/**
 * O rótulo da ação que a linha mostra, para a tela medir a largura enxuta do
 * botão (`PLATAFORMA.md` 4.7): todos os botões da fila com a largura do mais
 * longo. Linha sem ação devolve `null`.
 */
export function rotuloDaAcaoDaLinha(
  m: ManifestacaoIndice,
  podeAbrirDossie: boolean,
  arquivados = false
): string | null {
  if (!podeAbrirDossie) return m.pode_responder ? ROTULO_RESPONDER : null;
  return ROTULO_ACAO[acaoPrimariaDoStatus(m.status, arquivados)];
}

const ROTULO_RESPONDER = "Responder";

/** O tom do aviso da cobrança, nos tokens de texto do design system. */
const COR_DO_TOM_DA_COBRANCA = {
  ok: "var(--cor-sucesso-texto)",
  alerta: "var(--cor-alerta-texto)",
  neutro: "var(--cor-texto-secundario)",
} as const;

/** A coluna da gravidade: a etiqueta centralizada, na mesma largura em toda a fila. */
const LARGURA_DA_COLUNA_DA_GRAVIDADE = 128;

/**
 * A linha da fila no visual novo (issue #2407, `PLATAFORMA.md` 4.7 e 5.1): o
 * selo de situação à esquerda, pintado pelo Nível do prazo do servidor; o
 * assunto em até duas linhas e o contexto numa linha com "·"; a gravidade em
 * etiqueta de tom claro, centralizada na sua coluna; e a ação de contorno com
 * o "⋯" do resto. Na linha, só o selo leva cor viva. Abaixo de 768 px a linha
 * vira cartão, com a ação na largura toda.
 */
function LinhaDaFilaNova({
  m,
  hoje,
  responsaveis,
  podeAbrirDossie,
  arquivados,
  cobranca,
  larguraDoSelo,
  larguraDoBotao,
  onValidar,
  onEncerrar,
  onCobrar,
  onRedirecionar,
  onArquivar,
  onDesarquivar,
}: {
  m: ManifestacaoIndice;
  hoje: string | null;
  responsaveis: Responsavel[] | null;
  podeAbrirDossie: boolean;
  arquivados: boolean;
  cobranca: ResultadoDaCobranca | undefined;
  larguraDoSelo?: number;
  larguraDoBotao?: number;
  onValidar: (m: ManifestacaoIndice) => void;
  onEncerrar: (m: ManifestacaoIndice) => void;
  onCobrar: (m: ManifestacaoIndice) => void;
  onRedirecionar: (m: ManifestacaoIndice) => void;
  onArquivar: (m: ManifestacaoIndice) => void;
  onDesarquivar: (m: ManifestacaoIndice) => void;
}) {
  const cartao = useTelaEstreita();
  const selo = seloDoCaso(m);
  const cadastroLido = responsaveis !== null && hoje !== null;
  const responsavel = cadastroLido ? responsavelDoSetor(responsaveis!, m.setor, hoje!) : null;
  const primaria = acaoPrimariaDoStatus(m.status, arquivados);
  const secundarias = podeAbrirDossie ? acoesSecundariasDoStatus(m.status, arquivados) : [];
  const pronto = prontoParaEncerrar({
    status: m.status,
    tipo_manifestacao: (m.tipo_manifestacao ?? null) as TipoManifestacao | null,
  });
  // Quem está fora da Ouvidoria não recebe o assunto: o título é o setor.
  const titulo = m.assunto === undefined ? m.setor : m.assunto || ASSUNTO_NAO_GERADO;
  const prazo = m.prazo_area_em ? formatarDataHora(m.prazo_area_em) : formatarData(m.prazo_resposta);

  const contexto: React.ReactNode[] = [
    podeAbrirDossie ? (
      <Link key="protocolo" href={`/ouvidoria/m/${m.protocolo}`} className="underline-offset-2 hover:underline">
        {m.protocolo}
      </Link>
    ) : (
      <span key="protocolo">{m.protocolo}</span>
    ),
  ];
  if (m.assunto !== undefined) contexto.push(<span key="setor">{m.setor}</span>);
  contexto.push(<span key="prazo">Prazo {prazo}</span>);
  if (cadastroLido) contexto.push(<span key="responsavel">{responsavel ? responsavel.nome : "Sem responsável"}</span>);
  if (m.sigilo_reforcado) {
    contexto.push(
      <span key="sigilo" title="Caso sigiloso: não projete nem compartilhe esta tela">
        Sigiloso
      </span>
    );
  }
  if (estaComONucleo(m)) contexto.push(<span key="nucleo">{SELO_DO_NUCLEO}</span>);
  if (pronto) contexto.push(<span key="pronto">{MARCA_PRONTO_PARA_ENCERRAR}</span>);
  // A novidade é texto, não ponto: cor sozinha não conta a história.
  if (m.tem_novidade) {
    contexto.push(
      <span key="novidade" data-novidade="" style={{ color: "var(--cor-acao)" }}>
        Movimentação nova
      </span>
    );
  }

  const estiloDaAcao: React.CSSProperties = {
    font: "var(--texto-rotulo)",
    letterSpacing: "var(--entreletra-caixa-alta)",
    width: cartao ? "100%" : larguraDoBotao === undefined ? undefined : `${larguraDoBotao}px`,
    minWidth: 0,
    padding: "0 var(--espaco-2)",
    flex: "none",
  };
  const tamanho = cartao ? "celular" : "linha";

  let acao: React.ReactNode = null;
  if (!podeAbrirDossie) {
    if (m.pode_responder) {
      acao = (
        <Link
          href={`/ouvidoria/responder/${m.id}`}
          data-variante="contorno"
          className={classeDoBotao({ variante: "contorno", tamanho })}
          style={estiloDaAcao}
        >
          {ROTULO_RESPONDER}
        </Link>
      );
    }
  } else if (primaria === "abrir") {
    acao = (
      <Link
        href={`/ouvidoria/m/${m.protocolo}`}
        data-variante="contorno"
        className={classeDoBotao({ variante: "contorno", tamanho })}
        style={estiloDaAcao}
      >
        {ROTULO_ACAO.abrir}
      </Link>
    );
  } else {
    const acionar = {
      validar: onValidar,
      cobrar: onCobrar,
      redirecionar: onRedirecionar,
      encerrar: onEncerrar,
      arquivar: onArquivar,
      desarquivar: onDesarquivar,
    }[primaria];
    acao = (
      <Botao
        variante="contorno"
        tamanho={tamanho}
        // Gira só enquanto envia (`PLATAFORMA.md` 4.1); reenviada, o aviso
        // embaixo é o visto e o botão fica desabilitado, como no visual de hoje.
        carregando={primaria === "cobrar" && cobranca?.fase === "enviando"}
        desabilitado={primaria === "cobrar" && cobranca?.fase === "reenviada"}
        onClick={() => acionar(m)}
        style={estiloDaAcao}
      >
        {ROTULO_ACAO[primaria]}
      </Botao>
    );
  }

  return (
    <li
      data-protocolo={m.protocolo}
      data-forma={cartao ? "cartao" : "linha"}
      className="min-w-0 transition-colors duration-(--tempo-hover) motion-reduce:transition-none hover:bg-(--cor-superficie-rebaixada)"
      style={cartao ? CARTAO : LINHA}
    >
      <span
        style={cartao ? { gridRow: 1, gridColumn: 1, display: "flex", minWidth: 0 } : { flex: "none", display: "flex" }}
      >
        <SeloDeSituacao nivel={selo.nivel} rotulo={selo.rotulo} largura={larguraDoSelo} />
      </span>
      <span style={cartao ? { ...TEXTO, gridColumn: "1 / -1" } : { ...TEXTO, flex: "1 1 200px" }}>
        <span
          title={titulo}
          style={{
            ...TITULO,
            ...(m.assunto === null ? { fontStyle: "italic", color: "var(--cor-texto-secundario)" } : {}),
          }}
        >
          {titulo}
        </span>
        <span style={CONTEXTO}>
          {contexto.flatMap((parte, i) =>
            i === 0 ? [parte] : [<span key={`ponto-${i}`} aria-hidden="true">{" · "}</span>, parte]
          )}
        </span>
      </span>
      <span
        data-coluna="gravidade"
        style={
          // No cartão a gravidade desce para a fileira dela, logo abaixo do
          // texto: em 390 px o selo, a etiqueta e o "⋯" não cabem lado a lado.
          cartao
            ? { gridColumn: "1 / -1", display: "flex", justifyContent: "flex-start" }
            : { flex: "none", width: `${LARGURA_DA_COLUNA_DA_GRAVIDADE}px`, display: "flex", justifyContent: "center" }
        }
      >
        <Etiqueta tom={tomDaGravidade(m.gravidade)}>{rotuloDaGravidade(m.gravidade) ?? "A classificar"}</Etiqueta>
      </span>
      {cartao ? (
        acao && <span style={{ gridColumn: "1 / -1", display: "flex" }}>{acao}</span>
      ) : (
        // Na linha, o lugar da ação tem sempre a largura máxima do botão, com
        // ou sem ação: o título é o único que estica, e a coluna da gravidade
        // fica no mesmo lugar em todo perfil e em todo grupo.
        <span
          data-coluna="acao"
          style={{ flex: "none", width: "var(--largura-botao-linha)", display: "flex", justifyContent: "flex-end" }}
        >
          {acao}
        </span>
      )}
      {secundarias.length > 0 ? (
        <span
          style={
            cartao
              ? { gridRow: 1, gridColumn: 2, display: "flex" }
              : { flex: "none", width: "var(--altura-botao-linha)", display: "flex" }
          }
        >
          <MenuDeAcoes
            m={m}
            acoes={secundarias}
            visualNovo
            noCartao={cartao}
            onValidar={onValidar}
            onEncerrar={onEncerrar}
            onCobrar={onCobrar}
            onRedirecionar={onRedirecionar}
            onArquivar={onArquivar}
            onDesarquivar={onDesarquivar}
          />
        </span>
      ) : (
        // Sem "⋯", o lugar dele também fica reservado na linha.
        !cartao && <span aria-hidden="true" style={{ flex: "none", width: "var(--altura-botao-linha)" }} />
      )}
      {podeAbrirDossie && cobranca && (
        <p
          role="status"
          style={{
            font: "var(--texto-legenda)",
            color: COR_DO_TOM_DA_COBRANCA[tomDaCobranca(cobranca)],
            flexBasis: "100%",
            ...(cartao ? { gridColumn: "1 / -1" } : {}),
          }}
        >
          {textoDaCobranca(cobranca)}
        </p>
      )}
    </li>
  );
}

const LINHA: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  columnGap: "var(--espaco-4)",
  rowGap: "var(--espaco-1)",
  minHeight: "var(--altura-linha-lista-min)",
  padding: "var(--espaco-3) var(--espaco-4)",
  borderRadius: "var(--raio)",
};

const CARTAO: React.CSSProperties = {
  display: "grid",
  // Primeira fileira: o selo e o "⋯". O resto (texto, gravidade, ação e aviso)
  // ocupa a largura toda, uma fileira cada, na ordem do documento.
  gridTemplateColumns: "minmax(0, 1fr) auto",
  alignItems: "center",
  gap: "var(--espaco-3)",
  padding: "var(--espaco-4)",
  border: "var(--espessura-borda) solid var(--cor-borda)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie)",
};

const TEXTO: React.CSSProperties = { display: "flex", flexDirection: "column", minWidth: 0 };

/** Corpo 15/24 em até duas linhas; o texto inteiro fica no `title`. */
const TITULO: React.CSSProperties = {
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  overflowWrap: "anywhere",
};

/** Uma linha de legenda; o que não cabe vira reticências. */
const CONTEXTO: React.CSSProperties = {
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
/**
 * A lista de linhas da fila. Sem `overflow-x`: a promessa da RN-73 é que nada
 * importante saia da área visível em nenhuma largura, e um contêiner rolável
 * aqui seria justamente o esconderijo.
 */
export function ListaDaFila({
  itens,
  hoje,
  responsaveis,
  podeAbrirDossie,
  arquivados = false,
  cobrancas,
  larguraDoSelo,
  larguraDoBotao,
  onValidar,
  onEncerrar,
  onCobrar,
  onRedirecionar,
  onArquivar,
  onDesarquivar,
}: {
  itens: ManifestacaoIndice[];
  hoje: string | null;
  responsaveis: Responsavel[] | null;
  podeAbrirDossie: boolean;
  // O modo da lista (issue #592). Nasce desligado, que é o da lista de
  // trabalho: quem desenha o arquivo é quem liga o filtro, e não o caso.
  arquivados?: boolean;
  cobrancas: Record<string, ResultadoDaCobranca>;
  /**
   * No visual novo, a largura enxuta do selo e do botão, que a tela mede uma
   * vez para a fila inteira (`PLATAFORMA.md` 4.3): todos iguais na tela.
   */
  larguraDoSelo?: number;
  larguraDoBotao?: number;
  onValidar: (m: ManifestacaoIndice) => void;
  onEncerrar: (m: ManifestacaoIndice) => void;
  onCobrar: (m: ManifestacaoIndice) => void;
  onRedirecionar: (m: ManifestacaoIndice) => void;
  onArquivar: (m: ManifestacaoIndice) => void;
  onDesarquivar: (m: ManifestacaoIndice) => void;
}) {
  const visualNovo = useVisualNovo();
  const cartao = useTelaEstreita();
  if (visualNovo) {
    return (
      <ul
        className="flex flex-col min-w-0"
        style={
          cartao
            ? { gap: "var(--espaco-3)" }
            : {
                border: "var(--espessura-borda) solid var(--cor-borda)",
                borderRadius: "var(--raio)",
                background: "var(--cor-superficie)",
              }
        }
      >
        {itens.map((m) => (
          <LinhaDaFilaNova
            key={m.id}
            m={m}
            hoje={hoje}
            responsaveis={responsaveis}
            podeAbrirDossie={podeAbrirDossie}
            arquivados={arquivados}
            cobranca={cobrancas[m.id]}
            larguraDoSelo={larguraDoSelo}
            larguraDoBotao={larguraDoBotao}
            onValidar={onValidar}
            onEncerrar={onEncerrar}
            onCobrar={onCobrar}
            onRedirecionar={onRedirecionar}
            onArquivar={onArquivar}
            onDesarquivar={onDesarquivar}
          />
        ))}
      </ul>
    );
  }
  return (
    <ul className="divide-y divide-slate-50">
      {itens.map((m) => (
        <LinhaDaFila
          key={m.id}
          m={m}
          hoje={hoje}
          responsaveis={responsaveis}
          podeAbrirDossie={podeAbrirDossie}
          arquivados={arquivados}
          cobranca={cobrancas[m.id]}
          onValidar={onValidar}
          onEncerrar={onEncerrar}
          onCobrar={onCobrar}
          onRedirecionar={onRedirecionar}
          onArquivar={onArquivar}
          onDesarquivar={onDesarquivar}
        />
      ))}
    </ul>
  );
}
