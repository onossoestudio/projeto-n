import Link from "next/link";
import { notFound } from "next/navigation";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Formulario } from "@/componentes/Formulario";
import { salvarPix } from "@/servidor/acoes-conexoes";
import { salvarCartao, salvarRegras } from "@/servidor/acoes-gestao";
import { acesso, dados } from "@/servidor/contexto";
import { pagamentoLigado } from "@/servidor/pagamento";
export const metadata = { title: "Preços e pagamentos" };
type R = { retorno_dias?: number; precos?: { primeira?: number | null; retorno?: number | null; avaliacao?: number | null }; cartao?: { parcelas: number; taxa: "consultorio" | "paciente" }; pix?: { chave: string; nome: string; cidade: string } | null };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const r = await dados(async (tx) => (await tx.query<{ regras: R }>("select regras from app.consultorio")).rows[0]!.regras), v = (n?: number | null) => (n ? String(n).replace(".", ",") : "");
  return <><section className="bloco"><h2>Preços e retorno</h2><p className="suave">Vale para a consulta sem serviço escolhido e fora de programa: ao encerrar, o valor entra em Gestão como pendente. Deixe em branco para não cobrar. Seus serviços, com nome e preço, ficam em <Link href="/gestao/programas">Serviços e programas</Link>.</p><Formulario acao={salvarRegras} botao="Salvar regras" className="campos">
      <div className="par"><label className="campo">Primeira consulta, em reais<input name="primeira" inputMode="decimal" defaultValue={v(r.precos?.primeira)} /></label><label className="campo">Retorno, em reais<input name="consulta_retorno" inputMode="decimal" defaultValue={v(r.precos?.retorno)} /></label><label className="campo">Avaliação, em reais<input name="avaliacao" inputMode="decimal" defaultValue={v(r.precos?.avaliacao)} /></label></div>
      <label className="campo">Dias até o retorno<input name="retorno" type="number" min={7} max={365} required defaultValue={r.retorno_dias ?? 30} /><small>Passado esse prazo sem consulta marcada, a pessoa entra em Retornos.</small></label></Formulario></section>
    <section className="bloco"><h2>Receber por Pix</h2><p className="suave">O link de pagamento mostra um código Pix da sua própria chave. O dinheiro vai direto para você, sem taxa do app. Você marca como recebido.</p><Formulario acao={salvarPix} botao="Salvar Pix" className="campos">
      <label className="campo">Chave Pix<input name="chave" maxLength={77} defaultValue={r.pix?.chave ?? ""} /><small>E-mail, chave aleatória, CNPJ, CPF ou telefone com +55. O paciente vê a chave no código.</small></label>
      <div className="par"><label className="campo">Nome de quem recebe<input name="nome" maxLength={25} defaultValue={r.pix?.nome ?? ""} /></label><label className="campo">Cidade<input name="cidade" maxLength={15} defaultValue={r.pix?.cidade ?? ""} /></label></div></Formulario></section>
    <section className="bloco"><h2>Receber por cartão</h2>{pagamentoLigado() ? <p className="suave">Ligado. O link de pagamento abre a página do Mercado Pago, com cartão e Pix. O valor pago entra como recebido sozinho. Devolução e contestação viram tarefa para você conferir.</p> : <FaltaFinalizar>O link de cartão depende da conta em um fornecedor de pagamento. Nada é cobrado por aqui. Se você receber na maquininha, registre como Cartão ao marcar o pagamento.</FaltaFinalizar>}
      <p className="suave">Já dá para deixar as regras prontas.</p><Formulario acao={salvarCartao} botao="Salvar cartão" className="campos"><div className="par"><label className="campo">Parcelar em até<input name="parcelas" type="number" min={1} max={12} required defaultValue={r.cartao?.parcelas ?? 1} /></label>
        <label className="campo">Quem paga a taxa<select name="taxa" defaultValue={r.cartao?.taxa ?? "consultorio"}><option value="consultorio">Consultório</option><option value="paciente">Paciente</option></select><small>É uma anotação sua. Quem paga os juros de verdade é definido na conta do Mercado Pago.</small></label></div></Formulario></section></>;
}
