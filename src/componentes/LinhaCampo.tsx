"use client";
import { PontoDeVolta, useRetomar } from "./Rascunhos";
import { Telefone } from "./Telefone";
import { useState } from "react";
import { salvarCampo } from "@/servidor/acoes";
import { Formulario } from "./Formulario";
/** Um dado do cadastro por vez: mostra, abre a edição na própria linha e salva. */
export function LinhaCampo({ id, campo, rotulo, valor, mostrar, tipo = "text", opcoes, ajuda, max, falta = "Adicionar" }: { id: string; campo: string; rotulo: string; valor: string | null; mostrar?: string; tipo?: string; opcoes?: [string, string][]; ajuda?: string; max?: number; falta?: string }) {
  const [abre, setAbre] = useState(false), lugar = `campo|${id}|${campo}`;
  useRetomar(lugar, () => setAbre(true));
  if (!abre) return <div className="linha-campo"><span className="rotulo-campo">{rotulo}</span><span className="quebra">{valor ? (mostrar ?? valor) : <span className="suave">Não informado</span>}</span><button type="button" className="texto" aria-label={`${valor ? "Editar" : falta} ${rotulo.toLowerCase()}`} onClick={() => setAbre(true)}>{valor ? "Editar" : falta}</button></div>;
  const comum = { name: "valor", defaultValue: valor ?? "", autoFocus: true, "aria-label": rotulo };
  return <div className="linha-campo aberta"><span className="rotulo-campo">{rotulo}</span><PontoDeVolta chave={lugar}><Formulario acao={salvarCampo} botao="Salvar" className="campos" aoConcluir={() => setAbre(false)}><input type="hidden" name="id" value={id} /><input type="hidden" name="campo" value={campo} />
    {opcoes ? <select {...comum}>{opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select> : tipo === "longo" ? <textarea {...comum} rows={3} maxLength={max} /> : tipo === "tel" ? <Telefone {...comum} /> : <input {...comum} type={tipo} maxLength={max} />}
    {ajuda && <small className="suave">{ajuda}</small>}<button type="button" className="texto" data-descarta onClick={() => setAbre(false)}>Cancelar</button></Formulario></PontoDeVolta></div>;
}
