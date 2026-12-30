"use client";
import { ArrowRight, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { abrirSistema } from "@/componentes/Abertura";
import { Enviar } from "@/componentes/Enviar";
import { Senha } from "@/componentes/Senha";
import { conta, explicar } from "@/componentes/cliente-login";
import { abertura } from "@/servidor/acoes";
import { aberturaDoPaciente } from "@/servidor/acoes-paciente";

/** Depois de entrar, volta ao convite que trouxe a pessoa até aqui. */
const seguirPara = (destino?: string) => window.location.assign(destino ?? (sessionStorage.getItem("convite") ? "/convite" : "/"));

export function Entrar({ confirmado, destino, criar = "/criar-conta" }: { confirmado: boolean; destino?: string; criar?: string }) {
  const router = useRouter();
  /** Quem trabalha em um consultório e o paciente passam pela abertura. Convite e qualquer falha seguem direto. */
  async function seguir() {
    const app = destino === "/app", d = app ? await aberturaDoPaciente().catch(() => null) : destino || sessionStorage.getItem("convite") ? null : await abertura().catch(() => null);
    if (!d) return seguirPara(destino);
    await abrirSistema(d); router.replace(app ? "/app" : "/");
  }
  const [etapa, setEtapa] = useState<"senha" | "codigo" | "reserva">("senha");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErro(""); setEnviando(true);
    if (etapa === "senha") {
      const r = await conta.signIn.email({ email: String(f.get("email")), password: String(f.get("senha")) });
      if (r.error) setErro(explicar(r.error));
      else if ((r.data as { twoFactorRedirect?: boolean }).twoFactorRedirect) setEtapa("codigo");
      else return seguir();
    } else {
      const code = String(f.get("codigo")).trim();
      const r = etapa === "codigo" ? await conta.twoFactor.verifyTotp({ code }) : await conta.twoFactor.verifyBackupCode({ code });
      if (!r.error) return seguir();
      setErro(explicar(r.error));
    }
    setEnviando(false);
  }

  return (
    <>
      <div>
        <h1>{etapa === "senha" ? <>Entre na sua <span>conta</span></> : "Confirme que é você"}</h1>
        {etapa === "senha" && <p className="suave">{destino === "/app" ? "Seu plano e seu diário esperam por você." : "Seu consultório está pronto para o dia."}</p>}
        {etapa === "codigo" && <p className="suave">Digite o código de 6 números do seu aplicativo autenticador.</p>}
        {etapa === "reserva" && <p className="suave">Digite um dos códigos de reserva. Cada um funciona uma vez.</p>}
      </div>
      {confirmado && etapa === "senha" && <p className="aviso" role="status">E-mail confirmado. Entre para continuar.</p>}
      <form method="post" onSubmit={enviar} key={etapa}>
        {etapa === "senha" ? (
          <>
            <label className="campo">E-mail<span className="com-icone"><input name="email" type="email" autoComplete="username" placeholder="nome@exemplo.com" required autoFocus /><Mail size={16} aria-hidden /></span></label>
            <Senha />
            <p className="entrada-lado"><Link href="/recuperar-senha">Esqueci a senha</Link></p>
          </>
        ) : etapa === "codigo" ? (
          <label className="campo">Código<input name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus /></label>
        ) : (
          <label className="campo">Código de reserva<input name="codigo" autoComplete="off" required autoFocus /></label>
        )}
        {erro && <p className="aviso erro" role="alert">{erro}</p>}
        <Enviar ocupado={enviando}>{enviando ? "Entrando…" : <>Entrar<ArrowRight size={16} aria-hidden /></>}</Enviar>
      </form>
      {etapa === "senha" ? (
        <p className="suave entrada-pe">Ainda não tem conta? <Link href={criar}>Criar conta</Link></p>
      ) : (
        <button className="botao discreto" onClick={() => { setErro(""); setEtapa(etapa === "codigo" ? "reserva" : "codigo"); }}>
          {etapa === "codigo" ? "Usar código de reserva" : "Usar o aplicativo"}
        </button>
      )}
    </>
  );
}
