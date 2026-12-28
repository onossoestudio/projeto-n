import { z } from "zod";
import { traduzir } from "@/servidor/acao";
import { PEDACO, tipoReal } from "@/servidor/arquivos";
import { comPedido, mesmaOrigem, negar } from "@/servidor/rota";
import { ouvir, transcricaoLigada } from "@/servidor/transcricao";

export const maxDuration = 300;
/** Transcreve um ditado curto. O som não é guardado em lugar nenhum: só o texto volta para a tela. */
export async function POST(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  if (Number(r.headers.get("content-length") ?? Infinity) > PEDACO) return negar(413, "Ditado longo demais. Grave em partes de até 10 minutos.");
  const u = new URL(r.url), plano = u.searchParams.get("plano"), segundos = Math.min(3600, Math.max(0, Number(u.searchParams.get("segundos")) || 0));
  if (!z.uuid().safeParse(plano).success) return negar(400, "Pedido inválido.");
  const p = await comPedido(async (tx, q) => q.funcao === "secretaria" ? undefined : (await tx.query<{ paciente_id: string; ok: boolean; muitos: boolean }>(`select paciente_id, app.consentiu(paciente_id, 'uso_de_ia') ok,
    (select count(*) from app.uso_ia u where u.criado_por = app.usuario_atual() and u.funcao = 'ditado' and u.criado_em > now() - interval '1 hour') >= 30 muitos from app.plano where id = $1 and arquivado_em is null`, [plano])).rows[0]);
  if (p === null) return negar(401, "Entre de novo para continuar.");
  if (!p) return negar(404, "Plano não encontrado.");
  if (!p.ok) return negar(403, "Registre antes o termo de uso de inteligência artificial, em Dados cadastrais.");
  if (p.muitos) return negar(429, "Muitos ditados em pouco tempo. Tente mais tarde ou escreva.");
  if (!transcricaoLigada()) return negar(503, "A transcrição ainda não tem chave. Escreva o plano no campo de texto.");
  const som = new Uint8Array(await r.arrayBuffer()), mime = tipoReal(som);
  if (som.length > PEDACO || !mime?.startsWith("audio/")) return negar(415, "Este áudio não pode ser transcrito.");
  try {
    const o = await ouvir(som, mime);
    await comPedido((tx, q) => tx.query("insert into app.uso_ia (consultorio_id, criado_por, paciente_id, funcao, modelo, custo_usd) values ($1,$2,$3,'ditado',$4,$5)", [q.consultorioId, q.usuarioId, p.paciente_id, o.modelo, (segundos / 3600) * o.porHora]));
    return Response.json({ texto: o.texto.replace(/^Voz \d+: /gm, "") }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return negar(502, traduzir(e).erro ?? "A transcrição falhou. Tente de novo."); }
}
