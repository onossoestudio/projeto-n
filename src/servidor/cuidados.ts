import "server-only";
import type { Cuidado } from "@/componentes/Cuidados";
import type { Consultavel } from "@/db/conexao";
import { citaPeso, conflitosDaComida, conflitosDoPlano, type Conflito } from "@/nucleo/alergia";
import { TIPO_CONDUTA, linhas, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { interacoesDoPlano, type Aviso as AvisoRemedio } from "@/nucleo/interacoes";
import { Conteudo } from "@/nucleo/plano";
import { lerVoz } from "@/nucleo/voz";
import { despensaDe, ingredientesDe, refsDe } from "./comidas";

type LinhaConduta = { tipo: TipoConduta; titulo: string; conteudo: Prescricao };
const textoDaConduta = (x: LinhaConduta) => ({ titulo: x.titulo || TIPO_CONDUTA[x.tipo], texto: x.tipo === "orientacao" ? x.conteudo.texto : linhas(x.tipo, x.conteudo).join(". ") });

export const cuidadoDe = async (tx: Consultavel, paciente: string) => (await tx.query<Cuidado>("select alergias, sem_alergia, sem_peso, observar, medicamentos, sem_medicamento from app.cuidado where paciente_id = $1", [paciente])).rows[0] ?? null;
export const vozDe = async (tx: Consultavel) => lerVoz((await tx.query<{ v: unknown }>("select regras -> 'voz' v from app.consultorio")).rows[0]?.v);
/** Conflitos entre o plano salvo, o que sai junto dele e as alergias da ficha. "abertos" ainda não foram confirmados. */
export async function conflitosDe(tx: Consultavel, plano: string): Promise<{ paciente: string; abertos: Conflito[]; conferidos: string[]; citamPeso: string[]; remedios: AvisoRemedio[]; cuidado: Cuidado | null }> {
  const p = (await tx.query<{ paciente_id: string; conteudo: unknown }>("select paciente_id, conteudo from app.plano where id = $1", [plano])).rows[0];
  if (!p) throw new Error("nao_encontrado");
  const c = Conteudo.parse(p.conteudo), cuidado = await cuidadoDe(tx, p.paciente_id);
  const condutas = (await tx.query<LinhaConduta>("select tipo, titulo, conteudo from app.conduta where paciente_id = $1 and incluir and arquivado_em is null", [p.paciente_id])).rows
    .map(textoDaConduta);
  const conferidos = (await tx.query<{ c: string }>("select distinct unnest(conflitos) c from app.conferencia_alergia where plano_id = $1", [plano])).rows.map((l) => l.c), ja = new Set(conferidos);
  const textos: [string, string][] = [...c.refeicoes.flatMap((r) => r.opcoes.map((o): [string, string] => [r.nome || "Refeição sem nome", `${o.nome} ${o.texto} ${o.observacao}`])), ["Observações gerais", c.observacoes], ...condutas.map((x): [string, string] => [x.titulo, `${x.titulo} ${x.texto}`])];
  const despensa = await despensaDe(tx, refsDe(c));
  return { paciente: p.paciente_id, cuidado, conferidos, remedios: interacoesDoPlano(cuidado?.medicamentos ?? [], c, despensa, condutas).filter((x) => !ja.has(x.chave)), abertos: conflitosDoPlano(cuidado?.alergias ?? [], c, despensa, condutas).filter((x) => !ja.has(x.chave)),
    citamPeso: cuidado?.sem_peso ? [...new Set(textos.filter(([, t]) => citaPeso(t)).map(([n]) => n))] : [] };
}
/** O mesmo cuidado para o que sai fora do plano. PDF e imagem não dá para ler: ficam com quem entrega. */
export async function conflitosDaEntrega(tx: Consultavel, paciente: string, tipo: "orientacao" | "receita", origem: string): Promise<Conflito[]> {
  const alergias = (await cuidadoDe(tx, paciente))?.alergias ?? [];
  if (!alergias.length) return [];
  let l: Conflito[];
  if (tipo === "orientacao") {
    const c = (await tx.query<LinhaConduta>("select tipo, titulo, conteudo from app.conduta where id = $1 and paciente_id = $2", [origem, paciente])).rows[0];
    if (!c) throw new Error("nao_encontrado");
    l = conflitosDoPlano(alergias, Conteudo.parse({ refeicoes: [] }), {}, [textoDaConduta(c)]);
  } else {
    const r = (await tx.query<{ nome: string; preparo: string }>("select nome, preparo from app.receita where id = $1", [origem])).rows[0];
    if (!r) throw new Error("nao_encontrado");
    const { receitas, base } = await ingredientesDe(tx, [origem]);
    // O preparo entra junto: "sirva com queijo" não está na lista de ingredientes.
    l = conflitosDaComida(alergias, { id: origem, nome: r.nome, dentro: [...(receitas[origem] ?? []).map((i) => base[i.id]?.nome ?? ""), r.preparo] }, "Receita");
  }
  // Texto já conferido no plano vale aqui: a chave muda se o texto mudar.
  const ja = new Set((await tx.query<{ c: string }>("select distinct c from app.conferencia_alergia, unnest(conflitos) c where paciente_id = $1 and (item = $2 or c like '%|texto|%')", [paciente, `${tipo}:${origem}`])).rows.map((x) => x.c));
  return l.filter((x) => !ja.has(x.chave));
}
