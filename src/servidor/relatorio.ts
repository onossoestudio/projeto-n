import "server-only";
import { FUSO, dataBR, dataISO, num } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { jeito, montarQuadro, parear, type Avaliada } from "@/nucleo/evolucao";
import { emBlocos, type Bloco, type Folha } from "@/nucleo/folha";
import { CAMPOS, METODOS, type Metodo } from "@/nucleo/medidas";
import { CAMPOS_DE_PESO } from "./folhas";
export type Relatorio = { id: string; inicio: string; fim: string; conquistas: string; mensagem: string };
const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
/** Do começo ao fim do período: caminho, medidas e conquistas. Quem combinou não falar de peso não recebe peso nem massas. */
export async function montarRelatorio(tx: Consultavel, id: string): Promise<Folha> {
  const r = (await tx.query<Relatorio & { nome: string; sem_peso: boolean | null; paciente_id: string }>("select r.id, r.paciente_id, r.inicio::text, r.fim::text, r.conquistas, r.mensagem, p.nome, (select c.sem_peso from app.cuidado c where c.paciente_id = p.id) sem_peso from app.relatorio r join app.paciente p on p.id = r.paciente_id where r.id = $1 and r.arquivado_em is null", [id])).rows[0];
  if (!r) throw new Error("nao_encontrado");
  const v = [r.paciente_id, r.inicio, r.fim];
  const n = (await tx.query<{ consultas: number; registros: number; dias: number; respostas: number }>(`select
    (select count(*)::int from app.consulta where paciente_id = $1 and situacao = 'realizada' and (inicio at time zone '${FUSO}')::date between $2::date and $3::date) consultas,
    (select count(*)::int from app.registro_diario where paciente_id = $1 and categoria <> 'agua' and (quando at time zone '${FUSO}')::date between $2::date and $3::date) registros,
    (select count(distinct (quando at time zone '${FUSO}')::date)::int from app.registro_diario where paciente_id = $1 and (quando at time zone '${FUSO}')::date between $2::date and $3::date) dias,
    (select count(*)::int from app.envio_monitoramento where paciente_id = $1 and respondido_em is not null and dia between $2::date and $3::date) respostas`, v)).rows[0]!;
  const l = (await tx.query<{ id: string; data: string; medidas: Record<string, number>; metodo: string; protocolo: string | null; gordura: string | null }>("select id, data::text, medidas, metodo, protocolo, gordura from app.avaliacao where paciente_id = $1 and arquivado_em is null and metodo <> 'foto' and data between $2::date and $3::date order by data, criado_em", v)).rows
    .map((a): Avaliada => ({ ...a, gordura: a.gordura === null ? null : Number(a.gordura) }));
  const semPeso = !!r.sem_peso, ultimo = l.at(-1), como = ultimo && jeito(ultimo);
  const serie = (f: (a: Avaliada) => number | null | undefined) => l.flatMap((a) => { const y = f(a); return y ? [{ data: a.data, valor: y }] : []; });
  // Só entra no mesmo gráfico a gordura medida do mesmo jeito que a última.
  const graficos: Bloco[] = ([["Peso", "kg", semPeso ? [] : serie((a) => a.medidas?.peso)], ["Cintura", "cm", serie((a) => a.medidas?.c_cintura)], [`Gordura corporal${ultimo?.metodo && como ? `, por ${METODOS[ultimo.metodo as Metodo].toLowerCase()}` : ""}`, "%", serie((a) => (como && jeito(a) === como ? a.gordura : null))]] as const)
    .filter(([, , p]) => p.length > 1).map(([titulo, unidade, pontos]) => ({ t: "grafico", titulo, unidade, pontos: [...pontos] }));
  const par = l.length > 1 ? parear(montarQuadro([l[0]!, ultimo!], CAMPOS, semPeso ? CAMPOS_DE_PESO : []), 0, 1) : null;
  const caminho = [n.consultas && `${plural(n.consultas, "consulta realizada", "consultas realizadas")}`, n.registros && `${plural(n.registros, "registro no diário", "registros no diário")}, em ${plural(n.dias, "dia", "dias")}`, n.respostas && `${plural(n.respostas, "acompanhamento respondido", "acompanhamentos respondidos")}`].filter((x): x is string => !!x);
  const conquistas = r.conquistas.split("\n").map((x) => x.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
  return { titulo: "Relatório de evolução", paciente: r.nome, data: `De ${dataBR(r.inicio)} a ${dataBR(r.fim)}`, assinar: true, blocos: [
    ...(r.mensagem.trim() ? emBlocos(r.mensagem) : []),
    ...(caminho.length ? [{ t: "titulo", texto: "O caminho até aqui" } as Bloco, { t: "lista", itens: caminho } as Bloco] : []),
    ...(conquistas.length ? [{ t: "titulo", texto: "Conquistas" } as Bloco, { t: "lista", itens: conquistas } as Bloco] : []),
    ...(graficos.length ? [{ t: "titulo", texto: "Evolução" } as Bloco, ...graficos] : []),
    ...(par?.linhas.length ? [{ t: "titulo", texto: "Primeira e última avaliação" } as Bloco, { t: "tabela", cab: ["Medida", dataBR(l[0]!.data), dataBR(ultimo!.data), "Diferença"], linhas: par.linhas.filter((x) => !x.nome.startsWith("Altura")).map((x) => [x.nome, num(x.antes), num(x.depois), `${x.diferenca > 0 ? "+" : ""}${num(x.diferenca)}`]) } as Bloco] : []),
    ...(par?.metodosDiferentes ? [{ t: "nota", texto: "A gordura corporal foi medida por métodos diferentes na primeira e na última avaliação, por isso não é comparada." } as Bloco] : [])] };
}
/** Período sugerido: o do serviço mais recente ou desde a primeira avaliação. */
export async function periodoSugerido(tx: Consultavel, paciente: string) {
  const hoje = dataISO(new Date()), x = (await tx.query<{ programa: string | null; fim: string | null; primeira: string | null }>("select (select inicio::text from app.programa_paciente where paciente_id = $1 and inicio < $2::date order by inicio desc limit 1) programa, (select least(fim, $2::date)::text from app.programa_paciente where paciente_id = $1 and inicio < $2::date order by inicio desc limit 1) fim, (select min(data)::text from app.avaliacao where paciente_id = $1 and arquivado_em is null and data < $2::date) primeira", [paciente, hoje])).rows[0]!;
  return { inicio: x.programa ?? x.primeira ?? `${Number(hoje.slice(0, 4)) - 1}${hoje.slice(4).replace("-02-29", "-02-28")}`, fim: x.programa ? x.fim ?? hoje : hoje };
}
