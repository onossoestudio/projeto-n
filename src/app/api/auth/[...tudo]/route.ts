import { login } from "@/servidor/login";

const tratar = async (pedido: Request) => (await login()).handler(pedido);
export { tratar as GET, tratar as POST };
