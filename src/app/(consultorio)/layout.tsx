import type { ReactNode } from "react";
import { Andamento } from "@/componentes/Andamento";
import { Gravacao } from "@/componentes/Gravacao";
import { Avisos } from "@/componentes/Janela";
import { Topo } from "@/componentes/Menu";
import { Orbe } from "@/componentes/Orbe";
import { acesso, dados } from "@/servidor/contexto";
import { iaLigada } from "@/servidor/ia";
import { pendenciasDe } from "@/servidor/pendencias";

export default async function Consultorio({ children }: { children: ReactNode }) {
  const a = await acesso(), pendencias = await dados(pendenciasDe);
  return (
    <Gravacao>
      <div className="casca">
        <Topo funcao={a.funcao} consultorio={a.consultorio} nome={a.nome} pendencias={pendencias} />
        <main className="pagina">{children}</main>
      </div>
      {a.funcao === "nutricionista" && <Orbe motor={iaLigada()} />}
      <Andamento />
      <Avisos />
    </Gravacao>
  );
}
