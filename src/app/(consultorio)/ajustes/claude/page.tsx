import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { cancelarChave, criarChave } from "@/servidor/acoes-conexoes";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Conexão com o Claude" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const l = await dados(async (tx) => (await tx.query<{ id: string; nome: string; expira_em: Date; usada_em: Date | null }>("select id, nome, expira_em, usada_em from app.chave_leitura where cancelada_em is null and expira_em > now() order by criado_em desc")).rows);
  return <section className="bloco"><h2>Conexão com o Claude</h2><p className="suave">Uma chave deixa o Claude consultar agenda, fichas e planos. Ele só lê: não cria, não muda e não apaga nada. Tudo o que ele lê sai do app e segue as regras da sua conta no Claude. Use só com pacientes que aceitaram o uso de inteligência artificial: os outros não aparecem.</p>
    {l.length > 0 && <ul className="lista">{l.map((k) => <li key={k.id} className="linha"><div><span className="nome">{k.nome}</span><p className="suave">Vale até {diaCurto(k.expira_em)}. {k.usada_em ? `Usada em ${diaCurto(k.usada_em)}.` : "Nunca usada."}</p></div><Formulario acao={cancelarChave} botao="Cancelar chave" tipo="discreto" confirmar="Cancelar de vez"><input type="hidden" name="id" value={k.id} /></Formulario></li>)}</ul>}
    <Formulario acao={criarChave} botao="Criar chave" className="campos"><div className="par"><label className="campo">Nome<input name="nome" required maxLength={60} placeholder="Claude no computador" /></label><label className="campo">Validade<select name="dias" defaultValue="30"><option value="7">7 dias</option><option value="30">30 dias</option><option value="90">90 dias</option></select></label></div></Formulario>
    <details><summary>Como ligar</summary><p className="suave">No site ou no aplicativo do Claude, abra Personalizar, Conectores, e adicione um conector próprio com o endereço <b className="codigo-longo">{`${process.env.APP_URL}/api/mcp`}</b>. Escolha entrar com chave de API, no formato Authorization: Bearer, e cole a chave. Se essa opção não aparecer, escolha sem entrada e crie o cabeçalho Authorization com o valor Bearer CHAVE.</p><p className="suave">No Claude Code, rode o comando abaixo trocando CHAVE pela sua. Outros programas que aceitam servidor MCP com cabeçalho de autorização usam o mesmo endereço.</p><pre className="rolagem">{`claude mcp add --transport http consultorio ${process.env.APP_URL}/api/mcp --header "Authorization: Bearer CHAVE"`}</pre></details></section>;
}
