import { beforeAll, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const alvo = vi.hoisted(() => ({ quem: null as unknown, banco: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: (u: string) => { throw new Error(`IR ${u}`); } }));
vi.mock("../src/servidor/contexto", async () => {
  const { comoUsuario } = await import("../src/db/conexao");
  return { dados: (t: (tx: unknown, q: unknown) => Promise<unknown>) => comoUsuario(alvo.banco as Banco, alvo.quem as Quem, (tx) => t(tx, alvo.quem)) };
});
vi.mock("../src/servidor/banco", () => ({ banco: async () => alvo.banco }));
import { abrirLocal, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { novo } from "../src/servidor/acoes-ficha";

let banco: Banco, nutri: Quem, paciente: string;
const q = (sql: string, v: unknown[] = []) => comoUsuario(banco, nutri, async (tx) => (await tx.query(sql, v)).rows as Record<string, never>[]);
const avaliar = (data: string, medidas: object, metodo: string, gordura: number | null) => q("insert into app.avaliacao (consultorio_id, criado_por, paciente_id, data, medidas, metodo, gordura) values ($1,$2,$3,$4,$5,$6,$7)", [nutri.consultorioId, nutri.usuarioId, paciente, data, JSON.stringify(medidas), metodo, gordura]);
beforeAll(async () => {
  alvo.banco = banco = await abrirLocal();
  await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ('calc', 'Calc', 'calc@teste.test', true, true)"));
  const c = (await comoUsuario(banco, { usuarioId: "calc", consultorioId: null } as unknown as Quem, async (tx) => (await tx.query<{ id: string }>("select app.criar_consultorio('Teste', 'Calc') id")).rows))[0]!.id;
  alvo.quem = nutri = { usuarioId: "calc", consultorioId: c } as Quem;
  paciente = (await q("insert into app.paciente (consultorio_id, nome, criado_por, sexo, nascimento) values ($1,'Pessoa',$2,'feminino','1990-01-01') returning id", [c, "calc"]))[0]!.id!;
}, 60000);
it("o cálculo novo usa o último peso medido, mesmo com uma avaliação em branco depois", async () => {
  await avaliar("2026-01-10", { peso: 70, altura: 165 }, "bioimpedancia", 30);
  await avaliar("2026-02-10", { altura: 165 }, "nenhum", null);
  const f = new FormData(); f.set("paciente", paciente); f.set("que", "calculo");
  await expect(novo({}, f)).rejects.toThrow(/IR/);
  const e = (await q("select entradas from app.calculo_energetico where paciente_id = $1", [paciente]))[0]!.entradas as unknown as { peso: number; altura: number; massaMagra: number };
  expect([e.peso, e.altura, e.massaMagra]).toEqual([70, 165, 49]);
});
