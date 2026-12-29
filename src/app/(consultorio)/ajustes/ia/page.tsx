import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { MOTORES, NOMES_MOTOR, type Motor } from "@/nucleo/motores";
import { cancelarChave, criarChave } from "@/servidor/acoes-conexoes";
import { removerChaveIA, salvarChaveIA, testarIA, usarMotorIA } from "@/servidor/acoes-motor";
import { acesso, dados } from "@/servidor/contexto";
import { chaveDoApp, nomeDoMotor } from "@/servidor/ia";
export const metadata = { title: "Inteligência artificial" };
export const maxDuration = 300;
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const d = await dados(async (tx) => ({ motor: await nomeDoMotor(tx), minhas: (await tx.query<{ motor: Motor; final: string | null }>("select motor, final from app.motor_ia")).rows,
    leitura: (await tx.query<{ id: string; nome: string; expira_em: Date; usada_em: Date | null }>("select id, nome, expira_em, usada_em from app.chave_leitura where cancelada_em is null and expira_em > now() order by criado_em desc")).rows }));
  const campo = (m: Motor) => <input type="hidden" name="motor" value={m} />;
  return <><section className="bloco"><h2>IA dentro do Nutri App</h2><p className="suave">{d.motor ? "É quem responde no assistente, lê laudos e resume consultas aqui no app. Só uma fica em uso por vez." : "Sem chave, o app fica em modo de teste: nada sai daqui e as respostas são exemplos."}</p>
      <ul className="lista motores">{NOMES_MOTOR.map((m) => { const x = MOTORES[m], final = d.minhas.find((l) => l.motor === m)?.final, doApp = !final && !!chaveDoApp(m), usa = d.motor === m; return <li key={m}>
        <div className="linha"><div><span className="nome">{m}, da {x.empresa}</span><p className="suave">{x.nota} {final ? `Sua chave termina em ${final}.` : doApp ? "Usa a chave que veio com o app." : "Sem chave."}</p></div>{usa && <span className="selo-estado">Em uso</span>}</div>
        <div className="acoes">{!usa && (final || doApp) && <Formulario acao={usarMotorIA} botao={`Usar o ${m}`}>{campo(m)}</Formulario>}{usa && <Formulario acao={testarIA} botao="Testar" tipo="discreto" />}
          <BotaoJanela botao={final ? "Trocar chave" : "Colocar chave"} classe="botao discreto" sobre="Inteligência artificial" titulo={`Chave do ${m}`}><ol className="passo-a-passo"><li>Abra <a href={x.onde} target="_blank" rel="noreferrer">a página de chaves da {x.empresa}</a> e entre na sua conta.</li><li>{m === "Gemini" ? "Crie uma chave." : "Crie uma chave e coloque crédito na conta. A cobrança é por uso, à parte da assinatura do aplicativo."}{m === "Claude" && " Quem tem o plano Max recebe créditos por mês e resgata no claude.ai."}</li><li>Copie a chave e cole aqui.</li></ol><p className="suave pequeno">Recebe idade, sexo e os dados da ficha, sem nome nem contato. Laudos e fotos vão como estão e podem mostrar o nome. {x.dados}</p>
            <Formulario acao={salvarChaveIA} botao="Salvar e usar" className="campos">{campo(m)}<label className="campo">Chave<input name="chave" type="password" required minLength={20} maxLength={400} autoComplete="off" spellCheck={false} /><small>Fica cifrada e não aparece de novo. Só a nutricionista troca.</small></label></Formulario></BotaoJanela>
          {final && <Formulario acao={removerChaveIA} botao="Remover chave" tipo="discreto" confirmar="Remover de vez">{campo(m)}</Formulario>}</div></li>; })}</ul></section>
    <section className="bloco"><h2>Consultar o app pelo Claude</h2><p className="suave">Opcional, para quem já usa o Claude por fora, no site ou no aplicativo dele. Você liga uma vez e passa a perguntar lá sobre o seu consultório. Se você só usa o assistente daqui, não precisa desta parte.</p>
    <div className="metades dois-usos"><div><p className="rotulo">IA dentro do Nutri App</p><p className="suave">Você pergunta aqui, no assistente. Usa a IA marcada como “Em uso” no quadro de cima.</p></div>
      <div><p className="rotulo">Consultar pelo Claude</p><p className="suave">Você pergunta lá, no Claude. Exemplo: “Quem eu atendo amanhã e o que ficou combinado na última consulta?”</p></div></div>
    <p className="suave">O Claude só lê agenda, fichas e planos. Não cria, não muda e não apaga nada. Aparecem só pacientes que aceitaram o uso de inteligência artificial. O que ele lê sai do app e segue as regras da sua conta no Claude.</p>
    {d.leitura.length > 0 && <ul className="lista">{d.leitura.map((k) => <li key={k.id} className="linha"><div><span className="nome">{k.nome}</span><p className="suave">Ligação vale até {diaCurto(k.expira_em)}. {k.usada_em ? `Usada em ${diaCurto(k.usada_em)}.` : "Nunca usada."}</p></div><Formulario acao={cancelarChave} botao="Desligar" tipo="discreto" confirmar="Desligar de vez"><input type="hidden" name="id" value={k.id} /></Formulario></li>)}</ul>}
    <div className="acoes"><BotaoJanela botao="Ligar ao Claude" classe="botao discreto" sobre="Inteligência artificial" titulo="Ligar ao Claude"><ol className="passo-a-passo">
      <li>Dê um nome, escolha até quando vale e crie o código. Copie e guarde como uma senha: ele aparece uma única vez.</li>
      <li>No site ou no aplicativo do Claude, abra Personalizar, depois Conectores, e adicione um conector próprio.</li>
      <li>No endereço, cole <b className="codigo-longo">{`${process.env.APP_URL}/api/mcp`}</b></li>
      <li>Escolha entrar com chave de API, no formato Authorization: Bearer, e cole o código. Se essa opção não aparecer, escolha sem entrada e crie o cabeçalho Authorization com o valor Bearer, um espaço e o código.</li>
      <li>Pronto. Pergunte no Claude, por exemplo: “Quais pacientes eu atendo hoje?”</li></ol>
      <Formulario acao={criarChave} botao="Criar código" className="campos"><div className="par"><label className="campo">Nome<input name="nome" required maxLength={60} placeholder="Claude no computador" /></label><label className="campo">Validade<select name="dias" defaultValue="30"><option value="7">7 dias</option><option value="30">30 dias</option><option value="90">90 dias</option></select></label></div></Formulario>
      <details><summary>Para quem usa o Claude Code</summary><p className="suave">Rode o comando abaixo, trocando CODIGO pelo seu. Outros programas que aceitam servidor MCP usam o mesmo endereço.</p><pre className="rolagem">{`claude mcp add --transport http consultorio ${process.env.APP_URL}/api/mcp --header "Authorization: Bearer CODIGO"`}</pre></details></BotaoJanela></div></section></>;
}
