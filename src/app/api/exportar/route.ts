import { z } from "zod";
import { dataISO } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { empacotar } from "@/nucleo/zip";
import { deposito } from "@/servidor/arquivos";
import { historiaDe } from "@/servidor/historia";
import { comPedido, mesmaOrigem, negar } from "@/servidor/rota";
export const maxDuration = 300;
const DO_PACIENTE = ["termo_aceite", "cuidado", "conferencia_alergia", "consulta", "formulario", "registro_clinico", "versao_registro", "avaliacao", "calculo_energetico", "gestacao", "coleta", "nota", "plano", "conduta", "documento", "entrega", "encaminhamento", "revisao_plano", "gravacao", "programa_paciente", "programa_uso", "lancamento", "mensagem", "registro_diario", "comentario_diario", "recado", "monitoramento", "envio_monitoramento", "ajuste_app", "relatorio", "satisfacao"];
const GERAIS = ["consultorio", "bloqueio_agenda", "tarefa", "modelo", "receita", "grupo_equivalente", "programa", "custo_fixo", "lista_espera", "vinculo_familiar", "interessado", "pedido_horario", "medida_caseira", "pagina_publica", "conversa", "uso_ia"];
const linhas = async (tx: Consultavel, t: string, paciente: string | null) => {
  // Versões de prontuário se ligam ao registro, não direto ao paciente.
  const onde = !paciente ? "" : t === "versao_registro" ? "where registro_id in (select id from app.registro_clinico where paciente_id = $1)" : t === "paciente" ? "where id = $1" : "where paciente_id = $1";
  return (await tx.query(`select * from app.${t} ${onde}`, paciente ? [paciente] : [])).rows;
};
const csv = (l: Record<string, unknown>[]) => {
  const ks = ["nome", "telefone", "email", "nascimento", "sexo", "aceita_whatsapp", "arquivado_em"];
  // Aspas simples na frente evitam que a planilha rode texto como fórmula.
  const c = (v: unknown) => { const s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  return `\ufeff${ks.join(";")}\r\n${l.map((x) => ks.map((k) => c(x[k])).join(";")).join("\r\n")}`;
};
export async function POST(r: Request) {
  if (!mesmaOrigem(r)) return negar(403, "Pedido recusado.");
  const bruto = (await r.formData().catch(() => null))?.get("paciente") || null, p = z.uuid().nullable().safeParse(bruto);
  if (!p.success) return negar(400, "Paciente inválido.");
  const paciente = p.data;
  let d;
  try {
    d = await comPedido(async (tx) => {
      await tx.query("select app.registrar_exportacao($1)", [paciente]);
      const tabelas: Record<string, unknown[]> = {};
      for (const t of ["paciente", ...DO_PACIENTE, ...(paciente ? [] : GERAIS)]) tabelas[t] = await linhas(tx, t, paciente);
      if (!paciente) tabelas.alimento = (await tx.query("select * from app.alimento where consultorio_id is not null")).rows;
      // Sem isto, os anexos sairiam sem dizer de qual avaliação ou categoria são. O endereço no depósito fica de fora.
      tabelas.arquivo = (await tx.query(`select id, paciente_id, categoria, nome, mime, tamanho, avaliacao_id, arquivado_em, criado_em from app.arquivo ${paciente ? "where paciente_id = $1" : ""} order by criado_em`, paciente ? [paciente] : [])).rows;
      return { tabelas, resumo: paciente ? await historiaDe(tx, paciente) : null, arquivos: (await tx.query<{ id: string; chave: string; nome: string }>(`select id, chave, nome from app.arquivo ${paciente ? "where paciente_id = $1" : ""} order by criado_em`, paciente ? [paciente] : [])).rows };
    });
  } catch { return negar(403, "Só a nutricionista exporta dados."); }
  if (!d) return negar(401, "Entre de novo para continuar.");
  const { tabelas, arquivos, resumo } = d, texto = (s: string) => new TextEncoder().encode(s), falhas: string[] = [];
  async function* itens() {
    yield { nome: "LEIA-ME.txt", bytes: texto(`Exportação de ${dataISO(new Date())}.\nCada arquivo em dados/ é uma tabela em JSON, formato aberto que outros sistemas leem. Os anexos estão em arquivos/.\nEste pacote tem dados de saúde: guarde em lugar protegido e apague quando não precisar.\n`) };
    for (const [t, l] of Object.entries(tabelas)) if (l.length) yield { nome: `dados/${t}.json`, bytes: texto(JSON.stringify(l, null, 1)) };
    if (!paciente) yield { nome: "pacientes.csv", bytes: texto(csv(tabelas.paciente as Record<string, unknown>[])) };
    if (resumo) yield { nome: "ficha.txt", bytes: texto(resumo) };
    for (const a of arquivos) { let b: Uint8Array | null = null; try { b = await deposito().ler(a.chave); } catch { falhas.push(`${a.id} ${a.nome}`); } if (b) yield { nome: `arquivos/${a.id.slice(0, 8)}-${a.nome}`, bytes: b }; }
    if (falhas.length) yield { nome: "ARQUIVOS-QUE-FALTARAM.txt", bytes: texto(falhas.join("\n")) };
  }
  const fluxo = empacotar(itens());
  return new Response(new ReadableStream<Uint8Array>({ async pull(c) { try { const x = await fluxo.next(); if (x.done) c.close(); else c.enqueue(new Uint8Array(x.value)); } catch (e) { c.error(e); } } }), { headers: {
    "content-type": "application/zip", "content-disposition": `attachment; filename="${paciente ? "ficha" : "consultorio"}-${dataISO(new Date())}.zip"`, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}
