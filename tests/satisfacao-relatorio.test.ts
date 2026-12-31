import { ATENDIMENTO, RECEPCAO } from "./papeis";
import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { abrirLocal, comoPublico, comoUsuario, type Banco, type Consultavel, type Quem } from "../src/db/conexao";
import { SQL_PEDIR } from "../src/nucleo/satisfacao";
vi.mock("server-only", () => ({}));
let banco: Banco, nutri: Quem, sec: Quem, est: Quem, outra: Quem, pac: string, consulta: string;
const hash = (t: string) => createHash("sha256").update(t).digest("hex"), daqui = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const com = <T>(quem: Quem, f: (tx: Consultavel) => Promise<T>) => comoUsuario(banco, quem, f), q = (quem: Quem, sql: string, v: unknown[] = []) => com(quem, async (tx) => (await tx.query(sql, v)).rows);
const pub = async (sql: string, v: unknown[] = []) => comoPublico(banco, async (tx) => (await tx.query(sql, v)).rows);
const abrir = async (id: string): Promise<Quem> => ({ usuarioId: id, consultorioId: (await q({ usuarioId: id }, "select app.criar_consultorio($1, 'CRN 0000') id", [`Consultório ${id}`]))[0]!.id as string });
beforeAll(async () => {
  banco = await abrirLocal();
  for (const p of ["ana", "sol", "eva", "ines"]) await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [p, `${p}@teste.test`]));
  nutri = await abrir("ana"); outra = await abrir("ines");
  const convidar = async (id: string, f: string): Promise<Quem> => { await q(nutri, "select app.criar_convite($1, 'equipe', $2, $3, null, '{}', $4)", [`${id}@teste.test`, daqui(90), hash(id), f === "secretaria" ? RECEPCAO : ATENDIMENTO]); await q({ usuarioId: id }, "select app.aceitar_convite($1, '2026-12')", [hash(id)]); return { usuarioId: id, consultorioId: nutri.consultorioId }; };
  sec = await convidar("sol", "secretaria"); est = await convidar("eva", "estagiaria");
  pac = (await q(nutri, "insert into app.paciente (consultorio_id, nome, criado_por) values ($1,'Pessoa Fictícia',$2) returning id", [nutri.consultorioId, nutri.usuarioId]))[0]!.id as string;
  await q(nutri, "insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, criado_por) values ($1,$2,'retorno','presencial',now() - interval '2 days', now() - interval '47 hours', $3)", [nutri.consultorioId, pac, nutri.usuarioId]);
  consulta = (await q(nutri, "select id from app.consulta"))[0]!.id as string;
}, 60_000);

describe("pesquisa de satisfação", () => {
  it("só abre depois da consulta, e só a nutricionista pede", async () => {
    await expect(q(nutri, "select app.criar_link($1,'pesquisa',$2,$3,24)", [pac, consulta, hash("cedo")])).rejects.toThrow(/nao_encontrado/);
    expect(await q(nutri, SQL_PEDIR)).toHaveLength(0);
    await q(nutri, "update app.consulta set situacao = 'realizada' where id = $1", [consulta]);
    expect(await q(nutri, SQL_PEDIR)).toMatchObject([{ alvo: consulta, motivo: "consulta", enviado: false }]);
    await expect(q(sec, "select app.criar_link($1,'pesquisa',$2,$3,24)", [pac, consulta, hash("sec")])).rejects.toThrow(/sem_permissao/);
    await expect(q(outra, "select app.criar_link($1,'pesquisa',$2,$3,24)", [pac, consulta, hash("fora")])).rejects.toThrow(/nao_encontrado/);
  });
  it("responde uma vez, com nota de 1 a 5", async () => {
    await q(nutri, "select app.criar_link($1,'pesquisa',$2,$3,24)", [pac, consulta, hash("cod")]);
    expect((await pub("select app.publico_abrir($1,'pesquisa') v", [hash("cod")]))[0]!.v).toMatchObject({ paciente: "Pessoa", motivo: "consulta", usado: false });
    expect((await pub("select app.publico_abrir($1,'documento') v", [hash("cod")]))[0]!.v).toBeNull();
    await expect(pub("select app.publico_avaliar($1,6,3,'')", [hash("cod")])).rejects.toThrow();
    expect((await pub("select app.publico_avaliar($1,5,4,'Gostei') v", [hash("cod")]))[0]!.v).toBe(true);
    expect((await pub("select app.publico_avaliar($1,1,1,'De novo') v", [hash("cod")]))[0]!.v).toBe(false);
    expect((await pub("select app.publico_avaliar($1,1,1,'') v", [hash("inventado")]))[0]!.v).toBe(false);
    await expect(q(nutri, "select app.criar_link($1,'pesquisa',$2,$3,24)", [pac, consulta, hash("dois")])).rejects.toThrow(/nao_encontrado/);
  });
  it("só a nutricionista do consultório lê, e ninguém muda a resposta", async () => {
    expect(await q(nutri, "select atendimento, rotina, comentario from app.satisfacao")).toEqual([{ atendimento: 5, rotina: 4, comentario: "Gostei" }]);
    for (const x of [sec, est, outra]) expect(await q(x, "select 1 from app.satisfacao")).toHaveLength(0);
    await expect(q(nutri, "update app.satisfacao set atendimento = 1")).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "delete from app.satisfacao")).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "insert into app.satisfacao (consultorio_id, paciente_id, motivo, alvo_id, atendimento, rotina, criado_por) values ($1,$2,'consulta',gen_random_uuid(),5,5,$3)", [nutri.consultorioId, pac, nutri.usuarioId])).rejects.toThrow(/permission denied/);
    expect(await q(nutri, "update app.satisfacao set lida_em = now() returning id")).toHaveLength(1);
    expect(await q(sec, "update app.satisfacao set lida_em = null returning id").catch(() => [])).toHaveLength(0);
    expect(await q(nutri, SQL_PEDIR)).toHaveLength(0);
  });
});
describe("relatório de evolução", () => {
  let id: string;
  it("só a nutricionista escreve e lê", async () => {
    for (const x of [sec, est, outra]) await expect(q(x, "insert into app.relatorio (consultorio_id, paciente_id, inicio, fim, criado_por) values ($1,$2,'2026-01-01','2026-12-31',$3)", [x.consultorioId, pac, x.usuarioId])).rejects.toThrow();
    id = (await q(nutri, "insert into app.relatorio (consultorio_id, paciente_id, inicio, fim, conquistas, mensagem, criado_por) values ($1,$2,$4,$5,$6,'Parabéns!',$3) returning id", [nutri.consultorioId, pac, nutri.usuarioId, daqui(-200), daqui(0), "- Café da manhã\nMais disposição"]))[0]!.id as string;
    for (const x of [sec, est, outra]) expect(await q(x, "select 1 from app.relatorio")).toHaveLength(0);
  });
  it("junta gráficos, medidas e conquistas, e vira PDF e Word", async () => {
    for (const [d, peso, cintura, g, m] of [[-180, 80, 95, 34, "bioimpedancia"], [-90, 77, 91, 32, "bioimpedancia"], [-5, 75.5, 88, 30.5, "bioimpedancia"]] as const)
      await q(nutri, "insert into app.avaliacao (consultorio_id, criado_por, paciente_id, data, medidas, metodo, gordura) values ($1,$2,$3,$4,$5,$6,$7)", [nutri.consultorioId, nutri.usuarioId, pac, daqui(d), JSON.stringify({ peso, altura: 165, c_cintura: cintura, bio_gordura: g }), m, g]);
    const { montarRelatorio } = await import("../src/servidor/relatorio"), { paraPDF, paraWord } = await import("../src/servidor/folha");
    const f = await com(nutri, (tx) => montarRelatorio(tx, id)), graficos = f.blocos.flatMap((b) => (b.t === "grafico" ? [b.titulo] : []));
    expect(graficos).toEqual(["Peso", "Cintura", "Gordura corporal, por bioimpedância"]);
    expect(f.blocos).toContainEqual({ t: "lista", itens: ["Café da manhã", "Mais disposição"] }); expect(f.blocos).toContainEqual({ t: "lista", itens: ["1 consulta realizada"] });
    const marca = { consultorio: "Teste", profissional: "Nutri", registro: "CRN 0", contato: null, endereco: null, ajustes: {} }, img = { logo: null, assinatura: null, fotos: {} };
    expect((await paraPDF(f, marca, img)).subarray(0, 5).toString()).toBe("%PDF-"); expect((await paraWord(f, marca, img)).subarray(0, 2).toString()).toBe("PK");
    if (process.env.SALVAR_PDF) (await import("node:fs")).writeFileSync(process.env.SALVAR_PDF, await paraPDF(f, marca, img));
  });
  it("com o combinado de não falar de peso, peso não aparece em lugar nenhum", async () => {
    await q(nutri, "insert into app.cuidado (consultorio_id, criado_por, paciente_id, sem_peso) values ($1,$2,$3,true)", [nutri.consultorioId, nutri.usuarioId, pac]);
    const { montarRelatorio } = await import("../src/servidor/relatorio"), f = await com(nutri, (tx) => montarRelatorio(tx, id));
    expect(JSON.stringify(f.blocos)).not.toMatch(/peso|IMC|75,5|\bkg\b/i); expect(JSON.stringify(f.blocos)).toContain("Cintura");
  });
  it("entrega fica no espaço do paciente; o de outro consultório não sai", async () => {
    await expect(q(outra, "select app.entregar($1,'relatorio',$2,'x','{}')", [pac, id])).rejects.toThrow(/nao_encontrado/);
    await expect(q(est, "select app.entregar($1,'relatorio',$2,'x','{}')", [pac, id])).rejects.toThrow(/sem_permissao/);
    await q(nutri, "select app.entregar($1,'relatorio',$2,'Relatório','{}')", [pac, id]);
    expect(await q(nutri, "select 1 from app.entrega where tipo = 'relatorio'")).toHaveLength(1);
  });
  it("remédio em uso não chega à secretária", async () => {
    await q(nutri, "update app.cuidado set medicamentos = $2 where paciente_id = $1", [pac, JSON.stringify([{ id: "varfarina", nome: "Varfarina" }])]);
    expect(await q(sec, "select 1 from app.cuidado")).toHaveLength(0); expect(await q(est, "select medicamentos from app.cuidado")).toHaveLength(1);
    await expect(q(nutri, "update app.cuidado set sem_medicamento = true where paciente_id = $1", [pac])).rejects.toThrow(/cuidado_remedio_check/);
  });
});
