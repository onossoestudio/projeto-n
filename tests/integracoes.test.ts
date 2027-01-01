import { ATENDIMENTO } from "./papeis";
import { createHmac } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const alvo = vi.hoisted(() => ({ banco: null as unknown }));
vi.mock("../src/servidor/banco", () => ({ banco: async () => alvo.banco }));
import { abrirLocal, comoPublico, comoRotina, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { LICENCIADOS, montarLicenciado, psqi } from "../src/nucleo/licenciados";
import { Perguntas } from "../src/nucleo/formulario";
import { resultadoDe } from "../src/nucleo/pontuacao";
import { conferir } from "../src/servidor/arquivos";
import { acaoDe } from "../src/servidor/whatsapp";
import { enviarWhatsapps } from "../src/servidor/rotinas";
import { GET as verWhats, POST as whats } from "../src/app/api/whatsapp/route";
import { POST as pago } from "../src/app/api/pagamento/route";
import { criarPagina } from "../src/servidor/pagamento";

let banco: Banco, nutri: Quem, estagiaria: Quem, n = 0;
const q = (quem: Quem, sql: string, v: unknown[] = []) => comoUsuario(banco, quem, async (tx) => (await tx.query(sql, v)).rows);
const rot = (sql: string, v: unknown[] = []) => comoRotina(banco, async (tx) => (await tx.query(sql, v)).rows);
const pub = (sql: string, v: unknown[] = []) => comoPublico(banco, async (tx) => (await tx.query(sql, v)).rows);
const usuario = (id: string) => banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [id, `${id}@teste.test`]));
const novoPaciente = async (tel: string) => (await q(nutri, "insert into app.paciente (consultorio_id, nome, telefone, aceita_whatsapp, criado_por) values ($1,'Paciente','" + tel + "',true,$2) returning id", [nutri.consultorioId, nutri.usuarioId]))[0]!.id as string;
const novaConsulta = async (pac: string) => { n++; return (await q(nutri, `insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, criado_por) values ($1,$2,'retorno','presencial', now() + interval '${n * 2} hours', now() + interval '${n * 2 + 1} hours', $3) returning id`, [nutri.consultorioId, pac, nutri.usuarioId]))[0]!.id as string; };
const lembrar = (c: string) => rot("select app.rotina_lembrete($1,'whatsapp','Olá!')", [c]);
const situacao = async (c: string) => (await q(nutri, "select situacao from app.consulta where id = $1", [c]))[0]!.situacao;
const mensagem = async (c: string) => (await q(nutri, "select * from app.mensagem where consulta_id = $1", [c]))[0]!;
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });
beforeAll(async () => {
  alvo.banco = banco = await abrirLocal();
  await usuario("ana"); nutri = { usuarioId: "ana", consultorioId: (await q({ usuarioId: "ana" }, "select app.criar_consultorio('Consultório','CRN 0000') id"))[0]!.id as string };
  await usuario("bia"); const codigo = "b".repeat(64); await q(nutri, "select app.criar_convite('bia@teste.test','equipe',current_date + 90,$1,null,'{}',$2)", [codigo, ATENDIMENTO]); await q({ usuarioId: "bia" }, "select app.aceitar_convite($1, '2026-12')", [codigo]);
  estagiaria = { usuarioId: "bia", consultorioId: nutri.consultorioId };
}, 60_000);
beforeEach(() => { for (const [k, v] of Object.entries({ WHATSAPP_CHAVE: "k", WHATSAPP_NUMERO_ID: "777", WHATSAPP_MODELO: "lembrete", WHATSAPP_SEGREDO: "segredo-meta", WHATSAPP_VERIFICACAO: "senha", PAGAMENTO_CHAVE: "k", PAGAMENTO_SEGREDO: "segredo-pago" })) vi.stubEnv(k, v); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("WhatsApp", () => {
  const aviso = (valor: object, segredo = "segredo-meta") => { const t = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "777" }, ...valor } }] }] }); return whats(new Request("https://x.test/api/whatsapp", { method: "POST", body: t, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", segredo).update(t).digest("hex")}` } })); };
  const diz = (de: string, body: string, contexto?: string) => aviso({ messages: [{ from: de, type: "text", text: { body }, ...(contexto && { context: { id: contexto } }) }] });
  it("sem as chaves não envia nem responde", async () => {
    vi.stubEnv("WHATSAPP_SEGREDO", ""); const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await enviarWhatsapps()).toEqual({ enviadas: 0, falhas: 0 });
    expect((await diz("555199990001", "SIM")).status).toBe(404); expect(f).not.toHaveBeenCalled();
  });
  it("a Meta só confirma o endereço com a senha certa", async () => {
    const u = (s: string) => new Request(`https://x.test/api/whatsapp?hub.mode=subscribe&hub.verify_token=${s}&hub.challenge=123`);
    expect(await verWhats(u("senha")).text()).toBe("123"); expect(verWhats(u("outra")).status).toBe(404);
  });
  it("envia uma vez, confirma com SIM mesmo sem o nono dígito, e recusa assinatura falsa", async () => {
    const pac = await novoPaciente("5551999990001"), c = await novaConsulta(pac); await lembrar(c);
    const f = vi.fn(async (_u: string, _o: RequestInit) => resposta({ messages: [{ id: "wamid.1" }] })); vi.stubGlobal("fetch", f);
    expect(await enviarWhatsapps()).toEqual({ enviadas: 1, falhas: 0 }); expect(await enviarWhatsapps()).toEqual({ enviadas: 0, falhas: 0 }); expect(f).toHaveBeenCalledTimes(1);
    const corpo = JSON.parse(String(f.mock.calls[0]![1].body)); expect(corpo).toMatchObject({ to: "5551999990001", template: { name: "lembrete", language: { code: "pt_BR" } } }); expect(corpo.template.components[0].parameters).toHaveLength(3);
    await aviso({ statuses: [{ id: "wamid.1", status: "delivered" }] }); expect((await mensagem(c)).entregue_em).not.toBeNull();
    const t = "{}"; expect((await whats(new Request("https://x.test", { method: "POST", body: t, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "errado").update(t).digest("hex")}` } }))).status).toBe(401);
    await diz("555199990001", "Sim, mas queria mudar"); expect(await situacao(c)).toBe("agendada");
    await diz("555199990002", "SIM"); expect(await situacao(c)).toBe("agendada");
    expect((await diz("555199990001", "Sim!")).status).toBe(200); expect(await situacao(c)).toBe("confirmada");
  });
  it("com duas consultas, só confirma a que foi respondida", async () => {
    const pac = await novoPaciente("5551999990003"), a = await novaConsulta(pac), b = await novaConsulta(pac); let i = 0;
    vi.stubGlobal("fetch", async () => resposta({ messages: [{ id: `wamid.d${++i}` }] })); await lembrar(a); await enviarWhatsapps(); await lembrar(b); await enviarWhatsapps();
    await diz("5551999990003", "SIM"); expect([await situacao(a), await situacao(b)]).toEqual(["agendada", "agendada"]);
    await diz("5551999990003", "SIM", "wamid.d2"); expect([await situacao(a), await situacao(b)]).toEqual(["agendada", "confirmada"]);
  });
  it("SAIR retira a autorização e esvazia a fila", async () => {
    const pac = await novoPaciente("5551999990004"), c = await novaConsulta(pac); await lembrar(c);
    await diz("555199990004", "sair."); expect((await q(nutri, "select aceita_whatsapp from app.paciente where id = $1", [pac]))[0]!.aceita_whatsapp).toBe(false); expect((await mensagem(c)).situacao).toBe("cancelada");
  });
  it("sem resposta não repete; recusa passageira volta para a fila", async () => {
    const pac = await novoPaciente("5551999990005"), a = await novaConsulta(pac); await lembrar(a);
    vi.stubGlobal("fetch", async () => { throw new Error("caiu"); }); await enviarWhatsapps(); expect((await mensagem(a)).situacao).toBe("falhou");
    const b = await novaConsulta(pac); await lembrar(b); vi.stubGlobal("fetch", async () => resposta({}, 503)); await enviarWhatsapps(); expect((await mensagem(b)).situacao).toBe("na_fila");
    vi.stubGlobal("fetch", async () => resposta({}, 400)); await enviarWhatsapps(); expect((await mensagem(b)).situacao).toBe("falhou");
  });
  it("número de outro país com os mesmos dígitos não mexe na ficha", async () => {
    const pac = await novoPaciente("5512955551234"); await novaConsulta(pac);
    await diz("12955551234", "sair"); expect((await q(nutri, "select aceita_whatsapp from app.paciente where id = $1", [pac]))[0]!.aceita_whatsapp).toBe(true);
  });
  it("só entende a resposta inteira", () => { expect(["Sim", "CONFIRMAR", "não", "sim por favor", "Parar"].map(acaoDe)).toEqual(["confirmar", "confirmar", null, null, "sair"]); });
});

describe("pagamento online", () => {
  let serie = 100;
  const cobrar = async (valor = 150) => {
    const pac = await novoPaciente("5551988880000"), l = (await q(nutri, "insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento, paciente_id) values ($1,$2,'entrada','Consulta',$3,current_date,$4) returning id", [nutri.consultorioId, nutri.usuarioId, valor, pac]))[0]!.id as string;
    const h = (++serie).toString(16).padStart(64, "0"); await q(nutri, "select app.criar_link($1,'pagamento',$2,$3,24)", [pac, l, h]);
    return { l, h, pac, k: ((await pub("select app.publico_cobrar($1) v", [h]))[0]!.v as { id: string; valor: number }) };
  };
  const chega = (id: string, p: object, segredo = "segredo-pago") => {
    vi.stubGlobal("fetch", async () => resposta({ id: Number(id), currency_id: "BRL", live_mode: true, status: "approved", payment_type_id: "credit_card", date_approved: new Date().toISOString(), ...p }));
    const v1 = createHmac("sha256", segredo).update(`id:${id};request-id:r1;ts:1;`).digest("hex");
    return pago(new Request(`https://x.test/api/pagamento?data.id=${id}&type=payment`, { method: "POST", body: "{}", headers: { "x-signature": `ts=1,v1=${v1}`, "x-request-id": "r1" } }));
  };
  const lanc = async (l: string) => (await q(nutri, "select pago_em, forma from app.lancamento where id = $1", [l]))[0]!;
  const tarefas = async (pac: string) => (await q(nutri, "select titulo from app.tarefa where paciente_id = $1", [pac])).length;
  it("dá baixa uma vez, com o valor certo", async () => {
    const c = await cobrar(); expect(Number(c.k.valor)).toBe(150);
    expect((await chega("1", { external_reference: c.k.id, transaction_amount: 150 }, "falso")).status).toBe(401); expect((await lanc(c.l)).pago_em).toBeNull();
    expect((await chega("1", { external_reference: c.k.id, transaction_amount: 150 })).status).toBe(200); expect((await lanc(c.l)).forma).toBe("cartao"); expect((await lanc(c.l)).pago_em).not.toBeNull();
    await chega("1", { external_reference: c.k.id, transaction_amount: 150 }); expect(await tarefas(c.pac)).toBe(0);
    await chega("1", { external_reference: c.k.id, transaction_amount: 150, status: "refunded", transaction_amount_refunded: 150 }); await chega("1", { external_reference: c.k.id, transaction_amount: 150, status: "refunded", transaction_amount_refunded: 150 }); expect(await tarefas(c.pac)).toBe(1);
    expect((await pub("select app.publico_cobrar($1) v", [c.h]))[0]!.v).toBeNull();
  });
  it("valor diferente, teste e pagamento em dobro não dão baixa sozinhos", async () => {
    const c = await cobrar();
    await chega("2", { external_reference: c.k.id, transaction_amount: 1 }); expect((await lanc(c.l)).pago_em).toBeNull(); expect(await tarefas(c.pac)).toBe(1);
    await chega("3", { external_reference: c.k.id, transaction_amount: 150, live_mode: false }); expect((await lanc(c.l)).pago_em).toBeNull();
    await chega("4", { external_reference: c.k.id, transaction_amount: 150, status: "pending" }); expect((await lanc(c.l)).pago_em).toBeNull();
    await chega("4", { external_reference: c.k.id, transaction_amount: 150, payment_type_id: "bank_transfer" }); expect((await lanc(c.l)).forma).toBe("pix");
    await chega("5", { external_reference: c.k.id, transaction_amount: 150 }); expect(await tarefas(c.pac)).toBe(2);
  });
  it("o link aberto de novo usa a mesma página, e o endereço precisa ser do fornecedor", async () => {
    const c = await cobrar(); await pub("select app.publico_cobranca_pronta($1,$2,'p1','https://www.mercadopago.com.br/x')", [c.h, c.k.id]);
    expect((await pub("select app.publico_cobrar($1) v", [c.h]))[0]!.v).toMatchObject({ id: c.k.id, url: "https://www.mercadopago.com.br/x" });
    const pagina = { id: c.k.id, valor: 150, expira: new Date(), titulo: "Atendimento", parcelas: 3 };
    vi.stubGlobal("fetch", async () => resposta({ id: "p", init_point: "https://mercadopago.com.br.golpe.test/x" })); await expect(criarPagina(pagina)).rejects.toThrow();
    const f = vi.fn(async (_u: string, _o: RequestInit) => resposta({ id: "p", init_point: "https://www.mercadopago.com.br/y" })); vi.stubGlobal("fetch", f); await criarPagina(pagina); expect(String(f.mock.calls[0]![1].body)).not.toContain("Paciente");
  });
});

describe("documento assinado", () => {
  it("só PDF com assinatura, só no documento emitido do mesmo paciente, só para a nutricionista", async () => {
    const pdf = (t: string) => new Uint8Array(Buffer.from(`%PDF-1.7 ${t}`));
    expect(conferir("documento_assinado", pdf("nada"))).toMatchObject({ status: 415 }); expect(conferir("documento_assinado", pdf("/ByteRange [0 1 2 3]"))).toEqual({ mime: "application/pdf" });
    const pac = await novoPaciente("5551977770000"), outro = await novoPaciente("5551977770001");
    const arq = async (p: string) => (await q(nutri, "insert into app.arquivo (consultorio_id, criado_por, paciente_id, categoria, nome, mime, tamanho, chave) values ($1,$2,$3,'documento_assinado','a.pdf','application/pdf',10,gen_random_uuid()::text) returning id", [nutri.consultorioId, nutri.usuarioId, p]))[0]!.id as string;
    const doc = (await q(nutri, "insert into app.documento (consultorio_id, criado_por, paciente_id, categoria, titulo, texto) values ($1,$2,$3,'relatorio','Relatório','Texto do relatório.') returning id", [nutri.consultorioId, nutri.usuarioId, pac]))[0]!.id as string, a = await arq(pac);
    await expect(q(nutri, "select app.anexar_assinado($1,$2)", [doc, a])).rejects.toThrow(/nao_encontrado/);
    await q(nutri, "select app.emitir_documento($1,'ABCDEFGHJKLM')", [doc]); await expect(q(nutri, "select app.anexar_assinado($1,$2)", [doc, await arq(outro)])).rejects.toThrow(/nao_encontrado/);
    await q(nutri, "select app.anexar_assinado($1,$2)", [doc, a]); const e = (await q(nutri, "select app.entregar($1,'documento',$2,'Relatório','{}') id", [pac, doc]))[0]!.id; expect((await q(nutri, "select arquivo_id from app.entrega where id = $1", [e]))[0]!.arquivo_id).toBe(a);
    const anexo = (await q(nutri, "insert into app.arquivo (consultorio_id, criado_por, paciente_id, categoria, nome, mime, tamanho, chave) values ($1,$2,$3,'anexo','b.pdf','application/pdf',10,gen_random_uuid()::text) returning id", [nutri.consultorioId, nutri.usuarioId, pac]))[0]!.id;
    expect((await q(estagiaria, "select id from app.arquivo where paciente_id = $1", [pac])).map((l) => l.id)).toEqual([anexo]); await expect(q(estagiaria, "select app.anexar_assinado($1,$2)", [doc, a])).rejects.toThrow(/sem_permissao/);
  });
});

describe("questionários com licença", () => {
  const de = (c: string) => LICENCIADOS.find((l) => l.chave === c)!, linhas = (n: number) => Array.from({ length: n }, (_, i) => `Pergunta de teste ${i + 1}`).join("\n");
  it("confere contagem e pontos, e calcula a faixa", () => {
    const op = "- nada (0)\n- pouco (1)\n- médio (2)\n- muito (3)\n", m = montarLicenciado(de("epworth"), op + linhas(8));
    if ("erro" in m) throw new Error(m.erro);
    expect(Perguntas.safeParse(m.perguntas).success).toBe(true); expect(resultadoDe(m.perguntas, Object.fromEntries(m.perguntas.map((p) => [p.id, "médio (2)"])))).toEqual({ pontos: 16, completo: true, faixa: "sonolência excessiva grave" });
    for (const t of [op + linhas(7), linhas(8), "- a (0)\n- b (2)\n" + linhas(8)]) expect(montarLicenciado(de("epworth"), t)).toHaveProperty("erro");
    expect(montarLicenciado(de("bristol"), "Tipo\n" + [1, 2, 3, 4, 5, 6, 7].map((x) => `- tipo ${x}`).join("\n"))).toHaveProperty("perguntas");
  });
  it("MNA aceita meio ponto e exige as faixas", () => {
    const t = "- não (0)\n- sim (1)\n" + linhas(16) + "\nPenúltima\n- a (0,5)\n- b (7)\nÚltima\n- a (0)\n- b (7)";
    expect(montarLicenciado(de("mna"), t)).toHaveProperty("erro"); const m = montarLicenciado(de("mna"), t + "\nFaixas: 0-16,5 baixa; 17-23,5 média; 24-30 alta"); if ("erro" in m) throw new Error(m.erro);
    expect(resultadoDe(m.perguntas, { ...Object.fromEntries(m.perguntas.map((p) => [p.id, "sim (1)"])), mna_17: "a (0,5)", mna_18: "b (7)" })).toMatchObject({ pontos: 23.5, faixa: "média" });
  });
  it("PSQI segue a regra da universidade", () => {
    const m = montarLicenciado(de("psqi"), "- nunca (0)\n- pouco (1)\n- às vezes (2)\n- sempre (3)\n" + linhas(19)); if ("erro" in m) throw new Error(m.erro);
    const base = (o: string) => Object.fromEntries(m.perguntas.map((p) => [p.id, p.tipo === "unica" ? o : null]));
    expect(psqi({ ...base("nunca (0)"), psqi_1: "23:00", psqi_2: 15, psqi_3: "7h", psqi_4: 7 })).toMatchObject({ total: 0 });
    expect(psqi({ ...base("sempre (3)"), psqi_1: "22:00", psqi_2: 61, psqi_3: "08:00", psqi_4: 4, psqi_5j_qual: "barulho" })).toMatchObject({ total: 21 });
    // 5j sem descrição vale zero: 9 pontos ficam no degrau 1, com descrição passam ao 2.
    const r = { ...base("nunca (0)"), psqi_1: "23:00", psqi_2: 10, psqi_3: "07:00", psqi_4: 7, psqi_5b: "sempre (3)", psqi_5c: "sempre (3)", psqi_5d: "sempre (3)", psqi_5j: "pouco (1)" };
    expect(psqi(r)).toMatchObject({ total: 1 }); expect(psqi({ ...r, psqi_5j_qual: "x" })).toMatchObject({ total: 2 });
    expect(psqi({ ...r, psqi_6: null })).toHaveProperty("falta"); expect(psqi({ ...r, psqi_4: 9 })).toHaveProperty("falta"); expect(psqi({})).toBeNull();
  });
});

it("o link da chamada acompanha a consulta remarcada", async () => {
  const pac = (await novoPaciente("51999990077")) as unknown, paciente = typeof pac === "string" ? pac : (pac as { id: string }).id;
  const c = await novaConsulta(paciente), cid = typeof c === "string" ? c : (c as unknown as { id: string }).id, h = "ab".repeat(32);
  const dono = <T>(sql: string, v: unknown[] = []) => banco.transacao(async (tx) => { await tx.query("set local role postgres"); return (await tx.query(sql, v)).rows as T[]; });
  await dono("insert into app.link_publico (consultorio_id, criado_por, paciente_id, tipo, alvo_id, codigo_hash, expira_em) select $1, $2, $3, 'chamada', $4, $5, fim + interval '1 day' from app.consulta where id = $4", [nutri.consultorioId, nutri.usuarioId, paciente, cid, h]);
  const sobra = async () => (await dono<{ dia: boolean }>("select l.expira_em = c.fim + interval '1 day' dia from app.link_publico l join app.consulta c on c.id = l.alvo_id where l.codigo_hash = $1", [h]))[0]!.dia;
  await q(nutri, "update app.consulta set inicio = inicio + interval '5 days', fim = fim + interval '5 days' where id = $1", [cid]);
  expect(await sobra()).toBe(true);
  await dono("update app.link_publico set cancelado_em = now() where codigo_hash = $1", [h]);
  await q(nutri, "update app.consulta set inicio = inicio + interval '5 days', fim = fim + interval '5 days' where id = $1", [cid]);
  expect(await sobra()).toBe(false);
});

it("consulta online daqui a dois meses recebe link que dura até ela", async () => {
  const pac = (await novoPaciente("51999990078")) as unknown, paciente = typeof pac === "string" ? pac : (pac as { id: string }).id;
  const c = await novaConsulta(paciente), cid = typeof c === "string" ? c : (c as unknown as { id: string }).id, h = "cd".repeat(32);
  const dono = (sql: string, v: unknown[] = []) => banco.transacao(async (tx) => { await tx.query("set local role postgres"); return (await tx.query(sql, v)).rows as Record<string, unknown>[]; });
  await dono("update app.consulta set modalidade = 'online', inicio = inicio + interval '60 days', fim = fim + interval '60 days' where id = $1", [cid]);
  await dono("update app.paciente set nascimento = '1990-01-01' where id = $1", [paciente]);
  await dono("insert into app.termo_aceite (consultorio_id, paciente_id, tipo, versao, meio, registrado_por) values ($1, $2, 'teleconsulta', '1', 'verbal', $3)", [nutri.consultorioId, paciente, nutri.usuarioId]);
  await q(nutri, "select app.criar_link($1, 'chamada', $2, $3, 24)", [paciente, cid, h]);
  expect((await dono("select l.expira_em = c.fim + interval '1 day' ok from app.link_publico l join app.consulta c on c.id = l.alvo_id where l.codigo_hash = $1", [h]))[0]!.ok).toBe(true);
});
