import type { ManifestacaoIndice } from "@/lib/ouvidoria/fila";
import type { StatusManifestacao } from "@/lib/ouvidoria/prazo";
import type { TipoManifestacao } from "@/lib/ouvidoria/taxonomia";
import type { Responsavel } from "@/lib/ouvidoria/validacao";

import { PESSOAS, type Acesso } from "../acessos";
import type { RotaFicticia } from "../rotas";
import { dia, momento } from "./datas";

/* Ouvidoria: a fila das manifestações (issue #2485). */

const COM_OUVIDORIA: Acesso[] = ["ouvidoria", "super_admin", "secretaria", "facilitador"];

const CASOS: [StatusManifestacao, TipoManifestacao | null, string, string][] = [
  ["novo", null, "Atendimento", "Demora no atendimento da recepção modelo"],
  ["em_classificacao", "reclamacao", "Setor Modelo", "Barulho no corredor durante a noite"],
  ["aguardando_area", "reclamacao", "Ala Exemplo", "Refeição chegou fria ao quarto"],
  ["aguardando_area", "sugestao", "Unidade Teste", "Pedido de mais cadeiras na sala de espera"],
  ["aguardando_manifestante", "informacao", "Atendimento", "Dúvida sobre o horário de visita"],
  ["respondido", "elogio", "Setor Modelo", "Agradecimento à equipe de enfermagem fictícia"],
  ["encerrado", "reclamacao", "Ala Exemplo", "Estacionamento sem vaga sinalizada"],
];

const PROTOCOLOS: ManifestacaoIndice[] = CASOS.map(([status, tipo, setor, assunto], i) => ({
  id: `manif-${i + 1}`,
  numero: 480 + i,
  protocolo: `OUV-2026-${String(480 + i).padStart(4, "0")}`,
  data_abertura: momento(-(i + 1) * 2),
  prazo_resposta: dia(10 - i * 3),
  status,
  tipo_manifestacao: tipo,
  sigilo_reforcado: false,
  categoria: tipo ?? "sem classificação",
  setor,
  resumo: assunto,
  assunto,
  anonimo: i % 3 === 0,
  conversa_id: `conversa-${i + 1}`,
  gravidade: status === "aguardando_area" ? "media" : null,
  prazo_area_em: status === "aguardando_area" ? momento(2 - i) : null,
  prazo_estourado: i === 3,
  rotulo_prazo: i === 3 ? "Vencido há 1 dia útil" : `Vence em ${Math.max(1, 10 - i * 3)} dias úteis`,
  minutos_uteis_restantes: i === 3 ? -480 : 4800 - i * 600,
  tem_novidade: i < 2,
  pode_responder: false,
  abre_tela_do_responsavel: false,
}));

const RESPONSAVEIS: Responsavel[] = [
  {
    id: "resp-1",
    setor: "Setor Modelo",
    papel: "titular",
    nome: PESSOAS.facilitador.participante.nome_completo,
    email: PESSOAS.facilitador.participante.email,
    vigencia_inicio: dia(-120),
    vigencia_fim: null,
    tem_login: true,
  },
];

export const ROTAS_DA_OUVIDORIA: RotaFicticia[] = [
  {
    caminho: "/ouvidoria/protocolos",
    acessos: COM_OUVIDORIA,
    responder: ({ acesso }) => ({
      // Fora do Perfil da Ouvidoria, o índice vem sem o resumo (issue #753).
      protocolos:
        acesso === "ouvidoria" ? PROTOCOLOS : PROTOCOLOS.map((linha) => ({ ...linha, resumo: undefined, assunto: undefined })),
      degradado: [],
    }),
  },
  { caminho: "/ouvidoria/responsaveis", acessos: ["ouvidoria"], responder: () => ({ responsaveis: RESPONSAVEIS }) },
];
