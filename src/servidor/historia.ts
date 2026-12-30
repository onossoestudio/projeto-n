import "server-only";
import { TIPO, dataBR, num } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { posicao, type Resultado } from "@/nucleo/exames";
import type { Pergunta, Respostas } from "@/nucleo/formulario";
import { CAMPOS, METODOS, imc, type Medidas, type Metodo } from "@/nucleo/medidas";
import { totalDia, type Conteudo } from "@/nucleo/plano";
import { despensaDe, refsDe } from "./comidas";
import { nomeDias } from "./folha-plano";

const escrever = (v: unknown): string => v === null || v === undefined || v === "" ? "" : Array.isArray(v) ? v.map(escrever).filter(Boolean).join(", ") : typeof v === "object" ? Object.entries(v).map(([k, x]) => `${k}: ${escrever(x)}`).join("; ") : typeof v === "boolean" ? (v ? "sim" : "não") : String(v);
/** Consultas, serviços e pagamentos, para o assistente responder também sobre a rotina. */
export async function rotinaDe(tx: Consultavel, id: string): Promise<string> {
  const q = async <T extends Record<string, unknown>>(sql: string) => (await tx.query<T>(sql, [id])).rows, l: string[] = [];
  const cs = await q<{ dia: string; tipo: string; modalidade: string; situacao: string }>("select to_char(inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') dia, tipo, modalidade, situacao from app.consulta where paciente_id = $1 order by inicio desc limit 30");
  const ps = await q<{ nome: string; consultas: number; valor: string; inicio: string; fim: string; encerrado: boolean }>("select nome, consultas, valor, inicio::text, fim::text, encerrado_em is not null encerrado from app.programa_paciente where paciente_id = $1 order by inicio desc limit 10");
  const ls = await q<{ descricao: string; valor: string; vencimento: string; pago_em: string | null }>("select descricao, valor, vencimento::text, pago_em::text from app.lancamento where paciente_id = $1 and tipo = 'entrada' and cancelado_em is null order by vencimento desc limit 40");
  if (cs.length) l.push("\n[Consultas]", ...cs.map((c) => `${c.dia}: ${TIPO[c.tipo]?.toLowerCase() ?? c.tipo}, ${c.modalidade}, ${c.situacao}`));
  if (ps.length) l.push("\n[Serviços contratados]", ...ps.map((s) => `${s.nome}: ${s.consultas} consultas, R$ ${num(Number(s.valor), 2)}, de ${dataBR(s.inicio)} a ${dataBR(s.fim)}${s.encerrado ? ", encerrado" : ""}`));
  if (ls.length) l.push("\n[Pagamentos]", ...ls.map((x) => `${x.descricao}: R$ ${num(Number(x.valor), 2)}, vencimento ${dataBR(x.vencimento)}, ${x.pago_em ? `pago em ${dataBR(x.pago_em)}` : "em aberto"}`));
  return l.join("\n");
}
/** "cuida" diz se quem pede lê alergias e remédios: sem isso, a falta deles não quer dizer nada. */
/** Ficha em texto, sem nome, contato nem documento. É tudo o que a IA recebe. */
export async function historiaDe(tx: Consultavel, id: string, cuida = true): Promise<string | null> {
  const p = (await tx.query<{ sexo: string | null; idade: number | null }>("select sexo, extract(year from age(nascimento))::int idade from app.paciente where id = $1", [id])).rows[0];
  if (!p) return null;
  const q = async <T extends Record<string, unknown>>(sql: string) => (await tx.query<T>(sql, [id])).rows;
  const cu = (await q<{ alergias: { nome: string }[]; sem_alergia: boolean; sem_peso: boolean; observar: string; medicamentos: { nome: string }[]; sem_medicamento: boolean }>("select alergias, sem_alergia, sem_peso, observar, medicamentos, sem_medicamento from app.cuidado where paciente_id = $1"))[0];
  const forms = await q<{ titulo: string; data: string; perguntas: Pergunta[]; respostas: Respostas }>("select titulo, data::text, perguntas, respostas from app.formulario where paciente_id = $1 and arquivado_em is null order by data desc, criado_em desc limit 6");
  const regs = await q<{ titulo: string; data: string; estado: string; relatado: string; medido: string; hipotese: string; conduta: string; retomar: string }>("select titulo, data::text, estado, relatado, medido, hipotese, conduta, retomar from app.registro_clinico where paciente_id = $1 order by data desc, criado_em desc limit 12");
  const avs = await q<{ data: string; medidas: Medidas; metodo: Metodo; gordura: string | null }>("select data::text, medidas, metodo, gordura from app.avaliacao where paciente_id = $1 and arquivado_em is null order by data desc, criado_em desc limit 10");
  const exs = await q<{ data: string; estado: string; resultados: Resultado[] }>("select data::text, estado, resultados from app.coleta where paciente_id = $1 and arquivado_em is null order by data desc, criado_em desc limit 5");
  const pls = await q<{ nome: string; estado: string; dias: number[]; conteudo: Conteudo }>("select nome, estado, dias, conteudo from app.plano where paciente_id = $1 and arquivado_em is null order by atualizado_em desc limit 3");
  const cds = await q<{ tipo: string; titulo: string; conteudo: unknown }>("select tipo, titulo, conteudo from app.conduta where paciente_id = $1 and arquivado_em is null order by atualizado_em desc limit 20");
  const l: string[] = [`Pessoa: ${p.sexo ?? "sexo não informado"}, ${p.idade === null ? "idade não informada" : `${p.idade} anos`}.`];
  l.push(cu?.alergias.length ? `ALERGIAS E INTOLERÂNCIAS: ${cu.alergias.map((a) => a.nome).join(", ")}.` : cu?.sem_alergia ? "Sem alergias conhecidas." : cuida ? "Alergias: não informadas." : "Alergias e remédios: esta pessoa não tem acesso.");
  if (cu?.medicamentos.length || cu?.sem_medicamento) l.push(cu.medicamentos.length ? `REMÉDIOS EM USO: ${cu.medicamentos.map((m) => m.nome).join(", ")}.` : "Não usa remédios.");
  if (cu?.sem_peso) l.push("Combinado: acompanhar sem falar de peso, IMC ou calorias com a pessoa.");
  if (cu?.observar) l.push(`Observar no lugar: ${cu.observar}.`);
  for (const f of forms) { const r = f.perguntas.map((x) => [x.texto, escrever(f.respostas[x.id])]).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`); if (r.length) l.push(`\n[${f.titulo}, ${dataBR(f.data)}]`, ...r); }
  for (const r of regs) l.push(`\n[Prontuário: ${r.titulo}, ${dataBR(r.data)}, ${r.estado}]`, ...([["Dito", r.relatado], ["Medido", r.medido], ["Hipótese", r.hipotese], ["Conduta", r.conduta], ["Retomar na próxima", r.retomar]] as const).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`));
  for (const a of avs) l.push(`\n[Avaliação física, ${dataBR(a.data)}]`, [...Object.entries(a.medidas).map(([k, v]) => `${CAMPOS[k]?.[0] ?? k}: ${num(v, 2)} ${CAMPOS[k]?.[1] ?? ""}`), imc(a.medidas) && `IMC: ${num(imc(a.medidas)!, 1)}`, a.gordura && `Gordura: ${num(Number(a.gordura))}% por ${METODOS[a.metodo].toLowerCase()}`].filter(Boolean).join("; "));
  for (const e of exs) l.push(`\n[Exames, ${dataBR(e.data)}, ${e.estado}]`, ...e.resultados.filter((r) => r.nome).map((r) => `${r.nome}: ${r.valor !== null ? num(r.valor, 3) : r.texto} ${r.unidade}${posicao(r) ? ` (${posicao(r)!.toLowerCase()} do laudo)` : ""}`));
  for (const pl of pls) {
    const d = await despensaDe(tx, refsDe(pl.conteudo)), t = totalDia(pl.conteudo, d);
    l.push(`\n[Plano: ${pl.nome}, ${nomeDias(pl.dias)}, ${pl.estado}]`, ...pl.conteudo.refeicoes.map((r) => `${r.hora ? `${r.hora} ` : ""}${r.nome}: ${r.opcoes.map((o) => [o.itens.map((i) => `${d[i.id]?.nome ?? "item"} ${num(i.gramas, 0)} g`).join(", "), o.texto].filter(Boolean).join(". ")).join(" OU ")}`),
      `Total do dia: ${(["kcal", "ptn", "cho", "lip"] as const).map((k) => `${k} ${t[k] ? num(t[k].valor, 0) : "sem dado"}`).join(", ")}`);
  }
  if (cds.length) l.push("\n[Prescrições e metas]", ...cds.map((c) => `${c.tipo}: ${c.titulo}. ${escrever(c.conteudo)}`));
  return l.join("\n").slice(0, 180_000);
}
