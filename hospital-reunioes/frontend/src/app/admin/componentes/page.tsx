// A vitrine dos componentes (issue #2384, PRD #2342, ADR 0118): os valores do
// design system do hospital, vistos antes de entrarem nas telas. Fica no
// Admin, que é só do Super admin, e sempre sob `data-visual="hsm"`. As fatias
// de componentes acrescentam a sua seção aqui, depois das alturas.

import type { CSSProperties, ReactNode } from "react";
import { notFound } from "next/navigation";
import { visualNovoLigado } from "@/lib/visual-novo";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Gravidade } from "@/components/ui/Gravidade";
import { SeloDeSituacao } from "@/components/ui/SeloDeSituacao";
import { Aviso } from "@/components/ui/Aviso";
import { Avatar, GrupoDeAvatares } from "@/components/ui/Avatar";
import { ALTURAS, ESCALA_DE_TEXTO, PALETA_POR_PAPEL } from "@/lib/design-system/vitrine";
import { ExemploDaTabela } from "./ExemploDaTabela";
import { ExemploDaLista } from "./ExemploDaLista";
import { DemonstracaoDoBotao, DemonstracaoDoCampo } from "./BotaoECampo";
import { ExemploDasAbas } from "./ExemploDasAbas";
import { ExemploDaFaixa } from "./ExemploDaFaixa";
import { ExemploDoKit } from "./ExemploDoKit";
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

const LEGENDA: CSSProperties = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" };
const TITULO_DO_BLOCO: CSSProperties = { font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" };

function SeloEtiquetaEGravidade() {
  return (
    <Secao id="vitrine-selos" titulo="Selo, etiqueta e gravidade">
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Selo de situação</h3>
        <p style={LEGENDA}>
          A cor vem do nível do prazo, de 5 (vencido) a 0 (sem prazo). Rótulo de até 20 letras; o
          mais longo corta e mostra o texto inteiro ao passar o mouse.
        </p>
        <div className="flex flex-wrap gap-3">
          <SeloDeSituacao nivel={5} rotulo="Vencido há 4 dias" />
          <SeloDeSituacao nivel={4} rotulo="Vence hoje" />
          <SeloDeSituacao nivel={3} rotulo="Vence em 2 dias" />
          <SeloDeSituacao nivel={2} rotulo="No prazo" />
          <SeloDeSituacao nivel={1} rotulo="Concluído" />
          <SeloDeSituacao nivel={0} rotulo="Sem prazo" />
          <SeloDeSituacao nivel={3} rotulo="Aguardando assinatura do gestor" />
        </div>
      </div>
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Etiqueta</h3>
        <p style={LEGENDA}>Tipo, frequência e classificação, no tom claro da família.</p>
        <div className="flex flex-wrap gap-3">
          <Etiqueta>Reclamação</Etiqueta>
          <Etiqueta>Semanal</Etiqueta>
          <Etiqueta tom="critico">Alta</Etiqueta>
          <Etiqueta tom="alerta">Moderada</Etiqueta>
          <Etiqueta>Baixa</Etiqueta>
          <Etiqueta tom="sucesso">Elogio</Etiqueta>
          <Etiqueta tom="turquesa">Reunião</Etiqueta>
        </div>
      </div>
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Gravidade</h3>
        <p style={LEGENDA}>A faixa do NSP, da mais grave (A) à mais leve (E).</p>
        <div className="flex flex-wrap gap-3">
          <Gravidade letra="A" />
          <Gravidade letra="B" />
          <Gravidade letra="C" />
          <Gravidade letra="D" />
          <Gravidade letra="E" />
        </div>
      </div>
    </Secao>
  );
}

function AvisoAbasEAvatar() {
  return (
    <Secao id="vitrine-aviso-abas-avatar" titulo="Aviso, abas e avatar">
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Aviso</h3>
        <p style={LEGENDA}>
          Diz o que houve e o que fazer, com o ícone do estado ao lado: a cor nunca informa sozinha.
        </p>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
          <Aviso estado="critico" titulo="Prazo vencido">
            A resposta ao paciente venceu em 16/11. Registre o desfecho ou peça novo prazo ao gestor.
          </Aviso>
          <Aviso estado="alerta" titulo="Vence hoje">
            A resposta precisa sair até as 18:00.
          </Aviso>
          <Aviso estado="atencao" titulo="Substituição ativa">
            Você responde por este cargo até 05/12.
          </Aviso>
          <Aviso estado="sucesso" titulo="Ata assinada">
            Todos os participantes assinaram.
          </Aviso>
          <Aviso estado="informacao" titulo="Nova versão">
            O procedimento de higienização foi atualizado em 20/11.
          </Aviso>
        </div>
      </div>
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Abas</h3>
        <p style={LEGENDA}>
          Em linha para agrupar a lista; encaixadas para trocar a visão. Pelo teclado, as setas andam
          entre as abas, e Home e End vão às pontas.
        </p>
        <ExemploDasAbas />
      </div>
      <div className="space-y-3">
        <h3 style={TITULO_DO_BLOCO}>Avatar</h3>
        <p style={LEGENDA}>
          Redondo e neutro, o único elemento redondo do app: 32 px na linha, 44 px ao lado de nome e
          cargo. Grupo de até 3, depois o resto.
        </p>
        <div className="flex flex-wrap items-center gap-6">
          <Avatar nome="Ana Souza" />
          <span className="inline-flex items-center gap-3">
            <Avatar nome="Maria da Silva Pereira" tamanho="perfil" />
            <span className="flex flex-col">
              <span style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>Maria da Silva Pereira</span>
              <span style={LEGENDA}>Coordenadora de enfermagem</span>
            </span>
          </span>
          <GrupoDeAvatares nomes={["Ana Souza", "Bruno Lima", "Carla Dias", "Davi Melo", "Eva Rocha"]} />
        </div>
      </div>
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
      <Secao id="vitrine-linha-de-lista" titulo="Linha de lista e cabeçalho de grupo">
        <ExemploDaLista />
      </Secao>
      <SeloEtiquetaEGravidade />
      <Secao id="vitrine-botao" titulo="Botão">
        <DemonstracaoDoBotao />
      </Secao>
      <Secao id="vitrine-campo" titulo="Campo">
        <DemonstracaoDoCampo />
      </Secao>
      <AvisoAbasEAvatar />
      <Secao id="vitrine-faixa-do-topo" titulo="Faixa do topo e cartões de número">
        <p style={LEGENDA}>
          Azul, sem foto, com a frase do propósito do módulo em dourado, uma por tela. Os cartões
          pertencem ao módulo e aparecem iguais em todas as abas, todos de 104 px. No celular, rolam
          de lado dentro da fileira.
        </p>
        <ExemploDaFaixa />
      </Secao>
      <Secao id="vitrine-kit-das-telas" titulo="Kit das telas">
        <p style={LEGENDA}>
          As peças que se repetem nas telas do visual novo, feitas uma vez só e vistas aqui antes de
          entrarem numa tela.
        </p>
        <ExemploDoKit />
      </Secao>
    </div>
  );
}
