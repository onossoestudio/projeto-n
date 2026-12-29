import { zap } from "@/comum";
/** Fala direto com quem cuida do app. O número vem da configuração do servidor: este código é público. */
export function Suporte() {
  const tel = (process.env.SUPORTE_WHATSAPP ?? "").replace(/\D/g, "");
  if (!/^\d{12,13}$/.test(tel)) return null;
  return <a className="suporte" href={zap(tel, "Olá! Preciso de ajuda com o Nutri App.")} target="_blank" rel="noopener noreferrer" aria-label="Suporte pelo WhatsApp"><span>Suporte</span>
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 21l1.7-5A9 9 0 1 1 8 19.4L3 21Z" /><path d="M9 8.5c-.6 3.4 3.1 7 6.5 6.5l.7-1.7-2.2-1.1-.9.9c-.9-.4-1.7-1.2-2.1-2.1l.9-.9L10.8 7.9 9 8.5Z" /></svg></a>;
}
