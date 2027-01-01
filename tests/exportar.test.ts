import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

/** Tabela nova precisa de uma decisão: ou sai na exportação, ou entra aqui com o motivo. */
const DE_FORA = [
  "acesso_app", "convite", "membro", "link_publico", "chave_leitura", "inscricao_push", "agenda_externa", "motor_ia", // acessos e chaves
  "auditoria", "aviso", "limite_publico", "sinal_chamada", "rotina_volta", "envio", "envio_parte", // funcionamento interno
  "cobranca_online", "pagamento_online", "oferta_vaga", "retorno_adiado", // passageiros: o que vale está em lancamento, consulta e lista_espera
];
it("toda tabela ou é exportada ou está de fora por decisão", () => {
  const pasta = "src/db/migracoes", tabelas = new Set(readdirSync(pasta).flatMap((f) => [...readFileSync(`${pasta}/${f}`, "utf8").matchAll(/create table app\.(\w+)/g)].map((m) => m[1]!)));
  const rota = readFileSync("src/app/api/exportar/route.ts", "utf8"), listas = rota.slice(rota.indexOf("const DO_PACIENTE"), rota.indexOf("const linhas"));
  const sai = new Set([...[...listas.matchAll(/"(\w+)"/g)].map((m) => m[1]!), "paciente", "alimento", "arquivo"]);
  expect([...tabelas].filter((t) => !sai.has(t) && !DE_FORA.includes(t))).toEqual([]);
  expect([...sai].filter((t) => !tabelas.has(t) || DE_FORA.includes(t))).toEqual([]);
});
