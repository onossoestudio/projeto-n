import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { abrirLocal, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { destinosDe } from "../src/nucleo/busca";
import { CHAVES, abertas, comRecusa, falaCom, foraDaFicha, leClinica, leCuidado, permite, semAcesso } from "../src/nucleo/equipe";
import { LIXEIRA, naLixeiraDe, sqlLixeira } from "../src/nucleo/lixeira";

const TODAS = CHAVES.flatMap(([, l]) => l.map(([a]) => a as string));
let banco: Banco, nutri: Quem, sol: Quem, bia: Quem, paciente: string, recusou: string, membro: Record<string, string>;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const q = (quem: Quem, sql: string, v: unknown[] = [], lixeira = false) => comoUsuario(banco, quem, async (tx) => { if (lixeira) await tx.query("select set_config('app.lixeira', 'sim', true)"); return (await tx.query(sql, v)).rows; });
const dono = async (sql: string) => { if (banco.cliente.tipo === "local") await banco.cliente.pglite.exec(`reset role; ${sql}; set role app_servidor`); };
const conta = async (quem: Quem, tabela: string, onde = "true") => (await q(quem, `select 1 from app.${tabela} where ${onde}`)).length;
const ligar = (quem: Quem, ...l: string[]) => q(nutri, "select app.definir_restricoes($1, '{}', $2)", [membro[quem.usuarioId], l]);
/** Quantas linhas mudam. Erro do banco também é "não mudou". */
const muda = async (quem: Quem, sql: string) => { try { return (await q(quem, `${sql} returning 1`)).length; } catch { return 0; } };
/** O que cada tabela pede para abrir. É a regra escrita de novo, à parte do banco, para um conferir o outro. */
const ABRE: Record<string, string[]> = {
  formulario: ["anamnese"], registro_clinico: ["prontuario"], avaliacao: ["avaliacoes"], coleta: ["exames"], plano: ["planos"], registro_diario: ["diario"],
  cuidado: ["anamnese", "prontuario", "planos"], nota: ["notas"], documento: ["documentos"], lancamento: ["recebimentos"], programa: ["recebimentos", "agenda"], lista_espera: ["agenda"], interessado: ["cadastro"],
  termo_aceite: ["cadastro", "agenda"], mensagem: ["cadastro", "agenda", "pre_consulta"], conversa: [], auditoria: [], custo_fixo: [], gravacao: [], motor_ia: [], satisfacao: [],
};
const ARQUIVOS: Record<string, string> = { foto_avaliacao: "avaliacoes", exame: "exames", anexo: "prontuario", comprovante: "recebimentos", documento_assinado: "documentos", foto_refeicao: "diario" };

beforeAll(async () => {
  banco = await abrirLocal();
  const pessoa = (id: string) => banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [id, `${id}@teste.test`]));
  for (const p of ["ana", "sol", "bia", "ivo"]) await pessoa(p);
  const c = (await q({ usuarioId: "ana" }, "select app.criar_consultorio('Casa', 'CRN 0000') id"))[0]!.id as string;
  nutri = { usuarioId: "ana", consultorioId: c }; sol = { usuarioId: "sol", consultorioId: c }; bia = { usuarioId: "bia", consultorioId: c };
  for (const id of ["sol", "bia"]) { await q(nutri, "select app.criar_convite($1, 'equipe', null, $2)", [`${id}@teste.test`, hash(id)]); await q({ usuarioId: id }, "select app.aceitar_convite($1, '2026-12')", [hash(id)]); }
  membro = Object.fromEntries((await q(nutri, "select id, usuario_id from app.membro")).map((m) => [m.usuario_id, m.id])) as Record<string, string>;
  const novo = async (nome: string, recusa: boolean) => (await q(nutri, "insert into app.paciente (consultorio_id, nome, criado_por, recusa_estagiaria, aceita_whatsapp, telefone) values ($1, $2, 'ana', $3, true, '5551999990000') returning id", [c, nome, recusa]))[0]!.id as string;
  paciente = await novo("Lia Teste", false); recusou = await novo("Rui Teste", true);
  const cols = "consultorio_id, paciente_id, criado_por";
  // As duas pessoas têm as mesmas coisas na ficha. A diferença é só a recusa.
  for (const [p, cod] of [[paciente, "ABCDEFGH2345"], [recusou, "ABCDEFGH2346"]]) { const base = `'${c}', '${p}', 'ana'`; await dono(`
    insert into app.formulario (${cols}, tipo, titulo, data, perguntas) values (${base}, 'anamnese', 'Anamnese', current_date, '[]');
    insert into app.registro_clinico (${cols}, data, titulo) values (${base}, current_date, 'Consulta');
    insert into app.avaliacao (${cols}, data, medidas) values (${base}, current_date, '{}');
    insert into app.coleta (${cols}, data) values (${base}, current_date);
    insert into app.plano (${cols}, nome) values (${base}, 'Plano');
    insert into app.registro_diario (${cols}, categoria, comentario, com_foto, quando) values (${base}, 'outro', 'oi', false, now());
    insert into app.cuidado (${cols}, sem_alergia) values (${base}, true);
    insert into app.nota (${cols}, texto) values (${base}, 'nota da nutri');
    insert into app.documento (${cols}, titulo, categoria, texto, estado, codigo, emitido_em) values (${base}, 'Emitido', 'atestado', 'texto', 'emitido', '${cod}', now()), (${base}, 'Rascunho', 'atestado', 'texto', 'rascunho', null, null);
    insert into app.lancamento (${cols}, tipo, descricao, valor, vencimento) values (${base}, 'entrada', 'Consulta', 100, current_date);
    insert into app.lista_espera (${cols}, tipo) values (${base}, 'retorno');
    insert into app.termo_aceite (consultorio_id, paciente_id, tipo, versao, meio, registrado_por) values ('${c}', '${p}', 'teleconsulta', '1', 'verbal', 'ana');
    insert into app.mensagem (${cols}, assunto, texto) values (${base}, 'outro', 'Olá');
    insert into app.conversa (${cols}, titulo, mensagens) values (${base}, 'da nutri', '[]');
    insert into app.arquivo (${cols}, categoria, nome, mime, tamanho, chave) values ${Object.keys(ARQUIVOS).map((k) => `(${base}, '${k}', '${k}', 'application/pdf', 10, gen_random_uuid()::text)`).join(", ")}`); }
  await dono(`insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento) values ('${c}', 'ana', 'saida', 'Aluguel', 900, current_date)`);
});

describe("cada chave abre só a sua parte", () => {
  it("sem nenhuma chave, a pessoa vê os nomes e a agenda, e mais nada", async () => {
    await ligar(sol); expect(await conta(sol, "paciente")).toBe(2);
    for (const t of Object.keys(ABRE)) expect([t, await conta(sol, t)]).toEqual([t, 0]);
    expect(await conta(sol, "arquivo")).toBe(0);
    for (const t of ["paciente", "avaliacao", "plano", "coleta", "consulta", "tarefa"]) expect([t, await muda(sol, `delete from app.${t}`)]).toEqual([t, 0]);
    expect(await muda(sol, "update app.paciente set nome = 'x'")).toBe(0);
  });
  it.each(TODAS)("só %s", async (chave) => {
    await ligar(sol, chave);
    for (const [t, abre] of Object.entries(ABRE)) {
      if (t === "programa" || t === "interessado" || ["auditoria", "custo_fixo", "gravacao", "motor_ia", "satisfacao"].includes(t)) { if (!abre.includes(chave)) expect([chave, t, await conta(sol, t)]).toEqual([chave, t, 0]); continue; }
      expect([chave, t, (await conta(sol, t, `paciente_id = '${paciente}'`)) > 0]).toEqual([chave, t, abre.includes(chave)]);
    }
    expect((await q(sol, "select categoria from app.arquivo where paciente_id = $1", [paciente])).map((x) => x.categoria).sort()).toEqual(Object.keys(ARQUIVOS).filter((k) => ARQUIVOS[k] === chave).sort());
    // A recusa fecha a parte clínica; agenda, cadastro e cobrança continuam.
    const clinicas = ["formulario", "registro_clinico", "avaliacao", "coleta", "plano", "registro_diario", "cuidado", "nota", "documento"];
    for (const t of clinicas) expect([chave, t, await conta(sol, t, `paciente_id = '${recusou}'`)]).toEqual([chave, t, 0]);
    expect(await conta(sol, "arquivo", `paciente_id = '${recusou}'`)).toBe(chave === "recebimentos" ? 1 : 0);
    // Nunca, com chave nenhuma sozinha: despesa do consultório e rascunho de documento.
    expect(await conta(sol, "lancamento", "tipo = 'saida'")).toBe(0); expect(await conta(sol, "documento", "estado = 'rascunho'")).toBe(0);
  });
  it("a chave da recusa só soma: sozinha não abre nada, com outra abre a ficha de quem recusou", async () => {
    await ligar(sol, "prontuario", "recusas"); expect(await conta(sol, "registro_clinico", `paciente_id = '${recusou}'`)).toBe(1); expect(await conta(sol, "plano")).toBe(0);
    await ligar(sol, "prontuario"); expect(await conta(sol, "registro_clinico")).toBe(1);
  });
  it("prepara, mas não aprova nem mexe no que é da nutricionista", async () => {
    await ligar(sol, ...TODAS);
    expect(await muda(sol, `update app.plano set nome = 'Outro' where paciente_id = '${paciente}'`)).toBe(1);
    expect(await muda(sol, "update app.plano set estado = 'aprovado'")).toBe(0); expect(await muda(sol, "update app.avaliacao set estado = 'revisado'")).toBe(0); expect(await muda(sol, "update app.coleta set estado = 'revisado'")).toBe(0);
    for (const s of ["update app.formulario set titulo = 'x'", "update app.registro_clinico set titulo = 'x'", "update app.nota set texto = 'x'", "delete from app.nota", "update app.documento set titulo = 'x'", "update app.cuidado set sem_alergia = false", "update app.registro_diario set comentario = 'x'", "delete from app.arquivo where categoria in ('comprovante', 'documento_assinado')", "update app.membro set liberacoes = '{}'", "update app.consultorio set nome = 'x'"]) expect([s, await muda(sol, s)]).toEqual([s, 0]);
    expect(await conta(sol, "lancamento", "tipo = 'saida'")).toBe(0); expect(await conta(sol, "auditoria")).toBe(0); expect(await conta(sol, "documento", "estado = 'rascunho'")).toBe(0);
    await expect(q(sol, "select app.criar_convite('z@teste.test', 'equipe', null, $1)", [hash("z")])).rejects.toThrow(/sem_permissao/);
  });
  it("desligar fecha de novo na hora", async () => { await ligar(sol); expect(await conta(sol, "registro_clinico")).toBe(0); expect(await conta(sol, "avaliacao")).toBe(0); });
  it("links e cobranças pedem a chave de cada um", async () => {
    const l = (await q(nutri, "select id from app.lancamento where paciente_id = $1", [paciente]))[0]!.id;
    const [m] = await q(nutri, "insert into app.modelo (consultorio_id, tipo, nome, conteudo, criado_por) values ($1,'pre_consulta','Perguntas','{\"perguntas\":[]}','ana') returning id", [nutri.consultorioId]);
    const link = (tipo: string, alvo: unknown) => q(sol, "select app.criar_link($1, $2, $3, $4, 24)", [paciente, tipo, alvo, hash(`${tipo}${Math.random()}`)]);
    await ligar(sol, "pre_consulta"); await link("pre_consulta", m!.id); await expect(link("pagamento", l)).rejects.toThrow(/nao_encontrado|sem_permissao/);
    await expect(q(sol, "select app.marcar_pagamento($1, current_date, 'pix')", [l])).rejects.toThrow(/nao_encontrado/);
    await ligar(sol, "recebimentos"); await link("pagamento", l); await expect(link("pre_consulta", m!.id)).rejects.toThrow(/sem_permissao/);
    await q(sol, "select app.marcar_pagamento($1, current_date, 'pix')", [l]);
    expect((await q(nutri, "select pago_em is not null pago from app.lancamento where id = $1", [l]))[0]!.pago).toBe(true);
  });
  it("conversa do assistente é de quem escreveu, para todo mundo", async () => {
    const nova = (quem: Quem, t: string) => q(quem, "insert into app.conversa (consultorio_id, criado_por, titulo, mensagens) values ($1,$2,$3,'[]')", [quem.consultorioId, quem.usuarioId, t]);
    for (const p of [sol, bia]) {
      await ligar(p); await expect(nova(p, "não")).rejects.toThrow(/row-level security|sem_permissao/);
      await ligar(p, "assistente"); await nova(p, p.usuarioId); expect((await q(p, "select titulo from app.conversa")).map((x) => x.titulo)).toEqual([p.usuarioId]);
      await ligar(p); expect(await conta(p, "conversa")).toBe(0);
    }
    expect(new Set((await q(nutri, "select titulo from app.conversa")).map((x) => x.titulo))).toEqual(new Set(["da nutri"]));
  });
  it("lixeira da equipe não mostra nota nem arquivo, e devolve só o que a pessoa já muda", async () => {
    await q(nutri, "update app.nota set arquivado_em = now()", [], true); await q(nutri, "update app.arquivo set arquivado_em = now() where categoria = 'anexo'", [], true); await q(nutri, "update app.avaliacao set arquivado_em = now()"); await q(nutri, "update app.plano set arquivado_em = now()");
    const liga = ["lixeira", "notas", "avaliacoes"]; await ligar(bia, ...liga); expect(await q(bia, "select 1 from app.nota", [], true)).toHaveLength(0); expect(await q(bia, "select 1 from app.arquivo where categoria = 'anexo'", [], true)).toHaveLength(0);
    expect((await q(bia, sqlLixeira(naLixeiraDe({ funcao: "equipe", restricoes: [], liberacoes: liga })), [], true)).map((x) => x.tabela)).toEqual(["avaliacao"]);
    expect(await q(bia, "update app.avaliacao set arquivado_em = null where arquivado_em is not null returning 1", [], true)).toHaveLength(1);
  });
});
describe("quem decide", () => {
  it("só a nutricionista, só chaves que existem, e a pessoa não abre a própria", async () => {
    await expect(q(sol, "select app.definir_restricoes($1, '{}', array['prontuario'])", [membro.sol])).rejects.toThrow(/sem_permissao/);
    expect(await muda(sol, "update app.membro set liberacoes = array['prontuario']")).toBe(0);
    await expect(ligar(sol, "tudo")).rejects.toThrow(/sem_permissao/);
    await expect(q({ usuarioId: "ivo", consultorioId: nutri.consultorioId }, "select app.permitido('prontuario') ok")).resolves.toEqual([{ ok: false }]);
  });
  it("o convite leva a escolha, pelo link e pelo e-mail, e o prazo é opcional", async () => {
    const [c] = await q(nutri, "select app.criar_convite('ivo@teste.test', 'equipe', null, $1, 'Ivo', '{}', array['planos','lixeira']) id", [hash("ivo")]);
    await q({ usuarioId: "ivo" }, "select app.aceitar_meu_convite($1, '2026-12')", [c!.id]);
    expect((await q({ usuarioId: "ivo" }, "select funcao, liberacoes from app.meus_acessos()"))[0]).toEqual({ funcao: "equipe", liberacoes: ["planos", "lixeira"] });
    expect((await q({ usuarioId: "ivo", consultorioId: nutri.consultorioId }, "select app.permitido('planos') p, app.permitido('prontuario') r, app.permitido('agenda') a"))[0]).toEqual({ p: true, r: false, a: false });
    await expect(q(nutri, "select app.criar_convite('w@teste.test', 'equipe', current_date - 1, $1)", [hash("w")])).rejects.toThrow(/termino_invalido/);
  });
  it("prazo vencido fecha tudo, mesmo com as chaves ligadas", async () => {
    await ligar(bia, ...TODAS); expect(await conta(bia, "registro_clinico")).toBeGreaterThan(0);
    await dono(`update app.membro set termino = current_date - 2 where id = '${membro.bia}'`);
    for (const t of ["paciente", "registro_clinico", "lancamento", "arquivo"]) expect([t, await conta(bia, t)]).toEqual([t, 0]);
    await dono(`update app.membro set termino = null where id = '${membro.bia}'`);
  });
  it("a tarefa vai para a equipe só quando há quem possa fazer", async () => {
    const fila = async (f: string, p: string) => { let v = ""; if (banco.cliente.tipo === "local") { await banco.cliente.pglite.exec("reset role"); v = (await banco.cliente.pglite.query<{ f: string }>(`select set_config('app.consultorio_id', '${nutri.consultorioId}', false), app.fila('${f}', '${p}') f`)).rows[0]!.f; await banco.cliente.pglite.exec("set role app_servidor"); } return v; };
    const def = (await q(nutri, "select pg_get_functiondef('app.consultorio_atual()'::regprocedure) d"))[0]!.d as string; if (!def.includes("app.consultorio_id")) return;
    await q(nutri, "select app.encerrar_acesso($1)", [(await q(nutri, "select id from app.membro where usuario_id = 'ivo'"))[0]!.id]);
    await ligar(sol, "agenda"); await ligar(bia); expect([await fila("estagiaria", paciente), await fila("secretaria", paciente)]).toEqual(["nutricionista", "equipe"]);
    await ligar(bia, "planos"); expect([await fila("estagiaria", paciente), await fila("estagiaria", recusou)]).toEqual(["equipe", "nutricionista"]);
  });
  it("outro consultório não alcança nada, nem com tudo ligado", async () => {
    await ligar(sol, ...TODAS);
    await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ('eva', 'eva', 'eva@teste.test', true, true)"));
    const outro = (await q({ usuarioId: "eva" }, "select app.criar_consultorio('Outra', 'CRN 1') id"))[0]!.id as string;
    expect(await conta({ usuarioId: "sol", consultorioId: outro }, "paciente")).toBe(0); expect(await conta({ usuarioId: "sol", consultorioId: outro }, "registro_clinico")).toBe(0); expect(await conta({ usuarioId: "eva", consultorioId: nutri.consultorioId }, "plano")).toBe(0);
  });
});
describe("a tela segue as chaves", () => {
  const s = (...liberacoes: string[]) => ({ funcao: "equipe" as const, restricoes: [], liberacoes }), nutriTela = { funcao: "nutricionista" as const, restricoes: [], liberacoes: [] };
  it("a lista da tela é a do banco, sem repetir", async () => { expect(new Set(TODAS).size).toBe(TODAS.length); await dono(`do $$ begin if app.extras_da_funcao('equipe') @> array['${TODAS.join("','")}'] and cardinality(app.extras_da_funcao('equipe')) = ${TODAS.length} then null; else raise exception 'listas diferentes'; end if; end $$`); });
  it("menu, busca e avisos mudam junto", () => {
    const acha = (l: string[], h: string) => destinosDe(s(...l)).some((d) => d.href === h);
    expect([leClinica(s()), leClinica(s("assistente")), leClinica(s("exames"))]).toEqual([false, false, true]); expect([leCuidado(s("exames")), leCuidado(s("planos"))]).toEqual([false, true]); expect([falaCom(s("recebimentos")), falaCom(s("agenda"))]).toEqual([false, true]);
    for (const [a, h] of [["diario", "/diario"], ["assistente", "/assistente"], ["lixeira", "/lixeira"], ["biblioteca", "/biblioteca"], ["agenda", "/agenda/nova"], ["cadastro", "/pacientes/novo"], ["recebimentos", "/gestao/cobrancas"]]) expect([a, acha([], h!), acha([a!], h!)]).toEqual([a, false, true]);
    for (const h of ["/equipe", "/ajustes", "/gestao/relatorio"]) expect([h, acha(TODAS, h)]).toEqual([h, false]);
    expect(foraDaFicha(s("prontuario", "avaliacoes", "exames", "diario", "documentos"))).toBe("Anamnese e plano alimentar");
    expect(semAcesso(s("prontuario"))).not.toContain("Prontuário"); expect(semAcesso(s())).toContain("Prontuário"); expect(abertas(["planos", "x", "planos"])).toEqual(["planos"]);
    expect(naLixeiraDe(s("cadastro"))).toEqual([]); expect(naLixeiraDe(s("lixeira", "cadastro"))).toEqual(["paciente"]); expect(naLixeiraDe(nutriTela)).toEqual(Object.keys(LIXEIRA));
  });
  it("a recusa fecha a parte clínica também na tela", () => {
    const r = comRecusa(s("agenda", "prontuario", "notas"), true); expect([permite(r, "agenda"), permite(r, "prontuario"), permite(r, "notas")]).toEqual([true, false, false]);
    expect(permite(comRecusa(s("prontuario", "recusas"), true), "prontuario")).toBe(true); expect(permite(comRecusa(s("prontuario"), false), "prontuario")).toBe(true); expect(permite(comRecusa(nutriTela, true), "prontuario")).toBe(true);
  });
});
describe("quem já estava na equipe", () => {
  it("continua com o que fazia, e leitura não vira escrita", async () => {
    const { readFileSync } = await import("node:fs"), sql = readFileSync("src/db/migracoes/036_equipe_unica.sql", "utf8"), f = sql.slice(sql.indexOf("create function pg_temp.chaves"), sql.indexOf("$$;", sql.indexOf("create function pg_temp.chaves")) + 3);
    if (banco.cliente.tipo !== "local") return; const pg = banco.cliente.pglite; await pg.exec(`reset role; ${f}`);
    const de = async (funcao: string, fora: string[], abre: string[]) => (await pg.query<{ c: string[] }>("select pg_temp.chaves($1, $2, $3) c", [funcao, fora, abre])).rows[0]!.c.sort();
    expect(await de("secretaria", ["recebimentos"], ["prontuario", "assistente"])).toEqual(["agenda", "assistente", "cadastro", "pre_consulta"]);
    expect(await de("estagiaria", ["exames"], ["recebimentos"])).toEqual(["anamnese", "avaliacoes", "biblioteca", "diario", "planos", "prontuario", "recebimentos"]);
    await pg.exec("set role app_servidor");
  });
});
