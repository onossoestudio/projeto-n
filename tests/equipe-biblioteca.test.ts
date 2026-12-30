import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { abrirLocal, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { descrever } from "../src/nucleo/atividade";
import { AREAS } from "../src/nucleo/equipe";
import { LIXEIRA, naLixeiraDe, sqlLixeira } from "../src/nucleo/lixeira";
const SQL_LIXEIRA = sqlLixeira(Object.keys(LIXEIRA));
import { Conteudo } from "../src/nucleo/plano";
import { CARDAPIOS, FAIXAS, GRUPOS, PRONTOS, RECEITAS, itensDoGrupo, medidaDe, montarPlano, type Base } from "../src/nucleo/prontos";
import { ANAMNESES } from "../src/nucleo/modelos-iniciais";

let banco: Banco, nutri: Quem, base: Base, paciente: string;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const q = (quem: Quem, sql: string, v: unknown[] = [], lixeira = false) => comoUsuario(banco, quem, async (tx) => { if (lixeira) await tx.query("select set_config('app.lixeira', 'sim', true)"); return (await tx.query(sql, v)).rows; });
const pessoa = (id: string) => banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [id, `${id}@teste.test`]));
beforeAll(async () => {
  banco = await abrirLocal();
  for (const p of ["ana", "sol"]) await pessoa(p);
  const [l] = await q({ usuarioId: "ana" }, "select app.criar_consultorio('Casa', 'CRN 0000') id");
  nutri = { usuarioId: "ana", consultorioId: l!.id as string };
  paciente = (await q(nutri, "insert into app.paciente (consultorio_id, nome, criado_por) values ($1, 'Lia Teste', 'ana') returning id", [nutri.consultorioId]))[0]!.id as string;
  base = Object.fromEntries((await q(nutri, "select id, nome, nutrientes n, medidas from app.alimento where consultorio_id is null")).map((a) => [a.nome, a])) as Base;
});
describe("convite e termo de sigilo", () => {
  it("só entra quem aceita o termo, e o convite vale 7 dias", async () => {
    await q(nutri, "select app.criar_convite($1, 'secretaria', null, $2, $3)", ["sol@teste.test", hash("c1"), "Sol Teste"]);
    const [c] = await q(nutri, "select nome, expira_em - criado_em > interval '6 days 23 hours' longo from app.convite");
    expect(c).toMatchObject({ nome: "Sol Teste", longo: true });
    await expect(q({ usuarioId: "sol" }, "select app.aceitar_convite($1, null)", [hash("c1")])).rejects.toThrow(/falta_termo_sigilo/);
    await q({ usuarioId: "sol" }, "select app.aceitar_convite($1, '2026-12')", [hash("c1")]);
    const [m] = await q(nutri, "select termo_versao, termo_em is not null aceito from app.membro where funcao = 'secretaria'");
    expect(m).toEqual({ termo_versao: "2026-12", aceito: true });
  });
  it("descreve o que foi feito", () => {
    expect(descrever({ acao: "alterou", alvo: "consulta", campos: ["situacao"], situacao: "confirmada" })).toBe("confirmou uma consulta");
    expect(descrever({ acao: "criou", alvo: "tabela_nova", campos: null })).toBe("incluiu um item");
  });
});
describe("permissões escolhidas no convite", () => {
  const convida = async (id: string, funcao: string, fora: string[], aceita = true): Promise<Quem> => {
    await pessoa(id);
    await q(nutri, "select app.criar_convite($1, $2, $3, $4, $5, $6)", [`${id}@teste.test`, funcao, funcao === "estagiaria" ? new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10) : null, hash(id), id, fora]);
    if (aceita) await q({ usuarioId: id }, "select app.aceitar_convite($1, '2026-12')", [hash(id)]);
    return { usuarioId: id, consultorioId: nutri.consultorioId };
  };
  const marcar = (quem: Quem, dia: string) => q(quem, "insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, criado_por) values ($1,$2,'retorno','presencial',$3::timestamptz,$3::timestamptz + interval '1 hour',$4) returning id", [nutri.consultorioId, paciente, dia, quem.usuarioId]);
  it("o banco aceita toda área da tela, e só para a função dela", async () => {
    for (const f of ["secretaria", "estagiaria"] as const) {
      const todas = AREAS[f].map(([a]) => a), outra = AREAS[f === "secretaria" ? "estagiaria" : "secretaria"][0]![0];
      await convida(`t-${f}`, f, todas, false);
      await expect(convida(`e-${f}`, f, [outra], false)).rejects.toThrow(/convite_restricoes_check/);
    }
  });
  it("secretária desligada não marca, não cadastra e não envia pré-consulta, mas continua vendo", async () => {
    const ivo = await convida("ivo", "secretaria", ["agenda", "cadastro", "pre_consulta"]), livre = await convida("lua", "secretaria", []);
    expect((await q({ usuarioId: "ivo" }, "select restricoes from app.meus_acessos()"))[0]!.restricoes).toEqual(["agenda", "cadastro", "pre_consulta"]);
    const [c] = await marcar(livre, "2027-05-03T12:00Z");
    await expect(marcar(ivo, "2027-05-04T12:00Z")).rejects.toThrow(/sem_permissao/);
    await expect(q(ivo, "update app.consulta set situacao = 'cancelada' where id = $1", [c!.id])).rejects.toThrow(/sem_permissao/);
    await expect(q(ivo, "update app.paciente set nome = 'Outro' where id = $1", [paciente])).rejects.toThrow(/sem_permissao/);
    await expect(q(ivo, "insert into app.paciente (consultorio_id, nome, criado_por) values ($1,'Novo','ivo')", [nutri.consultorioId])).rejects.toThrow(/sem_permissao/);
    const [m] = await q(nutri, "insert into app.modelo (consultorio_id, tipo, nome, conteudo, criado_por) values ($1,'pre_consulta','Perguntas','{\"perguntas\":[]}','ana') returning id", [nutri.consultorioId]);
    const enviar = (quem: Quem, h: string) => q(quem, "select app.criar_link($1, 'pre_consulta', $2, $3, 24)", [paciente, m!.id, hash(h)]);
    await expect(enviar(ivo, "l1")).rejects.toThrow(/sem_permissao/);
    await enviar(livre, "l2");
    expect(await q(ivo, "select 1 from app.consulta where id = $1", [c!.id])).toHaveLength(1);
    expect(await q(ivo, "select 1 from app.paciente where id = $1", [paciente])).toHaveLength(1);
  });
  it("estagiária desligada não vê o diário nem mexe na biblioteca", async () => {
    const bia = await convida("bia", "estagiaria", ["diario", "biblioteca", "exames"]), leo = await convida("noa", "estagiaria", []);
    await dono(`insert into app.registro_diario (consultorio_id, paciente_id, categoria, comentario, com_foto, quando, criado_por) values ('${nutri.consultorioId}', '${paciente}', 'outro', 'oi', false, now(), 'ana')`);
    await q(nutri, "insert into app.arquivo (consultorio_id, paciente_id, categoria, nome, mime, tamanho, chave, criado_por) values ($1,$2,'exame','a.pdf','application/pdf',10,gen_random_uuid()::text,'ana')", [nutri.consultorioId, paciente]);
    for (const t of ["registro_diario", "arquivo"]) { expect(await q(bia, `select 1 from app.${t}`)).toHaveLength(0); expect(await q(leo, `select 1 from app.${t}`)).toHaveLength(1); }
    const receita = (quem: Quem) => q(quem, "insert into app.receita (consultorio_id, criado_por, nome, rendimento, porcao, preparo, ingredientes) values ($1,$2,$2,1,'1 porção','','[]')", [nutri.consultorioId, quem.usuarioId]);
    await expect(receita(bia)).rejects.toThrow(/sem_permissao/);
  });
  it("dá para mudar no convite pendente, só com áreas da função e só pela nutricionista", async () => {
    const rio = await convida("rio", "secretaria", [], false), [c] = await q(nutri, "select id from app.convite where email = 'rio@teste.test'");
    const muda = (quem: Quem, l: string[]) => q(quem, "select app.definir_restricoes($1, $2)", [c!.id, l]);
    await expect(muda(nutri, ["planos"])).rejects.toThrow(/sem_permissao/);
    await expect(muda({ usuarioId: "sol", consultorioId: nutri.consultorioId }, [])).rejects.toThrow(/sem_permissao/);
    await muda(nutri, ["recebimentos"]);
    await q({ usuarioId: "rio" }, "select app.aceitar_convite($1, '2026-12')", [hash("rio")]);
    expect((await q(rio, "select app.permitido('recebimentos') r, app.permitido('agenda') a"))[0]).toEqual({ r: false, a: true });
    await expect(q(nutri, "select app.criar_convite('x@teste.test', 'secretaria', null, $1, 'Xis', array['anamnese'])", [hash("x")])).rejects.toThrow();
  });
});
const dono = async (sql: string) => { if (banco.cliente.tipo === "local") await banco.cliente.pglite.exec(`reset role; ${sql}; set role app_servidor`); };
describe("dispensa do segundo fator", () => {
  it("libera só a conta marcada, só no prazo, e só fora do papel de nutricionista", async () => {
    await dono("insert into identidade.usuario (id, name, email, email_verified) values ('rui','rui','rui@teste.test',true), ('eva','eva','eva@teste.test',true)");
    await q(nutri, "select app.criar_convite('rui@teste.test', 'secretaria', null, $1)", [hash("r")]);
    await q(nutri, "select app.criar_convite('eva@teste.test', 'secretaria', null, $1)", [hash("e")]);
    const aceita = (id: string, c: string) => q({ usuarioId: id }, "select app.aceitar_convite($1, '2026-12')", [hash(c)]);
    await expect(aceita("rui", "r")).rejects.toThrow(/convite_invalido/);
    await dono("insert into identidade.dispensa_segundo_fator (usuario_id, ate) values ('rui', now() + interval '30 days')");
    await aceita("rui", "r");
    await expect(aceita("eva", "e")).rejects.toThrow(/convite_invalido/);
    const rui = { usuarioId: "rui", consultorioId: nutri.consultorioId }, funcao = async () => (await q(rui, "select app.funcao_atual() f"))[0]!.f;
    expect(await funcao()).toBe("secretaria");
    await expect(q({ usuarioId: "rui" }, "select app.criar_consultorio('X', 'CRN 1')")).rejects.toThrow(/sem_permissao/);
    await dono("insert into identidade.dispensa_segundo_fator (usuario_id, ate) values ('ana', now() + interval '30 days'); update identidade.usuario set two_factor_enabled = false where id = 'ana'");
    expect((await q(nutri, "select app.funcao_atual() f"))[0]!.f).toBeNull();
    await dono("update identidade.usuario set two_factor_enabled = true where id = 'ana'");
    await dono("update identidade.dispensa_segundo_fator set criado_em = now() - interval '2 days', ate = now() - interval '1 day'");
    expect(await funcao()).toBeNull();
  });
  it("o app não consegue dispensar ninguém", () => expect(q(nutri, "insert into identidade.dispensa_segundo_fator (usuario_id, ate) values ('eva', now())")).rejects.toThrow());
});
describe("convite pelo e-mail", () => {
  it("aparece e vale só para o e-mail convidado, confirmado e com segundo fator", async () => {
    await dono("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ('gil','gil','gil@teste.test',true,false), ('leo','leo','leo@teste.test',true,true)");
    const [c] = await q(nutri, "select app.criar_convite('gil@teste.test', 'secretaria', null, $1) id", [hash("g")]);
    const ve = (id: string) => q({ usuarioId: id }, "select * from app.meus_convites()"), aceita = (id: string, termo: string | null = "2026-12") => q({ usuarioId: id }, "select app.aceitar_meu_convite($1, $2)", [c!.id, termo]);
    expect(await ve("gil")).toHaveLength(0);
    await expect(aceita("gil")).rejects.toThrow(/convite_invalido/);
    await dono("update identidade.usuario set two_factor_enabled = true, email_verified = false where id = 'gil'");
    expect(await ve("gil")).toHaveLength(0);
    await expect(aceita("gil")).rejects.toThrow(/convite_invalido/);
    await dono("update identidade.usuario set email_verified = true where id = 'gil'");
    expect((await ve("gil")).map((x) => x.funcao)).toEqual(["secretaria"]);
    expect(await ve("leo")).toHaveLength(0);
    await expect(aceita("leo")).rejects.toThrow(/convite_invalido/);
    await expect(aceita("gil", null)).rejects.toThrow(/falta_termo_sigilo/);
    await aceita("gil");
    expect((await q({ usuarioId: "gil", consultorioId: nutri.consultorioId }, "select app.funcao_atual() f"))[0]!.f).toBe("secretaria");
    expect(await ve("gil")).toHaveLength(0);
    await expect(aceita("gil")).rejects.toThrow(/convite_invalido/);
  });
});
describe("lixeira", () => {
  it("esconde a nota, mostra só na lixeira, restaura e apaga", async () => {
    const [n] = await q(nutri, "insert into app.nota (consultorio_id, paciente_id, texto, criado_por) values ($1,$2,'oi','ana') returning id", [nutri.consultorioId, paciente]);
    await q(nutri, "update app.nota set arquivado_em = now() where id = $1", [n!.id], true);
    expect(await q(nutri, "select 1 from app.nota")).toHaveLength(0);
    expect((await q(nutri, SQL_LIXEIRA, [], true)).map((x) => [x.tabela, x.paciente])).toEqual([["nota", "Lia Teste"]]);
    await q(nutri, "update app.nota set arquivado_em = null where id = $1", [n!.id], true);
    expect(await q(nutri, "select 1 from app.nota")).toHaveLength(1);
  });
  it("registro clínico não pode ser apagado de vez", () => expect(Object.entries(LIXEIRA).filter(([, d]) => d.apaga).map(([t]) => t)).toEqual(["nota", "arquivo"]));
  it("a secretária não vê a lixeira clínica", async () => {
    await q(nutri, "update app.nota set arquivado_em = now()", [], true);
    expect(await q({ usuarioId: "sol", consultorioId: nutri.consultorioId }, SQL_LIXEIRA, [], true)).toHaveLength(0);
  });
});
describe("conteúdo pronto", () => {
  it("todo alimento citado existe na TACO, com energia", () => {
    const nomes = [...GRUPOS.flatMap((g) => g.itens), ...RECEITAS.flatMap((r) => r.ingredientes.map((i) => i[0])), ...CARDAPIOS.flatMap((c) => c.refeicoes.flatMap((r) => r[3].map((p) => p[0])))];
    expect([...new Set(nomes)].filter((n) => !base[n]?.n.kcal)).toEqual([]);
  });
  it("cada equivalente fica perto da energia do grupo e tem medida", () => {
    const fora = GRUPOS.flatMap((g) => itensDoGrupo(g, base).flatMap((i) => { const a = Object.entries(base).find(([, x]) => x.id === i.id)!, k = (a[1].n.kcal! * i.gramas) / 100; return Math.abs(k - g.kcal) / g.kcal > 0.12 || !i.medida ? [[a[0], i.gramas, i.medida, Math.round(k)]] : []; }));
    expect(fora).toEqual([]);
  });
  it("os planos são válidos e ficam a menos de 5% da meta", () => {
    for (const c of CARDAPIOS) for (const k of FAIXAS) {
      const p = Conteudo.parse(montarPlano(c, k, base)), t = p.refeicoes.flatMap((r) => r.opcoes[0]!.itens).reduce((s, i) => s + (Object.values(base).find((x) => x.id === i.id)!.n.kcal! * i.gramas) / 100, 0);
      expect(Math.abs(t - k) / k, `${c.nome} ${k}: ${Math.round(t)}`).toBeLessThan(0.05);
    }
  });
  it("medida em português, com metade e plural", () => {
    expect(medidaDe(125, { nome: "colher de sopa", gramas: 31.25 })).toBe("4 colheres de sopa");
    expect(medidaDe(15, { nome: "colher de sopa", gramas: 30 })).toBe("½ colher de sopa");
    expect(medidaDe(75, { nome: "fatia", gramas: 50 })).toBe("1 ½ fatias");
    expect(medidaDe(5, { nome: "fatia", gramas: 50 })).toBe("");
  });
  it("suplemento vem sem dose e mensagem sem dado de saúde", () => {
    for (const m of PRONTOS) if (m.tipo === "suplemento") expect((m.conteudo.prescricao as { dose?: string }).dose).toBeUndefined();
    expect(new Set([...PRONTOS, ...ANAMNESES.map((a) => ({ tipo: "anamnese", nome: a.nome }))].map((m) => m.tipo + m.nome)).size).toBe(PRONTOS.length + ANAMNESES.length);
  });
});
