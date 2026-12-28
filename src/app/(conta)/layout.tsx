import type { ReactNode } from "react";
export default function Conta({ children }: { children: ReactNode }) {
  return <div className="conta"><main>{children}</main></div>;
}
