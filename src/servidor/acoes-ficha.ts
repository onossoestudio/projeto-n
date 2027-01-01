"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dataISO } from "@/comum";
import { ENTRADAS_PADRAO, calcular } from "@/nucleo/energia";
import { Perguntas } from "@/nucleo/formulario";
import { alterar, id, ler, traduzir, type Estado } from "./acao";
import { deposito } from "./arquivos";
import { dados } from "./contexto";

const comPaciente = <T extends z.ZodRawShape>(extra: T) => z.object({ paciente: id, ...extra });
async function gravar(tarefa: Parameters<typeof dados>[0], ok: string): Promise<Estado> {
  try { await dados(tarefa); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok };
}
export async function criarNota(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(comPaciente({ texto: z.string().trim().min(1, "Escreva a nota.").max(4000) }), form);
  if ("erro" in r) return r;
  return gravar((tx, q) => tx.query("insert into app.nota (consultorio_id, criado_por, paciente_id, texto) values ($1,$2,$3,$4)", [q.consultorioId, q.usuarioId, r.valor.paciente, r.valor.texto]), "Nota guardada.");
}
export async function apagarNota(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return gravar(async (tx) => { await tx.query("select set_config('app.lixeira', 'sim', true)"); return alterar(tx, "update app.nota set arquivado_em = now() where id = $1 returning id", [r.valor.id]); }, "Nota na lixeira.");
}
export async function encaminhar(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(comPaciente({ duvida: z.string().trim().min(3, "Escreva a dúvida.").max(4000) }), form);
  if ("erro" in r) return r;
  return gravar(async (tx, q) => {
    await tx.query("insert into app.encaminhamento (consultorio_id, criado_por, paciente_id, duvida) values ($1,$2,$3,$4)", [q.consultorioId, q.usuarioId, r.valor.paciente, r.valor.duvida]);
    await tx.query("insert into app.tarefa (consultorio_id, criado_por, paciente_id, destinada_a, titulo) values ($1,$2,$3,'nutricionista','Responder dúvida da equipe')", [q.consultorioId, q.usuarioId, r.valor.paciente]);
  }, "Dúvida encaminhada.");
}
export async function responderDuvida(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, resposta: z.string().trim().min(1, "Escreva a resposta.").max(4000) }), form);
  if ("erro" in r) return r;
  return gravar((tx) => alterar(tx, "update app.encaminhamento set resposta = $2 where id = $1 returning id", [r.valor.id, r.valor.resposta]), "Resposta enviada.");
}

/** Abre um item novo já com o que se sabe do paciente e leva para a edição. */
export async function novo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(comPaciente({ que: z.enum(["anamnese", "questionario", "prontuario", "avaliacoes", "calculo", "exames"]), modelo: z.string().max(60).optional() }), form);
  if ("erro" in r) return r;
  const { paciente, que, modelo } = r.valor, hoje = dataISO(new Date());
  let rota = "";
  try {
    rota = await dados(async (tx, q) => {
      const por = [q.consultorioId, q.usuarioId, paciente, hoje];
      const abrir = async (sql: string, vs: unknown[]) => (await tx.query<{ id: string }>(`${sql} returning id`, [...por, ...vs])).rows[0]!.id;
      if (que === "anamnese" || que === "questionario") {
        const m = modelo ? (await tx.query<{ nome: string; conteudo: { perguntas: unknown } }>("select nome, conteudo from app.modelo where id = $1", [modelo])).rows[0] : null;
        // Usar modelo cria cópia: mudar o modelo depois não altera esta resposta.
        const perguntas = m ? Perguntas.parse(m.conteudo.perguntas) : [{ id: "livre", tipo: "longo", texto: "Relato livre" }];
        return `${que === "anamnese" ? "anamnese" : "questionarios"}/${await abrir("insert into app.formulario (consultorio_id, criado_por, paciente_id, data, tipo, titulo, perguntas) values ($1,$2,$3,$4,$5,$6,$7)", [que, m?.nome ?? "Anamnese livre", JSON.stringify(perguntas)])}`;
      }
      if (que === "prontuario") return `prontuario/${await abrir("insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, data, titulo) values ($1,$2,$3,$4,$5)", ["Evolução"])}`;
      if (que === "exames") return `exames/${await abrir("insert into app.coleta (consultorio_id, criado_por, paciente_id, data) values ($1,$2,$3,$4)", [])}`;
      // Cada medida vem da avaliação mais recente que a tem: uma folha em branco não apaga o peso da anterior.
      const medida = async (k: "peso" | "altura") => (await tx.query<{ v: string; gordura: string | null }>("select medidas ->> $2 v, case when metodo <> 'foto' then gordura end gordura from app.avaliacao where paciente_id = $1 and arquivado_em is null and medidas ? $2 order by data desc, criado_em desc limit 1", [paciente, k])).rows[0];
      const alta = await medida("altura"), altura = alta ? Number(alta.v) : null;
      if (que === "avaliacoes") return `avaliacoes/${await abrir("insert into app.avaliacao (consultorio_id, criado_por, paciente_id, data, medidas) values ($1,$2,$3,$4,$5)", [JSON.stringify(altura ? { altura } : {})])}`;
      const p = (await tx.query<{ sexo: "feminino" | "masculino" | null; idade: number | null }>("select sexo, extract(year from age(nascimento))::int idade from app.paciente where id = $1", [paciente])).rows[0]!;
      const pesagem = await medida("peso"), peso = pesagem ? Number(pesagem.v) : null, gordura = pesagem?.gordura ? Number(pesagem.gordura) : null;
      const entradas = { ...ENTRADAS_PADRAO, ...p, peso, altura, massaMagra: peso && gordura ? Math.round(peso * (100 - gordura)) / 100 : null, formula: p.idade !== null && p.idade < 19 ? "eer_jovem" : "mifflin" };
      return `calculo/${await abrir("insert into app.calculo_energetico (consultorio_id, criado_por, paciente_id, data, nome, entradas, resultado) values ($1,$2,$3,$4,$5,$6,$7)", ["Cálculo energético", JSON.stringify(entradas), JSON.stringify(calcular(entradas))])}`;
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  redirect(`/pacientes/${paciente}/${rota}`);
}
export async function apagarArquivo(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try {
    // Vai para a Lixeira. O PDF assinado é cópia trocável do documento, e esse sai de vez.
    const foi = await dados(async (tx) => { await tx.query("select set_config('app.lixeira', 'sim', true)"); return (await tx.query("update app.arquivo set arquivado_em = now() where id = $1 and categoria in ('anexo', 'exame', 'laudo', 'foto_avaliacao', 'foto_refeicao', 'material') returning id", [r.valor.id])).rows.length; });
    if (foi) { revalidatePath("/", "layout"); return { ok: "Arquivo na lixeira." }; }
    const chave = await dados(async (tx) => (await tx.query<{ chave: string }>("delete from app.arquivo where id = $1 returning chave", [r.valor.id])).rows[0]?.chave);
    if (!chave) return { erro: "Sua função não permite apagar arquivos." };
    await deposito().apagar(chave);
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Arquivo apagado." };
}
export async function marcarRetirada(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  return gravar((tx) => alterar(tx, "update app.entrega set retirado_em = now() where id = $1 and retirado_em is null returning id", [r.valor.id]), "Entrega retirada.");
}
export async function alternarConduta(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, incluir: z.enum(["sim", "nao"]) }), form);
  if ("erro" in r) return r;
  return gravar((tx) => alterar(tx, "update app.conduta set incluir = $2 where id = $1 returning id", [r.valor.id, r.valor.incluir === "sim"]), "");
}
/** Abre o registro da consulta. Se já existe um rascunho dela, continua nele em vez de criar outro. */
export async function iniciarAtendimento(paciente: string, consulta: string | null): Promise<{ id?: string; erro?: string }> {
  const r = z.object({ paciente: id, consulta: id.nullable() }).safeParse({ paciente, consulta });
  if (!r.success) return { erro: "Consulta inválida." };
  try {
    const novo = await dados(async (tx, q) => {
      if (consulta) {
        const c = (await tx.query<{ situacao: string }>("select situacao from app.consulta where id = $1 and paciente_id = $2", [consulta, paciente])).rows[0];
        if (!c) throw new Error("nao_encontrado");
        const ja = (await tx.query<{ id: string }>("select id from app.registro_clinico where consulta_id = $1 and estado = 'rascunho' order by criado_em desc limit 1", [consulta])).rows[0];
        if (ja) return ja.id;
      } else {
        // Abriu, não escreveu e voltou: usa o mesmo papel em branco, em vez de empilhar rascunhos vazios.
        const vazio = (await tx.query<{ id: string }>(`select id from app.registro_clinico where paciente_id = $1 and consulta_id is null and criado_por = $2 and data = $3 and estado = 'rascunho' and origem = 'manual'
          and relatado = '' and medido = '' and hipotese = '' and conduta = '' order by criado_em desc limit 1`, [paciente, q.usuarioId, dataISO(new Date())])).rows[0];
        if (vazio) return vazio.id;
      }
      return (await tx.query<{ id: string }>("insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, consulta_id, data, titulo) values ($1,$2,$3,$4,$5,'Consulta') returning id", [q.consultorioId, q.usuarioId, paciente, consulta, dataISO(new Date())])).rows[0]!.id;
    });
    revalidatePath("/", "layout");
    return { id: novo };
  } catch (e) { return { erro: traduzir(e).erro }; }
}
