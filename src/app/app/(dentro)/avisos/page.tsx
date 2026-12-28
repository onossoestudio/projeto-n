import { Bell } from "lucide-react";
import Link from "next/link";
import { diaCurto, hora } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { LerAvisos } from "@/componentes/paciente/LerAvisos";
import { doPaciente } from "@/servidor/paciente";
export const metadata = { title: "Avisos" };
export default async function P() {
  const l = await doPaciente(async (tx) => (await tx.query<{ id: string; texto: string; rota: string; novo: boolean; criado_em: Date }>("select * from app.pac_avisos()")).rows);
  return <><Cabeca titulo="Avisos" voltar={["/app", "Voltar para o início"]} />{l.some((a) => a.novo) && <LerAvisos />}
    <section className="cartela">{l.length ? <ul className="lista">{l.map((a) => <li key={a.id} className="linha"><div><Link className="nome" href={a.rota}>{a.texto}</Link><p className="suave">{diaCurto(a.criado_em)}, {hora(a.criado_em)}</p></div>{a.novo && <span className="selo-estado cheio">Novo</span>}</li>)}</ul> : <Vazia icone={<Bell size={22} />} titulo="Nenhum aviso">Novidades do consultório aparecem aqui.</Vazia>}</section></>;
}
