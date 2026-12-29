"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { anexarAssinado } from "@/servidor/acoes-documento";
import { EnviarArquivo } from "./EnviarArquivo";
import { avisar } from "./Janela";
export function AnexarAssinado({ paciente, documento }: { paciente: string; documento: string }) {
  const [erro, setErro] = useState(""), rotas = useRouter();
  async function guardar(arquivo: string) { const r = await anexarAssinado(documento, arquivo).catch(() => ({ erro: "Sem conexão. Tente de novo.", ok: undefined })); if (r.erro) setErro(r.erro); else { avisar(r.ok!); rotas.refresh(); } }
  return <><EnviarArquivo categoria="documento_assinado" paciente={paciente} rotulo="PDF assinado" aceita="application/pdf" aoEnviar={(a) => { setErro(""); void guardar(a.id); }} />{erro && <p className="aviso erro" role="alert">{erro}</p>}</>;
}
