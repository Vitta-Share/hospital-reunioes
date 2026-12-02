/**
 * O selo de Etapa do card (issue #674, PRD #673, ADR 0054).
 *
 * Um componente só, usado onde a Demanda que já virou card aparece (a conversa
 * aberta da lista do chat). Cópias do mesmo `<span>` divergiriam na primeira
 * mudança de rótulo, e é justamente o rótulo que o diretor lê.
 *
 * Demanda sem Vínculo não tem selo: "Registrada" é a ausência dele
 * (ADR 0054, decisão 9), e é o `temSelo` que decide isso, aqui dentro. Quem
 * chama não precisa repetir a condição, e por isso não pode esquecê-la.
 */

import { Etiqueta } from "@/components/ui/Etiqueta";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { useVisualNovo } from "@/hooks/useVisualNovo";

import { Demanda, ETAPA_CLASSE, ETAPA_ROTULO, EtapaDemanda, temSelo, textoDoSelo } from "./demandas";
import { desdeQualVersao } from "./visualNovo";

export function SeloDeEtapa({ demanda }: { demanda: Demanda }) {
  const visualNovo = useVisualNovo();
  if (!temSelo(demanda)) return null;

  // No visual novo, o selo de situação do design system (issue #2414): diz
  // só a Etapa, em até 20 letras, e fica cinza, porque a Demanda não tem
  // prazo. Desde qual versão (issue #1065) vem ao lado, numa etiqueta, porque
  // "Em produção desde v0.402.0" não cabe no selo. As partes ficam no
  // Documento do card.
  if (visualNovo) {
    const versao = desdeQualVersao(demanda);
    return (
      <>
        <SeloDeSituacao nivel={0} rotulo={ETAPA_ROTULO[demanda.etapa as EtapaDemanda]} />
        {versao && <Etiqueta tom="neutro">{versao}</Etiqueta>}
      </>
    );
  }

  return (
    <span
      // O nome é o par na tela do que o backend derivou: quem lê com leitor de
      // tela precisa saber que este texto é a etapa da entrega, e não mais uma
      // marca solta na fileira de marcas do card.
      aria-label={`Etapa: ${textoDoSelo(demanda)}`}
      className={`px-2 py-0.5 rounded font-medium ${ETAPA_CLASSE[demanda.etapa as EtapaDemanda]}`}
    >
      {textoDoSelo(demanda)}
    </span>
  );
}
