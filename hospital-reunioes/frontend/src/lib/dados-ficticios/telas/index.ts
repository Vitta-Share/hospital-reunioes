import type { RotaFicticia } from "../rotas";
import { ROTAS_DA_CASCA } from "./casca";
import { ROTAS_DA_CENTRAL } from "./central";
import { ROTAS_DA_CONDUTA } from "./conduta";
import { ROTAS_DE_CONTAS_MEDICAS } from "./contas-medicas";
import { ROTAS_DO_NSP } from "./nsp";
import { ROTAS_DA_OUVIDORIA } from "./ouvidoria";
import { ROTAS_DAS_PAGINAS_DE_CASO } from "./paginas-de-caso";
import { ROTAS_DOS_POPS } from "./pops";
import { ROTAS_DE_REUNIOES } from "./reunioes";
import { ROTAS_DA_TECNOLOGIA } from "./tecnologia";

/*
 * Os dados fictícios de cada tela (issue #2485). Daqui para a frente, cada
 * issue de tela traz os dados da própria tela num arquivo desta pasta
 * (docs/design-system/CONFERENCIA.md).
 */
export const ROTAS_DAS_TELAS: RotaFicticia[] = [
  ...ROTAS_DA_CASCA,
  ...ROTAS_DOS_POPS,
  ...ROTAS_DO_NSP,
  ...ROTAS_DA_CONDUTA,
  ...ROTAS_DE_CONTAS_MEDICAS,
  ...ROTAS_DA_OUVIDORIA,
  ...ROTAS_DAS_PAGINAS_DE_CASO,
  ...ROTAS_DE_REUNIOES,
  ...ROTAS_DA_TECNOLOGIA,
  ...ROTAS_DA_CENTRAL,
];
