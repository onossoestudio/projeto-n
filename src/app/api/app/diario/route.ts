import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzir } from "@/servidor/acao";
import { conferir, deposito, PEDACO, semDadosEscondidos } from "@/servidor/arquivos";
import { pedidoPaciente } from "@/servidor/paciente";
import { mesmaOrigem, negar } from "@/servidor/rota";

const Dados = z.object({ categoria: z.enum(["refeicao", "exercicio", "outro"]), refeicao: z.string().trim().max(80), comentario: z.string().trim().max(1000), quando: z.iso.datetime() });
export async function POST(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  if (Number(r.headers.get("content-length") ?? Infinity) > PEDACO + 20_000) return negar(413, "A foto é grande demais.");
  const f = await r.formData().catch(() => null), foto = f?.get("foto"), t = (k: string) => String(f?.get(k) ?? "");
  const d = Dados.safeParse({ categoria: t("categoria"), refeicao: t("refeicao"), comentario: t("comentario"), quando: t("quando") });
  if (!d.success) return negar(400, "Confira os campos.");
  const tem = foto instanceof File && foto.size > 0;
  if (!tem && !d.data.comentario) return negar(400, "Coloque uma foto ou escreva um comentário.");
  let bytes: Uint8Array | null = null, meta: { mime: string; tamanho: number; chave: string } | null = null;
  if (tem) {
    bytes = semDadosEscondidos(new Uint8Array(await foto.arrayBuffer()));
    const c = conferir("foto_refeicao", bytes);
    if ("erro" in c) return negar(c.status, c.erro === "Este tipo de arquivo não é aceito aqui." ? "Use uma foto em JPG, PNG ou WebP." : c.erro);
    meta = { mime: c.mime, tamanho: bytes.length, chave: randomUUID() };
  }
  try {
    const id = await pedidoPaciente(async (tx) => {
      const v = (await tx.query<{ id: string }>("select app.pac_registrar($1, $2, $3, null, $4, $5) id", [d.data.categoria, d.data.refeicao, d.data.comentario, d.data.quando, meta && JSON.stringify(meta)])).rows[0]!.id;
      if (meta) await deposito().guardar(meta.chave, bytes!, meta.mime); // falhou aqui, o registro também é desfeito
      return v;
    });
    if (!id) return negar(401, "Entre de novo para continuar.");
    revalidatePath("/app", "layout");
    return Response.json({ id });
  } catch (e) { return negar(400, traduzir(e).erro!); }
}
