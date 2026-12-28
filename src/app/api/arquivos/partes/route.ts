import { randomUUID } from "node:crypto";
import { z } from "zod";
import { LIMITES, MB, PEDACO, conferir, deposito, guardarArquivo, nomeLimpo, type Ficha } from "@/servidor/arquivos";
import { comPedido, mesmaOrigem, negar } from "@/servidor/rota";

export const maxDuration = 60;
const Abrir = z.object({ categoria: z.enum(Object.keys(LIMITES) as [string]), paciente: z.uuid().nullable(), avaliacao: z.uuid().nullable(), nome: z.string().max(400), tamanho: z.number().int().min(1) });
const Juntar = z.object({ juntar: z.uuid() });
const falhou = (e: unknown) => { console.error("falha no envio em partes", (e as { code?: string }).code ?? ""); return negar(403, /muitos_envios/.test(String((e as Error).message)) ? "Muitos arquivos grandes hoje. Tente de novo amanhã." : "Não foi possível guardar o arquivo."); };

/** Abre um envio, ou junta os pedaços de um envio completo. */
export async function POST(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  const corpo = await r.json().catch(() => null), j = Juntar.safeParse(corpo);
  if (j.success) return juntar(j.data.juntar);
  const a = Abrir.safeParse(corpo);
  if (!a.success) return negar(400, "Escolha um arquivo.");
  const lim = LIMITES[a.data.categoria]!;
  if (a.data.tamanho > lim.mb * MB) return negar(413, `O arquivo passa de ${lim.mb} MB.`);
  try {
    const partes = Math.ceil(a.data.tamanho / PEDACO);
    const envio = await comPedido(async (tx, q) => (await tx.query<{ id: string }>("insert into app.envio (consultorio_id, criado_por, paciente_id, avaliacao_id, categoria, nome, tamanho, partes) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id",
      [q.consultorioId, q.usuarioId, a.data.paciente, a.data.avaliacao, a.data.categoria, nomeLimpo(a.data.nome), a.data.tamanho, partes])).rows[0]!.id);
    return envio ? Response.json({ envio, partes, pedaco: PEDACO }) : negar(401, "Entre de novo para continuar.");
  } catch (e) { return falhou(e); }
}
/** Recebe um pedaço. Repetir o mesmo número troca o pedaço, e por isso uma falha de rede pode ser tentada de novo. */
export async function PUT(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  const u = new URL(r.url), envio = u.searchParams.get("envio"), n = Number(u.searchParams.get("n"));
  if (!z.uuid().safeParse(envio).success || !Number.isInteger(n) || n < 0 || n > 19) return negar(400, "Pedido inválido.");
  if (Number(r.headers.get("content-length") ?? Infinity) > PEDACO) return negar(413, "Pedaço grande demais.");
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (!bytes.length || bytes.length > PEDACO) return negar(413, "Pedaço grande demais.");
  const chave = randomUUID();
  try {
    const antigo = await comPedido(async (tx) => {
      const velho = (await tx.query<{ chave: string }>("select chave from app.envio_parte where envio_id = $1 and n = $2 for update", [envio, n])).rows[0]?.chave ?? "";
      await tx.query("insert into app.envio_parte (envio_id, n, chave, tamanho) values ($1,$2,$3,$4) on conflict (envio_id, n) do update set chave = excluded.chave, tamanho = excluded.tamanho", [envio, n, chave, bytes.length]);
      await deposito().guardar(chave, bytes, "application/octet-stream");
      return velho;
    });
    if (antigo === null) return negar(401, "Entre de novo para continuar.");
    if (antigo) await deposito().apagar(antigo);
    return Response.json({ ok: true });
  } catch (e) { return falhou(e); }
}
async function juntar(envio: string) {
  try {
    const d = await comPedido(async (tx) => ({
      e: (await tx.query<Ficha & { tamanho: number; partes: number }>("select categoria, nome, paciente_id paciente, avaliacao_id avaliacao, tamanho, partes from app.envio where id = $1", [envio])).rows[0],
      p: (await tx.query<{ chave: string; tamanho: number }>("select chave, tamanho from app.envio_parte where envio_id = $1 order by n", [envio])).rows,
    }));
    if (!d) return negar(401, "Entre de novo para continuar.");
    if (!d.e || d.p.length !== d.e.partes || d.p.reduce((s, x) => s + x.tamanho, 0) !== d.e.tamanho) return negar(409, "O envio ficou incompleto. Tente de novo.");
    const e = d.e, bytes = new Uint8Array(e.tamanho); let i = 0;
    for (const b of await Promise.all(d.p.map((x) => deposito().ler(x.chave)))) { bytes.set(b, i); i += b.length; }
    const c = conferir(e.categoria, bytes);
    const id = await comPedido(async (tx, q) => {
      // Só um pedido consegue fechar o envio: o segundo não encontra mais a linha.
      if (!(await tx.query("delete from app.envio where id = $1 returning id", [envio])).rows[0]) throw new Error("envio_fechado");
      return "erro" in c ? "" : guardarArquivo(tx, q, e, bytes, c.mime);
    });
    for (const x of d.p) await deposito().apagar(x.chave);
    return "erro" in c ? negar(c.status, c.erro) : Response.json({ id, nome: e.nome, mime: c.mime });
  } catch (e) { return falhou(e); }
}
