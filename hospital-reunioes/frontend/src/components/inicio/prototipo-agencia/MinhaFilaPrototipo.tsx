"use client";

/**
 * PROTÓTIPO, descartável (#2481 e #2480, ADRs 0120 e 0121). O que a Agência
 * digital põe na Minha Fila do Início, fora da Central de Comando:
 *
 * - No Início (`/inicio?variant=`): A mistura os pedidos da Agência na lista
 *   de sempre, por prazo; B separa um bloco "A Agência pede", em cartões que
 *   já mostram o conteúdo.
 * - A revisão médica (`/inicio/revisao-medica?variant=`): A, só o texto, com
 *   aprovar ou pedir correção; B, frase a frase.
 * - A tarefa de gravação (`/inicio/tarefa-de-gravacao?variant=`): A, tudo
 *   numa página; B, tomada a tomada.
 *
 * Os vídeos escolhidos ficam só na memória da página: nada é enviado.
 */

import Link from "next/link";
import { useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Clapperboard, Film, PenLine, Stethoscope, Upload } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { ListaDeLinhas, type GrupoDaLista } from "@/components/ui/ListaDeLinhas";
import { BarraDeVariantes, useVariante, type VarianteDoPrototipo } from "@/components/prototipo/BarraDeVariantes";
import {
  CAMPO_TEXTO,
  CARTAO,
  CORPO,
  EtiquetaDoFormato,
  LEGENDA,
  LEITURA,
  Miolo,
  PreviaDaPeca,
  ROTULO,
  Sangria,
  TITULO_BLOCO,
  TITULO_SECAO,
  useAvisoBreve,
} from "@/components/central-de-comando/prototipo-agencia/comum";
import { INSTRUCAO, PECAS, TAREFA_DE_GRAVACAO } from "@/components/central-de-comando/prototipo-agencia/dados";

const PECA_EM_REVISAO = PECAS.find((p) => p.id === "parto-humanizado")!;
const REVISOR = "Médico revisor da Obstetrícia";

/* =================================================== o bloco do Início */

export const VARIANTES_DO_INICIO: readonly VarianteDoPrototipo[] = [
  { chave: "A", nome: "Na lista de sempre" },
  { chave: "B", nome: "Bloco da Agência" },
];

export function MinhaFilaDaAgenciaPrototipo() {
  const variante = useVariante(VARIANTES_DO_INICIO);
  const [aviso, avisar] = useAvisoBreve();
  return (
    <section className="space-y-3" aria-label="Protótipo da Agência digital na Minha Fila">
      <p style={LEGENDA}>
        Protótipo: o que a Agência digital põe na Minha Fila. Os itens abaixo dele são os de verdade desta máquina.
      </p>
      {variante === "A" ? <InicioA /> : <InicioB avisar={avisar} />}
      {aviso}
      <BarraDeVariantes variantes={VARIANTES_DO_INICIO} />
    </section>
  );
}

function ir(caminho: string) {
  window.location.assign(caminho);
}

function InicioA() {
  const grupos: GrupoDaLista[] = [
    {
      chave: "fazer",
      titulo: "Para fazer",
      etapa: "aguarda-comecar",
      itens: [
        {
          chave: "revisao",
          nivel: 4,
          situacao: "Vence amanhã",
          titulo: `Revisar o texto: ${PECA_EM_REVISAO.titulo}`,
          contexto: "Revisão médica · Blog · pedida pela Agência digital",
          etiqueta: <Etiqueta tom="turquesa">Revisão médica</Etiqueta>,
          acao: { rotulo: "Revisar", aoClicar: () => ir("/inicio/revisao-medica") },
        },
        {
          chave: "ata",
          nivel: 3,
          situacao: "Vence em 2 dias",
          titulo: "Enviar a Ata da reunião de Qualidade",
          contexto: "Reuniões · Qualidade",
          acao: { rotulo: "Abrir", aoClicar: () => undefined },
        },
        {
          chave: "instrucao",
          nivel: 2,
          situacao: "Dia 22/12",
          titulo: INSTRUCAO.titulo,
          contexto: `Instrução da Agência digital · ${INSTRUCAO.quando}`,
          etiqueta: <Etiqueta tom="dourado">Instrução</Etiqueta>,
          acao: { rotulo: "Ver", aoClicar: () => undefined },
        },
        {
          chave: "gravacao",
          nivel: 2,
          situacao: "Prazo 08/01",
          titulo: `Gravar: ${TAREFA_DE_GRAVACAO.titulo}`,
          contexto: `Tarefa de gravação · para o ${TAREFA_DE_GRAVACAO.pecaDestino}`,
          etiqueta: <Etiqueta tom="coral">Gravação</Etiqueta>,
          acao: { rotulo: "Abrir", aoClicar: () => ir("/inicio/tarefa-de-gravacao") },
        },
      ],
    },
  ];
  return (
    <div className="space-y-2">
      <ListaDeLinhas rotulo="Minha Fila com os pedidos da Agência" grupos={grupos} />
      <p style={LEGENDA}>
        Só o diretor vê, a partir de 10/12, o item Aprovar a pauta de janeiro, que leva à Central de Comando.
      </p>
    </div>
  );
}

function InicioB({ avisar }: { avisar: (t: string) => void }) {
  const [revisado, setRevisado] = useState(false);
  return (
    <section className="p-5 space-y-4" style={CARTAO}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 style={TITULO_SECAO}>A Agência pede</h2>
        <span style={LEGENDA}>3 pedidos</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <article className="p-4 space-y-3 flex flex-col" style={{ ...CARTAO, borderTop: "4px solid var(--cor-alerta-solido)" }}>
          <p className="flex items-center gap-2" style={ROTULO}>
            <Stethoscope size={16} /> Revisão médica · até amanhã
          </p>
          <h3 style={{ ...TITULO_BLOCO, textTransform: "none", letterSpacing: "normal" }}>
            {PECA_EM_REVISAO.titulo}
          </h3>
          <p style={{ ...CORPO, display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {PECA_EM_REVISAO.texto}
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            {revisado ? (
              <Etiqueta tom="sucesso">Texto aprovado</Etiqueta>
            ) : (
              <>
                <Botao
                  tamanho="linha"
                  onClick={() => {
                    setRevisado(true);
                    avisar("Texto aprovado; volta para a Fila de aprovação");
                  }}
                >
                  Aprovar o texto
                </Botao>
                <Link href="/inicio/revisao-medica?variant=A" style={{ ...ROTULO, alignSelf: "center", color: "var(--cor-acao)" }}>
                  Ler inteiro
                </Link>
              </>
            )}
          </div>
        </article>
        <article className="p-4 space-y-3 flex flex-col" style={{ ...CARTAO, borderTop: "4px solid var(--cor-informacao-solido)" }}>
          <p className="flex items-center gap-2" style={ROTULO}>
            <Clapperboard size={16} /> Tarefa de gravação · até 08/01
          </p>
          <h3 style={{ ...TITULO_BLOCO, textTransform: "none", letterSpacing: "normal" }}>
            {TAREFA_DE_GRAVACAO.titulo}
          </h3>
          <p style={CORPO}>
            {TAREFA_DE_GRAVACAO.tomadas.length} tomadas e {TAREFA_DE_GRAVACAO.perguntas.length} perguntas, com roteiro. Para o{" "}
            {TAREFA_DE_GRAVACAO.pecaDestino}.
          </p>
          <div className="mt-auto">
            <Botao variante="contorno" tamanho="linha" onClick={() => ir("/inicio/tarefa-de-gravacao")}>
              Ver o roteiro
            </Botao>
          </div>
        </article>
        <article className="p-4 space-y-3 flex flex-col" style={{ ...CARTAO, borderTop: "4px solid var(--cor-informacao-solido)" }}>
          <p className="flex items-center gap-2" style={ROTULO}>
            <PenLine size={16} /> Instrução · {INSTRUCAO.quando}
          </p>
          <h3 style={{ ...TITULO_BLOCO, textTransform: "none", letterSpacing: "normal" }}>
            {INSTRUCAO.titulo}
          </h3>
          <p style={CORPO}>{INSTRUCAO.como}</p>
          <p style={{ ...LEGENDA, wordBreak: "break-all" }}>{INSTRUCAO.link}</p>
          <div className="mt-auto flex gap-2">
            <Botao
              variante="contorno"
              tamanho="linha"
              onClick={() => {
                void navigator.clipboard?.writeText(INSTRUCAO.link).catch(() => undefined);
                avisar("Link copiado");
              }}
            >
              Copiar o link
            </Botao>
            <Botao variante="texto" tamanho="linha" onClick={() => avisar("Marcado como feito")}>
              Feito
            </Botao>
          </div>
        </article>
      </div>
    </section>
  );
}

/* =================================================== Revisão médica */

export const VARIANTES_DA_REVISAO: readonly VarianteDoPrototipo[] = [
  { chave: "A", nome: "Só o texto" },
  { chave: "B", nome: "Frase a frase" },
];

type Veredito = "aprovado" | "correcao" | null;

export function RevisaoMedicaPrototipo() {
  const variante = useVariante(VARIANTES_DA_REVISAO);
  const [veredito, setVeredito] = useState<Veredito>(null);
  const [aviso, avisar] = useAvisoBreve();
  const concluir = (v: Veredito, texto: string) => {
    setVeredito(v);
    avisar(texto);
  };
  return (
    <Sangria>
      <FaixaDoTopo
        modulo="inicio"
        sobre="Revisão médica"
        titulo="Revisar o texto"
        situacao="A Agência digital pede a sua revisão até amanhã, 04/12. Você vê só esta peça."
      />
      <Miolo>
        {veredito ? (
          <Feito veredito={veredito} desfazer={() => setVeredito(null)} />
        ) : variante === "A" ? (
          <RevisaoA concluir={concluir} />
        ) : (
          <RevisaoB concluir={concluir} />
        )}
      </Miolo>
      {aviso}
      <BarraDeVariantes variantes={VARIANTES_DA_REVISAO} />
    </Sangria>
  );
}

function Feito({ veredito, desfazer }: { veredito: Exclude<Veredito, null>; desfazer: () => void }) {
  return (
    <section className="p-6 space-y-3" style={{ ...CARTAO, maxWidth: 640 }}>
      <h2 style={TITULO_SECAO}>{veredito === "aprovado" ? "Texto aprovado" : "Correção pedida"}</h2>
      <p style={CORPO}>
        {veredito === "aprovado"
          ? "Obrigado. A peça volta para a Fila de aprovação, com a sua revisão registrada."
          : "Obrigado. A Agência refaz o texto com a sua nota, e ele volta para você antes de ir ao ar."}
      </p>
      <div className="flex gap-2">
        <Link href="/inicio" style={{ ...ROTULO, color: "var(--cor-acao)" }}>
          Voltar ao Início
        </Link>
        <Botao variante="texto" tamanho="linha" onClick={desfazer}>
          Protótipo: rever
        </Botao>
      </div>
    </section>
  );
}

function CabecaDaPeca() {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <EtiquetaDoFormato formato={PECA_EM_REVISAO.formato} />
        <span style={LEGENDA}>Blog do Site · vai ao ar em 08/12 · pedido para {REVISOR}</span>
      </div>
      <h2 className="normal-case" style={{ font: "var(--texto-titulo-pagina)", color: "var(--cor-texto-titulo)" }}>
        {PECA_EM_REVISAO.titulo}
      </h2>
    </div>
  );
}

function RevisaoA({ concluir }: { concluir: (v: Veredito, t: string) => void }) {
  const [corrigindo, setCorrigindo] = useState(false);
  const [nota, setNota] = useState("");
  return (
    <article className="p-8 space-y-6" style={{ ...CARTAO, maxWidth: 760 }}>
      <CabecaDaPeca />
      <p style={LEITURA}>{PECA_EM_REVISAO.texto}</p>
      <div className="space-y-3 pt-4" style={{ borderTop: "1px solid var(--cor-borda)" }}>
        <p style={TITULO_BLOCO}>O texto está correto do ponto de vista médico?</p>
        {corrigindo ? (
          <div className="space-y-2">
            <label style={ROTULO} className="block">
              O que corrigir
              <textarea
                rows={3}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                className="mt-2 block w-full px-3 py-2 normal-case"
                style={{ ...CAMPO_TEXTO, letterSpacing: "normal" }}
                placeholder="Acompanhante o tempo todo depende da sala; trocar por 'tem direito a acompanhante'."
              />
            </label>
            <div className="flex gap-2">
              <Botao variante="texto" onClick={() => setCorrigindo(false)}>
                Cancelar
              </Botao>
              <Botao desabilitado={nota.trim().length < 10} onClick={() => concluir("correcao", "Correção enviada à Agência")}>
                Enviar a correção
              </Botao>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Botao onClick={() => concluir("aprovado", "Texto aprovado")}>
              <Check size={18} /> Aprovar o texto
            </Botao>
            <Botao variante="contorno" onClick={() => setCorrigindo(true)}>
              Pedir correção
            </Botao>
          </div>
        )}
      </div>
    </article>
  );
}

const FRASES = PECA_EM_REVISAO.texto.split(/(?<=\.)\s+/);

function RevisaoB({ concluir }: { concluir: (v: Veredito, t: string) => void }) {
  const [marcas, setMarcas] = useState<Record<number, "ok" | "corrigir">>({});
  const [notas, setNotas] = useState<Record<number, string>>({});
  const todas = FRASES.every((_, i) => marcas[i]);
  const corrigir = FRASES.filter((_, i) => marcas[i] === "corrigir").length;
  const notasOk = FRASES.every((_, i) => marcas[i] !== "corrigir" || (notas[i] ?? "").trim().length >= 5);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="p-6 space-y-5" style={CARTAO}>
        <CabecaDaPeca />
        <p style={LEGENDA}>Marque cada frase. Só as marcadas para corrigir pedem nota.</p>
        <ol className="space-y-3">
          {FRASES.map((frase, i) => (
            <li
              key={i}
              className="p-4 space-y-3"
              style={{
                borderRadius: "var(--raio)",
                border: "1px solid var(--cor-borda)",
                background:
                  marcas[i] === "ok"
                    ? "var(--cor-sucesso-fundo)"
                    : marcas[i] === "corrigir"
                      ? "var(--cor-atencao-fundo)"
                      : "var(--cor-superficie)",
              }}
            >
              <p style={LEITURA}>{frase}</p>
              <div className="flex flex-wrap gap-2">
                <Botao
                  variante={marcas[i] === "ok" ? "cheio" : "contorno"}
                  tamanho="linha"
                  onClick={() => setMarcas({ ...marcas, [i]: "ok" })}
                >
                  <Check size={16} /> Correta
                </Botao>
                <Botao
                  variante={marcas[i] === "corrigir" ? "cheio" : "texto"}
                  tamanho="linha"
                  onClick={() => setMarcas({ ...marcas, [i]: "corrigir" })}
                >
                  Corrigir
                </Botao>
              </div>
              {marcas[i] === "corrigir" && (
                <input
                  value={notas[i] ?? ""}
                  onChange={(e) => setNotas({ ...notas, [i]: e.target.value })}
                  placeholder="Como deveria ser"
                  aria-label={`Correção da frase ${i + 1}`}
                  className="block h-10 w-full px-3"
                  style={CAMPO_TEXTO}
                />
              )}
            </li>
          ))}
        </ol>
      </section>
      <aside className="space-y-4 self-start lg:sticky lg:top-4">
        <PreviaDaPeca peca={PECA_EM_REVISAO} />
        <section className="p-5 space-y-3" style={CARTAO}>
          <p style={CORPO}>
            {Object.keys(marcas).length} de {FRASES.length} frases marcadas{corrigir ? `, ${corrigir} para corrigir` : ""}.
          </p>
          <Botao
            desabilitado={!todas || !notasOk}
            onClick={() =>
              corrigir ? concluir("correcao", "Correções enviadas à Agência") : concluir("aprovado", "Texto aprovado")
            }
          >
            {corrigir ? "Enviar as correções" : "Aprovar o texto"}
          </Botao>
        </section>
      </aside>
    </div>
  );
}

/* =================================================== Tarefa de gravação */

export const VARIANTES_DA_GRAVACAO: readonly VarianteDoPrototipo[] = [
  { chave: "A", nome: "Tudo numa página" },
  { chave: "B", nome: "Tomada a tomada" },
];

type Enviados = Record<string, string[]>;

function useVideos() {
  const [enviados, setEnviados] = useState<Enviados>({});
  const [entregue, setEntregue] = useState(false);
  const total = Object.values(enviados).reduce((s, l) => s + l.length, 0);
  return {
    enviados,
    total,
    entregue,
    entregar: () => setEntregue(true),
    reabrir: () => setEntregue(false),
    juntar: (id: string, nomes: string[]) => setEnviados((a) => ({ ...a, [id]: [...(a[id] ?? []), ...nomes] })),
  };
}

type Videos = ReturnType<typeof useVideos>;

function EscolherVideo({ id, videos, rotulo = "Enviar vídeo" }: { id: string; videos: Videos; rotulo?: string }) {
  const entrada = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={entrada}
        type="file"
        accept="video/*"
        multiple
        hidden
        onChange={(e) => {
          const nomes = Array.from(e.target.files ?? []).map((f) => f.name);
          if (nomes.length) videos.juntar(id, nomes);
          e.target.value = "";
        }}
      />
      <Botao variante="contorno" tamanho="linha" onClick={() => entrada.current?.click()}>
        <Upload size={16} /> {rotulo}
      </Botao>
    </>
  );
}

function ListaDeEnviados({ id, videos }: { id: string; videos: Videos }) {
  const lista = videos.enviados[id] ?? [];
  if (!lista.length) return null;
  return (
    <ul className="space-y-1">
      {lista.map((nome, i) => (
        <li key={`${nome}-${i}`} className="flex items-center gap-2" style={LEGENDA}>
          <Film size={14} /> {nome}
        </li>
      ))}
    </ul>
  );
}

export function TarefaDeGravacaoPrototipo() {
  const variante = useVariante(VARIANTES_DA_GRAVACAO);
  const videos = useVideos();
  const [aviso, avisar] = useAvisoBreve();
  const t = TAREFA_DE_GRAVACAO;
  return (
    <Sangria>
      <FaixaDoTopo
        modulo="inicio"
        sobre="Tarefa de gravação"
        titulo={t.titulo}
        situacao={`Para o ${t.pecaDestino}. Envie os vídeos até ${t.prazoTexto}. Pedido para: ${t.quem}.`}
        acao={
          videos.entregue ? undefined : (
            <Botao
              variante="clara"
              desabilitado={videos.total === 0}
              onClick={() => {
                videos.entregar();
                avisar("Vídeos entregues à Agência");
              }}
            >
              Entregar {videos.total || ""} vídeos
            </Botao>
          )
        }
      />
      <Miolo>
        {videos.entregue ? (
          <section className="p-6 space-y-3" style={{ ...CARTAO, maxWidth: 640 }}>
            <h2 style={TITULO_SECAO}>Vídeos entregues</h2>
            <p style={CORPO}>
              A Agência monta o Reels com os {videos.total} vídeos e ele entra na Fila de aprovação. Se faltar uma tomada, o
              pedido volta para você.
            </p>
            <Botao variante="texto" tamanho="linha" onClick={videos.reabrir}>
              Protótipo: voltar
            </Botao>
          </section>
        ) : variante === "A" ? (
          <GravacaoA videos={videos} />
        ) : (
          <GravacaoB videos={videos} />
        )}
      </Miolo>
      {aviso}
      <BarraDeVariantes variantes={VARIANTES_DA_GRAVACAO} />
    </Sangria>
  );
}

function Cuidados() {
  return (
    <Aviso estado="atencao" titulo="Antes de gravar">
      <ul className="space-y-1">
        {TAREFA_DE_GRAVACAO.cuidados.map((c) => (
          <li key={c}>· {c}</li>
        ))}
      </ul>
    </Aviso>
  );
}

function GravacaoA({ videos }: { videos: Videos }) {
  const t = TAREFA_DE_GRAVACAO;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-6 min-w-0">
        <section className="p-5 space-y-2" style={CARTAO}>
          <h2 style={TITULO_BLOCO}>Para quê</h2>
          <p style={LEITURA}>{t.objetivo}</p>
        </section>
        <section className="p-5 space-y-3" style={CARTAO}>
          <h2 style={TITULO_BLOCO}>Roteiro, 60 segundos</h2>
          <ol className="space-y-3">
            {t.roteiro.map((r) => (
              <li key={r.tempo} className="grid grid-cols-[88px_minmax(0,1fr)] gap-3">
                <span style={{ ...ROTULO, fontVariantNumeric: "tabular-nums" }}>{r.tempo}</span>
                <span style={CORPO}>{r.fala}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="p-5 space-y-3" style={CARTAO}>
          <h2 style={TITULO_BLOCO}>Perguntas para a entrevista</h2>
          <ol className="space-y-2 list-decimal pl-5" style={CORPO}>
            {t.perguntas.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        </section>
        <Cuidados />
      </div>
      <section className="p-5 space-y-4 self-start" style={CARTAO}>
        <div className="flex items-baseline justify-between">
          <h2 style={TITULO_BLOCO}>Tomadas</h2>
          <span style={LEGENDA}>
            {t.tomadas.filter((tm) => videos.enviados[tm.id]?.length).length} de {t.tomadas.length} com vídeo
          </span>
        </div>
        <ul className="space-y-3">
          {t.tomadas.map((tm) => {
            const tem = Boolean(videos.enviados[tm.id]?.length);
            return (
              <li key={tm.id} className="p-3 space-y-2" style={{ border: "1px solid var(--cor-borda)", borderRadius: "var(--raio)" }}>
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-6 w-6 flex-none items-center justify-center"
                    style={{
                      borderRadius: "var(--raio-pequeno)",
                      background: tem ? "var(--cor-sucesso-solido)" : "var(--cor-superficie-rebaixada)",
                      color: tem ? "var(--cor-texto-sobre-cor)" : "var(--cor-texto-secundario)",
                    }}
                  >
                    {tem ? <Check size={14} /> : <span style={ROTULO}>{tm.id.toUpperCase()}</span>}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p style={CORPO}>{tm.texto}</p>
                    <p style={LEGENDA}>{tm.detalhe}</p>
                    <ListaDeEnviados id={tm.id} videos={videos} />
                  </div>
                  <EscolherVideo id={tm.id} videos={videos} rotulo={tem ? "Mais" : "Enviar"} />
                </div>
              </li>
            );
          })}
        </ul>
        <p style={LEGENDA}>Pode enviar do celular, direto da galeria. Os vídeos ficam no Acervo, com a tarefa.</p>
      </section>
    </div>
  );
}

function GravacaoB({ videos }: { videos: Videos }) {
  const t = TAREFA_DE_GRAVACAO;
  const [atual, setAtual] = useState(0);
  const tomada = t.tomadas[atual];
  const ehEntrevista = tomada.id === "e";
  return (
    <div className="space-y-6">
      <Cuidados />
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav aria-label="Tomadas" className="space-y-1">
          {t.tomadas.map((tm, i) => {
            const tem = Boolean(videos.enviados[tm.id]?.length);
            return (
              <button
                key={tm.id}
                type="button"
                onClick={() => setAtual(i)}
                aria-current={i === atual ? "step" : undefined}
                className="flex w-full items-center gap-2 p-2 text-left normal-case"
                style={{
                  ...CORPO,
                  letterSpacing: "normal",
                  cursor: "pointer",
                  border: 0,
                  borderRadius: "var(--raio-pequeno)",
                  background: i === atual ? "var(--cor-superficie-selecionada)" : "transparent",
                }}
              >
                {tem ? (
                  <Check size={16} style={{ color: "var(--cor-sucesso-texto)", flex: "none" }} />
                ) : (
                  <span style={{ ...ROTULO, width: 16, flex: "none" }}>{i + 1}</span>
                )}
                {tm.texto}
              </button>
            );
          })}
        </nav>
        <section className="p-6 space-y-5" style={CARTAO}>
          <p style={LEGENDA}>
            Tomada {atual + 1} de {t.tomadas.length}
          </p>
          <h2 className="normal-case" style={{ font: "var(--texto-titulo-pagina)", color: "var(--cor-texto-titulo)" }}>
            {tomada.texto}
          </h2>
          <p style={LEITURA}>{tomada.detalhe}.</p>
          <p style={LEGENDA}>No roteiro: {t.roteiro[Math.min(atual, t.roteiro.length - 1)].fala}</p>
          {ehEntrevista && (
            <div className="p-4 space-y-2" style={{ background: "var(--cor-superficie-rebaixada)", borderRadius: "var(--raio)" }}>
              <p style={ROTULO}>As perguntas</p>
              <ol className="space-y-1 list-decimal pl-5" style={CORPO}>
                {t.perguntas.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
            </div>
          )}
          <div className="space-y-2">
            <EscolherVideo id={tomada.id} videos={videos} rotulo="Enviar o vídeo desta tomada" />
            <ListaDeEnviados id={tomada.id} videos={videos} />
          </div>
          <div className="flex justify-between pt-2" style={{ borderTop: "1px solid var(--cor-borda)" }}>
            <Botao variante="texto" tamanho="linha" desabilitado={atual === 0} onClick={() => setAtual(atual - 1)}>
              <ChevronLeft size={16} /> Anterior
            </Botao>
            <Botao variante="texto" tamanho="linha" desabilitado={atual === t.tomadas.length - 1} onClick={() => setAtual(atual + 1)}>
              {videos.enviados[tomada.id]?.length ? "Próxima" : "Pular"} <ChevronRight size={16} />
            </Botao>
          </div>
        </section>
      </div>
    </div>
  );
}
