import { randomBytes } from "node:crypto";
import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { abrirLocal, comoRotina, comoUsuario, type Consultavel } from "../src/db/conexao";
import { restaurar } from "../src/db/restaurar";
import { abrirCofre, chaveDe, fechar } from "../src/nucleo/cofre";
import { tirarCopia } from "../src/servidor/copia";

it("a cópia sai, fecha, abre e volta igual em um banco novo", async () => {
  const a = await abrirLocal(), b = await abrirLocal();
  await a.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ('ana','ana','ana@teste.test',true,true)"));
  await a.transacao((tx) => tx.query("insert into identidade.sessao (id, user_id, token, expires_at) values ('s','ana','segredo', now() + interval '1 day')"));
  const c = (await comoUsuario(a, { usuarioId: "ana" }, (tx) => tx.query<{ id: string }>("select app.criar_consultorio('Consultório', 'CRN 0000') id"))).rows[0]!.id, quem = { usuarioId: "ana", consultorioId: c };
  await comoUsuario(a, quem, (tx) => tx.query("insert into app.paciente (consultorio_id, nome, tags, criado_por) values ($1, 'Júlia ''Teste''', '{a,\"b c\"}', 'ana')", [c]));
  await expect(comoUsuario(a, quem, (tx) => tx.query("select app.rotina_copia('app.paciente')"))).rejects.toThrow(/permission denied/);
  await expect(comoRotina(a, (tx) => tx.query("select app.rotina_copia('identidade.sessao')"))).rejects.toThrow(/sem_permissao/);
  const copia = await comoRotina(a, tirarCopia), chave = chaveDe(randomBytes(32).toString("base64")), fechada = fechar(chave, Buffer.from(JSON.stringify(copia)));
  expect(fechada.includes("Júlia")).toBe(false); expect(JSON.stringify(copia)).not.toContain("segredo");
  expect(() => abrirCofre(randomBytes(32), fechada)).toThrow();
  const torta = Buffer.from(fechada); torta[40]! ^= 1; expect(() => abrirCofre(chave, torta)).toThrow();
  const lida = JSON.parse(abrirCofre(chave, fechada).toString("utf8")) as typeof copia;
  if (b.cliente.tipo !== "local") throw new Error();
  const p = b.cliente.pglite; await p.exec("reset role");
  await p.transaction((tx) => restaurar(tx as unknown as Consultavel, lida));
  await expect(p.transaction((tx) => restaurar(tx as unknown as Consultavel, lida))).rejects.toThrow(/já tem consultório/);
  await p.exec("set role app_servidor");
  const volta = await comoRotina(b, tirarCopia);
  for (const t of Object.keys(copia.tabelas)) expect(new Set(volta.tabelas[t]!.map((x) => JSON.stringify(x))), t).toEqual(new Set(copia.tabelas[t]!.map((x) => JSON.stringify(x))));
  // A auditoria segue numerando de onde parou.
  await comoUsuario(b, quem, (tx) => tx.query("insert into app.paciente (consultorio_id, nome, criado_por) values ($1, 'Depois', 'ana')", [c]));
  expect((await comoUsuario(b, quem, (tx) => tx.query("select 1 from app.paciente"))).rows).toHaveLength(2);
}, 60_000);

it("a cópia feita antes da equipe única volta com as mesmas permissões", async () => {
  const a = await abrirLocal(), b = await abrirLocal();
  for (const u of ["ana", "sara", "elisa"]) await a.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1,$1,$1 || '@teste.test',true,true)", [u]));
  const c = (await comoUsuario(a, { usuarioId: "ana" }, (tx) => tx.query<{ id: string }>("select app.criar_consultorio('Consultório', 'CRN 0000') id"))).rows[0]!.id;
  const copia = await comoRotina(a, tirarCopia), dona = copia.tabelas["app.membro"]![0] as Record<string, unknown>;
  const antigo = (usuario_id: string, funcao: string, restricoes: string[], liberacoes: string[]) => ({ ...dona, id: crypto.randomUUID(), usuario_id, funcao, restricoes, liberacoes });
  copia.tabelas["app.membro"]!.push(antigo("sara", "secretaria", ["recebimentos"], ["lixeira"]), antigo("elisa", "estagiaria", ["exames"], ["documentos"]));
  if (b.cliente.tipo !== "local") throw new Error();
  const p = b.cliente.pglite; await p.exec("reset role"); await p.transaction((tx) => restaurar(tx as unknown as Consultavel, JSON.parse(JSON.stringify(copia)))); await p.exec("set role app_servidor");
  const m = (await comoUsuario(b, { usuarioId: "ana", consultorioId: c }, (tx) => tx.query<{ usuario_id: string; funcao: string; restricoes: string[]; liberacoes: string[] }>("select usuario_id, funcao, restricoes, liberacoes from app.membro"))).rows, de = (u: string) => m.find((x) => x.usuario_id === u)!;
  expect(de("ana").funcao).toBe("nutricionista");
  expect([de("sara").funcao, de("sara").restricoes, [...de("sara").liberacoes].sort()]).toEqual(["equipe", [], ["agenda", "cadastro", "lixeira", "pre_consulta"]]);
  expect([de("elisa").funcao, [...de("elisa").liberacoes].sort()]).toEqual(["equipe", ["anamnese", "avaliacoes", "biblioteca", "diario", "documentos", "planos", "prontuario"]]);
}, 60_000);
