"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dataISO, dataValida, num } from "@/comum";
import { citados, semNome } from "@/nucleo/citado";
import { leCuidado, permite, semAcesso } from "@/nucleo/equipe";
import { MARCADORES, type Resultado } from "@/nucleo/exames";
import { CAMPOS, gordura, type Medidas, type Metodo } from "@/nucleo/medidas";
import { CHAVES, NUTRIENTES } from "@/nucleo/nutrientes";
import { alterar, Aviso, id, ler, traduzir, type Estado } from "./acao";
import { deposito } from "./arquivos";
import { NOME_FUNCAO, dados } from "./contexto";
import { historiaDe, rotinaDe } from "./historia";
import { nomeDoMotor, pedir } from "./ia";
import { ouvir, transcricaoLigada } from "./transcricao";
import { lerVoz, vozParaIA } from "@/nucleo/voz";

const TESTE = "Simulação: nenhuma IA foi usada.";
const uuid = (v: unknown): v is string => z.uuid().safeParse(v).success;
type Feito = { erro?: string; id?: string; simulado?: boolean; paciente?: string };
async function tentar(t: () => Promise<Feito>): Promise<Feito> { try { const r = await t(); revalidatePath("/", "layout"); return r; } catch (e) { return { erro: traduzir(e).erro }; } }

// ---------------------------------------------------------------- gravação
export async function guardarGravacao(paciente: string, modalidade: string, arquivo: string, segundos: number): Promise<Feito> {
  if (!uuid(paciente) || !uuid(arquivo) || !["presencial", "online"].includes(modalidade) || !Number.isFinite(segundos)) return { erro: "Gravação inválida." };
  return tentar(async () => {
    try {
      return { id: await dados(async (tx, q) => (await tx.query<{ id: string }>("insert into app.gravacao (consultorio_id, criado_por, paciente_id, modalidade, arquivo_id, segundos) select $1,$2,$3,$4,a.id,$6 from app.arquivo a where a.id = $5 and a.paciente_id = $3 and a.categoria = 'audio' returning id",
        [q.consultorioId, q.usuarioId, paciente, modalidade, arquivo, Math.min(28800, Math.max(0, Math.round(segundos)))])).rows[0]!.id) };
    } catch (e) {
      // Sem termo, o som não pode ficar guardado.
      const chave = await dados(async (tx) => (await tx.query<{ chave: string }>("delete from app.arquivo a where a.id = $1 and a.categoria = 'audio' and not exists (select 1 from app.gravacao g where g.arquivo_id = a.id) returning chave", [arquivo])).rows[0]?.chave);
      if (chave) await deposito().apagar(chave);
      throw e;
    }
  });
}
export async function salvarTranscricao(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id, texto: z.string().max(400000, "Texto longo demais.") }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "update app.gravacao set transcricao = $2, transcrita_por = coalesce(transcrita_por, 'manual') where id = $1 returning id", [r.valor.id, r.valor.texto])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Texto salvo." };
}
const FALSA = `[Texto de teste criado pelo app. O áudio não foi transcrito.]
Nutricionista: Como foram as últimas semanas?
Paciente: Consegui tomar café da manhã quase todo dia. À tarde ainda belisco bastante.
Nutricionista: E o sono, a água?
Paciente: Durmo umas seis horas. Bebo pouca água, acho que um litro.
Nutricionista: Vamos incluir um lanche às quatro da tarde e subir a água aos poucos.`;
/** Com chave do Soniox ou do Groq, transcreve o áudio. Sem chave, cria um exemplo marcado. Nunca escreve por cima de um texto. */
export async function transcrever(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  if (transcricaoLigada()) {
    try {
      const g = await dados(async (tx) => (await tx.query<{ chave: string; mime: string; paciente_id: string; segundos: number | null; ok: boolean; vazia: boolean }>(`select a.chave, a.mime, g.paciente_id, g.segundos, g.transcricao = '' vazia,
        app.consentiu(g.paciente_id, 'uso_de_ia') and app.consentiu(g.paciente_id, 'gravacao_' || g.modalidade) ok from app.gravacao g join app.arquivo a on a.id = g.arquivo_id where g.id = $1`, [r.valor.id])).rows[0]);
      if (!g) return { erro: "O áudio não está mais guardado." };
      if (!g.vazia) return { erro: "Esta gravação já tem texto. Apague o texto antes de transcrever de novo." };
      if (!g.ok) return { erro: "Registre antes os termos de gravação e de uso de inteligência artificial, em Dados cadastrais." };
      const o = await ouvir(await deposito().ler(g.chave), g.mime);
      await dados(async (tx, q) => {
        await alterar(tx, "update app.gravacao set transcricao = $2, transcrita_por = 'servico' where id = $1 and transcricao = '' returning id", [r.valor.id, o.texto]);
        await tx.query("insert into app.uso_ia (consultorio_id, criado_por, paciente_id, funcao, modelo, custo_usd) values ($1,$2,$3,'transcricao',$4,$5)", [q.consultorioId, q.usuarioId, g.paciente_id, o.modelo, ((g.segundos ?? 0) / 3600) * o.porHora]);
      });
    } catch (e) { return traduzir(e); }
    revalidatePath("/", "layout");
    return { ok: "Consulta transcrita. Confira nomes, números e medidas com o áudio." };
  }
  try { await dados((tx) => alterar(tx, "update app.gravacao set transcricao = $2, transcrita_por = 'simulador' where id = $1 and transcricao = '' returning id", [r.valor.id, FALSA])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Texto de teste criado. O áudio não foi transcrito." };
}
export async function apagarAudio(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try {
    const chave = await dados(async (tx) => (await tx.query<{ chave: string }>("delete from app.arquivo where id = (select arquivo_id from app.gravacao where id = $1) returning chave", [r.valor.id])).rows[0]?.chave);
    if (!chave) return { erro: "O áudio já foi apagado." };
    await deposito().apagar(chave);
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Áudio apagado. O texto continua aqui." };
}
export async function resumirConsulta(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  let rota = "";
  try { const f = await criarResumo(r.valor.id); if (f.erro) return { erro: f.erro }; rota = f.rota!; } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  redirect(rota);
}
/** Depois da chamada, sem ninguém clicar. Sem os serviços ligados, para aqui: texto de exemplo não entra sozinho na ficha. */
export async function processarSozinho(gravacao: string): Promise<{ erro?: string; rota?: string; temTexto?: boolean }> {
  if (!uuid(gravacao)) return { erro: "Gravação inválida." };
  if (!transcricaoLigada()) return { erro: "A transcrição automática não está ligada." };
  const f = new FormData(); f.set("id", gravacao);
  const t = await transcrever({}, f);
  if (t.erro) return { erro: t.erro };
  try {
    if (!(await dados(nomeDoMotor))) return { erro: "A inteligência artificial não está ligada.", temTexto: true };
    const r = await criarResumo(gravacao); revalidatePath("/", "layout"); return { ...r, temTexto: true };
  } catch (e) { return { erro: traduzir(e).erro, temTexto: true }; }
}
async function criarResumo(gravacao: string): Promise<{ erro?: string; rota?: string }> {
    const g = await dados(async (tx) => (await tx.query<{ paciente_id: string; transcricao: string; data: string }>("select paciente_id, transcricao, (criado_em at time zone 'America/Sao_Paulo')::date::text data from app.gravacao where id = $1", [gravacao])).rows[0]);
    if (!g) return { erro: "Gravação não encontrada." };
    if (g.transcricao.trim().length < 40) return { erro: "Falta o texto da consulta. Transcreva ou cole antes." };
    const { valor: v } = await pedir({ funcao: "resumo_consulta", paciente: g.paciente_id, max: 24000,
      sistema: `Organize a transcrição de uma consulta em quatro partes para o prontuário.
relatado: o que o paciente contou. medido: só números medidos ou lidos na consulta. hipotese: o que a nutricionista levantou como possibilidade. conduta: o que foi combinado. retomar: a primeira coisa a perguntar na próxima consulta, com uma frase dita pelo paciente entre aspas, copiada da conversa. Nunca use uma fala da nutricionista. Se nenhuma frase do paciente servir, escreva só a pergunta.
A transcrição pode vir com vozes numeradas ("Voz 1") ou sem separar quem fala. Deduza pelo contexto e, na dúvida sobre quem disse algo, escreva "(conferir quem disse)" ao lado.
Seja detalhado: inclua tudo o que serve ao cuidado, como rotina, refeições, horários, quantidades, sono, água, intestino, treino, sintomas, remédios, suplementos, exames, preferências, dificuldades e metas. Um assunto por linha. Deixe de fora só cumprimentos e conversa sem relação com o cuidado.
Se uma parte não apareceu na conversa, devolva texto vazio. Não atribua à nutricionista ideias suas.`,
      falas: [{ role: "user", content: `<transcricao>\n${g.transcricao}\n</transcricao>` }], esquema: z.object({ titulo: z.string(), relatado: z.string(), medido: z.string(), hipotese: z.string(), conduta: z.string(), retomar: z.string() }),
      simulado: () => ({ titulo: "Evolução, exemplo", relatado: `[${TESTE}]\nToma café da manhã quase todo dia. Belisca à tarde. Dorme cerca de seis horas. Bebe por volta de um litro de água.`, medido: "", hipotese: "", conduta: "Incluir lanche às 16h. Aumentar a água aos poucos.", retomar: "“À tarde ainda belisco bastante.” Perguntar se o lanche das 16h ajudou." }) });
    return { rota: await dados(async (tx, q) => `/pacientes/${g.paciente_id}/prontuario/${(await tx.query<{ id: string }>("insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, data, titulo, relatado, medido, hipotese, conduta, retomar, origem) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'ia') returning id",
      [q.consultorioId, q.usuarioId, g.paciente_id, g.data, (v.titulo.trim() || "Evolução").slice(0, 120), v.relatado.slice(0, 40000), v.medido.slice(0, 20000), v.hipotese.slice(0, 20000), v.conduta.slice(0, 20000), v.retomar.slice(0, 4000)])).rows[0]!.id}`) };
}
export async function resumirHistorico(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id }), form);
  if ("erro" in r) return r;
  try {
    const h = await dados((tx, q) => q.funcao === "nutricionista" ? historiaDe(tx, r.valor.paciente) : Promise.resolve(null));
    if (!h) return { erro: "Sua função não permite fazer isso." };
    const { valor, simulado } = await pedir({ funcao: "resumo_historico", paciente: r.valor.paciente, sistema: "Resuma a ficha para a nutricionista ler em um minuto antes da consulta. Até 8 linhas em 'pontos'. Cada ponto termina com a data de onde saiu, entre parênteses. Em 'conferir', liste até 4 dúvidas ou lacunas que valem perguntar.",
      falas: [{ role: "user", content: `<ficha>\n${h}\n</ficha>` }], esquema: z.object({ pontos: z.array(z.string()), conferir: z.array(z.string()) }),
      simulado: () => ({ pontos: h.split("\n").filter((x) => x.startsWith("[")).slice(0, 8).map((x) => x.replace(/^\[|\]$/g, "")), conferir: ["Exemplo de dúvida para a próxima consulta."] }) });
    return { ok: simulado ? `${TESTE} Abaixo, só os títulos do que há na ficha.` : "Resumo feito por IA. Confira na ficha antes de usar. Ele não fica guardado.", texto: [...valor.pontos, ...(valor.conferir.length ? ["", "Para conferir", ...valor.conferir] : [])].join("\n") };
  } catch (e) { return traduzir(e); }
}

// ---------------------------------------------------------------- leitura de arquivos
async function anexo(arquivo: string, categorias: string[]) {
  if (!uuid(arquivo)) throw new Aviso("Arquivo inválido.");
  const a = await dados(async (tx) => (await tx.query<{ chave: string; mime: string; paciente_id: string | null }>("select chave, mime, paciente_id from app.arquivo where id = $1 and categoria = any($2)", [arquivo, categorias])).rows[0]);
  if (!a) throw new Aviso("Arquivo não encontrado.");
  const b = await deposito().ler(a.chave), data = Buffer.from(b).toString("base64");
  if (b.length > (a.mime === "application/pdf" ? 20 : 4.5) * 1024 * 1024) throw new Aviso("O arquivo é grande demais para a leitura.");
  const bloco = a.mime === "application/pdf" ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
    : { type: "image" as const, source: { type: "base64" as const, media_type: a.mime as "image/jpeg", data } };
  return { bloco, paciente: a.paciente_id };
}
const hoje = () => dataISO(new Date());
/** Laudo costuma trazer dia/mês/ano. Data impossível ou no futuro vira a de hoje, para a pessoa conferir. */
const diaLido = (d: string | null) => { const v = d?.trim().replace(/^(\d{2})\/(\d{2})\/(\d{4}).*$/, "$3-$2-$1"); return v && dataValida(v) && v <= hoje() ? v : hoje(); };
export async function lerExame(arquivo: string): Promise<Feito> {
  return tentar(async () => {
    const { bloco, paciente } = await anexo(arquivo, ["exame"]);
    if (!paciente) throw new Aviso("Escolha o paciente.");
    const { valor: v, simulado } = await pedir({ funcao: "leitura_exame", esforco: "low", paciente, max: 32000,
      sistema: `Copie os resultados deste laudo de laboratório. Um item por exame.
valor só quando o resultado é um número; se for texto, use o campo texto. minimo e maximo vêm da faixa de referência do próprio laudo, para o sexo e a idade indicados. Não use faixas de memória.
trecho: a linha do laudo de onde o número saiu, copiada. data no formato AAAA-MM-DD, a da coleta. Quando existir, use este nome: ${MARCADORES.map((m) => m[0]).join(", ")}.`,
      falas: [{ role: "user", content: [bloco, { type: "text", text: "Extraia os resultados." }] }],
      esquema: z.object({ data: z.string().nullable(), laboratorio: z.string().nullable(), resultados: z.array(z.object({ nome: z.string(), valor: z.number().nullable(), texto: z.string(), unidade: z.string(), minimo: z.number().nullable(), maximo: z.number().nullable(), trecho: z.string() })) }),
      simulado: () => ({ data: hoje(), laboratorio: TESTE, resultados: [{ nome: "Ferritina", valor: 18, texto: "", unidade: "ng/mL", minimo: 20, maximo: 200, trecho: TESTE }, { nome: "Glicose em jejum", valor: 91, texto: "", unidade: "mg/dL", minimo: 70, maximo: 99, trecho: TESTE }] }) });
    if (!v.resultados.length) throw new Aviso("Nenhum resultado encontrado neste arquivo.");
    const res: Resultado[] = v.resultados.slice(0, 200).map((x) => ({ id: crypto.randomUUID().slice(0, 8), nome: x.nome.trim().slice(0, 120), grupo: MARCADORES.find((m) => m[0] === x.nome)?.[2] ?? "Outros", valor: x.valor, texto: x.texto.slice(0, 200), unidade: x.unidade.slice(0, 30), minimo: x.minimo, maximo: x.maximo, origem: x.trecho.slice(0, 300) || null }));
    return { simulado, id: await dados(async (tx, q) => (await tx.query<{ id: string }>("insert into app.coleta (consultorio_id, criado_por, paciente_id, data, laboratorio, resultados, origem) values ($1,$2,$3,$4,$5,$6,'documento') returning id", [q.consultorioId, q.usuarioId, paciente, diaLido(v.data), v.laboratorio?.slice(0, 120) || null, JSON.stringify(res)])).rows[0]!.id) };
  });
}
export async function lerLaudo(arquivo: string): Promise<Feito> {
  return tentar(async () => {
    const { bloco, paciente } = await anexo(arquivo, ["laudo"]);
    if (!paciente) throw new Aviso("Escolha o paciente.");
    const { valor: v, simulado } = await pedir({ funcao: "leitura_laudo", esforco: "low", paciente,
      sistema: `Copie as medidas deste laudo de bioimpedância, ultrassom, densitometria ou ficha de avaliação. Converta para a unidade de cada campo, sem estimar o que falta. data no formato AAAA-MM-DD, a do exame.
Campos: ${Object.entries(CAMPOS).map(([k, c]) => `${k} = ${c[0]} (${c[1] || "sem unidade"})`).join("; ")}.
metodo: bioimpedancia, dobras, ultrassom, densitometria ou nenhum. aparelho: marca e modelo, se aparecerem.`,
      falas: [{ role: "user", content: [bloco, { type: "text", text: "Extraia as medidas." }] }],
      esquema: z.object({ data: z.string().nullable(), metodo: z.enum(["nenhum", "bioimpedancia", "dobras", "ultrassom", "densitometria"]), aparelho: z.string(), medidas: z.array(z.object({ campo: z.enum(Object.keys(CAMPOS) as [string, ...string[]]), valor: z.number() })) }),
      simulado: () => ({ data: hoje(), metodo: "bioimpedancia" as const, aparelho: "aparelho de exemplo", medidas: [{ campo: "peso", valor: 62.4 }, { campo: "altura", valor: 165 }, { campo: "bio_gordura", valor: 27.8 }] }) });
    const m: Medidas = {}, fora: string[] = [];
    for (const x of v.medidas) { const c = CAMPOS[x.campo]!; if (x.valor >= c[2] && x.valor <= c[3]) m[x.campo] = x.valor; else fora.push(`${c[0]} ${num(x.valor, 2)}`); }
    if (!Object.keys(m).length) throw new Aviso("Nenhuma medida encontrada neste arquivo.");
    const obs = `${simulado ? `${TESTE} ` : ""}Lida de laudo${v.aparelho ? ` (${v.aparelho})` : ""}. Confira com o original.${fora.length ? ` Valores fora do possível, não copiados: ${fora.join(", ")}.` : ""}`;
    return { simulado, id: await dados(async (tx, q) => {
      const p = (await tx.query<{ sexo: "feminino" | "masculino" | null; idade: number | null }>("select sexo, extract(year from age(nascimento))::int idade from app.paciente where id = $1", [paciente])).rows[0]!;
      const g = gordura(v.metodo as Metodo, null, m, p);
      return (await tx.query<{ id: string }>("insert into app.avaliacao (consultorio_id, criado_por, paciente_id, data, medidas, metodo, gordura, origem, observacao) values ($1,$2,$3,$4,$5,$6,$7,'documento',$8) returning id", [q.consultorioId, q.usuarioId, paciente, diaLido(v.data), JSON.stringify(m), v.metodo, "valor" in g ? g.valor : null, obs])).rows[0]!.id;
    }) };
  });
}
export async function estimarPorFoto(paciente: string): Promise<Feito> {
  return tentar(async () => {
    if (!uuid(paciente)) throw new Aviso("Paciente inválido.");
    const base = await dados(async (tx, q) => q.funcao !== "nutricionista" ? null : ({ p: (await tx.query<{ sexo: string | null; idade: number | null }>("select sexo, extract(year from age(nascimento))::int idade from app.paciente where id = $1", [paciente])).rows[0],
      fotos: (await tx.query<{ id: string }>("select id from app.arquivo where paciente_id = $1 and categoria = 'foto_avaliacao' and criado_em > now() - interval '30 days' order by criado_em desc limit 4", [paciente])).rows, // Da mais antiga para a mais nova: fica o último valor de cada medida, mesmo que a avaliação mais recente esteja em branco.
      m: Object.assign({}, ...(await tx.query<{ medidas: Medidas }>("select medidas from app.avaliacao where paciente_id = $1 and arquivado_em is null order by data, criado_em", [paciente])).rows.map((x) => x.medidas)) as Medidas }));
    if (!base?.p) throw new Error("sem_permissao");
    if ((base.p.idade ?? 0) < 18) throw new Aviso("A estimativa por foto só vale para adultos, com data de nascimento informada.");
    if (!base.fotos.length) throw new Aviso("Envie antes fotos de avaliação, em Anexos e fotos. Valem as dos últimos 30 dias.");
    const blocos = []; for (const f of base.fotos) blocos.push((await anexo(f.id, ["foto_avaliacao"])).bloco);
    const { valor: v, simulado } = await pedir({ funcao: "avaliacao_foto", paciente, sistema: "Estime a faixa de gordura corporal a partir das fotos. A faixa tem pelo menos 6 pontos de largura e cresce se as fotos forem poucas, escuras ou com roupa larga. Se não der para estimar, devolva possivel falso. Em 'qualidade', diga o que atrapalhou. Não comente aparência, beleza nem peso ideal.",
      falas: [{ role: "user", content: [...blocos, { type: "text", text: `Sexo: ${base.p.sexo ?? "não informado"}. Idade: ${base.p.idade}. Peso: ${base.m?.peso ?? "não informado"} kg. Altura: ${base.m?.altura ?? "não informada"} cm.` }] }],
      esquema: z.object({ possivel: z.boolean(), minimo: z.number(), maximo: z.number(), qualidade: z.string() }), simulado: () => ({ possivel: true, minimo: 24, maximo: 32, qualidade: TESTE }) });
    if (!v.possivel) throw new Aviso(`Não foi possível estimar. ${v.qualidade}`);
    const meio = (v.minimo + v.maximo) / 2, meia = Math.max(3, (v.maximo - v.minimo) / 2), de = Math.max(2, meio - meia), ate = Math.min(70, meio + meia);
    return { simulado, id: await dados(async (tx, q) => (await tx.query<{ id: string }>("insert into app.avaliacao (consultorio_id, criado_por, paciente_id, data, medidas, metodo, protocolo, gordura, origem, observacao) values ($1,$2,$3,$4,$5,'foto',$6,$7,'ia',$8) returning id",
      [q.consultorioId, q.usuarioId, paciente, hoje(), JSON.stringify(Object.fromEntries(Object.entries(base.m ?? {}).filter(([k]) => k === "altura"))), `Entre ${num(de, 0)}% e ${num(ate, 0)}%`, Math.round(((de + ate) / 2) * 10) / 10, `Estimativa por foto, não é medida. Fotos usadas: ${base.fotos.length}. ${v.qualidade}`.slice(0, 4000)])).rows[0]!.id) };
  });
}
export async function lerRotulo(arquivo: string): Promise<Feito> {
  return tentar(async () => {
    const { bloco } = await anexo(arquivo, ["rotulo"]);
    const { valor: v, simulado } = await pedir({ funcao: "leitura_rotulo", esforco: "low", paciente: null,
      sistema: `Copie a tabela nutricional deste rótulo. Prefira a coluna de 100 g; se não houver, use a da porção. base_gramas é o peso a que os números se referem. Campos: ${CHAVES.map((k) => `${k} = ${NUTRIENTES[k][0]} em ${NUTRIENTES[k][1]}`).join("; ")}. Só inclua o que está escrito.`,
      falas: [{ role: "user", content: [bloco, { type: "text", text: "Extraia a tabela nutricional." }] }],
      esquema: z.object({ nome: z.string(), base_gramas: z.number(), porcao_gramas: z.number().nullable(), medida_caseira: z.string(), nutrientes: z.array(z.object({ campo: z.enum(CHAVES as unknown as [string, ...string[]]), valor: z.number() })) }),
      simulado: () => ({ nome: "Alimento de exemplo", base_gramas: 30, porcao_gramas: 30, medida_caseira: "2 colheres de sopa", nutrientes: [{ campo: "kcal", valor: 110 }, { campo: "ptn", valor: 4 }, { campo: "cho", valor: 17 }, { campo: "lip", valor: 2.5 }] }) });
    if (!(v.base_gramas > 0) || !v.nutrientes.some((n) => n.campo === "kcal")) throw new Aviso("Não encontrei a tabela nutricional. Tente uma foto mais próxima e reta.");
    const n = Object.fromEntries(v.nutrientes.filter((x) => x.valor >= 0).map((x) => [x.campo, Math.round((x.valor / v.base_gramas) * 1e4) / 100]));
    const lido = v.nome.trim().slice(0, 120), nome = lido.length > 1 ? lido : "Alimento do rótulo", fonte = simulado ? "Exemplo simulado, não use" : "Rótulo, lido por IA. Confira";
    return { simulado, id: await dados(async (tx, q) => {
      // O mesmo rótulo pode ser lido de novo, porque a receita do produto muda. A leitura nova não apaga a anterior.
      const ja = new Set((await tx.query<{ nome: string }>("select nome from app.alimento where consultorio_id = $1 and fonte = $2", [q.consultorioId, fonte])).rows.map((x) => x.nome));
      let livre = nome; for (let i = 2; ja.has(livre); i++) livre = `${nome} (${i})`;
      return (await tx.query<{ id: string }>("insert into app.alimento (consultorio_id, criado_por, nome, fonte, nutrientes, medidas) values ($1,$2,$3,$4,$5,$6) returning id",
      [q.consultorioId, q.usuarioId, livre, fonte, JSON.stringify(n), JSON.stringify(v.porcao_gramas ? [{ nome: v.medida_caseira.slice(0, 80) || "Porção", gramas: v.porcao_gramas }] : [])])).rows[0]!.id;
    }) };
  });
}

// ---------------------------------------------------------------- assistente
export type Mensagem = { de: "eu" | "ia"; texto: string; em: string; simulado?: boolean; /** Nome do arquivo que foi junto da pergunta. */ anexo?: string };
export type FichaLigada = { id: string; nome: string };
type Respondida = { erro?: string; id?: string; mensagens?: Mensagem[]; ficha?: FichaLigada | null; /** Mais de uma pessoa com o nome citado. */ opcoes?: FichaLigada[]; /** Ficha sem o termo de uso de IA. */ termo?: string };
/** A ficha vem do nome citado na pergunta; sem nome, vale a que já estava ligada. Cada conversa fala de uma ficha só, para o que é de uma pessoa nunca ir junto com a outra. */
export async function perguntar(conversa: string | null, paciente: string | null, texto: string, escolhida = false, arquivo: string | null = null): Promise<Respondida> {
  if ((conversa !== null && !uuid(conversa)) || (paciente !== null && !uuid(paciente)) || (arquivo !== null && !uuid(arquivo)) || typeof texto !== "string" || !texto.trim() || texto.length > 8000) return { erro: "Escreva uma pergunta de até 8 mil letras." };
  try {
    // Arquivo só entra se for da ficha ligada: assim valem o termo dela e a trava da IA em uso.
    if (arquivo && !paciente) throw new Aviso("Conecte um paciente antes de anexar um arquivo.");
    const c = await dados(async (tx, q) => {
      if (!permite(q, "assistente")) throw new Error("sem_permissao");
      const junto = arquivo ? (await tx.query<{ nome: string }>("select nome from app.arquivo where id = $1 and paciente_id = $2 and categoria = 'anexo'", [arquivo, paciente])).rows[0]?.nome : undefined;
      if (arquivo && !junto) throw new Error("nao_encontrado");
      const antes = conversa ? (await tx.query<{ paciente_id: string | null; mensagens: Mensagem[] }>("select paciente_id, mensagens from app.conversa where id = $1", [conversa])).rows[0] : null;
      if (conversa && !antes) throw new Error("nao_encontrado");
      const pessoas = (await tx.query<{ id: string; nome: string; como_chamar: string | null }>("select id, nome, como_chamar from app.paciente where arquivado_em is null order by nome")).rows;
      const achadas = escolhida ? [] : citados(texto, pessoas);
      if (achadas.length > 1 && !achadas.some((p) => p.id === paciente)) return { para: { opcoes: achadas.slice(0, 8).map(({ id, nome }) => ({ id, nome })) } as Respondida };
      const quem = achadas.length === 1 ? achadas[0]!.id : paciente, ligada = quem ? (await tx.query<FichaLigada & { ok: boolean }>("select id, nome, app.consentiu(id, 'uso_de_ia') ok from app.paciente where id = $1", [quem])).rows[0] : null;
      if (quem && !ligada) throw new Error("nao_encontrado");
      if (ligada && !ligada.ok) return { para: { termo: ligada.id, erro: `${ligada.nome} ainda não autorizou o uso de inteligência artificial.` } as Respondida };
      // Conversa geral que passa a falar de alguém leva o que já foi dito. De uma ficha para outra, começa do zero.
      const mesma = !!antes && antes.paciente_id === quem;
      return { junto, quem, nutri: q.funcao === "nutricionista", fora: semAcesso(q), nomes: ligada ? pessoas.find((p) => p.id === ligada.id) ?? { nome: ligada.nome } : null, ligada: ligada ? { id: ligada.id, nome: ligada.nome } : null, segue: mesma ? conversa : null, voz: vozParaIA(lerVoz((await tx.query<{ v: unknown }>("select regras -> 'voz' v from app.consultorio")).rows[0]?.v)), mensagens: antes && (mesma || !antes.paciente_id) ? antes.mensagens : [], ficha: quem ? `${await historiaDe(tx, quem, leCuidado(q))}\n${await rotinaDe(tx, quem)}` : null,
        modelos: (await tx.query<{ nome: string; tipo: string; instrucoes: string | null }>("select nome, tipo, instrucoes from app.modelo where arquivado_em is null and tipo in ('plano', 'orientacao', 'refeicao') order by nome limit 40")).rows };
    });
    if (c.para) return c.para;
    const pergunta: Mensagem = { de: "eu", texto: texto.trim(), em: new Date().toISOString(), ...(c.junto && { anexo: c.junto }) }, recentes = c.mensagens.slice(-20);
    while (recentes[0]?.de === "ia") recentes.shift();
    const anonimo = (t: string) => (c.nomes ? semNome(t, c.nomes) : t);
    const { valor, simulado } = await pedir({ funcao: "assistente", paciente: c.quem, max: 16000,
      sistema: `${c.nutri ? "Responda às perguntas da nutricionista." : `Responda às perguntas de quem trabalha com a nutricionista. Decisão clínica é da nutricionista: diga para confirmar com ela.${c.fora && ` Quem pergunta não tem acesso a: ${c.fora}. Se a pergunta depender disso, diga que essa parte não está liberada para essa pessoa. Nunca diga que está vazia ou que não foi informada.`}`} ${c.quem ? "A ficha conectada está abaixo e é da pessoa de quem ela fala, que aparece como [paciente]; o nome fica de fora de propósito, então não comente isso. Ao citar um dado dela, diga a data. Se pedirem tudo, resuma por assunto e diga o que está vazio." : "Nenhuma ficha está conectada. Se a pergunta for sobre um paciente, diga que não achou a pessoa e peça o nome como está no cadastro."}
Você não muda nada no app. Quando sugerir algo, deixe claro que é sugestão para ela avaliar. Diga quando não tiver certeza e não invente estudos nem referências. Escreva com todos os acentos do português. Texto simples, sem marcação. Em resposta longa, separe por assunto: o nome do assunto em uma linha, os dados nas linhas seguintes, uma linha em branco entre assuntos.
Quando escrever algo para ela enviar a um paciente, siga o jeito dela:
${c.voz}
${c.modelos.length ? `Modelos da própria nutricionista, que têm preferência:\n${c.modelos.map((m) => `${m.nome} (${m.tipo})${m.instrucoes ? `: ${m.instrucoes.slice(0, 600)}` : ""}`).join("\n")}` : ""}
${c.ficha ? `<ficha>\n${c.ficha}\n</ficha>` : ""}`,
      falas: [...recentes.map((m) => ({ role: m.de === "eu" ? "user" as const : "assistant" as const, content: anonimo(m.texto) })), { role: "user", content: arquivo ? [(await anexo(arquivo, ["anexo"])).bloco, { type: "text" as const, text: anonimo(pergunta.texto) }] : anonimo(pergunta.texto) }],
      esquema: z.object({ resposta: z.string() }), simulado: () => ({ resposta: `${TESTE} Quando a chave estiver configurada, a resposta vem aqui.${c.ficha ? ` Eu receberia ${c.ficha.split("\n").filter((x) => x.startsWith("[")).length} registros desta ficha, sem nome nem contato.` : ""}` }) });
    const novas = [...c.mensagens, pergunta, { de: "ia" as const, texto: valor.resposta, em: new Date().toISOString(), ...(simulado ? { simulado } : {}) }];
    const novo = await dados(async (tx, q) => c.segue ? (await alterar(tx, "update app.conversa set mensagens = $2 where id = $1 returning id", [c.segue, JSON.stringify(novas)]), c.segue)
      : (await tx.query<{ id: string }>("insert into app.conversa (consultorio_id, criado_por, paciente_id, titulo, mensagens) values ($1,$2,$3,$4,$5) returning id", [q.consultorioId, q.usuarioId, c.quem, pergunta.texto.slice(0, 80), JSON.stringify(novas)])).rows[0]!.id);
    return { id: novo, mensagens: novas, ficha: c.ligada };
  } catch (e) { return { erro: traduzir(e).erro }; }
}
export async function arquivarConversa(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ id }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "update app.conversa set arquivado_em = now() where id = $1 returning id", [r.valor.id])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Conversa arquivada." };
}
/** Só acontece com o toque da nutricionista, e entra como rascunho. */
export async function respostaParaProntuario(conversa: string, indice: number): Promise<Feito> {
  if (!uuid(conversa) || !Number.isInteger(indice)) return { erro: "Item inválido." };
  return tentar(() => dados(async (tx, q) => {
    const c = (await tx.query<{ paciente_id: string | null; mensagens: Mensagem[] }>("select paciente_id, mensagens from app.conversa where id = $1", [conversa])).rows[0], m = c?.mensagens[indice];
    if (!c?.paciente_id || m?.de !== "ia") throw new Error("nao_encontrado");
    return { paciente: c.paciente_id, id: (await tx.query<{ id: string }>("insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, data, titulo, hipotese, origem) values ($1,$2,$3,$4,'Nota do assistente',$5,'ia') returning id", [q.consultorioId, q.usuarioId, c.paciente_id, hoje(), m.texto.slice(0, 20000)])).rows[0]!.id };
  }));
}
