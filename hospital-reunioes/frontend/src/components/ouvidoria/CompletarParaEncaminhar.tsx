"use client";

/**
 * A janela COMPLETAR PARA ENCAMINHAR (issue #2369, ADR 0125, decisão 4).
 *
 * Mostra só os campos que a conferência do servidor devolveu, cada um com a
 * dica. Todo campo aceita "Não informado pelo manifestante" com o motivo de
 * uma linha, então o envio nunca trava: o botão Encaminhar só fica bloqueado
 * enquanto houver campo sem valor e sem essa marca. Dano e consequência nunca
 * aparecem aqui: são da apuração.
 *
 * Com o Canal de Conduta entre os destinos (issue #2371), a janela também
 * pergunta se o manifestante aceita ser procurado pelo Comitê, só quando o
 * servidor disse que a manifestação tem identificação e contato. A resposta
 * é obrigatória quando a pergunta aparece.
 */

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import {
  fraseDaJanela,
  NAO_INFORMADO,
  PERGUNTA_DE_CONTATO,
  TITULO_DA_JANELA,
  type CampoQueFalta,
  type DadosMinimos,
  type Destino,
} from "@/lib/ouvidoria/dados-minimos";

const CAMPO =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/30";

interface Preenchimento {
  valor: string;
  nome: string;
  nascimento: string;
  atendimento: string;
  naoInformado: boolean;
  motivo: string;
}

const VAZIO: Preenchimento = { valor: "", nome: "", nascimento: "", atendimento: "", naoInformado: false, motivo: "" };

function temValor(campo: CampoQueFalta["campo"], p: Preenchimento): boolean {
  if (campo === "paciente") {
    return Boolean((p.nome.trim() && p.nascimento) || p.atendimento.trim());
  }
  return Boolean(p.valor.trim());
}

function resolvido(campo: CampoQueFalta["campo"], p: Preenchimento): boolean {
  return p.naoInformado ? Boolean(p.motivo.trim()) : temValor(campo, p);
}

interface Props {
  faltando: CampoQueFalta[];
  /** Para quem vai o caso: muda a frase do topo. */
  destinos?: Destino[];
  /** A pergunta do aceite de contato aparece (só com o Canal, identificação e contato). */
  perguntaContato?: boolean;
  enviando?: boolean;
  /** `aceiteContato` é a resposta da pergunta; false quando ela não apareceu. */
  onEncaminhar: (dados: DadosMinimos, aceiteContato: boolean) => void;
  onCancelar: () => void;
}

export function CompletarParaEncaminhar({
  faltando,
  destinos = ["nucleo"],
  perguntaContato = false,
  enviando = false,
  onEncaminhar,
  onCancelar,
}: Props) {
  const [preenchido, setPreenchido] = useState<Record<string, Preenchimento>>({});
  const [aceite, setAceite] = useState<"sim" | "nao" | "">("");
  const de = (campo: string) => preenchido[campo] ?? VAZIO;
  const mudar = (campo: string, mudanca: Partial<Preenchimento>) =>
    setPreenchido((antes) => ({ ...antes, [campo]: { ...(antes[campo] ?? VAZIO), ...mudanca } }));

  const pronto =
    faltando.every((c) => resolvido(c.campo, de(c.campo))) && (!perguntaContato || aceite !== "") && !enviando;

  function encaminhar() {
    const dados: DadosMinimos = { completados: {}, nao_informados: {} };
    for (const { campo } of faltando) {
      const p = de(campo);
      if (p.naoInformado) {
        dados.nao_informados[campo] = p.motivo.trim();
      } else if (campo === "paciente") {
        dados.completados.paciente = {
          ...(p.nome.trim() ? { nome: p.nome.trim() } : {}),
          ...(p.nascimento ? { nascimento: p.nascimento } : {}),
          ...(p.atendimento.trim() ? { atendimento: p.atendimento.trim() } : {}),
        };
      } else {
        dados.completados[campo] = p.valor.trim();
      }
    }
    onEncaminhar(dados, perguntaContato && aceite === "sim");
  }

  return (
    <section
      role="dialog"
      aria-label={TITULO_DA_JANELA}
      className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 space-y-3"
    >
      <h3 className="text-sm uppercase tracking-wide text-amber-900">{TITULO_DA_JANELA}</h3>
      {faltando.length > 0 && <p className="text-sm text-amber-900">{fraseDaJanela(destinos)}</p>}

      {faltando.map(({ campo, rotulo, dica }) => {
        const p = de(campo);
        const id = `completar-${campo}`;
        return (
          <div key={campo} data-testid={`campo-que-falta-${campo}`} className="space-y-1.5">
            <p className="text-xs uppercase tracking-wide text-slate-600">{rotulo}</p>
            <p className="text-xs text-slate-500">{dica}</p>
            {!p.naoInformado &&
              (campo === "paciente" ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    aria-label="Nome do paciente"
                    className={CAMPO}
                    value={p.nome}
                    maxLength={200}
                    onChange={(e) => mudar(campo, { nome: e.target.value })}
                  />
                  <input
                    aria-label="Data de nascimento"
                    type="date"
                    className={CAMPO}
                    value={p.nascimento}
                    onChange={(e) => mudar(campo, { nascimento: e.target.value })}
                  />
                  <input
                    aria-label="Número do atendimento"
                    className={CAMPO}
                    value={p.atendimento}
                    maxLength={60}
                    onChange={(e) => mudar(campo, { atendimento: e.target.value })}
                  />
                </div>
              ) : campo === "fato" ? (
                <textarea
                  id={id}
                  aria-label={rotulo}
                  className={`${CAMPO} min-h-[70px]`}
                  value={p.valor}
                  maxLength={2000}
                  onChange={(e) => mudar(campo, { valor: e.target.value })}
                />
              ) : (
                <input
                  id={id}
                  aria-label={rotulo}
                  className={CAMPO}
                  value={p.valor}
                  maxLength={200}
                  onChange={(e) => mudar(campo, { valor: e.target.value })}
                />
              ))}
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                aria-label={`${NAO_INFORMADO}: ${rotulo}`}
                checked={p.naoInformado}
                onChange={(e) => mudar(campo, { naoInformado: e.target.checked })}
              />
              {NAO_INFORMADO}
            </label>
            {p.naoInformado && (
              <input
                aria-label={`Motivo: ${rotulo}`}
                placeholder="Motivo, em uma linha"
                className={CAMPO}
                value={p.motivo}
                maxLength={200}
                onChange={(e) => mudar(campo, { motivo: e.target.value.replace(/\s*\n\s*/g, " ") })}
              />
            )}
          </div>
        );
      })}

      {perguntaContato && (
        <fieldset className="space-y-1.5">
          <legend className="text-sm text-slate-800">{PERGUNTA_DE_CONTATO}</legend>
          <p className="text-xs text-slate-500">
            Com Sim, o nome e o contato vão ao caso do Comitê, protegidos. Com Não, ficam só na
            Ouvidoria.
          </p>
          <div className="flex gap-5 text-sm text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="aceite-de-contato"
                checked={aceite === "sim"}
                onChange={() => setAceite("sim")}
              />
              Sim
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="aceite-de-contato"
                checked={aceite === "nao"}
                onChange={() => setAceite("nao")}
              />
              Não
            </label>
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onCancelar}
          className="px-3 py-1.5 rounded-lg text-xs uppercase tracking-wide text-slate-600 hover:bg-slate-100 transition-colors"
        >
          Voltar
        </button>
        <button
          type="button"
          onClick={encaminhar}
          disabled={!pronto}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs uppercase tracking-wide bg-primary text-white hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          {enviando ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          Encaminhar
        </button>
      </div>
    </section>
  );
}

export default CompletarParaEncaminhar;
