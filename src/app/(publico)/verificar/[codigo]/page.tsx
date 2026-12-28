import { diaLongo } from "@/comum";
import { CATEGORIAS } from "@/nucleo/documentos";
import { dentroDoLimite, publico } from "@/servidor/publico";
export const metadata = { title: "Conferir documento" };
type D = { categoria: string; estado: string; emitido_em: Date; assinante: string; registro: string; resumo_hash: string };
export default async function P({ params }: { params: Promise<{ codigo: string }> }) {
  const codigo = (await params).codigo.toUpperCase(), ok = /^[A-Z2-9]{12}$/.test(codigo) && (await dentroDoLimite("verificar", 60));
  const d = ok ? await publico(async (tx) => (await tx.query<D>("select * from app.conferir_documento($1)", [codigo])).rows[0]) : null;
  if (!d) return <div><h1>Documento não encontrado</h1><p className="suave">Confira as 12 letras e números do código impresso no documento.</p></div>;
  return <><div><h1>{d.estado === "emitido" ? "Documento válido" : "Documento anulado"}</h1><p className="suave">{d.estado === "emitido" ? "Foi emitido por este sistema e continua valendo." : "Foi emitido por este sistema, mas a profissional anulou. Não deve ser aceito."}</p></div>
    <dl><div><dt>Tipo</dt><dd>{CATEGORIAS[d.categoria as keyof typeof CATEGORIAS]}</dd></div><div><dt>Emitido em</dt><dd>{diaLongo(d.emitido_em)} de {d.emitido_em.getFullYear()}</dd></div><div><dt>Assinado por</dt><dd>{d.assinante}</dd></div><div><dt>Registro</dt><dd>{d.registro}</dd></div><div><dt>Código</dt><dd>{codigo}</dd></div></dl>
    <p className="suave pequeno">Por privacidade, esta página não mostra o nome do paciente nem o conteúdo. Para confirmar o registro profissional, consulte o Conselho Regional de Nutrição.</p></>;
}
