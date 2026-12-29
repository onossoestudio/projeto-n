import { notFound } from "next/navigation";
import { num } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { MOTORES, NOMES_MOTOR, type Motor } from "@/nucleo/motores";
import { salvarLimiteIA } from "@/servidor/acoes-ia";
import { removerChaveIA, salvarChaveIA, testarIA, usarMotorIA } from "@/servidor/acoes-motor";
import { acesso, dados } from "@/servidor/contexto";
import { chaveDoApp, gastoDoMes, nomeDoMotor } from "@/servidor/ia";
import { transcricaoLigada } from "@/servidor/transcricao";
export const metadata = { title: "Inteligência artificial" };
const NOME: Record<string, string> = { transcricao: "Transcrição de consulta", resumo_consulta: "Resumo de consulta", resumo_historico: "Resumo do histórico", leitura_exame: "Leitura de exame", leitura_laudo: "Leitura de laudo", avaliacao_foto: "Estimativa por foto", leitura_rotulo: "Leitura de rótulo", assistente: "Assistente", teste: "Teste de conexão" };
export const maxDuration = 300;
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const voz = transcricaoLigada();
  const d = await dados(async (tx) => ({ motor: await nomeDoMotor(tx), minhas: (await tx.query<{ motor: Motor; final: string | null }>("select motor, final from app.motor_ia")).rows, g: await gastoDoMes(tx), l: (await tx.query<{ funcao: string; n: string; custo: string; simulados: string }>("select funcao, count(*) n, sum(custo_usd) custo, count(*) filter (where simulado) simulados from app.uso_ia where criado_em >= date_trunc('month', now()) group by funcao order by custo desc, n desc")).rows }));
  const campo = (m: Motor) => <input type="hidden" name="motor" value={m} />;
  return <><section className="bloco"><h2>Qual IA o app usa</h2><p className="suave">{d.motor ? `Em uso: ${d.motor}. Vale para o assistente, as leituras e os resumos.` : "Sem chave, o app fica em modo de teste: nada sai daqui e as respostas são exemplos."}</p>
      <ul className="lista motores">{NOMES_MOTOR.map((m) => { const x = MOTORES[m], final = d.minhas.find((l) => l.motor === m)?.final, doApp = !final && !!chaveDoApp(m), usa = d.motor === m; return <li key={m}>
        <div className="linha"><div><span className="nome">{m}, da {x.empresa}</span><p className="suave">{x.nota} {final ? `Sua chave termina em ${final}.` : doApp ? "Usa a chave que veio com o app." : "Sem chave."}</p></div>{usa && <span className="selo-estado">Em uso</span>}</div>
        <div className="acoes">{!usa && (final || doApp) && <Formulario acao={usarMotorIA} botao={`Usar o ${m}`}>{campo(m)}</Formulario>}{usa && <Formulario acao={testarIA} botao="Testar" tipo="discreto" />}
          <BotaoJanela botao={final ? "Trocar chave" : "Colocar chave"} classe="botao discreto" sobre="Inteligência artificial" titulo={`Chave do ${m}`}><ol className="passo-a-passo"><li>Abra <a href={x.onde} target="_blank" rel="noreferrer">a página de chaves da {x.empresa}</a> e entre na sua conta.</li><li>{m === "Gemini" ? "Crie uma chave." : "Crie uma chave e coloque crédito na conta. A cobrança é por uso, à parte da assinatura do aplicativo."}{m === "Claude" && " Quem tem o plano Max recebe créditos por mês e resgata no claude.ai."}</li><li>Copie a chave e cole aqui.</li></ol><p className="suave pequeno">{x.dados}</p>
            <Formulario acao={salvarChaveIA} botao="Salvar e usar" className="campos">{campo(m)}<label className="campo">Chave<input name="chave" type="password" required minLength={20} maxLength={400} autoComplete="off" spellCheck={false} /><small>Fica cifrada e não aparece de novo. Só a nutricionista troca.</small></label></Formulario></BotaoJanela>
          {final && <Formulario acao={removerChaveIA} botao="Remover chave" tipo="discreto" confirmar="Remover de vez">{campo(m)}</Formulario>}</div></li>; })}</ul>
      {d.motor && <p className="suave">{MOTORES[d.motor].dados}</p>}
      <p className="suave">A IA recebe idade, sexo e os dados da ficha, sem nome nem contato, só de quem assinou o termo. Laudos e fotos vão como estão e podem mostrar o nome.</p></section>
    <section className="bloco"><h2>Transcrição de consultas</h2><p>{voz ? `Ligada, pelo ${voz}.` : "Em modo de teste: sem chave, o app só cria um texto de exemplo."}</p>
      <p className="suave">{voz === "Groq" ? "O áudio vai para o Groq, nos Estados Unidos. Ele não guarda o conteúdo por padrão, mas pode reter por até 30 dias para investigar falhas ou abuso. O texto não separa quem fala." : `${voz ? "O" : "Com a chave do Soniox, o"} áudio vai para o Soniox, nos Estados Unidos. Pela documentação, ele não treina modelos com o conteúdo. O app apaga o áudio e o texto de lá assim que a transcrição volta. O texto separa as vozes por número.`} Só vale para quem assinou os termos de gravação e de IA.</p></section>
    <section className="bloco"><h2>Uso deste mês</h2><p>US$ {num(d.g.gasto, 2)} de US$ {num(d.g.limite, 2)}. Valor aproximado. O Gemini não entra na conta.</p>
      {d.l.length > 0 && <table><thead><tr><th>Função</th><th>Vezes</th><th>Em teste</th><th>US$</th></tr></thead><tbody>{d.l.map((x) => <tr key={x.funcao}><td>{NOME[x.funcao] ?? x.funcao}</td><td>{x.n}</td><td>{x.simulados}</td><td>{num(Number(x.custo), 2)}</td></tr>)}</tbody></table>}
      <Formulario acao={salvarLimiteIA} botao="Salvar limite" className="campos"><label className="campo">Limite por mês, em dólares<input name="limite" inputMode="decimal" required defaultValue={String(d.g.limite).replace(".", ",")} /><small>Ao chegar nele, a IA para até o mês virar.</small></label></Formulario></section></>;
}
