import { notFound } from "next/navigation";
import { MODALIDADE, TIPO, diaLongo, hora, telefoneBR, zap } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { responderPedido } from "@/servidor/acoes-conexoes";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Pedidos de horário" };
type P = { id: string; nome: string; telefone: string; email: string | null; modalidade: string; inicio: Date };
export default async function Pedidos() {
  if ((await acesso()).funcao === "estagiaria") notFound();
  const d = await dados(async (tx) => ({ pedidos: (await tx.query<P>("select id, nome, telefone, email, modalidade, inicio from app.pedido_horario where situacao = 'novo' and inicio > now() order by criado_em")).rows,
    pacientes: (await tx.query<{ id: string; nome: string; telefone: string | null }>("select id, nome, telefone from app.paciente where arquivado_em is null order by lower(nome)")).rows }));
  return <><Cabeca sobre="Agenda" titulo="Pedidos de horário" nota="Vieram da página pública. Só entram na agenda depois de ligados a uma ficha." voltar={["/agenda", "Voltar para a agenda"]} /><section className="cartela">
    {d.pedidos.length ? <ul className="lista">{d.pedidos.map((p) => { const mesma = d.pacientes.find((x) => x.telefone === p.telefone); return <li key={p.id}><div className="linha"><div><span className="nome">{p.nome}</span><p className="suave">{diaLongo(p.inicio)}, {hora(p.inicio)}, {MODALIDADE[p.modalidade]!.toLowerCase()}. {telefoneBR(p.telefone)}{p.email && `, ${p.email}`}</p>{mesma && <p>O telefone é o mesmo de {mesma.nome}.</p>}</div>
      <div className="acoes"><a className="botao discreto" target="_blank" rel="noopener noreferrer" href={zap(p.telefone, `Olá, ${p.nome.split(" ")[0]}! Recebi seu pedido de horário para ${diaLongo(p.inicio)}, às ${hora(p.inicio)}.`)}>Abrir mensagem</a><Formulario acao={responderPedido} botao="Recusar" tipo="discreto" confirmar="Recusar pedido"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="que" value="recusar" /></Formulario></div></div>
      <BotaoJanela botao="Confirmar e marcar" classe="botao discreto" titulo="Confirmar e marcar"><Formulario acao={responderPedido} botao="Marcar consulta" className="campos"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="que" value="confirmar" /><div className="par"><label className="campo">Ficha<select name="paciente" defaultValue={mesma?.id ?? ""}><option value="">Cadastrar pessoa nova</option>{d.pacientes.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label><label className="campo">Tipo<select name="tipo" defaultValue={mesma ? "retorno" : "primeira"}>{Object.entries(TIPO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label></div></Formulario></BotaoJanela></li>; })}</ul> : <p className="vazio">Nenhum pedido esperando.</p>}</section></>;
}
