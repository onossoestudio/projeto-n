"use client";
import { PontoDeVolta, useRetomar } from "./Rascunhos";
import { Telefone } from "./Telefone";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { diaLongo, maiuscula } from "@/comum";
import { pedirHorario } from "@/servidor/acoes-publicas";
import { Formulario } from "./Formulario";
/** Três passos na mesma tela: atendimento, dia e hora, seus dados. O servidor confere tudo de novo. */
export function PedirHorario({ endereco, livres, modalidades }: { endereco: string; livres: Record<string, string[]>; modalidades: string[] }) {
  const dias = Object.keys(livres).sort(), [modalidade, setModalidade] = useState(modalidades.length === 1 ? modalidades[0]! : ""), [dia, setDia] = useState(""), [hora, setHora] = useState(""), [mes, setMes] = useState(dias[0]!.slice(0, 7));
  // Só volta o que ainda está livre.
  useRetomar("pedido", (x) => { const e = x as { modalidade: string; dia: string; hora: string }; if (modalidades.includes(e.modalidade)) setModalidade(e.modalidade); if (livres[e.dia]?.includes(e.hora)) { setDia(e.dia); setHora(e.hora); setMes(e.dia.slice(0, 7)); } });
  const meses = [...new Set(dias.map((d) => d.slice(0, 7)))], i = meses.indexOf(mes), [a, m] = mes.split("-").map(Number) as [number, number];
  const antes = new Date(Date.UTC(a, m - 1, 1)).getUTCDay(), total = new Date(Date.UTC(a, m, 0)).getUTCDate(), nome = (d: string) => maiuscula(diaLongo(new Date(`${d}T15:00Z`)));
  return <div className="passos-pedido">
    <section><h2><span>1</span>Como você prefere?</h2><div className="dias">{modalidades.map((x) => <button type="button" key={x} aria-pressed={modalidade === x} onClick={() => setModalidade(x)}>{maiuscula(x)}</button>)}</div></section>
    <section><h2><span>2</span>Escolha o dia e o horário</h2><div className="escolha-dia"><div>
        <div className="mes-pedido"><button type="button" className="icone" aria-label="Mês anterior" disabled={i <= 0} onClick={() => setMes(meses[i - 1]!)}><ChevronLeft size={20} aria-hidden /></button><b>{maiuscula(new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-15T12:00Z`)))}</b><button type="button" className="icone" aria-label="Próximo mês" disabled={i >= meses.length - 1} onClick={() => setMes(meses[i + 1]!)}><ChevronRight size={20} aria-hidden /></button></div>
        <div className="grade-dias">{["D", "S", "T", "Q", "Q", "S", "S"].map((d, n) => <small key={n} aria-hidden>{d}</small>)}{Array.from({ length: antes }, (_, n) => <span key={`v${n}`} />)}{Array.from({ length: total }, (_, n) => { const d = `${mes}-${String(n + 1).padStart(2, "0")}`; return <button type="button" key={d} aria-label={nome(d)} aria-pressed={dia === d} disabled={!livres[d]} onClick={() => { setDia(d); setHora(""); }}>{n + 1}</button>; })}</div></div>
      <div>{dia ? <><p className="rotulo">{nome(dia)}</p><div className="dias">{livres[dia]!.map((h) => <button type="button" key={h} aria-pressed={hora === h} onClick={() => setHora(h)}>{h}</button>)}</div></> : <p className="suave">Os dias em destaque têm horário livre.</p>}</div></div></section>
    <section><h2><span>3</span>Seus dados</h2>{modalidade && hora ? <PontoDeVolta chave="pedido" estado={{ modalidade, dia, hora }}><Formulario acao={pedirHorario} botao="Pedir este horário" className="campos"><input type="hidden" name="endereco" value={endereco} /><input type="hidden" name="quando" value={`${dia} ${hora}`} /><input type="hidden" name="modalidade" value={modalidade} />
      <p><b>{nome(dia)}, {hora}</b>, {modalidade}.</p>
      <label className="campo">Seu nome<input name="nome" required maxLength={120} autoComplete="name" /></label>
      <div className="par"><label className="campo">Celular com DDD<Telefone name="telefone" required autoComplete="tel" /></label><label className="campo">E-mail, se quiser<input name="email" type="email" autoComplete="email" /></label></div>
      <label className="armadilha" aria-hidden="true">Site<input name="site" tabIndex={-1} autoComplete="off" /></label>
      <p className="suave pequeno">Usamos seus dados só para responder a este pedido. Não envie informações de saúde por aqui.</p></Formulario></PontoDeVolta> : <p className="suave">Escolha o atendimento e o horário para continuar.</p>}</section></div>;
}
