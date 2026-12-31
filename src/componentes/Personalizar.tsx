"use client";
import { pareceTelefone } from "@/nucleo/telefone";
import { arrumarTelefone } from "./Telefone";
import { useState } from "react";
import { FONTES, type Fonte } from "@/nucleo/identidade";
import { salvarMarca } from "@/servidor/acoes-conexoes";
import { EnviarMarca } from "./EnviarMarca";
import { Formulario } from "./Formulario";
type M = { nome: string; registro: string; nome_profissional: string; contato: string; endereco: string; rodape: string; logo: string | null; fonte: Fonte; assinatura: string | null; paisagem: boolean; quebrar: boolean; marcaDagua: boolean };
/** Opções à esquerda, folha de exemplo ao vivo à direita. O PDF é montado no servidor com os mesmos dados. */
export function Personalizar({ inicial }: { inicial: M }) {
  const [m, setM] = useState(inicial), por = (x: Partial<M>) => setM((a) => ({ ...a, ...x }));
  const texto = (k: "nome_profissional" | "contato" | "endereco" | "rodape", rotulo: string, max: number) => <label className="campo">{rotulo}<input name={k} maxLength={max} value={m[k]} onChange={(e) => por({ [k]: k === "contato" && pareceTelefone(e.target.value) ? arrumarTelefone(e.target, (e.nativeEvent as InputEvent).inputType) : e.target.value })} /></label>;
  const marca = (k: "paisagem" | "quebrar" | "marcaDagua", rotulo: string) => <label className="marcar"><input type="checkbox" name={k} checked={m[k]} onChange={(e) => por({ [k]: e.target.checked })} />{rotulo}</label>;
  return <div className="metades"><section className="cartela"><h2>No app e nos documentos</h2><Formulario acao={salvarMarca} botao="Salvar marca" className="campos">
      <EnviarMarca nome="logo" rotulo="Logo" inicial={inicial.logo} aoMudar={(logo) => por({ logo })} /><p className="suave pequeno">Sem logo, aparece o nome do consultório. Prefira fundo transparente e desenho escuro: no modo escuro ela fica sobre uma placa branca.</p>
      <fieldset className="tipografias"><legend>Tipografia do app</legend>{FONTES.map((f) => <label key={f.id} data-amostra={f.id}><input type="radio" name="fonte" value={f.id} checked={m.fonte === f.id} onChange={() => por({ fonte: f.id })} /><span><b>{f.nome}</b><span>Plano alimentar da semana</span><small>{f.nota}</small></span></label>)}</fieldset>
      <h3 className="secao">Só nos documentos</h3>
      {texto("nome_profissional", "Seu nome profissional", 120)}<div className="par">{texto("contato", "Contato", 300)}{texto("endereco", "Endereço", 300)}</div>{texto("rodape", "Frase do rodapé", 300)}
      <EnviarMarca nome="assinatura" rotulo="Imagem da assinatura" inicial={inicial.assinatura} aoMudar={(assinatura) => por({ assinatura })} /><p className="suave pequeno">A imagem não substitui a assinatura digital com certificado.</p>
      <h3 className="secao">Folha</h3>{marca("paisagem", "Folha deitada")}{marca("quebrar", "Cada refeição em uma página")}{marca("marcaDagua", "Nome do consultório como marca d'água")}</Formulario></section>
    <div className="previas"><div className="previa-topo" data-amostra={m.fonte} aria-label="Prévia do app"><span className="marca">{m.logo ? <img src={`/api/arquivos/${m.logo}`} alt="Logo" /> : m.nome}</span><strong>Boa tarde</strong><span>Três consultas hoje. A próxima começa às 14:30.</span></div><div className="mesa-folha"><div className={m.paisagem ? "folha-previa deitada" : "folha-previa"} aria-label="Prévia da folha">{m.marcaDagua && <span className="agua" aria-hidden>{m.nome}</span>}
      <header>{m.logo ? <img src={`/api/arquivos/${m.logo}`} alt="Logo" /> : <b>{m.nome}</b>}<span>{m.nome_profissional || m.nome}<br />{m.registro}</span></header>
      <b>Plano alimentar</b><span>Maria Exemplo</span><div><b>Café da manhã, 07:30</b><p>Pão integral, 2 fatias</p><p>Ovo mexido, 2 unidades</p><p>Mamão, 1 fatia</p></div>{m.quebrar ? <p>As outras refeições vão para as próximas páginas.</p> : <div><b>Almoço, 12:30</b><p>Arroz integral, 4 colheres de sopa</p><p>Feijão, 1 concha</p><p>Frango grelhado, 1 filé</p></div>}
      <footer>{m.assinatura && <img src={`/api/arquivos/${m.assinatura}`} alt="Assinatura" />}{[m.contato, m.endereco].filter(Boolean).join(". ")}{m.rodape && <p>{m.rodape}</p>}</footer></div><p className="suave pequeno">Prévia aproximada. O PDF sai com estes dados.</p></div></div></div>;
}
