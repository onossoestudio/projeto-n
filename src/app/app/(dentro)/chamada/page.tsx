import { Video } from "lucide-react";
import Link from "next/link";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { ConsultaMarcada, marcadas, type ConsultaDoPaciente } from "@/componentes/paciente/Consulta";
import { doPaciente } from "@/servidor/paciente";
export const metadata = { title: "Videochamada" };
export default async function P() {
  const l = marcadas(await doPaciente(async (tx) => (await tx.query<ConsultaDoPaciente>("select * from app.pac_consultas()")).rows)).filter((c) => c.modalidade === "online");
  return <><Cabeca titulo="Videochamada" voltar={["/app/comunicacao", "Voltar para a comunicação"]} />{l.map((c) => <ConsultaMarcada key={c.id} c={c} />)}
    {l.length ? <p className="suave pequeno">Use um lugar silencioso e uma boa conexão. O navegador vai pedir acesso à câmera e ao microfone.</p> : <section className="cartela"><Vazia icone={<Video size={24} />} titulo="Nenhuma consulta online marcada" acoes={<Link className="botao" href="/app/consultas">Ver consultas</Link>}>Quando houver uma, você entra na chamada por aqui.</Vazia></section>}</>;
}
