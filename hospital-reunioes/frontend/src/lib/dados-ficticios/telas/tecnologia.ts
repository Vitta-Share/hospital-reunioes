import type { Entregas } from "@/components/tecnologia/EntregasDaTecnologia";
import type { Tamanho } from "@/components/tecnologia/RitmoDasEntregas";
import type { Demanda, EtapaDemanda, OpcaoDeProjeto } from "@/components/tecnologia/demandas";

import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* Tecnologia: o Quadro e as Entregas (issue #2414). Só o Super admin abre. */

const SO_SUPER_ADMIN = ["super_admin"] as const;

const BASE: [string, EtapaDemanda, "bug" | "melhoria", "hospital" | "ana", number][] = [
  ["Aviso quando a ata ficar pronta", "registrada", "melhoria", "hospital", -2],
  ["Filtro por setor na lista de pendências", "em_analise", "melhoria", "hospital", -5],
  ["Botão de responder some no celular", "em_analise", "bug", "hospital", -6],
  ["Relatório mensal da Ouvidoria em PDF", "planejada", "melhoria", "hospital", -12],
  ["Tabela de preços com a vigência nova", "em_desenvolvimento", "melhoria", "ana", -15],
  ["Pauta da reunião aparece duplicada", "em_desenvolvimento", "bug", "hospital", -9],
  ["Lembrete de rotina por e-mail", "entregue", "melhoria", "hospital", -20],
  ["Contas médicas aceitam o arquivo novo", "em_producao", "melhoria", "ana", -25],
  ["Assinatura do POP volta a funcionar", "em_producao", "bug", "hospital", -18],
];

const DEMANDAS: Demanda[] = BASE.map(([titulo, etapa, classificacao, projeto, dias], i) => {
  const subiu = etapa === "em_producao";
  return {
    id: `demanda-${i + 1}`,
    numero: 120 + i,
    titulo,
    criado_em: momento(dias),
    etapa,
    tem_vinculo: etapa !== "registrada",
    o_que_muda: subiu ? "A tela passa a mostrar o que foi pedido, sem passo a mais." : null,
    partes: [],
    partes_entregues: etapa === "em_desenvolvimento" ? 1 : null,
    partes_total: etapa === "em_desenvolvimento" ? 3 : null,
    classificacao,
    projeto,
    versao: subiu ? `v0.${430 + i}.0` : null,
    em_producao_em: subiu ? momento(dias + 4) : null,
    fechada_em: subiu || etapa === "entregue" ? momento(dias + 3) : null,
    demonstracao_url: subiu && i % 2 === 1 ? "https://exemplo.invalid/demonstracao" : null,
  };
});

const PROJETOS: OpcaoDeProjeto[] = [
  { valor: "hospital", nome: "Aplicativo" },
  { valor: "ana", nome: "Ana" },
];

const ENTREGUES = DEMANDAS.filter((d) => d.etapa === "em_producao" || d.etapa === "entregue");
const TAMANHOS: Tamanho[] = ["G", "M", "P"];

const ENTREGAS: Entregas = {
  topo: {
    pedidos: { total: 9, anteriores: 7, bugs: 3, melhorias: 6 },
    entregas: { total: ENTREGUES.length, anteriores: 2, g: 1, m: 1, p: 1 },
  },
  semanas: Array.from({ length: 12 }, (_, i) => ({
    inicio: dia(-7 * (11 - i)),
    pedidos: (i * 3) % 5,
    g: i % 4 === 0 ? 1 : 0,
    m: i % 3 === 0 ? 1 : 0,
    p: i % 2,
    entregas: [],
  })),
  grupos: [
    {
      inicio: dia(-14),
      entregas: ENTREGUES.map((d, i) => ({ ...d, tamanho: TAMANHOS[i % 3] })),
    },
  ],
  proximo_corte: null,
  responsaveis: [],
};

export const ROTAS_DA_TECNOLOGIA: RotaFicticia[] = [
  { caminho: "/admin/tecnologia/chat", acessos: SO_SUPER_ADMIN, responder: () => DEMANDAS },
  { caminho: "/admin/tecnologia/eu", acessos: SO_SUPER_ADMIN, responder: () => ({ desenvolvedor: false }) },
  { caminho: "/admin/tecnologia/projetos", acessos: SO_SUPER_ADMIN, responder: () => PROJETOS },
  { caminho: "/admin/tecnologia/desenvolvedores", acessos: SO_SUPER_ADMIN, responder: () => [] },
  { caminho: "/admin/tecnologia/entregas", acessos: SO_SUPER_ADMIN, responder: () => ENTREGAS },
];
