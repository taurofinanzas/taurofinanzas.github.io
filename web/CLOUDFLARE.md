# Publicación en Cloudflare Pages · 13/12/2026

Autorizada por el usuario después del estudio de alojamiento. GitHub conserva el código; Cloudflare sirve archivos estáticos. No se necesita una computadora encendida, funciones de servidor ni una base de datos nueva. Drive conserva el mismo proyecto OAuth, `appDataFolder` y `finanzas.json`.

## Configuración prevista

Repositorio: `taurofinanzas/taurofinanzas.github.io`. Rama separada de preparación: `cloudflare`. La rama `main` y su publicación en GitHub Pages se conservan durante la verificación. Crear dos proyectos Pages vinculados a esa misma rama, con nombres disponibles por confirmar en la cuenta del usuario.

| Ajuste | Web pública | Aplicación |
| --- | --- | --- |
| Framework | Ninguno | Ninguno |
| Directorio raíz | raíz del repositorio | raíz del repositorio |
| Comando | `node web/build-cloudflare.cjs` | `node web/build-cloudflare.cjs` |
| Salida | `web/dist-cloudflare/public` | `web/dist-cloudflare/app` |
| Node | 22 o posterior | 22 o posterior |

Definir en ambos proyectos `TAURO_PUBLIC_URL` y `TAURO_APP_URL` con sus dos orígenes HTTPS reales, sin carpetas. No son secretos. El build rechaza direcciones incompletas o iguales. No usar los dominios `.invalid` de las pruebas para publicar. No configurar previews en ramas ajenas a `cloudflare` por ahora.

El build genera configuración, sitemap, enlaces y redirecciones hacia los nuevos orígenes. El sitio público no contiene la aplicación financiera. La app recibe CSP, prohibición de marcos y COOP compatible con la ventana de Google. Su caché offline cambia cuando cambia el contenido/configuración. Los anuncios se generan apagados, incluso si cambia la configuración fuente.

## Verificación antes de cambiar los accesos existentes

1. Iniciar sesión en la cuenta Cloudflare del usuario. Elegir plan gratuito; no contratar servicios ni agregar tarjeta.
2. Conectar únicamente este repositorio cuando GitHub solicite permisos. Registrar nombres y URLs reales; desplegar ambos proyectos.
3. Verificar HTTPS, cabeceras reales, carga móvil/escritorio, enlaces, privacidad, `ads.txt`, ausencia de archivos privados en la web pública y ausencia de publicidad en la app.
4. Agregar el origen real de la nueva app al cliente Google existente. Confirmar login y Drive con una copia de respaldo; probar Android → web → Android. No crear otro proyecto OAuth.
5. Preparar la transición de quienes tienen datos locales en GitHub. Cambiar de origen no mueve `localStorage`: conservar la app anterior y sus copias hasta completar la transición. No publicar la propuesta cancelada de `legacy-app`.
6. Agregar el nuevo sitio público a AdSense y asignar el mensaje de consentimiento al dominio real. La revisión anterior de github.io no garantiza aprobación del nuevo sitio.
7. Habilitar anuncios mediante un cambio explícito del build solamente después de aprobación de Google, transición y prueba real de aceptar/rechazar/revocar consentimiento. Verificar que no se carguen en la app.

No prometer aprobación publicitaria, ingresos ni sincronización instantánea. El login nuevo y la publicación en Cloudflare aún requieren comprobación real.

Documentación: [múltiples proyectos con el mismo repositorio](https://developers.cloudflare.com/pages/configuration/monorepos/), [build y variables](https://developers.cloudflare.com/pages/configuration/build-configuration/), [cabeceras](https://developers.cloudflare.com/pages/configuration/headers/), [orígenes y popup de Google](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid).
