import type { BibliotecaItem } from "@/components/pops/BibliotecaPops";
import type { PopsSetor } from "@/components/pops/SetoresManager";
import type { CriticidadePop, EstadoVersaoPop, PeriodicidadeRevisaoPop, Pop, PopDesignavel } from "@/types";

import { PESSOAS } from "../acessos";
import type { RotaFicticia } from "../rotas";
import { momento } from "./datas";

/* POPs: a lista e a Biblioteca (issue #2485). */

const SETORES: PopsSetor[] = [
  { id: "setor-1", nome: "Setor Modelo", sigla: "SMO" },
  { id: "setor-2", nome: "Ala Exemplo", sigla: "AEX" },
  { id: "setor-3", nome: "Unidade Teste", sigla: "UTE" },
];

const ELABORADOR = PESSOAS.facilitador.participante;
const REVISOR = PESSOAS.super_admin.participante;
const VALIDADOR = PESSOAS.colaborador.participante;

const BASE: [string, string, CriticidadePop, PeriodicidadeRevisaoPop, EstadoVersaoPop][] = [
  ["Higienização das mãos", "setor-1", "CRITICA", "1_ano", "PUBLICADO"],
  ["Identificação do paciente", "setor-1", "CRITICA", "1_ano", "PUBLICADO"],
  ["Troca de curativo simples", "setor-2", "ALTA", "6_meses", "EM_REVISAO"],
  ["Limpeza da sala modelo", "setor-2", "MEDIA", "2_anos", "EM_ELABORACAO"],
  ["Conferência do carrinho de emergência", "setor-3", "CRITICA", "3_meses", "EM_VALIDACAO"],
  ["Guarda de materiais fictícios", "setor-3", "MEDIA", "1_ano", "A_ELABORAR"],
  ["Descarte de resíduos de exemplo", "setor-1", "ALTA", "1_ano", "EM_ASSINATURA"],
  ["Recebimento de amostras", "setor-2", "ALTA", "6_meses", "PUBLICADO"],
];

function setor(id: string): PopsSetor {
  return SETORES.find((s) => s.id === id) ?? SETORES[0];
}

const POPS: Pop[] = BASE.map(([nome, setorId, criticidade, periodicidade, estado], i) => ({
  id: `pop-${i + 1}`,
  codigo: `POP-${setor(setorId).sigla}-${String(i + 1).padStart(3, "0")}`,
  nome,
  setor_id: setorId,
  setor_nome: setor(setorId).nome,
  setor_sigla: setor(setorId).sigla,
  criticidade,
  base_normativa: i % 2 === 0 ? "Norma fictícia 01/2026" : null,
  periodicidade_revisao: periodicidade,
  prazo_elaboracao_dias: 30,
  prazo_revisao_dias: 15,
  elaborador_id: ELABORADOR.id,
  revisor_id: REVISOR.id,
  validador_id: VALIDADOR.id,
  criado_por: REVISOR.id,
  created_at: momento(-60 + i),
  versao: { id: `versao-${i + 1}`, numero_versao: estado === "PUBLICADO" ? "1.0" : "0.1", estado },
}));

const DESIGNAVEIS: PopDesignavel[] = [
  { id: ELABORADOR.id, nome_completo: ELABORADOR.nome_completo, perfil_pop: "coordenador" },
  { id: REVISOR.id, nome_completo: REVISOR.nome_completo, perfil_pop: "superadmin" },
];

const BIBLIOTECA: BibliotecaItem[] = POPS.filter((p) => p.versao?.estado === "PUBLICADO").map((p, i) => ({
  pop_id: p.id,
  codigo: p.codigo,
  nome: p.nome,
  setor_id: p.setor_id,
  setor_nome: p.setor_nome,
  setor_sigla: p.setor_sigla,
  numero_versao: "1.0",
  criticidade: p.criticidade,
  periodicidade_revisao: p.periodicidade_revisao,
  elaborador_nome: ELABORADOR.nome_completo,
  revisor_nome: REVISOR.nome_completo,
  validador_nome: VALIDADOR.nome_completo,
  criado_em: momento(-90 + i),
  elaboracao_concluida_em: momento(-70 + i),
  revisao_aprovada_em: momento(-60 + i),
  validacao_aprovada_em: momento(-50 + i),
  publicado_em: momento(-40 + i),
}));

const USUARIOS = Object.values(PESSOAS)
  .map((p) => p.participante)
  .filter((p) => p.perfil_pop)
  .map((p) => ({
    id: p.id,
    nome_completo: p.nome_completo,
    email: p.email,
    perfil_pop: p.perfil_pop ?? null,
    auth_user_id: p.id,
    ativo: true,
  }));

const COM_POPS = ["facilitador", "super_admin"] as const;

export const ROTAS_DOS_POPS: RotaFicticia[] = [
  { caminho: "/pops", acessos: COM_POPS, responder: () => POPS },
  { caminho: "/pops/biblioteca", acessos: COM_POPS, responder: () => BIBLIOTECA },
  { caminho: "/pops/setores", acessos: COM_POPS, responder: () => SETORES },
  { caminho: "/pops/setores/meus", acessos: COM_POPS, responder: () => SETORES },
  { caminho: "/pops/designaveis", acessos: COM_POPS, responder: () => DESIGNAVEIS },
  { caminho: "/pops/admin/usuarios", acessos: ["super_admin"], responder: () => USUARIOS },
  { caminho: "/participantes/setores", responder: () => SETORES.map((s) => s.nome) },
];
