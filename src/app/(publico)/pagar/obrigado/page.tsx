export const metadata = { title: "Pagamento" };
/** Volta da página do fornecedor. Não afirma que foi pago: quem confirma é o aviso que chega ao servidor. */
export default function P() { return <div><h1>Você voltou do pagamento</h1><p className="suave">Se ele foi aprovado, o consultório recebe a confirmação sozinho, em alguns minutos. Se não foi, abra de novo o link que você recebeu. Já pode fechar esta página.</p></div>; }
