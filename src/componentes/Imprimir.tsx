"use client";
import { Printer } from "lucide-react";
export const Imprimir = () => <button type="button" className="icone borda" aria-label="Imprimir" title="Imprimir" onClick={() => window.print()}><Printer size={17} aria-hidden /></button>;
