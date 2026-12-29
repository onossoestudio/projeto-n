import Link from "next/link";
import { notFound } from "next/navigation";
import { LICENCIADOS } from "@/nucleo/licenciados";
import { acesso, dados } from "@/servidor/contexto";
import { copiaLigada } from "@/servidor/copia";
import { emailLigado } from "@/servidor/email";
import { pagamentoLigado } from "@/servidor/pagamento";
import { whatsappLigado } from "@/servidor/whatsapp";
export const metadata = { title: "Serviços" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const d = await dados(async (tx) => ({ chaves: (await tx.query("select 1 from app.chave_leitura where cancelada_em is null and expira_em > now()")).rows.length, nomes: (await tx.query<{ nome: string }>("select nome from app.modelo where tipo = 'questionario' and arquivado_em is null")).rows.map((m) => m.nome) }));
  const n = LICENCIADOS.filter((l) => d.nomes.includes(l.nome)).length;
  const l: [string, string, boolean, string, string][] = [
    ["E-mail", "Convites, senha nova e lembretes.", emailLigado(), "Falta a chave do serviço de envio.", "/gestao/mensagens"],
    ["Cópia de segurança", "Toda semana, cifrada, no Google Drive.", copiaLigada(), "Falta ligar o Google Drive.", "/ajustes/dados"],
    ["WhatsApp automático", "Lembrete na véspera, com SIM para confirmar e SAIR para parar.", whatsappLigado(), "Falta a conta comercial da Meta e o modelo de mensagem aprovado.", "/gestao/mensagens"],
    ["Cartão e Pix automático", "O paciente paga pelo link e o valor entra como recebido.", pagamentoLigado(), "Falta a conta no Mercado Pago.", "/ajustes/regras"],
    ["Assinatura com certificado", "Assine o PDF no seu assinador e guarde aqui o arquivo assinado.", true, "", ""],
    ["Questionários com licença", `${n} de ${LICENCIADOS.length} liberados.`, n === LICENCIADOS.length, "Falta a autorização de quem tem os direitos.", "/biblioteca#com-licenca"],
    ["Claude", "Consulta agenda, fichas e planos, só para leitura.", d.chaves > 0, "Falta criar a chave e ligar na sua conta do Claude.", "/ajustes/claude"],
  ];
  return <section className="bloco"><h2>Serviços</h2><p className="suave">O que já está ligado e o que ainda depende de uma conta ou autorização de fora.</p>
    <ul className="lista">{l.map(([nome, para, ligado, falta, onde]) => <li key={nome} className="linha"><div><span className="nome">{nome}</span><p className="suave">{para}{!ligado && ` ${falta}`}</p></div><span className="acoes"><span className={`selo-estado${ligado ? " cheio" : ""}`}>{ligado ? "Pronto" : "Aguardando finalização"}</span>{onde && <Link className="botao discreto" href={onde}>Abrir</Link>}</span></li>)}</ul></section>;
}
