import { Telefone } from "@/componentes/Telefone";
import Link from "next/link";
import { diaCurto, telefoneBR, zap } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { mudarInteressado, novoInteressado } from "@/servidor/acoes-gestao";
import { dados, exigir } from "@/servidor/contexto";
export const metadata = { title: "Primeiro contato" };
const ORIGEM: Record<string, string> = { indicacao: "Indicação", instagram: "Instagram", site: "Página pública", busca: "Busca na internet", whatsapp: "WhatsApp", outro: "Outro" };
const SIT: Record<string, string> = { novo: "Sem resposta", respondido: "Respondido", virou_paciente: "Virou paciente", desistiu: "Desistiu" };
type I = { id: string; nome: string; telefone: string | null; email: string | null; origem: string; recado: string | null; situacao: string; paciente_id: string | null; criado_em: Date };
const Mudar = ({ id, que, texto }: { id: string; que: string; texto: string }) => <Formulario acao={mudarInteressado} botao={texto} tipo="discreto"><input type="hidden" name="id" value={id} /><input type="hidden" name="que" value={que} /></Formulario>;
export default async function Contatos() {
  await exigir("cadastro");
  const d = await dados(async (tx) => ({
    lista: (await tx.query<I>("select id, nome, telefone, email, origem, recado, situacao, paciente_id, criado_em from app.interessado order by situacao <> 'novo', situacao <> 'respondido', criado_em desc limit 200")).rows,
    origens: (await tx.query<{ origem: string; n: string; pacientes: string; consultas: string }>(`select i.origem, count(*) n, count(i.paciente_id) pacientes, count(*) filter (where exists (select 1 from app.consulta c where c.paciente_id = i.paciente_id and c.situacao = 'realizada')) consultas
      from app.interessado i where i.criado_em > now() - interval '1 year' group by i.origem order by count(*) desc`)).rows }));
  return (<>
    <section className="bloco"><h2>Quem procurou o consultório</h2>{d.lista.length ? <ul className="lista">{d.lista.map((i) => <li key={i.id} className="linha"><div>{i.paciente_id ? <Link className="nome" href={`/pacientes/${i.paciente_id}`}>{i.nome}</Link> : <span className="nome">{i.nome}</span>}
      <p className="suave">{ORIGEM[i.origem]}, {diaCurto(i.criado_em)}{i.telefone && `, ${telefoneBR(i.telefone)}`}{i.email && `, ${i.email}`}</p>{i.recado && <p className="quebra">{i.recado}</p>}<span className={`situacao ${i.situacao === "novo" ? "agendada" : i.situacao === "desistiu" ? "cancelada" : "confirmada"}`}>{SIT[i.situacao]}</span></div>
      {!i.paciente_id && i.situacao !== "desistiu" && <div className="acoes">{i.telefone && <a className="botao discreto" target="_blank" rel="noopener noreferrer" href={zap(i.telefone, `Olá, ${i.nome.split(" ")[0]}! Recebi seu contato. Quais dias e turnos funcionam para você?`)}>Responder</a>}{i.situacao === "novo" && <Mudar id={i.id} que="respondido" texto="Já respondi" />}<Mudar id={i.id} que="virou_paciente" texto="Cadastrar paciente" /><Mudar id={i.id} que="desistiu" texto="Desistiu" /></div>}</li>)}</ul> : <p className="vazio">Nenhum contato guardado.</p>}</section>
    <section className="bloco"><BotaoJanela botao="Novo contato" classe="botao discreto" titulo="Novo contato"><Formulario acao={novoInteressado} botao="Guardar contato" limpar className="campos"><div className="par"><label className="campo">Nome<input name="nome" required maxLength={120} /></label><label className="campo">De onde veio<select name="origem">{Object.entries(ORIGEM).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label></div>
      <div className="par"><label className="campo">Telefone<Telefone name="telefone" /></label><label className="campo">E-mail<input name="email" type="email" maxLength={200} /></label></div><label className="campo">Recado<textarea name="recado" maxLength={1000} /><small>Não registre dado de saúde antes do cadastro.</small></label></Formulario></BotaoJanela></section>
    {d.origens.length > 0 && <section className="bloco"><h2>De onde vêm, em 12 meses</h2><table><thead><tr><th>Origem</th><th>Contatos</th><th>Pacientes</th><th>Com consulta</th></tr></thead><tbody>{d.origens.map((o) => <tr key={o.origem}><td>{ORIGEM[o.origem]}</td><td className="numero">{o.n}</td><td className="numero">{o.pacientes}</td><td className="numero">{o.consultas}</td></tr>)}</tbody></table></section>}
  </>);
}
