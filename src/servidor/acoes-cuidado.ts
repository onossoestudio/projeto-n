"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Alergias, GRUPOS, frase, outraAlergia, trava } from "@/nucleo/alergia";
import { Medicamentos, lerRemedio } from "@/nucleo/interacoes";
import { Voz } from "@/nucleo/voz";
import { alterar, Aviso, data, id, opcional, ler, traduzir, type Estado } from "./acao";
import { conflitosDe } from "./cuidados";
import { dados } from "./contexto";

export async function salvarCuidado(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, outras: z.string().max(600), observar: z.string().trim().max(300), medicamentos: z.string().max(1500), sem_medicamento: z.string().optional(), sem_alergia: z.string().optional(), sem_peso: z.string().optional() }), form);
  if ("erro" in r) return r;
  const v = r.valor, marcadas = form.getAll("alergia").filter((k): k is string => typeof k === "string" && Object.hasOwn(GRUPOS, k)).map((k) => ({ id: k, nome: GRUPOS[k]!.nome }));
  const outras = v.outras.split(",").map((x) => x.trim()).filter(Boolean).map(outraAlergia);
  if (outras.some((o) => o.id.length < 4)) return { erro: "Escreva o nome de cada alimento com pelo menos 2 letras." };
  const as = Alergias.safeParse([...new Map([...marcadas, ...outras].map((a) => [a.id, a])).values()]);
  if (!as.success) return { erro: "Confira a lista de alergias. São até 30, com nomes curtos." };
  if (as.data.length && v.sem_alergia) return { erro: "Há alergias marcadas. Desmarque-as ou tire a opção de que não há alergias." };
  const ms = Medicamentos.safeParse([...new Map(v.medicamentos.split(",").map((x) => x.trim()).filter(Boolean).map(lerRemedio).map((m) => [m.id, m])).values()]);
  if (!ms.success) return { erro: "Confira a lista de remédios. São até 30, com nomes de 2 a 80 letras." };
  if (ms.data.length && v.sem_medicamento) return { erro: "Há remédios na lista. Apague-os ou tire a opção de que não usa remédios." };
  try {
    await dados(async (tx, q) => {
      const vs = [JSON.stringify(as.data), !!v.sem_alergia, !!v.sem_peso, v.observar, JSON.stringify(ms.data), !!v.sem_medicamento];
      const mudou = (await tx.query("update app.cuidado set alergias = $2, sem_alergia = $3, sem_peso = $4, observar = $5, medicamentos = $6, sem_medicamento = $7 where paciente_id = $1 returning id", [v.paciente, ...vs])).rows.length;
      if (!mudou) await tx.query("insert into app.cuidado (paciente_id, alergias, sem_alergia, sem_peso, observar, medicamentos, sem_medicamento, consultorio_id, criado_por) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [v.paciente, ...vs, q.consultorioId, q.usuarioId]);
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Cuidados salvos." };
}
/** Registra quem conferiu, o quê e por quê. A lista vem do servidor: a tela só manda o motivo. */
export async function conferirAlergia(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ plano: id, vistos: z.string().max(60000), motivo: z.string().trim().min(5, "Escreva o motivo.").max(1000) }), form);
  if ("erro" in r) return r;
  try {
    await dados(async (tx, q) => {
      const { abertos, paciente } = await conflitosDe(tx, r.valor.plano), l = abertos.filter(trava);
      if (!l.length) throw new Aviso("Não há nada para confirmar neste plano.");
      // Só vale para o que estava na tela: conflito novo pede outra leitura.
      const vistos = new Set(r.valor.vistos.split(/\r?\n/));
      if (l.some((c) => !vistos.has(c.chave))) throw new Aviso("O plano mudou enquanto você lia. Atualize a página e confira de novo.");
      await tx.query("insert into app.conferencia_alergia (consultorio_id, criado_por, paciente_id, plano_id, conflitos, descricao, motivo) values ($1,$2,$3,$4,$5,$6,$7)",
        [q.consultorioId, q.usuarioId, paciente, r.valor.plano, l.map((c) => c.chave), l.map((c) => `${c.alimento}, em ${c.onde}. ${frase(c)}.`).join("\n").slice(0, 8000), r.valor.motivo]);
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Conferência registrada." };
}
/** Remédio e alimento só avisam. A conferência guarda quem leu; alimento novo volta a avisar. */
export async function conferirRemedio(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ plano: id, vistos: z.string().max(60000) }), form);
  if ("erro" in r) return r;
  try {
    await dados(async (tx, q) => {
      const { remedios, paciente } = await conflitosDe(tx, r.valor.plano), vistos = new Set(r.valor.vistos.split(/\r?\n/)), l = remedios.filter((c) => vistos.has(c.chave));
      if (!l.length) throw new Aviso("O plano mudou enquanto você lia. Atualize a página e confira de novo.");
      await tx.query("insert into app.conferencia_alergia (consultorio_id, criado_por, paciente_id, plano_id, conflitos, descricao, motivo) values ($1,$2,$3,$4,$5,$6,$7)",
        [q.consultorioId, q.usuarioId, paciente, r.valor.plano, l.map((c) => c.chave), l.map((c) => `${c.remedio} e ${c.alimento}, em ${c.onde}.`).join("\n").slice(0, 8000), "Orientação sobre remédio e alimento lida e considerada."]);
    });
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Conferência registrada." };
}
export async function salvarRelatorio(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ paciente: id, id: opcional(id), inicio: data, fim: data, mensagem: z.string().trim().max(3000), conquistas: z.string().trim().max(3000) }), form);
  if ("erro" in r) return r;
  const v = r.valor, vs = [v.inicio, v.fim, v.mensagem, v.conquistas];
  if (v.fim <= v.inicio) return { erro: "O fim do período precisa ser depois do início." };
  try {
    await dados(async (tx, q): Promise<unknown> => v.id ? alterar(tx, "update app.relatorio set inicio = $3, fim = $4, mensagem = $5, conquistas = $6 where id = $1 and paciente_id = $2 and arquivado_em is null returning id", [v.id, v.paciente, ...vs])
      : tx.query("insert into app.relatorio (paciente_id, inicio, fim, mensagem, conquistas, consultorio_id, criado_por) values ($1,$2,$3,$4,$5,$6,$7)", [v.paciente, ...vs, q.consultorioId, q.usuarioId]));
  } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: v.id ? "Relatório atualizado." : "Relatório montado. Confira antes de entregar." };
}
export async function mudarGuia(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(z.object({ guia: z.enum(["aberto", "fechado"]) }), form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "update app.consultorio set regras = regras || jsonb_build_object('guia', $1::text) returning id", [r.valor.guia])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: r.valor.guia === "fechado" ? "Tudo bem. O guia continua no menu da conta." : "O guia voltou para o Início." };
}
export async function salvarVoz(_: Estado, form: FormData): Promise<Estado> {
  const r = ler(Voz, form);
  if ("erro" in r) return r;
  try { await dados((tx) => alterar(tx, "update app.consultorio set regras = regras || jsonb_build_object('voz', $1::jsonb) returning id", [JSON.stringify(r.valor)])); } catch (e) { return traduzir(e); }
  revalidatePath("/", "layout");
  return { ok: "Jeito de falar salvo. As mensagens prontas já usam." };
}
