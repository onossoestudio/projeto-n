"use client";
import { Moon, Sun } from "lucide-react";
import { trocarTema } from "./virar";
/** Lua no claro, sol no escuro: o desenho mostra para onde o botão leva. Quem escolhe o ícone é o estilo, que já sabe o tema antes de a página ligar. */
export const BotaoTema = ({ classe }: { classe: string }) => <button type="button" className={`${classe} troca-tema`} aria-label="Trocar entre claro e escuro" title="Claro ou escuro" onClick={trocarTema}><Moon size={20} aria-hidden className="lua" /><Sun size={20} aria-hidden className="sol" /></button>;
