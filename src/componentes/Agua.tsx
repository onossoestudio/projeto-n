"use client";
import { useEffect, useRef } from "react";

const VERTICE = "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }";
/* Água rasa com sol: a luz passa pela superfície e desenha uma malha mole no fundo, que respira. Só tons de cinza. */
const TINTA = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 tela, mouse; uniform float tempo, forca;
float acaso(vec2 v) { v = fract(v * vec2(123.34, 345.45)); v += dot(v, v + 34.345); return fract(v.x * v.y); }
vec2 ponto(vec2 i) { float a = acaso(i) * 6.283, b = acaso(i + 17.3); return .5 + .36 * vec2(sin(tempo * (.5 + b * .5) + a), cos(tempo * (.4 + a * .08) + b * 6.283)); }
/* Distância até a linha onde duas ondas se encontram: é ali que a luz se junta. */
float malha(vec2 v) {
  vec2 i = floor(v), f = fract(v); float m = 8., s = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + ponto(i + g) - f; float q = dot(r, r); if (q < m) { s = m; m = q; } else if (q < s) s = q; }
  return sqrt(s) - sqrt(m);
}
void main() {
  vec2 u = gl_FragCoord.xy / tela; float lado = min(tela.x, tela.y); vec2 v = gl_FragCoord.xy / lado * 2.3, m = v - mouse / lado * 2.3; float r = length(m);
  v += m / max(r, .05) * sin(r * 11. - tempo * 9.) * exp(-r * 2.4) * .05 * forca;
  v += .24 * vec2(sin(v.y * 1.7 + tempo * .5), cos(v.x * 1.5 - tempo * .4)); v += .1 * vec2(sin(v.y * 4.1 - tempo * .7), cos(v.x * 3.7 + tempo * .6)); v += .035 * vec2(sin(v.y * 9.3 + tempo), cos(v.x * 8.7 - tempo * .9));
  float a = exp(-malha(v) * 5.), b = exp(-malha(v * 1.37 + vec2(9., 4.) + a * .06) * 4.6), c = a * .4 + b * .3 + a * a * b * .7;
  float sol = smoothstep(1.4, .1, length(u - vec2(.72, .92)));
  gl_FragColor = vec4(vec3(clamp(.07 + sol * .17 + c * .27 * (.3 + sol) + (acaso(gl_FragCoord.xy * .37) - .5) * .016, 0., 1.)), 1.);
}`;
/** A arte da entrada. Anda bem devagar, responde ao ponteiro e para com a aba escondida ou com "reduzir movimento". Sem WebGL, fica o fundo do CSS. */
export function Agua() {
  const tela = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = tela.current!, gl = c.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" });
    if (!gl) return;
    const peca = (tipo: number, texto: string) => { const s = gl.createShader(tipo)!; gl.shaderSource(s, texto); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!; gl.attachShader(prog, peca(gl.VERTEX_SHADER, VERTICE)); gl.attachShader(prog, peca(gl.FRAGMENT_SHADER, TINTA)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n), uTela = u("tela"), uMouse = u("mouse"), uTempo = u("tempo"), uForca = u("forca");
    const escala = 1.5, calma = matchMedia("(prefers-reduced-motion: reduce)");
    let quadro = 0, antes = 0, tempo = 3, x = 0, y = 0, mx = 0, my = 0, forca = 0, alvo = 0;
    const pintar = () => { gl.uniform2f(uTela, c.width, c.height); gl.uniform2f(uMouse, mx * escala, c.height - my * escala); gl.uniform1f(uTempo, tempo); gl.uniform1f(uForca, forca); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const andar = (agora: number) => {
      quadro = requestAnimationFrame(andar); const passo = agora - antes; if (passo < 32) return; antes = agora;
      tempo += Math.min(passo, 100) * 0.00035; mx += (x - mx) * 0.06; my += (y - my) * 0.06; forca += (alvo - forca) * 0.05; pintar();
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
