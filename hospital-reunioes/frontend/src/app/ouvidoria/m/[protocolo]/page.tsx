"use client";

/**
 * A página do caso, endereçada pelo protocolo (issue #476, PRD #468, RN-53).
 *
 * O Dossiê era um modal sobre a fila: não tinha URL, então o botão do email de
 * cobrança não tinha para onde apontar, ninguém favoritava um caso e o voltar
 * do navegador não servia para nada. Agora cada manifestação tem endereço.
 *
 * O protocolo pode viver na URL porque ele já é público: vai no email do
 * manifestante e no do setor. Quem protege o caso é o perfil, não o segredo do
 * endereço, e é o backend quem decide (403 para quem está fora da Ouvidoria,
 * 404 para protocolo que não existe, log de acesso em toda leitura).
 *
 * Deslogado não cai aqui: o layout da área encaminha para o login levando este
 * endereço junto, e o login devolve a pessoa ao caso que ela tentou abrir
 * (issue #477).
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Dossie } from "@/components/ouvidoria/Dossie";
import { useVisualNovo } from "@/hooks/useVisualNovo";

const VOLTA = { href: "/ouvidoria", texto: "Painel da Ouvidoria" };
// No visual novo, a Fila mora em /ouvidoria (issue #2408).
const VOLTA_A_FILA = { href: "/ouvidoria", texto: "Voltar à fila" };

export default function PaginaDoCaso() {
  const params = useParams<{ protocolo: string }>();
  const bruto = params?.protocolo;
  // O parâmetro entra cru, como nas outras rotas dinâmicas do app. Decodificar
  // aqui seria decodificar duas vezes (o Next já entrega o segmento decodado) e,
  // pior, `decodeURIComponent` estoura URIError diante de um `%` solto: um link
  // de email truncado (`/ouvidoria/m/2026-0007%`) derrubaria o render inteiro,
  // e o app não tem tela de erro para aparar a queda. Protocolo que não é
  // protocolo tem que virar "não encontrada", não tela quebrada.
  const protocolo = Array.isArray(bruto) ? bruto[0] : (bruto ?? "");
  const visualNovo = useVisualNovo();

  const [token, setToken] = useState<string | null>(null);
  // A sessão só chega depois de uma ida ao Supabase. Sem esta espera, o Dossiê
  // montaria sem token, veria "sem sessão" e a página piscaria um erro que não
  // é verdade.
  const [sessaoResolvida, setSessaoResolvida] = useState(false);

  useEffect(() => {
    async function init() {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      setToken(session?.access_token ?? null);
      setSessaoResolvida(true);
    }
    init();
  }, []);

  // No visual novo a volta mora na faixa do cabeçalho do caso (issue #2408),
  // que ocupa a largura da tela; o Dossiê a desenha.
  if (visualNovo) {
    return sessaoResolvida ? <Dossie protocolo={protocolo} token={token} voltar={VOLTA_A_FILA} /> : null;
  }

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <Link
        href={VOLTA.href}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        {VOLTA.texto}
      </Link>

      {sessaoResolvida && <Dossie protocolo={protocolo} token={token} />}
    </div>
  );
}
