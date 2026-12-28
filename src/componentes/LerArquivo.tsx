"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { estimarPorFoto, lerExame, lerLaudo, lerRotulo } from "@/servidor/acoes-ia";
import { EnviarArquivo } from "./EnviarArquivo";
const QUE = {
  exame: { acao: lerExame, rotulo: "Laudo do laboratório, em PDF ou foto", aceita: "application/pdf,image/*" },
  laudo: { acao: lerLaudo, rotulo: "Laudo de bioimpedância ou outra avaliação, em PDF ou foto", aceita: "application/pdf,image/*" },
  rotulo: { acao: lerRotulo, rotulo: "Foto da tabela nutricional", aceita: "image/*" },
};
/** Lê o arquivo e abre o rascunho para conferência. Nada entra como definitivo. */
export function LerArquivo({ que, paciente, ir }: { que: keyof typeof QUE; paciente?: string; ir: string }) {
  const [texto, setTexto] = useState(""), [erro, setErro] = useState(false), rotas = useRouter(), q = QUE[que];
  return <div><EnviarArquivo categoria={que} paciente={paciente} rotulo={q.rotulo} aceita={q.aceita} aoEnviar={async (a) => {
    setErro(false); setTexto("Lendo o arquivo. Pode levar um minuto…");
    const r = await q.acao(a.id);
    if (r.erro) { setErro(true); setTexto(r.erro); return; }
    rotas.push(`${ir}/${r.id}`);
  }} />{texto && <p className={`aviso ${erro ? "erro" : ""}`} role={erro ? "alert" : "status"}>{texto}</p>}</div>;
}
export function EstimarFoto({ paciente }: { paciente: string }) {
  const [texto, setTexto] = useState(""), [indo, setIndo] = useState(false), rotas = useRouter();
  return <div><button type="button" className="botao discreto" disabled={indo} onClick={async () => {
    setIndo(true); setTexto("Olhando as fotos…"); const r = await estimarPorFoto(paciente); setIndo(false);
    if (r.erro) setTexto(r.erro); else rotas.push(`/pacientes/${paciente}/avaliacoes/${r.id}`);
  }}>Estimar por foto</button>{texto && <p className="aviso" role="status">{texto}</p>}</div>;
}
