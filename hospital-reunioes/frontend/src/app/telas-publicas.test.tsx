/**
 * @vitest-environment jsdom
 */

/**
 * Todas as telas abertas sem login no visual novo (issue #2404, PRD #2342,
 * PLATAFORMA.md 5.6).
 *
 * Com a chave ligada, cada tela pública abre com a faixa de marca: logotipo
 * todo branco, o nome da tela como h1 (ou o h1 da própria tela, quando ela tem
 * um por passo) e um logotipo só, sem o colorido de hoje. Com a chave
 * desligada, cada tela fica como hoje: o retrato do HTML de cada uma foi tirado
 * antes desta fatia, e precisa continuar igual.
 *
 * O backend não responde (o `fetch` fica pendente), então cada tela é medida
 * no primeiro desenho, que é o que quem abre o link vê primeiro. A abertura do
 * Canal de Conduta é a exceção: ela responde aberta, senão a moldura não
 * mostra o canal.
 */

import type { Metadata } from "next";
import { useEffect, type ReactElement } from "react";

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useParams: () => ({ token: "token-de-teste", codigo: "codigo-de-teste" }),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("@/app/actions/auth", () => ({ login: vi.fn() }));

vi.mock("@/lib/supabase/client", () => {
  const nunca = () => new Promise(() => {});
  const auth = {
    getSession: nunca,
    getUser: nunca,
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    resetPasswordForEmail: nunca,
    updateUser: nunca,
    exchangeCodeForSession: nunca,
    verifyOtp: nunca,
    setSession: nunca,
  };
  return { createClient: () => ({ auth }) };
});

import { MolduraDoCanal } from "@/components/conduta/publico/MolduraDoCanal";

import * as abaDoAceite from "./aceite/[token]/layout";
import * as abaDaAvaliacao from "./a/[codigo]/layout";
import * as abaDoAcompanhar from "./acompanhar/layout";
import * as abaDoCanal from "./conduta/layout";
import * as abaDoLogin from "./login/layout";
import * as abaDaManifestacao from "./manifestacao/layout";
import * as abaDasPendencias from "./minhas-pendencias/[token]/layout";
import * as abaDoNotificarAcompanhar from "./notificar/acompanhar/layout";
import * as abaDoNotificar from "./notificar/layout";
import * as abaDaNotificacaoRecebida from "./notificar/recebido/[token]/layout";
import * as abaDoElogio from "./ouvidoria-setor/elogio/[token]/layout";
import * as abaDoSetor from "./ouvidoria-setor/layout";
import * as abaDoNsp from "./ouvidoria-setor/nsp/[token]/layout";
import * as abaDoEsqueci from "./reset-password/layout";
import * as abaDaNovaSenha from "./reset-password/update/layout";

import AvaliacaoPage from "./a/[codigo]/page";
import AceitePage from "./aceite/[token]/page";
import AcompanharPage from "./acompanhar/page";
import AcompanharRelatoPage from "./conduta/acompanhar/page";
import PortaDoDpPage from "./conduta/departamento-pessoal/page";
import CanalDeCondutaPage from "./conduta/page";
import ProtecaoPage from "./conduta/protecao/page";
import LoginPage from "./login/page";
import ManifestacaoPage from "./manifestacao/page";
import MinhasPendenciasPage from "./minhas-pendencias/[token]/page";
import NotificarAcompanharPage from "./notificar/acompanhar/page";
import NotificarPage from "./notificar/page";
import NotificarQrPage from "./notificar/qr/page";
import NotificacaoRecebidaPage from "./notificar/recebido/[token]/page";
import ElogioPage from "./ouvidoria-setor/elogio/[token]/page";
import PortalDoSetorPage from "./ouvidoria-setor/[token]/page";
import NspPage from "./ouvidoria-setor/nsp/[token]/page";
import OuvidoriaSetorPage from "./ouvidoria-setor/page";
import EsqueciASenhaPage from "./reset-password/page";
import NovaSenhaPage from "./reset-password/update/page";

interface Tela {
  rota: string;
  tela: () => ReactElement;
  /** O h1 que a tela mostra com a chave ligada. */
  titulo: string;
  /** O nome da tela na aba do navegador, quando não é o h1 (a entrada, issue #2463). */
  nomeDaAba?: string;
  /** O layout da rota, que dá o nome da aba do navegador. */
  aba: { generateMetadata?: () => Metadata; metadata?: Metadata };
}

function noCanal(Pagina: () => ReactElement) {
  return function TelaNoCanal() {
    return (
      <MolduraDoCanal>
        <Pagina />
      </MolduraDoCanal>
    );
  };
}

const TELAS: Tela[] = [
  { rota: "/login", tela: () => <LoginPage />, titulo: "Hospital Reuniões", nomeDaAba: "Entrar", aba: abaDoLogin },
  { rota: "/reset-password", tela: () => <EsqueciASenhaPage />, titulo: "Hospital Reuniões", nomeDaAba: "Esqueci minha senha", aba: abaDoEsqueci },
  { rota: "/reset-password/update", tela: () => <NovaSenhaPage />, titulo: "Hospital Reuniões", nomeDaAba: "Redefinir senha", aba: abaDaNovaSenha },
  { rota: "/aceite/[token]", tela: () => <AceitePage />, titulo: "Aceite da Ata", aba: abaDoAceite },
  { rota: "/manifestacao", tela: () => <ManifestacaoPage />, titulo: "Ouvidoria", aba: abaDaManifestacao },
  { rota: "/acompanhar", tela: () => <AcompanharPage />, titulo: "Acompanhar", nomeDaAba: "Acompanhar manifestação", aba: abaDoAcompanhar },
  { rota: "/a/[codigo]", tela: () => <AvaliacaoPage />, titulo: "Ouvidoria", aba: abaDaAvaliacao },
  { rota: "/notificar", tela: () => <NotificarPage />, titulo: "Notificar incidente", aba: abaDoNotificar },
  { rota: "/notificar/qr", tela: () => <NotificarQrPage />, titulo: "Notificar incidente", aba: abaDoNotificar },
  { rota: "/notificar/acompanhar", tela: () => <NotificarAcompanharPage />, titulo: "Acompanhar", nomeDaAba: "Acompanhar notificação", aba: abaDoNotificarAcompanhar },
  { rota: "/notificar/recebido/[token]", tela: () => <NotificacaoRecebidaPage />, titulo: "Notificação recebida", aba: abaDaNotificacaoRecebida },
  { rota: "/ouvidoria-setor", tela: () => <OuvidoriaSetorPage />, titulo: "Demanda da Ouvidoria", aba: abaDoSetor },
  { rota: "/ouvidoria-setor/[token]", tela: () => <PortalDoSetorPage />, titulo: "Demanda da Ouvidoria", aba: abaDoSetor },
  { rota: "/ouvidoria-setor/elogio/[token]", tela: () => <ElogioPage />, titulo: "Um elogio para a sua equipe", aba: abaDoElogio },
  { rota: "/ouvidoria-setor/nsp/[token]", tela: () => <NspPage />, titulo: "Manifestação para o NSP", aba: abaDoNsp },
  { rota: "/minhas-pendencias/[token]", tela: () => <MinhasPendenciasPage />, titulo: "Minhas pendências", aba: abaDasPendencias },
  { rota: "/conduta", tela: noCanal(CanalDeCondutaPage), titulo: "Canal de Conduta", aba: abaDoCanal },
  { rota: "/conduta/acompanhar", tela: noCanal(AcompanharRelatoPage), titulo: "Canal de Conduta", aba: abaDoCanal },
  { rota: "/conduta/protecao", tela: noCanal(ProtecaoPage), titulo: "Canal de Conduta", aba: abaDoCanal },
  { rota: "/conduta/departamento-pessoal", tela: noCanal(PortaDoDpPage), titulo: "Canal de Conduta", aba: abaDoCanal },
];

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      String(url).includes("/api/conduta/abertura")
        ? Promise.resolve(new Response(JSON.stringify({ aberto: true }), { status: 200 }))
        : new Promise(() => {}),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function desenhar(tela: Tela): Promise<HTMLElement> {
  const { container } = render(tela.tela());
  await act(async () => {
    await Promise.resolve();
  });
  return container;
}

describe("as telas públicas com a chave ligada", () => {
  it.each(TELAS)("$rota abre com a faixa de marca e o logotipo branco", async (tela) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    const container = await desenhar(tela);

    expect(container.querySelector("main[data-tela-publica] [data-faixa-de-marca]")).not.toBeNull();
    const logos = container.querySelectorAll('img[alt="Hospital São Matheus"]');
    expect(logos).toHaveLength(1);
    expect(logos[0].getAttribute("data-logo")).toBe("branco");
    expect(container.querySelectorAll("main")).toHaveLength(1);
    expect([...container.querySelectorAll("h1")].map((h) => h.textContent)).toEqual([tela.titulo]);
  });
});

function nomeDaAba(aba: Tela["aba"]): Metadata["title"] {
  return (aba.generateMetadata ? aba.generateMetadata() : aba.metadata)?.title;
}

describe("a aba do navegador das telas públicas", () => {
  it.each(TELAS)("$rota diz o nome da tela e o do hospital com a chave ligada", (tela) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");

    expect(nomeDaAba(tela.aba)).toBe(`${tela.nomeDaAba ?? tela.titulo} · Hospital São Matheus`);
  });

  it.each(TELAS.filter((t) => !t.rota.startsWith("/conduta")))(
    "$rota fica com o título de hoje com a chave desligada",
    (tela) => {
      vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");

      expect(nomeDaAba(tela.aba)).toBeUndefined();
    },
  );
});

describe("as telas públicas com a chave desligada", () => {
  it.each(TELAS)("$rota fica como hoje", async (tela) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    const container = await desenhar(tela);

    expect(container.querySelector("[data-tela-publica]")).toBeNull();
    expect(container.innerHTML).toMatchSnapshot();
  });
});

describe("a moldura do Canal de Conduta com a chave ligada", () => {
  let montagens = 0;

  function TelaQueConta() {
    useEffect(() => {
      montagens += 1;
    }, []);
    return <p>Uma tela do canal</p>;
  }

  function abrirComAAbertura(status: number) {
    let responder: () => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            responder = () => resolve(new Response(JSON.stringify({ aberto: status === 200 }), { status }));
          }),
      ),
    );
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "1");
    montagens = 0;
    const { container } = render(
      <MolduraDoCanal>
        <TelaQueConta />
      </MolduraDoCanal>,
    );
    return { container, responder: () => responder() };
  }

  it("a tela não monta de novo quando a abertura responde, e já abre com a faixa", async () => {
    const { container, responder } = abrirComAAbertura(200);

    expect(container.querySelector("[data-faixa-de-marca]")).not.toBeNull();
    expect([...container.querySelectorAll("h1")].map((h) => h.textContent)).toEqual(["Canal de Conduta"]);
    expect(container.querySelector("footer")).toBeNull();

    await act(async () => {
      responder();
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(montagens).toBe(1);
    expect(container.querySelector("[data-faixa-de-marca]")).not.toBeNull();
    expect(container.querySelector("footer")).not.toBeNull();
  });

  it("com o canal fechado não anuncia nada do canal, sem montar a tela de novo", async () => {
    const { container, responder } = abrirComAAbertura(404);

    await act(async () => {
      responder();
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(montagens).toBe(1);
    expect(container.textContent).toContain("Uma tela do canal");
    expect(container.querySelector("[data-faixa-de-marca]")).toBeNull();
    expect(container.querySelector('img[alt="Hospital São Matheus"]')).toBeNull();
    expect(container.querySelector("footer")).toBeNull();
  });
});
