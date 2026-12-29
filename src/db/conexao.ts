import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import pg from "pg";

export type Linha = Record<string, unknown>;
export interface Consultavel {
  query<T extends Linha = Linha>(sql: string, valores?: unknown[]): Promise<{ rows: T[] }>;
}
/** Papel e identidade que valem só dentro da transação. Os nomes são fixos no código; só os valores vêm de fora. */
type Preparo = { papel: "app_usuario" | "app_publico" | "app_rotina" | "app_paciente"; ajustes?: Partial<Record<"app.usuario_id" | "app.consultorio_id" | "app.acesso_id", string>> };
const preparar = (p: Preparo, valor: (v: string) => string) => [`set local role ${p.papel}`, ...Object.entries(p.ajustes ?? {}).map(([k, v]) => `select set_config('${k}', ${valor(v)}, true)`)].join("; ");
export interface Banco {
  transacao<T>(tarefa: (tx: Consultavel) => Promise<T>, preparo?: Preparo): Promise<T>;
  /** Cliente cru, usado só pela camada de login. */
  cliente: { tipo: "local"; pglite: PGlite } | { tipo: "remoto"; pool: pg.Pool };
}

const PASTA = join(process.cwd(), "src/db/migracoes");

/** Banco local, sem instalação. Aplica as migrações como dono e depois vira app_servidor. */
export async function abrirLocal(pasta?: string): Promise<Banco> {
  if (pasta) mkdirSync(pasta, { recursive: true, mode: 0o700 });
  const db = await PGlite.create({ dataDir: pasta, extensions: { btree_gist } });
  await db.exec("create schema if not exists controle; create table if not exists controle.migracao (nome text primary key, em timestamptz default now())");
  const feitas = new Set((await db.query<{ nome: string }>("select nome from controle.migracao")).rows.map((l) => l.nome));
  for (const nome of readdirSync(PASTA).filter((n) => n.endsWith(".sql")).sort()) {
    if (feitas.has(nome)) continue;
    await db.transaction(async (tx) => {
      await tx.exec(readFileSync(join(PASTA, nome), "utf8"));
      await tx.query("insert into controle.migracao (nome) values ($1)", [nome]);
    });
  }
  await db.exec("set role app_servidor");
  return {
    cliente: { tipo: "local", pglite: db },
    transacao: (tarefa, preparo) => db.transaction(async (tx) => { if (preparo) await tx.exec(preparar(preparo, pg.escapeLiteral)); return tarefa(tx as unknown as Consultavel); }) as never,
  };
}

export function abrirRemoto(url: string): Banco {
  const pool = new pg.Pool({ connectionString: url, max: 5, ssl: { rejectUnauthorized: true, ca: process.env.BANCO_CA?.replace(/\\n/g, "\n") }, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 10_000, query_timeout: 30_000 });
  // Conexão parada que cai avisa por aqui. Sem quem escute, o processo inteiro terminaria.
  pool.on("error", (e) => console.error("conexão com o banco caiu", (e as { code?: string }).code ?? ""));
  return {
    cliente: { tipo: "remoto", pool },
    async transacao(tarefa, preparo) {
      const c = await pool.connect();
      let quebrada: Error | undefined;
      try {
        // Tudo numa ida só ao banco: são três viagens a menos em cada pedido.
        await c.query(preparo ? `begin; ${preparar(preparo, pg.escapeLiteral)}` : "begin");
        const saida = await tarefa(c as unknown as Consultavel);
        await c.query("commit");
        return saida;
      } catch (erro) {
        // Se nem desfazer deu, a conexão sai do uso: nada pode sobrar nela para o próximo pedido.
        await c.query("rollback").catch((e: Error) => { quebrada = e; });
        throw erro;
      } finally {
        c.release(quebrada);
      }
    },
  };
}

export type Quem = { usuarioId: string; consultorioId?: string };

/** Único caminho até os dados do consultório: assume o papel restrito e diz ao banco quem pede. */
export function comoUsuario<T>(banco: Banco, quem: Quem, tarefa: (tx: Consultavel) => Promise<T>): Promise<T> {
  return banco.transacao(tarefa, { papel: "app_usuario", ajustes: { "app.usuario_id": quem.usuarioId, "app.consultorio_id": quem.consultorioId ?? "" } });
}

/** Quem não tem conta: papel que não lê tabela nenhuma e só executa as funções publico_*. */
export function comoPublico<T>(banco: Banco, tarefa: (tx: Consultavel) => Promise<T>): Promise<T> {
  return banco.transacao(tarefa, { papel: "app_publico" });
}
/** Tarefas do relógio: papel que só executa as funções rotina_*. */
export function comoRotina<T>(banco: Banco, tarefa: (tx: Consultavel) => Promise<T>): Promise<T> {
  return banco.transacao(tarefa, { papel: "app_rotina" });
}
/** Paciente no próprio espaço: papel que não lê tabela nenhuma e só executa as funções pac_*. */
export function comoPaciente<T>(banco: Banco, quem: { usuarioId: string; acessoId?: string }, tarefa: (tx: Consultavel) => Promise<T>): Promise<T> {
  return banco.transacao(tarefa, { papel: "app_paciente", ajustes: { "app.usuario_id": quem.usuarioId, "app.acesso_id": quem.acessoId ?? "", "app.consultorio_id": "" } });
}
