"use client";

/**
 * O Quadro da Tecnologia na tela larga (issue #1642, PRD #1641, ADR 0090).
 *
 * As Demandas em colunas pela Etapa, lida do GitHub: ninguém arrasta card nem
 * muda Etapa aqui. A regra das colunas (o que entra em cada uma, a ordem, o
 * teto de Entregue) é o `colunasDoQuadro`; esta tela só desenha.
 *
 * A página rola inteira: as colunas não têm rolagem própria, e o cabeçalho de
 * cada uma (Etapa e contagem) fica fixo no topo. As colunas esticam até a
 * altura da maior, para o cabeçalho da coluna curta não sair da tela antes
 * das outras. O `data-quadro` é a marca que o `globals.css` procura para o
 * `<main>` do AppShell deixar o `sticky` valer na rolagem da página.
 *
 * O card é compacto (decisão 4): Número da Demanda, título, Bug ou Melhoria,
 * iniciais do Responsável, partes do PRD, a versão em Em produção, o selo
 * "Envio falhou", o selo do Projeto (issue #1715, ADR 0093, decisão 8), o
 * botão do vídeo da Demonstração, o Ver o plano (issue #2010) e o selo
 * "Implantação X de Y" enquanto falta Pedido de implantação (issue #2209). Data, quem pediu e o
 * "Conversar" ficam na Demanda aberta.
 */

import { Check, Play, Presentation } from "lucide-react";
import { useId } from "react";

import { useVisualNovo } from "@/hooks/useVisualNovo";

import { ASSISTIR_A_DEMONSTRACAO, VER_O_PLANO } from "./DocumentoDoCard";
import { ETAPA_DO_GRUPO, MarcaDaTecnologia, TOM_DA_CLASSIFICACAO, tomDoProjeto } from "./visualNovo";

import {
  CLASSIFICACAO_CLASSE,
  CLASSIFICACAO_ROTULO,
  ColunaDoQuadro,
  colunasDoQuadro,
  Demanda,
  ENVIO_FALHOU,
  iniciais,
  linkDaDemonstracao,
  linkDoPlano,
  nomeDoNumero,
  partesDoCard,
  classeDoProjeto,
  rotuloDoProjeto,
  seloDaImplantacao,
} from "./demandas";

const COLUNA_VAZIA = "Nenhum pedido.";
/** A coluna vazia no visual novo (issue #2414): os filtros podem ser a causa. */
export const COLUNA_VAZIA_COM_FILTROS = "Nada nesta etapa com esses filtros.";
/** O pé da coluna Entregue: as Entregas guardam também o que passou dos 30 dias (issue #1644). */
export const VER_TODOS_NAS_ENTREGAS = "Ver todos nas Entregas";
/** O mesmo pé no visual novo, com a grafia da referência (issue #2414). */
export const VER_TODAS_NAS_ENTREGAS = "Ver todas nas Entregas →";

/** O nome que o leitor de tela diz do card: o Número e o título. */
function nomeDoCard(demanda: Demanda): string {
  const numero = nomeDoNumero(demanda);
  return numero ? `${numero}: ${demanda.titulo}` : demanda.titulo;
}

/** As partes do PRD numa barra fina. A issue simples não tem barra. */
function PartesNoCardCompacto({ demanda }: { demanda: Demanda }) {
  const partes = partesDoCard(demanda);
  if (!partes) return null;
  const largura = `${Math.round((partes.entregues / partes.total) * 100)}%`;
  return (
    <span className="flex items-center gap-2">
      <span
        role="progressbar"
        aria-label="Partes entregues"
        aria-valuemin={0}
        aria-valuemax={partes.total}
        aria-valuenow={partes.entregues}
        className="h-1 flex-1 rounded-full bg-slate-100 overflow-hidden"
      >
        <span
          className="block h-full rounded-full bg-emerald-500"
          style={{ width: largura }}
        />
      </span>
      <span className="normal-case text-[11px] font-medium text-text-secondary whitespace-nowrap">
        {partes.entregues} de {partes.total} partes
      </span>
    </span>
  );
}

/**
 * O vídeo da Demonstração direto do card, sem abrir a Demanda: um botão
 * redondo com o play, num brilho que passa devagar (não pisca). Fica fora do
 * botão do card, porque link dentro de botão não é HTML válido; por isso vem
 * por cima, no canto de baixo.
 */
function VideoDaDemonstracao({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ASSISTIR_A_DEMONSTRACAO}
      title={ASSISTIR_A_DEMONSTRACAO}
      className="brilho-da-demonstracao absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-md shadow-violet-500/40 ring-2 ring-violet-200 transition duration-150 ease-out motion-reduce:transition-none hover:scale-110 hover:shadow-lg hover:shadow-violet-500/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <Play
        aria-hidden="true"
        className="w-3.5 h-3.5 ml-0.5"
        fill="currentColor"
      />
    </a>
  );
}

/**
 * A página do plano direto do card (issue #2010, ADR 0108, decisão 2): um
 * botão quadrado no formato do botão da Demonstração, na cor da marca, com um
 * check pequeno quando o diretor já validou. Sozinho, fica no canto; com o
 * vídeo, ao lado dele. Só abre a página: validar segue pelo link do e-mail.
 */
function PaginaDoPlano({ url, validado, aoLadoDoVideo }: { url: string; validado: boolean; aoLadoDoVideo: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={validado ? `${VER_O_PLANO}, já validado` : VER_O_PLANO}
      title={VER_O_PLANO}
      className={`absolute bottom-2.5 ${aoLadoDoVideo ? "right-12" : "right-2.5"} w-8 h-8 rounded-lg flex items-center justify-center bg-primary text-white shadow-md shadow-primary/30 transition duration-150 ease-out motion-reduce:transition-none hover:scale-110 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}
    >
      <Presentation aria-hidden="true" className="w-4 h-4" />
      {validado && (
        <span
          data-plano-validado
          aria-hidden="true"
          className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white flex items-center justify-center"
        >
          <Check className="w-2.5 h-2.5" strokeWidth={3} />
        </span>
      )}
    </a>
  );
}

/**
 * Um card do Quadro: um botão que abre a Demanda e, quando há vídeo, o botão
 * da Demonstração ao lado, que abre o vídeo direto. O `data-demanda` é por
 * onde o painel devolve o foco ao card quando fecha (issue #1643).
 */
function CardDoQuadro({
  demanda,
  onAbrir,
}: {
  demanda: Demanda;
  onAbrir: () => void;
}) {
  const idDosDetalhes = useId();
  const visualNovo = useVisualNovo();
  const numero = nomeDoNumero(demanda);
  const classificacao = demanda.classificacao;
  const versao = demanda.etapa === "em_producao" ? demanda.versao : null;
  const implantacao = seloDaImplantacao(demanda);
  const demonstracao = linkDaDemonstracao(demanda);
  const plano = linkDoPlano(demanda);
  // Os selos abrem espaço para os botões do canto: um ou os dois.
  const espacoDosBotoes = demonstracao && plano ? "min-h-6 pr-20" : demonstracao || plano ? "min-h-6 pr-10" : "";
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onAbrir}
        data-demanda={demanda.id}
        aria-label={nomeDoCard(demanda)}
        aria-describedby={idDosDetalhes}
        className="w-full flex flex-col gap-2 p-3 rounded-xl border border-border bg-white text-left shadow-sm transition duration-150 ease-out motion-reduce:transition-none hover:border-primary/40 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex items-center justify-between gap-2 min-h-6">
          <span className="normal-case text-[11px] font-medium text-text-secondary">
            {numero}
          </span>
          {/* No visual novo o responsável sai do card (issue #2414): fica na dica e no Documento do card. */}
          {demanda.responsavel && !visualNovo && (
            <span
              aria-hidden="true"
              title={demanda.responsavel}
              className="w-6 h-6 shrink-0 rounded-full bg-primary/10 text-primary text-[10px] font-bold flex items-center justify-center"
            >
              {iniciais(demanda.responsavel)}
            </span>
          )}
        </span>
        <span className="normal-case text-sm font-semibold leading-snug text-text-primary line-clamp-3">
          {demanda.titulo}
        </span>
        <PartesNoCardCompacto demanda={demanda} />
        <span
          id={idDosDetalhes}
          className={`flex flex-wrap items-center gap-1 ${espacoDosBotoes}`}
        >
          {classificacao && (
            <MarcaDaTecnologia
              tom={TOM_DA_CLASSIFICACAO[classificacao]}
              classeDeHoje={`px-1.5 py-0.5 rounded text-[11px] font-medium ${CLASSIFICACAO_CLASSE[classificacao]}`}
            >
              {CLASSIFICACAO_ROTULO[classificacao]}
            </MarcaDaTecnologia>
          )}
          {demanda.projeto && (
            <MarcaDaTecnologia
              tom={tomDoProjeto(demanda.projeto)}
              classeDeHoje={`px-1.5 py-0.5 rounded text-[11px] font-medium ${classeDoProjeto(demanda.projeto)}`}
            >
              {rotuloDoProjeto(demanda.projeto, demanda.projeto_nome)}
            </MarcaDaTecnologia>
          )}
          {versao && !visualNovo && (
            <MarcaDaTecnologia
              tom="verde"
              classeDeHoje="normal-case px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-100 text-emerald-800"
            >
              {versao}
            </MarcaDaTecnologia>
          )}
          {implantacao && (
            <MarcaDaTecnologia
              tom="amarelo"
              classeDeHoje="px-1.5 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800"
            >
              {implantacao}
            </MarcaDaTecnologia>
          )}
          {demanda.envio_falhou && (
            <MarcaDaTecnologia
              tom="critico"
              classeDeHoje="px-1.5 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700"
            >
              {ENVIO_FALHOU}
            </MarcaDaTecnologia>
          )}
          {demanda.responsavel && (
            <span className="sr-only">Responsável: {demanda.responsavel}</span>
          )}
        </span>
        {versao && visualNovo && (
          <span
            data-versao-no-pe=""
            className="normal-case"
            style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}
          >
            Em produção desde {versao}
          </span>
        )}
      </button>
      {demonstracao && <VideoDaDemonstracao url={demonstracao} />}
      {plano && <PaginaDoPlano url={plano} validado={!!demanda.plano_validado} aoLadoDoVideo={!!demonstracao} />}
    </div>
  );
}

/**
 * Uma coluna: o cabeçalho fixo no topo da página e os cards, sem rolagem
 * própria. A Entregue tem no pé o "Ver todos nas Entregas", sempre à vista.
 */
function ColunaDoQuadroNaTela({
  coluna,
  onAbrir,
  onVerEntregas,
}: {
  coluna: ColunaDoQuadro;
  onAbrir: (demanda: Demanda) => void;
  onVerEntregas?: () => void;
}) {
  const visualNovo = useVisualNovo();
  return (
    <section
      aria-label={coluna.rotulo}
      data-coluna-do-quadro=""
      className={`min-w-0 flex flex-col gap-2 ${visualNovo ? "p-(--espaco-3) rounded-(--raio) bg-(--cor-superficie-rebaixada)" : ""}`}
    >
      {visualNovo ? (
        // Como na referência (issue #2414): a etapa à esquerda e a contagem à
        // direita, sem a cor de fundo por etapa; o `data-etapa` guarda a família.
        <h3
          data-etapa={ETAPA_DO_GRUPO[coluna.etapa]}
          className="sticky top-0 z-10 flex items-center justify-between gap-2 py-2 bg-(--cor-superficie-rebaixada)"
          style={{
            font: "var(--texto-botao)",
            textTransform: "uppercase",
            letterSpacing: "var(--entreletra-caixa-alta)",
            color: "var(--cor-texto-titulo)",
          }}
        >
          <span>{coluna.rotulo}</span>
          <span data-contador="">{coluna.contagem}</span>
        </h3>
      ) : (
        <h3 className="sticky top-0 z-10 flex items-center justify-between gap-2 py-2 bg-bg text-xs font-semibold text-text-secondary">
          <span>{coluna.rotulo}</span>
          <span className="min-w-6 px-2 py-0.5 rounded-full bg-slate-200 text-center text-text-primary">
            {coluna.contagem}
          </span>
        </h3>
      )}
      {coluna.cards.length === 0 ? (
        <p className="px-1 text-xs text-slate-400">{visualNovo ? COLUNA_VAZIA_COM_FILTROS : COLUNA_VAZIA}</p>
      ) : (
        <ul className="space-y-2">
          {coluna.cards.map((demanda) => (
            <li key={demanda.id}>
              <CardDoQuadro
                demanda={demanda}
                onAbrir={() => onAbrir(demanda)}
              />
            </li>
          ))}
        </ul>
      )}
      {coluna.etapa === "entregue" && onVerEntregas && (
        <button
          type="button"
          onClick={onVerEntregas}
          className="self-start px-1 text-xs font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
        >
          {visualNovo ? VER_TODAS_NAS_ENTREGAS : VER_TODOS_NAS_ENTREGAS}
        </button>
      )}
    </section>
  );
}

export function QuadroDaTecnologia({
  demandas,
  comNaoSeraFeita,
  onAbrir,
  onVerEntregas,
}: {
  demandas: Demanda[];
  /** O interruptor "Mostrar as que não serão feitas" da barra: a sexta coluna, no fim. */
  comNaoSeraFeita: boolean;
  onAbrir: (demanda: Demanda) => void;
  /** Troca para a aba Entregas; quem passa é o módulo da aba. */
  onVerEntregas?: () => void;
}) {
  const colunas = colunasDoQuadro(demandas, comNaoSeraFeita, new Date());
  return (
    <section
      aria-label="Quadro"
      data-quadro=""
      className={`grid gap-4 ${colunas.length > 5 ? "grid-cols-6" : "grid-cols-5"}`}
    >
      {colunas.map((coluna) => (
        <ColunaDoQuadroNaTela
          key={coluna.etapa}
          coluna={coluna}
          onAbrir={onAbrir}
          onVerEntregas={onVerEntregas}
        />
      ))}
    </section>
  );
}
