"use client";

// O kit das telas na vitrine (issue #2464, PRD #2342): os componentes que as
// telas #2405 a #2415 pedem, cada um feito uma vez e visto aqui antes de
// entrar numa tela. O estado (filtro escolhido, busca, folha aberta) mora no
// cliente; a página da vitrine é do servidor. Dados inventados.

import { useState, type ReactNode } from "react";
import { CalendarDays, CalendarPlus, ClipboardList, FileText, Clock, TriangleAlert } from "lucide-react";

import { AtalhoRapido } from "@/components/ui/AtalhoRapido";
import { Abas } from "@/components/ui/Abas";
import { BarraDeProgresso } from "@/components/ui/BarraDeProgresso";
import { Bloco } from "@/components/ui/Bloco";
import { Botao } from "@/components/ui/Botao";
import { Busca } from "@/components/ui/Busca";
import { CartaoDeNumero } from "@/components/ui/CartaoDeNumero";
import { FaixaDoTopo } from "@/components/ui/FaixaDoTopo";
import { FiltroEmPilula, type OpcaoDoFiltro } from "@/components/ui/FiltroEmPilula";
import { FolhaLateral } from "@/components/ui/FolhaLateral";
import { LinhaDoTempo } from "@/components/ui/LinhaDoTempo";
import { ListaDeLinhas } from "@/components/ui/ListaDeLinhas";
import { MenuDeMaisOpcoes } from "@/components/ui/MenuDeMaisOpcoes";
import { ParesDeDados } from "@/components/ui/ParesDeDados";

const LEGENDA = { font: "var(--texto-legenda)", color: "var(--cor-texto-secundario)" } as const;
const TITULO_DO_EXEMPLO = { font: "var(--texto-titulo-bloco)", color: "var(--cor-texto-titulo)" } as const;

const nada = () => {};

function Exemplo({ id, nome, explica, children }: { id: string; nome: string; explica: string; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} className="space-y-3">
      <h3 id={id} style={TITULO_DO_EXEMPLO}>
        {nome}
      </h3>
      <p style={LEGENDA}>{explica}</p>
      {children}
    </div>
  );
}

const ESTADOS: readonly OpcaoDoFiltro[] = [
  { valor: "programadas", texto: "Programadas" },
  { valor: "ata", texto: "Ata em andamento" },
  { valor: "assinadas", texto: "Assinadas e aprovadas" },
  { valor: "desmarcadas", texto: "Desmarcadas ou com erro" },
];

const PAPEIS: readonly OpcaoDoFiltro[] = [
  { valor: "todos", texto: "Todos os papéis" },
  { valor: "conduzo", texto: "Conduzo" },
  { valor: "participo", texto: "Participo" },
];

function FiltrosEBusca() {
  const [papel, setPapel] = useState("todos");
  const [estados, setEstados] = useState<string[]>([]);
  const [busca, setBusca] = useState("");
  return (
    <>
      <Exemplo
        id="kit-filtro"
        nome="FiltroEmPilula"
        explica={
          '"Rótulo: valor", 40 px e raio de 12 px. Escolha única fecha ao escolher; com várias, o menu fica aberto e "todos" limpa a escolha.'
        }
      >
        <div className="flex flex-wrap gap-2">
          <FiltroEmPilula rotulo="Papel" opcoes={PAPEIS} valor={papel} aoEscolher={setPapel} />
          <FiltroEmPilula
            rotulo="Estado"
            opcoes={ESTADOS}
            multiplo
            valores={estados}
            aoMudar={setEstados}
            todos="Todos os estados"
          />
        </div>
      </Exemplo>
      <Exemplo id="kit-busca" nome="Busca" explica="Uma só, no topo da lista e acima das abas. O campo tem nome para o leitor de tela.">
        <div style={{ maxWidth: "340px" }}>
          <Busca rotulo="Buscar por título, pauta ou Participante" valor={busca} aoMudar={setBusca} />
        </div>
      </Exemplo>
    </>
  );
}

function FolhaDeExemplo() {
  const [aberta, setAberta] = useState(false);
  return (
    <Exemplo
      id="kit-folha"
      nome="FolhaLateral"
      explica="O detalhe abre ao lado da lista. O foco entra no Fechar, Esc fecha e o foco volta a quem abriu."
    >
      <Botao variante="contorno" onClick={() => setAberta(true)}>
        Abrir a folha
      </Botao>
      <FolhaLateral
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        titulo="Reunião de qualidade do mês"
        sobre={<span style={LEGENDA}>Programada</span>}
        pe={
          <>
            <Botao variante="texto" onClick={() => setAberta(false)}>
              Cancelar
            </Botao>
            <Botao onClick={() => setAberta(false)}>Editar</Botao>
          </>
        }
      >
        <ParesDeDados
          pares={[
            { rotulo: "Quando", valor: "terça, 14:00" },
            { rotulo: "Facilitadora", valor: "Ana Souza" },
          ]}
        />
      </FolhaLateral>
    </Exemplo>
  );
}

/** A faixa azul de fundo, para os botões que só vão sobre ela. */
function SobreAFaixa({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex flex-wrap gap-2"
      style={{ padding: "var(--espaco-5)", borderRadius: "var(--raio)", background: "var(--degrade-marca)" }}
    >
      {children}
    </div>
  );
}

export function ExemploDoKit() {
  return (
    <div className="space-y-8">
      <FiltrosEBusca />

      <Exemplo
        id="kit-menu"
        nome="MenuDeMaisOpcoes"
        explica="O ⋮ com as outras ações da linha, na lista e na tabela. A destrutiva fica no fim, separada."
      >
        <MenuDeMaisOpcoes
          rotulo="Mais opções: Troca de curativo"
          itens={[
            { rotulo: "Abrir", href: "#kit-menu" },
            { rotulo: "Reatribuir", aoEscolher: nada },
            { rotulo: "Excluir", aoEscolher: nada, destrutivo: true },
          ]}
        />
      </Exemplo>

      <Exemplo
        id="kit-bloco"
        nome="Bloco"
        explica="Cartão branco com borda, título em caixa alta, ações à direita do título e o corpo embaixo."
      >
        <Bloco titulo="Minhas pendências" nivel={3} acoes={<Botao variante="texto">Ver todas</Botao>}>
          <p style={{ font: "var(--texto-corpo)", color: "var(--cor-texto)" }}>O corpo do bloco.</p>
        </Bloco>
      </Exemplo>

      <Exemplo
        id="kit-barra"
        nome="BarraDeProgresso"
        explica="Barra fina com o preenchimento na proporção. O número fica no texto ao lado."
      >
        <div className="grid max-w-md gap-3">
          <BarraDeProgresso rotulo="Itens feitos" valor={3} maximo={4} />
          <BarraDeProgresso rotulo="Perda no mês" valor={40} tom="critico" />
          <BarraDeProgresso rotulo="Meta de respostas" valor={92} tom="sucesso" />
        </div>
      </Exemplo>

      <Exemplo id="kit-tempo" nome="LinhaDoTempo" explica="Marcos em lista: feito cheio, o de agora na cor de ação, o que vem só com o contorno.">
        <LinhaDoTempo
          rotulo="Histórico do caso"
          marcos={[
            { titulo: "Notificação recebida", quando: "02/11, 08:14", estado: "feito" },
            { titulo: "Triagem", quando: "03/11, 10:00", estado: "agora" },
            { titulo: "Análise de causa", quando: "Até 12/11" },
          ]}
        />
      </Exemplo>

      <Exemplo id="kit-pares" nome="ParesDeDados" explica="Rótulo e valor em duas colunas; no celular, um embaixo do outro.">
        <ParesDeDados
          pares={[
            { rotulo: "Cargo", valor: "Coordenadora de enfermagem" },
            { rotulo: "Setor", valor: "Centro Cirúrgico" },
            { rotulo: "Último acesso", valor: "hoje, 09:12" },
          ]}
        />
      </Exemplo>

      <FolhaDeExemplo />

      <Exemplo id="kit-atalho" nome="AtalhoRapido" explica="Bloco de atalho com ícone e rótulo, clicável por inteiro.">
        <div className="grid max-w-md grid-cols-2 gap-2">
          <AtalhoRapido rotulo="Agendar Reunião" aoClicar={nada} icone={<CalendarPlus size={20} />} />
          <AtalhoRapido rotulo="Calendário" href="#kit-atalho" icone={<CalendarDays size={20} />} />
          <AtalhoRapido rotulo="Pendências" href="#kit-atalho" icone={<ClipboardList size={20} />} />
          <AtalhoRapido rotulo="POPs" href="#kit-atalho" icone={<FileText size={20} />} />
        </div>
      </Exemplo>

      <Exemplo
        id="kit-abas-link"
        nome="Abas de link"
        explica="As telas do módulo, cada uma com endereço próprio. A aberta tem aria-current; o contador fica vermelho quando há algo vencido. No celular a fileira rola dentro da caixa."
      >
        <Abas
          variante="link"
          rotulo="Telas do módulo"
          atual="notificacoes"
          abas={[
            { id: "painel", rotulo: "Painel", href: "#kit-abas-link" },
            { id: "notificacoes", rotulo: "Notificações", href: "#kit-abas-link", contador: 12 },
            { id: "triagem", rotulo: "Triagem", href: "#kit-abas-link", contador: 3, vencido: true },
            { id: "nucleo", rotulo: "Núcleo", href: "#kit-abas-link" },
          ]}
        />
      </Exemplo>

      <Exemplo
        id="kit-faixa"
        nome="FaixaDoTopo com sobre e duas ações"
        explica="A linha do módulo acima do título e até duas ações: a principal clara e a de apoio vidro."
      >
        <div className="overflow-hidden" style={{ borderRadius: "var(--raio)" }}>
          <FaixaDoTopo
            nivel={2}
            modulo="reunioes"
            sobre="Meu trabalho"
            titulo="Reuniões"
            situacao="3 Reuniões precisam de você; a mais antiga espera desde segunda."
            acao={<Botao variante="clara">Agendar Reunião</Botao>}
            acaoDeApoio={<Botao variante="vidro">Ver no Calendário</Botao>}
          />
        </div>
      </Exemplo>

      <Exemplo
        id="kit-cartoes"
        nome="CartaoDeNumero com link, destaque e tom"
        explica="O cartão que leva a uma tela é link por inteiro; o que escolhe a visão é botão. O destacado é o da visão aberta; o tom crítico pinta o número que passou de zero."
      >
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <CartaoDeNumero
            rotulo="Prazos vencidos"
            valor="03"
            tom="critico"
            aoClicar={nada}
            destaque
            icone={<TriangleAlert size={20} />}
          />
          <CartaoDeNumero rotulo="Vencem em até 48 horas" valor="05" aoClicar={nada} icone={<Clock size={20} />} />
          <CartaoDeNumero rotulo="Atas paradas" valor="2" href="#kit-cartoes" icone={<FileText size={20} />} />
        </div>
      </Exemplo>

      <Exemplo id="kit-botao" nome="Botao clara e vidro" explica="Só sobre a faixa azul: a principal branca com texto azul-escuro e a de apoio branca translúcida.">
        <SobreAFaixa>
          <Botao variante="clara">Marcar Reunião</Botao>
          <Botao variante="vidro">Importar Transcrição</Botao>
          <Botao variante="clara" desabilitado>
            Sem acesso
          </Botao>
        </SobreAFaixa>
      </Exemplo>

      <Exemplo
        id="kit-lista"
        nome="ListaDeLinhas com data, sem selo e menu"
        explica="A data só aparece no cartão do celular. A lista sem prazo não desenha o selo. O ⋮ vem do MenuDeMaisOpcoes."
      >
        <ListaDeLinhas
          rotulo="Definições de processo"
          semSelo
          itens={[
            {
              chave: "1",
              nivel: 0,
              situacao: "Sem prazo",
              titulo: "Conferência do carrinho de emergência",
              contexto: "Enfermagem · UTI",
              data: "13/11",
              acao: { rotulo: "Abrir", aoClicar: nada },
              menu: [
                { rotulo: "Ver a Ata de origem", href: "#kit-lista" },
                { rotulo: "Tirar da lista", aoEscolher: nada, destrutivo: true },
              ],
            },
            {
              chave: "2",
              nivel: 0,
              situacao: "Sem prazo",
              titulo: "Passagem de plantão com checklist",
              contexto: "Enfermagem · Emergência",
              data: "08/11",
              acao: { rotulo: "Abrir", aoClicar: nada },
              menu: [{ rotulo: "Ver a Ata de origem", href: "#kit-lista" }],
            },
          ]}
        />
      </Exemplo>
    </div>
  );
}
