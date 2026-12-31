import { RECEPCAO } from "./papeis";
import { createHash, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { abrirLocal, comoRotina, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
let banco: Banco, nutri: Quem, sec: Quem, outra: Quem;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
type L = Record<string, unknown>;
const q = (quem: Quem, sql: string, v: unknown[] = []) => comoUsuario(banco, quem, async (tx) => (await tx.query(sql, v)).rows as L[]);
const cru = (sql: string, v: unknown[] = []) => banco.transacao(async (tx) => { await tx.query("set local role postgres"); return (await tx.query(sql, v)).rows as L[]; });
/** Insere direto no banco, com os campos de sempre preenchidos. */
const por = async (tabela: string, campos: L, casa = nutri.consultorioId!) => { const c: L = { consultorio_id: casa, criado_por: "ana", ...campos }, k = Object.keys(c); return (await cru(`insert into app.${tabela} (${k.join(",")}) values (${k.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(c)))[0]!.id as string; };
const existe = async (tabela: string, id: string) => (await cru(`select 1 from app.${tabela} where id = $1`, [id])).length === 1;
const apaga = async (quem: Quem, ...itens: [string, string][]) => (await q(quem, "select * from app.esvaziar_lixeira($1::jsonb)", [JSON.stringify(itens.map(([tabela, id]) => ({ tabela, id })))]))[0]!;
const lixo = { arquivado_em: new Date() }, velho = { arquivado_em: new Date(Date.now() - 31 * 864e5) }, quase = { arquivado_em: new Date(Date.now() - 29 * 864e5) };
const arquivo = (mais: L) => por("arquivo", { categoria: "anexo", nome: "a.pdf", mime: "application/pdf", tamanho: 10, chave: randomUUID(), ...mais });
const grupo = (mais: L) => por("grupo_equivalente", { nome: `G ${randomUUID()}`, itens: "[]", ...mais });
beforeAll(async () => {
  banco = await abrirLocal();
  for (const p of ["ana", "sol", "eva"]) await cru("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [p, `${p}@teste.test`]);
  const casa = async (u: string) => (await q({ usuarioId: u }, "select app.criar_consultorio('Casa', 'CRN 0000') id"))[0]!.id as string;
  nutri = { usuarioId: "ana", consultorioId: await casa("ana") }; outra = { usuarioId: "eva", consultorioId: await casa("eva") }; sec = { usuarioId: "sol", consultorioId: nutri.consultorioId };
  await q(nutri, "select app.criar_convite('sol@teste.test', 'equipe', null, $1, null, '{}', $2)", [hash("sol"), [...RECEPCAO, "lixeira"]]); await q({ usuarioId: "sol" }, "select app.aceitar_convite($1, '2026-12')", [hash("sol")]);
});
describe("excluir de vez", () => {
  it("só a nutricionista, só no consultório dela e só o que está na Lixeira", async () => {
    const g = await grupo(lixo), vivo = await grupo({});
    await expect(apaga(sec, ["grupo_equivalente", g])).rejects.toThrow(/sem_permissao/);
    expect((await apaga(outra, ["grupo_equivalente", g])).apagados).toBe(0);
    expect((await apaga(nutri, ["grupo_equivalente", vivo])).apagados).toBe(0);
    await expect(apaga(nutri, ["membro", g])).rejects.toThrow(/nao_encontrado/);
    for (const f of ["app.apagar_linhas('app.paciente', '{}')", `app.apagar_da_lixeira('nota', '${g}', '${nutri.consultorioId}')`, "app.rotina_lixeira()"]) await expect(q(nutri, `select ${f}`)).rejects.toThrow(/permission denied/);
    expect(await existe("grupo_equivalente", g)).toBe(true);
    expect(await apaga(nutri, ["grupo_equivalente", g])).toEqual({ apagados: 1, ficaram: 0, chaves: [] });
    expect([await existe("grupo_equivalente", g), await existe("grupo_equivalente", vivo)]).toEqual([false, true]);
  });
  it("alimento usado num plano fica; saindo os dois juntos, vai", async () => {
    const p = await por("paciente", { nome: "Do plano" }), a = await por("alimento", { nome: "Bolo", fonte: "Meu", nutrientes: "{}", ...lixo });
    const l = await por("plano", { paciente_id: p, nome: "Plano A", conteudo: JSON.stringify({ x: [{ tipo: "alimento", id: a }] }), ...lixo });
    expect((await q(nutri, "select app.lixeira_em_uso() id")).map((x) => x.id)).toEqual([a]);
    expect(await apaga(nutri, ["alimento", a])).toMatchObject({ apagados: 0, ficaram: 1 });
    expect(await apaga(nutri, ["alimento", a], ["plano", l])).toMatchObject({ apagados: 2, ficaram: 0 });
    expect([await existe("alimento", a), await existe("plano", l), await existe("paciente", p)]).toEqual([false, false, true]);
  });
  it("paciente sai com tudo o que é dele; o recebido fica no financeiro sem o nome", async () => {
    const p = await por("paciente", { nome: "Some Inteira" }), fica = await por("paciente", { nome: "Outra Pessoa" });
    const n = await por("nota", { paciente_id: p, texto: "oi" }), chave = randomUUID(), f = await arquivo({ paciente_id: p, chave });
    const servico = await por("programa", { nome: "3 meses", valor: 100, consultas: 1, validade_dias: 90 });
    const c = await por("consulta", { paciente_id: p, tipo: "retorno", modalidade: "presencial", inicio: new Date("2026-01-05T12:00Z"), fim: new Date("2026-01-05T13:00Z") }), pp = await por("programa_paciente", { paciente_id: p, programa_id: servico, nome: "3 meses", consultas: 1, intervalo_dias: 30, falta_desconta: false, valor: 100, inicio: "2026-01-01", fim: "2026-04-01" });
    await cru("insert into app.programa_uso (consultorio_id, consulta_id, paciente_id, programa_paciente_id) values ($1, $2, $3, $4)", [nutri.consultorioId, c, p, pp]); await cru("insert into app.sinal_chamada (consulta_id, de, dados) values ($1, 'consultorio', '{}')", [c]);
    const conta = (m: L) => por("lancamento", { tipo: "entrada", descricao: "Consulta de Some Inteira", valor: 100, vencimento: "2026-01-05", ...m });
    const pago = await conta({ paciente_id: p, consulta_id: c, programa_paciente_id: pp, pago_em: "2026-01-05", forma: "pix" }), aberto = await conta({ paciente_id: p }), alheio = await conta({ paciente_id: fica });
    const nf = await por("nota", { paciente_id: fica, texto: "fica" });
    await q(nutri, "update app.paciente set arquivado_em = now(), excluido_em = now() where id = $1", [p]);
    const r = await apaga(nutri, ["paciente", p], ["nota", n]);
    expect(r).toMatchObject({ apagados: 1, ficaram: 0, chaves: [chave] });
    for (const [t, i] of [["paciente", p], ["nota", n], ["arquivo", f], ["consulta", c], ["programa_paciente", pp], ["lancamento", aberto]] as const) expect([t, await existe(t, i)]).toEqual([t, false]);
    expect((await cru("select paciente_id, consulta_id, descricao, valor::int from app.lancamento where id = $1", [pago]))[0]).toEqual({ paciente_id: null, consulta_id: null, descricao: "Recebimento de paciente excluído", valor: 100 });
    expect([await existe("lancamento", alheio), await existe("nota", nf)]).toEqual([true, true]);
    expect((await cru("select count(*)::int n from app.auditoria where acao = 'removeu' and alvo = 'paciente' and usuario_id = 'ana' and alvo_id = $1", [p]))[0]!.n).toBe(1);
  });
  it("quem usa o app não consegue tirar o paciente de um registro", async () => {
    const p = await por("paciente", { nome: "Fixa" }), l = await por("lancamento", { tipo: "entrada", descricao: "Consulta", valor: 10, vencimento: "2026-01-05", paciente_id: p });
    await expect(q(nutri, "update app.lancamento set paciente_id = null where id = $1", [l])).rejects.toThrow(/sem_permissao|permission denied/);
  });
  it("toda tabela ligada ao paciente é alcançado", async () => {
    // Nenhuma ligação com o paciente pode ser de um tipo que a exclusão não trata.
    expect((await cru("select conrelid::regclass::text t from pg_constraint where contype = 'f' and confrelid = 'app.paciente'::regclass and confdeltype <> 'a'"))).toEqual([]);
  });
});
describe("limpeza de 30 dias", () => {
  it("tira o vencido, devolve a chave do arquivo e poupa registro clínico, uso e ficha com conteúdo", async () => {
    const p = await por("paciente", { nome: "Com plano" }), chave = randomUUID();
    const g = await grupo(velho), novo = await grupo(quase), f = await arquivo({ paciente_id: p, chave, ...velho }), l = await por("plano", { paciente_id: p, nome: "Antigo", conteudo: "{}", ...velho });
    const fora = { arquivado_em: velho.arquivado_em, excluido_em: velho.arquivado_em }, vazia = await por("paciente", { nome: "Repetida", ...fora }), cheia = await por("paciente", { nome: "Cheia", ...fora }); await por("nota", { paciente_id: cheia, texto: "x" });
    const usado = await por("alimento", { nome: "Em uso", fonte: "Meu", nutrientes: "{}", ...velho }); await por("plano", { paciente_id: p, nome: "Vivo", conteudo: JSON.stringify([usado]) });
    const volta = () => comoRotina(banco, async (tx) => (await tx.query<{ chave: string }>("select chave from app.rotina_lixeira()")).rows.map((x) => x.chave));
    expect(await volta()).toEqual([chave]);
    expect([await existe("grupo_equivalente", g), await existe("arquivo", f), await existe("paciente", vazia)]).toEqual([false, false, false]);
    expect([await existe("grupo_equivalente", novo), await existe("plano", l), await existe("paciente", cheia), await existe("alimento", usado)]).toEqual([true, true, true, true]);
    expect(await volta()).toEqual([]);
  });
});
