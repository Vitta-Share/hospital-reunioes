import { Etiqueta } from "@/components/ui/Etiqueta";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/**
 * O selo do caso que a Ouvidoria mandou ao Núcleo (issue #1997): o estado da
 * manifestação numa palavra, que o servidor manda pronto. A manifestação
 * segue o curso dela na Ouvidoria; o Núcleo só vê em que pé ela está.
 *
 * Com o visual novo (issue #2409), é a etiqueta de informação do design
 * system: a origem é atributo, não situação. Sem a chave, a pílula de sempre,
 * com o raio de 12 px que numa pílula de uma linha desenha a mesma ponta.
 */
export function SeloDaOuvidoria({ estado }: { estado: string | null }) {
  const visualNovo = useVisualNovo();
  const rotulo = estado ? `Veio da Ouvidoria: ${estado}` : "Veio da Ouvidoria";
  if (visualNovo) {
    return (
      <span data-testid="selo-veio-da-ouvidoria">
        <Etiqueta tom="informacao">{rotulo}</Etiqueta>
      </span>
    );
  }
  return (
    <span
      data-testid="selo-veio-da-ouvidoria"
      className="rounded-3xl bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-semibold text-indigo-800"
    >
      {rotulo}
    </span>
  );
}
