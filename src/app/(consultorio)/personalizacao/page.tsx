import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { Personalizar } from "@/componentes/Personalizar";
import type { Fonte } from "@/nucleo/identidade";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Personalização" };
type C = { nome: string; registro_profissional: string; nome_profissional: string | null; contato: string | null; endereco: string | null; logo_id: string | null; fonte: Fonte; assinatura_id: string | null; folha: { paisagem?: boolean; quebrar?: boolean; marcaDagua?: boolean; rodape?: string } };
export default async function P() {
  const c = await dados(async (tx, q) => q.funcao !== "nutricionista" ? null : (await tx.query<C>("select nome, registro_profissional, nome_profissional, contato, endereco, logo_id, fonte, assinatura_id, folha from app.consultorio")).rows[0]!);
  if (!c) notFound();
  return <><Cabeca sobre="Personalização" titulo="Sua marca" nota="A logo e a tipografia aparecem no app para você, sua equipe e seus pacientes. A logo vai também nos documentos." />
    <Personalizar inicial={{ nome: c.nome, registro: c.registro_profissional, nome_profissional: c.nome_profissional ?? "", contato: c.contato ?? "", endereco: c.endereco ?? "", rodape: c.folha.rodape ?? "", logo: c.logo_id, fonte: c.fonte, assinatura: c.assinatura_id, paisagem: !!c.folha.paisagem, quebrar: !!c.folha.quebrar, marcaDagua: !!c.folha.marcaDagua }} /></>;
}
