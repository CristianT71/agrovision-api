# Pendientes por ajustar

Estado al 2026-11-22. Salen de la primera prueba real del informe en PDF (vuelo `Prueba_Vuelo_001`, 56 archivos,
11 capturas) y del simulacro de producción en `agrovision.sbs`.

## Informe en PDF (flujo 03 y servicio de índices)

Corregido el 2026-12-01 en el flujo 03: la portada distingue las capturas del vuelo de las usadas en los índices, el
texto del mosaico no afirma GPS RTK sin solución fija, no salen nombres internos de los datos, las medianas mal
copiadas se corrigen en código y las observaciones de la foto se presentan como apreciaciones del modelo de visión.
**Falta comprobarlo generando un informe nuevo.**

## Modelo de IA 3.0.0

- Está en producción (la 2.0.0 quedó descontinuada: desde el panel no se vuelve a ella; hay que subir sus archivos
  como una versión nueva, por ejemplo la 3.0.1).
- El `.tflite` float16 acierta 97,0 % en 270 fotos de las 9 clases nuevas (prueba propia); el modelo sin exportar,
  94,5 % en 1.171 fotos. No se ha medido la velocidad en el celular ni las 8 clases de café con el float16.
- Probar con fotos reales, sobre todo **roya** (recall 0,82 en el reporte) y las clases débiles: calcio, fósforo y
  nitrógeno.
- Hormigas sale con 100 % sobre 36 fotos: puede estar inflado por duplicados entre entrenamiento y prueba.

## Catálogo y reglas de zona

- La ficha de **Hormigas (hormigueros)** la redacté yo con conocimiento general: que un agrónomo la revise y la avale.
  Falta completar su nombre científico.
- La ficha de hormigas se creó desde el panel de la nube (no por migración): su UUID cambia entre bases. El enlace con el modelo
  se resuelve por clave (`CLASES_CATALOGO_POR_CLAVE`), pero conviene sembrarla con un UUID fijo en una migración.
- El catálogo de la nube quedó con las 17 fichas que reconoce el modelo 3.0.0 (se borraron `Roya` y `Ojo de Gallo`). El catálogo
  de la PC todavía tiene las 19: igualarlo cuando se prenda el API local.
- Las **reglas de zona** son valores de ejemplo: solo la de roya está activa. Hay que calibrarlas con un agrónomo.
- Las fichas de las 8 deficiencias tienen foto, pero su relación foto-síntoma no está validada por un agrónomo.

## App móvil

- El resultado de una detección muestra nombre, porcentaje y botones, pero **no enlaza a la ficha** con los
  síntomas y el manejo. Agregar un botón "Ver ficha" (cambio en la pantalla de resultado).
- El APK publicado es de **depuración**. Para Google Play hace falta uno firmado con un keystore de lanzamiento.
- El cambio de la prueba de humo (`SmokeTestRunner`) es código de Kevin: avisarle.

## Infraestructura y seguridad

- **Rotar la llave de Fireworks** que se pegó en el chat el 2026-11-20.
- **Cambiar los códigos OTP de demostración** (`OTP_FIJO_*` en el `.env` del servidor) después de las presentaciones.
  Son una contraseña compartida: no usarlos con datos reales.
- El crédito de **Akamai vence el 1 de febrero de 2027**: después empieza a cobrar a la tarjeta (≈ 33,60 USD/mes).
- Falta decidir si el servidor de la nube queda como entorno permanente.
- Almacenamiento externo (R2/B2) para los archivos de la API: hoy van al disco del servidor.
- `local.agrovision.sbs` apunta al túnel de tu PC, pero el API local está apagado.
- Los documentos de `Docs/` y el repositorio raíz no tienen remoto.
