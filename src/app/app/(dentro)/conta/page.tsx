import { cookies } from "next/headers";
import Link from "next/link";
import { dataBR } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { AvisosAparelho } from "@/componentes/paciente/Aparelho";
import { Aparencia } from "@/componentes/paciente/Aparencia";
import { Encerrar, Excluir, Sair } from "@/componentes/paciente/Conta";
import { AVISOS, avisoLigado, type TipoAviso } from "@/nucleo/paciente";
import { escolherEstagiaria, salvarPreferencias } from "@/servidor/acoes-paciente";
import { inicio, paciente } from "@/servidor/paciente";
import { chavePublicaPush } from "@/servidor/push";
export const metadata = { title: "Conta" };
export default async function P() {
  const i = await inicio(), q = await paciente(), tema = (await cookies()).get("tema")?.value;
  return <><Cabeca titulo="Conta" nota={q.email} voltar={["/app", "Voltar para o início"]} />
    <Aparencia inicial={tema === "claro" || tema === "escuro" ? tema : ""} />
    <section className="cartela"><h2>Preferências</h2><Formulario acao={salvarPreferencias} botao="Salvar" className="campos"><label className="campo">Como quer ser chamado<input name="tratamento" maxLength={60} defaultValue={i.tratamento} /></label>
      <fieldset className="limpo pilha"><legend className="rotulo">Quais avisos receber</legend>{(Object.keys(AVISOS) as TipoAviso[]).map((k) => <label key={k} className="marcar"><input type="checkbox" name={`aviso_${k}`} defaultChecked={avisoLigado(i.avisos, k)} /><span>{AVISOS[k]}</span></label>)}</fieldset></Formulario></section>
    <AvisosAparelho chave={chavePublicaPush()} />
    <section className="cartela"><h2>Equipe do consultório</h2><p className="suave">Quem trabalha com a nutricionista pode ajudar no seu atendimento, sempre com a supervisão dela. Se você não quiser, a equipe continua marcando seus horários, mas não abre a parte clínica da sua ficha, a não ser que a nutricionista decida abrir. Isso não muda o seu atendimento.</p><Formulario key={String(i.recusa_estagiaria)} acao={escolherEstagiaria} botao={i.recusa_estagiaria ? "Permitir de novo" : "Não quero que participe"} tipo="discreto"><input type="hidden" name="recusa" value={i.recusa_estagiaria ? "nao" : "sim"} /></Formulario></section>
    <section className="cartela"><h2>Acesso</h2><p className="suave">{i.consultorio}{i.termina_em && `. Vale até ${dataBR(i.termina_em)}`}</p><p className="acoes">{q.perfis.length > 1 && <Link className="botao discreto" href="/app/acesso">Trocar de perfil</Link>}<Link className="botao discreto" href="/app/privacidade">Privacidade</Link><Sair /></p></section>
    <details className="cartela recolhe"><summary><h2>Encerrar ou excluir</h2></summary><div className="pilha"><div><h3>Encerrar o acesso</h3><p className="suave">Você deixa de ver este espaço. Sua conta continua.</p><Encerrar /></div><div><h3>Excluir a conta</h3><p className="suave">Não dá para desfazer. O prontuário continua com o consultório pelo prazo que a lei exige.</p><Excluir email={q.email} /></div></div></details></>;
}
