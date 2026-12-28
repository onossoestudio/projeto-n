"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { arquivarItem, criarItem, mudarEstado, type Salvo } from "@/servidor/itens";

/** Botão de ação sobre um item, com segundo toque quando pedido. */
export function AcaoItem({ fazer, botao, confirmar, voltarPara, tipo = "discreto", antes }: {
  fazer: { que: "arquivar" | "reativar"; tabela: string; id: string } | { que: "estado"; tabela: string; id: string; estado: string } | { que: "criar"; tabela: string; paciente: string | null; campos: unknown; ir?: string };
  botao: string; confirmar?: string; voltarPara?: string; tipo?: "principal" | "discreto"; antes?: () => Promise<void> | void;
}) {
  const [pedindo, setPedindo] = useState(false), [erro, setErro] = useState(""), [indo, ir] = useTransition();
  const rotas = useRouter();
  const executar = () => ir(async () => {
    await antes?.();
    const r: Salvo = fazer.que === "estado" ? await mudarEstado(fazer.tabela, fazer.id, fazer.estado)
      : fazer.que === "criar" ? await criarItem(fazer.tabela, fazer.paciente, fazer.campos) : await arquivarItem(fazer.tabela, fazer.id, fazer.que === "arquivar");
    setPedindo(false); setErro(r.erro ?? "");
    if (r.erro) return;
    if (fazer.que === "criar" && fazer.ir) rotas.push(`${fazer.ir}/${r.id}`); else if (voltarPara) rotas.push(voltarPara); else rotas.refresh();
  });
  return (
    <span className="acoes">
      {confirmar && pedindo ? <><button type="button" className={`botao ${tipo}`} disabled={indo} onClick={executar}>{confirmar}</button><button type="button" className="botao discreto" onClick={() => setPedindo(false)}>Voltar</button></>
        : <button type="button" className={`botao ${tipo}`} disabled={indo} onClick={confirmar ? () => setPedindo(true) : executar}>{indo ? "Um instante…" : botao}</button>}
      {erro && <span className="aviso erro" role="alert">{erro}</span>}
    </span>
  );
}
