import {
  idDeYoutube, parsearPegado, parsearSubtitulo, limpiarSegmentos, textoConMarcas,
  trocear, pedirTranscripcion, analizarBloque, sintetizar, enParalelo,
  aMarca, aSegundos, aMarkdown,
} from "./lib.js";

/* ============================ estado ============================ */

const LS_MOTOR = "exegesis.motor";
const LS_HIST = "exegesis.historial";

const estado = {
  tab: "enlace",
  archivo: null,
  motor: cargarMotor(),
  corriendo: false,
  cancelar: false,
  meta: {},
  informe: null,
  bloques: [],
};

function cargarMotor() {
  try {
    const m = JSON.parse(localStorage.getItem(LS_MOTOR) || "null");
    if (m && m.tipo) return m;
  } catch { /* ignora */ }
  return { tipo: "base44", proveedor: "groq", clave: "", modelo: "" };
}

/* ============================ utilidades DOM ============================ */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function duracion(seg) {
  if (!seg) return "";
  const h = Math.floor(seg / 3600);
  const m = Math.round((seg % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

function enlaceTS(ts) {
  if (!ts) return "";
  const seg = aSegundos(ts);
  const id = estado.meta?.videoId;
  if (id && seg >= 0) {
    return `<a class="ts" href="https://youtu.be/${esc(id)}?t=${Math.round(seg)}" target="_blank" rel="noopener">${esc(ts)}</a>`;
  }
  return `<span class="ts">${esc(ts)}</span>`;
}

/* ============================ pestañas ============================ */

$$(".tab").forEach((t) => {
  t.addEventListener("click", () => {
    $$(".tab").forEach((x) => x.classList.toggle("activo", x === t));
    estado.tab = t.dataset.tab;
    $$(".tab-panel").forEach((p) => p.classList.toggle("oculto", p.dataset.panel !== estado.tab));
  });
});

/* ============================ archivo ============================ */

const drop = $("#drop");
const inputArchivo = $("#input-archivo");

drop.addEventListener("click", () => inputArchivo.click());
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("sobre"); });
drop.addEventListener("dragleave", () => drop.classList.remove("sobre"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("sobre");
  const f = e.dataTransfer?.files?.[0];
  if (f) tomarArchivo(f);
});
inputArchivo.addEventListener("change", () => {
  const f = inputArchivo.files?.[0];
  if (f) tomarArchivo(f);
});

function tomarArchivo(f) {
  if (f.size > 12 * 1024 * 1024) {
    $("#drop-nombre").textContent = "El archivo es demasiado grande (máximo 12 MB).";
    return;
  }
  estado.archivo = f;
  $("#drop-nombre").textContent = `${f.name} · ${(f.size / 1024).toFixed(0)} KB`;
}

/* ============================ modales ============================ */

function abrirModal(id) { $("#" + id)?.classList.remove("oculto"); }
function cerrarModal(id) { $("#" + id)?.classList.add("oculto"); }

$$("[data-cerrar]").forEach((b) => b.addEventListener("click", () => cerrarModal(b.dataset.cerrar)));
$$(".modal").forEach((m) => m.addEventListener("click", (e) => { if (e.target === m) m.classList.add("oculto"); }));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".modal").forEach((m) => m.classList.add("oculto")); });

/* motor */

$("#btn-motor").addEventListener("click", () => {
  const m = estado.motor;
  $$('input[name="motor"]').forEach((r) => (r.checked = r.value === m.tipo));
  $("#sel-proveedor").value = m.proveedor || "groq";
  $("#input-clave").value = m.clave || "";
  $("#input-modelo").value = m.modelo || "";
  $("#motor-propio").classList.toggle("oculto", m.tipo !== "propio");
  actualizarPistaClave();
  abrirModal("modal-motor");
});

$$('input[name="motor"]').forEach((r) => {
  r.addEventListener("change", () => {
    $("#motor-propio").classList.toggle("oculto", r.value !== "propio");
  });
});

const PISTAS = {
  groq: 'Saca una clave gratis en <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a>. Empieza con <code>gsk_</code>.',
  gemini: 'Saca una clave gratis en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>. Las nuevas empiezan con <code>AQ.</code> y hay que pegarlas completas, con el prefijo.',
  openrouter: 'Saca una clave en <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">openrouter.ai/keys</a>. Empieza con <code>sk-or-</code>.',
  openai: 'Clave de <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">platform.openai.com</a>. Empieza con <code>sk-</code>.',
};

function actualizarPistaClave() {
  const p = $("#sel-proveedor").value;
  $("#pista-clave").innerHTML = PISTAS[p] || "";
  $("#input-clave").placeholder =
    p === "groq" ? "gsk_..." : p === "gemini" ? "AQ.Ab8..." : p === "openrouter" ? "sk-or-v1-..." : "sk-...";
}
$("#sel-proveedor").addEventListener("change", actualizarPistaClave);

$("#btn-guardar-motor").addEventListener("click", () => {
  const tipo = $$('input[name="motor"]').find((r) => r.checked)?.value || "base44";
  estado.motor = {
    tipo,
    proveedor: $("#sel-proveedor").value,
    clave: $("#input-clave").value.trim(),
    modelo: $("#input-modelo").value.trim(),
  };
  localStorage.setItem(LS_MOTOR, JSON.stringify(estado.motor));
  cerrarModal("modal-motor");
  $("#accion-nota").textContent = tipo === "propio" ? "Motor: tu clave" : "Motor: incluido";
});

/* ============================ historial ============================ */

function leerHistorial() {
  try { return JSON.parse(localStorage.getItem(LS_HIST) || "[]"); } catch { return []; }
}
function guardarHistorial(arr) {
  try { localStorage.setItem(LS_HIST, JSON.stringify(arr.slice(0, 12))); } catch { /* cuota */ }
}

$("#btn-historial").addEventListener("click", () => {
  const arr = leerHistorial();
  const cont = $("#lista-historial");
  if (!arr.length) {
    cont.innerHTML = `<p class="pista">Todavía no hay análisis guardados en este navegador.</p>`;
  } else {
    cont.innerHTML = arr.map((h) => `
      <div class="hist-item" data-id="${esc(h.id)}">
        <div class="hist-txt">
          <div class="hist-titulo">${esc(h.meta?.titulo || "Análisis sin título")}</div>
          <div class="hist-sub">${esc(new Date(h.fecha).toLocaleString("es"))}${h.meta?.duracion ? " · " + esc(h.meta.duracion) : ""}</div>
        </div>
        <button class="hist-borrar" data-borrar="${esc(h.id)}" title="Borrar" type="button">×</button>
      </div>`).join("");
  }
  abrirModal("modal-historial");
});

$("#lista-historial").addEventListener("click", (e) => {
  const b = e.target.closest("[data-borrar]");
  if (b) {
    e.stopPropagation();
    guardarHistorial(leerHistorial().filter((h) => h.id !== b.dataset.borrar));
    $("#btn-historial").click();
    return;
  }
  const it = e.target.closest(".hist-item");
  if (!it) return;
  const h = leerHistorial().find((x) => x.id === it.dataset.id);
  if (!h) return;
  estado.meta = h.meta || {};
  estado.informe = h.informe;
  estado.bloques = h.bloques || [];
  cerrarModal("modal-historial");
  pintar();
});

/* ============================ progreso ============================ */

const PASOS = ["Obtener transcripción", "Preparar tramos", "Analizar tramos", "Sintetizar informe"];

function iniciarProgreso() {
  $("#progreso").classList.remove("oculto");
  $("#vacio").classList.add("oculto");
  $("#resultado").classList.add("oculto");
  $("#pasos").innerHTML = PASOS.map(
    (p) => `<li data-paso="${esc(p)}"><span class="pt"></span><span>${esc(p)}</span></li>`,
  ).join("");
  setProgreso(0, "Preparando");
}

function marcarPaso(indice, estadoPaso) {
  const li = $$("#pasos li")[indice];
  if (!li) return;
  li.classList.remove("activo", "hecho", "fallo");
  if (estadoPaso) li.classList.add(estadoPaso);
}

function setProgreso(pct, titulo, nota) {
  $("#barra-fill").style.width = Math.max(0, Math.min(100, pct)) + "%";
  $("#prog-pct").textContent = Math.round(pct) + "%";
  if (titulo) $("#prog-titulo").textContent = titulo;
  if (nota !== undefined) $("#prog-nota").textContent = nota;
}

/* ============================ entrada ============================ */

function opcionesProfundidad() {
  const p = $("#sel-profundidad").value;
  if (p === "rapida") return { tam: 24000, solape: 500, limite: 4, max: 14 };
  if (p === "exhaustiva") return { tam: 9000, solape: 900, limite: 2, max: 44 };
  return { tam: 15000, solape: 800, limite: 3, max: 28 };
}

function focosElegidos() {
  const f = $$(".focos input:checked").map((i) => i.value);
  return f.length ? f : ["falacias", "argumentos", "escritura"];
}

function motorParaEnvio() {
  if (estado.motor.tipo === "propio" && estado.motor.clave) {
    return { proveedor: estado.motor.proveedor, apiKey: estado.motor.clave, modelo: estado.motor.modelo || undefined };
  }
  return {};
}

/* ============================ análisis ============================ */

$("#btn-cancelar").addEventListener("click", () => {
  estado.cancelar = true;
  $("#accion-nota").textContent = "Deteniendo…";
});

$("#btn-analizar").addEventListener("click", analizar);

async function analizar() {
  if (estado.corriendo) return;
  estado.corriendo = true;
  estado.cancelar = false;
  $("#btn-analizar").disabled = true;
  $("#btn-cancelar").classList.remove("oculto");
  $("#accion-nota").textContent = "";
  iniciarProgreso();
  $("#progreso").scrollIntoView({ behavior: "smooth", block: "nearest" });

  try {
    const { meta, texto, origen } = await obtenerTexto();
    if (!texto || texto.length < 200) {
      throw new Error(
        "El texto es demasiado corto para analizarlo. Si pegaste una transcripción, revisa que tenga el contenido completo.",
      );
    }

    const cfg = opcionesProfundidad();
    let bloques = trocear(texto, { tam: cfg.tam, solape: cfg.solape });

    if (bloques.length > cfg.max) {
      throw new Error(
        `Este video genera ${bloques.length} tramos y el máximo con esta profundidad es ${cfg.max}. ` +
        `Baja la profundidad a «Rápida» o analiza una parte.`,
      );
    }

    estado.meta = { ...meta, origen, caracteres: texto.length };

    // --- tramos ---
    marcarPaso(1, "hecho");
    setProgreso(8, `Analizando ${bloques.length} tramos`, "");
    marcarPaso(2, "activo");

    const foco = focosElegidos();
    const motor = motorParaEnvio();

    const resultados = await enParalelo(
      bloques.map((b, i) => async () => {
        if (estado.cancelar) throw new Error("__cancelado__");
        const r = await analizarBloque({
          texto: b.texto, desde: b.desde, hasta: b.hasta, foco, ...motor,
        });
        return { ...r.datos, desde: b.desde, hasta: b.hasta, indice: i };
      }),
      cfg.limite,
      (hechos, total) => {
        const pct = 8 + (hechos / total) * 74;
        setProgreso(pct, `Analizando tramo ${hechos} de ${total}`, "");
      },
    );

    estado.bloques = resultados.filter(Boolean);
    marcarPaso(2, "hecho");

    if (estado.cancelar) throw new Error("__cancelado__");

    // --- síntesis ---
    marcarPaso(3, "activo");
    setProgreso(86, "Sintetizando el informe", "");
    const final = await sintetizar({
      bloques: estado.bloques,
      meta: { titulo: estado.meta.titulo, canal: estado.meta.canal, duracion: estado.meta.duracion },
      ...motor,
    });
    estado.informe = final.datos;
    marcarPaso(3, "hecho");

    setProgreso(100, "Listo", "");
    pintar();

    const h = {
      id: "h" + Date.now(),
      fecha: new Date().toISOString(),
      meta: estado.meta,
      informe: estado.informe,
      bloques: estado.bloques,
    };
    guardarHistorial([h, ...leerHistorial()]);

  } catch (e) {
    const msg = e?.message || String(e);
    if (msg === "__cancelado__") {
      setProgreso(0, "Detenido", "El análisis se detuvo.");
      $$("#pasos li.activo").forEach((li) => li.classList.remove("activo"));
    } else {
      $$("#pasos li.activo").forEach((li) => {
        li.classList.remove("activo");
        li.classList.add("fallo");
      });
      setProgreso(0, "No se pudo completar", msg);
      $("#prog-nota").innerHTML = esc(msg).replace(/\n/g, "<br>");
    }
  } finally {
    estado.corriendo = false;
    $("#btn-analizar").disabled = false;
    $("#btn-cancelar").classList.add("oculto");
  }
}

/* ============================ obtener texto ============================ */

async function obtenerTexto() {
  marcarPaso(0, "activo");
  setProgreso(2, "Obteniendo la transcripción", "");

  // 1) archivo
  if (estado.tab === "archivo") {
    if (!estado.archivo) throw new Error("Elige un archivo .srt, .vtt o .txt primero.");
    const bruto = await estado.archivo.text();
    const p = parsearSubtitulo(bruto);
    const segs = limpiarSegmentos(p.segmentos || []);
    const texto = segs.length ? textoConMarcas(segs) : p.texto || bruto;
    marcarPaso(0, "hecho");
    return {
      meta: {
        titulo: estado.archivo.name.replace(/\.[^.]+$/, ""),
        canal: "", duracion: segs.length ? duracion(segs[segs.length - 1].t) : "",
        idioma: "", automatico: false,
      },
      texto, origen: "archivo",
    };
  }

  // 2) texto pegado
  if (estado.tab === "texto") {
    const bruto = $("#input-texto").value.trim();
    if (bruto.length < 200) throw new Error("Pega una transcripción más completa (al menos unos párrafos).");
    const p = parsearPegado(bruto);
    const segs = limpiarSegmentos(p.segmentos || []);
    const texto = segs.length ? textoConMarcas(segs) : p.texto || bruto;
    marcarPaso(0, "hecho");
    return {
      meta: {
        titulo: "Transcripción pegada",
        canal: "", duracion: segs.length ? duracion(segs[segs.length - 1].t) : "",
        idioma: "", automatico: false,
      },
      texto, origen: "pegado",
    };
  }

  // 3) enlace
  const url = $("#input-url").value.trim();
  if (!url) throw new Error("Pega el enlace de un video de YouTube.");
  const id = idDeYoutube(url);
  if (!id) throw new Error("Ese enlace no parece de YouTube. Revisa que tenga la forma youtube.com/watch?v=… o youtu.be/…");

  setProgreso(4, "Pidiendo los subtítulos a YouTube", "Suele tardar entre 3 y 20 segundos.");
  try {
    const r = await pedirTranscripcion(id);
    const segs = limpiarSegmentos(r.segmentos || []);
    const texto = segs.length ? textoConMarcas(segs) : (r.texto || "");
    if (!texto || texto.length < 200) throw new Error("La transcripción vino vacía.");
    marcarPaso(0, "hecho");
    return {
      meta: {
        videoId: r.meta.videoId,
        titulo: r.meta.titulo,
        canal: r.meta.canal,
        duracion: duracion(r.meta.duracionSeg),
        duracionSeg: r.meta.duracionSeg,
        miniatura: r.meta.miniatura,
        idioma: r.meta.idioma,
        automatico: r.meta.automatico,
      },
      texto, origen: "youtube",
    };
  } catch (e) {
    marcarPaso(0, "fallo");
    const detalle = String(e?.message || e);
    throw new Error(
      "No se pudo bajar la transcripción de este video. YouTube pide verificación a los servidores para muchos videos.\n\n" +
      "Qué hacer: toca la pestaña «Pegar transcripción», abre el video en YouTube, entra en «... más» → «Mostrar transcripción», " +
      "selecciona todo el texto y pégalo. El análisis es el mismo.\n\n" +
      "Detalle técnico: " + detalle,
    );
  }
}

/* ============================ pintar informe ============================ */

function pintar() {
  const inf = estado.informe || {};
  const meta = estado.meta || {};
  const g = (k, d) => inf[k] ?? d;

  $("#progreso").classList.add("oculto");
  $("#vacio").classList.add("oculto");
  $("#resultado").classList.remove("oculto");

  const partes = [];

  // ficha
  const chips = [];
  if (meta.idioma) chips.push(`subtítulos ${meta.idioma}${meta.automatico ? " (auto)" : ""}`);
  if (meta.caracteres) chips.push(`${(meta.caracteres / 1000).toFixed(0)} mil caracteres`);
  if (estado.bloques?.length) chips.push(`${estado.bloques.length} ${estado.bloques.length === 1 ? "tramo" : "tramos"}`);
  if (meta.origen === "pegado") chips.push("transcripción pegada");
  if (meta.origen === "archivo") chips.push("archivo subido");

  partes.push(`
    <div class="ficha">
      ${meta.miniatura ? `<img src="${esc(meta.miniatura)}" alt="" loading="lazy" />` : ""}
      <div class="ficha-txt">
        <h2>${esc(meta.titulo || "Análisis teológico")}</h2>
        <div class="ficha-meta">
          ${meta.canal ? `<span><b>${esc(meta.canal)}</b></span>` : ""}
          ${meta.duracion ? `<span>${esc(meta.duracion)}</span>` : ""}
          ${meta.videoId ? `<span><a class="ts" href="https://youtu.be/${esc(meta.videoId)}" target="_blank" rel="noopener">ver video</a></span>` : ""}
        </div>
        ${chips.length ? `<div class="chips">${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}</div>` : ""}
      </div>
    </div>`);

  // veredicto
  const v = g("veredicto", {});
  if (v && (v.rigor || v.claridad || v.caridad)) {
    const color = (n) => (n >= 7 ? "var(--verde)" : n >= 4 ? "var(--ambar)" : "var(--rojo)");
    const med = (lbl, n) => `
      <div class="medidor">
        <div class="medidor-lbl">${esc(lbl)}</div>
        <div class="medidor-val" style="color:${color(Number(n) || 0)}">${esc(n ?? "–")}<small>/10</small></div>
        <div class="medidor-barra"><i style="width:${Math.max(0, Math.min(100, (Number(n) || 0) * 10))}%;background:${color(Number(n) || 0)}"></i></div>
      </div>`;
    partes.push(`
      <div class="bloque-inf">
        <h2>Veredicto</h2>
        <div class="veredicto-grid">
          ${med("Rigor", v.rigor)}${med("Caridad", v.caridad)}${med("Claridad", v.claridad)}
        </div>
        ${v.comentario ? `<p>${esc(v.comentario)}</p>` : ""}
      </div>`);
  }

  // tesis
  if (g("tesis_central") || g("resumen_ejecutivo")) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Tesis central</h2>
        ${g("tesis_central") ? `<p class="tesis">${esc(g("tesis_central"))}</p>` : ""}
        ${g("resumen_ejecutivo") ? `<p style="margin-top:16px">${esc(g("resumen_ejecutivo"))}</p>` : ""}
        ${g("postura") ? `<p><span class="etiqueta">Postura</span><br>${esc(g("postura"))}</p>` : ""}
        ${g("tradicion_probable") ? `<p><span class="etiqueta">Tradición probable</span><br>${esc(g("tradicion_probable"))}</p>` : ""}
      </div>`);
  }

  // falacias
  const fal = g("falacias_destacadas", []);
  const conteo = g("conteo_falacias", {});
  if (fal.length) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Falacias detectadas</h2>
        ${conteo && conteo.total ? `<p style="color:var(--muted);font-size:13.5px;margin-bottom:16px">${esc(conteo.total)} falacias en total.</p>` : ""}
        <div class="falacias">
          ${fal.map((f) => {
            const grav = (f.gravedad || "media").toLowerCase();
            return `
            <div class="falacia ${esc(grav)}">
              <div class="falacia-cab">
                <span class="falacia-nombre">${esc(f.tipo || "Falacia")}</span>
                <span class="grav ${esc(grav)}">${esc(grav)}</span>
                ${f.timestamp ? enlaceTS(f.timestamp) : ""}
              </div>
              ${f.cita ? `<blockquote class="cita">«${esc(f.cita)}»</blockquote>` : ""}
              <div class="falacia-cuerpo">
                ${f.por_que ? `<div><b>Por qué</b>${esc(f.por_que)}</div>` : ""}
                ${f.refutacion ? `<div><b>Cómo se responde</b>${esc(f.refutacion)}</div>` : ""}
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>`);
  }

  // mapa argumental
  const mapa = g("mapa_argumental", []);
  if (mapa.length) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Mapa argumental</h2>
        ${mapa.map((a, i) => {
          const f = (a.fuerza || "").toLowerCase();
          return `
          <div class="arg">
            <div class="arg-num">${String(i + 1).padStart(2, "0")}</div>
            <div class="arg-txt">
              <div class="arg-tesis">${esc(a.argumento)}${f ? `<span class="pill ${esc(f)}">${esc(f)}</span>` : ""}</div>
              ${a.comentario ? `<div class="arg-nota">${esc(a.comentario)}</div>` : ""}
            </div>
          </div>`;
        }).join("")}
      </div>`);
  }

  // escritura
  const eg = g("escritura_global", {});
  if (eg && (eg.patrones || eg.eisegesis || (eg.pasajes || []).length)) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Uso de la Escritura</h2>
        ${(eg.pasajes || []).length ? `<div class="chips" style="margin-bottom:16px">${eg.pasajes.map((p) => `<span class="chip">${esc(p)}</span>`).join("")}</div>` : ""}
        ${eg.patrones ? `<p><span class="etiqueta">Patrones</span><br>${esc(eg.patrones)}</p>` : ""}
        ${eg.eisegesis ? `<p><span class="etiqueta">Eiségesis</span><br>${esc(eg.eisegesis)}</p>` : ""}
      </div>`);
  }

  // fortalezas / debilidades
  const fort = g("fortalezas", []);
  const deb = g("debilidades", []);
  if (fort.length || deb.length) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Balance</h2>
        <div class="dos-col">
          ${fort.length ? `<div><span class="etiqueta">Lo que hace bien</span><ul class="lista-limpia bien">${fort.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
          ${deb.length ? `<div><span class="etiqueta">Fallas de fondo</span><ul class="lista-limpia mal">${deb.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        </div>
      </div>`);
  }

  // preguntas / responder
  const preg = g("preguntas_al_expositor", []);
  const resp = g("como_responder", []);
  if (preg.length || resp.length) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Para el debate</h2>
        <div class="dos-col">
          ${preg.length ? `<div><span class="etiqueta">Preguntas al expositor</span><ul class="lista-limpia">${preg.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
          ${resp.length ? `<div><span class="etiqueta">Cómo responder</span><ul class="lista-limpia num">${resp.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        </div>
      </div>`);
  }

  // timeline
  const tl = g("linea_de_tiempo", []);
  if (tl.length) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Línea de tiempo</h2>
        <ul class="timeline">
          ${tl.map((x) => `
            <li>
              <div class="tl-cab">
                ${x.desde ? enlaceTS(x.desde) : ""}
                <span class="tl-titulo">${esc(x.titulo)}</span>
              </div>
              ${x.nota ? `<div class="tl-nota">${esc(x.nota)}</div>` : ""}
            </li>`).join("")}
        </ul>
      </div>`);
  }

  // tramos
  if (estado.bloques?.length) {
    partes.push(`
      <div class="bloque-inf">
        <h2>Análisis por tramos</h2>
        ${estado.bloques.map((b) => `
          <details class="tramo">
            <summary>
              <span class="ts">${esc(b.desde || "?")} – ${esc(b.hasta || "?")}</span>
              <span>${esc((b.resumen || "").slice(0, 90))}${(b.resumen || "").length > 90 ? "…" : ""}</span>
            </summary>
            <div class="tramo-cuerpo">
              ${b.resumen ? `<p>${esc(b.resumen)}</p>` : ""}
              ${b.tono ? `<p style="color:var(--muted);font-size:12.8px">Tono: ${esc(b.tono)}</p>` : ""}
              ${(b.argumentos || []).length ? `<h4>Argumentos</h4><ul class="lista-limpia">${b.argumentos.map((a) => `<li>${esc(a.tesis)} <em style="color:var(--muted)">(${esc(a.solidez)})</em></li>`).join("")}</ul>` : ""}
              ${(b.falacias || []).length ? `<h4>Falacias</h4><ul class="lista-limpia mal">${b.falacias.map((f) => `<li><b>${esc(f.tipo)}</b>${f.timestamp ? " " + enlaceTS(f.timestamp) : ""} — «${esc(f.cita)}»</li>`).join("")}</ul>` : ""}
              ${(b.escritura || []).length ? `<h4>Escritura</h4><ul class="lista-limpia">${b.escritura.map((x) => `<li><b>${esc(x.pasaje)}</b> <span class="uso ${esc((x.uso || "").toLowerCase())}">${esc(x.uso)}</span><br>${esc(x.explicacion)}</li>`).join("")}</ul>` : ""}
              ${(b.afirmaciones || []).length ? `<h4>Afirmaciones verificables</h4><ul class="lista-limpia">${b.afirmaciones.map((x) => `<li>${esc(x.afirmacion)} <em style="color:var(--muted)">— ${esc(x.nota)}</em></li>`).join("")}</ul>` : ""}
            </div>
          </details>`).join("")}
      </div>`);
  }

  // exportar
  partes.push(`
    <div class="bloque-inf">
      <h2>Llevarte el informe</h2>
      <p style="font-size:13.5px;color:var(--muted)">Descarga el análisis completo en Markdown, listo para Obsidian, Notion o un documento.</p>
      <div class="exportar">
        <button class="primario" id="btn-md" type="button">Descargar Markdown</button>
        <button class="secundario" id="btn-copiar" type="button">Copiar</button>
        <button class="secundario" id="btn-nuevo" type="button">Nuevo análisis</button>
      </div>
    </div>`);

  const cont = $("#resultado");
  cont.innerHTML = partes.join("");
  window.scrollTo({ top: cont.offsetTop - 70, behavior: "smooth" });

  $("#btn-md")?.addEventListener("click", () => {
    const md = aMarkdown(estado.informe, estado.meta, estado.bloques);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    const nombre = (estado.meta.titulo || "analisis").replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 60).trim() || "analisis";
    a.href = URL.createObjectURL(blob);
    a.download = `${nombre}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $("#btn-copiar")?.addEventListener("click", async (e) => {
    const md = aMarkdown(estado.informe, estado.meta, estado.bloques);
    try {
      await navigator.clipboard.writeText(md);
      e.target.textContent = "Copiado";
      setTimeout(() => (e.target.textContent = "Copiar"), 1600);
    } catch {
      e.target.textContent = "No se pudo copiar";
    }
  });

  $("#btn-nuevo")?.addEventListener("click", () => {
    $("#resultado").classList.add("oculto");
    $("#progreso").classList.add("oculto");
    $("#vacio").classList.remove("oculto");
    estado.informe = null;
    estado.bloques = [];
    estado.meta = {};
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

/* ============================ errores visibles ============================ */

window.addEventListener("error", (e) => {
  const n = document.getElementById("accion-nota");
  if (n && !estado.corriendo) n.textContent = "Error: " + (e.message || "desconocido");
});
window.addEventListener("unhandledrejection", (e) => {
  const n = document.getElementById("accion-nota");
  const msg = e.reason?.message || String(e.reason || "");
  if (msg === "__cancelado__") return;
  if (n && !estado.corriendo) n.textContent = "Error: " + msg.slice(0, 140);
});

/* ============================ arranque ============================ */

$("#accion-nota").textContent =
  estado.motor.tipo === "propio" && estado.motor.clave ? "Motor: tu clave" : "";

// enlace con parámetro ?v=
const params = new URLSearchParams(location.search);
const v = params.get("v");
if (v) {
  $("#input-url").value = v.startsWith("http") ? v : `https://www.youtube.com/watch?v=${v}`;
}

/* Clave por enlace: #k=CLAVE&p=proveedor
   El fragmento no viaja al servidor, así que la clave no se pide ni se registra
   en ningún lado. Sirve para configurar el teléfono con un solo toque. */
function proveedorPorClave(k) {
  const s = String(k || "").trim();
  if (/^(AQ\.|AIza)/.test(s)) return "gemini";
  if (/^gsk_/.test(s)) return "groq";
  if (/^sk-or-/.test(s)) return "openrouter";
  if (/^sk-/.test(s)) return "openai";
  return "gemini";
}

(function clavePorEnlace() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const k = (hash.get("k") || params.get("k") || "").trim();
  if (!k) return;
  const proveedor = hash.get("p") || proveedorPorClave(k);
  estado.motor = { tipo: "propio", proveedor, clave: k, modelo: (hash.get("m") || "").trim() };
  try { localStorage.setItem(LS_MOTOR, JSON.stringify(estado.motor)); } catch { /* ignora */ }
  const n = $("#accion-nota");
  if (n) n.textContent = `Clave guardada en este navegador. Motor: ${proveedor}.`;
  try {
    history.replaceState(null, "", location.pathname + (v ? "?v=" + encodeURIComponent(v) : ""));
  } catch { /* ignora */ }
})();
