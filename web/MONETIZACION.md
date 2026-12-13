# Monetización

**Estado actualizado:** el usuario pidió priorizar y activar la publicidad. La integración está publicada exclusivamente en `tauro-finanzas.pages.dev` y AdSense confirmó Anuncios automáticos ACTIVADO. El sitio sigue bajo revisión; no se confirmaron anuncios pagados ni ingresos. La CMP está publicada y los bloques manuales esperan consentimiento; su prueba real sigue pendiente porque el mensaje aún no apareció en el modo de vista previa oficial. Ver `ACTIVACION-ADSENSE.md` para la configuración, verificación y límites actuales. Las instrucciones posteriores que pedían mantener apagado Cloudflare quedan superadas por esta autorización. No habilitar publicidad en GitHub ni en la app financiera.

## Lo implementado

**AdSense para la web:** cargador configurable y dos posiciones iniciales, una en la portada y otra en las guías. Los espacios permanecen ocultos mientras la integración está desactivada o no tiene configuración válida. No se muestran anuncios de demostración que aparenten ser anunciantes reales.

**Patrocinios directos:** una página pública explica los espacios y permite iniciar una consulta por correo. El visitante abre su cliente de correo; el sitio no envía mensajes automáticamente ni recoge datos de su panel. Se puede acordar una pieza, duración y precio con cada marca y luego publicar el patrocinio identificado.

**Pro:** se conserva la distinción de funciones gratuitas. La contratación de Android no se simula en el navegador. Para ofrecer una suscripción común hace falta verificar derechos de compra con un servicio confiable; no basta una marca en localStorage. Esa integración es una siguiente etapa.

## Activar AdSense

El 13 de diciembre de 2026 se amplió la cuenta existente de AdMob (`pub-7237143913002888`) para usar AdSense para contenido y se registró `taurofinanzas.github.io`. Se publicaron la metaetiqueta de propiedad y `ads.txt` con la línea suministrada por Google. Google confirmó la propiedad y se envió la solicitud de revisión. La aprobación todavía está pendiente. Los anuncios continúan desactivados.

Se crearon dos bloques responsivos de AdSense, configurados sin activar en `sitio/config.js`: **Tauro Web - Portada**, ID `6829102265`, y **Tauro Web - Guias**, ID `1576775585`. El mensaje **Tauro Web - Consentimiento** figura publicado en AdSense, con español como idioma predeterminado e inglés adicional, opciones de aceptar, administrar y rechazar en todas las regiones donde se muestre. El usuario aprobó esta configuración. No se carga todavía la etiqueta publicitaria en el sitio. Antes de activar faltan completar la separación de orígenes y verificar el recorrido real de consentimiento.

1. Dar de alta el sitio en la cuenta AdSense y completar la revisión de propiedad y contenido que solicite Google. La aprobación no está garantizada. [Requisitos de participación](https://support.google.com/adsense/answer/9724?hl=es).
2. Publicar el sitio y el panel en orígenes distintos. En `sitio/config.js`, `workspaceUrl` debe apuntar al panel separado. Los datos financieros no deben almacenarse en el origen que carga anuncios. Si allí funcionó una versión anterior de la app, exportar y migrar esas copias antes de quitarlas del origen público. El cargador bloquea anuncios mientras encuentre esas claves de almacenamiento.
3. Crear los bloques de anuncios web en AdSense. Copiar el identificador `ca-pub-…` de esa cuenta y los identificadores de bloque. Los bloques de AdMob no son bloques web; no se reutilizaron sus IDs.
4. Copiar el código de la CMP certificada configurada en AdSense o de una CMP compatible, antes de `ads.js` en las páginas públicas que muestran anuncios. Esta entrega no inventa una ventana de consentimiento ni una certificación. [Requisitos de CMP de Google](https://support.google.com/adsense/answer/13554116?hl=en).
5. Configurar `client`, `slots.home`, `slots.guide` y `certifiedCmpConfigured` en `sitio/config.js`. Mantener `enabled: false` durante revisión y pruebas. El cargador espera la API TCF y una señal de consentimiento válida; en su configuración conservadora no pide anuncios después de rechazar.
6. Publicar en `ads.txt` la línea exacta de vendedor que suministre AdSense, si corresponde. No confundirla con `app-ads.txt`, que se conserva para AdMob.
7. Revisar privacidad y mensajes con la configuración real de proveedores, probar aceptar/rechazar y verificar la separación de orígenes. La política preparada describe el estado actual y el mecanismo futuro de publicidad. [Contenido de privacidad requerido por AdSense](https://support.google.com/adsense/answer/1348695?hl=es).
8. Tras aprobación y verificación, poner `enabled: true`, construir y publicar. No automatizar visitas ni probar haciendo clic en anuncios reales. [Políticas de AdSense](https://support.google.com/adsense/answer/48182?hl=es).

El cargador bloquea anuncios en localhost, si falta el ID o la CMP y si el panel está en el mismo origen. Una vez habilitado en un origen aislado, carga la etiqueta de AdSense que sirve el mensaje de Google y espera `googlefc.CONSENT_API_READY` y el consentimiento antes de crear los bloques. Se probó el ciclo de aceptación, rechazo y revocación mediante una regresión; falta la prueba real de la CMP. La política de seguridad del panel excluye AdSense. La separación es importante: los scripts ejecutados en una página pueden acceder al almacenamiento de ese origen aunque la app esté en otra carpeta. [API de Privacidad y mensajes de Google](https://developers.google.com/funding-choices/fc-api-docs).

## Cómo evaluar si rinde

Los beta testers ayudan a validar el producto. Para estimar ingresos hace falta observar tráfico real monetizable y la remuneración efectiva de la cuenta.

La relación aritmética es `ingresos estimados = páginas vistas monetizadas ÷ 1.000 × RPM observado`. El RPM, la cobertura y el tráfico todavía no se midieron; esta entrega no promete una cifra de ingresos.

La primera revisión puede mirar las visitas que llegan a las guías, cuántas abren la aplicación, el uso recurrente y el ingreso real de AdSense. No hace falta registrar montos o movimientos de los usuarios para medir el sitio público. Si se agrega analítica, hay que elegirla y declararla antes de activarla.

Las guías y la calculadora crean contenido público útil alrededor de la app. Conviene ampliarlas con preguntas reales de los testers, mantenerlas actualizadas y ofrecer a marcas concretas una propuesta de patrocinio basada en métricas comprobadas. No se enviaron propuestas comerciales en esta tarea.
