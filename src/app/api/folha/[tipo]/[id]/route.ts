import { z } from "zod";
import { dataISO } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { permite } from "@/nucleo/equipe";
import type { Folha } from "@/nucleo/folha";
import { imagensDe, marcaDe, paraPDF, paraWord } from "@/servidor/folha";
import { montarCompras, montarPlano } from "@/servidor/folha-plano";
import { montarAvaliacao, montarConduta, montarDocumento, montarReceita, montarRegistro } from "@/servidor/folhas";
import { montarRelatorio } from "@/servidor/relatorio";
import { comPedido, negar } from "@/servidor/rota";

const MONTAR: Record<string, (tx: Consultavel, id: string) => Promise<Folha>> = {
  plano: montarPlano, documento: montarDocumento, conduta: montarConduta, avaliacao: montarAvaliacao, registro: montarRegistro, receita: montarReceita, relatorio: montarRelatorio,
  compras: async (tx, id) => {
    // Família: uma lista só para quem mora junto.
    const casa = (await tx.query<{ id: string }>("select $1::uuid id union select dependente_id from app.vinculo_familiar where responsavel_id = $1 union select responsavel_id from app.vinculo_familiar where dependente_id = $1", [id])).rows.map((l) => l.id);
    return (await montarCompras(tx, casa)).folha;
  },
  entrega: async (tx, id) => { const l = (await tx.query<{ conteudo: { folha: Folha } }>("select conteudo from app.entrega where id = $1", [id])).rows[0]; if (!l?.conteudo.folha) throw new Error("nao_encontrado"); return l.conteudo.folha; },
};
export async function GET(r: Request, { params }: { params: Promise<{ tipo: string; id: string }> }) {
  const { tipo, id } = await params, montar = Object.hasOwn(MONTAR, tipo) ? MONTAR[tipo] : undefined, word = new URL(r.url).searchParams.get("formato") === "word";
  if (!montar || !z.uuid().safeParse(id).success) return negar(404, "Não encontrado.");
  try {
    const saida = await comPedido(async (tx, q) => {
      // Sai com a assinatura dela: quem exporta é a nutricionista. Exceções: documento já emitido, na recepção ou para quem tem a chave, e receita da biblioteca.
      if (q.funcao !== "nutricionista" && !(tipo === "documento" && (q.funcao === "secretaria" || permite(q, "documentos"))) && !(q.funcao === "estagiaria" && tipo === "receita")) return "negado" as const;
      const f = await montar(tx, id), { marca, chaves } = await marcaDe(tx);
      return { f, marca, img: await imagensDe(tx, f, chaves) };
    });
    if (!saida) return negar(401, "Entre de novo para continuar.");
    if (saida === "negado") return negar(403, "Sua função não permite abrir este documento.");
    const b = await (word ? paraWord : paraPDF)(saida.f, saida.marca, saida.img);
    const nome = `${saida.f.titulo} ${dataISO(new Date())}.${word ? "docx" : "pdf"}`.replace(/[/\\]/g, " ");
    return new Response(b as BodyInit, { headers: { "content-type": word ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf",
      "content-disposition": `${word ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(nome)}`, "cache-control": "private, no-store" } });
  } catch (e) {
    const m = (e as Error).message;
    if (/nao_encontrado|permission denied/.test(m)) return negar(404, "Não encontrado.");
    console.error("falha ao montar folha", tipo, process.env.NODE_ENV === "development" ? e : "");
    return negar(500, "Não foi possível montar o documento.");
  }
}
