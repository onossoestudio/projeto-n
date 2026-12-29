"use client";
import { useEffect, useState, type FormEvent } from "react";
import { encode } from "uqr";
import { Enviar } from "@/componentes/Enviar";
import { conta, explicar } from "@/componentes/cliente-login";

function QR({ texto }: { texto: string }) {
  const { data, size } = encode(texto, { border: 2 });
  const d = data.flatMap((l, y) => l.map((v, x) => (v ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return <div className="qr"><svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Código QR para o aplicativo autenticador" shapeRendering="crispEdges"><path d={d} fill="#000" /></svg></div>;
}

const seguir = () => window.location.assign(sessionStorage.getItem("convite") ? "/convite" : "/");
/** Conta de teste dispensada do código: volta ao convite, que só esta aba conhece. */
export function Seguir() {
  useEffect(seguir, []);
  return <p className="suave">Abrindo…</p>;
}

export function Proteger() {
  const [dados, setDados] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);
  const [feito, setFeito] = useState(false);
  const [erro, setErro] = useState("");
  async function comSenha(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErro("");
    const r = await conta.twoFactor.enable({ password: String(new FormData(e.currentTarget).get("senha")) });
    if (r.error) setErro(explicar(r.error)); else setDados(r.data as { totpURI: string; backupCodes: string[] });
  }
  async function comCodigo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErro("");
    const r = await conta.twoFactor.verifyTotp({ code: String(new FormData(e.currentTarget).get("codigo")) });
    if (r.error) setErro(explicar(r.error)); else setFeito(true);
  }
  const aviso = erro && <p className="aviso erro" role="alert">{erro}</p>;
  if (feito && dados)
    return (
      <>
        <div><h1>Guarde os códigos de reserva</h1><p className="suave">Eles abrem sua conta se você perder o celular. Não aparecem de novo.</p></div>
        <ul className="codigos">{dados.backupCodes.map((c) => <li key={c}>{c}</li>)}</ul>
        <button className="botao" onClick={seguir}>Já guardei</button>
      </>
    );
  if (dados)
    return (
      <>
        <div><h1>Leia o código no celular</h1><p className="suave">Use um aplicativo autenticador, como o Senhas do iPhone ou o Google Authenticator.</p></div>
        <QR texto={dados.totpURI} />
        <details><summary>Não consigo ler o código</summary><p className="segredo">Digite esta chave no aplicativo: {new URL(dados.totpURI).searchParams.get("secret")}</p></details>
        <form method="post" onSubmit={comCodigo}>
          <label className="campo">Código de 6 números<input name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus /></label>
          {aviso}<Enviar>Confirmar</Enviar>
        </form>
      </>
    );
  return (
    <>
      <div><h1>Proteja sua conta</h1><p className="suave">Aqui ficam dados de saúde. Por isso, toda conta usa um código do celular além da senha.</p></div>
      <form method="post" onSubmit={comSenha}>
        <label className="campo">Confirme sua senha<input name="senha" type="password" autoComplete="current-password" required autoFocus /></label>
        {aviso}<Enviar>Continuar</Enviar>
      </form>
    </>
  );
}
