"use client";

/**
 * A trilha de notificação do QR (issue #2530, PRD #2475): os botões do dia a
 * dia e, no botão escolhido, só as perguntas dele, com as opções do Notivisa e
 * "Não sei". A opção que abre sublista mostra a sublista logo abaixo. E o
 * Paciente da notificação, no campo próprio, fora do relato.
 */

import { OpcoesGrandes } from "@/components/publico/OpcoesGrandes";
import { Aviso } from "@/components/ui/Aviso";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import type { OpcaoDaTrilha, PerguntaDaTrilha, Respostas, Trilha } from "@/lib/seguranca-do-paciente/trilha";

const ROTULO_DOS_BOTOES = "O que mais parece com o que aconteceu?";

function Pergunta({
  pergunta,
  naoSei,
  caminho,
  aoResponder,
}: {
  pergunta: PerguntaDaTrilha;
  naoSei: string;
  caminho: string[];
  aoResponder: (caminho: string[]) => void;
}) {
  // Um grupo por nível do caminho: a pergunta e, se a opção escolhida abre
  // sublista, a sublista dela, e assim por diante.
  const niveis: { opcoes: OpcaoDaTrilha[]; rotulo: string }[] = [
    { opcoes: pergunta.opcoes, rotulo: pergunta.obrigatoria ? pergunta.pergunta : `${pergunta.pergunta} (opcional)` },
  ];
  for (const [i, texto] of caminho.entries()) {
    const escolhida = niveis[i]?.opcoes.find((o) => o.texto === texto);
    if (!escolhida || escolhida.sublista.length === 0) break;
    niveis.push({ opcoes: escolhida.sublista, rotulo: `Detalhe de: ${escolhida.texto}` });
  }
  return (
    <>
      {niveis.map((nivel, i) => {
        const opcoes = nivel.opcoes.map((o) => ({ valor: o.texto, titulo: o.texto }));
        if (i === 0) opcoes.push({ valor: naoSei, titulo: naoSei });
        return (
          <OpcoesGrandes<string>
            key={nivel.rotulo}
            rotulo={nivel.rotulo}
            opcoes={opcoes}
            escolhida={caminho[i] ?? null}
            aoEscolher={(valor) => aoResponder([...caminho.slice(0, i), valor])}
          />
        );
      })}
    </>
  );
}

export function TrilhaDoNotivisa({
  trilha,
  falhou,
  aoTentarDeNovo,
  botao,
  respostas,
  aoEscolherBotao,
  aoResponder,
}: {
  trilha: Trilha | null;
  falhou: boolean;
  aoTentarDeNovo: () => void;
  botao: string | null;
  respostas: Respostas;
  aoEscolherBotao: (chave: string) => void;
  aoResponder: (pergunta: string, caminho: string[]) => void;
}) {
  if (falhou) {
    return (
      <Aviso estado="critico" titulo="Sem a lista do que aconteceu">
        Não foi possível carregar os botões. Verifique sua conexão e tente de novo.{" "}
        <Botao variante="texto" tamanho="linha" onClick={aoTentarDeNovo}>
          Carregar de novo
        </Botao>
      </Aviso>
    );
  }
  if (!trilha) return <p className="[font:var(--texto-legenda)]">Carregando...</p>;
  const escolhido = trilha.botoes.find((b) => b.chave === botao) ?? null;
  return (
    <>
      <OpcoesGrandes<string>
        rotulo={ROTULO_DOS_BOTOES}
        opcoes={trilha.botoes.map((b) => ({
          valor: b.chave,
          titulo: b.rotulo,
          explicacao: b.destino ? `Vai também para a ${b.destino}` : undefined,
        }))}
        escolhida={botao}
        aoEscolher={aoEscolherBotao}
      />
      {escolhido?.perguntas.map((p) => (
        <Pergunta
          key={`${escolhido.chave}-${p.pergunta}`}
          pergunta={p}
          naoSei={trilha.nao_sei}
          caminho={respostas[p.pergunta] ?? []}
          aoResponder={(caminho) => aoResponder(p.pergunta, caminho)}
        />
      ))}
    </>
  );
}

export function PacienteDaTrilha({
  envolveu,
  nome,
  leito,
  atendimento,
  aoMudar,
}: {
  envolveu: boolean | null;
  nome: string;
  leito: string;
  atendimento: string;
  aoMudar: (campo: "envolveuPaciente" | "pacienteNome" | "pacienteLeito" | "pacienteAtendimento", valor: string | boolean) => void;
}) {
  return (
    <>
      <OpcoesGrandes<"sim" | "nao">
        rotulo="O incidente envolveu um paciente?"
        opcoes={[
          { valor: "sim", titulo: "Sim" },
          { valor: "nao", titulo: "Não" },
        ]}
        escolhida={envolveu === null ? null : envolveu ? "sim" : "nao"}
        aoEscolher={(valor) => aoMudar("envolveuPaciente", valor === "sim")}
      />
      {envolveu && (
        <>
          <p className="[font:var(--texto-legenda)] text-[color:var(--cor-texto-secundario)]">
            Preencha pelo menos um: o nome, o leito ou o atendimento. Só a Presidência do Núcleo e quem investiga veem.
          </p>
          <Campo
            rotulo="Nome do paciente"
            id="nsp-paciente-nome"
            maxLength={200}
            value={nome}
            onChange={(e) => aoMudar("pacienteNome", e.target.value)}
          />
          <Campo
            rotulo="Leito"
            id="nsp-paciente-leito"
            maxLength={60}
            value={leito}
            onChange={(e) => aoMudar("pacienteLeito", e.target.value)}
          />
          <Campo
            rotulo="Atendimento"
            id="nsp-paciente-atendimento"
            maxLength={60}
            value={atendimento}
            onChange={(e) => aoMudar("pacienteAtendimento", e.target.value)}
          />
        </>
      )}
    </>
  );
}
