# AgroVision API

API REST del ecosistema **AgroVision**: diagnóstico de plagas, enfermedades y deficiencias foliares del café.
Da servicio al **panel web** (agrónomos y administradores) y a la **app móvil** de los productores.

Proyecto de formación — SENA, Análisis y Desarrollo de Software (ADSO), ficha 3225853.

## Stack

- **NestJS 11** + TypeScript
- **PostgreSQL 16** (Docker) con **TypeORM** y migraciones
- Autenticación por **OTP** (código de 6 dígitos al celular) y **JWT**
- Jest para pruebas unitarias

## Puesta en marcha

### 1. Requisitos

- Node.js 22 o superior
- Docker Desktop

### 2. Variables de entorno

Copia `.env.example` a `.env` y completa los valores:

| Variable | Obligatoria | Descripción |
|---|---|---|
| `DB_HOST`, `DB_PORT` | Sí | Conexión a PostgreSQL (`localhost`, `5432`) |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Sí | Credenciales; el contenedor de Docker se crea con estos mismos valores |
| `JWT_SECRET` | Sí | Secreto para firmar los tokens. **La API no arranca sin él** |
| `PORT` | No | Puerto de la API (por defecto `3000`) |
| `UPLOADS_DIR` | No | Carpeta de archivos subidos (por defecto `./uploads`) |
| `CORS_ORIGINS` | No | Orígenes del panel permitidos, separados por comas y sin barra final (por defecto `http://localhost:5173`) |
| `TRUST_PROXY` | No | Saltos de proxy de confianza, de 0 a 5 (`1` detrás de un túnel o proxy; por defecto `0`) |
| `SMS_PROVIDER` | No | `log` (código por consola, por defecto) o `zavu` (envío real) |
| `MAIL_PROVIDER`, `MAIL_USER`, `MAIL_PASSWORD` | No | Correo de las notificaciones: `log` (consola, por defecto) o `smtp` (Gmail con contraseña de aplicación). Cada persona lo activa en Ajustes (`PUT /notificaciones/correo`) |
| `ZAVU_API_URL`, `ZAVU_API_KEY`, `ZAVU_SENDER_ID`, `ZAVU_CHANNEL` | No | Proveedor de SMS real (ver [Códigos OTP](#códigos-otp)) |
| `MODEL_SIGNING_PRIVATE_KEY` | No | Clave Ed25519 con la que se firman los modelos IA. Sin ella se suben, pero no se pueden publicar (ver [Firma de modelos](#firma-de-modelos)) |

Para generar un `JWT_SECRET` seguro:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Base de datos y migraciones

```bash
docker compose up -d        # levanta PostgreSQL (contenedor Agrovision_DB)
npm i
npm run migration:run       # crea todas las tablas
```

Las **migraciones son la única fuente del esquema** (`synchronize` está desactivado).
Para cambiar una tabla: modifica la entidad y genera una migración nueva:

```bash
npm run migration:generate -- src/database/migrations/NombreDelCambio
```

### 4. Ejecutar

```bash
npm run start:dev    # http://localhost:3000/api
```

El CORS permite por defecto el panel en `http://localhost:5173`. Para abrirlo desde otro origen (por ejemplo un
túnel de VS Code) agrega ese origen, sin barra final, a `CORS_ORIGINS` (varios, separados por comas). Detrás de un
túnel o proxy pon también `TRUST_PROXY=1`, o el límite por IP vería a todos los usuarios como una sola dirección.

### 5. Crear el primer administrador

Por seguridad, **ninguna ruta de la API crea administradores**. El primero se inserta directamente en la base
(con DataGrip o `psql`). El teléfono va con prefijo y sin espacios, igual que lo envía el login:

```sql
INSERT INTO usuarios (id, telefono, rol, estado, fecha_registro)
VALUES (gen_random_uuid(), '+573001234567', 'admin', 'activo', now());
```

## Códigos OTP

En desarrollo los SMS **no se envían**: el código aparece en la consola de la API.

```
[SMS DEV] Código OTP generado para +573001234567: 123456
```

Para enviar SMS o WhatsApp reales pon `SMS_PROVIDER=zavu`, configura `ZAVU_API_KEY` y elige el canal con
`ZAVU_CHANNEL` (`auto`, `sms` o `whatsapp`). Con `SMS_PROVIDER=log` (por defecto) el código solo sale por consola, y
con `NODE_ENV=production` la API se niega a arrancar así.

Reglas del login:

- El código dura **5 minutos**, admite **5 intentos** y se guarda cifrado (hash SHA-256).
- Hay que esperar **30 segundos** entre solicitudes (RF-01.5) y se generan como máximo **5 códigos por hora** por cuenta.
- Los teléfonos se guardan en formato internacional (`+573001234567`); el prefijo debe ser de un país admitido (RF-01.3).
- El rol elegido debe ser el de la cuenta; nunca se cambia desde el login (RF-01.2).
- Un número desconocido solo se registra solo si es de la **app móvil** (productor). Desde el panel se rechaza.
- Cada login abre una **sesión en el servidor** (tabla `sesiones_usuario`). En el panel se cierra tras
  **7 días sin entrar** (RNF-02.2; cada uso reinicia la cuenta, y el administrador puede cambiarlo en Ajustes entre 1 y 30 días); en la app del productor, tras 30 días sin usarla. Así se piden menos códigos por SMS.
- `POST /auth/cerrar-sesion` invalida el token en el servidor (RF-01.8).
- Límite por IP (un mismo Wi-Fi puede ser de muchas personas): 30 solicitudes de código por minuto, 60
  validaciones por minuto y 5 registros de agrónomo cada 10 minutos. Al superarlo responde **429**.

## Arquitectura

Arquitectura **hexagonal** (puertos y adaptadores). Cada módulo sigue la misma estructura:

```
src/modules/<modulo>/
├── domain/
│   ├── entities/              # Entidades puras con las reglas de negocio (sin NestJS ni TypeORM)
│   └── ports/
│       ├── in/                # Contratos de los casos de uso
│       └── out/               # Contratos de persistencia y servicios externos
├── application/use-cases/     # Casos de uso: orquestan el dominio (+ pruebas *.spec.ts)
├── infrastructure/adapters/
│   ├── in/http/               # Controladores y DTOs (validación de entrada)
│   └── out/persistence/       # Entidades y repositorios de TypeORM
└── <modulo>.module.ts
```

Código compartido en `src/common/`:

- `guards/` y `decorators/`: autenticación JWT, roles (`@Roles`) y usuario actual (`@UsuarioActual`)
- `errors/regla-negocio.error.ts`: error del dominio que el filtro global responde como **409**
- `filters/`: formato único de errores `{ statusCode, timestamp, path, metodo, mensaje }`
- `almacenamiento/`: guardado de archivos subidos y validación de su tipo real

## Módulos y endpoints

Todas las rutas llevan el prefijo `/api`. Roles: **admin**, **agronomo** (Profesional), **productor** (app móvil).

### Autenticación

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/auth/solicitar-otp` | Público | Envía el código OTP |
| POST | `/auth/validar-otp` | Público | Valida el código, abre la sesión y entrega el JWT |
| POST | `/auth/cerrar-sesion` | Autenticado | Cierra la sesión en el servidor |

### Solicitudes (RF-03, RF-04)

El **administrador** ve todas las solicitudes. El **agrónomo** solo ve las que tiene asignadas: está para
responder lo que el administrador le delega. En las rutas de una solicitud, si no es suya (asignada a otro
o sin asignar) responde **404**, igual que si no existiera, para no revelar que existe.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/solicitudes` | admin: todas · agronomo: solo las suyas | Página `{ datos, total, pagina, limite }` (como `/detecciones`), con el nombre del productor y ordenada por fecha descendente — RNF-03.1. Parámetros: `pagina` (1), `limite` (20, máx. 100), `estado`, `busqueda` (productor, finca, vereda, municipio o código `SOL-…`), `agronomoId` y `sinAsignar=true` (solo administrador: las **Enviada** sin agrónomo). Al agrónomo siempre se le filtra por su perfil: `agronomoId` y `sinAsignar` se ignoran |
| GET | `/solicitudes/contadores` | admin: todas · agronomo: solo las suyas | `{ total, porEstado: { Pendiente, Enviada, Asignada, Resuelta, Descartada }, sinAsignar }`, todos los estados siempre presentes — RF-03.4, RF-08.2. `sinAsignar` son las **Enviada** sin agrónomo (las que se pueden asignar); para el agrónomo es 0 |
| GET | `/solicitudes/resoluciones` | admin | Resoluciones por tipo y plagas nuevas para el tablero (`?desde=&hasta=` ISO; por defecto los últimos 30 días, máx. 90) — RF-06.5 a RF-06.7 |
| GET | `/solicitudes/:id` | admin · agronomo asignado | Detalle con el nombre del productor |
| GET | `/solicitudes/:id/fotos` | admin · agronomo asignado | Fotos que subió la app (ángulo, orden y si ya está subida) |
| GET | `/solicitudes/:id/fotos/:fotoId` | admin · agronomo asignado | Descarga una foto |
| GET | `/solicitudes/:id/similares` | admin · agronomo asignado | Casos resueltos más parecidos (`?limite=3`, máx. 10) — RF-04.3. El agrónomo no recibe productor, finca, vereda ni municipio de los otros expedientes |
| GET | `/solicitudes/:id/anexos` | admin · agronomo asignado | Anexos de la resolución — RF-04.6 |
| GET | `/solicitudes/:id/anexos/:anexoId` | admin · agronomo asignado | Descarga un anexo |
| PATCH | `/solicitudes/:id/resolver` | agronomo | Resolución del agrónomo asignado; JSON o multipart con hasta 5 anexos (PDF o imagen, campo `anexos`) |
| PATCH | `/solicitudes/:id/asignar` | admin | Asigna o reasigna el caso a un agrónomo activo — RF-08.3 |

Los **casos similares** se calculan por contexto (órgano afectado, cultivo, cercanía y fecha) porque la API
aún no recibe los embeddings del modelo; cuando exista el módulo de detecciones se puede comparar por imagen.

En **resoluciones**, `total` y `porTipo` cuentan las solicitudes **Resuelta** con fecha de resolución en la
ventana (una fila por tipo de resultado, con 0 si no hay). `plagasNuevas` trae el umbral semanal (5), los casos
de **Plaga nueva** de los últimos 7 días, si la alerta está activa, la serie por día y los 50 casos más recientes
de la ventana. Los días se cortan en hora de Colombia: `fecha_resolucion` es `timestamp` sin zona y se guarda en
la hora del proceso de Node, así que el corte no se hace en SQL sino sobre el instante ya leído.

**Alerta de plagas nuevas (RF-06.7):** al resolver una solicitud como **Plaga nueva**, si en los últimos 7 días
hay 5 o más, todos los administradores activos reciben una notificación `alerta_plaga`. Sale una vez por
episodio: no se repite si ya se emitió una en los últimos 7 días. Si la notificación falla, la resolución se
mantiene.

### App móvil del productor

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/v1/review-requests/batch` | productor | Envía un lote de solicitudes; responde con las URLs firmadas para subir cada foto |
| GET | `/v1/review-requests/mine` | productor | Mis solicitudes (`?since=` para sincronizar solo los cambios) |
| PUT | `/v1/uploads/:token` | URL firmada | Sube el binario de una foto |
| POST | `/v1/captures/batch` | productor | Envía un lote de hasta 100 capturas (inferencias del modelo en el teléfono); responde `accepted`, `duplicate` o `rejected` por captura |
| GET | `/public/v1/models/current` | Público | Manifiesto del modelo que le toca al dispositivo (`?appVersion=&deviceId=`); **204** si no hay modelo publicado |
| GET | `/public/v1/models/:version/:artefacto` | Público | Descarga `model`, `labels` o `calibration` de un modelo publicado |

Las rutas `public/` no llevan JWT a propósito: la app no pide inicio de sesión al abrir por primera vez y un
usuario anónimo quedaría congelado en el modelo de fábrica. Las protege el límite por IP y la firma de los modelos.

### Agrónomos (RF-01.6, RF-10)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/agronomos/registro` | Público | Solicitud de acceso con documentos (multipart); queda **pendiente** |
| GET | `/agronomos` | admin | Lista con casos activos de cada uno |
| GET | `/agronomos/me` | agronomo | Perfil propio |
| GET | `/agronomos/:id` | admin | Detalle con documentos |
| GET | `/agronomos/:id/documentos/:documentoId` | admin | Descarga un documento de acreditación |
| PATCH | `/agronomos/:id/validar` \| `desactivar` \| `reactivar` | admin | Cambia el estado de la cuenta |

### Productores (RF-10)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/productores/me` | productor | Completa el perfil tras el primer login |
| GET | `/productores/me` | productor | Perfil propio |
| PATCH | `/productores/me/consentimiento/otorgar` \| `revocar` | productor | Consentimiento de uso de fotos |
| GET | `/productores` | admin | Lista con filtros y búsqueda |
| GET | `/productores/:id` | admin | Detalle |
| PATCH | `/productores/:id/validar` | admin | Valida al productor |
| PATCH | `/productores/:id/consentimiento/revocar` | admin | Revoca el consentimiento (requiere `{ "confirmacion": true }`) |

### Catálogo de plagas (RF-05)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/plagas` | agronomo, admin | Lista con filtros `tipo`, `busqueda` y `conAval` |
| GET | `/plagas/:id` | agronomo, admin | Detalle |
| POST | `/plagas` | agronomo | Crea una ficha (nace sin aval) |
| PATCH | `/plagas/:id` | agronomo | Edita la ficha |
| POST | `/plagas/:id/avales` | agronomo | Aval firmado con la tarjeta del agrónomo autenticado |
| PATCH | `/plagas/:id/protocolo-quimico` | agronomo | Protocolo químico; bloqueado mientras no haya aval |
| POST | `/plagas/:id/foto` | agronomo | Sube la foto de la ficha (multipart, campo `foto`) |

### Mensajería de coordinación (RF-04.9, RF-08.5 a RF-08.7)

Canal interno entre el agrónomo asignado y el administrador; el productor no participa.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/mensajes/pendientes` | agronomo, admin | Contador de mensajes sin leer |
| GET | `/solicitudes/:solicitudId/mensajes` | agronomo, admin | Bitácora del caso |
| POST | `/solicitudes/:solicitudId/mensajes` | agronomo, admin | Envía un mensaje con adjuntos opcionales (multipart); se rechaza si el caso no tiene agrónomo asignado |
| PATCH | `/solicitudes/:solicitudId/mensajes/leidos` | agronomo, admin | Marca los mensajes como leídos |
| GET | `/solicitudes/:solicitudId/mensajes/:mensajeId/adjuntos/:adjuntoId` | agronomo, admin | Descarga un adjunto |

### Permisos de contacto (RF-04.10, RF-08.8)

El teléfono del productor solo se entrega al agrónomo asignado cuando el administrador lo habilita para ese caso.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/solicitudes/:solicitudId/permiso-contacto` | agronomo, admin | Estado del permiso (sin registro responde `habilitado: false`) |
| PATCH | `/solicitudes/:solicitudId/permiso-contacto/otorgar` | admin | Habilita el contacto al agrónomo asignado; se rechaza sin agrónomo o con el caso cerrado |
| PATCH | `/solicitudes/:solicitudId/permiso-contacto/revocar` | admin | Extingue el permiso |
| GET | `/solicitudes/:solicitudId/contacto-productor` | agronomo, admin | Nombre y teléfono del productor; el agrónomo necesita el permiso vigente (**403** si no) |

El permiso queda ligado al agrónomo al que se otorgó: si el caso se **reasigna**, el nuevo evaluador no lo
hereda y el administrador debe otorgarlo de nuevo. Otorgar o revocar avisa al agrónomo en sus notificaciones.

### Modelos IA (RF-09)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/modelos` | admin | Inventario con canal, compatibilidad, métricas y adopción de los últimos 30 días (`?canal=`) |
| GET | `/modelos/:id` | admin | Detalle |
| POST | `/modelos` | admin | Sube un modelo (multipart: `modelo` `.tflite`/`.keras`/`.pt`, `version`, `versionMinApp`, `notas`; opcionales `etiquetasTxt` (labels.txt), `etiquetas` (labels.json) y `calibracion`; con `.tflite` + `etiquetasTxt` queda completo y firmado); entra como **borrador**. Basta con el modelo |
| PUT | `/modelos/:id/artefactos` | admin | Completa un borrador o interno con `etiquetas` (labels.json) y/o `calibracion`; con las dos se valida y se firma el conjunto |
| PUT | `/modelos/:id/metricas` | admin | Precisión, recall y F1 global y por clase (valores de 0 a 1) — RF-09.2 |
| PATCH | `/modelos/:id/canal` | admin | Avanza en el pipeline o lo descontinúa (`{ "canal", "porcentajeCanario" }`) — RF-09.5 |
| PATCH | `/modelos/:id/kill-switch` | admin | Retiro de emergencia; exige `{ "justificacion" }` de al menos 20 caracteres — RF-09.3 |
| GET | `/modelos/:id/auditoria` | admin | Historial inmutable: operador, fecha y causa de cada acción — RF-09.4 |

**Pipeline:** `borrador → interno → canario → produccion`, y desde cualquiera a `descontinuado`. Para llegar a
los teléfonos (canario o producción) el modelo debe ser `.tflite`, con etiquetas, calibración, firma y métricas,
y su versión debe ser **mayor** que la de producción (la app no instala versiones menores). Hay un solo canario y
una sola producción: al promover a producción, la anterior pasa a descontinuada en la misma operación. El canario
llega al porcentaje elegido (1 a 50) según un hash estable del `deviceId`.

Un `.pt` (por ejemplo el Teacher) se puede subir y registrar, pero nunca se publica a la app.

La tabla `auditoria_modelos` tiene un trigger que rechaza cualquier `UPDATE`, `DELETE` o `TRUNCATE`.

Un modelo solo puede pasar a canario o producción cuando es `.tflite` y tiene labels.json, calibración, firma y
métricas. **Subiendo el `.tflite` con su `labels.txt` basta**: el API genera labels.json y calibration.json de un
*modelo simple* (clasificador de una sola salida, sin embedding ni detector de muestras desconocidas, que es lo que
produce el entrenamiento), firma el conjunto y el modelo queda listo para publicar. Las clases conocidas
(Leaf rust, Miner, Phoma, Cerscospora, Healthy, Otras_Enfermedades) se enlazan con las fichas del catálogo de la app.
Si ya tienes labels.json y calibration.json de un modelo completo, súbelos y se usan en lugar de los generados.
Un `.keras` o `.pt` se guarda como referencia y nunca llega a los teléfonos.

#### Firma de modelos

La app verifica cada modelo con una clave pública Ed25519 embebida (`MODEL_SIGNING_PUBLIC_KEY`). Para generar el
par de claves:

```bash
node -e "const k=require('crypto').generateKeyPairSync('ed25519');console.log('MODEL_SIGNING_PRIVATE_KEY='+k.privateKey.export({type:'pkcs8',format:'der'}).toString('base64'));console.log('Pública para la app: '+Buffer.from(k.publicKey.export({format:'jwk'}).x,'base64url').toString('base64'))"
```

La privada va en el `.env` de la API y la pública en la configuración de la app. La firma cubre el conjunto
(modelo + etiquetas + calibración), igual que lo verifica la app.

### Detecciones (RF-07)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/detecciones` | admin | Inferencias de los teléfonos, la más reciente primero (`?pagina=&limite=`) |
| GET | `/detecciones/resumen` | admin | Totales por categoría, divergentes y defectuosas con los mismos filtros |
| GET | `/detecciones/:id` | admin | Detalle |

Filtros: `incluir` y `excluir` (listas separadas por comas de `enfermedad`, `plaga`, `deficiencia`, `sano`,
`no_reconocido`, `otra`) — RF-07.2; `revision=divergente|coincide|sin_revision` — RF-07.3; `defectuosas=true|false`
(confianza de cero) — RF-07.4; `modeloVersion`, `municipio`, `desde` y `hasta`.

La categoría sale del nombre de la clase (`Enfermedad_Roya`, `Plaga_Minador`, `Sana`). La revisión compara la
predicción con la corrección del productor en la app y con la resolución del agrónomo cuando de esa captura salió
una solicitud; si hay ambas, manda la del agrónomo.

### Notificaciones (RF-02.5, RF-02.6)

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/notificaciones` | Todos | Notificaciones del usuario autenticado |
| GET | `/notificaciones/no-leidas` | Todos | Cantidad sin leer |
| PATCH | `/notificaciones/leidas` | Todos | Marca todas como leídas |
| PATCH | `/notificaciones/:id/leida` | Todos | Marca una como leída |

Avisos automáticos ya implementados: solicitud asignada (al agrónomo), permiso de contacto otorgado o revocado,
mensajes nuevos y la **alerta de plagas nuevas** (`alerta_plaga`, a todos los administradores) — RF-06.7.

## Archivos subidos

Se guardan en `UPLOADS_DIR` (fuera del repositorio):

- `publico/`: fotos del catálogo, servidas en `http://localhost:3000/archivos/...`
- `privado/`: documentos de acreditación, fotos de solicitudes, anexos y modelos IA; solo salen por la API

El tipo se valida por el contenido real del archivo (PDF, PNG, JPG o WEBP), no por la extensión.

## Pruebas y calidad

```bash
npm test          # pruebas unitarias de los casos de uso
npm run lint      # ESLint + Prettier
npm run build     # compilación
```

## Pendiente

- Exportación del dataset anonimizado para reentrenar (RF-09.6, RNF-01.3): la app aún no sube la imagen de cada captura
- Cifrado del almacenamiento de la auditoría (RNF-01.2): hoy es inmutable, pero el cifrado depende del disco o del servidor de base de datos
- Endpoint de ajustes del panel
