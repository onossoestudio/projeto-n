import { Rascunhos } from "@/componentes/Rascunhos";
import { chaveDoRascunho } from "@/nucleo/segredo";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { AberturaDoDia } from "@/componentes/Abertura";
import { Busca } from "@/componentes/Busca";
import { Dicas } from "@/componentes/Dicas";
import { Gravacao } from "@/componentes/Gravacao";
import { Avisos } from "@/componentes/Janela";
import { Topo } from "@/componentes/Menu";
import { Suporte } from "@/componentes/Suporte";
import { Orbe } from "@/componentes/Orbe";
import { abreHoje } from "@/nucleo/abertura";
import type { Fonte } from "@/nucleo/identidade";
import { permite } from "@/nucleo/equipe";
import { acesso, dados } from "@/servidor/contexto";
import { nomeDoMotor } from "@/servidor/ia";
import { transcricaoLigada } from "@/servidor/transcricao";
import { pendenciasDe } from "@/servidor/pendencias";

/** A transcrição e o resumo depois da chamada seguem mesmo se a nutricionista mudar de tela. */
export const maxDuration = 300;
export default async function Consultorio({ children }: { children: ReactNode }) {
  const a = await acesso(), biscoitos = await cookies(), { pendencias, marca, motor } = await dados(async (tx, q) => ({ motor: permite(q, "assistente") ? await nomeDoMotor(tx) : null, pendencias: await pendenciasDe(tx, q), marca: (await tx.query<{ fonte: Fonte; logo: string | null }>("select fonte, logo_id logo from app.consultorio")).rows[0]! }));
  const cofre = chaveDoRascunho(process.env.BETTER_AUTH_SECRET ?? "", `equipe:${a.usuarioId}:${a.consultorioId}`);
  return (
    <Gravacao {...cofre}>
      <div className="casca" data-fonte={marca.fonte}>
        <Topo funcao={a.funcao} restricoes={a.restricoes} liberacoes={a.liberacoes} consultorio={a.consultorio} logo={marca.logo} nome={a.nome} pendencias={pendencias} vistos={biscoitos.get("sino")?.value} />
        <Rascunhos {...cofre} />
        <main className="pagina">{children}</main>
        <Dicas />
      </div>
      {permite(a, "assistente") && <Orbe nutri={a.funcao === "nutricionista"} cadastra={permite(a, "cadastro")} anexa={permite(a, "prontuario")} motor={motor} voz={!!transcricaoLigada()} />}
      <Busca funcao={a.funcao} restricoes={a.restricoes} liberacoes={a.liberacoes} />
      <Suporte />
      <Avisos />
      <AberturaDoDia vence={abreHoje(new Date(), biscoitos.get("abertura")?.value)} funcao={a.funcao} liberacoes={a.liberacoes} consultorio={a.consultorio} logo={marca.logo} fonte={marca.fonte} />
    </Gravacao>
  );
}
