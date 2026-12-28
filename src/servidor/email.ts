import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Ponto único do e-mail. Com chave, sai pelo Resend. Sem chave, vira arquivo no computador. */
export const emailLigado = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_REMETENTE);
const seguro = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** O endereço do link aparece por inteiro, para a pessoa conferir antes de tocar. */
export function corpoHtml(texto: string) {
  const partes = texto.split("\n").filter((l) => l.trim()).map((l) => /^https?:\/\/\S+$/.test(l.trim())
    ? `<p style="margin:0 0 16px"><a href="${seguro(l.trim())}" style="color:#0a0a0a;word-break:break-all">${seguro(l.trim())}</a></p>` : `<p style="margin:0 0 16px">${seguro(l)}</p>`);
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:32px 20px;background:#ffffff;color:#0a0a0a;font:16px/1.5 -apple-system,Segoe UI,Helvetica,sans-serif"><div style="max-width:480px;margin:0 auto">${partes.join("")}</div></body></html>`;
}
export async function enviarEmail(para: string, assunto: string, texto: string, nome?: string): Promise<string | null> {
  if (emailLigado()) {
    // Nome vindo de fora não pode abrir outro cabeçalho nem trocar o endereço.
    const quem = nome?.replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 60), de = process.env.EMAIL_REMETENTE!;
    const r = await fetch("https://api.resend.com/emails", { method: "POST", signal: AbortSignal.timeout(15_000), cache: "no-store",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: quem ? `${quem} <${de}>` : de, to: [para], subject: assunto.replace(/[\r\n]+/g, " ").slice(0, 150), text: texto, html: corpoHtml(texto) }) });
    if (!r.ok) { console.error("falha no e-mail", r.status); throw new Error("email_falhou"); }
    return String(((await r.json().catch(() => null)) as { id?: string } | null)?.id ?? "") || null;
  }
  if (process.env.VERCEL) throw new Error("Provedor de e-mail não configurado");
  const pasta = join(process.cwd(), ".dados/caixa-de-entrada");
  await mkdir(pasta, { recursive: true, mode: 0o700 });
  await writeFile(join(pasta, `${Date.now()}-${Math.random().toString(36).slice(2, 6)}.txt`), `Para: ${para}\nAssunto: ${assunto}\n\n${texto}\n`, { mode: 0o600 });
  return null;
}
