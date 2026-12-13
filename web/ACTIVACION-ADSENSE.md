# AdSense activado · 13/12/2026

El usuario pidió activar la publicidad como prioridad. La integración ya está publicada en `https://tauro-finanzas.pages.dev/`, commit `50a1fc0d6710c849847dc4fc5b66c6f8ce057785` de la rama `cloudflare`. Esto reemplaza la decisión anterior de mantener apagada la etiqueta hasta aprobación. No equivale a aprobación de Google ni a ingresos.

## Configuración aplicada

- Editor: `ca-pub-7237143913002888`.
- En AdSense → Anuncios → Por sitio se verificó `tauro-finanzas.pages.dev` con **Anuncios automáticos ACTIVADO**. Se guardó con «Aplicar ahora». Optimización automática quedó desactivada en el panel.
- Formatos superpuestos: fijos y riel lateral activos; viñetas de pantalla completa desactivadas. Se conserva el formato in-page existente. El panel indica que los cambios pueden tardar hasta una hora.
- Bloques manuales de portada `6829102265` y guías `1576775585` configurados; el cargador espera una señal válida de consentimiento y oculta esos bloques tras rechazar/revocar. Los anuncios automáticos usan la integración de consentimiento de Google.
- CMP Google «Tauro Web - Consentimiento» publicada para los dos dominios, con aceptar, gestionar y rechazar. El indicador `certifiedCmpConfigured` documenta esa configuración; no certifica una prueba de extremo a extremo.
- El origen permitido es exclusivamente `https://tauro-finanzas.pages.dev`. El build y el cargador bloquean otros orígenes; no se activa publicidad en GitHub, vistas previas, localhost ni app financiera. Tampoco se inicia el cargador si encuentra claves locales financieras heredadas.
- Política de privacidad actualizada para describir la integración activa en Cloudflare. La app financiera no incorpora etiquetas publicitarias.

## Verificación y límite actual

Pasaron 17 pruebas: separación de archivos/orígenes, bloqueo fuera de la lista permitida, aceptación/rechazo/revocación simulados y regresiones financieras existentes. En la web real se observó la etiqueta oficial `adsbygoogle.js` y el código de Google cargados. Un elemento generado por Google devolvió `data-ad-status=unfilled`; los bloques manuales todavía estaban ocultos. Sin errores de consola observados en esa carga.

La vista previa oficial `?fc=alwaysshow&fctype=gdpr` no mostró aún el mensaje real. No se observó el script Funding Choices en esa carga. Por tanto, no se da por validado el recorrido real de aceptar/rechazar/revocar. No se borraron cookies ni copias de usuario, se simularon anuncios, hicieron clics en anuncios ni generó tráfico artificial.

En AdSense, **el sitio sigue «Preparando el sitio»**, revisión solicitada el 13/12/2026 a las 04:35 Buenos Aires. `ads.txt` está publicado correctamente, pero el panel aún dice «No encontrado», pendiente de rastreo. La aprobación, la disponibilidad de anuncios y los ingresos no están comprobados. No reenviar la solicitud sin un motivo nuevo. Revisar el resultado de Google y completar la prueba CMP cuando su mensaje esté disponible en el dominio.

Se confirmó en el navegador que la app financiera y GitHub no cargan AdSense. Sus datos locales y Drive no se modificaron durante esta activación.

Fuentes oficiales: [conectar el sitio y revisión de aprobación](https://support.google.com/adsense/answer/7584263?hl=es), [mensajes y modo de prueba de la CMP](https://developers.google.com/funding-choices/fc-api-docs), [anuncios automáticos](https://support.google.com/adsense/answer/9261805?hl=es_419).
