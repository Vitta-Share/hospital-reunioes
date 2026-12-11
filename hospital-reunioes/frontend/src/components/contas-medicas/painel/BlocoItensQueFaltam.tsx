"use client";

import { Tabela, type ColunaDaTabela } from "@/components/ui/Tabela";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { textoEmReais, type Painel } from "@/lib/contas-medicas/painel";

import { Moldura } from "./Moldura";

type ItemQueFalta = NonNullable<Painel["itens_que_faltam"]>[number];

const TITULO = "Os dez itens que mais faltam";

/** As colunas no visual novo: a tabela do design system, que vira cartão no celular (issue #2411). */
const COLUNAS: ColunaDaTabela<ItemQueFalta>[] = [
  { chave: "codigo", titulo: "Código", celula: (i) => i.codigo },
  { chave: "item", titulo: "Item", celula: (i) => i.descricao },
  { chave: "contas", titulo: "Contas", tipo: "numero", celula: (i) => i.contas },
  { chave: "valor", titulo: "R$", tipo: "numero", celula: (i) => textoEmReais(i.valor) },
];

/** Os códigos com mais contas com linha Incluir: a fila de parametrização para a consultoria do MV. */
export function BlocoItensQueFaltam({ itens }: { itens: NonNullable<Painel["itens_que_faltam"]> }) {
  const visualNovo = useVisualNovo();
  return (
    <Moldura titulo={TITULO} subtitulo="Fila de parametrização para a consultoria do MV">
      {itens.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Nenhum item faltando nesta semana.</p>
      ) : visualNovo ? (
        <Tabela legenda={TITULO} colunas={COLUNAS} linhas={itens} chaveDaLinha={(i) => i.codigo} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="py-1.5 font-medium">Código</th>
                <th className="py-1.5 font-medium">Item</th>
                <th className="py-1.5 font-medium text-right">Contas</th>
                <th className="py-1.5 font-medium text-right">R$</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((item) => (
                <tr key={item.codigo} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-1.5 font-mono text-xs text-slate-600">{item.codigo}</td>
                  <td className="py-1.5 text-slate-800">{item.descricao}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums text-primary">{item.contas}</td>
                  <td className="py-1.5 text-right tabular-nums text-slate-700">{textoEmReais(item.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Moldura>
  );
}
