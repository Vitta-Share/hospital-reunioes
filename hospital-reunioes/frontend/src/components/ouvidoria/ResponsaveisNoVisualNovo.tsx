"use client";

/**
 * Responsáveis por setor igual à referência (issue #2407, PRD #2342): o topo
 * do módulo com a aba Responsáveis marcada, "Cadastrar responsável" na faixa
 * abrindo o formulário numa folha, e um cartão com a tabela do cadastro. O
 * nome do setor aparece só na primeira linha dele, e o setor sem titular
 * vigente ganha a etiqueta crítica. Encerrar a vigência e remover passam para
 * o "⋮" e pedem confirmação, como na referência.
 *
 * Fora da referência e mantido, como cartão abaixo da tabela: o Núcleo de
 * segurança, que escolhe o setor do Núcleo (função do app).
 *
 * A página continua dona da leitura e da escrita; aqui só se desenha.
 */

import { useState, type CSSProperties, type ReactNode } from "react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Campo, CampoDeEscolha } from "@/components/ui/Campo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import { MenuDeMaisOpcoes } from "@/components/ui/MenuDeMaisOpcoes";
import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import {
  AJUDA_PAPEL,
  LABEL_PAPEL,
  PAPEIS,
  estaVigente,
  setorTemTitularVigente,
  type PapelResponsavel,
  type Responsavel,
} from "@/lib/ouvidoria/validacao";

import { CARTAO_BRANCO, MARGEM_DA_GRADE, TopoDaOuvidoria } from "./TopoDaOuvidoria";

export interface NovoResponsavel {
  setor: string;
  papel: PapelResponsavel;
  nome: string;
  email: string;
  vigencia_inicio: string;
  vigencia_fim: string;
}

interface ResponsaveisNoVisualNovoProps {
  perfil: string | null | undefined;
  responsaveis: Responsavel[];
  setores: string[];
  hoje: string;
  carregando: boolean;
  /**
   * O cadastro foi lido. Sem ele, a lista vazia é leitura que falhou, e a
   * faixa e a tabela não afirmam nada sobre titulares.
   */
  cadastroLido: boolean;
  erro: string | null;
  novo: NovoResponsavel;
  aoMudarONovo: (novo: NovoResponsavel) => void;
  prontoParaCadastrar: boolean;
  salvando: boolean;
  /** Cadastra; devolve se deu certo, para a folha fechar. */
  aoCadastrar: (confirmouSemLogin?: boolean) => Promise<boolean>;
  /** O e-mail não casa com nenhum login (issue #2366): a folha pede confirmação. */
  avisoSemLogin: string | null;
  aoEncerrar: (responsavel: Responsavel) => void;
  aoRemover: (responsavel: Responsavel) => void;
  /** O cartão do Núcleo de segurança, que a página já monta. */
  nucleo: ReactNode;
}

type Confirmacao = { tipo: "encerrar" | "remover"; responsavel: Responsavel } | null;

function dataCurta(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR");
}

/** "Sem data de fim", "até 30/09/2026", "encerrada em 01/08/2026" ou "a partir de 01/10/2026". */
export function vigenciaDaLinha(r: Responsavel, hoje: string): string {
  if (r.vigencia_inicio > hoje) return `a partir de ${dataCurta(r.vigencia_inicio)}`;
  if (r.vigencia_fim && r.vigencia_fim < hoje) return `encerrada em ${dataCurta(r.vigencia_fim)}`;
  return r.vigencia_fim ? `até ${dataCurta(r.vigencia_fim)}` : "Sem data de fim";
}

/**
 * Os setores sem titular vigente, em ordem: os do hospital (`setores`) e os
 * do cadastro. Olhar só o cadastro diria "Todos os setores têm titular" com o
 * cadastro vazio, ou com um setor que nunca teve ninguém.
 */
export function setoresSemTitular(responsaveis: Responsavel[], hoje: string, doHospital: readonly string[] = []): string[] {
  const setores = [...new Set([...doHospital, ...responsaveis.map((r) => r.setor)])].sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );
  return setores.filter((s) => !setorTemTitularVigente(responsaveis.filter((r) => r.setor === s), hoje));
}

/** "Quem responde a Ouvidoria em cada setor. 1 setor está sem titular vigente." */
export function situacaoDosResponsaveis(semTitular: number): string {
  const base = "Quem responde a Ouvidoria em cada setor.";
  if (semTitular === 0) return `${base} Todos os setores têm titular.`;
  return semTitular === 1
    ? `${base} 1 setor está sem titular vigente.`
    : `${base} ${semTitular} setores estão sem titular vigente.`;
}

interface LinhaDoCadastro {
  responsavel: Responsavel;
  /** Só na primeira linha do setor. */
  setor: string | null;
  semTitular: boolean;
}

export function ResponsaveisNoVisualNovo({
  perfil,
  responsaveis,
  setores,
  hoje,
  carregando,
  cadastroLido,
  erro,
  novo,
  aoMudarONovo,
  prontoParaCadastrar,
  salvando,
  aoCadastrar,
  avisoSemLogin,
  aoEncerrar,
  aoRemover,
  nucleo,
}: ResponsaveisNoVisualNovoProps) {
  const [cadastrando, setCadastrando] = useState(false);
  const [confirmacao, setConfirmacao] = useState<Confirmacao>(null);

  const semTitular = setoresSemTitular(responsaveis, hoje, setores);
  const ordenados = [...responsaveis].sort(
    (a, b) => a.setor.localeCompare(b.setor, "pt-BR") || PAPEIS.indexOf(a.papel) - PAPEIS.indexOf(b.papel)
  );
  const linhas: LinhaDoCadastro[] = ordenados.map((responsavel, i) => ({
    responsavel,
    setor: i === 0 || ordenados[i - 1].setor !== responsavel.setor ? responsavel.setor : null,
    semTitular: semTitular.includes(responsavel.setor),
  }));

  const colunas: ColunaDaTabela<LinhaDoCadastro>[] = [
    {
      chave: "setor",
      titulo: "Setor",
      celula: (l) =>
        l.setor === null ? null : (
          <span className="flex flex-col items-start gap-(--espaco-1)">
            <span data-nome-do-setor="" style={NOME_DO_SETOR}>
              {l.setor}
            </span>
            {l.semTitular ? <Etiqueta tom="critico">Sem titular vigente</Etiqueta> : null}
          </span>
        ),
    },
    { chave: "responsavel", titulo: "Responsável", celula: (l) => l.responsavel.nome },
    { chave: "papel", titulo: "Papel", celula: (l) => LABEL_PAPEL[l.responsavel.papel] },
    {
      chave: "vigencia",
      titulo: "Vigência",
      celula: (l) => <span style={{ whiteSpace: "nowrap" }}>{vigenciaDaLinha(l.responsavel, hoje)}</span>,
    },
    {
      chave: "acesso",
      titulo: "Acesso",
      tipo: "elementos",
      celula: (l) =>
        l.responsavel.tem_login ? (
          <Etiqueta tom="sucesso">Tem login</Etiqueta>
        ) : (
          <Etiqueta>Sem login, responde pelo link</Etiqueta>
        ),
    },
    {
      chave: "mais",
      titulo: "",
      tipo: "acao",
      celula: (l) => (
        <MenuDeMaisOpcoes
          rotulo={`Mais opções: ${l.responsavel.nome}, ${l.responsavel.setor}`}
          itens={[
            ...(estaVigente(l.responsavel, hoje)
              ? [
                  {
                    rotulo: "Encerrar a vigência hoje",
                    aoEscolher: () => setConfirmacao({ tipo: "encerrar", responsavel: l.responsavel }),
                  },
                ]
              : []),
            {
              rotulo: "Remover do cadastro",
              destrutivo: true,
              aoEscolher: () => setConfirmacao({ tipo: "remover", responsavel: l.responsavel }),
            },
          ]}
        />
      ),
    },
  ];

  async function cadastrar(confirmouSemLogin = false) {
    if (await aoCadastrar(confirmouSemLogin)) setCadastrando(false);
  }

  function confirmar() {
    if (!confirmacao) return;
    if (confirmacao.tipo === "encerrar") aoEncerrar(confirmacao.responsavel);
    else aoRemover(confirmacao.responsavel);
    setConfirmacao(null);
  }

  return (
    <div data-responsaveis-da-ouvidoria="" className="min-w-0">
      <TopoDaOuvidoria
        aba="responsaveis"
        perfil={perfil}
        titulo="Responsáveis por setor"
        situacao={
          carregando
            ? "Carregando o cadastro"
            : cadastroLido
              ? situacaoDosResponsaveis(semTitular.length)
              : "Quem responde a Ouvidoria em cada setor. O cadastro não pôde ser lido."
        }
        acao={
          <Botao variante="clara" onClick={() => setCadastrando(true)}>
            Cadastrar responsável
          </Botao>
        }
      />
      <div className={`${MARGEM_DA_GRADE} py-(--espaco-6) flex flex-col gap-(--espaco-4) min-w-0`}>
        {erro && !cadastrando ? (
          <Aviso estado="critico" titulo="Algo não deu certo">
            {erro}
          </Aviso>
        ) : null}
        <section data-cadastro-de-responsaveis="" style={CARTAO_BRANCO} className="min-w-0">
          {carregando ? (
            <p style={LEGENDA}>Carregando o cadastro...</p>
          ) : !cadastroLido ? (
            <p style={LEGENDA}>O cadastro não pôde ser lido. Recarregue a página para tentar de novo.</p>
          ) : responsaveis.length === 0 ? (
            <p style={LEGENDA}>Nenhum responsável cadastrado. Enquanto isso, nenhum setor pode ser acionado.</p>
          ) : (
            <Tabela
              legenda="Responsáveis por setor"
              colunas={colunas}
              linhas={linhas}
              chaveDaLinha={(l) => l.responsavel.id}
            />
          )}
        </section>
        <div data-nucleo-de-seguranca="">{nucleo}</div>
      </div>

      <FolhaLateral
        aberta={cadastrando}
        aoFechar={() => setCadastrando(false)}
        titulo="Cadastrar responsável"
        pe={
          <>
            <Botao variante="texto" onClick={() => setCadastrando(false)}>
              Cancelar
            </Botao>
            <Botao variante="cheio" onClick={() => void cadastrar()} disabled={!prontoParaCadastrar || salvando}>
              {salvando ? "Cadastrando..." : "Cadastrar"}
            </Botao>
          </>
        }
      >
        {erro ? (
          <Aviso estado="critico" titulo="Não foi possível cadastrar">
            {erro}
          </Aviso>
        ) : null}
        {avisoSemLogin ? (
          <Aviso estado="atencao" titulo="E-mail sem login no app">
            {avisoSemLogin}{" "}
            <Botao variante="contorno" tamanho="linha" onClick={() => void cadastrar(true)} disabled={salvando}>
              Cadastrar mesmo assim
            </Botao>
          </Aviso>
        ) : null}
        <div className="grid grid-cols-1 gap-(--espaco-4) md:grid-cols-2">
          <CampoDeEscolha
            id="resp-setor"
            rotulo="Setor"
            vazio="Escolha o setor"
            value={novo.setor}
            onChange={(v) => aoMudarONovo({ ...novo, setor: v })}
            opcoes={setores.map((nome) => ({ valor: nome, rotulo: nome }))}
          />
          <CampoDeEscolha
            id="resp-papel"
            rotulo="Papel"
            vazio="Escolha o papel"
            value={novo.papel}
            onChange={(v) => aoMudarONovo({ ...novo, papel: (v || "titular") as PapelResponsavel })}
            opcoes={PAPEIS.map((papel) => ({ valor: papel, rotulo: LABEL_PAPEL[papel] }))}
            ajuda={AJUDA_PAPEL[novo.papel]}
          />
          <Campo
            id="resp-nome"
            rotulo="Nome"
            value={novo.nome}
            onChange={(e) => aoMudarONovo({ ...novo, nome: e.target.value })}
          />
          <Campo
            id="resp-email"
            rotulo="E-mail"
            type="email"
            value={novo.email}
            onChange={(e) => aoMudarONovo({ ...novo, email: e.target.value })}
          />
          <Campo
            id="resp-inicio"
            rotulo="Início da vigência"
            type="date"
            value={novo.vigencia_inicio}
            onChange={(e) => aoMudarONovo({ ...novo, vigencia_inicio: e.target.value })}
          />
          <Campo
            id="resp-fim"
            rotulo="Vigente até (opcional)"
            type="date"
            value={novo.vigencia_fim}
            onChange={(e) => aoMudarONovo({ ...novo, vigencia_fim: e.target.value })}
          />
        </div>
      </FolhaLateral>

      <FolhaLateral
        aberta={confirmacao !== null}
        aoFechar={() => setConfirmacao(null)}
        titulo={confirmacao?.tipo === "remover" ? "Remover do cadastro?" : "Encerrar a vigência hoje?"}
        pe={
          <>
            <Botao variante="texto" onClick={() => setConfirmacao(null)}>
              Cancelar
            </Botao>
            <Botao variante={confirmacao?.tipo === "remover" ? "destrutivo" : "cheio"} onClick={confirmar}>
              {confirmacao?.tipo === "remover" ? "Remover" : "Encerrar hoje"}
            </Botao>
          </>
        }
      >
        {confirmacao ? (
          <p style={{ margin: 0 }}>
            {confirmacao.tipo === "remover"
              ? `${confirmacao.responsavel.nome} sai do cadastro de ${confirmacao.responsavel.setor}. Use só para cadastro errado; para quem saiu do cargo, encerre a vigência.`
              : `${confirmacao.responsavel.nome} deixa de receber os casos de ${confirmacao.responsavel.setor} a partir de amanhã. Os casos abertos continuam com ele.`}
          </p>
        ) : null}
      </FolhaLateral>
    </div>
  );
}

const NOME_DO_SETOR: CSSProperties = {
  font: "var(--texto-titulo-bloco)",
  color: "var(--cor-texto-titulo)",
};

const LEGENDA: CSSProperties = {
  margin: 0,
  font: "var(--texto-legenda)",
  color: "var(--cor-texto-secundario)",
};
