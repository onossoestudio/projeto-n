"use client";
import { useEffect, useRef } from "react";

const VERTICE = "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }";
/* Curvas de nível vivas: um terreno de ruído, cortado em camadas, com um fio de luz em cada borda. Só tons de cinza. */
const TINTA = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 tela, mouse; uniform float tempo, forca, ponto;
float acaso(vec2 v) { v = fract(v * vec2(123.34, 345.45)); v += dot(v, v + 34.345); return fract(v.x * v.y); }
float ruido(vec2 v) { vec2 i = floor(v), f = fract(v); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(acaso(i), acaso(i + vec2(1, 0)), f.x), mix(acaso(i + vec2(0, 1)), acaso(i + vec2(1, 1)), f.x), f.y); }
float monte(vec2 v) { return ruido(v) * .58 + ruido(v * 2.03 + 7.1) * .27 + ruido(v * 4.1 + 3.7) * .11 + ruido(v * 9.) * .04; }
float terreno(vec2 v) { vec2 d = vec2(monte(v + tempo * .5), monte(v + vec2(5.2, 1.3) - tempo * .4)); return monte(v * vec2(1.25, .8) + d * 1.5 + vec2(0., tempo * .3)); }
void main() {
  float lado = min(tela.x, tela.y); vec2 v = gl_FragCoord.xy / lado * 1.7, m = v - mouse / lado * 1.7;
  float perto = exp(-dot(m, m) * 3.5) * forca, h = terreno(v) + perto * .07, camada = h * 34., f = fract(camada), n = floor(camada) / 34.;
  float borda = 34. * ponto / lado * 3.4;
  float tom = smoothstep(.26, .74, n); tom = .05 + tom * tom * .62;
  float luz = smoothstep(1. - borda * 1.6, 1., f) * .16, sombra = (1. - smoothstep(0., .5, f)) * smoothstep(0., borda * .8, f) * .3;
  float grao = (acaso(gl_FragCoord.xy * .37) - .5) * .02;
  gl_FragColor = vec4(vec3(clamp(tom * (1. - sombra) + luz * (.35 + tom) + perto * .05 + grao, 0., 1.)), 1.);
}`;
/** A arte da entrada. Anda bem devagar, responde ao ponteiro e para com a aba escondida ou com "reduzir movimento". Sem WebGL, fica o fundo do CSS. */
export function Relevo() {
  const tela = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = tela.current!, gl = c.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" });
    if (!gl) return;
    const peca = (tipo: number, texto: string) => { const s = gl.createShader(tipo)!; gl.shaderSource(s, texto); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!; gl.attachShader(prog, peca(gl.VERTEX_SHADER, VERTICE)); gl.attachShader(prog, peca(gl.FRAGMENT_SHADER, TINTA)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n), uTela = u("tela"), uMouse = u("mouse"), uTempo = u("tempo"), uForca = u("forca"), uPonto = u("ponto");
    const escala = 1.5, calma = matchMedia("(prefers-reduced-motion: reduce)");
    let quadro = 0, antes = 0, tempo = 3, x = 0, y = 0, mx = 0, my = 0, forca = 0, alvo = 0;
    const pintar = () => { gl.uniform2f(uTela, c.width, c.height); gl.uniform2f(uMouse, mx * escala, c.height - my * escala); gl.uniform1f(uTempo, tempo); gl.uniform1f(uForca, forca); gl.uniform1f(uPonto, escala); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const andar = (agora: number) => {
      quadro = requestAnimationFrame(andar); const passo = agora - antes; if (passo < 32) return; antes = agora;
      tempo += Math.min(passo, 100) * 0.00005; mx += (x - mx) * 0.06; my += (y - my) * 0.06; forca += (alvo - forca) * 0.05; pintar();
    };
    const ligar = () => { cancelAnimationFrame(quadro); if (calma.matches || document.hidden) pintar(); else quadro = requestAnimationFrame(andar); };
    const medir = new ResizeObserver(() => { c.width = Math.max(1, Math.round(c.clientWidth * escala)); c.height = Math.max(1, Math.round(c.clientHeight * escala)); gl.viewport(0, 0, c.width, c.height); pintar(); });
    const mover = (e: PointerEvent) => { if (e.pointerType === "touch") return; const r = c.getBoundingClientRect(); x = e.clientX - r.left; y = e.clientY - r.top; if (!alvo && forca < 0.02) { mx = x; my = y; } alvo = 1; }, sair = () => { alvo = 0; };
    const cair = (e: Event) => { e.preventDefault(); cancelAnimationFrame(quadro); c.dataset.pronta = ""; };
    medir.observe(c); ligar(); c.dataset.pronta = "sim";
    window.addEventListener("pointermove", mover, { passive: true }); document.documentElement.addEventListener("pointerleave", sair); document.addEventListener("visibilitychange", ligar); calma.addEventListener("change", ligar); c.addEventListener("webglcontextlost", cair);
    return () => { cancelAnimationFrame(quadro); medir.disconnect(); window.removeEventListener("pointermove", mover); document.documentElement.removeEventListener("pointerleave", sair); document.removeEventListener("visibilitychange", ligar); calma.removeEventListener("change", ligar); c.removeEventListener("webglcontextlost", cair); };
  }, []);
  return <canvas ref={tela} aria-hidden />;
}
