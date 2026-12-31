"use client";
import { useEscrito } from "@/componentes/Rascunhos";
import { useState } from "react";
import { Assinatura, ComCodigo } from "@/componentes/ComCodigo";
import { NOTAS } from "@/nucleo/satisfacao";
import type { Estado } from "@/servidor/acao";
import { abrirLink, avaliar, type Pesquisa } from "@/servidor/acoes-publicas";
const abrir = (c: string) => abrirLink<Pesquisa>(c, "pesquisa");
export default function P() { return <ComCodigo abrir={abrir}>{(d, c) => <Tela d={d} c={c} />}</ComCodigo>; }
function Nota({ pergunta, valor, mudar }: { pergunta: string; valor: number; mudar: (n: number) => void }) {
  return <fieldset className="limpo"><legend className="rotulo">{pergunta}</legend><div className="dias notas">{NOTAS.map((t, i) => <button type="button" key={t} aria-pressed={valor === i + 1} aria-label={`${i + 1}, ${t.toLowerCase()}`} onClick={() => mudar(i + 1)}>{i + 1}</button>)}</div><p className="suave pequeno" aria-live="polite">{valor ? NOTAS[valor - 1] : "1 é muito ruim, 5 é muito bom."}</p></fieldset>;
}
function Tela({ d, c }: { d: Pesquisa; c: string }) {
  const [v, setV, limpar] = useEscrito("opiniao", { a: 0, r: 0, texto: "" }), { a, r, texto } = v, [e, setE] = useState<Estado>({}), [indo, setIndo] = useState(false);
  if (e.ok || d.usado) return <div><h1>{e.ok ? "Obrigado por responder" : "Você já respondeu"}</h1><p className="suave">{d.profissional} vai ler com atenção. Pode fechar esta página.</p></div>;
  return <><div><h1>Olá, {d.paciente}</h1><p className="suave">Duas perguntas rápidas sobre {d.motivo === "programa" ? "o seu acompanhamento" : "a sua consulta"}. Só {d.profissional} lê, com o seu nome.</p><Assinatura d={d} /></div>
    <div className="campos"><Nota pergunta="Como foi o atendimento?" valor={a} mudar={(n) => setV((x) => ({ ...x, a: n }))} /><Nota pergunta="O que foi combinado cabe na sua rotina?" valor={r} mudar={(n) => setV((x) => ({ ...x, r: n }))} />
      <label className="campo">Quer contar mais?<textarea rows={4} maxLength={1000} value={texto} onChange={(x) => { const t = x.target.value; setV((y) => ({ ...y, texto: t })); }} /><small>Opcional.</small></label></div>
    {e.erro && <p className="aviso erro" role="alert">{e.erro}</p>}
    <p><button className="botao" disabled={indo || !a || !r} onClick={async () => { setIndo(true); const x: Estado = await avaliar(c, a, r, texto).catch(() => ({ erro: "Sem conexão. O que você escreveu continua aqui: tente de novo." })); if (x.ok) limpar(); setE(x); setIndo(false); }}>{indo ? "Enviando…" : "Enviar"}</button></p></>;
}
