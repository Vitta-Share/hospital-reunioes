import type { FilaDeValidacao, PedidoAoAuditor, Tema, TipoDeTema } from "@/lib/contas-medicas/validacao";

import type { Acesso } from "../acessos";
import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* Contas médicas: o acesso ao módulo e a Validação, com página alta (issue #2485). */

const TODAS_AS_PERMISSOES = [
  "enviar_contas",
  "enviar_corrigir_contas",
  "decidir_validacao",
  "incluir_regra_operacional",
  "regra_contratual_tabelas",
  "contratos_avisos",
  "painel_completo",
  "habilitar_pessoas",
  "conferencia_coordenacao",
];

const PERMISSOES: Partial<Record<Acesso, { perfil: string | null; permissoes: string[] }>> = {
  super_admin: { perfil: null, permissoes: TODAS_AS_PERMISSOES },
  faturista: { perfil: "faturista", permissoes: ["enviar_contas", "enviar_corrigir_contas"] },
};

const OPERADORAS = ["OPX", "SAU", "VID"];
const TIPOS: TipoDeTema[] = ["REGRA_PENDENTE", "BLOQUEADO", "OBSERVACAO", "DICIONARIO"];

// Dezesseis cartões: a página passa da altura de uma tela, o caso da conferência.
const TEMAS: Tema[] = Array.from({ length: 16 }, (_, i) => {
  const tipo = TIPOS[i % TIPOS.length];
  const operadora = OPERADORAS[i % OPERADORAS.length];
  return {
    id: `tema-${i + 1}`,
    tipo,
    titulo:
      tipo === "REGRA_PENDENTE"
        ? `Regra de exemplo ${i + 1}: taxa de sala cobrada junto com o pacote`
        : tipo === "BLOQUEADO"
        ? `Código fictício ${40000 + i} bloqueado pela operadora`
        : tipo === "OBSERVACAO"
        ? `Observação do time sobre a guia modelo ${i + 1}`
        : `Termo do dicionário: material de teste ${i + 1}`,
    operadora,
    regra_codigo: tipo === "REGRA_PENDENTE" ? `R-${operadora}-${String(i + 1).padStart(3, "0")}` : null,
    regra:
      tipo === "REGRA_PENDENTE"
        ? { texto: "Não cobrar a taxa de sala quando o procedimento já vem em pacote.", tipo: "CONTRATUAL", origem: "Contrato fictício", status: "PENDENTE" }
        : null,
    codigo_item: tipo === "BLOQUEADO" ? String(40000 + i) : null,
    contas: 3 + ((i * 7) % 20),
    desde: dia(-10 - i),
    valor: 1200 + i * 875.5,
    leitura_ia: null,
    observacoes: tipo === "OBSERVACAO" ? ["A guia de exemplo veio sem o código do material."] : [],
    dicionario:
      tipo === "DICIONARIO"
        ? { termo: `material de teste ${i + 1}`, codigo_conta: `MT-${i + 1}`, descricao_conta: "Descrição fictícia do material" }
        : null,
    recomendacao:
      i % 3 === 0
        ? { decisao: "VALIDAR_REGRA", motivo: "Aparece em várias contas com o mesmo padrão.", texto: null, recomendado_em: momento(-1) }
        : null,
  };
});

const FILA: FilaDeValidacao = {
  numeros: {
    aguardando_decisao: TEMAS.length,
    contas_afetadas: TEMAS.reduce((soma, t) => soma + t.contas, 0),
    valor_em_jogo: TEMAS.reduce((soma, t) => soma + t.valor, 0),
  },
  temas: TEMAS,
};

const PEDIDO: PedidoAoAuditor = { temas: TEMAS.filter((t) => !t.recomendacao).length, custo_estimado_usd: 0.42, em_andamento: false };

export const ROTAS_DE_CONTAS_MEDICAS: RotaFicticia[] = [
  {
    caminho: "/contas-medicas/me",
    acessos: ["super_admin", "faturista"],
    responder: ({ acesso }) => PERMISSOES[acesso],
  },
  { caminho: "/contas-medicas/validacao", acessos: ["super_admin"], responder: () => FILA },
  { caminho: "/contas-medicas/validacao/recomendacao", acessos: ["super_admin"], responder: () => PEDIDO },
];
