import { RECEPCAO } from "./papeis";
import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { abrirLocal, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { LIXEIRA, sqlLixeira } from "../src/nucleo/lixeira";
let banco: Banco, nutri: Quem, sec: Quem, outra: Quem;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const q = (quem: Quem, sql: string, v: unknown[] = []) => comoUsuario(banco, quem, async (tx) => (await tx.query(sql, v)).rows as Record<string, unknown>[]);
const novo = async (nome: string) => (await q(nutri, "insert into app.paciente (consultorio_id, nome, criado_por) values ($1, $2, 'ana') returning id", [nutri.consultorioId, nome]))[0]!.id as string;
const EXCLUIR = "update app.paciente set arquivado_em = coalesce(arquivado_em, now()), excluido_em = now() where id = $1 and excluido_em is null returning id";
const VOLTAR = `update app.paciente set ${LIXEIRA.paciente!.volta} where id = $1 returning arquivado_em, excluido_em`;
beforeAll(async () => {
  banco = await abrirLocal();
  for (const p of ["ana", "sol", "eva"]) await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [p, `${p}@teste.test`]));
  const casa = async (u: string) => (await q({ usuarioId: u }, "select app.criar_consultorio('Casa', 'CRN 0000') id"))[0]!.id as string;
  nutri = { usuarioId: "ana", consultorioId: await casa("ana") }; outra = { usuarioId: "eva", consultorioId: await casa("eva") }; sec = { usuarioId: "sol", consultorioId: nutri.consultorioId };
  await q(nutri, "select app.criar_convite('sol@teste.test', 'equipe', null, $1, null, '{}', $2)", [hash("sol"), RECEPCAO]); await q({ usuarioId: "sol" }, "select app.aceitar_convite($1, '2026-12')", [hash("sol")]);
});
describe("excluir paciente", () => {
  it("vai para a Lixeira e volta; arquivado não aparece nela", async () => {
    const a = await novo("Ativa"), g = await novo("Guardada");
    await q(nutri, "update app.paciente set arquivado_em = now() where id = $1", [g]);
    expect(await q(nutri, sqlLixeira(["paciente"]))).toHaveLength(0);
    await q(nutri, EXCLUIR, [a]); await q(nutri, EXCLUIR, [g]);
    expect((await q(nutri, sqlLixeira(["paciente"]))).map((x) => x.titulo).sort()).toEqual(["Ativa", "Guardada"]);
    expect((await q(nutri, VOLTAR, [a]))[0]).toEqual({ arquivado_em: null, excluido_em: null });
    const v = (await q(nutri, VOLTAR, [g]))[0]!; expect(v.excluido_em).toBeNull(); expect(v.arquivado_em).not.toBeNull();
  });
  it("secretária arquiva, mas não exclui; só restaura com a chave da Lixeira", async () => {
    const p = await novo("Da equipe");
    await expect(q(sec, EXCLUIR, [p])).rejects.toThrow(/sem_permissao/);
    await q(nutri, EXCLUIR, [p]);
    await expect(q(sec, "update app.paciente set arquivado_em = null where id = $1", [p])).rejects.toThrow(/paciente_na_lixeira/);
    await expect(q(sec, VOLTAR, [p])).rejects.toThrow(/sem_permissao/);
    await q(nutri, "select app.definir_restricoes((select id from app.membro where usuario_id = 'sol'), '{}', array['cadastro', 'lixeira'])");
    expect(await q(sec, VOLTAR, [p])).toHaveLength(1);
    await expect(q(sec, "select app.apagar_paciente($1)", [p])).rejects.toThrow(/sem_permissao/);
  });
  it("encerra o acesso ao aplicativo", async () => {
    const p = await novo("Com app");
    await q(nutri, "select app.convidar_app($1, 'app@teste.test', $2, null)", [p, hash("app")]);
    expect(await q(nutri, "select 1 from app.acesso_app where paciente_id = $1 and revogado_em is null", [p])).toHaveLength(1);
    await q(nutri, EXCLUIR, [p]);
    expect(await q(nutri, "select 1 from app.acesso_app where paciente_id = $1 and revogado_em is null", [p])).toHaveLength(0);
  });
  it("não exclui com consulta marcada", async () => {
    const p = await novo("Com consulta");
    await q(nutri, "insert into app.consulta (consultorio_id, paciente_id, criado_por, tipo, modalidade, inicio, fim) values ($1, $2, 'ana', 'retorno', 'presencial', now() + interval '2 days', now() + interval '2 days 1 hour')", [nutri.consultorioId, p]);
    await expect(q(nutri, EXCLUIR, [p])).rejects.toThrow(/consulta_futura/);
  });
  it("só apaga de vez a ficha sem registro, na Lixeira e no próprio consultório", async () => {
    const vazia = await novo("Repetida"), cheia = await novo("Com nota");
    await q(nutri, "insert into app.nota (consultorio_id, paciente_id, texto, criado_por) values ($1, $2, 'oi', 'ana')", [nutri.consultorioId, cheia]);
    await expect(q(nutri, "select app.apagar_paciente($1)", [vazia])).rejects.toThrow(/nao_encontrado/);
    await q(nutri, EXCLUIR, [vazia]); await q(nutri, EXCLUIR, [cheia]);
    const livres = (await q(nutri, "select app.pacientes_sem_registro() id")).map((x) => x.id);
    expect([livres.includes(vazia), livres.includes(cheia)]).toEqual([true, false]);
    expect(await q(outra, "select app.pacientes_sem_registro() id")).toHaveLength(0);
    await expect(q(outra, "select app.apagar_paciente($1)", [vazia])).rejects.toThrow(/nao_encontrado/);
    await expect(q(nutri, "select app.apagar_paciente($1)", [cheia])).rejects.toThrow(/paciente_com_registro/);
    await q(nutri, "select app.apagar_paciente($1)", [vazia]);
    expect(await q(nutri, "select 1 from app.paciente where id = $1", [vazia])).toHaveLength(0);
  });
});
