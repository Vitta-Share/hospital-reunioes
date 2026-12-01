// A vitrine dos componentes (issue #2384, PRD #2342, ADR 0118): os valores do
// design system do hospital, vistos antes de entrarem nas telas. Fica no
// Admin, que é só do Super admin, e sempre sob `data-visual="hsm"`. As fatias
// de componentes acrescentam a sua seção aqui, depois das alturas.

import type { CSSProperties, ReactNode } from "react";
import { notFound } from "next/navigation";
import { visualNovoLigado } from "@/lib/visual-novo";
import { ALTURAS, ESCALA_DE_TEXTO, PALETA_POR_PAPEL } from "@/lib/design-system/vitrine";
import { ExemploDaTabela } from "./ExemploDaTabela";
import { ValorDoToken } from "./ValorDoToken";

const NOME_DO_TOKEN: CSSProperties = {
  font: "var(--texto-legenda)",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  color: "var(--cor-texto)",
};

const CARTAO: CSSProperties = {
  background: "var(--cor-superficie)",
  border: "var(--espessura-borda) solid var(--cor-borda-sutil)",
  borderRadius: "var(--raio)",
  padding: "var(--espaco-6)",
};

function Secao({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} style={CARTAO} className="space-y-6">
      <h2 id={id} style={{ font: "var(--texto-titulo-secao)", color: "var(--cor-texto-titulo)" }}>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/**
 * O papel vira um id sem espaço nem acento. O `aria-labelledby` é uma lista
 * de ids separada por espaço: "Prazo em dia" cru apontaria para três ids que
 * não existem e o grupo ficaria sem nome.
 */
function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function Paleta() {
  return (
    <Secao id="vitrine-paleta" titulo="Paleta por papel">
      {PALETA_POR_PAPEL.map((grupo) => {
        const id = `vitrine-papel-${slug(grupo.papel)}`;
        return (
          <div key={grupo.papel} role="group" aria-labelledby={id} className="space-y-3">
            <h3 id={id} style={{ font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" }}>
              {grupo.papel}
            </h3>
            <p style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
              {grupo.descricao}
            </p>
            <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">
              {grupo.tokens.map((token) => (
                <li key={token} className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="shrink-0"
                    style={{
                      width: "var(--espaco-8)",
                      height: "var(--espaco-8)",
                      borderRadius: "var(--raio-pequeno)",
                      border: "var(--espessura-borda) solid var(--cor-borda-sutil)",
                      background: `var(${token})`,
                    }}
                  />
                  <span className="flex min-w-0 flex-col">
                    <code style={NOME_DO_TOKEN}>{token}</code>
                    <ValorDoToken token={token} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </Secao>
  );
}

function EscalaDeTexto() {
  return (
    <Secao id="vitrine-texto" titulo="Escala de texto">
      <ul className="space-y-4">
        {ESCALA_DE_TEXTO.map(({ token, nome }) => (
          <li key={token} className="flex flex-col gap-1">
            <span style={{ font: `var(${token})`, color: "var(--cor-texto)" }}>{nome}</span>
            <span className="flex flex-wrap gap-3">
              <code style={NOME_DO_TOKEN}>{token}</code>
              <ValorDoToken token={token} />
            </span>
          </li>
        ))}
      </ul>
    </Secao>
  );
}

function Alturas() {
  return (
    <Secao id="vitrine-alturas" titulo="Alturas">
      <ul className="flex flex-wrap items-end gap-6">
        {ALTURAS.map(({ token, nome }) => (
          <li key={token} className="flex flex-col gap-2">
            <span
              aria-hidden
              style={{
                height: `var(${token})`,
                width: "var(--espaco-10)",
                borderRadius: "var(--raio-pequeno)",
                background: "var(--cor-superficie-selecionada)",
                border: "var(--espessura-borda) solid var(--cor-informacao-borda)",
              }}
            />
            <span style={{ font: "var(--texto-legenda)", color: "var(--cor-texto)" }}>{nome}</span>
            <code style={NOME_DO_TOKEN}>{token}</code>
            <ValorDoToken token={token} />
          </li>
        ))}
      </ul>
    </Secao>
  );
}

function SecaoDaTabela() {
  return (
    <Secao id="vitrine-tabela" titulo="Tabela">
      <p style={{ font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" }}>
        Texto à esquerda, número à direita e a coluna de elementos no centro, com o cabeçalho junto.
        Abaixo de 768 px cada linha vira um cartão, com o nome da coluna ao lado de cada valor.
      </p>
      <ExemploDaTabela />
    </Secao>
  );
}

export default function VitrineDosComponentes() {
  // Com a chave do visual novo desligada (produção até a virada), a vitrine
  // não existe: a rota responde 404 como qualquer endereço desconhecido.
  if (!visualNovoLigado()) notFound();
  return (
    <div
      data-visual="hsm"
      className="space-y-6"
      style={{ fontFamily: "var(--fonte)", color: "var(--cor-texto)" }}
    >
      <header className="space-y-2">
        <h1 style={{ font: "var(--texto-titulo-pagina)", color: "var(--cor-texto-titulo)" }}>
          Vitrine dos componentes
        </h1>
        <p style={{ font: "var(--texto-corpo)", color: "var(--cor-texto-secundario)" }}>
          Os valores do design system do hospital, para ver cada um antes de entrar nas telas.
        </p>
      </header>
      <Paleta />
      <EscalaDeTexto />
      <Alturas />
      <SecaoDaTabela />
    </div>
  );
}
