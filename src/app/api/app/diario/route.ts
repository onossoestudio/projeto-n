import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzir } from "@/servidor/acao";
import { conferir, deposito, PEDACO, semDadosEscondidos } from "@/servidor/arquivos";
import { pedidoPaciente } from "@/servidor/paciente";
import { mesmaOrigem, negar } from "@/servidor/rota";

const Porcoes = z.array(z.object({ nome: z.string().trim().min(1).max(240), quanto: z.string().trim().max(120), plano: z.string().max(400).nullable(), nao: z.boolean() })).max(40);
const Dados = z.object({ id: z.uuid().or(z.literal("")), categoria: z.enum(["refeicao", "exercicio", "outro"]), refeicao: z.string().trim().max(80), comentario: z.string().trim().max(1000), quando: z.iso.datetime(), porcoes: Porcoes, sem_foto: z.boolean() });
const lista = (t: string): unknown => { try { return t ? JSON.parse(t) : []; } catch { return null; } };
/** Cria um registro ou corrige um que já existe, quando vem o número dele. Quem confere o dono e o prazo é o banco. */
export async function POST(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  if (Number(r.headers.get("content-length") ?? Infinity) > PEDACO + 60_000) return negar(413, "A foto é grande demais.");
  const f = await r.formData().catch(() => null), foto = f?.get("foto"), t = (k: string) => String(f?.get(k) ?? "");
  const d = Dados.safeParse({ id: t("id"), categoria: t("categoria"), refeicao: t("refeicao"), comentario: t("comentario"), quando: t("quando"), porcoes: lista(t("porcoes")), sem_foto: t("sem_foto") === "sim" });
  if (!d.success) return negar(400, "Confira os campos.");
  const v = d.data, tem = foto instanceof File && foto.size > 0, refeicao = v.categoria === "refeicao" ? v.refeicao : "", porcoes = v.categoria === "refeicao" ? v.porcoes : [];
  if (!v.id && !tem && !v.comentario && !refeicao && !porcoes.length) return negar(400, "Diga o que comeu, escreva um comentário ou coloque uma foto.");
  let bytes: Uint8Array | null = null, meta: { mime: string; tamanho: number; chave: string } | null = null;
  if (tem) {
    bytes = semDadosEscondidos(new Uint8Array(await foto.arrayBuffer()));
    const c = conferir("foto_refeicao", bytes);
    if ("erro" in c) return negar(c.status, c.erro === "Este tipo de arquivo não é aceito aqui." ? "Use uma foto em JPG, PNG ou WebP." : c.erro);
    meta = { mime: c.mime, tamanho: bytes.length, chave: randomUUID() };
  }
  try {
    const feito = await pedidoPaciente(async (tx) => {
      const x = [refeicao, v.comentario, v.quando, JSON.stringify(porcoes), meta && JSON.stringify(meta)];
      const velha = v.id ? (await tx.query<{ c: string | null }>("select app.pac_editar_registro($1, $2, $3, $4, $5, $6, $7) c", [v.id, ...x, v.sem_foto])).rows[0]!.c
        : (await tx.query("select app.pac_registrar($1, $2, $3, null, $4, $6, $5)", [v.categoria, ...x]), null);
      if (meta) await deposito().guardar(meta.chave, bytes!, meta.mime); // falhou aqui, o registro também é desfeito
      return { velha };
    });
    if (!feito) return negar(401, "Entre de novo para continuar.");
    if (feito.velha) await deposito().apagar(feito.velha).catch(() => console.error("foto antiga ficou no depósito"));
    revalidatePath("/app", "layout");
    return Response.json({ ok: true });
  } catch (e) {
    if (/registro_diz_algo/.test(`${(e as { constraint?: string }).constraint ?? ""}${(e as Error).message}`)) return negar(400, "Diga o que comeu, escreva um comentário ou coloque uma foto.");
    return negar(400, traduzir(e).erro!);
  }
}
