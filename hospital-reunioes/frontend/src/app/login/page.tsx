"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { login } from "@/app/actions/auth";
import { Mail, Lock, AlertTriangle, Eye, EyeOff, MessageSquare, Scale, Search, TriangleAlert } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CascaPublica } from "@/components/publico/CascaPublica";
import { CLASSE_DO_LINK_DO_PE, CartaoDePasso } from "@/components/publico/CartaoDePasso";
import { PortasPublicas, type PortaPublica } from "@/components/publico/PortasPublicas";
import { useCanalDeCondutaAberto } from "@/hooks/useCanalDeCondutaAberto";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { PARAM_DESTINO, caminhoInternoOuNulo } from "@/lib/login/destino";

/**
 * O destino original de quem chegou aqui por um link estando deslogado
 * (issue #477, RN-54). Ele viaja até o server action por este campo escondido,
 * que é o único canal que a action enxerga.
 *
 * É um componente à parte, e minúsculo, porque o `useSearchParams` obriga quem
 * o chama a ficar sob limite de Suspense, e o limite é o pedaço da tela cujo
 * conteúdo pode ser trocado pelo `fallback` na renderização antecipada. Deixar
 * a tela inteira sob ele seria apostar a porta de entrada do sistema numa
 * garantia que o Next não dá por escrito: hoje o `/login` sai estático com o
 * formulário no HTML das duas formas (medido no build), mas o dia em que sair
 * a casca vazia seria o dia em que ninguém entra no sistema sem script. Com o
 * limite em volta de um input escondido, não há o que a casca possa apagar.
 *
 * É também o padrão da casa: `app/manifestacao/page.tsx` mantém logo, título e
 * texto FORA do limite e embrulha só o que depende da query string.
 */
function CampoDeDestino() {
  const destino = caminhoInternoOuNulo(useSearchParams().get(PARAM_DESTINO));
  if (!destino) return null;
  return <input type="hidden" name={PARAM_DESTINO} value={destino} />;
}

const ROTULO_DAS_PORTAS = "Não trabalha no hospital?";

/** As quatro portas de quem chega sem login; o Canal de Conduta só com o canal aberto. */
function PortasDeQuemNaoTrabalhaNoHospital() {
  const canalAberto = useCanalDeCondutaAberto();
  const portas: PortaPublica[] = [
    { href: "/manifestacao", titulo: "Falar com a Ouvidoria", icone: <MessageSquare size={20} strokeWidth={1.75} /> },
    { href: "/notificar", titulo: "Notificar um incidente", icone: <TriangleAlert size={20} strokeWidth={1.75} /> },
    { href: "/acompanhar", titulo: "Acompanhar um protocolo", icone: <Search size={20} strokeWidth={1.75} /> },
  ];
  if (canalAberto) {
    portas.push({ href: "/conduta", titulo: "Canal de Conduta", icone: <Scale size={20} strokeWidth={1.75} /> });
  }
  return (
    <section
      data-cartao-publico
      className="flex min-w-0 flex-col gap-[14px] rounded-[var(--raio)] border-[length:var(--espessura-borda)] border-solid border-[color:var(--cor-borda-sutil)] bg-[var(--cor-superficie)] p-[var(--espaco-5)] max-sm:px-[var(--espaco-4)] max-sm:py-[18px]"
    >
      <h2 className="[font:var(--texto-titulo-bloco)] uppercase tracking-[var(--entreletra-caixa-alta)] text-[color:var(--cor-texto-titulo)]">
        {ROTULO_DAS_PORTAS}
      </h2>
      <PortasPublicas rotulo={ROTULO_DAS_PORTAS} portas={portas} />
    </section>
  );
}

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const visualNovo = useVisualNovo();

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    setError(null);
    const result = await login(formData);
    if (result?.error) {
      setError(result.error);
      setLoading(false);
    }
  }

  // A entrada da plataforma no visual novo (issues #2404 e #2463, `T.login`
  // do protótipo): a faixa "Hospital Reuniões", o cartão "Entre no app" com o
  // Mostrar ao lado da senha, Esqueci à esquerda e Entrar à direita, e as
  // portas de quem não trabalha no hospital.
  if (visualNovo) {
    return (
      <CascaPublica
        classeDeHoje=""
        titulo="Hospital Reuniões"
        proposito="Crescer juntos."
        apoio="Reuniões, Pendências, POPs e a Ouvidoria do Hospital São Matheus num lugar só."
        classeDoConteudo="flex min-w-0 flex-col gap-[14px]"
      >
        <form action={handleSubmit} className="min-w-0">
          <CartaoDePasso
            titulo="Entre no app"
            texto="Use o e-mail e a senha do hospital."
            voltar={
              <a href="/reset-password" className={CLASSE_DO_LINK_DO_PE}>
                Esqueci minha senha
              </a>
            }
            principal={
              <Botao type="submit" carregando={loading}>
                {loading ? "Entrando" : "Entrar"}
              </Botao>
            }
          >
            <Suspense fallback={null}>
              <CampoDeDestino />
            </Suspense>
            <Campo
              rotulo="E-mail"
              id="email"
              name="email"
              type="email"
              placeholder="nome@saomatheus.com.br"
              required
              autoComplete="username"
            />
            <Campo
              rotulo="Senha"
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              aoLado={
                <Botao
                  variante="contorno"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Esconder a senha" : "Mostrar a senha"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="shrink-0"
                >
                  {showPassword ? <EyeOff aria-hidden size={16} /> : <Eye aria-hidden size={16} />}
                  {showPassword ? "Esconder" : "Mostrar"}
                </Botao>
              }
            />
            {error && (
              <Aviso estado="critico" titulo="Não deu para entrar">
                {error}
              </Aviso>
            )}
          </CartaoDePasso>
        </form>
        <PortasDeQuemNaoTrabalhaNoHospital />
      </CascaPublica>
    );
  }

  return (
    <main className="min-h-screen flex bg-bg">
      {/* Left decorative panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-surface relative overflow-hidden items-center justify-center border-r border-border">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-72 h-72 rounded-full border border-white/30" />
          <div className="absolute bottom-32 right-16 w-48 h-48 rounded-full border border-white/20" />
          <div className="absolute top-1/2 left-1/3 w-96 h-96 rounded-full border border-white/10" />
        </div>
        <div className="relative text-center text-white space-y-6 p-12 animate-fade-in-up">
          <div className="flex items-center justify-center mx-auto mb-8 p-10 bg-white/50 backdrop-blur-sm rounded-3xl shadow-sm border border-white/20">
            <Logo variant="default" size="lg" />
          </div>
          <p className="text-text-secondary max-w-sm mx-auto leading-relaxed text-lg font-medium">
            A plataforma de gestão do Hospital São Matheus: reuniões, POPs e
            Ouvidoria.
          </p>
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md animate-fade-in-up">
          {/* Mobile logo */}
          <div className="text-center mb-8 lg:hidden">
            <div className="flex items-center justify-center mx-auto mb-6">
              <Logo variant="default" size="sm" />
            </div>
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-bold text-text">Bem-vindo de volta</h1>
            <p className="text-text-secondary text-sm mt-1">
              Acesse a plataforma de gestão do hospital
            </p>
          </div>

          <form action={handleSubmit} className="space-y-4">
            <Suspense fallback={null}>
              <CampoDeDestino />
            </Suspense>

            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary/50" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="seu@email.com"
                  required
                  autoComplete="email"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-surface text-text placeholder:text-text-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary/50" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full pl-10 pr-11 py-3 rounded-xl border border-border bg-surface text-text placeholder:text-text-secondary/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-secondary/50 hover:text-text-secondary transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="mt-1.5 text-right">
                <a
                  href="/reset-password"
                  className="text-sm text-primary hover:underline"
                >
                  Esqueci minha senha
                </a>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-error/10 border border-error/20 text-error text-sm">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-primary to-primary-dark text-white rounded-xl font-medium hover:shadow-premium-strong hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:translate-y-0 cursor-pointer"
            >
              {loading ? "Entrando..." : "Entrar"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
