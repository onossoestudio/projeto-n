import Link from "next/link";
import { SITUACAO, diaLongo, hora, maiuscula } from "@/comum";
import type { Resumo as Dados } from "@/servidor/resumo";
const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
/** O dia em um cartão: quem vem, quem falta confirmar e o que pede uma ação. */
export function Resumo({ r, cobrancas }: { r: Dados; cobrancas: number }) {
  const faltam = r.consultas.filter((c) => c.situacao === "agendada").length, visiveis = r.atencao.slice(0, 3);
  const frase = r.consultas.length ? `${plural(r.consultas.length, "consulta", "consultas")}${faltam ? `, ${faltam} sem confirmar` : ", todas confirmadas ou encerradas"}.` : "Nenhuma consulta marcada.";
  return <section className="cartela" aria-label="Resumo do dia"><p className="sobre">Hoje</p><h2 suppressHydrationWarning>{maiuscula(diaLongo(new Date(`${r.hoje}T15:00:00Z`)))}</h2>
    <p className="suave">{r.feriado && `${r.feriado.lei ? "Feriado" : "Dia sem banco"}: ${r.feriado.nome}. `}{frase}</p>
    {r.consultas.length > 0 && <ul className="limpo do-dia">{r.consultas.map((c) => <li key={c.id}><Link href={r.clinica ? `/pacientes/${c.paciente_id}/preparo` : `/pacientes/${c.paciente_id}`} title={r.clinica ? "Preparar consulta" : undefined}><time className="numero" dateTime={c.inicio.toISOString()}>{hora(c.inicio)}</time><b className="reservado">{c.nome}</b><span className={`situacao ${c.situacao}`}>{SITUACAO[c.situacao]}</span></Link></li>)}</ul>}
    {(visiveis.length > 0 || cobrancas > 0 || r.anivers.length > 0) && <ul className="limpo do-dia avisos-dia">
      {r.anivers.length > 0 && <li><Link href="/gestao/aniversarios"><span><b>{r.anivers.length === 1 ? "Aniversário" : "Aniversários"}</b><small className="reservado">{r.anivers.map((a) => a.nome).join(", ")}</small></span></Link></li>}
      {cobrancas > 0 && <li><Link href="/gestao/cobrancas"><span><b>{plural(cobrancas, "cobrança", "cobranças")}</b><small>Vencendo ou em atraso</small></span></Link></li>}
      {visiveis.map((a) => <li key={a.id}><Link href={`/pacientes/${a.id}`}><span><b className="reservado">{a.nome}</b><small>{a.motivo}</small></span></Link></li>)}
      {r.atencao.length > visiveis.length && <li><Link className="ver-mais" href="/gestao/retornos">Ver mais {r.atencao.length - visiveis.length} em Retornos</Link></li>}</ul>}
  </section>;
}
