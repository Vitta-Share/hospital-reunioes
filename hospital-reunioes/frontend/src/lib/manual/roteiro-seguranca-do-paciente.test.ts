/**
 * O roteiro dos prints da página de Segurança do Paciente e o seed dele
 * (issue #1780, PRD #1764).
 *
 * O roteiro (`scripts/manual/seguranca-do-paciente/roteiro.sh`) semeia a
 * Presidência de exemplo, responde no lugar do backend em toda rota do módulo
 * com a tabela do `respostas.py` e fotografa a tela pelo playwright-cli. Assim
 * nenhum e-mail sai, nenhum envelope vai para assinatura e nenhuma ata chega à
 * IA. Rodar o roteiro de verdade pede o app no ar, o que o CI não tem; aqui se
 * prova o contrato dele: refaz todas as imagens que a página cita, recusa o
 * que não é o app local, a tabela cobre o que cada print abre, e o seed e as
 * respostas só têm gente e endereço de exemplo.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { carregarPaginasDoManual } from "./carregar";
import { imagensCitadas } from "./paginas";

const PASTA = join(process.cwd(), "scripts", "manual", "seguranca-do-paciente");
const ROTEIRO = join(PASTA, "roteiro.sh");
const SEED_CRU = readFileSync(join(PASTA, "seed.json"), "utf8");
const SEED = JSON.parse(SEED_CRU);

/** Os PNGs que o roteiro grava: o último argumento de cada `print`, `print_tela`, `print_ficha` e afins. */
function imagensDoRoteiro(texto: string): string[] {
  return Array.from(texto.matchAll(/^\s*print(?:_\w+)?\s.*"([^"/]+\.png)"\s*$/gm), (m) => m[1]);
}

function rodar(...args: string[]): string {
  const rodada = spawnSync("python3", [join(PASTA, "respostas.py"), ...args], { encoding: "utf8" });
  if (rodada.status !== 0) throw new Error(rodada.stderr);
  return rodada.stdout;
}

/** A tabela que o roteiro serve no lugar do backend: a rota (depois de `/api/`) e o corpo. */
const tabela = (): Record<string, unknown> => JSON.parse(rodar());
/**
 * Os textos que o roteiro digita escritos direto no script, fora do seed e do
 * `respostas.py`: o argumento de `.fill(` ou de `pw fill` que não começa por
 * `$(seed ` nem por `$(roteiro `. Expressão sem aspas (uma data calculada) não conta.
 */
function textosEscritosNoRoteiro(texto: string): string[] {
  const doSeed = String.raw`\$\((?:seed|roteiro) `;
  const padroes = [new RegExp(String.raw`\.fill\(\s*['"](?!${doSeed}).*`, "g"), new RegExp(String.raw`^\s*pw fill \S+ "(?!${doSeed}).*`, "gm")];
  return padroes.flatMap((p) => Array.from(texto.matchAll(p), (m) => m[0].trim()));
}

/** O que o roteiro lê para clicar: o dia da composição, o título da reunião do dia e os casos que abre. */
const doRoteiro = (): {
  composicao: string;
  reuniao_do_dia: string;
  caso_da_triagem: string;
  caso_encaminhado: string;
  caso_classificado: string;
  responsavel_tecnico: string;
  caso_da_queda: string;
  encaminhamento_externo: string;
} => JSON.parse(rodar("--roteiro"));

/** Todo texto de um valor JSON, folha por folha. */
function folhas(valor: unknown): string[] {
  if (typeof valor === "string") return [valor];
  if (valor && typeof valor === "object") return Object.values(valor).flatMap(folhas);
  return [];
}

const NUMERO_LONGO = /\d[\d .()-]{7,}\d/;
const EMAIL = /[\w.+-]+@[\w.-]+/g;
const ENDERECO = /https?:\/\/[^\s"']+/gi;
/** Gente de verdade do hospital e do Núcleo: o nome não pode ir para um print do repositório público. */
const NOMES_REAIS = ["pedro rezende", "pedro rib", "lucas sampaio", "hospitalsaomatheus", "são matheus", "sao matheus"];

/** E-mails, telefones, endereços e nomes que não são de exemplo, num texto. Compara em casefold. */
function dadoReal(texto: string): string[] {
  const dobrado = texto.toLocaleLowerCase("pt-BR");
  const emails = (dobrado.match(EMAIL) ?? []).filter((e) => !e.endsWith("@exemplo.local"));
  const enderecos = (dobrado.match(ENDERECO) ?? []).filter((u) => !/^https:\/\/[\w.-]*exemplo\.local(\/|$)/.test(u));
  // Data e hora (2026-11-12, 2026-11-12T12:00:00-03:00) são do calendário, não de gente.
  // O protocolo (NSP-2026-0042) é do aplicativo, como a data (#2003).
  const semDatas = texto
    .replace(/\b\d{4}-\d{2}-\d{2}(?:T[\d:.]+(?:Z|[+-]\d{2}:\d{2})?)?\b/g, "")
    .replace(/\bNSP-\d{4}-\d{4}\b/g, "");
  const numeros = NUMERO_LONGO.test(semDatas) ? [texto] : [];
  const nomes = NOMES_REAIS.filter((nome) => dobrado.includes(nome));
  return [...emails, ...enderecos, ...numeros, ...nomes];
}

describe("o roteiro dos prints da página de Segurança do Paciente", () => {
  it("refaz todas as imagens que a página cita, e só elas", () => {
    const pagina = carregarPaginasDoManual().find((p) => p.modulo === "seguranca-do-paciente")!;
    const citadas = imagensCitadas(pagina.corpo);
    const doScript = imagensDoRoteiro(readFileSync(ROTEIRO, "utf8"));

    expect(citadas.length).toBeGreaterThan(0);
    expect([...doScript].sort()).toEqual([...citadas].sort());
  });

  it("antes do primeiro print, confere que o submenu já chama o item de Visão geral (#1949)", () => {
    const texto = readFileSync(ROTEIRO, "utf8");
    const primeiroPrint = texto.search(/^\s*print(?:_\w+)?\s.*"[^"/]+\.png"\s*$/m);
    expect(primeiroPrint).toBeGreaterThan(0);
    // O app local atrasado ainda diz Início: o roteiro para em vez de fotografar o menu antigo.
    expect(texto.slice(0, primeiroPrint)).toMatch(
      /^\s*pw run-code .*getByRole\('navigation'\)\.getByRole\('link', \{ name: 'Visão geral', exact: true \}\)\.waitFor\(/m,
    );
  });

  it("recusa rodar contra um endereço que não é o app local", () => {
    const rodada = spawnSync("bash", [ROTEIRO], {
      env: { ...process.env, BASE: "https://app.hospitalsaomatheus.cloud", PATH: "/usr/bin:/bin" },
      encoding: "utf8",
    });

    expect(rodada.status).toBe(1);
    expect(rodada.stderr).toContain("não é o app local");
    expect(rodada.stdout).not.toContain("pronta");
  });

  it("serve a tabela no lugar do backend, recusa o que grava e não deixa pedido do módulo seguir para ele", () => {
    const texto = readFileSync(ROTEIRO, "utf8");
    expect(texto).toMatch(/page\.route\(/);
    expect(texto).toMatch(/method\(\) !== 'GET'[\s\S]{0,80}status: 403/);
    // O POST só ganha resposta quando a tabela tem a dele (#2003): o envio e a consulta de exemplo.
    expect(texto).toMatch(/'POST ' \+ chave/);
    // Fora da tabela e fora do GET, a resposta é do próprio roteiro, nunca do backend.
    expect(texto).not.toMatch(/route\.(continue|fallback)\(/);
  });
});

describe("a tabela de respostas do módulo", () => {
  const T = tabela();
  const R = doRoteiro();

  it("responde cada tela que o roteiro abre", () => {
    for (const rota of [
      "nsp/membros",
      "nsp/membros/pessoas",
      "participantes/setores",
      `nsp/membros?data=${R.composicao}`,
      "nsp/documentos",
      "nsp/assinaturas-dos-documentos",
      "nsp/capacitacoes",
      "nsp/agenda",
      "nsp/reunioes",
      // A notificação, a triagem e os prazos (#2003).
      "participantes/me",
      "nsp/inicio",
      "nsp/acao-de-hoje",
      "nsp/publico/setores",
      "nsp/notificacoes",
      `nsp/notificacoes/${R.caso_classificado}`,
      "nsp/triagem",
      `nsp/triagem/${R.caso_da_triagem}`,
      `nsp/triagem/${R.caso_encaminhado}`,
      "nsp/configuracao",
      "nsp/configuracao/prazos",
      "nsp/configuracao/cortes-de-frequencia",
      "nsp/configuracao/concordancia",
      "nsp/recalibracao",
      "POST nsp/publico/notificacoes",
      "POST nsp/publico/acompanhamento",
      // O fluxo do Notivisa (#2539): a trilha, o mesmo incidente, a designação,
      // a Ficha, a investigação com a revisão e o ok da notificação externa.
      "nsp/publico/trilha",
      `nsp/notificacoes/${R.caso_da_queda}`,
      `nsp/notificacoes/${R.caso_da_queda}/parecidas`,
      `nsp/designacao/${R.caso_classificado}`,
      `nsp/designacao/${R.caso_da_queda}`,
      "nsp/notivisa",
      `nsp/notivisa/${R.caso_da_queda}`,
      `nsp/investigacoes/${R.caso_da_queda}`,
      `POST nsp/investigacoes/${R.caso_da_queda}/conclusao`,
      `nsp/notificacao-externa/${R.encaminhamento_externo}`,
    ]) {
      expect(T[rota], `falta a resposta de ${rota}`).toBeDefined();
    }
  });

  it("a lista de membros mostra os estados que a página explica, e cada ficha tem histórico", () => {
    const { membros } = T["nsp/membros"] as { membros: { id: string; estado: string; termo_pendente: boolean }[] };
    const estados = new Set(membros.map((m) => m.estado));
    for (const estado of ["ativo", "a_vencer", "aguardando_assinatura", "em_carencia", "encerrado"]) {
      expect(estados.has(estado), `nenhum membro em ${estado}`).toBe(true);
    }
    for (const m of membros) {
      expect(T[`nsp/membros/${m.id}/trilha`], `falta o histórico de ${m.id}`).toMatchObject({ trilha: expect.any(Array) });
      if (m.termo_pendente) expect(T[`nsp/membros/${m.id}/termo`], `falta o Termo de ${m.id}`).toBeDefined();
    }
  });

  it("a composição da data do roteiro traz alguém que já saiu do Núcleo", () => {
    const { membros } = T[`nsp/membros?data=${R.composicao}`] as { membros: { estado: string }[] };
    expect(membros.length).toBeGreaterThan(0);
    expect(membros.some((m) => m.estado === "encerrado")).toBe(true);
  });

  it("a reunião do dia está no calendário com título único, a pauta pronta e a presença aberta", () => {
    const { reunioes } = T["nsp/reunioes"] as { reunioes: { id_reuniao: string; titulo: string; status_ata: string }[] };
    const titulos = reunioes.map((r) => r.titulo);
    expect(new Set(titulos).size).toBe(titulos.length);
    const doDia = reunioes.filter((r) => r.titulo === R.reuniao_do_dia);
    expect(doDia).toHaveLength(1);
    expect(doDia[0].status_ata).toBe("PROGRAMADA");
    expect(T[`nsp/reunioes/${doDia[0].id_reuniao}/pauta`]).toMatchObject({ disponivel: true, blocos: expect.any(Array) });
    expect(T[`nsp/reunioes/${doDia[0].id_reuniao}/presenca`]).toMatchObject({ pode_registrar: true });
  });

  it("as duas atas abrem pela página da reunião: uma esperando a validação, a outra encerrada", () => {
    const { reunioes } = T["nsp/reunioes"] as { reunioes: { id_reuniao: string; status_ata: string }[] };
    for (const status of ["AGUARDANDO_VALIDACAO", "ASSINADA"]) {
      const reuniao = reunioes.find((r) => r.status_ata === status);
      expect(reuniao, `nenhuma reunião em ${status}`).toBeDefined();
      expect(T[`reunioes/${reuniao!.id_reuniao}`]).toMatchObject({
        status_ata: status,
        do_nucleo: true,
        json_ata: { modelo: "nsp_dez_blocos" },
      });
      const leitura = T[`nsp/reunioes/${reuniao!.id_reuniao}/ata`] as { status_ata: string; ata: { blocos: unknown[] } };
      expect(leitura.status_ata).toBe(status);
      expect(leitura.ata.blocos).toHaveLength(10);
    }
  });

  it("com o agente desligado, toda notificação chega para classificar manualmente, sem sugestão (#2003)", () => {
    const { fila, lote_ligado } = T["nsp/triagem"] as {
      fila: { classificar_manualmente: boolean; faixa: string | null; cabe_no_lote: boolean }[];
      lote_ligado: boolean;
    };
    expect(fila.length).toBeGreaterThan(0);
    for (const item of fila) {
      expect(item).toMatchObject({ classificar_manualmente: true, faixa: null, cabe_no_lote: false });
    }
    expect(lote_ligado).toBe(false);
    for (const caso of [R.caso_da_triagem, R.caso_encaminhado]) {
      expect(T[`nsp/triagem/${caso}`]).toMatchObject({ sugestao: null, classificar_manualmente: true, pendente: true });
    }
    expect(T["nsp/configuracao/concordancia"]).toMatchObject({ casos: 0, erros_para_baixo: [] });
  });

  it("o envio do Regimento que espera assinatura vai para o Responsável técnico e para a Presidência (#2251)", () => {
    const { assinaturas } = T["nsp/assinaturas-dos-documentos"] as {
      assinaturas: { situacao: string; signatarios: { nome: string; qualidade: string }[] }[];
    };
    const esperando = assinaturas.filter((a) => a.situacao === "enviado");
    expect(esperando).toHaveLength(1);
    expect(esperando[0].signatarios.map((s) => s.qualidade)).toEqual(["responsavel_tecnico", "presidencia"]);
    expect(esperando[0].signatarios[0].nome).toBe(SEED.responsavel_tecnico.nome);
  });

  it("o cadastro do usuário que o roteiro abre é o do Responsável técnico de exemplo, com a caixa ainda desmarcada (#2251)", () => {
    expect(R.responsavel_tecnico).toBe(SEED.responsavel_tecnico.id);
    expect(T[`admin/usuarios/${R.responsavel_tecnico}`]).toMatchObject({
      usuario: { id: SEED.responsavel_tecnico.id, nome_completo: SEED.responsavel_tecnico.nome, responsavel_tecnico: false },
      audit_logs: expect.any(Array),
    });
  });

  it("o POST só responde o envio, a consulta e a revisão de exemplo; o resto que grava fica recusado (#2003, #2539)", () => {
    const posts = Object.keys(T).filter((k) => !/^[a-z]/.test(k));
    expect(posts.sort()).toEqual([
      `POST nsp/investigacoes/${R.caso_da_queda}/conclusao`,
      "POST nsp/publico/acompanhamento",
      "POST nsp/publico/notificacoes",
    ]);
  });

  it("a trilha do QR traz os botões do dia a dia, com o Não sei (#2539)", () => {
    const trilha = T["nsp/publico/trilha"] as { nao_sei: string; botoes: { rotulo: string; perguntas: unknown[] }[] };
    expect(trilha.nao_sei).toBe("Não sei");
    expect(trilha.botoes.map((b) => b.rotulo)).toEqual([
      "Queda",
      "Lesão de pele",
      "Identificação do paciente",
      "Medicamento",
      "Infecção",
      "Sangue e transfusão",
      "Sonda, cateter ou dreno",
      "Cirurgia",
      "Dieta",
      "Exame de laboratório",
      "Choque, queimadura ou corte",
      "Outro",
    ]);
    expect(trilha.botoes[0].perguntas.length).toBeGreaterThan(0);
  });

  it("a revisão de exemplo acha o retorno insuficiente, e a Presidência pode devolver a investigação concluída depois do aviso (#2539)", () => {
    expect(T[`POST nsp/investigacoes/${R.caso_da_queda}/conclusao`]).toMatchObject({
      concluida: false,
      revisao: { veredito: "insuficiente", motivos: expect.arrayContaining([expect.any(String)]) },
    });
    expect(T[`nsp/designacao/${R.caso_da_queda}`]).toMatchObject({
      investigacao: { concluida_apos_aviso: true, pode_devolver: true },
    });
  });

  it("a Ficha do Notivisa não traz o paciente da notificação (#2539)", () => {
    const caso = T[`nsp/notificacoes/${R.caso_da_queda}`] as { paciente: { nome: string; leito: string } };
    const ficha = JSON.stringify(T[`nsp/notivisa/${R.caso_da_queda}`]).toLowerCase();
    expect(caso.paciente.nome.length).toBeGreaterThan(0);
    expect(caso.paciente.leito.length).toBeGreaterThan(0);
    expect(ficha).not.toContain(caso.paciente.nome.toLowerCase());
    expect(ficha).not.toContain(caso.paciente.leito.toLowerCase());
  });

  it("a ata só cita membro pelo nome nas presenças e nas assinaturas, como a validação da minuta exige", () => {
    const nomes = SEED.membros.map((m: { nome: string }) => m.nome);
    for (const chave of Object.keys(T).filter((k) => k.endsWith("/ata"))) {
      const { ata } = T[chave] as { ata: { blocos: { chave: string; itens: string[] }[] } };
      for (const bloco of ata.blocos.filter((b) => !["presencas_e_quorum", "assinaturas"].includes(b.chave))) {
        for (const item of bloco.itens) {
          for (const nome of nomes) expect(item, `${chave}, bloco ${bloco.chave}`).not.toContain(nome);
        }
      }
    }
  });
});

describe("o seed e as respostas da página de Segurança do Paciente", () => {
  // A faixa cresceu para P17819 com o Super admin e o Responsável técnico de exemplo (#2251).
  it("as pessoas de exemplo ficam na faixa P17800 a P17819, longe das pessoas dos outros roteiros", () => {
    // E quem investiga e responde pelo setor no fluxo do Notivisa (#2539).
    const doNotivisa = ["diretora_medica", "titular_da_farmacia", "titular_do_cti"].map((k) => SEED.notivisa[k].id);
    const ids = [SEED.presidencia.id, SEED.super_admin.id, SEED.responsavel_tecnico.id, ...SEED.membros.map((m: { id: string }) => m.id), ...SEED.pessoas_fora_do_nucleo.map((p: { id: string }) => p.id), ...doNotivisa];
    for (const id of ids) expect(id).toMatch(/^P178[01]\d$/);
  });

  it("o seed só tem e-mail de exemplo, e nenhum telefone, endereço ou nome de gente de verdade", () => {
    expect((SEED_CRU.match(EMAIL) ?? []).length).toBeGreaterThan(0);
    expect(folhas(SEED).flatMap(dadoReal)).toEqual([]);
  });

  it("a tabela de respostas não traz e-mail, telefone, endereço nem nome de gente de verdade", () => {
    expect(folhas(tabela()).flatMap(dadoReal)).toEqual([]);
  });

  it("todo texto que o roteiro digita num print vem do seed ou da tabela, que a varredura acima lê (#2003)", () => {
    expect(textosEscritosNoRoteiro(readFileSync(ROTEIRO, "utf8"))).toEqual([]);
  });
});

describe("os detectores do roteiro e do dado real", () => {
  it("o print de um pedaço, da tela, da página, da ficha e do topo contam como imagem do roteiro", () => {
    const texto = [
      'print "$(bloco x)" "bloco.png"',
      'print_tela "tela.png"',
      'print_pagina "inteira.png"',
      'print_ficha "Fulana" "ficha.png"',
      'print_topo "getByRole(x)" 330 "topo.png"',
      '# print "velho.png"',
    ].join("\n");
    expect(imagensDoRoteiro(texto)).toEqual(["bloco.png", "tela.png", "inteira.png", "ficha.png", "topo.png"]);
  });

  it("o texto digitado direto no roteiro é pego; o que vem do seed, da tabela ou de uma conta não é", () => {
    const escritos = [
      "  await page.locator('#nsp-relato').fill('ligue (21) 99876-5432');",
      '  await page.locator("#nsp-leito").fill("Leito 9");',
      'pw fill "#email" "fulano@gmail.com"',
    ];
    const lidos = [
      `  await page.locator('#documento-titulo').fill('$(seed "['regimento']['titulo']")');`,
      "  await page.locator('#protocolo').fill('$(roteiro protocolo_classificado)');",
      `pw fill "#email" "$(seed "['presidencia']['email']")"`,
      "  await ficha.getByLabel('Primeiro dia da ausência').fill(dia(7));",
    ];
    expect(textosEscritosNoRoteiro([...escritos, ...lidos].join("\n"))).toHaveLength(escritos.length);
    expect(textosEscritosNoRoteiro(lidos.join("\n"))).toEqual([]);
  });

  it("e-mail de verdade, telefone, endereço de fora e nome real são pegos, em maiúscula ou minúscula", () => {
    for (const real of [
      "nucleo@hospitalsaomatheus.com.br",
      "Fulano@Gmail.com",
      "(21) 99876-5432",
      "123.456.789-09",
      "HTTPS://assinatura.clicksign.com/termo",
      "Presidência: PEDRO REZENDE",
      "Hospital São Matheus",
    ]) {
      expect(dadoReal(real), real).not.toEqual([]);
    }
    expect(dadoReal("MARINA.COUTO.NUCLEO@EXEMPLO.LOCAL")).toEqual([]);
    expect(dadoReal("COREN 214587/RJ")).toEqual([]);
    expect(dadoReal("2026-11-12T12:00:00-03:00")).toEqual([]);
    expect(dadoReal("Protocolo NSP-2026-0042")).toEqual([]);
    expect(dadoReal("NSP-2026-0042, ligue (21) 99876-5432")).not.toEqual([]);
  });
});
