"use client";

import { useParams } from "next/navigation";

import { FichaDoNotivisa } from "@/components/seguranca-do-paciente/FichaDoNotivisa";
import { TelaDoNucleo } from "@/components/seguranca-do-paciente/TelaDoNucleo";
import { ORIENTACAO_DA_FICHA_DO_NOTIVISA } from "@/lib/seguranca-do-paciente/notivisa";

/** A Ficha do Notivisa de um caso (issue #2535), com o link de volta à fila. */
export default function FichaDoNotivisaPage() {
  const params = useParams();
  return (
    <TelaDoNucleo
      titulo="Ficha do Notivisa"
      orientacao={ORIENTACAO_DA_FICHA_DO_NOTIVISA}
      recurso="triagem"
      voltar={{
        href: "/seguranca-do-paciente/notivisa",
        texto: "A notificar na Anvisa",
      }}
    >
      <FichaDoNotivisa id={params.id as string} />
    </TelaDoNucleo>
  );
}
