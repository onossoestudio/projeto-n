"use client";
import { useEffect } from "react";
import { lerAvisos } from "@/servidor/acoes-paciente";
/** Marca como lido depois que a lista apareceu. */
export function LerAvisos() { useEffect(() => { void lerAvisos(); }, []); return null; }
