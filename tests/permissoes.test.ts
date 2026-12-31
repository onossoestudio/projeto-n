import { ATENDIMENTO, RECEPCAO } from "./papeis";
import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { SQL_A_COBRAR } from "../src/nucleo/cobranca";
import { abrirLocal, comoPublico, comoUsuario, type Banco, type Quem } from "../src/db/conexao";

let banco: Banco;
let nutri: Quem, secretaria: Quem, estagiaria: Quem, invasora: Quem;
let paciente: string, restrito: string, deOutra: string, consulta: string;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const q = (quem: Quem, sql: string, v: unknown[] = []) => comoUsuario(banco, quem, async (tx) => (await tx.query(sql, v)).rows);
const pub = async (sql: string, v: unknown[] = []) => comoPublico(banco, async (tx) => (await tx.query(sql, v)).rows);
const daqui = (dias: number) => new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10);

async function pessoa(id: string, segundoFator = true) {
  await banco.transacao((tx) =>
    tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, $3)", [id, `${id}@teste.test`, segundoFator]));
}
async function abrir(id: string): Promise<Quem> {
  const [l] = await q({ usuarioId: id }, "select app.criar_consultorio($1, 'CRN 0000') id", [`Consultório ${id}`]);
  return { usuarioId: id, consultorioId: l!.id as string };
}
async function convidar(id: string, funcao: string): Promise<Quem> {
  await q(nutri, "select app.criar_convite($1, 'equipe', $2, $3, null, '{}', $4)", [`${id}@teste.test`, daqui(90), hash(id), funcao === "secretaria" ? RECEPCAO : ATENDIMENTO]);
  await q({ usuarioId: id }, "select app.aceitar_convite($1, '2026-12')", [hash(id)]);
  return { usuarioId: id, consultorioId: nutri.consultorioId };
}
async function criarPaciente(quem: Quem, nome: string, recusa = false) {
  const [l] = await q(quem, "insert into app.paciente (consultorio_id, nome, recusa_estagiaria, criado_por) values ($1,$2,$3,$4) returning id",
    [quem.consultorioId, nome, recusa, quem.usuarioId]);
  return l!.id as string;
}
const marcar = (quem: Quem, pac: string, inicio: string, fim: string) =>
  q(quem, "insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, criado_por) values ($1,$2,'retorno','presencial',$3,$4,$5) returning id",
    [quem.consultorioId, pac, inicio, fim, quem.usuarioId]);

beforeAll(async () => {
  banco = await abrirLocal();
  for (const p of ["ana", "sol", "eva", "ines", "rui"]) await pessoa(p);
  await pessoa("semfator", false);
  nutri = await abrir("ana");
  invasora = await abrir("ines");
  secretaria = await convidar("sol", "secretaria");
  estagiaria = await convidar("eva", "estagiaria");
  paciente = await criarPaciente(nutri, "Paciente Um");
  restrito = await criarPaciente(nutri, "Paciente Reservado", true);
  deOutra = await criarPaciente(invasora, "Paciente Alheio");
  consulta = (await marcar(secretaria, paciente, "2027-03-01T12:00Z", "2027-03-01T13:00Z"))[0]!.id as string;
}, 60_000);

describe("isolamento entre consultórios", () => {
  it("ninguém vê paciente de outro consultório", async () => {
    expect((await q(invasora, "select nome from app.paciente")).map((l) => l.nome)).toEqual(["Paciente Alheio"]);
    expect(await q(nutri, "select 1 from app.paciente where id = $1", [deOutra])).toHaveLength(0);
  });
  it("trocar o consultório no pedido não abre nada", async () => {
    const falsa = { usuarioId: invasora.usuarioId, consultorioId: nutri.consultorioId };
    for (const t of ["paciente", "consulta", "tarefa", "membro", "auditoria", "consultorio"])
      expect(await q(falsa, `select * from app.${t}`)).toHaveLength(0);
    await expect(criarPaciente(falsa, "Intruso")).rejects.toThrow(/row-level security/);
  });
  it("não aceita consulta ligada a paciente alheio", async () => {
    await expect(marcar(invasora, paciente, "2027-04-01T12:00Z", "2027-04-01T13:00Z")).rejects.toThrow();
  });
  it("não altera registro alheio", async () => {
    await q(invasora, "update app.paciente set nome = 'Trocado' where id = $1", [paciente]);
    expect((await q(nutri, "select nome from app.paciente where id = $1", [paciente]))[0]!.nome).toBe("Paciente Um");
  });
  it("sem identificação, nada aparece", async () => {
    expect(await q({ usuarioId: "" }, "select * from app.paciente")).toHaveLength(0);
  });
});

describe("funções da equipe", () => {
  it("quem recusou a equipe continua na agenda, mas a parte clínica não abre", async () => {
    await marcar(nutri, restrito, "2027-03-02T12:00Z", "2027-03-02T13:00Z");
    const [r] = await q(nutri, "insert into app.registro_clinico (consultorio_id, paciente_id, data, titulo, criado_por) values ($1,$2,current_date,'Consulta',$3) returning id", [nutri.consultorioId, restrito, nutri.usuarioId]);
    expect((await q(estagiaria, "select nome from app.paciente order by nome")).map((l) => l.nome)).toEqual(["Paciente Reservado", "Paciente Um"]);
    expect(await q(estagiaria, "select 1 from app.consulta where paciente_id = $1", [restrito])).toHaveLength(1);
    expect(await q(estagiaria, "select 1 from app.registro_clinico where id = $1", [r!.id])).toHaveLength(0);
  });
  it("estagiária não cadastra, não altera e não agenda", async () => {
    await expect(criarPaciente(estagiaria, "Novo Nome")).rejects.toThrow(/row-level security|sem_permissao/);
    await expect(marcar(estagiaria, paciente, "2027-05-01T12:00Z", "2027-05-01T13:00Z")).rejects.toThrow(/row-level security|sem_permissao/);
    await q(estagiaria, "update app.paciente set nome = 'Trocado' where id = $1", [paciente]);
    expect((await q(nutri, "select nome from app.paciente where id = $1", [paciente]))[0]!.nome).toBe("Paciente Um");
  });
  it("só a nutricionista convida, encerra acesso, encerra consulta e lê a auditoria", async () => {
    for (const quem of [secretaria, estagiaria]) {
      await expect(q(quem, "select app.criar_convite('x@teste.test','equipe',null,$1)", [hash("x")])).rejects.toThrow(/sem_permissao/);
      await expect(q(quem, "select app.encerrar_acesso(gen_random_uuid())")).rejects.toThrow(/sem_permissao/);
      await expect(q(quem, "select app.encerrar_consulta($1)", [consulta])).rejects.toThrow(/sem_permissao/);
      expect(await q(quem, "select * from app.auditoria")).toHaveLength(0);
    }
    await expect(q(secretaria, "update app.consulta set situacao = 'realizada' where id = $1", [consulta])).rejects.toThrow(/sem_permissao/);
  });
  it("ninguém muda a própria função", async () => {
    await expect(q(secretaria, "update app.membro set funcao = 'nutricionista'")).rejects.toThrow(/permission denied/);
    await expect(q(secretaria, "insert into app.membro (consultorio_id, usuario_id, funcao) values ($1,'sol','nutricionista')", [nutri.consultorioId])).rejects.toThrow(/permission denied/);
  });
  it("sem segundo fator não há acesso", async () => {
    await expect(q({ usuarioId: "semfator" }, "select app.criar_consultorio('Teste', 'CRN 1')")).rejects.toThrow(/sem_permissao/);
  });
});

describe("convites", () => {
  it("vale uma vez e só para o e-mail convidado", async () => {
    await expect(q({ usuarioId: "rui" }, "select app.aceitar_convite($1, '2026-12')", [hash("sol")])).rejects.toThrow(/convite_invalido/);
    await q(nutri, "select app.criar_convite('rui@teste.test','equipe',null,$1)", [hash("rui")]);
    await expect(q({ usuarioId: "ines" }, "select app.aceitar_convite($1, '2026-12')", [hash("rui")])).rejects.toThrow(/convite_invalido/);
  });
  it("o código embaralhado não pode ser lido", async () => {
    await expect(q(nutri, "select codigo_hash from app.convite")).rejects.toThrow(/permission denied/);
  });
  it("acesso encerrado cai na hora", async () => {
    await q({ usuarioId: "rui" }, "select app.aceitar_convite($1, '2026-12')", [hash("rui")]);
    const rui = { usuarioId: "rui", consultorioId: nutri.consultorioId };
    expect((await q(rui, "select 1 from app.paciente")).length).toBeGreaterThan(0);
    const [m] = await q(nutri, "select membro_id from app.equipe() where nome = 'rui'");
    await q(nutri, "select app.encerrar_acesso($1)", [m!.membro_id]);
    expect(await q(rui, "select 1 from app.paciente")).toHaveLength(0);
    expect((await q(nutri, "select nome from app.nomes_do_historico()")).map((l) => l.nome)).toContain("rui");
    for (const quem of [secretaria, estagiaria, rui]) expect(await q(quem, "select 1 from app.nomes_do_historico()")).toHaveLength(0);
  });
});

describe("agenda", () => {
  it("recusa dois atendimentos no mesmo horário", async () => {
    await expect(marcar(nutri, paciente, "2027-03-01T12:30Z", "2027-03-01T13:30Z")).rejects.toThrow(/horario_ocupado/);
    await expect(marcar(nutri, paciente, "2027-03-01T13:00Z", "2027-03-01T14:00Z")).resolves.toHaveLength(1);
  });
  it("bloqueio e consulta não se sobrepõem", async () => {
    const bloquear = (i: string, f: string) => q(nutri, "insert into app.bloqueio_agenda (consultorio_id, inicio, fim, criado_por) values ($1,$2,$3,$4)", [nutri.consultorioId, i, f, nutri.usuarioId]);
    await expect(bloquear("2027-03-01T11:00Z", "2027-03-01T12:15Z")).rejects.toThrow(/horario_com_consulta/);
    await bloquear("2027-06-01T12:00Z", "2027-06-01T18:00Z");
    await expect(marcar(nutri, paciente, "2027-06-01T13:00Z", "2027-06-01T14:00Z")).rejects.toThrow(/horario_bloqueado/);
  });
  it("encerrar consulta entrega a tarefa a quem pode atender", async () => {
    await q(nutri, "select app.encerrar_consulta($1)", [consulta]);
    expect(await q(estagiaria, "select titulo from app.tarefa")).toEqual([{ titulo: "Montar plano alimentar" }]);
    const [r] = await q(nutri, "select id from app.consulta where paciente_id = $1", [restrito]);
    await q(nutri, "select app.encerrar_consulta($1)", [r!.id]);
    expect(await q(nutri, "select 1 from app.tarefa where paciente_id = $1 and destinada_a = 'nutricionista'", [restrito])).toHaveLength(1);
    await expect(q(nutri, "update app.consulta set situacao = 'cancelada' where id = $1", [consulta])).rejects.toThrow(/consulta_encerrada/);
  });
  it("arquivado não ocupa a agenda", async () => {
    const p = await criarPaciente(nutri, "Paciente Que Sai");
    const arquivar = (em: string | null) => q(nutri, "update app.paciente set arquivado_em = $2 where id = $1", [p, em]);
    const [c] = await marcar(secretaria, p, "2027-04-05T12:00Z", "2027-04-05T13:00Z");
    await expect(arquivar(new Date().toISOString())).rejects.toThrow(/consulta_futura/);
    await q(nutri, "update app.consulta set situacao = 'cancelada' where id = $1", [c!.id]);
    await arquivar(new Date().toISOString());
    await expect(marcar(secretaria, p, "2027-04-06T12:00Z", "2027-04-06T13:00Z")).rejects.toThrow(/paciente_arquivado/);
    await arquivar(null);
    await expect(marcar(secretaria, p, "2027-04-06T12:00Z", "2027-04-06T13:00Z")).resolves.toHaveLength(1);
  });
  it("link de chamada aceita só endereço seguro", async () => {
    await expect(q(nutri, "insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, link_chamada, criado_por) values ($1,$2,'retorno','online','2027-07-01T12:00Z','2027-07-01T13:00Z','javascript:alert(1)',$3)", [nutri.consultorioId, paciente, nutri.usuarioId])).rejects.toThrow(/check constraint/);
  });
  it("teleconsulta exige termo e, para menor de 16, responsável", async () => {
    const liberada = async () => (await q(nutri, "select app.teleconsulta_liberada($1) ok", [paciente]))[0]!.ok;
    const aceitar = (resp: string | null) => q(nutri, "insert into app.termo_aceite (consultorio_id, paciente_id, tipo, versao, meio, responsavel_nome, registrado_por) values ($1,$2,'teleconsulta','1','verbal',$3,$4)", [nutri.consultorioId, paciente, resp, nutri.usuarioId]);
    expect(await liberada()).toBe(false);
    await q(nutri, "update app.paciente set nascimento = $2 where id = $1", [paciente, daqui(-3650)]);
    await aceitar(null);
    expect(await liberada()).toBe(false);
    await aceitar("Responsável Teste");
    expect(await liberada()).toBe(true);
  });
});

describe("rastro e proteção do banco", () => {
  it("auditoria registra campos, sem copiar o conteúdo", async () => {
    await q(nutri, "update app.paciente set anotacao_administrativa = 'segredo123' where id = $1", [paciente]);
    const linhas = await q(nutri, "select * from app.auditoria");
    expect(linhas.some((l) => (l.campos as string[] | null)?.includes("anotacao_administrativa"))).toBe(true);
    expect(JSON.stringify(linhas, (_, v) => (typeof v === "bigint" ? String(v) : v))).not.toContain("segredo123");
  });
  it("auditoria não pode ser alterada, apagada ou forjada", async () => {
    await expect(q(nutri, "delete from app.auditoria")).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "update app.auditoria set acao = 'x'")).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "insert into app.auditoria (consultorio_id, acao, alvo) values ($1,'x','x')", [nutri.consultorioId])).rejects.toThrow(/permission denied/);
  });
  it("paciente não pode ser apagado", async () => {
    await expect(q(nutri, "delete from app.paciente")).rejects.toThrow(/permission denied/);
  });
  it("senhas e sessões ficam fora do alcance do papel de dados", async () => {
    await expect(q(nutri, "select * from identidade.conta")).rejects.toThrow(/permission denied/);
  });
  it("o login do sistema não lê pacientes sem assumir o papel restrito", async () => {
    await expect(banco.transacao((tx) => tx.query("select * from app.paciente"))).rejects.toThrow(/permission denied/);
  });
  it("toda tabela do consultório tem regra por linha", async () => {
    const r = await banco.transacao((tx) => tx.query("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and relkind = 'r' and not relrowsecurity"));
    expect(r.rows).toEqual([]);
  });
  it("função sensível não fica aberta a todos", async () => {
    const r = await banco.transacao((tx) => tx.query("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and has_function_privilege('public', p.oid, 'execute')"));
    expect(r.rows).toEqual([]);
  });
});

describe("ficha clínica, plano e documentos", () => {
  let plano = "", doc = "";
  const criarPlano = async (quem: Quem, pac = paciente) => (await q(quem, "insert into app.plano (consultorio_id, criado_por, paciente_id, nome, conteudo, meta) values ($1,$2,$3,'Plano','{\"refeicoes\":[]}','{}') returning id", [quem.consultorioId, quem.usuarioId, pac]))[0]!.id as string;
  it("secretária não lê nenhuma tabela clínica", async () => {
    await q(nutri, "insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, data, titulo) values ($1,$2,$3,'2026-12-01','Evolução')", [nutri.consultorioId, nutri.usuarioId, paciente]);
    plano = await criarPlano(nutri);
    for (const t of ["registro_clinico", "formulario", "avaliacao", "calculo_energetico", "gestacao", "coleta", "plano", "conduta", "documento", "entrega", "nota", "alimento", "receita"]) {
      const l = await q(secretaria, `select 1 from app.${t}`).catch((e: Error) => { expect(e.message).toMatch(/permission denied/); return []; });
      expect(l, t).toHaveLength(0);
    }
    await expect(criarPlano(secretaria)).rejects.toThrow(/row-level security/);
  });
  it("outro consultório não vê plano, nem a estagiária vê o de quem recusou", async () => {
    expect(await q(invasora, "select 1 from app.plano")).toHaveLength(0);
    const p = await criarPlano(nutri, restrito);
    expect(await q(estagiaria, "select 1 from app.plano where id = $1", [p])).toHaveLength(0);
  });
  it("estagiária prepara e envia, mas não aprova nem libera", async () => {
    const p = await criarPlano(estagiaria);
    await expect(q(estagiaria, "select app.mover_plano($1, 'aprovado', null)", [p])).rejects.toThrow(/sem_permissao/);
    await expect(q(estagiaria, "update app.plano set estado = 'aprovado' where id = $1", [p])).rejects.toThrow(/permission denied/);
    await q(estagiaria, "select app.mover_plano($1, 'enviado', null)", [p]);
    await expect(q(estagiaria, "select app.liberar_plano($1, now(), '{}', '')", [p])).rejects.toThrow(/sem_permissao/);
    await expect(q(nutri, "select app.mover_plano($1, 'devolvido', '')", [p])).rejects.toThrow(/falta_comentario/);
    await q(nutri, "select app.mover_plano($1, 'devolvido', 'Rever o almoço')", [p]);
    expect((await q(estagiaria, "select estado, comentario from app.plano where id = $1", [p]))[0]).toEqual({ estado: "rascunho", comentario: "Rever o almoço" });
  });
  it("libera só depois de aprovado e com consulta realizada; editar reabre e a entrega fica como saiu", async () => {
    const visto = async (p: string) => (await q(nutri, "select atualizado_em::text v from app.plano where id = $1", [p]))[0]!.v;
    const liberar = async (p: string) => q(nutri, "select app.liberar_plano($1, $2::timestamptz, '{\"v\":1}', 'Primeira')", [p, await visto(p)]);
    const novo = await criarPaciente(nutri, "Paciente Sem Consulta"), p = await criarPlano(nutri, novo);
    await expect(liberar(p)).rejects.toThrow(/plano_sem_aprovacao/);
    await q(nutri, "select app.mover_plano($1, 'aprovado', null)", [p]);
    await expect(liberar(p)).rejects.toThrow(/sem_consulta/);
    const [c] = await marcar(nutri, novo, "2026-12-01T12:00Z", "2026-12-01T13:00Z");
    await q(nutri, "select app.encerrar_consulta($1)", [c!.id]);
    await liberar(p);
    await q(nutri, "update app.plano set conteudo = '{\"refeicoes\":[],\"agua\":2000}' where id = $1", [p]);
    expect((await q(nutri, "select estado from app.plano where id = $1", [p]))[0]!.estado).toBe("rascunho");
    expect(await q(nutri, "select conteudo from app.entrega where origem_id = $1", [p])).toEqual([{ conteudo: { v: 1 } }]);
    await expect(q(nutri, "update app.entrega set conteudo = '{}' where origem_id = $1", [p])).rejects.toThrow(/permission denied/);
  });
  it("atendimento sem agendamento: só o registro escrito e revisado libera o plano", async () => {
    const novo = await criarPaciente(nutri, "Paciente Avulso"), p = await criarPlano(nutri, novo);
    await q(nutri, "select app.mover_plano($1, 'aprovado', null)", [p]);
    const liberar = async () => q(nutri, "select app.liberar_plano($1, (select atualizado_em from app.plano where id = $1), '{}', 'Primeira')", [p]);
    const registrar = async (origem: string, relatado: string) => (await q(nutri, "insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, data, titulo, origem, relatado) values ($1,$2,$3,'2026-12-02','Consulta',$4,$5) returning id", [nutri.consultorioId, nutri.usuarioId, novo, origem, relatado]))[0]!.id;
    const revisar = (r: unknown) => q(nutri, "update app.registro_clinico set estado = 'revisado' where id = $1", [r]);
    await revisar(await registrar("manual", " "));
    await revisar(await registrar("documento", "Laudo antigo"));
    const r = await registrar("manual", "Relatou pouca fome cedo.");
    await expect(liberar()).rejects.toThrow(/sem_consulta/);
    await revisar(r);
    await liberar();
    expect(await q(nutri, "select 1 from app.entrega where origem_id = $1", [p])).toHaveLength(1);
  });
  it("alergias: secretária não lê, estagiária só lê, outro consultório não alcança", async () => {
    const criar = (quem: Quem, pac: string) => q(quem, "insert into app.cuidado (consultorio_id, criado_por, paciente_id, alergias) values ($1,$2,$3,'[{\"id\":\"leite\",\"nome\":\"Leite\"}]') returning id", [quem.consultorioId, quem.usuarioId, pac]);
    for (const x of [secretaria, estagiaria]) await expect(criar(x, paciente)).rejects.toThrow(/row-level security/);
    await expect(criar(invasora, paciente)).rejects.toThrow(/row-level security|foreign key/);
    await criar(nutri, paciente);
    await expect(criar(nutri, paciente)).rejects.toThrow(/unique|duplicate/);
    expect(await q(estagiaria, "select 1 from app.cuidado")).toHaveLength(1);
    expect(await q(estagiaria, "update app.cuidado set alergias = '[]' returning id")).toHaveLength(0);
    for (const x of [secretaria, invasora]) expect(await q(x, "select 1 from app.cuidado")).toHaveLength(0);
    await expect(q(nutri, "update app.cuidado set sem_alergia = true")).rejects.toThrow(/check/);
  });
  it("conferência de alergia: só a nutricionista registra, no plano certo, e não muda depois", async () => {
    const p = await criarPlano(nutri), outro = await criarPaciente(nutri, "Outra Pessoa");
    const conferir = (quem: Quem, pac = paciente, motivo = "Rótulo sem leite") => q(quem, "insert into app.conferencia_alergia (consultorio_id, criado_por, paciente_id, plano_id, conflitos, descricao, motivo) values ($1,$2,$3,$4,'{a}','Queijo',$5) returning id", [quem.consultorioId, quem.usuarioId, pac, p, motivo]);
    for (const x of [secretaria, estagiaria, invasora]) await expect(conferir(x)).rejects.toThrow(/row-level security|foreign key/);
    await expect(conferir(nutri, outro)).rejects.toThrow(/row-level security/);
    await expect(conferir(nutri, paciente, "ok")).rejects.toThrow(/check/);
    await conferir(nutri);
    await expect(q(nutri, "update app.conferencia_alergia set motivo = 'Outro motivo'")).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "delete from app.conferencia_alergia")).rejects.toThrow(/permission denied/);
    expect(await q(secretaria, "select 1 from app.conferencia_alergia")).toHaveLength(0);
  });
  it("conferência de alergia fora do plano: item do paciente certo, nunca plano e item juntos", async () => {
    const outro = await criarPaciente(nutri, "Pessoa Avulsa");
    const [c] = await q(nutri, "insert into app.conduta (consultorio_id, criado_por, paciente_id, tipo, titulo, conteudo) values ($1,$2,$3,'orientacao','Lanche','{\"texto\":\"Queijo\"}') returning id", [nutri.consultorioId, nutri.usuarioId, paciente]);
    const p = await criarPlano(nutri);
    const conferir = (quem: Quem, pac: string, item: string | null, plano: string | null = null) => q(quem, "insert into app.conferencia_alergia (consultorio_id, criado_por, paciente_id, plano_id, item, conflitos, descricao, motivo) values ($1,$2,$3,$4,$5,'{a}','Queijo','Rótulo sem leite') returning id", [quem.consultorioId, quem.usuarioId, pac, plano, item]);
    for (const x of [secretaria, estagiaria, invasora]) await expect(conferir(x, paciente, `orientacao:${c!.id}`)).rejects.toThrow(/row-level security|foreign key/);
    await expect(conferir(nutri, outro, `orientacao:${c!.id}`)).rejects.toThrow(/row-level security/);
    await expect(conferir(nutri, paciente, `receita:${c!.id}`)).rejects.toThrow(/row-level security/);
    await expect(conferir(nutri, paciente, null)).rejects.toThrow(/row-level security|check/);
    await expect(conferir(nutri, paciente, `orientacao:${c!.id}`, p)).rejects.toThrow(/check/);
    expect(await conferir(nutri, paciente, `orientacao:${c!.id}`)).toHaveLength(1);
  });
  it("o que retomar fica guardado na versão anterior do prontuário", async () => {
    const [r] = await q(nutri, "insert into app.registro_clinico (consultorio_id, criado_por, paciente_id, data, titulo, retomar) values ($1,$2,$3,'2026-12-02','Evolução','Perguntar do lanche') returning id", [nutri.consultorioId, nutri.usuarioId, paciente]);
    await q(nutri, "update app.registro_clinico set estado = 'revisado' where id = $1", [r!.id]);
    await q(nutri, "update app.registro_clinico set estado = 'rascunho' where id = $1", [r!.id]);
    expect((await q(nutri, "select conteudo ->> 'retomar' t from app.versao_registro where registro_id = $1", [r!.id]))[0]!.t).toBe("Perguntar do lanche");
  });
  it("base pública de alimentos não muda", async () => {
    expect((await q(nutri, "select count(*)::int n from app.alimento where consultorio_id is null"))[0]!.n).toBe(597);
    expect(await q(nutri, "update app.alimento set nome = 'Trocado' where consultorio_id is null returning id")).toHaveLength(0);
  });
  it("documento com lacuna não sai; emitido não muda; conferência não revela paciente", async () => {
    doc = (await q(nutri, "insert into app.documento (consultorio_id, criado_por, paciente_id, categoria, titulo, texto) values ($1,$2,$3,'atestado','Atestado','Presente em [data]') returning id", [nutri.consultorioId, nutri.usuarioId, paciente]))[0]!.id as string;
    await expect(q(nutri, "select app.emitir_documento($1, 'ABCDEFGH2345')", [doc])).rejects.toThrow(/documento_com_lacuna/);
    await q(nutri, "update app.documento set texto = 'Presente em 01/12/2026' where id = $1", [doc]);
    await expect(q(estagiaria, "select app.emitir_documento($1, 'ABCDEFGH2345')", [doc])).rejects.toThrow(/sem_permissao/);
    await q(nutri, "select app.emitir_documento($1, 'ABCDEFGH2345')", [doc]);
    await expect(q(nutri, "update app.documento set texto = 'Outro texto' where id = $1", [doc])).rejects.toThrow(/documento_emitido/);
    const [c] = await pub("select * from app.conferir_documento('abcdefgh2345')");
    expect(c).toMatchObject({ categoria: "atestado", estado: "emitido", assinante: "ana" });
    expect(JSON.stringify(c)).not.toMatch(/Paciente Um|01\/12/);
  });
});


describe("gestão", () => {
  let pac = "", programa = "";
  const agendar = async (dia: string, h = 12) => (await marcar(nutri, pac, `${dia}T${h}:00Z`, `${dia}T${h}:50Z`))[0]!.id as string;
  const saldo = async () => Number((await q(nutri, "select g.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = g.id) s from app.programa_paciente g where g.paciente_id = $1", [pac]))[0]!.s);
  it("contrata com parcelas que fecham no centavo", async () => {
    pac = await criarPaciente(nutri, "Paciente Programa");
    programa = (await q(nutri, "insert into app.programa (consultorio_id, criado_por, nome, consultas, validade_dias, valor, falta_desconta) values ($1,$2,'Trimestral',2,90,1000,true) returning id", [nutri.consultorioId, nutri.usuarioId]))[0]!.id as string;
    await expect(q(secretaria, "select app.contratar_programa($1,$2,'2026-10-01',3)", [programa, pac])).rejects.toThrow(/sem_permissao/);
    await q(nutri, "select app.contratar_programa($1,$2,'2026-10-01',3)", [programa, pac]);
    expect((await q(nutri, "select valor from app.lancamento where paciente_id = $1 order by vencimento", [pac])).map((l) => Number(l.valor))).toEqual([333.33, 333.33, 333.34]);
  });
  it("consulta realizada desconta uma vez; falta desfeita devolve", async () => {
    await q(nutri, "select app.encerrar_consulta($1)", [await agendar("2026-10-05")]);
    expect(await saldo()).toBe(1);
    const c = await agendar("2026-10-12");
    await q(nutri, "update app.consulta set situacao = 'faltou' where id = $1", [c]);
    expect(await saldo()).toBe(0);
    await q(nutri, "update app.consulta set situacao = 'cancelada' where id = $1", [c]);
    expect(await saldo()).toBe(1);
  });
  it("sem saldo, cobra o preço combinado e só uma vez", async () => {
    await q(nutri, `update app.consultorio set regras = '{"precos":{"retorno":250}}'`);
    await q(nutri, "select app.encerrar_consulta($1)", [await agendar("2026-10-19")]);
    const c = await agendar("2026-10-26");
    await q(nutri, "select app.encerrar_consulta($1)", [c]);
    expect((await q(nutri, "select valor from app.lancamento where consulta_id = $1", [c])).map((l) => Number(l.valor))).toEqual([250]);
    expect(await saldo()).toBe(0);
  });
  it("serviço avulso da agenda cobra com o nome da nutricionista; programa não entra pela agenda", async () => {
    const criar = async (nome: string, formato: string, consultas: number, meses: number, modalidade: string | null, valor: number) => (await q(nutri, "insert into app.programa (consultorio_id, criado_por, nome, formato, consultas, validade_meses, modalidade, valor) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", [nutri.consultorioId, nutri.usuarioId, nome, formato, consultas, meses, modalidade, valor]))[0]!.id as string;
    const cobrado = async (c: string) => (await q(nutri, "select descricao, valor::float valor from app.lancamento where consulta_id = $1", [c]));
    const avulsa = await criar("Encontro Único", "avulsa", 1, 1, null, 320), online = await criar("Consultoria Leve", "consultoria", 1, 3, "online", 500);
    const p = await criarPaciente(nutri, "Paciente Serviços");
    const nova = async (quem: Quem, dia: string, servico: string | null) => (await q(quem, "insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, criado_por, servico_id) values ($1,$2,'retorno','presencial',$3,$4,$5,$6) returning id", [quem.consultorioId, p, `${dia}T12:00Z`, `${dia}T12:50Z`, quem.usuarioId, servico]))[0]!.id as string;
    await expect(nova(secretaria, "2026-11-02", online)).rejects.toThrow(/servico_invalido/);
    // O programa online não cobre a consulta presencial: ela é cobrada como avulsa.
    await q(nutri, "select app.contratar_programa($1,$2,'2026-11-01',3,100,'2026-11-10')", [online, p]);
    const [k] = await q(nutri, "select id, fim::text, valor::float valor from app.programa_paciente where paciente_id = $1", [p]);
    expect(k).toMatchObject({ fim: "2027-01-31", valor: 100 });
    expect(await q(nutri, "select valor::float valor, vencimento::text from app.lancamento where programa_paciente_id = $1 order by vencimento", [k!.id])).toEqual([{ valor: 33.33, vencimento: "2026-11-10" }, { valor: 33.33, vencimento: "2026-12-10" }, { valor: 33.34, vencimento: "2027-01-10" }]);
    const c = await nova(secretaria, "2026-11-02", avulsa);
    await q(nutri, "select app.encerrar_consulta($1)", [c]);
    expect(await cobrado(c)).toEqual([{ descricao: "Encontro Único", valor: 320 }]);
    // Avulsa já contratada antes: usa o saldo, sem cobrar de novo.
    await q(nutri, "select app.contratar_programa($1,$2,'2026-11-05',1)", [avulsa, p]);
    const paga = await nova(nutri, "2026-11-09", avulsa);
    await q(nutri, "select app.encerrar_consulta($1)", [paga]);
    expect(await cobrado(paga)).toEqual([]);
    expect(await q(nutri, "select 1 from app.programa_uso where consulta_id = $1", [paga])).toHaveLength(1);
    await expect(q(nutri, "select app.contratar_programa($1,$2,'2026-11-05',24,0.1)", [avulsa, p])).rejects.toThrow(/parcelas_invalidas/);
    await expect(q(secretaria, "select app.contratar_programa($1,$2,'2026-11-05',1)", [avulsa, p])).rejects.toThrow(/sem_permissao/);
    await expect(q(invasora, "select app.contratar_programa($1,$2,'2026-11-05',1)", [avulsa, p])).rejects.toThrow(/nao_encontrado/);
  });
  it("secretária só vê e marca recebimento de paciente; estagiária não vê nada", async () => {
    await q(nutri, "insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento) values ($1,$2,'saida','Aluguel',2000,'2026-10-10')", [nutri.consultorioId, nutri.usuarioId]);
    const visto = await q(secretaria, "select id, tipo from app.lancamento");
    expect(visto.length).toBeGreaterThan(0);
    expect(visto.every((l) => l.tipo === "entrada")).toBe(true);
    await expect(q(secretaria, "insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento) values ($1,$2,'entrada','Teste',1,'2026-10-10')", [secretaria.consultorioId, secretaria.usuarioId])).rejects.toThrow(/row-level security/);
    await q(secretaria, "select app.marcar_pagamento($1, '2026-10-05', 'pix')", [visto[0]!.id]);
    const [aluguel] = await q(nutri, "select id from app.lancamento where tipo = 'saida'");
    await expect(q(secretaria, "select app.marcar_pagamento($1, '2026-10-05', 'pix')", [aluguel!.id])).rejects.toThrow(/nao_encontrado/);
    for (const t of ["lancamento", "custo_fixo", "programa", "programa_paciente", "programa_uso", "lista_espera", "interessado"]) expect(await q(estagiaria, `select 1 from app.${t}`), t).toHaveLength(0);
    expect(await q(secretaria, "select 1 from app.custo_fixo")).toHaveLength(0);
  });
  it("contratação aceita entrada e parcelas diferentes, só quando a soma fecha", async () => {
    const p = await criarPaciente(nutri, "Pessoa da Entrada");
    const [g] = await q(nutri, "insert into app.programa (consultorio_id, criado_por, nome, consultas, validade_dias, valor) values ($1,$2,'Raiz',3,90,1000) returning id", [nutri.consultorioId, nutri.usuarioId]);
    const contratar = (l: unknown) => q(nutri, "select app.contratar_programa($1,$2,'2026-12-01',3,1000,'2026-12-01',$3)", [g!.id, p, JSON.stringify(l)]);
    const boa = [{ valor: 300, vencimento: "2026-12-01", entrada: true }, { valor: 400.5, vencimento: "2027-01-04" }, { valor: 299.5, vencimento: "2027-02-01" }];
    await expect(contratar([{ ...boa[0]!, valor: 299 }, boa[1], boa[2]])).rejects.toThrow(/soma_das_parcelas/);
    for (const ruim of [[], {}, [{ valor: 1000 }], [{ valor: 1001, vencimento: "2026-12-01" }, { valor: -1, vencimento: "2026-12-02" }], [boa[0], { ...boa[1]!, valor: 700, entrada: true }]]) await expect(contratar(ruim)).rejects.toThrow(/parcelas_invalidas/);
    expect(await q(nutri, "select 1 from app.programa_paciente where paciente_id = $1", [p])).toHaveLength(0);
    await contratar(boa);
    expect((await q(nutri, "select descricao, valor::float v from app.lancamento where paciente_id = $1 order by vencimento", [p])).map((l) => [l.descricao, l.v])).toEqual([["Raiz, entrada", 300], ["Raiz, parcela 1 de 2", 400.5], ["Raiz, parcela 2 de 2", 299.5]]);
  });
  it("cobrança e comprovante: secretária usa, estagiária e outro consultório não", async () => {
    const p = await criarPaciente(nutri, "Pessoa do Comprovante"), outra = await criarPaciente(nutri, "Outra Pessoa");
    const [l] = await q(nutri, "insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento, paciente_id) values ($1,$2,'entrada','Consulta',250,'2026-10-10',$3) returning id", [nutri.consultorioId, nutri.usuarioId, p]);
    const [despesa] = await q(nutri, "insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento, categoria) values ($1,$2,'saida','Sala',900,'2026-10-10','Aluguel') returning id", [nutri.consultorioId, nutri.usuarioId]);
    for (const x of [estagiaria, invasora]) await expect(q(x, "select app.marcar_cobranca($1)", [l!.id])).rejects.toThrow(/sem_permissao|nao_encontrado/);
    await expect(q(secretaria, "select app.marcar_cobranca($1)", [despesa!.id])).rejects.toThrow(/nao_encontrado/);
    await q(secretaria, "select app.marcar_cobranca($1)", [l!.id]);
    expect((await q(secretaria, "select cobrado_em is not null c from app.lancamento where id = $1", [l!.id]))[0]!.c).toBe(true);
    const arquivo = async (x: Quem, categoria: string, pac: string | null) => (await q(x, "insert into app.arquivo (consultorio_id, criado_por, paciente_id, categoria, nome, mime, tamanho, chave) values ($1,$2,$3,$4,'a.pdf','application/pdf',10,gen_random_uuid()::text) returning id, chave", [x.consultorioId, x.usuarioId, pac, categoria]))[0]!;
    await expect(arquivo(estagiaria, "comprovante", p)).rejects.toThrow(/row-level security/);
    for (const [c, pac] of [["exame", p], ["comprovante", null]] as const) await expect(arquivo(secretaria, c, pac)).rejects.toThrow(/row-level security/);
    const exame = await arquivo(nutri, "exame", p), um = await arquivo(secretaria, "comprovante", p), dois = await arquivo(secretaria, "comprovante", p), alheio = await arquivo(nutri, "comprovante", outra);
    const guardar = (x: Quem, lanc: unknown, a: unknown) => q(x, "select app.guardar_comprovante($1,$2) c", [lanc, a]);
    for (const a of [exame, alheio]) await expect(guardar(secretaria, l!.id, a.id)).rejects.toThrow(/nao_encontrado/);
    for (const x of [estagiaria, invasora]) await expect(guardar(x, l!.id, um.id)).rejects.toThrow(/sem_permissao|nao_encontrado/);
    await expect(guardar(secretaria, despesa!.id, null)).rejects.toThrow(/nao_encontrado/);
    expect((await guardar(secretaria, l!.id, um.id))[0]!.c).toBeNull();
    expect((await guardar(secretaria, l!.id, dois.id))[0]!.c).toBe(um.chave);
    expect((await q(secretaria, "select id from app.arquivo")).map((a) => a.id).sort()).toEqual([dois.id, alheio.id].sort());
    expect(await q(estagiaria, "select 1 from app.arquivo where categoria = 'comprovante'")).toHaveLength(0);
    const [m] = await q(nutri, "select id from app.membro where usuario_id = 'sol'");
    await q(nutri, "select app.definir_restricoes($1, '{}', $2)", [m!.id, RECEPCAO.filter((a) => a !== "recebimentos")]);
    expect(await q(secretaria, "select 1 from app.arquivo")).toHaveLength(0);
    await expect(arquivo(secretaria, "comprovante", p)).rejects.toThrow(/row-level security/);
    for (const s of ["select app.marcar_cobranca($1)", "select app.guardar_comprovante($1, null)"]) await expect(q(secretaria, s, [l!.id])).rejects.toThrow(/nao_encontrado/);
    await q(nutri, "select app.definir_restricoes($1, '{}', $2)", [m!.id, RECEPCAO]);
    await expect(q(nutri, "update app.lancamento set categoria = 'Aluguel' where id = $1", [l!.id])).rejects.toThrow(/categoria/);
  });
  it("aviso de cobrança: antes de vencer, no atraso e de novo depois de uma semana", async () => {
    const p = await criarPaciente(nutri, "Pessoa do Aviso");
    const caso = async (vence: number, cobrado: number | null) => { const [l] = await q(nutri, "insert into app.lancamento (consultorio_id, criado_por, tipo, descricao, valor, vencimento, paciente_id, cobrado_em) values ($1,$2,'entrada','Teste',10,$3,$4,$5) returning id", [nutri.consultorioId, nutri.usuarioId, daqui(vence), p, cobrado === null ? null : daqui(cobrado)]);
      return (await q(secretaria, `select 1 from app.lancamento l join app.paciente p on p.id = l.paciente_id where ${SQL_A_COBRAR} and l.id = $2`, [daqui(0), l!.id])).length === 1; };
    expect(await Promise.all([[5, null], [4, null], [0, null], [-3, null]].map(([a, b]) => caso(a!, b!)))).toEqual([false, true, true, true]);
    expect(await Promise.all([[2, -1], [0, -3], [-1, -4], [-1, -1], [-5, -3], [-20, -7]].map(([a, b]) => caso(a!, b!)))).toEqual([false, false, true, true, false, true]);
  });
  it("a vaga vai para uma pessoa por vez, tem prazo e entra na agenda ao aceitar", async () => {
    const esperar = async (nome: string) => { const p = await criarPaciente(secretaria, nome); return (await q(secretaria, "insert into app.lista_espera (consultorio_id, criado_por, paciente_id, tipo) values ($1,$2,$3,'retorno') returning id", [secretaria.consultorioId, secretaria.usuarioId, p]))[0]!.id as string; };
    const a = await esperar("Espera Um"), b = await esperar("Espera Dois");
    const oferecer = (e: string) => q(secretaria, "select app.oferecer_vaga($1, '2027-05-03T12:00Z', '2027-05-03T13:00Z', 'online', 60, null) id", [e]);
    const [o] = await oferecer(a);
    await expect(oferecer(b)).rejects.toThrow(/vaga_ja_oferecida/);
    await q(secretaria, "select app.responder_oferta($1, false)", [o!.id]);
    // A vaga nunca fica oferecida depois do próprio horário: esta vence em meio segundo.
    const logo = new Date(Date.now() + 500).toISOString(), depois = new Date(Date.now() + 36e5).toISOString();
    const [o2] = await q(secretaria, "select app.oferecer_vaga($1, $2, $3, 'online', 60, null) id", [b, logo, depois]);
    await new Promise((r) => setTimeout(r, 700));
    await expect(q(secretaria, "select app.responder_oferta($1, true)", [o2!.id])).rejects.toThrow(/oferta_vencida/);
    const [o3] = await oferecer(a);
    await expect(q(invasora, "select app.responder_oferta($1, true)", [o3!.id])).rejects.toThrow(/nao_encontrado/);
    await expect(q(secretaria, "select app.fechar_oferta($1, true)", [o3!.id])).rejects.toThrow(/permission denied/);
    const [r] = await q(secretaria, "select app.responder_oferta($1, true) c", [o3!.id]);
    expect((await q(secretaria, "select situacao from app.consulta where id = $1", [r!.c]))[0]!.situacao).toBe("confirmada");
    expect(await q(secretaria, "select 1 from app.lista_espera where id = $1 and saiu_em is null", [a])).toHaveLength(0);
  });
  it("vínculo familiar com quem recusou some para a estagiária", async () => {
    await q(nutri, "insert into app.vinculo_familiar (consultorio_id, criado_por, responsavel_id, dependente_id, parentesco) values ($1,$2,$3,$4,'mãe')", [nutri.consultorioId, nutri.usuarioId, paciente, restrito]);
    expect(await q(estagiaria, "select 1 from app.vinculo_familiar")).toHaveLength(1);
    expect(await q(nutri, "select 1 from app.vinculo_familiar")).toHaveLength(1);
  });
});

describe("identidade do consultório", () => {
  it("a secretária vê a logo em uso, não a assinatura nem outra imagem, e não muda a marca", async () => {
    const nova = async (nome: string) => (await q(nutri, "insert into app.arquivo (consultorio_id, criado_por, categoria, nome, mime, tamanho, chave) values ($1,$2,'marca',$3,'image/png',10,gen_random_uuid()::text) returning id", [nutri.consultorioId, nutri.usuarioId, nome]))[0]!.id as string;
    const logo = await nova("logo.png"), assinatura = await nova("assinatura.png");
    await q(nutri, "update app.consultorio set logo_id = $1, assinatura_id = $2, fonte = 'classica'", [logo, assinatura]);
    expect(await q(secretaria, "select id from app.arquivo where categoria = 'marca'")).toEqual([{ id: logo }]);
    expect(await q(secretaria, "select fonte from app.consultorio")).toEqual([{ fonte: "classica" }]);
    expect(await q(invasora, "select id from app.arquivo where id = $1", [logo])).toHaveLength(0);
    expect(await q(secretaria, "update app.consultorio set fonte = 'original' returning id")).toHaveLength(0);
    await expect(q(nutri, "update app.consultorio set fonte = 'suave'")).rejects.toThrow(/check/);
    await q(nutri, "update app.consultorio set logo_id = null, assinatura_id = null, fonte = 'original'");
    expect(await q(secretaria, "select id from app.arquivo where categoria = 'marca'")).toHaveLength(0);
  });
});

describe("acesso público, mensagens, gravação e chaves", () => {
  const h = (c: string) => createHash("sha256").update(c).digest("hex");
  let pac = "";
  it("quem não tem conta não lê tabela nem executa função do consultório", async () => {
    for (const t of ["paciente", "consulta", "link_publico", "documento", "pagina_publica", "chave_leitura", "limite_publico", "mensagem"]) await expect(pub(`select 1 from app.${t}`), t).rejects.toThrow(/permission denied/);
    await expect(pub("select app.criar_link(gen_random_uuid(), 'documento', gen_random_uuid(), $1, 1)", [h("x")])).rejects.toThrow(/permission denied/);
    await expect(pub("select app.trocar_sinal(gen_random_uuid(), 'paciente', null, 0)")).rejects.toThrow(/permission denied/);
    await expect(pub("select app.fechar_oferta(gen_random_uuid(), true)")).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "select app.publico_abrir($1, 'documento')", [h("x")])).rejects.toThrow(/permission denied/);
  });
  it("pré-consulta: secretária envia, paciente responde uma vez, secretária não lê a resposta", async () => {
    pac = await criarPaciente(nutri, "Paciente do Link");
    const [m] = await q(nutri, `insert into app.modelo (consultorio_id, criado_por, tipo, nome, conteudo) values ($1,$2,'pre_consulta','Antes da consulta','{"perguntas":[{"id":"a","tipo":"texto","texto":"Como está?"}]}') returning id`, [nutri.consultorioId, nutri.usuarioId]);
    expect(await q(secretaria, "select nome from app.modelos_pre_consulta() where id = $1", [m!.id])).toHaveLength(1);
    await expect(q(estagiaria, "select app.criar_link($1,'pre_consulta',$2,$3,24)", [pac, m!.id, h("a")])).rejects.toThrow(/sem_permissao/);
    await expect(q(invasora, "select app.criar_link($1,'pre_consulta',$2,$3,24)", [pac, m!.id, h("a")])).rejects.toThrow(/nao_encontrado/);
    await q(secretaria, "select app.criar_link($1,'pre_consulta',$2,$3,24)", [pac, m!.id, h("a")]);
    const [v] = await pub("select app.publico_abrir($1,'pre_consulta') v", [h("a")]);
    expect((v!.v as { paciente: string }).paciente).toBe("Paciente");
    expect((await pub("select app.publico_abrir($1,'documento') v", [h("a")]))[0]!.v).toBeNull();
    expect((await pub(`select app.publico_responder($1,'{"a":"Bem"}') v`, [h("a")]))[0]!.v).toBe(true);
    expect((await pub(`select app.publico_responder($1,'{"a":"Outra"}') v`, [h("a")]))[0]!.v).toBe(false);
    expect((await q(nutri, "select respostas, origem from app.formulario where paciente_id = $1", [pac]))).toEqual([{ respostas: { a: "Bem" }, origem: "paciente" }]);
    expect(await q(secretaria, "select 1 from app.formulario where paciente_id = $1", [pac])).toHaveLength(0);
  });
  it("resposta de risco no PHQ-9 vira tarefa para hoje, que só a nutricionista vê", async () => {
    const [m] = await q(nutri, "select id from app.modelo where tipo = 'pre_consulta' limit 1");
    for (const [c, r] of [["r1", "Vários dias (1)"], ["r2", "Nenhuma vez (0)"]] as const) {
      await q(nutri, "select app.criar_link($1,'pre_consulta',$2,$3,24)", [pac, m!.id, h(c)]);
      expect((await pub("select app.publico_responder($1,$2) v", [h(c), JSON.stringify({ phq9_9: r })]))[0]!.v).toBe(true);
    }
    const busca = "select prazo is not null p from app.tarefa where paciente_id = $1 and titulo like 'Ler hoje%'";
    expect(await q(nutri, busca, [pac])).toEqual([{ p: true }]);
    for (const x of [secretaria, estagiaria, invasora]) expect(await q(x, busca, [pac])).toHaveLength(0);
  });
  it("link cancelado ou trocado deixa de abrir", async () => {
    const [m] = await q(nutri, "select id from app.modelo where tipo = 'pre_consulta' limit 1");
    await q(nutri, "select app.criar_link($1,'pre_consulta',$2,$3,24)", [pac, m!.id, h("b")]);
    const [l] = await q(nutri, "select app.criar_link($1,'pre_consulta',$2,$3,24) id", [pac, m!.id, h("c")]);
    expect((await pub("select app.publico_abrir($1,'pre_consulta') v", [h("b")]))[0]!.v).toBeNull();
    await q(nutri, "select app.cancelar_link($1)", [l!.id]);
    expect((await pub("select app.publico_abrir($1,'pre_consulta') v", [h("c")]))[0]!.v).toBeNull();
    await expect(q(nutri, "select codigo_hash from app.link_publico")).rejects.toThrow(/permission denied/);
  });
  it("página pública: só aparece publicada, não revela agenda e confere o horário no banco", async () => {
    await q(nutri, `insert into app.pagina_publica (consultorio_id, criado_por, endereco, aceita_pedidos, modalidades, horarios) values ($1,$2,'nutri-teste',true,'{online}','[{"dia":1,"de":"08:00","ate":"12:00"}]')`, [nutri.consultorioId, nutri.usuarioId]);
    expect((await pub("select app.publico_pagina('nutri-teste') v"))[0]!.v).toBeNull();
    await q(nutri, "update app.pagina_publica set publicada = true");
    expect(Object.keys((await pub("select * from app.publico_ocupado('nutri-teste') limit 1"))[0] ?? { inicio: 1, fim: 1 })).toEqual(["inicio", "fim"]);
    const seg = new Date(Date.now() + 10 * 864e5); while (seg.getUTCDay() !== 1) seg.setUTCDate(seg.getUTCDate() + 1);
    const dia = seg.toISOString().slice(0, 10), pedir = (hora: string) => pub("select app.publico_pedir('nutri-teste','Pessoa Nova','51999990000',null,'online',$1)", [`${dia}T${hora}:00-03:00`]);
    await expect(pedir("14:00")).rejects.toThrow(/horario_indisponivel/);
    await expect(pedir("11:30")).rejects.toThrow(/horario_indisponivel/);
    await pedir("09:00");
    await expect(pedir("09:30")).rejects.toThrow(/horario_indisponivel/);
    const [p] = await q(secretaria, "select id from app.pedido_horario where situacao = 'novo'");
    expect(await q(invasora, "select 1 from app.pedido_horario")).toHaveLength(0);
    await q(secretaria, "select app.confirmar_pedido($1, null, 'primeira')", [p!.id]);
    expect(await q(secretaria, "select 1 from app.paciente where nome = 'Pessoa Nova'")).toHaveLength(1);
  });
  it("mensagem exige autorização e some da fila quando ela é retirada", async () => {
    const criar = () => q(secretaria, "insert into app.mensagem (consultorio_id, criado_por, paciente_id, assunto, texto) values ($1,$2,$3,'outro','Olá')", [secretaria.consultorioId, secretaria.usuarioId, pac]);
    await expect(criar()).rejects.toThrow(/sem_autorizacao_contato/);
    await q(secretaria, "update app.paciente set aceita_whatsapp = true, telefone = '5551999990000' where id = $1", [pac]);
    await criar();
    await q(secretaria, "update app.paciente set aceita_whatsapp = false where id = $1", [pac]);
    expect((await q(secretaria, "select situacao from app.mensagem where paciente_id = $1", [pac])).map((l) => l.situacao)).toEqual(["cancelada"]);
  });
  it("gravação só com o termo da mesma modalidade", async () => {
    await q(nutri, "update app.paciente set nascimento = '1990-01-01' where id = $1", [pac]);
    const gravar = (m: string) => q(nutri, "insert into app.gravacao (consultorio_id, criado_por, paciente_id, modalidade) values ($1,$2,$3,$4)", [nutri.consultorioId, nutri.usuarioId, pac, m]);
    await expect(gravar("presencial")).rejects.toThrow(/falta_consentimento_gravacao/);
    await q(nutri, "insert into app.termo_aceite (consultorio_id, paciente_id, tipo, versao, meio, registrado_por) values ($1,$2,'gravacao_presencial','1','verbal',$3)", [nutri.consultorioId, pac, nutri.usuarioId]);
    await gravar("presencial");
    await expect(gravar("online")).rejects.toThrow(/falta_consentimento_gravacao/);
    expect(await q(estagiaria, "select 1 from app.gravacao")).toHaveLength(0);
    expect(await q(secretaria, "select 1 from app.gravacao")).toHaveLength(0);
  });
  it("chave de leitura vale só para a dona e para de valer ao cancelar", async () => {
    await expect(q(estagiaria, "insert into app.chave_leitura (consultorio_id, criado_por, nome, codigo_hash, expira_em) values ($1,$2,'X x',$3,now() + interval '1 day')", [estagiaria.consultorioId, estagiaria.usuarioId, h("k1")])).rejects.toThrow(/row-level security/);
    await q(nutri, "insert into app.chave_leitura (consultorio_id, criado_por, nome, codigo_hash, expira_em) values ($1,$2,'Claude',$3,now() + interval '30 days')", [nutri.consultorioId, nutri.usuarioId, h("k2")]);
    expect((await pub("select usuario_id from app.publico_chave($1)", [h("k2")]))[0]!.usuario_id).toBe(nutri.usuarioId);
    await q(nutri, "update app.chave_leitura set cancelada_em = now()");
    expect(await pub("select usuario_id from app.publico_chave($1)", [h("k2")])).toHaveLength(0);
  });
});

describe("IA, exportação e varredura final", () => {
  it("toda tabela com dados tem isolamento ligado e nenhuma abre para o papel público", async () => {
    const abertas = await banco.transacao(async (tx) => (await tx.query("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r' and not c.relrowsecurity")).rows.map((l) => l.relname));
    expect(abertas).toEqual([]);
    const publicas = await banco.transacao(async (tx) => (await tx.query("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('app', 'identidade') and c.relkind in ('r', 'v') and has_table_privilege('app_publico', c.oid, 'select, insert, update, delete')")).rows);
    expect(publicas).toEqual([]);
  });
  it("chave de IA: só a nutricionista escolhe, ninguém lê a cifra direto e só uma fica em uso", async () => {
    const por = "insert into app.motor_ia (consultorio_id, motor, cifrada, final, criado_por) values ($1,$2,$3,'abcd',$4)", cifra = "x".repeat(60);
    for (const quem of [secretaria, estagiaria]) await expect(q(quem, por, [nutri.consultorioId, "GPT", cifra, quem.usuarioId])).rejects.toThrow();
    await expect(q(invasora, por, [nutri.consultorioId, "GPT", cifra, invasora.usuarioId])).rejects.toThrow();
    await q(nutri, por, [nutri.consultorioId, "GPT", cifra, nutri.usuarioId]); await q(nutri, por, [nutri.consultorioId, "Claude", cifra, nutri.usuarioId]);
    await q(nutri, "update app.motor_ia set em_uso = true where motor = 'GPT'");
    await expect(q(nutri, "update app.motor_ia set em_uso = true where motor = 'Claude'")).rejects.toThrow();
    await expect(q(nutri, "select cifrada from app.motor_ia")).rejects.toThrow();
    expect(await q(nutri, "select motor, final from app.motor_ia order by motor")).toHaveLength(2);
    // O mesmo comando que a tela usa para trocar a chave e a IA em uso.
    await q(nutri, "insert into app.motor_ia (consultorio_id, motor, cifrada, final, criado_por) values ($1,$2,$3,$4,$5) on conflict (consultorio_id, motor) do update set cifrada = $3, final = $4", [nutri.consultorioId, "Claude", cifra, "wxyz", nutri.usuarioId]);
    await comoUsuario(banco, nutri, async (tx) => { await tx.query("update app.motor_ia set em_uso = false where em_uso and motor <> $1", ["Claude"]); await tx.query("update app.motor_ia set em_uso = true where motor = $1 returning id", ["Claude"]); });
    expect(await q(nutri, "select motor, final from app.motor_ia where em_uso")).toEqual([{ motor: "Claude", final: "wxyz" }]);
    await comoUsuario(banco, nutri, async (tx) => { await tx.query("update app.motor_ia set em_uso = false where em_uso"); await tx.query("update app.motor_ia set em_uso = true where motor = 'GPT'"); });
    for (const quem of [secretaria, estagiaria, invasora]) { expect(await q(quem, "select id from app.motor_ia")).toHaveLength(0); expect(await q(quem, "update app.motor_ia set em_uso = false returning id")).toHaveLength(0); expect(await q(quem, "delete from app.motor_ia returning id")).toHaveLength(0); }
    for (const quem of [nutri, estagiaria]) expect(await q(quem, "select motor, cifrada from app.motor_em_uso()")).toEqual([{ motor: "GPT", cifrada: cifra }]);
    for (const quem of [secretaria, invasora]) expect(await q(quem, "select * from app.motor_em_uso()")).toHaveLength(0);
    expect(JSON.stringify(await q(nutri, "select * from app.auditoria where alvo = 'motor_ia'"))).not.toContain(cifra);
  });
  it("outro consultório não lê nenhuma tabela do primeiro", async () => {
    const tabelas = await banco.transacao(async (tx) => (await tx.query<{ t: string }>("select c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attname = 'consultorio_id' where n.nspname = 'app' and c.relkind = 'r' and has_table_privilege('app_usuario', c.oid, 'select')")).rows.map((l) => l.t));
    expect(tabelas.length).toBeGreaterThan(30);
    for (const t of tabelas) expect(await q(invasora, `select 1 from app.${t} where consultorio_id = $1`, [nutri.consultorioId]), t).toHaveLength(0);
  });
  it("só a nutricionista exporta, e fica registrado", async () => {
    await expect(q(secretaria, "select app.registrar_exportacao(null)")).rejects.toThrow();
    await expect(q(estagiaria, "select app.registrar_exportacao($1)", [paciente])).rejects.toThrow();
    await expect(q(nutri, "select app.registrar_exportacao($1)", [deOutra])).rejects.toThrow(/nao_encontrado/);
    await q(nutri, "select app.registrar_exportacao(null)");
    expect(await q(nutri, "select 1 from app.auditoria where acao = 'exportou'")).toHaveLength(1);
  });
  it("ficha fictícia nasce marcada e uma real não vira fictícia", async () => {
    expect(await q(nutri, "insert into app.paciente (consultorio_id, criado_por, nome, demonstracao) values ($1,$2,'Ficha Fictícia',true) returning id", [nutri.consultorioId, nutri.usuarioId])).toHaveLength(1);
    await expect(q(nutri, "update app.paciente set demonstracao = true where id = $1", [paciente])).rejects.toThrow(/permission denied/);
  });
  it("bloqueio lido do Google entra, não derruba consulta e sai", async () => {
    await q(nutri, "insert into app.bloqueio_agenda (consultorio_id, criado_por, inicio, fim, motivo, externo_uid) values ($1,$2,'2027-05-01T12:00Z','2027-05-01T13:00Z','Agenda do Google','x')", [nutri.consultorioId, nutri.usuarioId]);
    await expect(marcar(nutri, paciente, "2027-05-01T12:00Z", "2027-05-01T12:30Z")).rejects.toThrow(/horario_bloqueado/);
    expect(await q(nutri, "delete from app.bloqueio_agenda where externo_uid is not null returning id")).toHaveLength(1);
  });
  it("consulta fictícia só entra em ficha fictícia, no passado e sem cobrar", async () => {
    const f = ((await q(nutri, "select id from app.paciente where demonstracao limit 1")) as { id: string }[])[0]!.id;
    await q(nutri, "select app.consulta_demonstracao($1, '2025-01-10T12:00Z', 'primeira')", [f]);
    expect(await q(nutri, "select 1 from app.consulta where paciente_id = $1 and situacao = 'realizada'", [f])).toHaveLength(1);
    expect(await q(nutri, "select 1 from app.lancamento where paciente_id = $1", [f])).toHaveLength(0);
    await expect(q(nutri, "select app.consulta_demonstracao($1, '2025-01-11T12:00Z', 'primeira')", [paciente])).rejects.toThrow(/nao_encontrado/);
    await expect(q(nutri, "select app.consulta_demonstracao($1, now() + interval '1 day', 'primeira')", [f])).rejects.toThrow(/nao_encontrado/);
    await expect(q(secretaria, "select app.consulta_demonstracao($1, '2025-01-12T12:00Z', 'primeira')", [f])).rejects.toThrow(/sem_permissao/);
  });
});
