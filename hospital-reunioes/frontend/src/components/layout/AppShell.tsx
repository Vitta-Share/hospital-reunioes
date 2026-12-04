"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { Header } from "@/components/layout/Header";
import { MobileDrawer } from "@/components/layout/MobileDrawer";
import { BottomNav } from "@/components/layout/BottomNav";
import { Footer } from "@/components/layout/Footer";
import { useNovidadesOuvidoria } from "@/hooks/useNovidadesOuvidoria";
import { useContadoresDoMenu } from "@/hooks/useContadoresDoMenu";
import { useVisualNovo } from "@/hooks/useVisualNovo";
import { AssistenteDoApp, abrirAssistenteDoApp } from "@/components/assistente-do-app/AssistenteDoApp";

interface AppShellProps {
  userName: string;
  userEmail?: string;
  variant?: "default" | "admin" | "secretaria";
  children: React.ReactNode;
}

export function AppShell({
  userName,
  userEmail,
  variant = "default",
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const visualNovo = useVisualNovo();
  // O contador de novidades da Ouvidoria (issue #487, RN-69). Buscado UMA vez
  // aqui e distribuído: o menu lateral, a gaveta e a barra do celular mostram
  // o mesmo número, e cada um perguntando por conta seriam três idas ao
  // servidor por navegação pela mesma resposta.
  const novidadesOuvidoria = useNovidadesOuvidoria();
  // Os contadores do menu do visual novo (issue #2462), pela mesma regra:
  // uma ida por navegação para o menu, a gaveta e o título da aba.
  const contadores = useContadoresDoMenu(visualNovo);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const closeDrawer = () => setDrawerOpen(false);
  const openDrawer = () => setDrawerOpen(true);

  // Com a chave do visual novo o Super admin tem um menu só (issue #2462): a
  // Administração é uma seção do menu, e o AdminSidebar fica para o menu de
  // hoje.
  const doAdmin = variant === "admin" && !visualNovo;

  const sidebarDesktop = doAdmin ? (
    <AdminSidebar variant="desktop" />
  ) : (
    <Sidebar variant="desktop" novidadesOuvidoria={novidadesOuvidoria} contadores={contadores} />
  );

  const sidebarDrawer = doAdmin ? (
    <AdminSidebar variant="drawer" onNavigate={closeDrawer} />
  ) : (
    <Sidebar
      variant="drawer"
      onNavigate={closeDrawer}
      novidadesOuvidoria={novidadesOuvidoria}
      contadores={contadores}
      onAbrirAssistente={abrirAssistenteDoApp}
    />
  );

  return (
    <div className="flex min-h-screen bg-bg">
      {sidebarDesktop}
      <MobileDrawer open={drawerOpen} onClose={closeDrawer}>
        {sidebarDrawer}
      </MobileDrawer>

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          nome={userName}
          email={userEmail}
          onMenuClick={openDrawer}
          contadores={contadores}
        />
        <main className="flex-1 p-4 md:p-8 overflow-auto pb-[88px] md:pb-8">
          {children}
          {/* Com o visual novo, a versão mora no rodapé do menu (issue #2462). */}
          {!visualNovo && <Footer />}
        </main>
        {/* O "Menu" da barra do visual novo abre a gaveta (issue #2403). */}
        <BottomNav
          novidadesOuvidoria={novidadesOuvidoria}
          onAbrirMenu={openDrawer}
        />
      </div>
      {/* O robô do Assistente do app, em toda área logada (issue #2267). */}
      <AssistenteDoApp />
    </div>
  );
}
