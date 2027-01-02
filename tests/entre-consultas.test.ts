import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { abrirLocal, comoRotina, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { linhasDe, notaGeral, notasAoMudar, opcoesComNotas, semNotas, sinaisDe } from "../src/nucleo/checkin";
import { chaveExplicacao, type Pergunta } from "../src/nucleo/formulario";
import { conferirRespostas } from "../src/nucleo/paciente";

const ps: Pergunta[] = [
  { id: "plano", tipo: "escala", texto: "Plano", melhor: "alto", peso: 3 }, { id: "dor", tipo: "escala", texto: "Dor", melhor: "baixo" },
  { id: "veg", tipo: "unica", texto: "Vegetais", opcoes: ["Nenhum", "Alguns", "Muitos"], notas: [0, 2, 4], explicar: ["Nenhum"] },
  { id: "peso", tipo: "numero", texto: "Medida de hoje", unidade: "kg" }, { id: "km", tipo: "numero", texto: "Caminhada", unidade: "km" }, { id: "livre", tipo: "longo", texto: "Conte" }];
describe("nota e sinais", () => {
  it("pesa as respostas, inverte o que é ruim e ignora o que ficou em branco", () => {
    expect(notaGeral(ps, { plano: "10", dor: "0", veg: "Muitos" })).toBe(100);
    expect(notaGeral(ps, { plano: "0", dor: "0" })).toBe(25); // (0 x 3 + 100) / 4
    expect(notaGeral(ps, { livre: "oi", peso: 80 })).toBeNull();
    expect(JSON.stringify(semNotas(ps))).not.toMatch(/notas|melhor|"peso":3/);
  });
  it("opção marcada exige explicação, e explicação sobrando não é guardada", () => {
    expect(conferirRespostas(ps, { veg: "Nenhum" })).toEqual({ falta: "Vegetais (explique a resposta)" });
    expect(conferirRespostas(ps, { veg: "Nenhum", [chaveExplicacao("veg")]: " Viagem " })).toEqual({ respostas: { veg: "Nenhum", "veg:exp": "Viagem" } });
    expect(conferirRespostas(ps, { veg: "Muitos", [chaveExplicacao("veg")]: "x" })).toEqual({ respostas: { veg: "Muitos" } });
  });
  it("a nota acompanha a opção quando a lista muda", () => {
    expect(notasAoMudar(["Ruim", "Bom"], [0, 4], ["Ruim", "Médio", "Bom"])).toEqual([0, null, 4]);
    expect(notasAoMudar(["Ruim", "Bom"], [0, 4], ["Ruim", "Boa"])).toEqual([0, 4]);
    expect(opcoesComNotas(["Ruim", "", "Ruim", " Bom "], [0, null, 2, 4])).toEqual({ opcoes: ["Ruim", "Bom"], notas: [0, 4] });
  });
  const em = (d: number, plano: number | null) => ({ monitoramento_id: "m", titulo: "Semana", perguntas: ps, vence_em: new Date(Date.UTC(2026, 0, d)), respondido_em: plano === null ? null : new Date(Date.UTC(2026, 0, d)), respostas: plano === null ? null : { plano: String(plano), peso: 80 - d / 10, km: d } });
  it("gráfico junta a mesma pergunta e esconde o peso de quem combinou não ver", () => {
    expect(linhasDe([em(8, 5), em(1, 7)]).map((l) => [l.titulo, l.pontos.map((p) => p.y)])).toEqual([["Plano", [7, 5]], ["Medida de hoje", [79.9, 79.2]], ["Caminhada", [1, 8]]]);
    expect(linhasDe([em(8, 5), em(1, 7)], true).map((l) => l.titulo)).toEqual(["Plano", "Caminhada"]);
  });
  it("avisa silêncio e queda que se mantém, não uma semana ruim", () => {
    const agora = Date.UTC(2026, 5, 1);
    expect(sinaisDe([em(1, 9), em(8, 9), em(15, 3)], agora)).toEqual([]);
    expect(sinaisDe([em(1, 9), em(8, 9), em(15, 3), em(22, 4)], agora)[0]).toMatch(/caiu de 90 para 40/);
    expect(sinaisDe([em(1, 9), em(8, null), em(15, null)], agora)).toEqual(["Não respondeu às últimas 2 vezes: Semana."]);
  });
});

let banco: Banco, nutri: Quem, p: string;
const q = (sql: string, v: unknown[] = []) => comoUsuario(banco, nutri, async (tx) => (await tx.query(sql, v)).rows);
const dono = (sql: string, v: unknown[] = []) => banco.transacao(async (tx) => { await tx.query("set local role postgres"); return (await tx.query(sql, v)).rows; });
const acompanhar = () => comoRotina(banco, async (tx) => { await tx.query("select app.rotina_app()"); await tx.query("select app.rotina_acompanhar('https://exemplo.test')"); });
beforeAll(async () => {
  banco = await abrirLocal();
  await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ('ana','ana','ana@teste.test',true,true),('lia','lia','lia@teste.test',true,true)"));
  nutri = { usuarioId: "ana" }; nutri = { usuarioId: "ana", consultorioId: (await q("select app.criar_consultorio('Consultório', 'CRN 0000') id"))[0]!.id as string };
  p = (await q("insert into app.paciente (consultorio_id, nome, email, aceita_email, criado_por) values ($1,'Lia','lia@teste.test',true,'ana') returning id", [nutri.consultorioId]))[0]!.id as string;
  await dono("insert into app.acesso_app (consultorio_id, paciente_id, usuario_id, email, codigo_hash, aceito_em, criado_por) values ($1,$2,'lia','lia@teste.test',repeat('a',64),'2025-01-01','ana')", [nutri.consultorioId, p]);
}, 60_000);
const criar = async (x: Record<string, unknown>) => { const v: Record<string, unknown> = { titulo: "Semana", perguntas: JSON.stringify(ps), hora: "00:00", prazo_horas: 48, vale_desde: "2026-01-01T00:00Z", consultorio_id: nutri.consultorioId, paciente_id: p, criado_por: "ana", ...x }, k = Object.keys(v); return (await q(`insert into app.monitoramento (${k.join(",")}) values (${k.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(v)))[0]!.id as string; };
const dias = async (m: string) => (await q("select dia::text from app.envio_monitoramento where monitoramento_id = $1 order by dia", [m])).map((l) => l.dia as string);
describe("agenda e avisos no banco", () => {
  it("dias da semana, três semanas e datas escolhidas", async () => {
    const a = await criar({ frequencia: "dias", dias: [1, 4], inicio: "2026-02-01", termino: "2026-02-15" }), b = await criar({ frequencia: "tres_semanas", inicio: "2026-02-01", termino: "2026-03-20" }), c = await criar({ frequencia: "datas", datas: ["2026-02-03", "2026-02-20", "2999-01-01"], inicio: "2026-02-03" });
    await q("select app.gerar_envios_daqui()");
    expect(await dias(a)).toEqual(["2026-02-02", "2026-02-05", "2026-02-09", "2026-02-12"]); expect(await dias(b)).toEqual(["2026-02-01", "2026-02-22", "2026-03-15"]); expect(await dias(c)).toEqual(["2026-02-03", "2026-02-20"]);
    await expect(criar({ frequencia: "dias", inicio: "2026-02-01" })).rejects.toThrow(/monitoramento_agenda_check/);
  });
  it("manda um e-mail por envio, sem dado de saúde, e só quando a nutricionista ligou", async () => {
    const hoje = new Date(Date.now() - 36e5 * 3).toISOString().slice(0, 10);
    await criar({ frequencia: "uma", inicio: hoje, por_email: true }); await criar({ frequencia: "uma", inicio: hoje });
    await acompanhar(); await acompanhar();
    const l = await q("select assunto, canal, texto from app.mensagem"); expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ assunto: "perguntas", canal: "email" }); expect(l[0]!.texto).toMatch(/^Olá! Há perguntas.*\nhttps:\/\/exemplo\.test\/app\/monitoramento$/); expect(l[0]!.texto).not.toMatch(/Semana|Lia/);
    await dono("update app.paciente set aceita_email = false where id = $1", [p]); await criar({ frequencia: "uma", inicio: hoje, por_email: true }); await acompanhar();
    expect(await q("select 1 from app.mensagem")).toHaveLength(1);
  });
  it("lembra uma vez no fim do prazo e avisa o fim do serviço só quando ligado", async () => {
    const h = Number((await q("select extract(hour from now() at time zone 'America/Sao_Paulo') h"))[0]!.h), deDia = h >= 7 && h <= 21;
    // A data de criação é protegida por gatilho: só o teste a recua, com os gatilhos desligados.
    await banco.transacao(async (tx) => { await tx.query("set local role postgres"); await tx.query("set local session_replication_role = replica"); await tx.query("update app.envio_monitoramento set vence_em = now() + interval '5 hours', criado_em = now() - interval '40 hours' where vence_em > now()"); });
    await dono("insert into app.programa (id, consultorio_id, nome, consultas, intervalo_dias, valor, validade_meses, criado_por) values ('00000000-0000-4000-8000-000000000001',$1,'Mensal',1,30,100,1,'ana')", [nutri.consultorioId]);
    await dono("insert into app.programa_paciente (consultorio_id, paciente_id, programa_id, nome, consultas, intervalo_dias, falta_desconta, valor, inicio, fim, criado_por) values ($1,$2,'00000000-0000-4000-8000-000000000001','Mensal',1,30,false,100,current_date - 27,current_date + 4,'ana')", [nutri.consultorioId, p]);
    await acompanhar(); const textos = async () => (await dono("select texto from app.aviso")).map((x) => x.texto as string);
    expect((await textos()).filter((t) => t.startsWith("Seu acompanhamento"))).toHaveLength(0);
    await q("update app.consultorio set regras = regras || '{\"aviso_renovacao\": true}'"); await acompanhar(); await acompanhar();
    expect((await textos()).filter((t) => t.startsWith("Seu acompanhamento"))).toHaveLength(deDia ? 1 : 0);
    expect((await dono("select count(*)::int n from app.aviso where chave like 'lembrete:%'"))[0]!.n).toBe(deDia ? 3 : 0);
  });
  it("ninguém de fora chama as funções internas", async () => {
    for (const f of ["dias_de_envio(null)", "por_correio(null,null,null,null)", "rotina_acompanhar('https://x.test')"]) await expect(q(`select app.${f}`)).rejects.toThrow(/permission denied/);
    await expect(comoRotina(banco, (tx) => tx.query("select app.rotina_acompanhar('javascript:x')"))).rejects.toThrow(/endereco_invalido/);
  });
});
