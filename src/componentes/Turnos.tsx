"use client";
import { Copy } from "lucide-react";
import type { MouseEvent } from "react";
import type { Turno } from "@/nucleo/agenda";
import { porValor } from "./campos-guardados";
import { avisar } from "./Janela";
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"], UTEIS = [1, 2, 3, 4, 5], CAMPOS = ["de-#-1", "ate-#-1", "de-#-2", "ate-#-2"];
/** Horários de atendimento da semana. Um dia útil pode ser copiado para os outros; sábado e domingo ficam como estão. */
export function Turnos({ horarios }: { horarios: Turno[] }) {
  const t = (dia: number, n: number) => horarios.filter((h) => h.dia === dia)[n - 1];
  function copiar(e: MouseEvent<HTMLButtonElement>, dia: number) {
    const f = e.currentTarget.form!, campo = (c: string, d: number) => f.elements.namedItem(c.replace("#", String(d))) as HTMLInputElement, nome = DIAS[dia]!.toLowerCase();
    if (CAMPOS.every((c) => !campo(c, dia).value)) return avisar(`Preencha o horário de ${nome} antes de copiar.`);
    for (const d of UTEIS) if (d !== dia) for (const c of CAMPOS) porValor(campo(c, d), campo(c, dia).value);
    avisar(`Horário de ${nome} copiado para segunda a sexta. Toque em Salvar página para valer.`);
  }
  return <><p className="suave">Preencha um dia e use o botão de copiar para repetir de segunda a sexta. Sábado e domingo não mudam.</p>
    <div className="rolagem"><table className="turnos"><thead><tr><th>Dia</th><th>De</th><th>Até</th><th>De</th><th>Até</th><th><span className="armadilha">Copiar</span></th></tr></thead><tbody>{[...UTEIS, 6, 0].map((d) => <tr key={d}><td>{DIAS[d]}</td>{[1, 2].flatMap((n) => [<td key={`d${n}`}><input type="time" name={`de-${d}-${n}`} defaultValue={t(d, n)?.de} aria-label={`${DIAS[d]}, início ${n}`} /></td>, <td key={`a${n}`}><input type="time" name={`ate-${d}-${n}`} defaultValue={t(d, n)?.ate} aria-label={`${DIAS[d]}, fim ${n}`} /></td>])}
      <td>{UTEIS.includes(d) && <button type="button" className="icone" title="Copiar para segunda a sexta" aria-label={`Copiar horário de ${DIAS[d]!.toLowerCase()} para segunda a sexta`} onClick={(e) => copiar(e, d)}><Copy size={16} aria-hidden /></button>}</td></tr>)}</tbody></table></div></>;
}
