import { notFound } from "next/navigation";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Formulario } from "@/componentes/Formulario";
import { salvarPix } from "@/servidor/acoes-conexoes";
import { salvarCartao } from "@/servidor/acoes-gestao";
import { acesso, dados } from "@/servidor/contexto";
import { pagamentoLigado } from "@/servidor/pagamento";
export const metadata = { title: "Pagamentos" };
type R = { cartao?: { parcelas: number; taxa: "consultorio" | "paciente" }; pix?: { chave: string } | null };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const r = await dados(async (tx) => (await tx.query<{ regras: R }>("select regras from app.consultorio")).rows[0]!.regras);
  return <><section className="bloco"><h2>Receber por Pix</h2><p className="suave">O link de pagamento mostra um código Pix da sua própria chave. O dinheiro vai direto para você, sem taxa do app. Você marca como recebido.</p><Formulario acao={salvarPix} botao="Salvar Pix" className="campos">
      <label className="campo">Chave Pix<input name="chave" maxLength={77} defaultValue={r.pix?.chave ?? ""} /><small>E-mail, chave aleatória, CNPJ, CPF ou telefone com +55. O paciente vê a chave no código.</small></label></Formulario></section>
    <section className="bloco"><h2>Receber por cartão</h2>{pagamentoLigado() ? <p className="suave">Ligado. O link de pagamento abre a página do Mercado Pago, com cartão e Pix. O valor pago entra como recebido sozinho. Devolução e contestação viram tarefa para você conferir.</p> : <FaltaFinalizar>O link de cartão depende da conta em um fornecedor de pagamento. Nada é cobrado por aqui. Se você receber na maquininha, registre como Cartão ao marcar o pagamento.</FaltaFinalizar>}
      <p className="suave">Já dá para deixar as regras prontas.</p><Formulario acao={salvarCartao} botao="Salvar cartão" className="campos"><div className="par"><label className="campo">Parcelar em até<input name="parcelas" type="number" min={1} max={12} required defaultValue={r.cartao?.parcelas ?? 1} /></label>
        <label className="campo">Quem paga a taxa<select name="taxa" defaultValue={r.cartao?.taxa ?? "consultorio"}><option value="consultorio">Consultório</option><option value="paciente">Paciente</option></select><small>É uma anotação sua. Quem paga os juros de verdade é definido na conta do Mercado Pago.</small></label></div></Formulario></section></>;
}
