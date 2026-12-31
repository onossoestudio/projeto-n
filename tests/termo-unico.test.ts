import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { abrirLocal, comoPublico, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { lacunas } from "../src/nucleo/documentos";
import { AUTORIZACOES, TERMO_UNICO, TIPOS_AUTORIZACAO, escolhas } from "../src/nucleo/termos";
let banco: Banco, nutri: Quem, n = 0;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const q = (quem: Quem, sql: string, v: unknown[] = []) => comoUsuario(banco, quem, async (tx) => (await tx.query(sql, v)).rows as Record<string, unknown>[]);
const pub = (sql: string, v: unknown[] = []) => comoPublico(banco, async (tx) => (await tx.query(sql, v)).rows as Record<string, unknown>[]);
const pessoa = async (nasc: string | null) => (await q(nutri, "insert into app.paciente (consultorio_id, nome, nascimento, criado_por) values ($1, 'Pessoa', $2, 'ana') returning id", [nutri.consultorioId, nasc]))[0]!.id as string;
/** Cria, emite e devolve o código do link. */
async function termo(p: string, autorizacoes: string[] | null = [...TIPOS_AUTORIZACAO]) {
  const d = (await q(nutri, "insert into app.documento (consultorio_id, paciente_id, categoria, titulo, texto, autorizacoes, criado_por) values ($1,$2,'termo','Termo',$3,$4,'ana') returning id", [nutri.consultorioId, p, TERMO_UNICO, autorizacoes]))[0]!.id as string, c = `codigo-${++n}`;
  await q(nutri, "select app.emitir_documento($1, $2)", [d, `ABCDEFGHJK${"ABCDEFGH"[n]}2`]);
  await q(nutri, "select app.criar_link($1, 'documento', $2, $3, 72)", [p, d, hash(c)]);
  return { d, c };
}
const aceitar = async (c: string, l: string[], nome = "Pessoa Inteira") => (await pub("select app.publico_aceitar($1, $2, $3) v", [hash(c), nome, l]))[0]!.v;
const vale = async (p: string) => (await q(nutri, "select tipo from app.termo_aceite where paciente_id = $1 and revogado_em is null order by tipo", [p])).map((x) => x.tipo);
beforeAll(async () => {
  banco = await abrirLocal();
  await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ('ana', 'ana', 'ana@teste.test', true, true)"));
  nutri = { usuarioId: "ana", consultorioId: (await q({ usuarioId: "ana" }, "select app.criar_consultorio('Casa', 'CRN 0000') id"))[0]!.id as string };
});
describe("termo único", () => {
  it("cada escolha vira uma autorização, e só ela", async () => {
    const p = await pessoa("1990-01-01"), { d, c } = await termo(p);
    expect((await pub("select app.publico_abrir($1, 'documento') v", [hash(c)]))[0]!.v).toMatchObject({ autorizacoes: [...TIPOS_AUTORIZACAO], aceito_autorizacoes: null });
    expect(await aceitar(c, ["teleconsulta", "uso_de_ia"])).toBe(true);
    expect(await vale(p)).toEqual(["teleconsulta", "uso_de_ia"]);
    expect((await q(nutri, "select app.teleconsulta_liberada($1) t, app.consentiu($1, 'gravacao_online') g", [p]))[0]).toEqual({ t: true, g: false });
    expect(await aceitar(c, ["gravacao_online"])).toBe(false); expect(await vale(p)).toEqual(["teleconsulta", "uso_de_ia"]);
    await q(nutri, "select app.anular_documento($1)", [d]); expect(await vale(p)).toEqual([]);
  });
  it("a escolha nova troca a antiga, e a antiga fica no histórico", async () => {
    const p = await pessoa("1990-01-01");
    await q(nutri, "insert into app.termo_aceite (consultorio_id, paciente_id, tipo, versao, meio, registrado_por) values ($1,$2,'gravacao_online','2026-12','verbal','ana')", [nutri.consultorioId, p]);
    const { c } = await termo(p); expect(await aceitar(c, [])).toBe(true); expect(await vale(p)).toEqual([]);
    expect(await q(nutri, "select 1 from app.termo_aceite where paciente_id = $1", [p])).toHaveLength(1);
  });
  it("menor de 16: vale com o nome de quem responde; sem nascimento, nada é liberado", async () => {
    const m = await pessoa(`${new Date().getFullYear() - 10}-01-01`), s = await pessoa(null), a = await termo(m), b = await termo(s);
    await aceitar(a.c, ["teleconsulta"], "Mãe Responsável"); await aceitar(b.c, ["teleconsulta"]);
    expect((await q(nutri, "select responsavel_nome n, meio, documento_id d from app.termo_aceite where paciente_id = $1", [m]))[0]).toEqual({ n: "Mãe Responsável", meio: "link", d: a.d });
    expect([(await q(nutri, "select app.teleconsulta_liberada($1) t", [m]))[0]!.t, (await q(nutri, "select app.teleconsulta_liberada($1) t", [s]))[0]!.t]).toEqual([true, false]);
  });
  it("documento comum não libera nada, e a lista não muda depois de criada", async () => {
    const p = await pessoa("1990-01-01"), { d, c } = await termo(p, null);
    expect(await aceitar(c, ["uso_de_ia"])).toBe(false); expect(await aceitar(c, [])).toBe(true); expect(await vale(p)).toEqual([]);
    await expect(q(nutri, "update app.documento set autorizacoes = '{uso_de_ia}' where id = $1", [d])).rejects.toThrow(/permission denied|permissão/);
  });
  it("o texto sai pronto para emitir e fala das quatro", () => {
    expect(lacunas(TERMO_UNICO)).toEqual([]); for (const [nome] of Object.values(AUTORIZACOES)) expect(TERMO_UNICO).toContain(`- ${nome}:`);
    expect(escolhas(["teleconsulta", "uso_de_ia"], ["uso_de_ia"])).toBe(" Autorizou: uso de inteligência artificial. Não autorizou: teleconsulta."); expect(escolhas(null, null)).toBe("");
  });
});
