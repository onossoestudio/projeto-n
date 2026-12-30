import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { abrirLocal, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { destinosDe } from "../src/nucleo/busca";
import { AREAS, EXTRAS, abertas, foraDaFicha, leClinica, leCuidado, permite, semAcesso } from "../src/nucleo/equipe";
import { LIXEIRA, naLixeiraDe, sqlLixeira } from "../src/nucleo/lixeira";

let banco: Banco, nutri: Quem, sec: Quem, est: Quem, paciente: string, recusou: string, membro: Record<string, string>;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const q = (quem: Quem, sql: string, v: unknown[] = [], lixeira = false) => comoUsuario(banco, quem, async (tx) => { if (lixeira) await tx.query("select set_config('app.lixeira', 'sim', true)"); return (await tx.query(sql, v)).rows; });
const dono = async (sql: string) => { if (banco.cliente.tipo === "local") await banco.cliente.pglite.exec(`reset role; ${sql}; set role app_servidor`); };
const conta = async (quem: Quem, tabela: string, onde = "true") => (await q(quem, `select 1 from app.${tabela} where ${onde}`)).length;
const ligar = (quem: Quem, ...l: string[]) => q(nutri, "select app.definir_restricoes($1, '{}', $2)", [membro[quem.usuarioId], l]);
/** Quantas linhas mudam. Erro do banco também é "não mudou". */
const muda = async (quem: Quem, sql: string) => { try { return (await q(quem, `${sql} returning 1`)).length; } catch { return 0; } };

beforeAll(async () => {
  banco = await abrirLocal();
  const pessoa = (id: string) => banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [id, `${id}@teste.test`]));
  for (const p of ["ana", "sol", "bia", "ivo"]) await pessoa(p);
  const c = (await q({ usuarioId: "ana" }, "select app.criar_consultorio('Casa', 'CRN 0000') id"))[0]!.id as string;
  nutri = { usuarioId: "ana", consultorioId: c }; sec = { usuarioId: "sol", consultorioId: c }; est = { usuarioId: "bia", consultorioId: c };
  const fim = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  for (const [id, f, t] of [["sol", "secretaria", null], ["bia", "estagiaria", fim]] as const) { await q(nutri, "select app.criar_convite($1, $2, $3, $4)", [`${id}@teste.test`, f, t, hash(id)]); await q({ usuarioId: id }, "select app.aceitar_convite($1, '2026-12')", [hash(id)]); }
  membro = Object.fromEntries((await q(nutri, "select id, usuario_id from app.membro")).map((m) => [m.usuario_id, m.id])) as Record<string, string>;
  const novo = async (nome: string, recusa: boolean) => (await q(nutri, "insert into app.paciente (consultorio_id, nome, criado_por, recusa_estagiaria) values ($1, $2, 'ana', $3) returning id", [c, nome, recusa]))[0]!.id as string;
  paciente = await novo("Lia Teste", false); recusou = await novo("Rui Teste", true);
  const base = `'${c}', '${paciente}', 'ana'`, cols = "consultorio_id, paciente_id, criado_por";
  await dono(`
    insert into app.formulario (${cols}, tipo, titulo, data, perguntas) values (${base}, 'anamnese', 'Anamnese', current_date, '[]');
    insert into app.registro_clinico (${cols}, data, titulo) values (${base}, current_date, 'Consulta');
    insert into app.avaliacao (${cols}, data, medidas) values (${base}, current_date, '{}');
    insert into app.coleta (${cols}, data) values (${base}, current_date);
    insert into app.plano (${cols}, nome) values (${base}, 'Plano');
    insert into app.registro_diario (${cols}, categoria, comentario, com_foto, quando) values (${base}, 'outro', 'oi', false, now());
    insert into app.cuidado (${cols}, sem_alergia) values (${base}, true);
    insert into app.nota (${cols}, texto) values (${base}, 'nota da nutri');
    insert into app.documento (${cols}, titulo, categoria, texto, estado, codigo, emitido_em) values (${base}, 'Emitido', 'atestado', 'texto', 'emitido', 'ABCDEFGH2345', now()), (${base}, 'Rascunho', 'atestado', 'texto', 'rascunho', null, null);
    insert into app.lancamento (consultorio_id, criado_por, paciente_id, tipo, descricao, valor, vencimento) values ('${c}', 'ana', '${paciente}', 'entrada', 'Consulta', 100, current_date), ('${c}', 'ana', null, 'saida', 'Aluguel', 900, current_date);
    insert into app.arquivo (${cols}, categoria, nome, mime, tamanho, chave) values ${["foto_avaliacao", "exame", "anexo", "comprovante", "documento_assinado"].map((k) => `(${base}, '${k}', '${k}', 'application/pdf', 10, gen_random_uuid()::text)`).join(", ")}`);
});

describe("chaves que nascem desligadas", () => {
  it("quem já estava na equipe não ganha nada", async () => {
    for (const t of ["formulario", "registro_clinico", "avaliacao", "coleta", "plano", "registro_diario", "cuidado", "nota", "documento", "conversa"]) expect([t, await conta(sec, t)]).toEqual([t, 0]);
    for (const t of ["nota", "documento", "lancamento", "conversa"]) expect([t, await conta(est, t)]).toEqual([t, 0]);
    expect((await q(sec, "select categoria from app.arquivo")).map((x) => x.categoria)).toEqual(["comprovante"]);
    expect(await conta(est, "paciente")).toBe(1); expect(await conta(est, "arquivo", "categoria in ('comprovante', 'documento_assinado')")).toBe(0);
  });
  it("cada chave da secretária abre só a sua parte, e só para ler", async () => {
    const abre: Record<string, [string, string][]> = { anamnese: [["formulario", "titulo = 'x'"]], prontuario: [["registro_clinico", "titulo = 'x'"]], avaliacoes: [["avaliacao", "observacao = 'x'"]], exames: [["coleta", "laboratorio = 'x'"]], planos: [["plano", "nome = 'x'"]], diario: [["registro_diario", "comentario = 'x'"]] };
    for (const [chave, minhas] of Object.entries(abre)) {
      await ligar(sec, chave);
      for (const [outra, ts] of Object.entries(abre)) for (const [t] of ts) expect([chave, t, await conta(sec, t)]).toEqual([chave, t, outra === chave ? 1 : 0]);
      for (const [t, campo] of minhas) { expect([t, await muda(sec, `update app.${t} set ${campo}`)]).toEqual([t, 0]); expect([t, await muda(sec, `delete from app.${t}`)]).toEqual([t, 0]); }
      expect([chave, await conta(sec, "cuidado")]).toEqual([chave, ["anamnese", "prontuario", "planos"].includes(chave) ? 1 : 0]);
    }
    await expect(q(sec, "insert into app.plano (consultorio_id, paciente_id, criado_por, nome) values ($1,$2,'sol','Meu')", [sec.consultorioId, paciente])).rejects.toThrow(/row-level security|sem_permissao/);
  });
  it("fotos e laudos abrem por área; anexo comum nunca", async () => {
    const ve = async () => (await q(sec, "select categoria from app.arquivo where categoria <> 'comprovante' order by 1")).map((x) => x.categoria);
    await ligar(sec, "avaliacoes"); expect(await ve()).toEqual(["foto_avaliacao"]);
    await ligar(sec, "exames"); expect(await ve()).toEqual(["exame"]);
    await ligar(sec, ...EXTRAS.secretaria.map(([a]) => a)); expect(await ve()).toEqual(["exame", "foto_avaliacao"]);
    expect(await conta(sec, "nota")).toBe(0);
  });
  it("desligar fecha de novo na hora", async () => { await ligar(sec); expect(await conta(sec, "registro_clinico")).toBe(0); expect(await conta(sec, "avaliacao")).toBe(0); });
  it("estagiária: cobranças abrem as entradas, nunca as despesas", async () => {
    await ligar(est, "recebimentos");
    const l = await q(est, "select id, tipo from app.lancamento"); expect(l.map((x) => x.tipo)).toEqual(["entrada"]);
    expect(await conta(est, "arquivo", "categoria = 'comprovante'")).toBe(1);
    expect(await muda(est, "delete from app.arquivo where categoria = 'comprovante'")).toBe(0); expect(await muda(est, "update app.arquivo set arquivado_em = now() where categoria = 'comprovante'")).toBe(0);
    await q(est, "select app.criar_link($1, 'pagamento', $2, $3, 24)", [paciente, l[0]!.id, hash("pg")]);
    await expect(q(est, "select app.criar_link($1, 'pre_consulta', $2, $3, 24)", [paciente, l[0]!.id, hash("pc")])).rejects.toThrow(/sem_permissao/);
    await ligar(est);
    await expect(q(est, "select app.marcar_pagamento($1, current_date, 'pix')", [l[0]!.id])).rejects.toThrow(/nao_encontrado/);
    await expect(q(est, "insert into app.arquivo (consultorio_id, paciente_id, categoria, nome, mime, tamanho, chave, criado_por) values ($1,$2,'comprovante','c','application/pdf',1,gen_random_uuid()::text,'bia')", [est.consultorioId, paciente])).rejects.toThrow(/row-level security/);
    await ligar(est, "recebimentos"); await q(est, "select app.marcar_pagamento($1, current_date, 'pix')", [l[0]!.id]);
    expect((await q(nutri, "select pago_em is not null pago from app.lancamento where id = $1", [l[0]!.id]))[0]!.pago).toBe(true);
  });
  it("estagiária: notas e documentos emitidos, sem mudar nada", async () => {
    await ligar(est, "notas"); expect(await conta(est, "nota")).toBe(1); expect(await conta(est, "documento")).toBe(0);
    expect(await muda(est, "update app.nota set texto = 'x'")).toBe(0); expect(await muda(est, "delete from app.nota")).toBe(0);
    await ligar(est, "documentos"); expect((await q(est, "select titulo from app.documento")).map((x) => x.titulo)).toEqual(["Emitido"]); expect(await conta(est, "nota")).toBe(0);
    expect(await conta(est, "arquivo", "categoria = 'documento_assinado'")).toBe(1);
    expect(await muda(est, "update app.documento set titulo = 'x'")).toBe(0); expect(await muda(est, "delete from app.arquivo where categoria = 'documento_assinado'")).toBe(0);
  });
  it("estagiária: quem recusou só aparece com a chave própria", async () => {
    await ligar(est, "notas", "documentos", "recebimentos", "assistente", "lixeira"); expect(await conta(est, "paciente", `id = '${recusou}'`)).toBe(0);
    await ligar(est, "recusas"); expect(await conta(est, "paciente", `id = '${recusou}'`)).toBe(1);
    await ligar(est); expect(await conta(est, "paciente", `id = '${recusou}'`)).toBe(0);
  });
  it("conversa do assistente é de quem escreveu, para todo mundo", async () => {
    const nova = (quem: Quem, t: string) => q(quem, "insert into app.conversa (consultorio_id, criado_por, titulo, mensagens) values ($1,$2,$3,'[]')", [quem.consultorioId, quem.usuarioId, t]);
    await nova(nutri, "da nutri");
    for (const p of [sec, est]) {
      await ligar(p); await expect(nova(p, "não")).rejects.toThrow(/row-level security|sem_permissao/);
      await ligar(p, "assistente"); await nova(p, p.usuarioId); expect((await q(p, "select titulo from app.conversa")).map((x) => x.titulo)).toEqual([p.usuarioId]);
      await ligar(p); expect(await conta(p, "conversa")).toBe(0);
    }
    expect((await q(nutri, "select titulo from app.conversa")).map((x) => x.titulo)).toEqual(["da nutri"]);
  });
  it("lixeira da equipe não mostra nota nem arquivo, e devolve o que a função já muda", async () => {
    await q(nutri, "update app.nota set arquivado_em = now()", [], true); await q(nutri, "update app.arquivo set arquivado_em = now() where categoria = 'anexo'", [], true); await q(nutri, "update app.avaliacao set arquivado_em = now()");
    await ligar(est, "lixeira", "notas"); expect(await q(est, "select 1 from app.nota", [], true)).toHaveLength(0); expect(await q(est, "select 1 from app.arquivo where categoria = 'anexo'", [], true)).toHaveLength(0);
    const quem = { funcao: "estagiaria" as const, restricoes: [], liberacoes: ["lixeira"] };
    expect((await q(est, sqlLixeira(naLixeiraDe(quem)), [], true)).map((x) => x.tabela)).toEqual(["avaliacao"]);
    expect(await q(est, "update app.avaliacao set arquivado_em = null where arquivado_em is not null returning 1", [], true)).toHaveLength(1);
  });
});
describe("quem decide", () => {
  it("só a nutricionista, só chaves da função, e a pessoa não abre a própria", async () => {
    await expect(q(sec, "select app.definir_restricoes($1, '{}', array['prontuario'])", [membro.sol])).rejects.toThrow(/sem_permissao/);
    expect(await muda(sec, "update app.membro set liberacoes = array['prontuario']")).toBe(0);
    await expect(ligar(sec, "notas")).rejects.toThrow(/sem_permissao/); await expect(ligar(est, "anamnese")).rejects.toThrow(/sem_permissao/);
    await expect(q({ usuarioId: "ivo", consultorioId: nutri.consultorioId }, "select app.permitido('prontuario') ok")).resolves.toEqual([{ ok: false }]);
  });
  it("o convite leva a escolha, pelo link e pelo e-mail", async () => {
    const [c] = await q(nutri, "select app.criar_convite('ivo@teste.test', 'secretaria', null, $1, 'Ivo', array['agenda'], array['planos','lixeira']) id", [hash("ivo")]);
    await q({ usuarioId: "ivo" }, "select app.aceitar_meu_convite($1, '2026-12')", [c!.id]);
    expect((await q({ usuarioId: "ivo" }, "select restricoes, liberacoes from app.meus_acessos()"))[0]).toEqual({ restricoes: ["agenda"], liberacoes: ["planos", "lixeira"] });
    expect((await q({ usuarioId: "ivo", consultorioId: nutri.consultorioId }, "select app.permitido('planos') p, app.permitido('prontuario') r, app.permitido('agenda') a"))[0]).toEqual({ p: true, r: false, a: false });
  });
  it("outro consultório não alcança nada, nem com tudo ligado", async () => {
    await q({ usuarioId: "ivo" }, "select 1"); await ligar(sec, ...EXTRAS.secretaria.map(([a]) => a));
    await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ('eva', 'eva', 'eva@teste.test', true, true)"));
    const outro = (await q({ usuarioId: "eva" }, "select app.criar_consultorio('Outra', 'CRN 1') id"))[0]!.id as string;
    expect(await conta({ usuarioId: "sol", consultorioId: outro }, "paciente")).toBe(0); expect(await conta({ usuarioId: "sol", consultorioId: outro }, "registro_clinico")).toBe(0); expect(await conta({ usuarioId: "eva", consultorioId: nutri.consultorioId }, "plano")).toBe(0);
  });
});
describe("a tela segue as chaves", () => {
  it("a lista da tela é a do banco", async () => { for (const f of ["secretaria", "estagiaria"] as const) await dono(`do $$ begin if app.extras_da_funcao('${f}') @> array['${EXTRAS[f].map(([a]) => a).join("','")}'] and cardinality(app.extras_da_funcao('${f}')) = ${EXTRAS[f].length} then null; else raise exception 'listas diferentes'; end if; end $$`); });
  it("nenhuma chave aparece nos dois grupos", () => { for (const f of ["secretaria", "estagiaria"] as const) expect(EXTRAS[f].filter(([a]) => AREAS[f].some(([b]) => a === b))).toEqual([]); });
  it("menu, busca e avisos mudam junto", () => {
    const s = (...liberacoes: string[]) => ({ funcao: "secretaria" as const, restricoes: [], liberacoes }), acha = (l: string[], h: string) => destinosDe(s(...l)).some((d) => d.href === h);
    expect([leClinica(s()), leClinica(s("assistente")), leClinica(s("exames"))]).toEqual([false, false, true]); expect([leCuidado(s("exames")), leCuidado(s("planos"))]).toEqual([false, true]);
    for (const [a, h] of [["diario", "/diario"], ["assistente", "/assistente"], ["lixeira", "/lixeira"]]) expect([acha([], h!), acha([a!], h!)]).toEqual([false, true]);
    expect(permite({ funcao: "estagiaria", restricoes: [], liberacoes: [] }, "recebimentos")).toBe(false);
    expect(destinosDe({ funcao: "estagiaria", restricoes: [], liberacoes: ["recebimentos"] }).map((d) => d.href).filter((h) => h.startsWith("/gestao"))).toEqual(["/gestao/cobrancas", "/gestao"]);
    expect(foraDaFicha(s())).toBe("Anamnese e pré-consulta, prontuário, plano alimentar, medidas e fotos, exames, diário do paciente e notas"); expect(foraDaFicha(s("anamnese", "prontuario", "planos", "avaliacoes", "exames", "diario"))).toBe("Notas");
    expect(semAcesso(s("prontuario"))).not.toContain("Prontuário"); expect(semAcesso(s())).toContain("Prontuário"); expect(abertas("secretaria", ["planos", "notas", "x"])).toEqual(["planos"]);
    expect(naLixeiraDe(s())).toEqual([]); expect(naLixeiraDe(s("lixeira"))).toEqual(["paciente"]); expect(naLixeiraDe({ funcao: "nutricionista", restricoes: [], liberacoes: [] })).toEqual(Object.keys(LIXEIRA));
  });
});
