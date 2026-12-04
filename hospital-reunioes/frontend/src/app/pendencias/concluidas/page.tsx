"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";

import { ConcluidasDoModulo } from "@/components/pendencias/modulo/ConcluidasDoModulo";
import { useVisualNovo } from "@/hooks/useVisualNovo";

/**
 * A aba Concluídas de Pendências (issue #2406). Só existe com a chave do
 * visual novo; sem ela, quem chega aqui volta para a Lista de hoje.
 */
export default function ConcluidasPage() {
  const visualNovo = useVisualNovo();
  const router = useRouter();

  useEffect(() => {
    if (!visualNovo) router.replace("/pendencias");
  }, [visualNovo, router]);

  if (!visualNovo) return null;
  return (
    <Suspense fallback={null}>
      <ConcluidasDoModulo />
    </Suspense>
  );
}
