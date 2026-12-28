import Link from "next/link";
export default function NaoEncontrada() {
  return <div className="conta"><main><h1>Página não encontrada</h1><p className="suave">O endereço mudou ou você não tem acesso a este conteúdo.</p><p><Link href="/">Ir para o início</Link></p></main></div>;
}
