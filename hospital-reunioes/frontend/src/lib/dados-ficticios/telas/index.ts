import type { RotaFicticia } from "../rotas";
import { ROTAS_DA_CASCA } from "./casca";
import { ROTAS_DOS_POPS } from "./pops";

/*
 * Os dados fictícios de cada tela (issue #2485). Daqui para a frente, cada
 * issue de tela traz os dados da própria tela num arquivo desta pasta
 * (docs/design-system/CONFERENCIA.md).
 */
export const ROTAS_DAS_TELAS: RotaFicticia[] = [...ROTAS_DA_CASCA, ...ROTAS_DOS_POPS];
