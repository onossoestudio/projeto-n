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
  return <><section className="bloco"><h2>Inteligência artificial</h2><p className="suave">{d.motor ? `Em uso: ${d.motor}. Vale para o assistente, as leituras e os resumos.` : "Sem chave, o app fica em modo de teste: nada sai daqui e as respostas são exemplos."}</p>
      <ul className="lista motores">{NOMES_MOTOR.map((m) => { const x = MOTORES[m], final = d.minhas.find((l) => l.motor === m)?.final, doApp = !final && !!chaveDoApp(m), usa = d.motor === m; return <li key={m}>
        <div className="linha"><div><span className="nome">{m}, da {x.empresa}</span><p className="suave">{x.nota} {final ? `Sua chave termina em ${final}.` : doApp ? "Usa a chave que veio com o app." : "Sem chave."}</p></div>{usa && <span className="selo-estado">Em uso</span>}</div>
        <div className="acoes">{!usa && (final || doApp) && <Formulario acao={usarMotorIA} botao={`Usar o ${m}`}>{campo(m)}</Formulario>}{usa && <Formulario acao={testarIA} botao="Testar" tipo="discreto" />}
          <BotaoJanela botao={final ? "Trocar chave" : "Colocar chave"} classe="botao discreto" sobre="Inteligência artificial" titulo={`Chave do ${m}`}><ol className="passo-a-passo"><li>Abra <a href={x.onde} target="_blank" rel="noreferrer">a página de chaves da {x.empresa}</a> e entre na sua conta.</li><li>{m === "Gemini" ? "Crie uma chave." : "Crie uma chave e coloque crédito na conta. A cobrança é por uso, à parte da assinatura do aplicativo."}{m === "Claude" && " Quem tem o plano Max recebe créditos por mês e resgata no claude.ai."}</li><li>Copie a chave e cole aqui.</li></ol><p className="suave pequeno">Recebe idade, sexo e os dados da ficha, sem nome nem contato. Laudos e fotos vão como estão e podem mostrar o nome. {x.dados}</p>
            <Formulario acao={salvarChaveIA} botao="Salvar e usar" className="campos">{campo(m)}<label className="campo">Chave<input name="chave" type="password" required minLength={20} maxLength={400} autoComplete="off" spellCheck={false} /><small>Fica cifrada e não aparece de novo. Só a nutricionista troca.</small></label></Formulario></BotaoJanela>
          {final && <Formulario acao={removerChaveIA} botao="Remover chave" tipo="discreto" confirmar="Remover de vez">{campo(m)}</Formulario>}</div></li>; })}</ul></section>
    <section className="bloco"><h2>Conexão com o Claude</h2><p className="suave">Uma chave deixa o Claude consultar agenda, fichas e planos. Ele só lê: não cria, não muda e não apaga nada. Tudo o que ele lê sai do app e segue as regras da sua conta no Claude. Use só com pacientes que aceitaram o uso de inteligência artificial: os outros não aparecem.</p>
    {d.leitura.length > 0 && <ul className="lista">{d.leitura.map((k) => <li key={k.id} className="linha"><div><span className="nome">{k.nome}</span><p className="suave">Vale até {diaCurto(k.expira_em)}. {k.usada_em ? `Usada em ${diaCurto(k.usada_em)}.` : "Nunca usada."}</p></div><Formulario acao={cancelarChave} botao="Cancelar chave" tipo="discreto" confirmar="Cancelar de vez"><input type="hidden" name="id" value={k.id} /></Formulario></li>)}</ul>}
    <Formulario acao={criarChave} botao="Criar chave" className="campos"><div className="par"><label className="campo">Nome<input name="nome" required maxLength={60} placeholder="Claude no computador" /></label><label className="campo">Validade<select name="dias" defaultValue="30"><option value="7">7 dias</option><option value="30">30 dias</option><option value="90">90 dias</option></select></label></div></Formulario>
    <details><summary>Como ligar</summary><p className="suave">No site ou no aplicativo do Claude, abra Personalizar, Conectores, e adicione um conector próprio com o endereço <b className="codigo-longo">{`${process.env.APP_URL}/api/mcp`}</b>. Escolha entrar com chave de API, no formato Authorization: Bearer, e cole a chave. Se essa opção não aparecer, escolha sem entrada e crie o cabeçalho Authorization com o valor Bearer CHAVE.</p><p className="suave">No Claude Code, rode o comando abaixo trocando CHAVE pela sua. Outros programas que aceitam servidor MCP com cabeçalho de autorização usam o mesmo endereço.</p><pre className="rolagem">{`claude mcp add --transport http consultorio ${process.env.APP_URL}/api/mcp --header "Authorization: Bearer CHAVE"`}</pre></details></section></>;
}
