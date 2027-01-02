"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { chaveExplicacao, pedeExplicacao, vazia, type Pergunta, type Respostas } from "@/nucleo/formulario";
import type { Estado } from "@/servidor/acao";
import { responderEnvio, responderPrevia } from "@/servidor/acoes-paciente";
import { CampoPergunta } from "../EditorRespostas";
export function Responder({ id, perguntas, profissional, previa }: { previa?: boolean; id: string; perguntas: Pergunta[]; profissional: string }) {
  const [r, setR] = useState<Respostas>({}), [e, setE] = useState<Estado & { atencao?: boolean }>({}), [indo, setIndo] = useState(false), rotas = useRouter();
  if (e.ok) return <section className="cartela"><h2>Respostas enviadas</h2><p className="suave">{profissional} vai ler antes do próximo contato.</p>{e.atencao && <p className="aviso">Se você está pensando em se machucar, não fique só. Ligue para o CVV, 188, de graça e a qualquer hora. Em perigo imediato, ligue para o SAMU, 192.</p>}<p className="acoes"><button type="button" className="botao" onClick={() => rotas.push("/app")}>Voltar ao início</button></p></section>;
  const ps = perguntas.filter((p) => p.tipo !== "titulo"), feitas = ps.filter((p) => !vazia(r[p.id])).length;
  return <section className="cartela"><div className="campos">{perguntas.map((p) => <div key={p.id} className="campos"><CampoPergunta p={p.obrigatoria ? { ...p, texto: `${p.texto} (obrigatória)` } : p} valor={r[p.id]} mudar={(v) => setR((a) => ({ ...a, [p.id]: v }))} />
      {pedeExplicacao(p, r[p.id]) && <label className="campo">Conte um pouco mais<textarea rows={2} maxLength={1000} required value={String(r[chaveExplicacao(p.id)] ?? "")} onChange={(x) => setR((a) => ({ ...a, [chaveExplicacao(p.id)]: x.target.value }))} /></label>}</div>)}
    {e.erro && <p className="aviso erro" role="alert">{e.erro}</p>}
    <button type="button" className="botao" disabled={indo || !feitas} onClick={async () => { setIndo(true); setE(await (previa ? responderPrevia : responderEnvio)(id, r)); setIndo(false); }}>{indo ? "Enviando…" : "Enviar respostas"}</button>
    <p className="suave pequeno">{feitas} de {ps.length} respondidas. Depois de enviar, não dá para mudar.</p></div></section>;
}
