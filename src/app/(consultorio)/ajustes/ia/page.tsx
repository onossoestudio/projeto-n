import { notFound } from "next/navigation";
import { num } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { salvarLimiteIA } from "@/servidor/acoes-ia";
import { acesso, dados } from "@/servidor/contexto";
import { gastoDoMes, iaLigada } from "@/servidor/ia";
import { transcricaoLigada } from "@/servidor/transcricao";
export const metadata = { title: "Inteligência artificial" };
const NOME: Record<string, string> = { transcricao: "Transcrição de consulta", resumo_consulta: "Resumo de consulta", resumo_historico: "Resumo do histórico", leitura_exame: "Leitura de exame", leitura_laudo: "Leitura de laudo", avaliacao_foto: "Estimativa por foto", leitura_rotulo: "Leitura de rótulo", assistente: "Assistente" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const motor = iaLigada(), voz = transcricaoLigada();
  const d = await dados(async (tx) => ({ g: await gastoDoMes(tx), l: (await tx.query<{ funcao: string; n: string; custo: string; simulados: string }>("select funcao, count(*) n, sum(custo_usd) custo, count(*) filter (where simulado) simulados from app.uso_ia where criado_em >= date_trunc('month', now()) group by funcao order by custo desc, n desc")).rows }));
  return <><section className="bloco"><h2>Inteligência artificial</h2><p>{motor ? `Ligada, pelo ${motor}.` : "Em modo de teste: sem chave configurada, nenhuma informação sai do app e as respostas são exemplos."}</p>
      {motor === "Gemini" ? <p className="aviso">Só para o piloto, com pacientes de demonstração. No plano gratuito, o Google usa o que recebe para melhorar os produtos dele, e pessoas podem ler. Os termos também proíbem uso clínico. O app recusa pacientes reais enquanto o Gemini estiver ligado.</p>
        : <p className="suave">{motor ? "Usa o Claude, da Anthropic." : "Foi feita para o Claude, da Anthropic. No piloto, também aceita o Gemini, só com dados fictícios."} Recebe idade, sexo e os dados da ficha, sem nome nem contato, só de quem assinou o termo. Laudos e fotos vão como estão e podem mostrar o nome. A Anthropic guarda os pedidos por 30 dias e não treina modelos com eles nos termos comerciais.</p>}</section>
    <section className="bloco"><h2>Transcrição de consultas</h2><p>{voz ? `Ligada, pelo ${voz}.` : "Em modo de teste: sem chave, o app só cria um texto de exemplo."}</p>
      <p className="suave">{voz === "Groq" ? "O áudio vai para o Groq, nos Estados Unidos. Ele não guarda o conteúdo por padrão, mas pode reter por até 30 dias para investigar falhas ou abuso. O texto não separa quem fala." : `${voz ? "O" : "Com a chave do Soniox, o"} áudio vai para o Soniox, nos Estados Unidos. Pela documentação, ele não treina modelos com o conteúdo. O app apaga o áudio e o texto de lá assim que a transcrição volta. O texto separa as vozes por número.`} Só vale para quem assinou os termos de gravação e de IA.</p></section>
    <section className="bloco"><h2>Uso deste mês</h2><p>US$ {num(d.g.gasto, 2)} de US$ {num(d.g.limite, 2)}. Valor aproximado.</p>
      {d.l.length > 0 && <table><thead><tr><th>Função</th><th>Vezes</th><th>Em teste</th><th>US$</th></tr></thead><tbody>{d.l.map((x) => <tr key={x.funcao}><td>{NOME[x.funcao] ?? x.funcao}</td><td>{x.n}</td><td>{x.simulados}</td><td>{num(Number(x.custo), 2)}</td></tr>)}</tbody></table>}
      <Formulario acao={salvarLimiteIA} botao="Salvar limite" className="campos"><label className="campo">Limite por mês, em dólares<input name="limite" inputMode="decimal" required defaultValue={String(d.g.limite).replace(".", ",")} /><small>Ao chegar nele, a IA para até o mês virar.</small></label></Formulario></section></>;
}
