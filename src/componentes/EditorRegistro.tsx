"use client";
import { CheckCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mudarConsulta } from "@/servidor/acoes";
import { mudarEstado } from "@/servidor/itens";
import { AcaoItem } from "./AcaoItem";
import { Area } from "./Campos";
import { ControlesGravacao, useGravacao } from "./Gravacao";
import { Janela, avisar } from "./Janela";
import { Salvamento, useSalvar } from "./useSalvar";
type V = { data: string; titulo: string; consulta_id: string | null; relatado: string; medido: string; hipotese: string; conduta: string; retomar: string };
type C = { id: string; texto: string; aberta: boolean; futura: boolean };
export function EditorRegistro({ id, inicial, versao, estado, nutri, consultas, paciente, podeGravar, retomar }: { id: string; inicial: V; versao: string; estado: string; nutri: boolean; consultas: C[]; paciente: { id: string; nome: string }; podeGravar: boolean; retomar: { quando: string; texto: string } | null }) {
  const pode = nutri && estado === "rascunho";
  const s = useSalvar("registro_clinico", id, inicial, versao, pode), v = s.valor;
  const campo = (k: keyof V) => (x: string) => s.mudar((a) => ({ ...a, [k]: x }));
  const rotas = useRouter(), gravacao = useGravacao(), [fim, setFim] = useState(false), [indo, setIndo] = useState(false), [erro, setErro] = useState("");
  const ligada = consultas.find((c) => c.id === v.consulta_id), gravando = gravacao?.dono?.id === paciente.id;
  async function finalizar() {
    setIndo(true); setErro("");
    await s.enviar();
    const r = await mudarEstado("registro_clinico", id, "revisado");
    if (r.erro) { setIndo(false); setErro(r.erro); return; }
    if (ligada?.aberta) {
      const f = new FormData(); f.set("id", ligada.id); f.set("situacao", "realizada");
      const e = await mudarConsulta({}, f);
      if (e.erro) { setIndo(false); setErro(`O registro foi revisado, mas a consulta não foi encerrada. ${e.erro}`); return; }
    }
    setFim(false); avisar(ligada?.aberta ? "Consulta finalizada." : "Registro revisado."); rotas.push(ligada ? `/pacientes/${paciente.id}?consulta=${ligada.id}` : `/pacientes/${paciente.id}/prontuario`);
  }
  return (
    <div className="editor">
      {pode && <Salvamento s={s} />}
      <div className="com-painel">
        <div className="cartela"><div className="campos largo">
          <div className="par"><label className="campo">Título<input value={v.titulo} maxLength={120} readOnly={!pode} onChange={(e) => campo("titulo")(e.target.value)} /></label>
            <label className="campo">Data<input type="date" value={v.data} readOnly={!pode} onChange={(e) => e.target.value && campo("data")(e.target.value)} /></label>
            <label className="campo">Consulta<select value={v.consulta_id ?? ""} disabled={!pode} onChange={(e) => s.mudar((a) => ({ ...a, consulta_id: e.target.value || null }))}><option value="">Sem consulta ligada</option>{consultas.map((c) => <option key={c.id} value={c.id}>{c.texto}</option>)}</select></label></div>
          <Area rotulo="O que foi dito" ajuda="Relato do paciente ou do responsável." valor={v.relatado} mudar={campo("relatado")} travado={!pode} linhas={7} max={40000} />
          <Area rotulo="O que foi medido" ajuda="Peso, exames, pressão e outros dados com método." valor={v.medido} mudar={campo("medido")} travado={!pode} />
          <Area rotulo="Hipóteses e avaliação" ajuda="Interpretação da nutricionista." valor={v.hipotese} mudar={campo("hipotese")} travado={!pode} />
          <Area rotulo="Conduta" ajuda="Meta, estratégia, restrições e combinados. Aparece ao lado do plano." valor={v.conduta} mudar={campo("conduta")} travado={!pode} />
          <Area rotulo="Retomar na próxima" ajuda="O que perguntar primeiro na próxima consulta. Se puder, com a frase da própria pessoa." valor={v.retomar} mudar={campo("retomar")} travado={!pode} linhas={2} max={4000} />
        </div></div>
        <aside className="painel" aria-label="Atendimento">
          {retomar && <><h2>Retomar</h2><p className="quebra">{retomar.texto}</p><p className="suave pequeno">Da consulta de {retomar.quando}</p></>}
          {pode && <><h2>Gravação</h2><ControlesGravacao paciente={paciente} podeGravar={podeGravar} /><p className="suave pequeno">Depois de guardada, transcreva em <Link href={`/pacientes/${paciente.id}/gravacoes`}>Gravações</Link>.</p></>}
          {nutri && (pode ? <button type="button" className="botao cheia" onClick={() => setFim(true)}><CheckCheck size={16} aria-hidden />{ligada?.aberta ? "Finalizar consulta" : "Revisar registro"}</button>
            : <AcaoItem fazer={{ que: "estado", tabela: "registro_clinico", id, estado: "rascunho" }} botao="Abrir nova versão" confirmar="Abrir e guardar a atual" />)}
        </aside>
      </div>
      {fim && <Janela titulo={ligada?.aberta ? "Finalizar consulta?" : "Marcar como revisado?"} sobre="Atendimento" icone={<CheckCheck size={20} />} fechar={() => setFim(false)}>
        <p>O registro passa a valer como revisado por você. Para mudar depois, abra uma nova versão.</p>{ligada?.futura && <p className="aviso">O horário marcado ainda não chegou. A consulta continua agendada, e você a encerra depois pela agenda.</p>}{ligada?.aberta && <p>A consulta de {ligada.texto} fica como realizada, e entra a tarefa de montar o plano.</p>}
        {gravando && <p className="aviso">A gravação ainda está aberta. Pare e guarde antes de finalizar, para não perder o áudio.</p>}{erro && <p className="aviso erro" role="alert">{erro}</p>}
        <span className="acoes pe"><button type="button" className="botao discreto" onClick={() => setFim(false)}>Voltar</button><button type="button" className="botao" disabled={indo || gravando} onClick={() => void finalizar()}>{indo ? "Um instante…" : "Revisei e confirmo"}</button></span></Janela>}
    </div>
  );
}
