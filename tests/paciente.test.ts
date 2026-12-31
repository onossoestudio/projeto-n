import { ATENDIMENTO, RECEPCAO } from "./papeis";
import { createHash, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { abrirLocal, comoPaciente, comoPublico, comoRotina, comoUsuario, type Banco, type Quem } from "../src/db/conexao";

let banco: Banco, nutri: Quem, sec: Quem, est: Quem, outra: Quem;
let lia: string, beto: string, alheio: string, aLia: string, aBeto: string;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const daqui = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const q = (quem: Quem, sql: string, v: unknown[] = []) => comoUsuario(banco, quem, async (tx) => (await tx.query(sql, v)).rows);
const pac = (usuarioId: string, acessoId: string | undefined, sql: string, v: unknown[] = []) => comoPaciente(banco, { usuarioId, acessoId }, async (tx) => (await tx.query(sql, v)).rows);
const rot = (sql: string, v: unknown[] = []) => comoRotina(banco, async (tx) => (await tx.query(sql, v)).rows);
const pessoa = (id: string, confirmado = true, fator = false) => banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, $3, $4)", [id, `${id}@teste.test`, confirmado, fator]));
const novo = async (quem: Quem, nome: string) => (await q(quem, "insert into app.paciente (consultorio_id, nome, criado_por) values ($1,$2,$3) returning id", [quem.consultorioId, nome, quem.usuarioId]))[0]!.id as string;
async function entrar(quem: Quem, paciente: string, usuario: string) {
  const id = (await q(quem, "select app.convidar_app($1, $2, $3, null) id", [paciente, `${usuario}@teste.test`, hash(randomUUID())]))[0]!.id;
  return (await pac(usuario, undefined, "select app.pac_aceitar($1) id", [id]))[0]!.id as string;
}
const registrar = (u: string, a: string, cat: string, texto: string | null, ml: number | null = null) => pac(u, a, "select app.pac_registrar($1, null, $2, $3, now(), null) id", [cat, texto, ml]);

beforeAll(async () => {
  banco = await abrirLocal();
  for (const p of ["ana", "sol", "eva", "ines"]) await pessoa(p, true, true);
  for (const p of ["lia", "beto", "alheio"]) await pessoa(p);
  await pessoa("semconfirmar", false);
  const abrir = async (id: string) => ({ usuarioId: id, consultorioId: (await q({ usuarioId: id }, "select app.criar_consultorio($1, 'CRN 0000') id", [`Consultório ${id}`]))[0]!.id as string });
  nutri = await abrir("ana"); outra = await abrir("ines");
  const convidar = async (id: string, f: string) => { await q(nutri, "select app.criar_convite($1, 'equipe', $2, $3, null, '{}', $4)", [`${id}@teste.test`, daqui(90), hash(id), f === "secretaria" ? RECEPCAO : ATENDIMENTO]); await q({ usuarioId: id }, "select app.aceitar_convite($1, '2026-12')", [hash(id)]); return { usuarioId: id, consultorioId: nutri.consultorioId }; };
  sec = await convidar("sol", "secretaria"); est = await convidar("eva", "estagiaria");
  lia = await novo(nutri, "Lia Um"); beto = await novo(nutri, "Beto Dois"); alheio = await novo(outra, "Alheio Três");
  aLia = await entrar(nutri, lia, "lia"); aBeto = await entrar(nutri, beto, "beto"); await entrar(outra, alheio, "alheio");
}, 60_000);

describe("convite e acesso", () => {
  it("só a nutricionista convida, e nunca o e-mail da equipe", async () => {
    const p = await novo(nutri, "Convite");
    for (const quem of [sec, est]) await expect(q(quem, "select app.convidar_app($1,'x@teste.test',$2,null)", [p, hash("a")])).rejects.toThrow(/sem_permissao/);
    await expect(q(outra, "select app.convidar_app($1,'x@teste.test',$2,null)", [p, hash("a")])).rejects.toThrow(/nao_encontrado/);
    await expect(q(nutri, "select app.convidar_app($1,'SOL@teste.test',$2,null)", [p, hash("a")])).rejects.toThrow(/email_da_equipe/);
  });
  it("convite só vale para o e-mail certo e confirmado, uma vez e no prazo", async () => {
    const p = await novo(nutri, "Prazo");
    const chamar = async (email: string, k: string) => (await q(nutri, "select app.convidar_app($1,$2,$3,null) id", [p, email, hash(k)]))[0]!.id;
    const k1 = await chamar("semconfirmar@teste.test", "k1");
    for (const u of ["semconfirmar", "beto"]) await expect(pac(u, undefined, "select app.pac_aceitar($1)", [k1])).rejects.toThrow(/convite_app_invalido/);
    const k2 = await chamar("lia@teste.test", "k2");
    expect(await pac("semconfirmar", undefined, "select * from app.pac_convites()")).toHaveLength(0);
    expect((await pac("lia", undefined, "select id from app.pac_convites()")).map((l) => l.id)).toEqual([k2]);
    if (banco.cliente.tipo === "local") await banco.cliente.pglite.exec(`reset role; update app.acesso_app set convite_expira_em = now() - interval '1 hour' where codigo_hash = '${hash("k2")}'; set role app_servidor`);
    await expect(pac("lia", undefined, "select app.pac_aceitar($1)", [k2])).rejects.toThrow(/convite_app_invalido/);
    const publico = () => comoPublico(banco, async (tx) => (await tx.query<{ c: { email: string } | null }>("select app.publico_convite_app($1) c", [hash("k3")])).rows[0]!.c);
    const k3 = await chamar("lia@teste.test", "k3");
    expect((await publico())!.email).toBe("li•••@teste.test");
    await pac("lia", undefined, "select app.pac_aceitar($1)", [k3]);
    await expect(pac("lia", undefined, "select app.pac_aceitar($1)", [k3])).rejects.toThrow(/convite_app_invalido/);
    expect(await publico()).toBeNull();
    // Dois perfis na mesma conta.
    expect((await pac("lia", undefined, "select * from app.pac_perfis()")).length).toBe(2);
    await expect(q(nutri, "select app.convidar_app($1,'lia@teste.test',$2,null)", [p, hash("k4")])).rejects.toThrow(/acesso_ja_aceito/);
    await q(nutri, "select app.encerrar_app($1)", [p]);
    expect((await pac("lia", undefined, "select * from app.pac_perfis()")).length).toBe(1);
  });
  it("o papel do paciente não lê tabela nem executa função da equipe", async () => {
    for (const t of ["paciente", "consulta", "entrega", "acesso_app", "registro_diario", "aviso", "arquivo", "formulario", "consultorio", "auditoria"]) await expect(pac("lia", aLia, `select * from app.${t}`)).rejects.toThrow(/permission denied/);
    await expect(pac("lia", aLia, "select * from identidade.usuario")).rejects.toThrow(/permission denied/);
    for (const f of ["pac_ficha()", "convidar_app(null,null,null,null)", "entregar(null,null,null,null,null)", "gerar_envios(null)", "rotina_avisos()", "avisar_paciente(null,'agua','x','x','/app')", "meus_acessos()", "equipe()"]) await expect(pac("lia", aLia, `select app.${f}`)).rejects.toThrow(/permission denied/);
  });
  it("todas as funções pac_* recusam acesso de outra pessoa, e a equipe não as executa", async () => {
    const id = randomUUID(), cs = ["pac_inicio()", "pac_entregas('{plano}')", `pac_entrega('${id}')`, "pac_diario(null,null,10)", "pac_agua(current_date)", "pac_registrar('agua',null,null,200,now(),null)", `pac_apagar_registro('${id}')`, "pac_desfazer_agua()", `pac_comentar('${id}','oi')`,
      "pac_envios()", `pac_responder('${id}','{}')`, "pac_consultas()", "pac_avisos()", "pac_ler_avisos()", "pac_preferencias('x','{}')", "pac_estagiaria(true)", "pac_marca()", "pac_inscrever('x','x','x')", `pac_arquivo('${id}')`, "pac_sair_do_consultorio()", "pac_identidade()", "pac_logo()",
      "pac_meses()", "pac_recados(null,10)", "pac_mandar_recado('oi')", "pac_ler_recados()", "pac_previas()", `pac_responder_previa('${id}','{}')`, `pac_abrir_chamada('${id}','x')`, `pac_editar_registro('${id}',null,'x',now(),'[]',null,false)`];
    for (const f of cs) {
      await expect(pac("beto", aLia, `select * from app.${f}`), f).rejects.toThrow(/sem_permissao/);
      await expect(pac("lia", undefined, `select * from app.${f}`), f).rejects.toThrow(/sem_permissao/);
      await expect(q(nutri, `select * from app.${f}`), f).rejects.toThrow(/permission denied/);
    }
    const todas = (await banco.transacao((tx) => tx.query<{ n: string }>("select proname n from pg_proc where proname like 'pac\\_%'"))).rows.map((l) => l.n);
    const vistas = new Set(cs.map((c) => c.split("(")[0]));
    expect(todas.filter((n) => !vistas.has(n)).sort()).toEqual(["pac_aceitar", "pac_convites", "pac_desinscrever", "pac_excluir_conta", "pac_ficha", "pac_perfis"]);
  });
  it("a equipe não lê o resumo do convite nem as inscrições de aviso", async () => {
    await expect(q(nutri, "select codigo_hash from app.acesso_app")).rejects.toThrow(/permission denied/);
    for (const t of ["aviso", "inscricao_push"]) await expect(q(nutri, `select * from app.${t}`)).rejects.toThrow(/permission denied/);
    expect((await q(sec, "select email from app.acesso_app")).length).toBeGreaterThan(0);
    expect(await q(est, "select id from app.acesso_app")).toHaveLength(0);
    expect((await q(outra, "select paciente_id from app.acesso_app")).map((l) => l.paciente_id)).toEqual([alheio]);
  });
});

describe("chat", () => {
  const ler = (u: string, a: string) => pac(u, a, "select equipe, texto, lido from app.pac_recados(null, 50)");
  it("vai e volta entre a pessoa e a nutricionista, e ninguém mais lê", async () => {
    await pac("lia", aLia, "select app.pac_mandar_recado('Posso trocar o pão?')"); await q(nutri, "select app.mandar_recado($1,'Pode, por tapioca.')", [lia]);
    expect((await ler("lia", aLia)).map((r) => [r.equipe, r.texto])).toEqual([[true, "Pode, por tapioca."], [false, "Posso trocar o pão?"]]);
    expect(await ler("beto", aBeto)).toHaveLength(0);
    for (const quem of [sec, est, outra]) { expect(await q(quem, "select 1 from app.recado")).toHaveLength(0); await expect(q(quem, "select app.mandar_recado($1,'oi')", [lia])).rejects.toThrow(/sem_permissao|nao_encontrado/); }
    await expect(pac("lia", aLia, "select * from app.recado")).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "insert into app.recado (consultorio_id, paciente_id, da_equipe, texto, criado_por) values ($1,$2,false,'forjada','ana')", [nutri.consultorioId, lia])).rejects.toThrow(/permission denied|row-level/);
  });
  it("conta as não lidas e avisa sem mostrar o texto", async () => {
    expect(Number((await pac("lia", aLia, "select app.pac_inicio() -> 'recados' n"))[0]!.n)).toBe(1);
    expect(JSON.stringify(await pac("lia", aLia, "select texto, rota from app.pac_avisos()"))).not.toMatch(/tapioca/);
    await pac("lia", aLia, "select app.pac_ler_recados()");
    expect(Number((await pac("lia", aLia, "select app.pac_inicio() -> 'recados' n"))[0]!.n)).toBe(0);
  });
  it("desligado pela nutricionista, a pessoa lê e não escreve", async () => {
    await q(nutri, "insert into app.ajuste_app (paciente_id, conversa, consultorio_id, criado_por) values ($1,false,$2,$3)", [beto, nutri.consultorioId, nutri.usuarioId]);
    await expect(pac("beto", aBeto, "select app.pac_mandar_recado('oi')")).rejects.toThrow(/conversa_fechada/);
    await q(nutri, "select app.mandar_recado($1,'Recado')", [beto]); expect(await ler("beto", aBeto)).toHaveLength(1);
    const p = await novo(nutri, "Sem app"); await expect(q(nutri, "select app.mandar_recado($1,'oi')", [p])).rejects.toThrow(/sem_acesso_app/);
  });
});

describe("exames e trocas entregues", () => {
  it("exame só sai revisado, e cada um vê o seu", async () => {
    const c = (await q(nutri, "insert into app.coleta (consultorio_id, criado_por, paciente_id, data, resultados) values ($1,$2,$3,current_date,'[]') returning id", [nutri.consultorioId, nutri.usuarioId, lia]))[0]!.id;
    const sai = (quem = nutri) => q(quem, "select app.entregar($1,'exame',$2,'Exames','{}')", [lia, c]);
    await expect(sai()).rejects.toThrow(/nao_encontrado/);
    await q(nutri, "update app.coleta set estado = 'revisado' where id = $1", [c]); await expect(sai(sec)).rejects.toThrow(/sem_permissao/); await sai();
    await q(nutri, "select app.entregar($1,'substituicao',$1,'Lista de substituição','{}')", [lia]);
    await expect(q(nutri, "select app.entregar($1,'substituicao',$2,'Lista','{}')", [lia, beto])).rejects.toThrow(/nao_encontrado/);
    expect(await pac("lia", aLia, "select * from app.pac_entregas('{exame,substituicao}')")).toHaveLength(2);
    expect(await pac("beto", aBeto, "select * from app.pac_entregas('{exame,substituicao}')")).toHaveLength(0);
    expect((await pac("lia", aLia, "select rota from app.pac_avisos()")).map((x) => x.rota)).toEqual(expect.arrayContaining(["/app/exames", "/app/substituicoes"]));
  });
});

describe("diário", () => {
  it("cada um vê o seu; a secretária não vê nada", async () => {
    await registrar("lia", aLia, "refeicao", "Almoço da Lia");
    expect(await pac("beto", aBeto, "select * from app.pac_diario(null,null,50)")).toHaveLength(0);
    expect((await q(nutri, "select comentario from app.registro_diario")).map((l) => l.comentario)).toEqual(["Almoço da Lia"]);
    expect(await q(est, "select 1 from app.registro_diario")).toHaveLength(1);
    for (const quem of [sec, outra]) expect(await q(quem, "select 1 from app.registro_diario")).toHaveLength(0);
  });
  it("exige foto ou comentário e recusa data fora do prazo", async () => {
    await expect(registrar("lia", aLia, "refeicao", "  ")).rejects.toThrow();
    await expect(registrar("lia", aLia, "agua", null)).rejects.toThrow();
    await expect(pac("lia", aLia, "select app.pac_registrar('outro',null,'x',null,now() + interval '1 day',null)")).rejects.toThrow(/data_do_diario/);
    await expect(pac("lia", aLia, "select app.pac_registrar('outro',null,null,null,now(),$1)", [JSON.stringify({ mime: "application/pdf", tamanho: 10, chave: randomUUID() })])).rejects.toThrow(/sem_permissao/);
  });
  it("foto do diário abre para o dono e não para outro paciente", async () => {
    await pac("lia", aLia, "select app.pac_registrar('refeicao','Jantar',null,null,now(),$1)", [JSON.stringify({ mime: "image/jpeg", tamanho: 10, chave: randomUUID() })]);
    const a = (await pac("lia", aLia, "select arquivo from app.pac_diario(null,null,50) where arquivo is not null"))[0]!.arquivo;
    expect(await pac("lia", aLia, "select * from app.pac_arquivo($1)", [a])).toHaveLength(1);
    expect(await pac("beto", aBeto, "select * from app.pac_arquivo($1)", [a])).toHaveLength(0);
  });
  it("só a nutricionista reage e comenta, e o paciente é avisado sem conteúdo", async () => {
    const id = (await q(nutri, "select id from app.registro_diario where comentario = 'Almoço da Lia'"))[0]!.id;
    for (const quem of [sec, est]) await expect(q(quem, "select app.reagir_diario($1,'gostei')", [id])).rejects.toThrow(/sem_permissao/);
    await expect(q(outra, "select app.comentar_diario($1,'oi')", [id])).rejects.toThrow(/nao_encontrado/);
    await q(nutri, "select app.reagir_diario($1,'gostei')", [id]); await q(nutri, "select app.comentar_diario($1,'Segredo clínico')", [id]);
    const av = await pac("lia", aLia, "select texto from app.pac_avisos() where rota = '/app/diario'");
    expect(av).toHaveLength(2); expect(JSON.stringify(av)).not.toMatch(/Segredo|Lia/);
    await expect(pac("beto", aBeto, "select app.pac_comentar($1,'oi')", [id])).rejects.toThrow(/nao_encontrado/);
    await pac("lia", aLia, "select app.pac_comentar($1,'Obrigada')", [id]);
    expect((await pac("lia", aLia, "select comentarios from app.pac_diario(null,null,50) where id = $1", [id]))[0]!.comentarios).toHaveLength(2);
  });
  it("água soma por dia e desfaz o último copo", async () => {
    for (const ml of [300, 200]) await pac("lia", aLia, "select app.pac_registrar('agua',null,null,$1::int,now() - make_interval(secs => $1::int),null)", [ml]);
    const soma = async () => Number((await pac("lia", aLia, "select app.pac_agua((now() at time zone 'America/Sao_Paulo')::date) n"))[0]!.n);
    expect(await soma()).toBe(500); await pac("lia", aLia, "select app.pac_desfazer_agua()"); expect(await soma()).toBe(300);
  });
  it("registra sem foto e sem comentário quando diz o que comeu, e recusa porção malformada", async () => {
    const reg = (porcoes: unknown, cat = "refeicao", ref: string | null = null) => pac("lia", aLia, "select app.pac_registrar($1,$2,null,null,now(),null,$3) id", [cat, ref, JSON.stringify(porcoes)]);
    const arroz = { nome: "Arroz", quanto: "3 colheres", plano: null, nao: false };
    const id = (await reg([arroz]))[0]!.id; expect((await reg([], "refeicao", "Café da manhã"))[0]!.id).toBeTruthy();
    expect((await pac("lia", aLia, "select porcoes, editado, editavel from app.pac_diario(null,null,50) where id = $1", [id]))[0]).toEqual({ porcoes: [arroz], editado: null, editavel: true });
    await expect(reg([])).rejects.toThrow(); await expect(reg(Array(41).fill(arroz))).rejects.toThrow(); await expect(reg([arroz], "exercicio")).rejects.toThrow();
  });
  it("edita o próprio registro, nunca o de outra pessoa nem o fechado", async () => {
    const id = (await registrar("lia", aLia, "refeicao", "Era assim"))[0]!.id, editar = (u: string, a: string, texto = "Ficou assim") => pac(u, a, "select app.pac_editar_registro($1,'Almoço',$2,now(),'[]',null,false)", [id, texto]);
    await expect(editar("beto", aBeto)).rejects.toThrow(/nao_encontrado/); await editar("lia", aLia);
    const r = (await q(nutri, "select comentario, refeicao, editado_em from app.registro_diario where id = $1", [id]))[0]!;
    expect([r.comentario, r.refeicao, !!r.editado_em]).toEqual(["Ficou assim", "Almoço", true]);
    if (banco.cliente.tipo === "local") await banco.cliente.pglite.exec(`reset role; set session_replication_role = replica; update app.registro_diario set criado_em = now() - interval '31 days', quando = now() - interval '31 days' where id = '${id}'; set session_replication_role = origin; set role app_servidor`);
    await expect(editar("lia", aLia)).rejects.toThrow(/registro_fechado/);
    const m = await pac("lia", aLia, "select mes, registros, dias, agua from app.pac_meses()");
    expect(m.length).toBeGreaterThanOrEqual(2); expect(m.every((x) => /^\d{4}-\d{2}$/.test(String(x.mes)))).toBe(true);
    expect((await pac("beto", aBeto, "select * from app.pac_meses()"))).toHaveLength(0);
  });
  it("recusar a estagiária esconde o diário dela na hora", async () => {
    await pac("lia", aLia, "select app.pac_estagiaria(true)");
    expect(await q(est, "select 1 from app.registro_diario")).toHaveLength(0);
    await pac("lia", aLia, "select app.pac_estagiaria(false)");
  });
});

describe("entregas", () => {
  it("nada chega sem a nutricionista entregar, e a origem precisa ser do paciente", async () => {
    const av = (await q(nutri, "insert into app.avaliacao (consultorio_id, paciente_id, data, medidas, criado_por) values ($1,$2,current_date,'{\"peso\":60}',$3) returning id", [nutri.consultorioId, lia, nutri.usuarioId]))[0]!.id;
    const vistas = (u: string, a: string) => pac(u, a, "select id from app.pac_entregas('{avaliacao}')");
    expect(await vistas("lia", aLia)).toHaveLength(0);
    await expect(q(est, "select app.entregar($1,'avaliacao',$2,'A','{}')", [lia, av])).rejects.toThrow(/sem_permissao/);
    await expect(q(nutri, "select app.entregar($1,'avaliacao',$2,'A','{}')", [beto, av])).rejects.toThrow(/nao_encontrado/);
    await expect(q(outra, "select app.entregar($1,'avaliacao',$2,'A','{}')", [lia, av])).rejects.toThrow(/nao_encontrado/);
    const foto = (await q(nutri, "insert into app.arquivo (consultorio_id, paciente_id, categoria, nome, mime, tamanho, chave, criado_por) values ($1,$2,'foto_avaliacao','f','image/png',9,$3,$4) returning id", [nutri.consultorioId, lia, randomUUID(), nutri.usuarioId]))[0]!.id as string;
    expect(await pac("lia", aLia, "select * from app.pac_arquivo($1)", [foto])).toHaveLength(0);
    await q(nutri, "select app.entregar($1,'avaliacao',$2,'A',$3)", [lia, av, JSON.stringify({ folha: { blocos: [{ t: "foto", arquivo: foto }] }, fonte: { interno: 1 } })]);
    expect(await pac("lia", aLia, "select * from app.pac_arquivo($1)", [foto])).toHaveLength(1);
    const [e] = await vistas("lia", aLia); expect(await vistas("beto", aBeto)).toHaveLength(0);
    expect(JSON.stringify((await pac("lia", aLia, "select app.pac_entrega($1) c", [e!.id]))[0])).not.toContain("interno");
    expect((await pac("beto", aBeto, "select app.pac_entrega($1) c", [e!.id]))[0]!.c).toBeNull();
    await q(nutri, "update app.entrega set retirado_em = now() where id = $1", [e!.id]);
    expect((await pac("lia", aLia, "select app.pac_entrega($1) c", [e!.id]))[0]!.c).toBeNull();
    expect(await pac("lia", aLia, "select * from app.pac_arquivo($1)", [foto])).toHaveLength(0);
  });
});

describe("monitoramento", () => {
  const criar = (o: { freq: string; inicio: string; hora?: string; prazo?: number; desde?: string }) => q(nutri, "insert into app.monitoramento (consultorio_id, paciente_id, titulo, perguntas, frequencia, inicio, hora, prazo_horas, vale_desde, criado_por) values ($1,$2,'Check-in',$3,$4,$5,$6,$7,$8,$9) returning id",
    [nutri.consultorioId, lia, JSON.stringify([{ id: "a", tipo: "texto", texto: "Como foi?" }]), o.freq, o.inicio, o.hora ?? "00:00", o.prazo ?? 48, o.desde ?? new Date().toISOString(), nutri.usuarioId]).then((l) => l[0]!.id as string);
  const dias = async (m: string) => (await q(nutri, "select dia::text from app.envio_monitoramento where monitoramento_id = $1 order by dia", [m])).map((l) => l.dia);
  it("mensal no dia 31 cai no último dia e volta ao 31, sem duplicar", async () => {
    // Recua o aceite para a geração alcançar o passado.
    const db = banco.cliente.tipo === "local" ? banco.cliente.pglite : null;
    await db!.exec("reset role; update app.acesso_app set aceito_em = '2025-01-01' where usuario_id = 'lia'; set role app_servidor");
    const m = await criar({ freq: "mensal", inicio: "2026-01-31", desde: "2026-01-01T00:00Z" });
    await q(nutri, "select app.gerar_envios_daqui()"); await q(nutri, "select app.gerar_envios_daqui()"); await rot("select app.rotina_app()");
    const d = await dias(m);
    expect(d.slice(0, 4)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]); expect(new Set(d).size).toBe(d.length);
  });
  it("criar com data passada não gera atraso falso; pausado não gera", async () => {
    const m = await criar({ freq: "diaria", inicio: daqui(-30), prazo: 24 });
    await q(nutri, "select app.gerar_envios_daqui()"); expect((await dias(m)).length).toBeLessThanOrEqual(2);
    const p = await criar({ freq: "diaria", inicio: daqui(-1) });
    await q(nutri, "update app.monitoramento set pausado_em = now() where id = $1", [p]);
    await q(nutri, "select app.gerar_envios_daqui()"); expect(await dias(p)).toHaveLength(0);
  });
  it("envio guarda cópia das perguntas; responde uma vez, só o dono", async () => {
    const m = await criar({ freq: "uma", inicio: daqui(-1), prazo: 100 });
    await pac("lia", aLia, "select app.pac_inicio()");
    await q(nutri, "update app.monitoramento set perguntas = '[{\"id\":\"b\",\"tipo\":\"texto\",\"texto\":\"Outra\"}]' where id = $1", [m]);
    const e = (await q(nutri, "select id, perguntas from app.envio_monitoramento where monitoramento_id = $1", [m]))[0]!;
    expect(JSON.stringify(e.perguntas)).toContain("Como foi?");
    await expect(pac("beto", aBeto, "select app.pac_responder($1,'{\"a\":\"x\"}')", [e.id])).rejects.toThrow(/envio_encerrado/);
    await pac("lia", aLia, "select app.pac_responder($1,'{\"a\":\"Bem\"}')", [e.id]);
    await expect(pac("lia", aLia, "select app.pac_responder($1,'{\"a\":\"Mudei\"}')", [e.id])).rejects.toThrow(/envio_encerrado/);
    expect(await q(sec, "select 1 from app.envio_monitoramento")).toHaveLength(0);
    await expect(q(nutri, "update app.envio_monitoramento set respostas = '{}' where id = $1", [e.id])).rejects.toThrow(/permission denied/);
  });
});

describe("avisos e saída", () => {
  const ok = ["https://web.push.apple.com/abc", "B".repeat(87), "a".repeat(22)];
  it("só aceita os serviços de aviso dos navegadores", async () => {
    for (const u of ["https://exemplo.test/x", "http://web.push.apple.com/x", "https://web.push.apple.com.exemplo.test/x", "https://localhost/x", "https://fcm.googleapis.com@exemplo.test/"]) await expect(pac("lia", aLia, "select app.pac_inscrever($1,$2,$3)", [u, ok[1], ok[2]]), u).rejects.toThrow();
    await pac("lia", aLia, "select app.pac_inscrever($1,$2,$3)", ok);
  });
  it("cada aviso sai uma vez, sem nome, e respeita a preferência", async () => {
    await rot("select * from app.rotina_avisos()");
    const m = async () => { const id = (await registrar("lia", aLia, "outro", "x"))[0]!.id; await q(nutri, "select app.reagir_diario($1,'forca')", [id]); return rot("select * from app.rotina_avisos()"); };
    const um = await m(); expect(um).toHaveLength(1); expect(JSON.stringify(um)).not.toMatch(/Lia|Consultório/);
    expect(await rot("select * from app.rotina_avisos()")).toHaveLength(0);
    await pac("lia", aLia, "select app.pac_preferencias('Li','{\"interacao\":false}')"); expect(await m()).toHaveLength(0);
  });
  it("encerrar corta na hora; excluir a conta apaga o acesso e mantém o prontuário", async () => {
    await q(nutri, "select app.termino_app($1, null)", [beto]); await q(nutri, "select app.encerrar_app($1)", [beto]);
    await expect(pac("beto", aBeto, "select app.pac_inicio()")).rejects.toThrow(/sem_permissao/);
    await pac("lia", aLia, "select app.pac_excluir_conta()");
    await expect(pac("lia", aLia, "select app.pac_inicio()")).rejects.toThrow(/sem_permissao/);
    expect((await q(nutri, "select 1 from app.registro_diario where paciente_id = $1", [lia])).length).toBeGreaterThan(0);
    expect((await q(nutri, "select 1 from app.tarefa where paciente_id = $1 and titulo like 'Paciente excluiu%'", [lia]))).toHaveLength(1);
    const u = (await banco.transacao((tx) => tx.query("select name, email from identidade.usuario where id = 'lia'"))).rows[0]!;
    expect(u.name).toBe("Conta excluída"); expect(u.email).toBe("excluida-lia@conta.invalid");
    await expect(pac("ana", undefined, "select app.pac_excluir_conta()")).rejects.toThrow(/sem_permissao/);
  });
});
