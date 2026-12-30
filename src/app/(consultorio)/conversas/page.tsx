import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { diaCurto, hora } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { dados } from "@/servidor/contexto";
import { conversas } from "@/servidor/espaco";
export const metadata = { title: "Chat" };
export default async function P() {
  const l = await dados(async (tx, q) => (q.funcao === "nutricionista" ? conversas(tx) : null));
  if (!l) notFound();
  return <><Cabeca titulo="Chat" nota="Mensagens de quem usa o aplicativo. Só você lê." />
    <section className="cartela">{l.length ? <ul className="lista">{l.map((c) => <li key={c.paciente_id} className="linha"><div><Link className="nome" href={`/pacientes/${c.paciente_id}/conversa`}>{c.nome}</Link><p className="suave corta">{c.texto ? `${c.da_equipe ? "Você: " : ""}${c.texto}` : "Nenhuma mensagem ainda."}</p></div>
      <span className="acoes">{c.em && <span className="suave pequeno">{diaCurto(c.em)}, {hora(c.em)}</span>}{c.novas > 0 && <span className="selo-estado cheio" aria-label={`${c.novas} sem ler`}>{c.novas}</span>}</span></li>)}</ul>
      : <Vazia icone={<MessagesSquare size={24} />} titulo="Ninguém no aplicativo ainda" acoes={<Link className="botao" href="/aplicativo">Convidar pacientes</Link>}>O chat abre quando o paciente aceita o convite do aplicativo.</Vazia>}</section></>;
}
