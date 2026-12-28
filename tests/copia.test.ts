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
