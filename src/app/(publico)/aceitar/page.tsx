"use client";
import { useState } from "react";
import { diaCurto } from "@/comum";
import { TextoDocumento } from "@/componentes/TextoDocumento";
import { Assinatura, ComCodigo } from "@/componentes/ComCodigo";
import type { Estado } from "@/servidor/acao";
import { abrirLink, aceitarDocumento, type DocumentoAberto } from "@/servidor/acoes-publicas";
const abrir = (c: string) => abrirLink<DocumentoAberto>(c, "documento");
export default function P() { return <ComCodigo abrir={abrir}>{(d, c) => <Tela d={d} c={c} />}</ComCodigo>; }
function Tela({ d, c }: { d: DocumentoAberto; c: string }) {
  const [nome, setNome] = useState(""), [li, setLi] = useState(false), [e, setE] = useState<Estado>({}), [indo, setIndo] = useState(false);
  if (!d.titulo) return <div><h1>Documento indisponível</h1><p className="suave">Ele foi anulado. Fale com o consultório.</p></div>;
  return <><div><h1>{d.titulo}</h1><Assinatura d={d} /></div><div className="folha"><TextoDocumento texto={d.texto ?? ""} /></div><p className="suave pequeno">Código de conferência: <span className="numero">{d.codigo}</span></p>
    {e.ok || d.aceito_em ? <p className="aviso" role="status">{e.ok ?? `Aceito por ${d.aceito_nome} em ${diaCurto(new Date(d.aceito_em!))}.`}</p> : <div className="campos">
      <label className="marcar"><input type="checkbox" checked={li} onChange={(x) => setLi(x.target.checked)} />Li o documento inteiro e aceito o que está escrito.</label>
      <label className="campo">Seu nome completo<input value={nome} maxLength={120} autoComplete="name" onChange={(x) => setNome(x.target.value)} /><small>Quem responde por menor de idade escreve o próprio nome.</small></label>
      {e.erro && <p className="aviso erro" role="alert">{e.erro}</p>}
      <p><button className="botao" disabled={!li || indo} onClick={async () => { setIndo(true); setE(await aceitarDocumento(c, nome)); setIndo(false); }}>Aceitar documento</button></p></div>}</>;
}
