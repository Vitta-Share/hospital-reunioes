"use client";

/**
 * O relato do Canal de Conduta em passos (issue #1843, especificação seção 4,
 * P0 a P6, no layout que a Diretoria aprovou).
 *
 * Sem login e sem nada no endereço: o passo em que a pessoa está, o que ela
 * escreveu, o protocolo e o código moram só no estado desta tela. Voltar não
 * perde nada; sair da página perde tudo, de propósito. O protocolo e o código
 * aparecem uma vez, no P6, e o rascunho é apagado da memória no mesmo
 * instante em que o servidor responde.
 *
 * Ao abrir a revisão (P5), o agente lê o texto uma vez (issue #1848). Se o
 * assunto parece de outro destino e não há termo da regra de proteção, a tela
 * mostra o aviso fixo do destino. O relato nunca é bloqueado: o envio vira
 * "Registrar mesmo assim". Ver o contato do DP não envia nem guarda nada; ir
 * para a Ouvidoria leva o texto pela memória da aba, nunca pelo endereço.
 */

import { SoNoVisualDeHoje, TituloDaTela } from "@/components/publico/CascaPublica";
import {
  BlocoPublico,
  CLASSE_DO_LINK_DO_PE,
  CLASSE_DO_ROTULO_PUBLICO,
  CartaoDePasso,
  ItensDaAbertura,
} from "@/components/publico/CartaoDePasso";
import { OpcoesGrandes } from "@/components/publico/OpcoesGrandes";
import { TelaFinalPublica } from "@/components/publico/TelaFinalPublica";
import { Aviso } from "@/components/ui/Aviso";
import { Botao, classeDoBotao } from "@/components/ui/Botao";
import { AreaDeTexto, Campo } from "@/components/ui/Campo";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2, Paperclip, ShieldCheck } from "lucide-react";
import {
  ACEITOS,
  ASSUNTOS,
  AVISO_DOS_ANEXOS,
  AVISOS_DO_PASSO_1,
  AVISOS_PADRAO,
  FalhaDoEnvio,
  LIMITE_DO_RELATO,
  LINHA_DA_IA,
  MAXIMO_DE_ANEXOS,
  RASCUNHO_VAZIO,
  TEXTOS_DO_AVISO,
  conferirAnexo,
  dataLegivel,
  enviarAnexo,
  enviarConfianca,
  enviarRelato,
  lerAvisoDaRevisao,
  lerAvisos,
  type DestinoDoAviso,
  type Protocolo,
  type Rascunho,
  type SimNaoNaoSei,
  type TextoDaTela,
  type TextoVigente,
} from "@/lib/conduta/relato";
import { ENDERECO_DA_OUVIDORIA } from "@/lib/conduta/publico";
import { guardarTextoParaAOuvidoria } from "@/lib/ouvidoria/texto-do-canal";

const TOTAL_DE_PASSOS = 6;

// Alvo de toque de 44 px em tudo que se aperta: a tela é feita para o celular.
const CAMPO =
  "w-full min-h-[44px] rounded-xl border border-border px-3 py-2.5 text-base text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";
const ROTULO = "block text-sm font-semibold text-slate-700";
const BOTAO_PRINCIPAL =
  "flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-base font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed";
const BOTAO_SECUNDARIO =
  "flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-white px-4 py-3 text-base font-semibold text-slate-600 hover:border-primary/40";
const CARTAO = "bg-white rounded-2xl border border-border px-5 py-6 space-y-5";

const SIM_NAO_NAO_SEI: { valor: SimNaoNaoSei; rotulo: string }[] = [
  { valor: "sim", rotulo: "Sim" },
  { valor: "nao", rotulo: "Não" },
  { valor: "nao_sei", rotulo: "Não sei" },
];

const E_AQUI = [
  "Assédio moral ou sexual",
  "Discriminação",
  "Violência",
  "Furto, desvio ou fraude",
  "Comissão ou propina",
  "Registro falso",
  "Acesso indevido a dados",
  "Retaliação",
];

function opcao(escolhida: boolean): string {
  return `min-h-[44px] w-full rounded-xl border px-3 py-3 text-base font-semibold text-left transition-colors ${
    escolhida ? "border-primary bg-primary/10 text-primary" : "border-border bg-white text-slate-600 hover:border-primary/40"
  }`;
}

function Opcional() {
  return <span className="font-normal normal-case text-slate-400"> (opcional)</span>;
}

/** Um grupo de escolhas de um toque, com o rótulo lido pelo leitor de tela. */
function Escolhas<T extends string>({
  id,
  rotulo,
  opcoes,
  escolhida,
  aoEscolher,
  opcional = false,
  colunas = "grid-cols-3",
}: {
  id: string;
  rotulo: string;
  opcoes: { valor: T; rotulo: string; detalhe?: string }[];
  escolhida: T | null;
  aoEscolher: (valor: T | null) => void;
  opcional?: boolean;
  colunas?: string;
}) {
  return (
    <div className="space-y-1.5">
      <p id={id} className={`etiqueta ${ROTULO}`}>
        {rotulo}
        {opcional && <Opcional />}
      </p>
      <div role="group" aria-labelledby={id} className={`grid ${colunas} gap-2`}>
        {opcoes.map(({ valor, rotulo: texto, detalhe }) => (
          <button
            key={valor}
            type="button"
            aria-pressed={escolhida === valor}
            // Na pergunta opcional, tocar de novo desfaz a escolha.
            onClick={() => aoEscolher(opcional && escolhida === valor ? null : valor)}
            className={opcao(escolhida === valor)}
          >
            {texto}
            {detalhe && <span className="block text-sm font-normal normal-case text-slate-500">{detalhe}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function CampoDeTexto({
  id,
  rotulo,
  valor,
  aoMudar,
  limite,
  placeholder,
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  limite: number;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={ROTULO}>
        {rotulo}
        <Opcional />
      </label>
      <input
        id={id}
        className={CAMPO}
        value={valor}
        maxLength={limite}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => aoMudar(e.target.value)}
      />
    </div>
  );
}

/** Os anexos do passo 4 (issue #1844) e do complemento do acompanhamento
 * (issue #2187). O arquivo fora da lista nem entra na
 * lista: o relato segue sem ele. O nome aparece só aqui, no aparelho. */
export function Anexos({ arquivos, aoMudar }: { arquivos: File[]; aoMudar: (arquivos: File[]) => void }) {
  const [recusas, setRecusas] = useState<string[]>([]);
  const visualNovo = useVisualNovo();
  const entrada = useRef<HTMLInputElement>(null);

  function escolher(escolhidos: FileList | null) {
    const novos: File[] = [];
    const recusados: string[] = [];
    for (const arquivo of Array.from(escolhidos ?? [])) {
      const motivo =
        arquivos.length + novos.length >= MAXIMO_DE_ANEXOS
          ? `O relato aceita até ${MAXIMO_DE_ANEXOS} anexos.`
          : conferirAnexo(arquivo);
      if (motivo) recusados.push(`${arquivo.name}: ${motivo}`);
      else novos.push(arquivo);
    }
    setRecusas(recusados);
    aoMudar([...arquivos, ...novos]);
  }

  // No visual novo (issue #2463): o botão "Anexar prova" em contorno, a lista e
  // as recusas com as peças do design system. O input fica escondido e quem
  // abre a escolha é um botão de verdade, que recebe foco pelo teclado.
  if (visualNovo) {
    return (
      <div className="flex min-w-0 flex-col gap-[var(--espaco-2)]">
        <Botao
          variante="contorno"
          className="self-start"
          aria-describedby="anexos-tipos anexos-aviso"
          onClick={() => entrada.current?.click()}
        >
          <Paperclip aria-hidden size={16} />
          Anexar prova (print, áudio, foto)
        </Botao>
        <input
          ref={entrada}
          id="anexos"
          type="file"
          multiple
          hidden
          tabIndex={-1}
          aria-label="Anexar prova"
          accept={ACEITOS}
          aria-describedby="anexos-tipos anexos-aviso"
          onChange={(e) => {
            escolher(e.target.files);
            e.target.value = "";
          }}
        />
        <span id="anexos-tipos" className="[font:var(--texto-legenda)] text-[color:var(--cor-texto-secundario)]">
          Opcional. Foto (JPG, PNG ou WEBP), PDF ou áudio (MP3, M4A, OGG ou WAV).
        </span>
        <span id="anexos-aviso" className="[font:var(--texto-legenda)] text-[color:var(--cor-texto-secundario)]">
          {AVISO_DOS_ANEXOS}
        </span>
        {recusas.length > 0 && (
          <Aviso estado="critico" titulo="Arquivo recusado">
            {recusas.join(" ")}
          </Aviso>
        )}
        {arquivos.length > 0 && (
          <ul aria-label="Arquivos anexados" className="flex flex-col gap-[var(--espaco-2)]">
            {arquivos.map((arquivo, indice) => (
              <li
                key={`${indice}-${arquivo.name}`}
                className="flex min-w-0 items-center justify-between gap-[var(--espaco-2)] [font:var(--texto-corpo)] text-[color:var(--cor-texto)]"
              >
                <span className="min-w-0 break-all normal-case">{arquivo.name}</span>
                <Botao
                  variante="texto"
                  tamanho="linha"
                  aria-label={`Remover ${arquivo.name}`}
                  onClick={() => aoMudar(arquivos.filter((_, outro) => outro !== indice))}
                >
                  Remover
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor="anexos" className={ROTULO}>
        Anexos
        <Opcional />
      </label>
      <p id="anexos-tipos" className="text-sm text-slate-500">
        Foto (JPG, PNG ou WEBP), PDF ou áudio (MP3, M4A, OGG ou WAV).
      </p>
      <p id="anexos-aviso" className="text-sm text-slate-500">
        {AVISO_DOS_ANEXOS}
      </p>
      <input
        id="anexos"
        type="file"
        multiple
        accept={ACEITOS}
        aria-describedby="anexos-tipos anexos-aviso"
        className="block w-full min-h-[44px] text-base text-slate-700"
        onChange={(e) => {
          escolher(e.target.files);
          e.target.value = "";
        }}
      />
      {recusas.length > 0 && (
        <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 space-y-1">
          {recusas.map((recusa) => (
            <p key={recusa}>{recusa}</p>
          ))}
        </div>
      )}
      {arquivos.length > 0 && (
        <ul aria-label="Arquivos anexados" className="space-y-2">
          {arquivos.map((arquivo, indice) => (
            <li
              key={`${indice}-${arquivo.name}`}
              className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2 text-base text-slate-800"
            >
              <span className="break-all normal-case">{arquivo.name}</span>
              <button
                type="button"
                aria-label={`Remover ${arquivo.name}`}
                onClick={() => aoMudar(arquivos.filter((_, outro) => outro !== indice))}
                className="min-h-[44px] shrink-0 px-2 text-sm font-semibold text-primary"
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Progresso({ passo }: { passo: number }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm text-slate-500">
        Passo {passo} de {TOTAL_DE_PASSOS}
      </p>
      <div
        role="progressbar"
        aria-label="Progresso do relato"
        aria-valuemin={1}
        aria-valuemax={TOTAL_DE_PASSOS}
        aria-valuenow={passo}
        className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden"
      >
        <div className="h-full bg-primary transition-all" style={{ width: `${(passo / TOTAL_DE_PASSOS) * 100}%` }} />
      </div>
    </div>
  );
}

function Copiar({ rotulo, valor }: { rotulo: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-slate-50 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm text-slate-500">{rotulo}</p>
        <p className="text-xl font-bold tracking-wider text-slate-900 font-mono break-all">{valor}</p>
      </div>
      <button
        type="button"
        onClick={copiar}
        aria-label={`Copiar ${rotulo.toLowerCase()}`}
        className="flex shrink-0 min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-slate-600"
      >
        {copiado ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
        {copiado ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}

function Entrada({ aoComecar }: { aoComecar: () => void }) {
  return (
    <div className="space-y-6 text-center">
      <div className="space-y-2">
        {/* No visual novo, o nome do canal e "Agir certo." estão na faixa de marca. */}
        <SoNoVisualDeHoje>
          <h1 className="text-2xl font-bold text-slate-900">Canal de Conduta</h1>
          <p className="text-base text-slate-700">AGIR CERTO é um dos nossos propósitos. Este canal existe para isso.</p>
        </SoNoVisualDeHoje>
        <p className="text-base font-semibold text-slate-900">Você pode relatar sem dizer quem é.</p>
      </div>
      <ul aria-label="O que o canal garante" className="flex flex-wrap justify-center gap-2">
        {["Sem login", "Sem registro de IP", "Só o Comitê lê"].map((selo) => (
          <li
            key={selo}
            className="flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1 text-sm text-slate-600"
          >
            <ShieldCheck className="w-4 h-4 text-primary" aria-hidden />
            {selo}
          </li>
        ))}
      </ul>
      <div className="space-y-2">
        <button type="button" onClick={aoComecar} className={BOTAO_PRINCIPAL}>
          Fazer relato
        </button>
        <a href="/conduta/acompanhar" className={BOTAO_SECUNDARIO}>
          Acompanhar relato
        </a>
      </div>
      <p className="text-sm text-slate-600 text-left">
        Este canal trata de conduta grave: assédio, discriminação, violência, fraude e desvio. Não trata de salário,
        escala, benefícios nem de atendimento a pacientes.
      </p>
      <section aria-labelledby="e-aqui" className="text-left space-y-2">
        <h2 id="e-aqui" className="text-base font-semibold text-slate-900">
          É aqui
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-slate-700">
          {E_AQUI.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <a href="/api/conduta/codigo-de-conduta" rel="noreferrer" className="block text-sm font-semibold text-primary underline">
        Código de Conduta
      </a>
    </div>
  );
}

/** O rótulo, a pergunta e o texto de cada passo no visual novo (issue #2463, `T.conduta`). */
const PASSOS_NO_VISUAL_NOVO: { rotulo: string; pergunta: string; texto?: string }[] = [
  { rotulo: "Antes de começar", pergunta: "Como o seu relato é tratado" },
  { rotulo: "Como relatar", pergunta: "Como você quer relatar?" },
  { rotulo: "Sobre o quê", pergunta: "Sobre o que é o relato?" },
  {
    rotulo: "O que aconteceu",
    pergunta: "Conte o que aconteceu",
    texto: "Conte com suas palavras. Não precisa ter provas nem certeza. Datas e lugares ajudam o Comitê a apurar.",
  },
  { rotulo: "Revisão", pergunta: "Confira antes de enviar" },
];

/** A caixa de marcar das telas públicas (`pub-check` do protótipo). */
function CaixaDeMarcar({
  marcada,
  aoMudar,
  children,
}: {
  marcada: boolean;
  aoMudar: (marcada: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-[var(--espaco-3)] rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid border-[color:var(--cor-borda-controle)] bg-[var(--cor-superficie)] px-[14px] py-[var(--espaco-3)] normal-case [font:var(--texto-corpo)] text-[color:var(--cor-texto)]">
      <input
        type="checkbox"
        className="m-0 size-[22px] shrink-0 accent-[var(--cor-acao)]"
        checked={marcada}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

export function RelatoEmPassos() {
  const visualNovo = useVisualNovo();
  const [passo, setPasso] = useState(0);
  const [rascunho, setRascunho] = useState<Rascunho>(RASCUNHO_VAZIO);
  const [avisos, setAvisos] = useState<Partial<Record<TextoDaTela, TextoVigente>>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [protocolo, setProtocolo] = useState<Protocolo | null>(null);
  const [nota, setNota] = useState<number | null>(null);
  const [anexos, setAnexos] = useState<File[]>([]);
  const [anexosGuardados, setAnexosGuardados] = useState(0);
  const [anexosRecusados, setAnexosRecusados] = useState<string[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null);
  const [aviso, setAviso] = useState<DestinoDoAviso | null>(null);
  const [contatoDoDp, setContatoDoDp] = useState(false);
  // O texto da última leitura: reabrir a revisão sem mudar o texto não lê de novo.
  const lido = useRef<string | null>(null);

  useEffect(() => {
    let vivo = true;
    lerAvisos().then((lidos) => vivo && setAvisos(lidos));
    return () => {
      vivo = false;
    };
  }, []);

  // A cada passo, o foco vai ao título: o leitor de tela anuncia o passo e o
  // celular volta ao topo sem depender de rolagem.
  useEffect(() => {
    titulo.current?.focus();
  }, [passo]);

  // Uma leitura por abertura da revisão, nunca a cada tecla: o P5 não tem campo.
  useEffect(() => {
    const texto = rascunho.relato.trim();
    if (passo !== 5 || lido.current === texto) return;
    lido.current = texto;
    setAviso(null);
    setContatoDoDp(false);
    lerAvisoDaRevisao(texto).then((destino) => {
      if (lido.current === texto) setAviso(destino);
    });
  }, [passo, rascunho.relato]);

  const mudar = <K extends keyof Rascunho>(campo: K, valor: Rascunho[K]) =>
    setRascunho((atual) => ({ ...atual, [campo]: valor }));

  function marcarCiencia(ciente: boolean) {
    // A versão gravada é a do texto que a tela mostrou quando a caixa foi marcada.
    const versoes = Object.fromEntries(
      AVISOS_DO_PASSO_1.map((chave) => [chave, avisos[chave]?.versao ?? null])
    ) as Rascunho["versoes"];
    setRascunho((atual) => ({ ...atual, ciente, versoes }));
  }

  async function enviar() {
    setEnviando(true);
    setErro(null);
    try {
      const recebido = await enviarRelato(rascunho);
      setRascunho(RASCUNHO_VAZIO);
      // Os anexos sobem um a um, depois do relato registrado: o que o
      // servidor recusar aparece no protocolo, e o relato fica.
      let guardados = 0;
      const recusados: string[] = [];
      for (const arquivo of anexos) {
        const motivo = await enviarAnexo(recebido, arquivo);
        if (motivo) recusados.push(`${arquivo.name}: ${motivo}`);
        else guardados += 1;
      }
      setAnexos([]);
      setAnexosGuardados(guardados);
      setAnexosRecusados(recusados);
      setProtocolo(recebido);
      setPasso(6);
    } catch (falha) {
      setErro(falha instanceof FalhaDoEnvio ? falha.message : "Não deu para registrar o relato agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  async function responderConfianca(valor: number) {
    if (!protocolo || nota !== null) return;
    setNota(valor);
    await enviarConfianca(protocolo, valor);
  }

  const podeSeguir: Record<number, { ok: boolean; falta: string }> = {
    1: { ok: rascunho.ciente, falta: "Marque a caixa acima para continuar." },
    2: {
      ok:
        rascunho.identificacao === "anonimo" ||
        (rascunho.identificacao === "identificado" && rascunho.nome.trim() !== ""),
      falta:
        rascunho.identificacao === "identificado"
          ? "Escreva o seu nome para continuar."
          : "Escolha como você quer relatar para continuar.",
    },
    3: { ok: rascunho.direcao !== null, falta: "Responda se o relato envolve a Direção para continuar." },
    4: { ok: rascunho.relato.trim() !== "", falta: "Conte o que aconteceu para continuar." },
  };

  // O visual novo (issue #2463, `T.conduta` do protótipo): a abertura e os
  // cinco passos no cartão de passo, com o Campo e o Botão do design system.
  // A régua de cada passo e o envio são os mesmos de hoje.
  const seguirNoNovo = podeSeguir[passo] ?? { ok: true, falta: "" };
  if (visualNovo) {
    if (passo === 0) {
      return (
        <CartaoDePasso
          titulo="Relate uma conduta que fere o Código"
          texto="Assédio, discriminação, desrespeito ou conflito de interesse envolvendo quem trabalha no hospital."
          voltar={
            <a href="/conduta/acompanhar" className={CLASSE_DO_LINK_DO_PE}>
              Já relatei: acompanhar
            </a>
          }
          principal={<Botao onClick={() => setPasso(1)}>Começar</Botao>}
        >
          <ItensDaAbertura
            itens={[
              "O relato vai só para o Comitê de Conduta.",
              "Você pode relatar sem se identificar.",
              "Quem relata de boa-fé está protegido contra retaliação.",
            ]}
          />
        </CartaoDePasso>
      );
    }

    if (passo === 6 && protocolo) {
      return (
        <TelaFinalPublica
          titulo="Relato registrado"
          texto="O Comitê de Conduta recebeu o relato com sigilo. Guarde o protocolo e o código: são o único jeito de acompanhar e de responder às perguntas do Comitê."
          protocolo={protocolo.protocolo}
          codigo={protocolo.codigo}
          rotuloDoCodigo="Código"
          secundaria={
            <Botao
              variante="contorno"
              onClick={() => {
                setProtocolo(null);
                setNota(null);
                setAnexosGuardados(0);
                setAnexosRecusados([]);
                lido.current = null;
                setPasso(0);
              }}
            >
              Fazer outro relato
            </Botao>
          }
          principal={
            <a href="/conduta/acompanhar" className={classeDoBotao()}>
              Acompanhar o relato
            </a>
          }
        >
          <Aviso estado="atencao" titulo="Anote agora">
            Não há como recuperar o protocolo e o código. Volte a esta página a partir de{" "}
            {dataLegivel(protocolo.voltar_a_partir_de)}: é por aqui que o Comitê fala com você.
          </Aviso>
          {anexosGuardados > 0 && (
            <p className="[font:var(--texto-corpo)] text-[color:var(--cor-texto-secundario)]">
              {anexosGuardados === 1 ? "1 anexo guardado." : `${anexosGuardados} anexos guardados.`}
            </p>
          )}
          {anexosRecusados.length > 0 && (
            <Aviso estado="critico" titulo="Anexos não guardados">
              O relato foi registrado, mas estes anexos não foram guardados: {anexosRecusados.join("; ")}
            </Aviso>
          )}
          <div role="group" aria-labelledby="confianca" className="flex min-w-0 flex-col gap-[var(--espaco-2)]">
            <p id="confianca" className={CLASSE_DO_ROTULO_PUBLICO}>
              Como foi relatar por aqui? (opcional)
            </p>
            <div className="flex flex-wrap gap-[var(--espaco-2)]">
              {[1, 2, 3, 4, 5].map((valor) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={nota === valor}
                  aria-label={`Nota ${valor}`}
                  disabled={nota !== null}
                  onClick={() => responderConfianca(valor)}
                  className={`size-[48px] rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid text-[18px] ${
                    nota === valor
                      ? "border-[color:var(--cor-acao)] bg-[var(--cor-acao)] text-[color:var(--cor-texto-sobre-cor)]"
                      : "border-[color:var(--cor-borda-controle)] bg-[var(--cor-superficie)] text-[color:var(--cor-texto-titulo)]"
                  }`}
                >
                  {valor}
                </button>
              ))}
            </div>
            {nota !== null && (
              <p className="[font:var(--texto-legenda)] text-[color:var(--cor-texto-secundario)]">Obrigado pela nota.</p>
            )}
          </div>
        </TelaFinalPublica>
      );
    }

    const ultimo = passo === 5;
    const doPasso = PASSOS_NO_VISUAL_NOVO[passo - 1];
    return (
      <CartaoDePasso
        passo={{ n: passo, total: 5, rotulo: doPasso.rotulo }}
        titulo={doPasso.pergunta}
        texto={doPasso.texto}
        tituloRef={titulo}
        voltar={
          <Botao variante="contorno" desabilitado={enviando} onClick={() => setPasso(passo - 1)}>
            Voltar
          </Botao>
        }
        principal={
          ultimo ? (
            <Botao carregando={enviando} onClick={enviar}>
              {aviso ? "Registrar mesmo assim" : "Registrar o relato"}
            </Botao>
          ) : (
            <Botao desabilitado={!seguirNoNovo.ok} onClick={() => setPasso(passo + 1)}>
              Continuar
            </Botao>
          )
        }
      >
        {passo === 1 && (
          <>
            <BlocoPublico titulo="Sigilo">
              <ul className="m-0 flex list-none flex-col gap-[var(--espaco-2)] p-0">
                {AVISOS_DO_PASSO_1.map((chave) => (
                  <li key={chave}>{avisos[chave]?.texto ?? AVISOS_PADRAO[chave]}</li>
                ))}
              </ul>
            </BlocoPublico>
            <BlocoPublico titulo="Privacidade">
              <p>{LINHA_DA_IA}</p>
              <p className="mt-[var(--espaco-2)]">
                Não guardamos IP, identificação do aparelho nem localização de quem relata ou acompanha. Os dados de
                origem dos anexos são apagados antes de o arquivo ser guardado.
              </p>
            </BlocoPublico>
            <CaixaDeMarcar marcada={rascunho.ciente} aoMudar={marcarCiencia}>
              Li as orientações. Relato o que acredito ser verdade.
            </CaixaDeMarcar>
          </>
        )}

        {passo === 2 && (
          <>
            <OpcoesGrandes
              rotulo="Identificação"
              escolhida={rascunho.identificacao}
              aoEscolher={(v) => mudar("identificacao", v)}
              opcoes={[
                { valor: "anonimo", titulo: "Anônimo", explicacao: "Acompanho só pelo protocolo e pelo código." },
                {
                  valor: "identificado",
                  titulo: "Com identificação",
                  explicacao: "O Comitê pode falar comigo. A identidade fica restrita ao Comitê.",
                },
              ]}
            />
            {rascunho.identificacao === "identificado" && (
              <Campo
                rotulo="Seu nome"
                id="nome"
                value={rascunho.nome}
                maxLength={200}
                autoComplete="off"
                onChange={(e) => mudar("nome", e.target.value)}
              />
            )}
          </>
        )}

        {passo === 3 && (
          <>
            <OpcoesGrandes
              rotulo="Assunto (opcional)"
              escolhida={rascunho.assunto}
              aoEscolher={(v) => mudar("assunto", rascunho.assunto === v ? null : v)}
              opcoes={ASSUNTOS.map((a) => ({ valor: a.codigo, titulo: a.nome, explicacao: a.exemplos || undefined }))}
            />
            <OpcoesGrandes
              rotulo="O relato envolve a Direção, a Presidência ou a família proprietária?"
              escolhida={rascunho.direcao}
              aoEscolher={(v) => mudar("direcao", v)}
              opcoes={SIM_NAO_NAO_SEI.map((o) => ({
                valor: o.valor,
                titulo: o.rotulo,
                explicacao: o.valor === "sim" ? "O caso segue uma rota especial, sem a Direção" : undefined,
              }))}
            />
            <OpcoesGrandes
              rotulo="Você (opcional)"
              escolhida={rascunho.posicao}
              aoEscolher={(v) => mudar("posicao", rascunho.posicao === v ? null : v)}
              opcoes={[
                { valor: "sofreu", titulo: "Sofreu" },
                { valor: "presenciou", titulo: "Presenciou" },
                { valor: "ficou_sabendo", titulo: "Ficou sabendo" },
              ]}
            />
          </>
        )}

        {passo === 4 && (
          <>
            {rascunho.identificacao === "anonimo" && (
              <Aviso estado="atencao" titulo="No anônimo">
                Evite detalhes que só você saberia.
              </Aviso>
            )}
            <AreaDeTexto
              rotulo="O que aconteceu?"
              id="relato"
              value={rascunho.relato}
              maxLength={LIMITE_DO_RELATO}
              onChange={(e) => mudar("relato", e.target.value)}
              ajuda={`O que aconteceu? Quem estava envolvido? Quando e onde? Ainda acontece? ${rascunho.relato.length.toLocaleString("pt-BR")} de ${LIMITE_DO_RELATO.toLocaleString("pt-BR")}`}
            />
            <Campo
              rotulo="Quando (opcional)"
              id="quando"
              value={rascunho.quando}
              maxLength={200}
              placeholder="Ex.: semana passada, no plantão da noite"
              autoComplete="off"
              onChange={(e) => mudar("quando", e.target.value)}
            />
            <CaixaDeMarcar marcada={rascunho.ainda_acontece} aoMudar={(v) => mudar("ainda_acontece", v)}>
              Ainda está acontecendo
            </CaixaDeMarcar>
            <Campo
              rotulo="Onde (opcional)"
              id="onde"
              value={rascunho.onde}
              maxLength={200}
              placeholder="Ex.: posto do 3º andar"
              autoComplete="off"
              onChange={(e) => mudar("onde", e.target.value)}
            />
            <Campo
              rotulo="Quem estava envolvido (opcional)"
              id="quem"
              value={rascunho.quem}
              maxLength={500}
              placeholder="Nome ou função"
              autoComplete="off"
              onChange={(e) => mudar("quem", e.target.value)}
            />
            <Campo
              rotulo="Alguém mais viu (opcional)"
              id="testemunhas"
              value={rascunho.testemunhas}
              maxLength={500}
              autoComplete="off"
              onChange={(e) => mudar("testemunhas", e.target.value)}
            />
            <OpcoesGrandes
              rotulo="A sua liderança sabe? (opcional)"
              escolhida={rascunho.lideranca_sabe}
              aoEscolher={(v) => mudar("lideranca_sabe", rascunho.lideranca_sabe === v ? null : v)}
              opcoes={SIM_NAO_NAO_SEI.map((o) => ({ valor: o.valor, titulo: o.rotulo }))}
            />
            {rascunho.lideranca_sabe === "sim" && (
              <Campo
                rotulo="O que foi feito? (opcional)"
                id="o-que-foi-feito"
                value={rascunho.o_que_foi_feito}
                maxLength={1000}
                autoComplete="off"
                onChange={(e) => mudar("o_que_foi_feito", e.target.value)}
              />
            )}
            <Campo
              rotulo="Evidências (opcional)"
              id="evidencias"
              value={rascunho.evidencias}
              maxLength={1000}
              placeholder="Existe algo que comprove? Onde pode ser encontrado?"
              autoComplete="off"
              onChange={(e) => mudar("evidencias", e.target.value)}
            />
            <Anexos arquivos={anexos} aoMudar={setAnexos} />
          </>
        )}

        {ultimo && (
          <>
            <Resumo rascunho={rascunho} anexos={anexos.length} />
            <BlocoPublico>
              Seu relato pode iniciar a apuração da conduta de uma pessoa. Confira se descreve o que você viu, viveu ou
              soube. O Comitê lê em até 5 dias úteis.
            </BlocoPublico>
            {aviso && (
              <AvisoForaDoCanal
                destino={aviso}
                contatoDoDp={contatoDoDp ? (avisos.contato_dp?.texto ?? null) : undefined}
                orientacaoDoNsp={avisos.orientacao_nsp?.texto ?? null}
                aoVerContatoDoDp={() => setContatoDoDp(true)}
                aoIrParaAOuvidoria={() => guardarTextoParaAOuvidoria(rascunho.relato.trim())}
              />
            )}
            {erro && (
              <Aviso estado="critico" titulo="Não deu para registrar">
                {erro}
              </Aviso>
            )}
          </>
        )}

        {!ultimo && !seguirNoNovo.ok && (
          <p className="[font:var(--texto-legenda)] text-[color:var(--cor-texto-secundario)]">{seguirNoNovo.falta}</p>
        )}
      </CartaoDePasso>
    );
  }

  // O logo, o <main> e a largura da tela vêm da MolduraDoCanal do layout
  // (issue #1846): aqui fica só o conteúdo do passo.
  if (passo === 0) return <Entrada aoComecar={() => setPasso(1)} />;

  const seguir = podeSeguir[passo];

  return (
    <div className="space-y-5">
      <Progresso passo={passo} />
      <div className={CARTAO}>
        {passo === 1 && (
          <>
            <TituloDaTela ref={titulo} tabIndex={-1} className="text-xl font-bold text-slate-900 outline-none">
              Antes de começar
            </TituloDaTela>
            <ol aria-label="Avisos" className="space-y-3">
              {AVISOS_DO_PASSO_1.map((chave) => (
                <li key={chave} className="rounded-xl bg-slate-50 px-4 py-3 text-base text-slate-800">
                  {avisos[chave]?.texto ?? AVISOS_PADRAO[chave]}
                </li>
              ))}
            </ol>
            <p className="text-sm text-slate-600">{LINHA_DA_IA}</p>
            <label className="flex items-start gap-3 rounded-xl border border-border px-4 py-3 normal-case font-normal">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                checked={rascunho.ciente}
                onChange={(e) => marcarCiencia(e.target.checked)}
              />
              <span className="text-base text-slate-800">Li as orientações. Relato o que acredito ser verdade.</span>
            </label>
            <details className="text-sm text-slate-600">
              <summary className="cursor-pointer font-semibold text-primary">Ler o aviso de privacidade completo</summary>
              <div className="mt-2 space-y-2">
                <p>Não guardamos IP, identificação do aparelho nem localização de quem relata ou acompanha.</p>
                <p>Os dados de origem dos anexos são apagados antes de o arquivo ser guardado.</p>
                <p>
                  O texto do relato passa por um serviço de inteligência artificial que ajuda a organizá-lo. Esse
                  serviço guarda o texto por até 30 dias e não o usa para treinar a IA. Nenhuma decisão é tomada por
                  IA.
                </p>
              </div>
            </details>
          </>
        )}

        {passo === 2 && (
          <>
            <TituloDaTela ref={titulo} tabIndex={-1} className="text-xl font-bold text-slate-900 outline-none">
              Como você quer relatar?
            </TituloDaTela>
            <Escolhas
              id="identificacao"
              rotulo="Identificação"
              colunas="grid-cols-1"
              escolhida={rascunho.identificacao}
              aoEscolher={(v) => v && mudar("identificacao", v)}
              opcoes={[
                {
                  valor: "anonimo",
                  rotulo: "Anônimo",
                  detalhe: "Você acompanha pelo protocolo e pelo código. Ninguém saberá quem relatou.",
                },
                {
                  valor: "identificado",
                  rotulo: "Com identificação",
                  detalhe: "O Comitê pode conversar com você pessoalmente. Sua identidade fica restrita ao Comitê.",
                },
              ]}
            />
            {rascunho.identificacao === "identificado" && (
              <div className="space-y-1.5">
                <label htmlFor="nome" className={ROTULO}>
                  Seu nome
                </label>
                <input
                  id="nome"
                  className={`${CAMPO} normal-case`}
                  value={rascunho.nome}
                  maxLength={200}
                  autoComplete="off"
                  onChange={(e) => mudar("nome", e.target.value)}
                />
              </div>
            )}
          </>
        )}

        {passo === 3 && (
          <>
            <TituloDaTela ref={titulo} tabIndex={-1} className="text-xl font-bold text-slate-900 outline-none">
              Sobre o quê
            </TituloDaTela>
            <div className="space-y-1.5">
              <Escolhas
                id="direcao"
                rotulo="O relato envolve a Direção, a Presidência ou a família proprietária?"
                escolhida={rascunho.direcao}
                aoEscolher={(v) => v && mudar("direcao", v)}
                opcoes={SIM_NAO_NAO_SEI}
              />
              <p className="text-sm text-slate-500">Se sim, seu relato não passa pelo Comitê comum.</p>
            </div>
            <Escolhas
              id="assunto"
              rotulo="Assunto"
              opcional
              colunas="grid-cols-1"
              escolhida={rascunho.assunto}
              aoEscolher={(v) => mudar("assunto", v)}
              opcoes={ASSUNTOS.map((a) => ({ valor: a.codigo, rotulo: a.nome, detalhe: a.exemplos || undefined }))}
            />
            <Escolhas
              id="posicao"
              rotulo="Você"
              opcional
              escolhida={rascunho.posicao}
              aoEscolher={(v) => mudar("posicao", v)}
              opcoes={[
                { valor: "sofreu", rotulo: "Sofreu" },
                { valor: "presenciou", rotulo: "Presenciou" },
                { valor: "ficou_sabendo", rotulo: "Ficou sabendo" },
              ]}
            />
          </>
        )}

        {passo === 4 && (
          <>
            <div className="space-y-1">
              <TituloDaTela ref={titulo} tabIndex={-1} className="text-xl font-bold text-slate-900 outline-none">
                O que aconteceu
              </TituloDaTela>
              <p className="text-base text-slate-700">Conte com suas palavras. Não precisa ter provas nem certeza.</p>
            </div>
            {rascunho.identificacao === "anonimo" && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Evite detalhes que só você saberia.
              </p>
            )}
            <div className="space-y-1.5">
              <label htmlFor="relato" className={ROTULO}>
                O que aconteceu?
              </label>
              <p id="relato-guia" className="text-sm text-slate-500">
                O que aconteceu? Quem estava envolvido? Quando e onde? Ainda acontece?
              </p>
              <textarea
                id="relato"
                aria-describedby="relato-guia"
                className={`${CAMPO} min-h-[160px]`}
                value={rascunho.relato}
                maxLength={LIMITE_DO_RELATO}
                onChange={(e) => mudar("relato", e.target.value)}
              />
              <p className="text-sm text-slate-400 text-right">
                {rascunho.relato.length.toLocaleString("pt-BR")} de {LIMITE_DO_RELATO.toLocaleString("pt-BR")}
              </p>
            </div>
            <CampoDeTexto
              id="quando"
              rotulo="Quando"
              valor={rascunho.quando}
              aoMudar={(v) => mudar("quando", v)}
              limite={200}
              placeholder="Data ou período"
            />
            <label className="flex items-center gap-3 normal-case font-normal text-base text-slate-700">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={rascunho.ainda_acontece}
                onChange={(e) => mudar("ainda_acontece", e.target.checked)}
              />
              Ainda está acontecendo
            </label>
            <CampoDeTexto
              id="onde"
              rotulo="Onde"
              valor={rascunho.onde}
              aoMudar={(v) => mudar("onde", v)}
              limite={200}
              placeholder="Setor ou local"
            />
            <CampoDeTexto
              id="quem"
              rotulo="Quem"
              valor={rascunho.quem}
              aoMudar={(v) => mudar("quem", v)}
              limite={500}
              placeholder="Nome ou cargo, se souber"
            />
            <CampoDeTexto
              id="testemunhas"
              rotulo="Testemunhas"
              valor={rascunho.testemunhas}
              aoMudar={(v) => mudar("testemunhas", v)}
              limite={500}
            />
            <Escolhas
              id="lideranca"
              rotulo="Alguma liderança já sabe?"
              opcional
              escolhida={rascunho.lideranca_sabe}
              aoEscolher={(v) => mudar("lideranca_sabe", v)}
              opcoes={SIM_NAO_NAO_SEI}
            />
            {rascunho.lideranca_sabe === "sim" && (
              <CampoDeTexto
                id="o-que-foi-feito"
                rotulo="O que foi feito?"
                valor={rascunho.o_que_foi_feito}
                aoMudar={(v) => mudar("o_que_foi_feito", v)}
                limite={1000}
              />
            )}
            <CampoDeTexto
              id="evidencias"
              rotulo="Evidências"
              valor={rascunho.evidencias}
              aoMudar={(v) => mudar("evidencias", v)}
              limite={1000}
              placeholder="Existe algo que comprove? Onde pode ser encontrado?"
            />
            <Anexos arquivos={anexos} aoMudar={setAnexos} />
          </>
        )}

        {passo === 5 && (
          <>
            <TituloDaTela ref={titulo} tabIndex={-1} className="text-xl font-bold text-slate-900 outline-none">
              Revisão
            </TituloDaTela>
            <Resumo rascunho={rascunho} anexos={anexos.length} />
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
              Seu relato pode iniciar a apuração da conduta de uma pessoa. Confira se descreve o que você viu, viveu ou
              soube.
            </p>
            {erro && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
                {erro}
              </p>
            )}
            {aviso && (
              <AvisoForaDoCanal
                destino={aviso}
                contatoDoDp={contatoDoDp ? (avisos.contato_dp?.texto ?? null) : undefined}
                orientacaoDoNsp={avisos.orientacao_nsp?.texto ?? null}
                aoVerContatoDoDp={() => setContatoDoDp(true)}
                aoIrParaAOuvidoria={() => guardarTextoParaAOuvidoria(rascunho.relato.trim())}
              />
            )}
            <button type="button" onClick={enviar} disabled={enviando} className={BOTAO_PRINCIPAL}>
              {enviando && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
              {aviso ? "Registrar mesmo assim" : "Enviar"}
            </button>
            <p className="text-sm text-slate-500 text-center">Seu relato será lido pelo Comitê em até 5 dias úteis.</p>
          </>
        )}

        {passo === 6 && protocolo && (
          <>
            <TituloDaTela ref={titulo} tabIndex={-1} className="text-xl font-bold text-slate-900 outline-none">
              Relato registrado
            </TituloDaTela>
            <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-base font-semibold text-amber-900">
              Anote agora. Não há como recuperar.
            </p>
            <Copiar rotulo="Protocolo" valor={protocolo.protocolo} />
            <Copiar rotulo="Código" valor={protocolo.codigo} />
            {anexosGuardados > 0 && (
              <p className="text-sm text-slate-600">
                {anexosGuardados === 1 ? "1 anexo guardado." : `${anexosGuardados} anexos guardados.`}
              </p>
            )}
            {anexosRecusados.length > 0 && (
              <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 space-y-1">
                <p className="font-semibold">O relato foi registrado, mas estes anexos não foram guardados:</p>
                {anexosRecusados.map((recusa) => (
                  <p key={recusa}>{recusa}</p>
                ))}
              </div>
            )}
            <p className="text-base text-slate-700">
              Volte a esta página a partir de {dataLegivel(protocolo.voltar_a_partir_de)}. É por aqui que o Comitê fala
              com você.
            </p>
            <div className="space-y-1.5">
              <p id="confianca" className={`etiqueta ${ROTULO}`}>
                De 1 a 5, quanto você confia neste canal?
                <Opcional />
              </p>
              <div role="group" aria-labelledby="confianca" className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((valor) => (
                  <button
                    key={valor}
                    type="button"
                    aria-pressed={nota === valor}
                    disabled={nota !== null}
                    onClick={() => responderConfianca(valor)}
                    className={opcao(nota === valor) + " text-center"}
                  >
                    {valor}
                  </button>
                ))}
              </div>
              {nota !== null && <p className="text-sm text-slate-500">Obrigado pela resposta.</p>}
            </div>
            <a href="/conduta/acompanhar" className={BOTAO_SECUNDARIO}>
              Acompanhar relato
            </a>
          </>
        )}

        {passo >= 1 && passo <= 4 && (
          <div className="space-y-2">
            <button
              type="button"
              disabled={!seguir.ok}
              onClick={() => setPasso(passo + 1)}
              className={BOTAO_PRINCIPAL}
            >
              Continuar
            </button>
            {!seguir.ok && <p className="text-sm text-slate-500 text-center">{seguir.falta}</p>}
          </div>
        )}
      </div>
      {passo >= 1 && passo <= 5 && (
        <button type="button" onClick={() => setPasso(passo - 1)} disabled={enviando} className={BOTAO_SECUNDARIO}>
          Voltar
        </button>
      )}
    </div>
  );
}

/**
 * O aviso de assunto fora do canal (seção 4.1), com o texto fixo do destino.
 * `contatoDoDp` indefinido: o contato ainda não foi aberto; nulo: aberto, sem
 * contato salvo nas Configurações.
 */
function AvisoForaDoCanal({
  destino,
  contatoDoDp,
  orientacaoDoNsp,
  aoVerContatoDoDp,
  aoIrParaAOuvidoria,
}: {
  destino: DestinoDoAviso;
  contatoDoDp: string | null | undefined;
  orientacaoDoNsp: string | null;
  aoVerContatoDoDp: () => void;
  aoIrParaAOuvidoria: () => void;
}) {
  if (useVisualNovo()) {
    return (
      <section
        aria-label="Aviso sobre o assunto"
        className="flex flex-col gap-[var(--espaco-3)] rounded-[var(--raio)] bg-[var(--cor-alerta-fundo)] px-[var(--espaco-4)] py-[14px] [font:var(--texto-corpo)] text-[color:var(--cor-alerta-texto)]"
      >
        <p>{TEXTOS_DO_AVISO[destino]}</p>
        {destino === "NSP" && orientacaoDoNsp && <p className="whitespace-pre-line">{orientacaoDoNsp}</p>}
        {destino === "DP" &&
          (contatoDoDp === undefined ? (
            <Botao variante="contorno" onClick={aoVerContatoDoDp} className="self-start">
              Ver contato do DP
            </Botao>
          ) : (
            <p className="whitespace-pre-line rounded-[var(--raio)] bg-[var(--cor-superficie)] px-[var(--espaco-4)] py-[var(--espaco-3)] text-[color:var(--cor-texto)]">
              {contatoDoDp ?? "Procure o Departamento Pessoal do hospital."}
            </p>
          ))}
        {destino === "OUVIDORIA" && (
          <a
            href={ENDERECO_DA_OUVIDORIA}
            onClick={aoIrParaAOuvidoria}
            className={classeDoBotao({ variante: "contorno", className: "self-start" })}
          >
            Ir para a Ouvidoria
          </a>
        )}
      </section>
    );
  }
  return (
    <section aria-label="Aviso sobre o assunto" className="space-y-3 rounded-xl bg-amber-50 px-4 py-4">
      <p className="text-base text-amber-900">{TEXTOS_DO_AVISO[destino]}</p>
      {destino === "NSP" && orientacaoDoNsp && (
        <p className="text-base text-amber-900 whitespace-pre-line">{orientacaoDoNsp}</p>
      )}
      {destino === "DP" &&
        (contatoDoDp === undefined ? (
          <button type="button" onClick={aoVerContatoDoDp} className={BOTAO_SECUNDARIO}>
            Ver contato do DP
          </button>
        ) : (
          <p className="rounded-xl bg-white px-4 py-3 text-base text-slate-800 whitespace-pre-line">
            {contatoDoDp ?? "Procure o Departamento Pessoal do hospital."}
          </p>
        ))}
      {destino === "OUVIDORIA" && (
        // O texto vai pela memória da aba (issue #1847); o endereço é só o do formulário.
        <a href={ENDERECO_DA_OUVIDORIA} onClick={aoIrParaAOuvidoria} className={`${BOTAO_SECUNDARIO} uppercase`}>
          Ir para a Ouvidoria
        </a>
      )}
    </section>
  );
}

const NOMES: Record<string, string> = { anonimo: "Anônimo", identificado: "Com identificação" };
const POSICOES: Record<string, string> = { sofreu: "Sofreu", presenciou: "Presenciou", ficou_sabendo: "Ficou sabendo" };
const RESPOSTAS: Record<string, string> = { sim: "Sim", nao: "Não", nao_sei: "Não sei" };

function Resumo({ rascunho: r, anexos }: { rascunho: Rascunho; anexos: number }) {
  const novo = useVisualNovo();
  const linhas: [string, string][] = [
    ["Como relata", r.identificacao === "identificado" ? `${NOMES.identificado}: ${r.nome.trim()}` : NOMES.anonimo],
    ["Envolve a Direção", r.direcao ? RESPOSTAS[r.direcao] : ""],
    ["Assunto", ASSUNTOS.find((a) => a.codigo === r.assunto)?.nome ?? ""],
    ["Você", r.posicao ? POSICOES[r.posicao] : ""],
    ["O que aconteceu", r.relato.trim()],
    ["Quando", [r.quando.trim(), r.ainda_acontece ? "Ainda está acontecendo" : ""].filter(Boolean).join(". ")],
    ["Onde", r.onde.trim()],
    ["Quem", r.quem.trim()],
    ["Testemunhas", r.testemunhas.trim()],
    [
      "Alguma liderança já sabe",
      r.lideranca_sabe
        ? [RESPOSTAS[r.lideranca_sabe], r.lideranca_sabe === "sim" ? r.o_que_foi_feito.trim() : ""].filter(Boolean).join(". ")
        : "",
    ],
    ["Evidências", r.evidencias.trim()],
    ["Anexos", anexos === 0 ? "" : anexos === 1 ? "1 arquivo" : `${anexos} arquivos`],
  ];
  return (
    <dl aria-label="Resumo do relato" className="space-y-3">
      {linhas
        .filter(([, valor]) => valor)
        .map(([rotulo, valor]) => (
          <div key={rotulo} className="space-y-0.5">
            <dt
              className={
                novo
                  ? CLASSE_DO_ROTULO_PUBLICO
                  : "text-sm font-semibold text-slate-500"
              }
            >
              {rotulo}
            </dt>
            <dd
              className={
                novo
                  ? "whitespace-pre-line break-words [font:var(--texto-corpo)] text-[color:var(--cor-texto)]"
                  : "text-base text-slate-800 whitespace-pre-line break-words"
              }
            >
              {valor}
            </dd>
          </div>
        ))}
    </dl>
  );
}
