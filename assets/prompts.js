// Prompts y esquemas del analizador. Es la misma copia que usa el backend,
// pero acá viven para poder llamar al modelo directo desde el navegador
// cuando el usuario trae su propia clave (no gasta créditos de la plataforma).

export const SISTEMA = `Eres un analista experto en argumentación y en teología cristiana.
Trabajas sobre transcripciones de sermones, conferencias y debates teológicos en español.

Reglas:
- Eres riguroso y justo. No inventas citas: si citas, es texto literal de la transcripción.
- Distingues falacia formal de informal, y distinguen "argumento débil" de "falacia".
- No confundes "no estoy de acuerdo" con "es falacia". Una postura con la que discrepas puede estar bien argumentada.
- Conoces el vocabulario técnico: exégesis, eiségesis, proof-texting, non sequitur, hombre de paja, falso dilema, petitio principii, ad hominem, apelación a la autoridad, generalización apresurada, carga de la prueba, etc.
- Reconoces tradiciones: católica, ortodoxa, protestante evangélica, reformada, arminiana, dispensacionalista, unitaria/unicitaria, restauracionista, etc.
- Si algo no está claro en la transcripción (errores del subtítulo automático), lo marcas como dudoso en vez de inventar.
- Escribes en español neutro, claro y directo. Sin adulación ni relleno.`;

export const ESQUEMA_BLOQUE = {
  type: "object",
  properties: {
    resumen: { type: "string" },
    temas: { type: "array", items: { type: "string" } },
    argumentos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          tesis: { type: "string" },
          premisas: { type: "array", items: { type: "string" } },
          conclusion: { type: "string" },
          tipo: { type: "string" },
          solidez: { type: "string" },
          nota: { type: "string" },
        },
        required: ["tesis", "premisas", "conclusion", "tipo", "solidez", "nota"],
      },
    },
    falacias: {
      type: "array",
      items: {
        type: "object",
        properties: {
          tipo: { type: "string" },
          cita: { type: "string" },
          timestamp: { type: "string" },
          por_que: { type: "string" },
          refutacion: { type: "string" },
          gravedad: { type: "string" },
        },
        required: ["tipo", "cita", "timestamp", "por_que", "refutacion", "gravedad"],
      },
    },
    escritura: {
      type: "array",
      items: {
        type: "object",
        properties: {
          pasaje: { type: "string" },
          cita_texto: { type: "string" },
          uso: { type: "string" },
          explicacion: { type: "string" },
        },
        required: ["pasaje", "cita_texto", "uso", "explicacion"],
      },
    },
    afirmaciones: {
      type: "array",
      items: {
        type: "object",
        properties: {
          afirmacion: { type: "string" },
          tipo: { type: "string" },
          nota: { type: "string" },
        },
        required: ["afirmacion", "tipo", "nota"],
      },
    },
    tono: { type: "string" },
  },
  required: ["resumen", "temas", "argumentos", "falacias", "escritura", "afirmaciones", "tono"],
};

export const ESQUEMA_FINAL = {
  type: "object",
  properties: {
    tesis_central: { type: "string" },
    resumen_ejecutivo: { type: "string" },
    postura: { type: "string" },
    tradicion_probable: { type: "string" },
    mapa_argumental: {
      type: "array",
      items: {
        type: "object",
        properties: {
          argumento: { type: "string" },
          fuerza: { type: "string" },
          comentario: { type: "string" },
        },
        required: ["argumento", "fuerza", "comentario"],
      },
    },
    falacias_destacadas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          tipo: { type: "string" },
          cita: { type: "string" },
          timestamp: { type: "string" },
          por_que: { type: "string" },
          refutacion: { type: "string" },
          gravedad: { type: "string" },
        },
        required: ["tipo", "cita", "timestamp", "por_que", "refutacion", "gravedad"],
      },
    },
    conteo_falacias: {
      type: "object",
      properties: {
        total: { type: "number" },
        por_tipo: { type: "object" },
      },
      required: ["total", "por_tipo"],
    },
    escritura_global: {
      type: "object",
      properties: {
        pasajes: { type: "array", items: { type: "string" } },
        patrones: { type: "string" },
        eisegesis: { type: "string" },
      },
      required: ["pasajes", "patrones", "eisegesis"],
    },
    fortalezas: { type: "array", items: { type: "string" } },
    debilidades: { type: "array", items: { type: "string" } },
    preguntas_al_expositor: { type: "array", items: { type: "string" } },
    como_responder: { type: "array", items: { type: "string" } },
    linea_de_tiempo: {
      type: "array",
      items: {
        type: "object",
        properties: {
          desde: { type: "string" },
          titulo: { type: "string" },
          nota: { type: "string" },
        },
        required: ["desde", "titulo", "nota"],
      },
    },
    veredicto: {
      type: "object",
      properties: {
        rigor: { type: "number" },
        caridad: { type: "number" },
        claridad: { type: "number" },
        comentario: { type: "string" },
      },
      required: ["rigor", "caridad", "claridad", "comentario"],
    },
  },
  required: [
    "tesis_central", "resumen_ejecutivo", "postura", "tradicion_probable",
    "mapa_argumental", "falacias_destacadas", "conteo_falacias", "escritura_global",
    "fortalezas", "debilidades", "preguntas_al_expositor", "como_responder",
    "linea_de_tiempo", "veredicto",
  ],
};

export function extraerJSON(txt) {
  if (typeof txt !== "string") return txt;
  let s = txt.trim();
  s = s.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const i = s.indexOf("{");
  const j = s.lastIndexOf("}");
  if (i >= 0 && j > i) s = s.slice(i, j + 1);
  return JSON.parse(s);
}

export function promptMap({ desde = "", hasta = "", foco = [], texto = "" }) {
  const f = Array.isArray(foco) ? foco.join(", ") : String(foco || "");
  return `Analiza este bloque de una transcripción que va de ${desde} a ${hasta}.

Enfócate en: ${f}.

Transcripción del bloque:
"""
${String(texto).slice(0, 60000)}
"""

Devuelve JSON con este contenido:
- resumen: 1 o 2 frases sobre qué se dice en el bloque.
- temas: 2 a 5 temas teológicos o retóricos tratados.
- argumentos: cada argumento real que se construye (tesis, premisas literales o parafraseadas, conclusion, tipo [deductivo|inductivo|analogico|autoridad|experiencial|exegetico], solidez [solido|debil|invalido|incompleto], nota breve de por qué).
- falacias: solo las que de verdad ocurren. tipo con el nombre técnico, cita LITERAL del texto (máximo 300 caracteres), timestamp aproximado en formato h:mm:ss o mm:ss dentro del bloque si lo puedes inferir, por_que (por qué es falacia, en 1 o 2 frases), refutacion (cómo se responde, 1 o 2 frases), gravedad [leve|media|grave]. Si no hay falacias, devuelve lista vacía. No inventes.
- escritura: cada pasaje bíblico citado, con cita_texto literal de cómo lo usa el expositor, uso [correcto|forzado|fuera_de_contexto|malinterpretado|discutible], explicacion.
- afirmaciones: afirmaciones factuales verificables (históricas, científicas, datos), con tipo y nota sobre si parecen correctas.
- tono: descripción breve del tono retórico (irenicó, polémico, pastoral, académico...).`;
}

export function promptReduce({ meta = {}, bloques = [] }) {
  const compacto = JSON.stringify(bloques).slice(0, 90000);
  return `Estos son los análisis parciales de cada tramo de un video teológico.
Video: "${meta.titulo ?? "sin título"}" del canal ${meta.canal ?? "desconocido"}, duración ${meta.duracion ?? "desconocida"}.

Análisis por tramos (JSON):
${compacto}

Produce el informe final consolidado. Reglas:
- tesis_central: la tesis principal del expositor en 1 o 2 frases.
- resumen_ejecutivo: 1 párrafo de 5 a 8 frases con lo esencial.
- postura: qué defiende concretamente.
- tradicion_probable: tradición teológica con la que se identifica y por qué.
- mapa_argumental: los argumentos principales consolidados (sin repetir), con fuerza [solido|debil|invalido|incompleto] y comentario.
- falacias_destacadas: las 6 a 12 más relevantes de todo el video, ordenadas por gravedad. Conserva la cita y el timestamp tal como aparecieron.
- conteo_falacias: total y por_tipo (objeto tipo->cantidad).
- escritura_global: pasajes usados (lista), patrones de uso (cómo trata la Escritura en general), eisegesis (dónde lee su idea en el texto en vez de sacarla del texto).
- fortalezas: 3 a 6 cosas que hace bien, aunque no compartas su postura.
- debilidades: 3 a 6 fallas de fondo.
- preguntas_al_expositor: 4 a 7 preguntas incisivas y respetuosas que expondrían los puntos flojos.
- como_responder: 4 a 7 líneas de respuesta ordenadas, para quien quiera contestar el video.
- linea_de_tiempo: 5 a 12 hitos del video con desde (mm:ss o h:mm:ss) y nota breve.
- veredicto: rigor, caridad y claridad de 1 a 10, más un comentario de 2 o 3 frases.`;
}

export const MODELOS = {
  gemini: ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash", "gemini-3.8-flash", "gemini-2.5-flash"],
  groq: ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "llama-3.1-8b-instant"],
  openrouter: ["google/gemini-2.0-flash-exp:free", "meta-llama/llama-3.3-70b-instruct:free", "deepseek/deepseek-chat-v3-0324:free"],
  openai: ["gpt-4o-mini", "gpt-4o"],
};

// Llama al proveedor directo desde el navegador. La clave nunca sale de acá.
// Si un modelo está saturado (503), de baja (404) o sin cuota (429), pasa al siguiente.
const REINTENTABLES = [404, 429, 500, 502, 503, 504];

async function pedirModelo(prov, key, mod, sistema, usuario, esquema) {
  if (prov === "groq" || prov === "openrouter" || prov === "openai") {
    const url =
      prov === "groq" ? "https://api.groq.com/openai/v1/chat/completions"
      : prov === "openrouter" ? "https://openrouter.ai/api/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";
    const r = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        ...(prov === "openrouter"
          ? { "HTTP-Referer": "https://eliezer1817.github.io/exegesis/", "X-Title": "Exegesis" }
          : {}),
      },
      body: JSON.stringify({
        model: mod,
        temperature: 0.2,
        messages: [
          { role: "system", content: sistema },
          { role: "user", content: usuario },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!r.ok) {
      const t = await r.text();
      const e = new Error(`${prov} ${r.status}: ${t.slice(0, 200)}`);
      e.status = r.status;
      throw e;
    }
    const d = await r.json();
    return extraerJSON(d?.choices?.[0]?.message?.content ?? "{}");
  }

  if (prov === "gemini") {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] },
          contents: [{ role: "user", parts: [{ text: usuario }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
            responseSchema: esquema,
          },
        }),
      },
    );
    if (!r.ok) {
      const t = await r.text();
      const e = new Error(`gemini ${r.status}: ${t.slice(0, 200)}`);
      e.status = r.status;
      throw e;
    }
    const d = await r.json();
    const txt = d?.candidates?.[0]?.content?.parts?.map((x) => x.text).join("") ?? "{}";
    return extraerJSON(txt);
  }

  throw new Error("Proveedor no soportado: " + prov);
}

// Google usa dos formatos de clave: "AIza..." y "AQ.Ab8...". Si llega la parte
// de después del punto (pasa cuando un detector de secretos recorta el prefijo),
// se lo devolvemos para que autentique.
export function normalizarClave(prov, key) {
  const k = String(key || "").trim().replace(/\s+/g, "");
  if (String(prov).toLowerCase() !== "gemini") return k;
  if (/^AIza[0-9A-Za-z_-]{35}$/.test(k)) return k;
  if (/^AQ\./.test(k)) return k;
  if (/^Ab8[0-9A-Za-z_-]{45,48}$/.test(k)) return "AQ." + k;
  return k;
}

export async function llamarDirecto({ proveedor, apiKey, modelo, sistema, usuario, esquema, alCambiar }) {
  const prov = String(proveedor || "").toLowerCase();
  const key = normalizarClave(prov, apiKey);
  const lista = MODELOS[prov];
  if (!lista) throw new Error("Proveedor no soportado: " + prov);

  // primero el modelo elegido, después el resto como respaldo
  const cadena = modelo ? [modelo, ...lista.filter((m) => m !== modelo)] : [...lista];
  let ultimo = null;
  for (let i = 0; i < cadena.length; i++) {
    const mod = cadena[i];
    try {
      return await pedirModelo(prov, key, mod, sistema, usuario, esquema);
    } catch (e) {
      ultimo = e;
      const reintentable = REINTENTABLES.includes(e?.status) || e instanceof SyntaxError;
      if (!reintentable) throw e;
      if (alCambiar) alCambiar(mod, cadena[i + 1] || null);
    }
  }
  throw ultimo || new Error("No se pudo llamar al modelo.");
}
