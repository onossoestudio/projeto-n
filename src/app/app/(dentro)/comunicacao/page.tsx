import { Aba } from "@/componentes/paciente/Aba";
import { inicio } from "@/servidor/paciente";
export const metadata = { title: "Comunicação" };
export default async function P() {
  const i = await inicio();
  return <><header className="pac-ola"><h1>Comunicação</h1><p className="suave">Seu contato com {i.profissional}.</p></header><Aba onde="comunicacao" conta={{ "/app/conversa": Number(i.recados), "/app/monitoramento": Number(i.pendentes) }} />
    <p className="suave pequeno">{i.profissional}, {i.registro}{i.contato && `. Contato: ${i.contato}`}</p></>;
}
