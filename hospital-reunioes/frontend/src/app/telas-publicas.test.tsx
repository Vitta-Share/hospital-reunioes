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

import type { ReactElement } from "react";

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
}

const noCanal = (Pagina: () => ReactElement) => () => (
  <MolduraDoCanal>
    <Pagina />
  </MolduraDoCanal>
);

const TELAS: Tela[] = [
  { rota: "/login", tela: () => <LoginPage />, titulo: "Entrar" },
  { rota: "/reset-password", tela: () => <EsqueciASenhaPage />, titulo: "Esqueci minha senha" },
  { rota: "/reset-password/update", tela: () => <NovaSenhaPage />, titulo: "Redefinir senha" },
  { rota: "/aceite/[token]", tela: () => <AceitePage />, titulo: "Aceite da Ata" },
  { rota: "/manifestacao", tela: () => <ManifestacaoPage />, titulo: "Ouvidoria" },
  { rota: "/acompanhar", tela: () => <AcompanharPage />, titulo: "Acompanhar manifestação" },
  { rota: "/a/[codigo]", tela: () => <AvaliacaoPage />, titulo: "Ouvidoria" },
  { rota: "/notificar", tela: () => <NotificarPage />, titulo: "Notificar incidente" },
  { rota: "/notificar/qr", tela: () => <NotificarQrPage />, titulo: "Notificar incidente" },
  { rota: "/notificar/acompanhar", tela: () => <NotificarAcompanharPage />, titulo: "Acompanhar notificação" },
  { rota: "/notificar/recebido/[token]", tela: () => <NotificacaoRecebidaPage />, titulo: "Notificação recebida" },
  { rota: "/ouvidoria-setor", tela: () => <OuvidoriaSetorPage />, titulo: "Demanda da Ouvidoria" },
  { rota: "/ouvidoria-setor/[token]", tela: () => <PortalDoSetorPage />, titulo: "Demanda da Ouvidoria" },
  { rota: "/ouvidoria-setor/elogio/[token]", tela: () => <ElogioPage />, titulo: "Um elogio para a sua equipe" },
  { rota: "/ouvidoria-setor/nsp/[token]", tela: () => <NspPage />, titulo: "Manifestação para o NSP" },
  { rota: "/minhas-pendencias/[token]", tela: () => <MinhasPendenciasPage />, titulo: "Minhas pendências" },
  { rota: "/conduta", tela: noCanal(CanalDeCondutaPage), titulo: "Canal de Conduta" },
  { rota: "/conduta/acompanhar", tela: noCanal(AcompanharRelatoPage), titulo: "Acompanhar relato" },
  { rota: "/conduta/protecao", tela: noCanal(ProtecaoPage), titulo: "Como este canal protege você" },
  { rota: "/conduta/departamento-pessoal", tela: noCanal(PortaDoDpPage), titulo: "Departamento Pessoal" },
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
    expect(container.querySelector("nav")).toBeNull();
    expect([...container.querySelectorAll("h1")].map((h) => h.textContent)).toEqual([tela.titulo]);
  });
});

describe("as telas públicas com a chave desligada", () => {
  it.each(TELAS)("$rota fica como hoje", async (tela) => {
    vi.stubEnv("NEXT_PUBLIC_VISUAL_NOVO", "0");
    const container = await desenhar(tela);

    expect(container.querySelector("[data-tela-publica]")).toBeNull();
    expect(container.innerHTML).toMatchSnapshot();
  });
});
