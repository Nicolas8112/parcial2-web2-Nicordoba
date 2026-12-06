# Sistema de Biblioteca — Microservicios (Parcial 2)

**Autor:** Nicolás Córdoba  
**Asignatura:** Desarrollo Web II  
**Proyecto:** Parcial 2 — Arquitectura de Microservicios de Biblioteca  

---

## Descripción general

Solución basada en el sistema de biblioteca del Parcial 1, evolucionada hacia una arquitectura de microservicios compuesta por **API Gateway**, **Servicio Core** (autenticación, socios, libros, préstamos, portadas, reportes y eventos en tiempo real con Socket.IO), **Microservicio de Multas**, **PostgreSQL** y **Redis**, desplegada mediante **Docker Compose**.

## Servicios y puertos

| Servicio | Carpeta | Puerto | Rol |
| :--- | :--- | :--- | :--- |
| **Gateway** | `servicios/gateway` | `4000` | Único punto de entrada público (`http-proxy-middleware`), reenvía `/api`, `/portadas` y `/socket.io` (con upgrade WebSocket), bloquea `/multas` externo (`404`) y expone `GET /salud` verificando `core` y `multas`. |
| **Core** | Raíz del proyecto | `4001` | API principal con Prisma y PostgreSQL, autenticación JWT y RBAC, subida de portadas (`/portadas/<archivo>`), eventos Socket.IO y reporte `/api/reportes/mas-prestados` con caché en Redis. |
| **Multas** | `servicios/multas` | `4002` | Microservicio interno protegido con `x-token-interno` para calcular y consultar multas por retraso (`1000` por día entero de retraso) y exponer `GET /salud`. |
| **PostgreSQL** | — | `5432` (interno) | Base de datos relacional (PostgreSQL 16) con volumen persistente y `healthcheck`. |
| **Redis** | — | `6379` (interno) | Caché en memoria (Redis 7) con TTL de 60 segundos para el reporte de libros más prestados e invalidación al crear préstamos. |

## Política de acceso

| Endpoint / recurso | Acceso | Reglas y comportamiento |
| :--- | :--- | :--- |
| `POST /api/auth/login` | Público | Valida email y contraseña (`400` si faltan o no son válidos); devuelve `401` con mensaje uniforme si las credenciales son incorrectas y emite JWT si son válidas. |
| `POST /api/auth/registro` | Público | Registra un socio con contraseña de mínimo 8 caracteres, ignora rol enviado (asigna `SOCIO`), responde `201` con el socio sin `passwordHash` ni token, y `409` si el correo ya existe. |
| `POST /api/prestamos` | Autenticado (`SOCIO` / `BIBLIOTECARIO`) | Obtiene el socio desde el JWT (`req.usuario.id`, ignorando `socioId` del cuerpo), registra el préstamo, invalida la caché del reporte y emite `prestamo:nuevo` a `bibliotecarios`. |
| `GET /api/prestamos/mios` | Autenticado (`SOCIO` / `BIBLIOTECARIO`) | Devuelve los préstamos del usuario autenticado ordenados del más reciente al más antiguo, incluyendo `libro` (`id`, `titulo`, `autor`). |
| `GET /api/socios/:id/prestamos` | Autenticado | `BIBLIOTECARIO` puede consultar el historial de cualquier socio; un `SOCIO` solo puede ver el propio y recibe `404` si solicita otro `id`. |
| `POST /api/libros` | Solo `BIBLIOTECARIO` | Responde `401` sin token, `403` si el rol es `SOCIO` y `201` si el rol es `BIBLIOTECARIO`. |
| `POST /api/libros/:id/portada` | Solo `BIBLIOTECARIO` | Sube imagen (`image/jpeg`, `image/png` o `image/webp`; máx. 1 MB → `413`, tipo no permitido → `415`, sin archivo → `400`, libro inexistente → `404`, rol no autorizado → `403`) y guarda `/portadas/<archivo>`. |
| `GET /portadas/<archivo>` | Público | Sirve archivos estáticos de portadas (`200` con la imagen). |
| `GET /api/reportes/mas-prestados` | Solo `BIBLIOTECARIO` | Retorna el top 3 de libros por cantidad de préstamos (desempate por `libroId` ascendente), cacheado 60 s en Redis (`"origen": "postgres"` / `"cache"`) con fallback a PostgreSQL. |
| `PATCH /api/prestamos/:id/devolucion` | Autenticado | Marca el préstamo como `DEVUELTO`, calcula `diasRetraso` (`Math.floor`), consulta `POST /multas` (timeout de 3 s; si falla o excede el tiempo, responde con `{ pendiente: true, diasRetraso }`) y emite `prestamo:devuelto` a `socio:<id>`. |
| `/multas` (vía Gateway) | Bloqueado externamente | Responde `404` en el Gateway (`4000`); el microservicio `multas` (`4002`) solo acepta peticiones internas válidas con `x-token-interno`. |
| `GET /salud` (Gateway / Core / Multas) | Público / Salud | Verifica el estado del Gateway, la conexión a PostgreSQL (`SELECT 1`) y la disponibilidad de `core` y `multas`. |
| Socket.IO (`/socket.io`) | Autenticado por handshake | Exige JWT válido en `auth: { token }`; une a `socio:<id>` y, si es `BIBLIOTECARIO`, también a `bibliotecarios`. |

## Cómo levantar el proyecto desde un clon limpio

### 1. Clonar e instalar dependencias

```bash
git clone <URL_DEL_REPOSITORIO>
cd parcial2-web2-Nicordoba
npm install
```

*(Si también necesitas ejecutar los subproyectos por separado fuera de Docker, instala las dependencias dentro de `servicios/multas` y `servicios/gateway`.)*

### 2. Configurar variables de entorno

Copia los archivos `.env.example` correspondientes (en la raíz, `servicios/multas` y `servicios/gateway`) y define tus valores sin subir ningún archivo `.env` a Git:

```bash
cp .env.example .env
```

Asegúrate de que `JWT_SECRET` y `TOKEN_INTERNO` coincidan en los servicios que los comparten.

### 3. Levantar los servicios con Docker Compose

```bash
docker compose up --build -d
```

### 4. Sincronizar el esquema y ejecutar el seed

```bash
docker compose exec core npx prisma db push
docker compose exec core node prisma/seed.js
```

### 5. Comprobar el estado del sistema

```bash
curl -i -s http://localhost:4000/salud
curl -i -s http://localhost:4000/multas
```

## Calidad y buenas prácticas

* **Separación por capas:** rutas y validaciones, controladores (traducción HTTP), servicios (lógica de negocio sin `req`/`res`/`status` HTTP) y un manejador centralizado de errores.
* **Seguridad y control de versiones:** nunca se expone `passwordHash` en respuestas ni se versionan `.env`, `node_modules`, `src/generated` o `uploads`.
