/* Exégesis — utilidades de transcripción, troceado y exportación */

export const API_BASE = "https://base44.app/api/apps/6b0ad1be5ff05dca91350a1c/functions";

/* ---------- tiempo ---------- */

export function aSegundos(txt) {
  const s = String(txt || "").trim().replace(",", ".");
  if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const p = s.split(":").map((x) => parseFloat(x) || 0);
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return p[0] * 60 + p[1];
  return 0;
}

export function aMarca(seg) {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const dd = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${dd(m)}:${dd(r)}` : `${m}:${dd(r)}`;
}

/* ---------- detectar enlace ---------- */

export function idDeYoutube(entrada) {
  const s = String(entrada || "").trim();
  if (!s) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  const ps = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /\/shorts\/([a-zA-Z0-9_-]{11})/,
    /\/live\/([a-zA-Z0-9_-]{11})/,
    /\/embed\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of ps) {
    const m = s.match(p);
    if (m) return m[1];
  }
  return null;
}

/* ---------- parsear transcripciones pegadas o subidas ---------- */

// Formato del panel de YouTube: "0:05" en una línea, el texto en la siguiente.
export function parsearPegado(bruto) {
  const lineas = String(bruto || "").replace(/\r/g, "").split("\n");
  const segs = [];
  const reMarca = /^(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d{1,3})?)$/;
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i].trim();
    const m = l.match(reMarca);
    if (m && i + 1 < lineas.length) {
      const sig = lineas[i + 1].trim();
      if (sig && !reMarca.test(sig)) {
        segs.push({ t: aSegundos(m[1]), txt: sig });
        i++;
        continue;
      }
    }
  }
  if (segs.length >= 5) {
    return { segmentos: segs, origen: "youtube-copiado" };
  }
  return { segmentos: [], texto: String(bruto || "").replace(/\s+/g, " ").trim(), origen: "texto-plano" };
}

// SRT / VTT
export function parsearSubtitulo(bruto) {
  const txt = String(bruto || "").replace(/\r/g, "");
  const bloques = txt.split(/\n\s*\n/);
  const segs = [];
  const reTiempo = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}|\d{1,2}:\d{2}[.,]\d{1,3})/;
  for (const b of bloques) {
    const lineas = b.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lineas.length) continue;
    let idx = lineas.findIndex((l) => reTiempo.test(l));
    if (idx === -1) continue;
    const m = lineas[idx].match(reTiempo);
    const texto = lineas.slice(idx + 1).join(" ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!texto) continue;
    segs.push({ t: aSegundos(m[1]), d: Math.max(0, aSegundos(m[2]) - aSegundos(m[1])), txt: texto });
  }
  if (!segs.length) return parsearPegado(bruto);
  return { segmentos: segs, origen: "subtitulo" };
}

export function limpiarSegmentos(segs) {
  const out = [];
  const vistos = new Set();
  for (const s of segs) {
    const t = String(s.txt || "").replace(/\s+/g, " ").trim();
    if (!t) continue;
    const k = t + "|" + Math.round(s.t);
    if (vistos.has(k)) continue;
    vistos.add(k);
    const prev = out[out.length - 1];
    if (prev && prev.txt === t) continue;
    out.push({ t: Number(s.t) || 0, d: Number(s.d) || 0, txt: t });
  }
  return out;
}

/* ---------- texto con marcas de tiempo ---------- */

export function textoConMarcas(segs, cadaSeg = 45) {
  if (!segs || !segs.length) return "";
  const partes = [];
  let ultima = -1e9;
  for (const s of segs) {
    if (s.t - ultima >= cadaSeg) {
      partes.push(`\n[${aMarca(s.t)}]`);
      ultima = s.t;
    }
    partes.push(s.txt);
  }
  return partes.join(" ").replace(/\s+/g, " ").replace(/ \n\[/g, "\n[").trim();
}

/* ---------- troceado ---------- */

export function trocear(texto, { tam = 16000, solape = 900 } = {}) {
  const bloques = [];
  if (!texto) return bloques;
  // corta preferentemente en un salto de marca de tiempo o en un punto
  let i = 0;
  while (i < texto.length) {
    let fin = Math.min(texto.length, i + tam);
    if (fin < texto.length) {
      const ventana = texto.slice(fin - 1200, fin + 400);
      const pos = Math.max(
        ventana.lastIndexOf("\n["),
        ventana.lastIndexOf(". "),
        ventana.lastIndexOf("? "),
        ventana.lastIndexOf("! "),
      );
      if (pos > 0) fin = fin - 1200 + pos + 1;
    }
    const trozo = texto.slice(i, fin).trim();
    if (trozo.length > 200) {
      const marcas = trozo.match(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g) || [];
      const desde = marcas.length ? marcas[0].slice(1, -1) : "";
      const hasta = marcas.length ? marcas[marcas.length - 1].slice(1, -1) : "";
      bloques.push({ texto: trozo, desde, hasta });
    }
    if (fin >= texto.length) break;
    i = Math.max(i + 1, fin - solape);
  }
  return bloques;
}

/* ---------- llamadas al backend ---------- */

async function post(nombre, cuerpo, { timeout = 240000 } = {}) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(`${API_BASE}/${nombre}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: ctrl.signal,
    });
    const txt = await r.text();
    let j;
    try {
      j = JSON.parse(txt);
    } catch {
      throw new Error("Respuesta inesperada del servidor: " + txt.slice(0, 160));
    }
    if (!j.ok) throw new Error(j.error || "Error del servidor");
    return j;
  } finally {
    clearTimeout(id);
  }
}

export function pedirTranscripcion(url) {
  return post("teoTranscript", { url }, { timeout: 120000 });
}

export async function analizarBloque(cuerpo) {
  const r = await post("teoAnalisis", { accion: "map", ...cuerpo });
  const datos = r?.datos ?? r;
  return { ...datos, desde: cuerpo?.desde ?? "", hasta: cuerpo?.hasta ?? "" };
}

export function sintetizar(cuerpo) {
  return post("teoAnalisis", { accion: "reduce", ...cuerpo });
}

/* ---------- concurrencia ---------- */

export async function enParalelo(tareas, limite = 3, alTerminar) {
  const res = new Array(tareas.length);
  let siguiente = 0;
  let hechos = 0;
  async function trabajador() {
    while (true) {
      const i = siguiente++;
      if (i >= tareas.length) return;
      res[i] = await tareas[i]();
      hechos++;
      if (alTerminar) alTerminar(hechos, tareas.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, tareas.length) }, trabajador));
  return res;
}

/* ---------- exportar ---------- */

export function aMarkdown(informe, meta, bloques) {
  const L = [];
  const g = (k, d = "") => (informe?.[k] ?? d);
  L.push(`# ${meta.titulo || "Análisis teológico"}`);
  if (meta.canal) L.push(`**Canal:** ${meta.canal}`);
  if (meta.duracion) L.push(`**Duración:** ${meta.duracion}`);
  if (meta.videoId) L.push(`**Video:** https://youtu.be/${meta.videoId}`);
  L.push(`**Analizado:** ${new Date().toLocaleString("es")}`);
  L.push("");
  L.push("## Tesis central");
  L.push(g("tesis_central"));
  L.push("");
  L.push("## Resumen");
  L.push(g("resumen_ejecutivo"));
  L.push("");
  L.push(`**Postura:** ${g("postura")}`);
  L.push("");
  L.push(`**Tradición probable:** ${g("tradicion_probable")}`);
  L.push("");
  const v = g("veredicto", {});
  if (v && (v.rigor || v.claridad)) {
    L.push("## Veredicto");
    L.push(`- Rigor: ${v.rigor}/10\n- Caridad: ${v.caridad}/10\n- Claridad: ${v.claridad}/10`);
    if (v.comentario) L.push(`\n${v.comentario}`);
    L.push("");
  }
  const fal = g("falacias_destacadas", []);
  if (fal.length) {
    L.push("## Falacias detectadas");
    for (const f of fal) {
      L.push(`### ${f.tipo} ${f.timestamp ? `(${f.timestamp})` : ""} — ${f.gravedad || ""}`);
      if (f.cita) L.push(`> ${f.cita}`);
      L.push(`**Por qué:** ${f.por_que || ""}`);
      L.push(`**Cómo se responde:** ${f.refutacion || ""}`);
      L.push("");
    }
  }
  const mapa = g("mapa_argumental", []);
  if (mapa.length) {
    L.push("## Mapa argumental");
    for (const a of mapa) L.push(`- **${a.argumento}** (${a.fuerza}) — ${a.comentario}`);
    L.push("");
  }
  const eg = g("escritura_global", {});
  if (eg && (eg.patrones || (eg.pasajes || []).length)) {
    L.push("## Uso de la Escritura");
    if ((eg.pasajes || []).length) L.push(`**Pasajes:** ${eg.pasajes.join(", ")}`);
    if (eg.patrones) L.push(`\n**Patrones:** ${eg.patrones}`);
    if (eg.eisegesis) L.push(`\n**Eiségesis:** ${eg.eisegesis}`);
    L.push("");
  }
  for (const [k, t] of [["fortalezas", "Fortalezas"], ["debilidades", "Debilidades"], ["preguntas_al_expositor", "Preguntas al expositor"], ["como_responder", "Cómo responder"]]) {
    const arr = g(k, []);
    if (arr.length) {
      L.push(`## ${t}`);
      for (const x of arr) L.push(`- ${x}`);
      L.push("");
    }
  }
  const tl = g("linea_de_tiempo", []);
  if (tl.length) {
    L.push("## Línea de tiempo");
    for (const x of tl) L.push(`- **${x.desde}** ${x.titulo} — ${x.nota}`);
    L.push("");
  }
  if (bloques?.length) {
    L.push("## Análisis por tramos");
    for (const b of bloques) {
      if (!b) continue;
      L.push(`### ${b.desde || "?"} – ${b.hasta || "?"}`);
      if (b.resumen) L.push(b.resumen);
      if (b.tono) L.push(`\n*Tono:* ${b.tono}`);
      for (const a of b.argumentos || []) L.push(`- Argumento: ${a.tesis} (${a.solidez})`);
      for (const f of b.falacias || []) L.push(`- Falacia: ${f.tipo} — "${f.cita}"`);
      L.push("");
    }
  }
  L.push("---");
  L.push("_Generado con Exégesis. El análisis es una ayuda de estudio, no un veredicto doctrinal._");
  return L.join("\n");
}
