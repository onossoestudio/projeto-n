import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { abrirLocal, comoRotina, comoUsuario, type Banco, type Quem } from "../src/db/conexao";
import { buscas, palavras, pesoDaMedida, preferirComum, preferirPronto } from "../src/nucleo/ditado";
import type { Comida } from "../src/nucleo/plano";
import { senhaTemporaria } from "../src/servidor/retransmissao";
import { conferir } from "../src/servidor/arquivos";

let banco: Banco, nutri: Quem, alheia: Quem, paciente: string, consulta: string;
const q = (quem: Quem, sql: string, v: unknown[] = []) => comoUsuario(banco, quem, async (tx) => (await tx.query(sql, v)).rows);
const rot = (sql: string, v: unknown[] = []) => comoRotina(banco, async (tx) => (await tx.query(sql, v)).rows);
const abrir = async (id: string): Promise<Quem> => {
  await banco.transacao((tx) => tx.query("insert into identidade.usuario (id, name, email, email_verified, two_factor_enabled) values ($1, $1, $2, true, true)", [id, `${id}@teste.test`]));
  return { usuarioId: id, consultorioId: (await q({ usuarioId: id }, "select app.criar_consultorio($1, 'CRN 0000') id", [`Consultório ${id}`]))[0]!.id as string };
};
beforeAll(async () => {
  banco = await abrirLocal(); nutri = await abrir("ana"); alheia = await abrir("ines");
  paciente = (await q(nutri, "insert into app.paciente (consultorio_id, nome, email, telefone, criado_por) values ($1,'Paciente Um','um@teste.test','51999990000',$2) returning id", [nutri.consultorioId, nutri.usuarioId]))[0]!.id as string;
  consulta = (await q(nutri, "insert into app.consulta (consultorio_id, paciente_id, tipo, modalidade, inicio, fim, criado_por) values ($1,$2,'retorno','presencial', now() + interval '20 hours', now() + interval '21 hours', $3) returning id", [nutri.consultorioId, paciente, nutri.usuarioId]))[0]!.id as string;
}, 60_000);

describe("envio em partes", () => {
  const novo = (quem: Quem, pac: string | null = null) => q(quem, "insert into app.envio (consultorio_id, criado_por, paciente_id, categoria, nome, tamanho, partes) values ($1,$2,$3,'anexo','a.pdf',5000000,2) returning id", [quem.consultorioId, quem.usuarioId, pac]);
  it("só quem abriu vê e completa o envio", async () => {
    const id = (await novo(nutri, paciente))[0]!.id;
    await q(nutri, "insert into app.envio_parte (envio_id, n, chave, tamanho) values ($1, 0, gen_random_uuid()::text, 4194304)", [id]);
    expect(await q(alheia, "select 1 from app.envio")).toHaveLength(0);
    expect(await q(alheia, "select 1 from app.envio_parte")).toHaveLength(0);
    await expect(q(alheia, "insert into app.envio_parte (envio_id, n, chave, tamanho) values ($1, 1, gen_random_uuid()::text, 10)", [id])).rejects.toThrow(/row-level security/);
  });
  it("recusa ficha de outro consultório, parte a mais e parte grande", async () => {
    await expect(novo(alheia, paciente)).rejects.toThrow();
    const id = (await novo(nutri))[0]!.id;
    await expect(q(nutri, "insert into app.envio_parte (envio_id, n, chave, tamanho) values ($1, 2, gen_random_uuid()::text, 10)", [id])).rejects.toThrow(/row-level security/);
    await expect(q(nutri, "insert into app.envio_parte (envio_id, n, chave, tamanho) values ($1, 1, gen_random_uuid()::text, 4194305)", [id])).rejects.toThrow(/check/);
  });
  it("tem limite por dia", async () => {
    for (let i = 0; i < 40; i++) await novo(alheia);
    await expect(novo(alheia)).rejects.toThrow(/muitos_envios/);
  });
  it("confere o tipo pelo conteúdo", () => {
    const pdf = new Uint8Array([...Buffer.from("%PDF-1.7 teste")]);
    expect(conferir("anexo", pdf)).toEqual({ mime: "application/pdf" });
    expect(conferir("audio", pdf)).toMatchObject({ status: 415 });
    expect(conferir("anexo", new Uint8Array([...Buffer.from("<html>")]))).toMatchObject({ status: 415 });
  });
});
describe("rotinas", () => {
  const amanha = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  it("o papel da rotina não lê tabela nenhuma", async () => {
    for (const t of ["paciente", "consulta", "mensagem", "arquivo", "envio"]) await expect(rot(`select 1 from app.${t}`)).rejects.toThrow(/permission denied/);
    await expect(q(nutri, "select * from app.rotina_emails()")).rejects.toThrow(/permission denied/);
  });
  it("limpa sessão vencida e deixa a que vale", async () => {
    await banco.transacao((tx) => tx.query("insert into identidade.sessao (id, user_id, token, expires_at) values ('velha','ana','v', now() - interval '1 minute'), ('nova','ana','n', now() + interval '1 day')"));
    await rot("select app.rotina_limpeza()");
    expect((await banco.transacao((tx) => tx.query("select id from identidade.sessao"))).rows).toEqual([{ id: "nova" }]);
    await expect(q(nutri, "select app.rotina_limpeza()")).rejects.toThrow(/permission denied/);
  });
  it("roda uma volta por vez", async () => {
    expect((await rot("select app.rotina_comecar('teste', 60) ok"))[0]!.ok).toBe(true);
    expect((await rot("select app.rotina_comecar('teste', 60) ok"))[0]!.ok).toBe(false);
  });
  it("só lembra com o interruptor ligado e a autorização de cada canal", async () => {
    expect(await rot("select * from app.rotina_consultas($1)", [amanha])).toHaveLength(0);
    await q(nutri, "update app.consultorio set regras = regras || '{\"lembrete_automatico\": true}'");
    expect(await rot("select * from app.rotina_consultas($1)", [amanha])).toHaveLength(0);
    await q(nutri, "update app.paciente set aceita_email = true where id = $1", [paciente]);
    expect((await rot("select canal from app.rotina_consultas($1)", [amanha])).map((l) => l.canal)).toEqual(["email"]);
  });
  it("não repete lembrete, e retirar a autorização tira da fila", async () => {
    await rot("select app.rotina_lembrete($1, 'email', 'Olá!')", [consulta]);
    await rot("select app.rotina_lembrete($1, 'email', 'Olá!')", [consulta]);
    expect(await q(nutri, "select 1 from app.mensagem")).toHaveLength(1);
    const e = await rot("select * from app.rotina_emails()");
    expect(e.map((l) => l.para)).toEqual(["um@teste.test"]);
    expect(await rot("select * from app.rotina_emails()")).toHaveLength(0);
    await rot("select app.rotina_resultado($1, 'falhou', null)", [e[0]!.id]);
    expect((await q(nutri, "select situacao from app.mensagem"))[0]!.situacao).toBe("na_fila");
    await q(nutri, "update app.paciente set aceita_email = false where id = $1", [paciente]);
    expect((await q(nutri, "select situacao from app.mensagem"))[0]!.situacao).toBe("cancelada");
  });
});
describe("ditado e retransmissão", () => {
  it("acha o alimento por palavras soltas e no singular", () => {
    expect(palavras("Ovos de galinha cozidos")).toEqual(["ovo", "galinha", "cozido"]);
    expect(palavras("pães")).toEqual(["pao"]);
    expect(buscas("arroz integral cozido")).toEqual(["arroz integral cozido", "arroz integral", "arroz"]);
  });
  it("usa a medida da tabela e não inventa peso", () => {
    const c = { medidas: [{ nome: "Colher de sopa", gramas: 25 }] } as Comida;
    expect(pesoDaMedida(c, 4, "colheres de sopa")).toBe(100);
    expect(pesoDaMedida(c, 1, "concha")).toBe(0);
    expect(pesoDaMedida(c, 0, "colher de sopa")).toBe(0);
  });
  it("prefere o alimento pronto, menos quando se diz cru", () => {
    const l = [{ nome: "Arroz, integral, cru" }, { nome: "Arroz, integral, cozido" }];
    expect(preferirPronto("arroz integral", l)[0]!.nome).toBe("Arroz, integral, cozido");
    expect(preferirPronto("arroz integral cru", l)[0]!.nome).toBe("Arroz, integral, cru");
  });
  it("põe o tipo comum na frente e deixa miúdos por último", () => {
    const l = ["Frango, coração, grelhado", "Frango, peito, sem pele, grelhado"].map((nome) => ({ nome }));
    expect(preferirComum("frango grelhado", l)[0]!.nome).toBe("Frango, peito, sem pele, grelhado");
    expect(preferirComum("coração de frango grelhado", l.slice(0, 1))[0]!.nome).toBe("Frango, coração, grelhado");
    expect(preferirComum("feijão", ["Feijão, roxo, cozido", "Feijão, carioca, cozido"].map((nome) => ({ nome })))[0]!.nome).toBe("Feijão, carioca, cozido");
  });
  it("cria senha temporária no padrão do coturn", () => {
    const s = senhaTemporaria("segredo", 0);
    expect(s.username).toMatch(/^14400:[0-9a-f]{12}$/);
    expect(s.credential).toBe(createHmac("sha1", "segredo").update(s.username).digest("base64"));
  });
});
