"use client";
import { diaLongo, hora } from "@/comum";
import { Chamada } from "@/componentes/Chamada";
import { Assinatura, ComCodigo } from "@/componentes/ComCodigo";
import { abrirLink, type ChamadaAberta } from "@/servidor/acoes-publicas";
const abrir = (c: string) => abrirLink<ChamadaAberta>(c, "chamada");
export default function P() {
  return <ComCodigo abrir={abrir}>{(d, codigo) => <><div><h1>Consulta por vídeo</h1><p className="suave">{d.inicio && `${diaLongo(new Date(d.inicio))}, às ${hora(new Date(d.inicio))}`}</p><Assinatura d={d} /></div>
    {d.aberta ? <Chamada codigo={codigo} /> : <p className="aviso">A chamada abre 30 minutos antes do horário marcado. Volte por este mesmo link.</p>}</>}</ComCodigo>;
}
