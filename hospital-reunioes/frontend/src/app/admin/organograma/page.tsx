"use client";

// A aba Organograma do Super admin (issue #2607, ADR 0126): a árvore de
// Setores com os Líderes de cada um, os Setores fora do organograma para
// encaixar, a visão liberada, a marca do hospital inteiro e o registro de
// mudanças. Quem recusa (círculo, Setor com filho ativo ou pessoa lotada,
// Líder de fora) é o backend; a tela mostra o motivo que ele devolve.
// A tela mostra o cargo da pessoa, nunca o papel de acesso.
// "Ver como" (issue #2609) mostra um resumo do que a pessoa enxerga pela
// hierarquia, sem entrar no app como ela.

import { useCallback, useEffect, useState } from "react";
import { Loader2, Network } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/ui/Toast";
import { Select } from "@/components/ui/Select";

interface Pessoa {
  id: string;
  nome_completo: string | null;
  cargo: string | null;
}

interface Setor {
  id: string;
  nome: string;
  ativo: boolean;
  responde_a_id: string | null;
  visao_liberada: boolean;
  no_organograma: boolean;
  pessoas_lotadas: number;
  lideres: Pessoa[];
}

interface Organograma {
  setores: Setor[];
  marcados: Pessoa[];
}

interface LinhaDoRegistro {
  id: number;
  created_at: string;
  tipo: string;
  alvo: string;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  autor_nome: string | null;
  alvo_nome: string | null;
  nomes?: Record<string, string>;
}

interface UnidadeDaPrevia {
  chave: string;
  nome: string;
  responde_a: string | null;
  setor_id: string | null;
  setor_nome: string | null;
  sugestoes: { id: string; nome: string }[];
  visao_liberada: boolean;
  lideres: { id: string; nome_completo: string | null }[];
  lideres_sem_cadastro: string[];
}

interface Previa {
  unidades: UnidadeDaPrevia[];
  trocas: {
    participante_id: string;
    nome_completo: string | null;
    de: string | null;
    para: string;
  }[];
  pessoas_sem_casamento: string[];
  pessoas_repetidas: string[];
  setores_fora: { id: string; nome: string }[];
}

interface SetorDaEquipe {
  id: string;
  nome: string;
  lideres: Pessoa[];
  pessoas: Pessoa[];
}

interface ResumoVerComo {
  pessoa: Pessoa;
  ve_hospital_inteiro: boolean;
  tem_equipe: boolean;
  setores: SetorDaEquipe[];
  contagens: {
    pendencias: number;
    rotinas: number;
    definicoes_processo: number;
  } | null;
}

const TOPO = "__topo__";
const CRIAR = "__criar__";

const O_QUE_MUDOU: Record<string, string> = {
  setor_criado: "Criou o Setor",
  setor_renomeado: "Renomeou o Setor",
  setor_movido: "Mudou o Setor de cima",
  setor_desativado: "Desativou o Setor",
  lider_incluido: "Incluiu Líder do Setor",
  lider_retirado: "Tirou Líder do Setor",
  visao_liberada: "Mudou a visão liberada",
  marca_hospital_inteiro: "Mudou a marca do hospital inteiro",
  setor_da_pessoa: "Trocou o Setor da pessoa",
};

function pessoaComCargo(p: Pessoa): string {
  return [p.nome_completo, p.cargo].filter(Boolean).join(", ");
}

function dataEHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function valorEmPalavras(
  chave: string,
  valor: unknown,
  nomes: Record<string, string>,
): string {
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (valor === null || valor === undefined)
    return chave === "responde_a_id" ? "nenhum (topo)" : "nada";
  const texto = String(valor);
  return nomes[texto] ?? texto;
}

function ladoEmPalavras(
  lado: Record<string, unknown> | null,
  nomes: Record<string, string>,
): string {
  if (!lado) return "nada";
  return Object.entries(lado)
    .map(([chave, valor]) => valorEmPalavras(chave, valor, nomes))
    .join(", ");
}

function quantos(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

function ResumoDaPessoa({ resumo }: { resumo: ResumoVerComo }) {
  const nome = resumo.pessoa.nome_completo ?? "A pessoa";
  const equipe = resumo.setores.flatMap((s) =>
    s.pessoas.map((p) => ({ ...p, setor: s.nome })),
  );
  return (
    <div className="rounded-lg border border-border p-3 space-y-2 text-sm normal-case">
      <p className="text-text">{pessoaComCargo(resumo.pessoa)}</p>
      <p className="text-text-secondary">
        {resumo.ve_hospital_inteiro
          ? "Tem a marca do hospital inteiro."
          : "Não tem a marca do hospital inteiro."}
      </p>
      {resumo.contagens === null ? (
        <p className="text-text-secondary">
          Sem acesso às Reuniões: não vê Pendências, Rotinas nem Definições de
          processo.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-3 text-text">
          <li>
            {quantos(resumo.contagens.pendencias, "Pendência", "Pendências")}
          </li>
          <li>{quantos(resumo.contagens.rotinas, "Rotina", "Rotinas")}</li>
          <li>
            {quantos(
              resumo.contagens.definicoes_processo,
              "Definição de processo",
              "Definições de processo",
            )}
          </li>
        </ul>
      )}
      {resumo.tem_equipe ? (
        <>
          <p className="text-text-secondary">
            Setores da Equipe: {resumo.setores.map((s) => s.nome).join(", ")}
          </p>
          {equipe.length === 0 ? (
            <p className="text-text-secondary">
              Ninguém lotado nesses Setores.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {equipe.map((p) => (
                <li key={`${p.setor}-${p.id}`}>
                  {pessoaComCargo(p)} ({p.setor})
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="text-text-secondary">{nome} não tem Equipe.</p>
      )}
    </div>
  );
}

function BuscaDePessoa({
  token,
  rotulo,
  onEscolher,
}: {
  token: string;
  rotulo: string;
  onEscolher: (pessoa: Pessoa) => Promise<void>;
}) {
  const [busca, setBusca] = useState("");
  const [achadas, setAchadas] = useState<Pessoa[]>([]);

  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 2) {
      setAchadas([]);
      return;
    }
    let vivo = true;
    fetch(`/api/admin/organograma/pessoas?q=${encodeURIComponent(termo)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((lista: Pessoa[]) => {
        if (vivo) setAchadas(lista);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [busca, token]);

  return (
    <div className="space-y-1">
      <input
        type="search"
        aria-label={rotulo}
        placeholder={rotulo}
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-border text-sm"
      />
      {achadas.length > 0 && (
        <ul className="rounded-lg border border-border divide-y divide-border bg-white">
          {achadas.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={async () => {
                  await onEscolher(p);
                  setBusca("");
                }}
                className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 normal-case"
              >
                {pessoaComCargo(p)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CartaoDoSetor({
  setor,
  setores,
  token,
  acao,
}: {
  setor: Setor;
  setores: Setor[];
  token: string;
  acao: (endereco: string, metodo: string, corpo?: unknown) => Promise<boolean>;
}) {
  const [nome, setNome] = useState(setor.nome);
  const [renomeando, setRenomeando] = useState(false);
  const base = `/api/admin/organograma/setores/${setor.id}`;
  const opcoesDeCima = [
    { value: TOPO, label: "Nenhum, fica no topo" },
    ...setores
      .filter((s) => s.ativo && s.id !== setor.id)
      .map((s) => ({ value: s.id, label: s.nome })),
  ];

  return (
    <article
      aria-label={setor.nome}
      className="rounded-xl border border-border bg-white p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        {renomeando ? (
          <>
            <input
              aria-label="Novo nome do Setor"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border text-sm"
            />
            <button
              type="button"
              onClick={async () => {
                if (await acao(base, "PATCH", { nome })) setRenomeando(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-primary text-white text-sm"
            >
              Salvar nome
            </button>
          </>
        ) : (
          <h3 className="text-base text-text normal-case">{setor.nome}</h3>
        )}
        {setor.visao_liberada && (
          <span className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary">
            Visão liberada
          </span>
        )}
        <span className="text-xs text-text-secondary">
          {setor.pessoas_lotadas === 1
            ? "1 pessoa lotada"
            : `${setor.pessoas_lotadas} pessoas lotadas`}
        </span>
      </div>

      <div className="space-y-1">
        <p className="text-xs text-text-secondary">Líderes do Setor</p>
        {setor.lideres.length === 0 ? (
          <p className="text-sm text-text-secondary">Nenhum Líder.</p>
        ) : (
          <ul className="space-y-1">
            {setor.lideres.map((l) => (
              <li
                key={l.id}
                className="flex items-center gap-2 text-sm normal-case"
              >
                <span>{pessoaComCargo(l)}</span>
                <button
                  type="button"
                  onClick={() => acao(`${base}/lideres/${l.id}`, "DELETE")}
                  className="text-xs text-red-700 hover:underline"
                >
                  Tirar
                </button>
              </li>
            ))}
          </ul>
        )}
        <BuscaDePessoa
          token={token}
          rotulo={`Incluir Líder em ${setor.nome}`}
          onEscolher={async (p) => {
            await acao(`${base}/lideres`, "POST", { participante_id: p.id });
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="w-64">
          <Select
            value={setor.responde_a_id ?? TOPO}
            onChange={(v) =>
              acao(`${base}/responde-a`, "PUT", {
                responde_a_id: v === TOPO ? null : v,
              })
            }
            options={opcoesDeCima}
            placeholder="Setor de cima"
            size="sm"
          />
        </div>
        <button
          type="button"
          onClick={() => setRenomeando(true)}
          className="px-3 py-1.5 rounded-lg border border-border text-sm"
        >
          Renomear
        </button>
        <button
          type="button"
          onClick={() =>
            acao(`${base}/visao`, "PUT", {
              liberada: !setor.visao_liberada,
              com_os_de_baixo: false,
            })
          }
          className="px-3 py-1.5 rounded-lg border border-border text-sm"
        >
          {setor.visao_liberada ? "Desligar a visão" : "Liberar a visão"}
        </button>
        <button
          type="button"
          onClick={() =>
            acao(`${base}/visao`, "PUT", {
              liberada: true,
              com_os_de_baixo: true,
            })
          }
          className="px-3 py-1.5 rounded-lg border border-border text-sm"
        >
          Liberar esta e as de baixo
        </button>
        <button
          type="button"
          onClick={() => acao(`${base}/desativar`, "POST")}
          className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-sm"
        >
          Desativar
        </button>
      </div>
    </article>
  );
}

function ListaDaPrevia({
  titulo,
  vazio,
  itens,
}: {
  titulo: string;
  vazio: string;
  itens: string[];
}) {
  return (
    <div className="space-y-1">
      <h3 className="text-sm text-text">{titulo}</h3>
      {itens.length === 0 ? (
        <p className="text-sm text-text-secondary">{vazio}</p>
      ) : (
        <ul className="text-sm text-text-secondary normal-case list-disc pl-5">
          {itens.map((item, i) => (
            <li key={`${item}-${i}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Importar e exportar a planilha (issue #2235, ADR 0126, decisão 11). A
// prévia não grava nada; o Gravar manda o mesmo arquivo com as escolhas, e o
// backend valida tudo de novo antes de gravar.
function ImportarPlanilha({
  token,
  aoGravar,
}: {
  token: string;
  aoGravar: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [casar, setCasar] = useState<Record<string, string>>({});
  const [visao, setVisao] = useState<Record<string, boolean>>({});
  const [enviando, setEnviando] = useState(false);

  async function lerPrevia(escolhido: File) {
    const corpo = new FormData();
    corpo.append("arquivo", escolhido);
    setEnviando(true);
    try {
      const res = await fetch("/api/admin/organograma/importacao/previa", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: corpo,
      });
      const resposta = await res.json().catch(() => null);
      if (!res.ok) {
        toast(
          typeof resposta?.detail === "string"
            ? resposta.detail
            : "Não foi possível ler a planilha.",
          "error",
        );
        return;
      }
      const lida = resposta as Previa;
      setArquivo(escolhido);
      setPrevia(lida);
      setCasar({});
      setVisao(
        Object.fromEntries(
          lida.unidades.map((u) => [u.chave, u.visao_liberada]),
        ),
      );
    } finally {
      setEnviando(false);
    }
  }

  async function gravar() {
    if (!arquivo || !previa) return;
    const corpo = new FormData();
    corpo.append("arquivo", arquivo);
    const escolhas = {
      casar: Object.fromEntries(
        Object.entries(casar).map(([chave, valor]) => [
          chave,
          valor === CRIAR ? null : valor,
        ]),
      ),
      visao,
    };
    corpo.append("escolhas", JSON.stringify(escolhas));
    setEnviando(true);
    try {
      const res = await fetch("/api/admin/organograma/importacao/gravar", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: corpo,
      });
      if (!res.ok) {
        const resposta = await res.json().catch(() => null);
        toast(
          typeof resposta?.detail === "string"
            ? resposta.detail
            : "Não foi possível gravar a planilha.",
          "error",
        );
        return;
      }
      toast("Planilha gravada.", "success");
      setPrevia(null);
      setArquivo(null);
      await aoGravar();
    } finally {
      setEnviando(false);
    }
  }

  async function exportar() {
    const res = await fetch("/api/admin/organograma/exportar", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      toast("Não foi possível exportar a planilha.", "error");
      return;
    }
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "organograma.xlsx";
    link.click();
    URL.revokeObjectURL(url);
  }

  const semCasamento = previa?.unidades.filter((u) => !u.setor_id) ?? [];
  const faltaEscolha = semCasamento.some((u) => !casar[u.chave]);

  return (
    <section
      aria-labelledby="org-planilha"
      className="rounded-2xl border border-border bg-white p-4 space-y-3"
    >
      <h2 id="org-planilha" className="text-base text-text">
        Importar e exportar a planilha
      </h2>
      <p className="text-sm text-text-secondary">
        A planilha tem as abas Estrutura e Pessoas. A importação mostra a prévia
        antes de gravar, não renomeia Setor e não cria pessoa. O arquivo não
        fica guardado.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept=".xlsx"
          aria-label="Planilha do organograma"
          disabled={enviando}
          onChange={(e) => {
            const escolhido = e.target.files?.[0];
            if (escolhido) lerPrevia(escolhido);
            e.target.value = "";
          }}
          className="text-sm"
        />
        <button
          type="button"
          onClick={exportar}
          className="px-3 py-1.5 rounded-lg border border-border text-sm"
        >
          Exportar a planilha
        </button>
      </div>

      {previa && (
        <section
          aria-labelledby="org-previa"
          className="space-y-4 border-t border-border pt-3"
        >
          <h2 id="org-previa" className="text-base text-text">
            Prévia da importação
          </h2>
          <div className="space-y-2">
            <h3 className="text-sm text-text">Unidades</h3>
            <ul className="space-y-2">
              {previa.unidades.map((u) => (
                <li
                  key={u.chave}
                  className="rounded-lg border border-border p-3 space-y-1 text-sm normal-case"
                >
                  <p className="text-text">{u.nome}</p>
                  {u.setor_id ? (
                    <p className="text-text-secondary">
                      Casa com {u.setor_nome}
                    </p>
                  ) : (
                    <fieldset className="space-y-1">
                      <legend className="text-text-secondary">
                        Sem Setor com o mesmo nome. Escolha:
                      </legend>
                      {[
                        ...u.sugestoes.map((s) => ({
                          valor: s.id,
                          rotulo: `Casar com ${s.nome}`,
                        })),
                        {
                          valor: CRIAR,
                          rotulo: "Criar novo Setor",
                        },
                      ].map((opcao) => (
                        <label
                          key={opcao.valor}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="radio"
                            name={`casar-${u.chave}`}
                            checked={casar[u.chave] === opcao.valor}
                            onChange={() =>
                              setCasar((atual) => ({
                                ...atual,
                                [u.chave]: opcao.valor,
                              }))
                            }
                          />
                          {opcao.rotulo}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <p className="text-text-secondary">
                    Líderes:{" "}
                    {u.lideres.length
                      ? u.lideres.map((l) => l.nome_completo).join(", ")
                      : "nenhum"}
                  </p>
                  {u.lideres_sem_cadastro.length > 0 && (
                    <p className="text-amber-700">
                      Líder sem cadastro, fica de fora:{" "}
                      {u.lideres_sem_cadastro.join(", ")}
                    </p>
                  )}
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`Visão liberada em ${u.nome}`}
                      checked={visao[u.chave] ?? false}
                      onChange={(e) =>
                        setVisao((atual) => ({
                          ...atual,
                          [u.chave]: e.target.checked,
                        }))
                      }
                    />
                    Visão liberada
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <ListaDaPrevia
            titulo="Pessoas que trocam de Setor"
            vazio="Ninguém troca de Setor."
            itens={previa.trocas.map(
              (t) =>
                `${t.nome_completo}, de ${t.de ?? "nenhum Setor"} para ${t.para}`,
            )}
          />
          <ListaDaPrevia
            titulo="Pessoas sem cadastro no app (ignoradas)"
            vazio="Todas as pessoas casaram com o cadastro."
            itens={previa.pessoas_sem_casamento}
          />
          <ListaDaPrevia
            titulo="Pessoas em mais de uma unidade (não trocam de Setor)"
            vazio="Ninguém aparece em mais de uma unidade."
            itens={previa.pessoas_repetidas}
          />
          <ListaDaPrevia
            titulo="Setores do app fora da planilha (continuam ativos)"
            vazio="Nenhum."
            itens={previa.setores_fora.map((s) => s.nome)}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={enviando || faltaEscolha}
              onClick={gravar}
              className="px-4 py-2 rounded-lg bg-primary text-white text-sm disabled:opacity-50"
            >
              Gravar
            </button>
            <button
              type="button"
              onClick={() => {
                setPrevia(null);
                setArquivo(null);
              }}
              className="px-4 py-2 rounded-lg border border-border text-sm"
            >
              Cancelar
            </button>
          </div>
        </section>
      )}
    </section>
  );
}

function Ramo({
  setor,
  setores,
  token,
  acao,
}: {
  setor: Setor;
  setores: Setor[];
  token: string;
  acao: (endereco: string, metodo: string, corpo?: unknown) => Promise<boolean>;
}) {
  const filhos = setores.filter((s) => s.ativo && s.responde_a_id === setor.id);
  return (
    <li className="space-y-2">
      <CartaoDoSetor
        setor={setor}
        setores={setores}
        token={token}
        acao={acao}
      />
      {filhos.length > 0 && (
        <ul className="ml-6 pl-4 border-l border-border space-y-2">
          {filhos.map((f) => (
            <Ramo
              key={f.id}
              setor={f}
              setores={setores}
              token={token}
              acao={acao}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function OrganogramaPage() {
  const { token, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [organograma, setOrganograma] = useState<Organograma | null>(null);
  const [registro, setRegistro] = useState<LinhaDoRegistro[]>([]);
  const [novoNome, setNovoNome] = useState("");
  const [novoDeCima, setNovoDeCima] = useState(TOPO);
  const [resumo, setResumo] = useState<ResumoVerComo | null>(null);

  const carregar = useCallback(async () => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [resArvore, resRegistro] = await Promise.all([
        fetch("/api/admin/organograma", { headers, cache: "no-store" }),
        fetch("/api/admin/organograma/registro", {
          headers,
          cache: "no-store",
        }),
      ]);
      if (!resArvore.ok || !resRegistro.ok) throw new Error();
      setOrganograma((await resArvore.json()) as Organograma);
      setRegistro((await resRegistro.json()) as LinhaDoRegistro[]);
    } catch {
      toast("Não foi possível carregar o organograma.", "error");
    }
  }, [token, toast]);

  useEffect(() => {
    if (!authLoading && token) carregar();
  }, [authLoading, token, carregar]);

  const acao = useCallback(
    async (
      endereco: string,
      metodo: string,
      corpo?: unknown,
    ): Promise<boolean> => {
      const res = await fetch(endereco, {
        method: metodo,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      if (!res.ok) {
        const resposta = await res.json().catch(() => null);
        toast(
          typeof resposta?.detail === "string"
            ? resposta.detail
            : "Não foi possível salvar a mudança.",
          "error",
        );
        return false;
      }
      toast("Mudança salva.", "success");
      await carregar();
      return true;
    },
    [token, toast, carregar],
  );

  if (!organograma || !token) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  const ativos = organograma.setores.filter((s) => s.ativo);
  const topo = ativos.filter((s) => s.no_organograma && !s.responde_a_id);
  const soltos = ativos.filter((s) => !s.no_organograma);
  const desativados = organograma.setores.filter((s) => !s.ativo);

  return (
    <div className="animate-fade-in-up space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-xl bg-primary/10 text-primary">
          <Network className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl text-text">Organograma</h1>
          <p className="text-sm text-text-secondary">
            A árvore dos Setores, os Líderes de cada um e quem já vê a equipe.
            Toda mudança fica no registro.
          </p>
        </div>
      </div>

      <section
        aria-labelledby="org-novo"
        className="rounded-2xl border border-border bg-white p-4 space-y-3"
      >
        <h2 id="org-novo" className="text-base text-text">
          Criar Setor
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Nome do novo Setor"
            placeholder="Nome do novo Setor"
            value={novoNome}
            onChange={(e) => setNovoNome(e.target.value)}
            className="px-3 py-2 rounded-lg border border-border text-sm"
          />
          <div className="w-64">
            <Select
              value={novoDeCima}
              onChange={setNovoDeCima}
              options={[
                { value: TOPO, label: "Nenhum, fica no topo" },
                ...ativos.map((s) => ({ value: s.id, label: s.nome })),
              ]}
              placeholder="Setor de cima"
              size="sm"
            />
          </div>
          <button
            type="button"
            disabled={!novoNome.trim()}
            onClick={async () => {
              const ok = await acao("/api/admin/organograma/setores", "POST", {
                nome: novoNome,
                responde_a_id: novoDeCima === TOPO ? null : novoDeCima,
              });
              if (ok) {
                setNovoNome("");
                setNovoDeCima(TOPO);
              }
            }}
            className="px-4 py-2 rounded-lg bg-primary text-white text-sm disabled:opacity-50"
          >
            Criar
          </button>
        </div>
      </section>

      <ImportarPlanilha token={token} aoGravar={carregar} />

      <section aria-labelledby="org-arvore" className="space-y-3">
        <h2 id="org-arvore" className="text-base text-text">
          Árvore dos Setores
        </h2>
        {topo.length === 0 ? (
          <p className="text-sm text-text-secondary">
            Nenhum Setor na árvore ainda.
          </p>
        ) : (
          <ul className="space-y-2">
            {topo.map((s) => (
              <Ramo
                key={s.id}
                setor={s}
                setores={organograma.setores}
                token={token}
                acao={acao}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="org-fora" className="space-y-3">
        <h2 id="org-fora" className="text-base text-text">
          Fora do organograma
        </h2>
        <p className="text-sm text-text-secondary">
          Setores sem Setor de cima e sem Setor abaixo. Escolha o Setor de cima
          para encaixar.
        </p>
        {soltos.length === 0 ? (
          <p className="text-sm text-text-secondary">
            Nenhum Setor fora do organograma.
          </p>
        ) : (
          <ul className="space-y-2">
            {soltos.map((s) => (
              <li key={s.id}>
                <CartaoDoSetor
                  setor={s}
                  setores={organograma.setores}
                  token={token}
                  acao={acao}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="org-marca"
        className="rounded-2xl border border-border bg-white p-4 space-y-3"
      >
        <h2 id="org-marca" className="text-base text-text">
          Vê o hospital inteiro
        </h2>
        <p className="text-sm text-text-secondary">
          Exceção para quem precisa ver todas as equipes.
        </p>
        {organograma.marcados.length === 0 ? (
          <p className="text-sm text-text-secondary">Ninguém marcado.</p>
        ) : (
          <ul className="space-y-1">
            {organograma.marcados.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-2 text-sm normal-case"
              >
                <span>{pessoaComCargo(p)}</span>
                <button
                  type="button"
                  onClick={() =>
                    acao(
                      `/api/admin/organograma/pessoas/${p.id}/marca`,
                      "PUT",
                      { ve_hospital_inteiro: false },
                    )
                  }
                  className="text-xs text-red-700 hover:underline"
                >
                  Desmarcar
                </button>
              </li>
            ))}
          </ul>
        )}
        <BuscaDePessoa
          token={token}
          rotulo="Marcar pessoa que vê o hospital inteiro"
          onEscolher={async (p) => {
            await acao(`/api/admin/organograma/pessoas/${p.id}/marca`, "PUT", {
              ve_hospital_inteiro: true,
            });
          }}
        />
      </section>

      <section
        aria-labelledby="org-ver-como"
        className="rounded-2xl border border-border bg-white p-4 space-y-3"
      >
        <h2 id="org-ver-como" className="text-base text-text">
          Ver como
        </h2>
        <p className="text-sm text-text-secondary">
          Um resumo do que a pessoa vê pela hierarquia. Ninguém entra no sistema
          no lugar dela.
        </p>
        <BuscaDePessoa
          token={token}
          rotulo="Ver como a pessoa"
          onEscolher={async (p) => {
            const res = await fetch(
              `/api/admin/organograma/pessoas/${p.id}/ver-como`,
              {
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
              },
            );
            if (!res.ok) {
              toast("Não foi possível montar o resumo.", "error");
              return;
            }
            setResumo((await res.json()) as ResumoVerComo);
          }}
        />
        {resumo && <ResumoDaPessoa resumo={resumo} />}
      </section>

      {desativados.length > 0 && (
        <section aria-labelledby="org-desativados" className="space-y-1">
          <h2 id="org-desativados" className="text-base text-text">
            Setores desativados
          </h2>
          <p className="text-sm text-text-secondary normal-case">
            {desativados.map((s) => s.nome).join(", ")}
          </p>
        </section>
      )}

      <section
        aria-labelledby="org-registro"
        className="rounded-2xl border border-border bg-white"
      >
        <h2
          id="org-registro"
          className="px-4 py-3 border-b border-border text-base text-text"
        >
          Registro de mudanças
        </h2>
        {registro.length === 0 ? (
          <p className="px-4 py-6 text-sm text-text-secondary">
            Nenhuma mudança registrada.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {registro.map((r) => (
              <li key={r.id} className="px-4 py-3 text-sm space-y-0.5">
                <p className="text-text normal-case">
                  {O_QUE_MUDOU[r.tipo] ?? r.tipo}: {r.alvo_nome ?? r.alvo}
                </p>
                <p className="text-xs text-text-secondary normal-case">
                  {r.autor_nome ?? "Alguém"} em {dataEHora(r.created_at)}.
                  Antes: {ladoEmPalavras(r.antes, r.nomes ?? {})}. Depois:{" "}
                  {ladoEmPalavras(r.depois, r.nomes ?? {})}.
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
