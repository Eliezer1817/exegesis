# Exégesis

Analizador de argumentación teológica para videos largos de YouTube (1 a 5 horas), sermones, conferencias y debates.

Pegas un enlace, una transcripción o un archivo de subtítulos, y devuelve un informe con:

- **Tesis central** y resumen del expositor
- **Falacias** detectadas, con nombre técnico, cita literal y minuto exacto
- **Mapa argumental**: premisas, conclusión y solidez de cada argumento
- **Uso de la Escritura**: pasajes fuera de contexto, eiségesis, proof-texting
- **Afirmaciones verificables** (históricas, científicas, de datos)
- **Fortalezas reales** del expositor, no solo errores
- **Preguntas incisivas** y líneas de respuesta para un debate
- **Línea de tiempo** del video
- **Veredicto** de rigor, caridad y claridad
- Exportación a Markdown

## Cómo funciona

La página es estática (HTML, CSS y JavaScript, sin build). El trabajo pesado lo hacen dos funciones del backend:

| Función | Qué hace |
| --- | --- |
| `teoTranscript` | Baja los subtítulos del video desde YouTube y los devuelve con marcas de tiempo |
| `teoAnalisis` | Analiza cada tramo (`map`) y sintetiza el informe final (`reduce`) |

El troceado, el progreso y la exportación corren en el navegador, así que un video de tres horas no depende de una sola llamada larga: se parte en tramos que se analizan en paralelo.

## Las tres formas de entrada

1. **Enlace de YouTube.** El servidor intenta bajar los subtítulos. Funciona en buena parte de los videos, pero YouTube pide verificación a los servidores para muchos otros, y entonces la página lo avisa.
2. **Pegar la transcripción.** La vía más confiable. En el video: «... más» → «Mostrar transcripción» → seleccionar todo → pegar. La página entiende el formato del panel de YouTube, además de SRT, VTT y texto plano.
3. **Subir archivo.** `.srt`, `.vtt` o `.txt`.

## Motor de análisis

Dos opciones, configurables desde el botón **Motor**:

- **Incluido**: usa el modelo de la plataforma. Funciona sin configurar nada y consume créditos del dueño de la página.
- **Mi propia clave**: Groq, Google Gemini, OpenRouter u OpenAI. La clave se guarda solo en el navegador (`localStorage`) y se envía al backend únicamente para esa llamada. Es la opción recomendada para uso intensivo: Groq y Gemini tienen nivel gratuito.

## Estructura

```
index.html
assets/
  styles.css
  lib.js      utilidades: parseo de subtítulos, troceado, llamadas, exportación
  app.js      interfaz y flujo de análisis
```

## Aviso

El informe es una ayuda de estudio. La detección de falacias la hace un modelo de lenguaje: es útil para revisar un argumento con calma, pero no sustituye el juicio propio ni el estudio del texto original.
