"use client";

/**
 * Configurações do Canal de Conduta no visual novo (issue #2410, PRD #2342):
 * a faixa do módulo, uma grade de dois cartões por linha (um no celular), um
 * por texto, com a versão vigente numa caixa suave e os botões "Editar" e
 * "Versões anteriores"; abaixo, o cartão do Código de Conduta. Editar abre a
 * folha com o campo e a frase "Ao salvar, nasce a versão N+1". Só a
 * coordenação abre (o portão fica no layout e na API).
 */

import { useCallback, useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";

import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import {
  ROTA_DAS_CONFIGURACOES,
  chamarConduta,
  linhaDaVersao,
  type ItemDaConfiguracao,
} from "@/lib/conduta/configuracoes";

import { CodigoDeConduta } from "./CodigoDeConduta";
import { CARTAO_BRANCO, CorpoDoComite, TopoDoComite } from "./TopoDoComite";

const CAIXA_SUAVE = {
  margin: 0,
  padding: "var(--espaco-3) var(--espaco-4)",
  borderRadius: "var(--raio)",
  background: "var(--cor-superficie-rebaixada)",
  font: "var(--texto-corpo)",
  color: "var(--cor-texto)",
  whiteSpace: "pre-wrap",
} as const;

const LEGENDA = { margin: 0, font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" } as const;

function CartaoDoTexto({ item, aoSalvar }: { item: ItemDaConfiguracao; aoSalvar: () => Promise<void> }) {
  const [vigente, ...anteriores] = item.versoes;
  const [editando, setEditando] = useState(false);
  const [vendoAnteriores, setVendoAnteriores] = useState(false);
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const idDoCampo = useId();
  const idDasAnteriores = useId();
  const proxima = (vigente?.versao ?? 0) + 1;

  async function salvar() {
    setSalvando(true);
    setErro(null);
    try {
      await chamarConduta(`${ROTA_DAS_CONFIGURACOES}/${item.chave}`, { method: "POST", body: { texto } });
      setEditando(false);
      await aoSalvar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  const igualAVigente = texto.trim() === (vigente?.texto ?? "").trim();

  return (
    <section aria-label={item.rotulo} data-texto-do-canal={item.chave} style={{ ...CARTAO_BRANCO, display: "flex", flexDirection: "column", gap: "var(--espaco-3)" }}>
      <div className="flex flex-wrap items-center justify-between gap-(--espaco-2)">
        <h2 style={{ margin: 0, font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" }}>{item.rotulo}</h2>
        {vigente ? <Etiqueta>{`versão ${vigente.versao}`}</Etiqueta> : null}
      </div>
      {vigente ? (
        <>
          <p style={CAIXA_SUAVE}>{vigente.texto}</p>
          <p style={LEGENDA}>{linhaDaVersao(vigente)}</p>
        </>
      ) : (
        <p style={LEGENDA}>Ainda não preenchido.</p>
      )}
      <div className="flex flex-wrap gap-(--espaco-2)">
        <Botao
          variante="contorno"
          tamanho="linha"
          className="max-md:w-full"
          onClick={() => {
            setTexto(vigente?.texto ?? "");
            setErro(null);
            setEditando(true);
          }}
        >
          Editar
        </Botao>
        {anteriores.length > 0 ? (
          <Botao
            variante="contorno"
            tamanho="linha"
            className="max-md:w-full"
            aria-expanded={vendoAnteriores}
            aria-controls={idDasAnteriores}
            onClick={() => setVendoAnteriores((v) => !v)}
          >
            Versões anteriores
          </Botao>
        ) : null}
      </div>
      {vendoAnteriores ? (
        <ol id={idDasAnteriores} className="flex flex-col gap-(--espaco-2)" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {anteriores.map((v) => (
            <li key={v.id} className="flex flex-col gap-(--espaco-1)">
              <p style={CAIXA_SUAVE}>{v.texto}</p>
              <p style={LEGENDA}>{linhaDaVersao(v)}</p>
            </li>
          ))}
        </ol>
      ) : null}
      <FolhaLateral
        aberta={editando}
        aoFechar={() => setEditando(false)}
        titulo={`Editar: ${item.rotulo}`}
        pe={
          <>
            <Botao variante="contorno" onClick={() => setEditando(false)}>
              Cancelar
            </Botao>
            <Botao carregando={salvando} desabilitado={!texto.trim() || igualAVigente} onClick={salvar}>
              {`Salvar a versão ${proxima}`}
            </Botao>
          </>
        }
      >
        <label htmlFor={idDoCampo} style={{ display: "block", font: "var(--texto-rotulo)", marginBottom: "var(--espaco-1)" }}>
          Texto
        </label>
        <textarea
          id={idDoCampo}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={8}
          maxLength={5000}
          className="w-full"
          style={{
            padding: "var(--espaco-2) var(--espaco-3)",
            borderRadius: "var(--raio)",
            border: "var(--espessura-borda) solid var(--cor-borda-controle)",
            font: "var(--texto-corpo)",
          }}
        />
        <p style={{ ...LEGENDA, marginTop: "var(--espaco-2)" }}>
          {vigente
            ? `Ao salvar, nasce a versão ${proxima}. A versão ${vigente.versao} fica no histórico.`
            : `Ao salvar, nasce a versão ${proxima}.`}
        </p>
        {erro ? (
          <div style={{ marginTop: "var(--espaco-3)" }}>
            <Aviso estado="critico">{erro}</Aviso>
          </div>
        ) : null}
      </FolhaLateral>
    </section>
  );
}

export function ConfiguracoesNoVisualNovo() {
  const [itens, setItens] = useState<ItemDaConfiguracao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const corpo = await chamarConduta<{ itens: ItemDaConfiguracao[] }>(ROTA_DAS_CONFIGURACOES);
      setItens(corpo.itens);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar. Tente de novo.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <>
      <TopoDoComite
        tela="configuracoes"
        titulo="Configurações"
        situacao="Os textos que quem relata lê e o Código de Conduta. Só a Coordenação edita, e cada mudança vira uma versão nova."
      />
      <CorpoDoComite>
        {erro ? (
          <Aviso estado="critico">{erro}</Aviso>
        ) : itens === null ? (
          <Loader2 className="w-5 h-5 animate-spin" aria-label="Carregando" />
        ) : (
          <div data-grade-dos-textos="" className="grid gap-(--espaco-4) md:grid-cols-2">
            {itens.map((item) => (
              <CartaoDoTexto key={item.chave} item={item} aoSalvar={carregar} />
            ))}
          </div>
        )}
        <CodigoDeConduta />
      </CorpoDoComite>
    </>
  );
}
