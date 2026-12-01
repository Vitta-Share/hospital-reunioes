// O miolo das seções Botão e Campo da vitrine (issue #2391, PRD #2342, ADR
// 0118), como o `componentes.html` do pacote do diretor mostra: cada variante
// do botão nos seis estados, as três alturas e o campo nos seus estados. O
// ponteiro em cima, o foco e o pressionado aparecem parados (`mostrarEstado`),
// para ver todos lado a lado; os botões e campos continuam de verdade.

import type { ReactNode } from "react";
import { Botao, type BotaoProps, type VarianteDoBotao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";

const LEGENDA = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" } as const;
const TITULO_DO_GRUPO = { font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" } as const;

function Demo({ legenda, children }: { legenda: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-[var(--espaco-2)]">
      {children}
      <span style={LEGENDA}>{legenda}</span>
    </div>
  );
}

function Grupo({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} className="space-y-3">
      <h3 id={id} style={TITULO_DO_GRUPO}>
        {titulo}
      </h3>
      <div className="flex flex-wrap items-start gap-[var(--espaco-6)]">{children}</div>
    </div>
  );
}

interface Variante {
  variante: VarianteDoBotao;
  titulo: string;
  rotulo: string;
  andamento: string;
}

const VARIANTES: readonly Variante[] = [
  { variante: "cheio", titulo: "Cheio", rotulo: "Fechar caso", andamento: "Fechando…" },
  { variante: "contorno", titulo: "Contorno", rotulo: "Encaminhar", andamento: "Encaminhando…" },
  { variante: "texto", titulo: "Texto", rotulo: "Pedir prazo", andamento: "Pedindo…" },
  { variante: "destrutivo", titulo: "Destrutivo", rotulo: "Excluir ata", andamento: "Excluindo…" },
];

const ESTADOS_DO_BOTAO: readonly { legenda: string; props: Partial<BotaoProps> }[] = [
  { legenda: "Padrão", props: {} },
  { legenda: "Ponteiro em cima", props: { mostrarEstado: "hover" } },
  { legenda: "Foco", props: { mostrarEstado: "foco" } },
  { legenda: "Pressionado", props: { mostrarEstado: "pressionado" } },
  { legenda: "Desabilitado", props: { desabilitado: true } },
  { legenda: "Carregando", props: { carregando: true } },
];

export function DemonstracaoDoBotao() {
  return (
    <>
      <p style={LEGENDA}>
        Um principal por tela. Carregando mantém a cor da variante; só o desabilitado fica cinza.
      </p>
      {VARIANTES.map(({ variante, titulo, rotulo, andamento }) => (
        <Grupo key={variante} id={`vitrine-botao-${variante}`} titulo={titulo}>
          {ESTADOS_DO_BOTAO.map(({ legenda, props }) => (
            <Demo key={legenda} legenda={legenda}>
              <Botao variante={variante} {...props}>
                {props.carregando ? andamento : rotulo}
              </Botao>
            </Demo>
          ))}
        </Grupo>
      ))}
      <Grupo id="vitrine-botao-tamanhos" titulo="Tamanhos">
        <Demo legenda="32 px, na linha da lista">
          <Botao variante="contorno" tamanho="linha">
            Resolver
          </Botao>
        </Demo>
        <Demo legenda="40 px, padrão">
          <Botao>Fechar caso</Botao>
        </Demo>
        <Demo legenda="48 px, celular">
          <Botao tamanho="celular">Fechar caso</Botao>
        </Demo>
      </Grupo>
    </>
  );
}

export function DemonstracaoDoCampo() {
  return (
    <>
      <p style={LEGENDA}>
        Rótulo fixo acima. O exemplo fica na linha de ajuda quando o campo é um número de
        identificação, para não parecer valor digitado.
      </p>
      <div className="grid gap-[var(--espaco-5)] [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <Campo rotulo="Número da guia" ajuda="Seis algarismos, como 204518." inputMode="numeric" autoComplete="off" />
        <Campo rotulo="Setor" defaultValue="Faturamento" mostrarEstado="hover" ajuda="Ponteiro em cima." />
        <Campo rotulo="E-mail do hospital" type="email" defaultValue="felipe@" mostrarEstado="foco" ajuda="Foco." />
        <Campo rotulo="Matrícula" estado="invalido" defaultValue="20A4" ajuda="Use só algarismos." />
        <Campo rotulo="Número da conta" estado="confirmado" defaultValue="204518" ajuda="Conta localizada." />
        <Campo rotulo="Aberto por" estado="leitura" defaultValue="Rosa Silva" ajuda="Somente leitura." />
        <Campo rotulo="Centro de custo" estado="desabilitado" defaultValue="Indisponível" ajuda="Desabilitado." />
      </div>
    </>
  );
}
