# Publicación en Cloudflare Pages · 13/12/2026

**Actualización:** integración AdSense activa por instrucción explícita del usuario, commit `50a1fc0d6710c849847dc4fc5b66c6f8ce057785`. El build habilita anuncios únicamente si el origen público coincide con la lista permitida de `sitio/config.js`; el cargador vuelve a comprobarla en el navegador. El panel AdSense confirmó anuncios automáticos ACTIVADO, mientras la aprobación del sitio sigue pendiente. Ver `ACTIVACION-ADSENSE.md`; esta actualización sustituye las notas anteriores que describían el build con anuncios forzosamente apagados.

Autorizada por el usuario después del estudio de alojamiento. GitHub conserva el código; Cloudflare sirve archivos estáticos. No se necesita una computadora encendida, funciones de servidor ni una base de datos nueva. Drive conserva el mismo proyecto OAuth, `appDataFolder` y `finanzas.json`.

## Configuración publicada

Repositorio: `taurofinanzas/taurofinanzas.github.io`, rama `cloudflare`. Base de lanzamiento con 404: `3220c2b4402d23c0ad80947cfaaa9fbd59e1e78a`. Se actualizan los accesos principales de GitHub a la app nueva, conservando `/app/` funcional y un enlace visible para sincronizar/exportar las copias anteriores.

- Web pública / proyecto `tauro-finanzas`: https://tauro-finanzas.pages.dev/
- Aplicación / proyecto `tauro-finanzas-app`: https://tauro-finanzas-app.pages.dev/
- Cuenta Cloudflare: `taurofinanzas.app@gmail.com`. No se agregó tarjeta ni plan pago.
- Build inicial público `e4ea1cae-f683-467d-8b89-d831a48f3cf5`; actual app `d1e4232a-d139-4430-aa6c-aece2086015a` observado en el panel. Ambos sirven el último commit tras el cambio 404.

| Ajuste | Web pública | Aplicación |
| --- | --- | --- |
| Framework | Ninguno | Ninguno |
| Directorio raíz | raíz del repositorio | raíz del repositorio |
| Comando | `node web/build-cloudflare.cjs` | `node web/build-cloudflare.cjs` |
| Salida | `web/dist-cloudflare/public` | `web/dist-cloudflare/app` |
| Node | 22 o posterior | 22 o posterior |

En ambos proyectos: `TAURO_PUBLIC_URL=https://tauro-finanzas.pages.dev`, `TAURO_APP_URL=https://tauro-finanzas-app.pages.dev`, `NODE_VERSION=22`. Son configuración pública. El build rechaza direcciones incompletas o iguales. Previews automáticos desactivados y producción automática habilitada exclusivamente para `cloudflare`; ambas selecciones se reabrieron y comprobaron después de guardar. No usar los dominios `.invalid` de las pruebas para publicar.

El build genera configuración, sitemap, enlaces y redirecciones hacia los nuevos orígenes. El sitio público no contiene la aplicación financiera. La app recibe CSP, prohibición de marcos y COOP compatible con la ventana de Google. Su caché offline cambia cuando cambia el contenido/configuración. Los anuncios se generan apagados, incluso si cambia la configuración fuente.

## Verificación antes de cambiar los accesos existentes

1. Iniciar sesión en la cuenta Cloudflare del usuario. Elegir plan gratuito; no contratar servicios ni agregar tarjeta.
2. Conectar únicamente este repositorio cuando GitHub solicite permisos. Registrar nombres y URLs reales; desplegar ambos proyectos.
3. Verificar HTTPS, cabeceras reales, carga móvil/escritorio, enlaces, privacidad, `ads.txt`, ausencia de archivos privados en la web pública y ausencia de publicidad en la app.
4. Agregar el origen real de la nueva app al cliente Google existente. Confirmar login y Drive con una copia de respaldo; probar Android → web → Android. No crear otro proyecto OAuth.
5. Preparar la transición de quienes tienen datos locales en GitHub. Cambiar de origen no mueve `localStorage`: conservar la app anterior y sus copias hasta completar la transición. No publicar la propuesta cancelada de `legacy-app`.
6. Agregar el nuevo sitio público a AdSense y asignar el mensaje de consentimiento al dominio real. La revisión anterior de github.io no garantiza aprobación del nuevo sitio.
7. Habilitar anuncios mediante un cambio explícito del build solamente después de aprobación de Google, transición y prueba real de aceptar/rechazar/revocar consentimiento. Verificar que no se carguen en la app.

## Verificación realizada y pendientes

Ambos sitios responden 200 por HTTPS. Los tres enlaces principales públicos apuntan a la nueva app. La app devuelve CSP, `frame-ancestors 'none'`, `X-Frame-Options: DENY` y COOP `same-origin-allow-popups`. Configuración, manifiesto, service worker, guías, privacidad, sitemap y `ads.txt` accesibles. `/app/` en el sitio público redirige al origen de la app. `/app.js` y `/sync.js` públicos devuelven 404 real; no se copia el código financiero. Sin errores JavaScript observados en ambas páginas al cargar. Pasaron 15 pruebas locales.

Google guardó el nuevo origen exacto con autorización del usuario; los orígenes anteriores se conservaron. El usuario eligió su cuenta personal para la prueba. Primer intento: `origin_mismatch`; después de propagarse, el reintento completó el login y mostró «Sincronizado con Google Drive». Se comprobaron los cuatro permisos ya concedidos, sin ampliarlos. Sigue pendiente Android → Cloudflare → Android con respaldo previo. Las copias locales de GitHub permanecen accesibles en su app anterior; no se trasladan automáticamente entre orígenes.

La fuente incluye un aviso y enlace a la app anterior para conservar las copias. El build de GitHub siempre conserva la app funcional aunque cambie el destino del enlace principal; una regresión evita que publique la propuesta de recuperación cancelada. Pasaron 16 pruebas después de este cambio.

AdSense verificó `tauro-finanzas.pages.dev` y aceptó revisión; está «Preparando el sitio». Se publicó el mensaje de consentimiento para ambos dominios, sin retirar github.io. El nuevo sitio usa su política de privacidad. La CMP real y aprobación siguen pendientes; no hay etiquetas publicitarias activas ni ingresos verificados.

No prometer aprobación publicitaria, ingresos ni sincronización instantánea.

Documentación: [múltiples proyectos con el mismo repositorio](https://developers.cloudflare.com/pages/configuration/monorepos/), [build y variables](https://developers.cloudflare.com/pages/configuration/build-configuration/), [cabeceras](https://developers.cloudflare.com/pages/configuration/headers/), [orígenes y popup de Google](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid).
