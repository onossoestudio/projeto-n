"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
/** Campo de senha com botão para conferir o que foi digitado. */
export function Senha({ rotulo = "Senha", nova, foco, ajuda }: { rotulo?: string; nova?: boolean; foco?: boolean; ajuda?: string }) {
  const [ver, setVer] = useState(false);
  return <div className="campo"><label htmlFor="senha">{rotulo}</label>
    <span className="com-icone"><input id="senha" name="senha" type={ver ? "text" : "password"} autoComplete={nova ? "new-password" : "current-password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} minLength={nova ? 12 : undefined} maxLength={128} required autoFocus={foco} aria-describedby={ajuda ? "senha-ajuda" : undefined} />
      <button type="button" className="icone" aria-label={ver ? "Esconder senha" : "Mostrar senha"} onClick={() => setVer(!ver)}>{ver ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}</button></span>
    {ajuda && <small id="senha-ajuda">{ajuda}</small>}</div>;
}
