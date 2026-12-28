"use client";
import { useState } from "react";
import { num } from "@/comum";
import { conflitosDaComida, frase, trava, type Alergia } from "@/nucleo/alergia";
import { NUTRIENTES } from "@/nucleo/nutrientes";
import { CRITERIOS, diferenca, type Comida, type Conteudo, type Criterio, type Despensa } from "@/nucleo/plano";
import { resposta, type Voz } from "@/nucleo/voz";
import { BuscaComida } from "./BuscaComida";
import { MensagemPronta } from "./MensagemPronta";
/** Responde "posso trocar?" sem mexer no plano. As contas vêm da tabela de alimentos. */
export function Troca({ conteudo, despensa, alergias, voz, nome, telefone, semPeso }: { conteudo: Conteudo; despensa: Despensa; alergias: Alergia[]; voz: Voz; nome: string; telefone: string | null; semPeso: boolean }) {
  const itens = conteudo.refeicoes.flatMap((r) => r.opcoes.flatMap((o) => o.itens.filter((i) => despensa[i.id] && i.gramas > 0).map((i) => ({ chave: `${r.id}/${o.id}/${i.chave}`, onde: r.nome, i }))));
  const [qual, setQual] = useState(itens[0]?.chave ?? ""), [para, setPara] = useState<Comida | null>(null), [criterio, setCriterio] = useState<Criterio>("kcal");
  const it = itens.find((x) => x.chave === qual)?.i, de = it && despensa[it.id];
  if (!itens.length) return <p className="vazio">Este plano não tem alimentos com quantidade.</p>;
  const r = de && it && para ? resposta(nome, de, it.gramas, para, criterio, voz, semPeso) : null, cs = para ? conflitosDaComida(alergias, para) : [], barra = cs.filter(trava);
  return <div className="campos">
    <div className="par"><label className="campo">Alimento do plano<select value={qual} onChange={(e) => setQual(e.target.value)}>{itens.map((x) => <option key={x.chave} value={x.chave}>{x.onde}: {despensa[x.i.id]!.nome}</option>)}</select></label>
      <label className="campo">Igualar por<select value={criterio} onChange={(e) => setCriterio(e.target.value as Criterio)}>{Object.entries(CRITERIOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div>
    <BuscaComida rotulo="Trocar por" escolher={setPara} />
    {para && <p>Trocar por <b>{para.nome}</b></p>}
    {barra.length > 0 ? <p className="aviso erro" role="alert">{barra.map(frase).join(". ")}. A ficha registra essa alergia. Escolha outro alimento.</p> : r && ("falta" in r ? <p className="aviso">{r.falta}</p> : <>
      {cs.length > 0 && <p className="aviso">{cs.map(frase).join(". ")}.</p>}
      <p className="suave numero">Diferença: {diferenca(de!, it!.gramas, para!, r.gramas).map(({ k, v }) => `${NUTRIENTES[k][0]} ${v === null ? "sem dado" : Math.abs(v) < 0.5 ? "igual" : `${v > 0 ? "+" : ""}${num(v, 0)} ${NUTRIENTES[k][1]}`}`).join(", ")}. Só você vê.</p>
      <MensagemPronta texto={r.texto} telefone={telefone} evitar={voz.evitar} /></>)}
  </div>;
}
