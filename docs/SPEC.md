# Family Tree — Especificación del proyecto (v0.1, borrador)

> Estado: **borrador para discusión**. Las secciones marcadas con **[DECIDIR]** son preguntas abiertas.
> Fecha: 2026-12-17

---

## 1. Visión

Una aplicación web donde cualquier persona puede **crear el árbol genealógico de su familia** a partir de una pareja fundadora y **compartirlo por enlace** para que los familiares:

1. Vean quién está en la familia, navegando un árbol **3D vibrante y animado** (three.js).
2. **Se registren** si aún no aparecen, en el lugar correcto del árbol.
3. **Confirmen su asistencia** a una reunión familiar.

Principios de diseño:

- **Cero fricción para el familiar**: abre el enlace, inicia sesión con Google, se encuentra o se registra, confirma asistencia.
- **Exactitud por verificación**: al registrarse, la app genera preguntas de confirmación basadas en hechos del árbol para evitar que alguien se cuelgue de la rama equivocada.
- **Empatía**: muchas personas del árbol (empezando por los fundadores) ya no viven. La app los trata con respeto y calidez, nunca con lenguaje frío o administrativo.
- **Navegación por enfoque, no por zoom**: el usuario nunca hace zoom ni scroll; la cámara viaja de familia en familia.

---

## 2. Roles

| Rol | Quién | Puede |
|---|---|---|
| **Creador / Dueño** | Quien crea el árbol | Todo: editar cualquier persona, aprobar registros, configurar la reunión, gestionar admins |
| **Admin** | Familiares designados por el dueño | Aprobar/rechazar registros, corregir datos |
| **Familiar** | Cualquiera con el enlace que inicia sesión | Ver el árbol, registrarse, reclamar su nodo, registrar a sus hijos menores / pareja, confirmar asistencia |
| **Visitante** | Enlace sin sesión | **[DECIDIR]** ¿Puede ver el árbol sin iniciar sesión, o se exige Google desde el inicio? (Recomendación: exigir sesión; son datos familiares privados) |

---

## 3. Funcionalidades

### 3.1 Autenticación
- Inicio de sesión **solo con Google** (OAuth 2.0 / OpenID Connect).
- Una cuenta de usuario puede estar vinculada a **un nodo-persona** por árbol ("este soy yo").

### 3.2 Creación de árbol
- Asistente inicial: nombre del árbol (p. ej. "Familia Martínez López"), pareja fundadora, fotos opcionales, y marcar si viven o no (ver §5).
- El creador agrega a los hijos de los fundadores (generación 1) para "sembrar" el árbol; el resto lo completan los familiares al registrarse.
- Genera un **enlace de invitación** (token) para compartir por WhatsApp.
- **Límite: 1 árbol por cuenta** (ver §7).

### 3.3 Ver la familia
- Vista 3D principal (§6).
- Vista alterna **lista/directorio** accesible: buscador por nombre, filtros por rama y por estado de asistencia. Necesaria para accesibilidad, dispositivos lentos y para quienes prefieren buscar.

### 3.4 Registro de un familiar (flujo central)

```
Abrir enlace → Login Google → "¿Ya estás en el árbol?"
   ├─ Sí → buscarse → "Este soy yo" → preguntas de verificación → nodo reclamado
   └─ No → "¿Quién es tu papá o tu mamá?" (buscar / navegar)
            → la app detecta la posición genealógica
            → preguntas de verificación
            → datos personales → registro (pendiente o confirmado, ver §4.4)
```

Casos que el flujo debe cubrir:
- **Descendiente directo**: se cuelga de su padre/madre ya existente.
- **Pareja de un descendiente** ("me casé con alguien de la familia"): se vincula como pareja de un nodo existente; las preguntas se hacen sobre el linaje de su pareja.
- **Padre/madre faltante**: si el padre/madre del usuario no está registrado, el usuario puede agregarlo (queda pendiente) y luego colgarse de él. La verificación se hace sobre el abuelo/a que sí existe.
- **Registrar a otros**: un familiar puede registrar a sus hijos (p. ej. menores sin cuenta Google) y a su pareja.
- **Medios hermanos / segundas nupcias**: un hijo pertenece a una *unión* (pareja), no a una persona; así se distinguen hijos de distintas parejas.

### 3.5 Reunión familiar
- El dueño define la reunión: fecha, lugar (con mapa), descripción, fecha límite de confirmación.
- Cada familiar vivo puede confirmar: **Asistiré / No podré / Aún no sé**, número de acompañantes (que no estén en el árbol), notas (alimentación, movilidad).
- Una persona puede confirmar por su núcleo familiar (pareja e hijos).
- Panel para el dueño: totales, por rama, exportar a CSV.
- **[DECIDIR]** ¿Una sola reunión por árbol (MVP) o varias reuniones/eventos?

---

## 4. Motor genealógico

### 4.1 Modelo de datos (simplificado)

```
User        (id, google_sub, email, name, avatar_url, created_at)
Tree        (id, owner_user_id, name, founders_union_id, invite_token, created_at)
TreeMember  (tree_id, user_id, role: owner|admin|member, person_id?)   -- vínculo usuario ↔ nodo
Person      (id, tree_id, given_names, surname_1, surname_2, nickname,
             sex: F|M|X, birth_year?, is_living, passed_year?, memorial_note?,
             photo_url?, status: confirmed|pending|rejected, created_by_user_id)
Union       (id, tree_id, partner_a_id, partner_b_id?, kind: married|partners|unknown,
             status: together|separated|widowed)
Child       (union_id, person_id, kind: biological|adopted|step)
Event       (id, tree_id, title, starts_at, place, map_url, rsvp_deadline)
Rsvp        (event_id, person_id, status: yes|no|maybe, guests, notes, answered_by_user_id)
```

- Los hijos cuelgan de una **Union**, no de una persona. Una unión puede tener un solo integrante conocido (madre o padre soltero / desconocido).
- La **generación** de una persona = distancia desde la unión fundadora (fundadores = 0, hijos = 1, nietos = 2, …). Las parejas que "entran" a la familia heredan la generación de su pareja.
- `sex` se usa **solo** para conjugar parentescos en español (mamá/papá, abuela/abuelo, materna/paterno). `X` produce formas neutras ("tu madre o padre" → "tu progenitor/a"; preferir el nombre).

### 4.2 Detección automática de la posición

Dado el nodo padre/madre `P` que el usuario eligió:

1. Calcular el **camino ascendente** de `P` hasta la unión fundadora: `[P, padre_de_P, abuelo_de_P, …, fundador]`.
2. La generación del usuario es `len(camino)`.
3. Para cada ancestro del camino se calcula su parentesco **relativo al usuario** y el **lado** (materno/paterno), determinado por el sexo del primer eslabón del camino:
   - Gen 1 → *hijo/a* de los fundadores
   - Gen 2 → *nieto/a*
   - Gen 3 → *bisnieto/a*
   - Gen 4 → *tataranieto/a*
   - Gen 5+ → *"descendiente de 5.ª generación"*
4. Mensaje de posición: *"Te registrarás como **nieto/a** de José y Rosa, por la rama de tu mamá, **María**."*

### 4.3 Generación de preguntas de verificación

Objetivo: confirmar con hechos que el usuario se está colgando del lugar correcto, especialmente ante **homónimos** (muy comunes: varias "María Martínez").

Plantillas (ejemplo, usuario nieto por línea materna):

1. **Padre/madre directo:** *"¿Tu mamá es **María Martínez López**?"*
2. **Pareja del padre/madre (si existe):** *"¿Y tu papá es **Carlos Ruiz**?"*
3. **Cada ancestro del camino, subiendo:** *"¿Tu abuela materna fue **Rosa López** 🕯️, quien nos dejó en 1998?"*
4. **Hermanos del padre/madre (tíos), si hay:** *"¿Tus tíos por parte de tu mamá incluyen a **Juan** y **Pedro**?"* — muy eficaz contra homónimos.
5. **Hermanos ya registrados (opcional):** *"¿Eres hermano/a de **Ana Ruiz Martínez**?"*

Reglas:
- Máximo **3–4 preguntas**, priorizando: padre/madre → tíos → abuelo/a → fundador.
- Respuestas **Sí / No**. Cualquier "No" detiene el flujo con un mensaje amable: *"Parece que esta no es tu rama. ¿Quieres buscar de nuevo, o pedir ayuda a un administrador de la familia?"*
- **Pregunta trampa opcional** (**[DECIDIR]**): incluir una pregunta cuya respuesta correcta sea "No" (p. ej. un tío falso de otra rama) para evitar que la gente responda "Sí" a todo sin leer. Puede sentirse desconfiado; recomendación: no en MVP.
- Conjugación empática: se usa **presente** para personas vivas y **pasado + recordatorio cálido** para personas que partieron (§5). Los parentescos no "caducan": *"tu abuela fue Rosa"* solo cuando la frase lo pide; nunca *"tu difunta abuela"*.

### 4.4 Moderación de registros
- **[DECIDIR]** Modo de aprobación:
  - **A)** Registro inmediato si pasa la verificación; los admins pueden corregir después. (Menos fricción.)
  - **B)** Queda **pendiente** hasta que un admin o un familiar cercano ya confirmado (padre/madre, hermano) lo apruebe. (Más exactitud.)
  - Recomendación: **A** para descendientes que pasan la verificación; **B** para nodos nuevos "intermedios" (padres faltantes) y parejas.
- Detección de duplicados: antes de crear, buscar coincidencias por nombre + rama y preguntar *"¿Eres tú alguna de estas personas?"*.

---

## 5. Empatía con quienes ya no están

Lenguaje y presentación:

- **Nunca**: "muerto", "fallecido", "difunto", "estado: inactivo", "+" de lápida rojo, ni pedirle RSVP a alguien que ya partió.
- **Sí**: "En memoria", "Nos dejó en 1998", "Siempre presente", "Partió en 2015".
- Al marcar a alguien: un interruptor suave **"Esta persona ya partió"**, con año opcional y una **nota de recuerdo** opcional ("Le encantaba bailar danzón").
- Símbolo configurable por árbol: 🕯️ vela (predeterminado), 🕊️ paloma, ✿ flor, o ninguno — por respeto a distintas creencias.
- En 3D: los nodos en memoria brillan con una **luz cálida y tenue** (como una estrella o vela), con un leve parpadeo; no se ven "apagados" ni en gris.
- Al enfocar a los fundadores, si ambos partieron: *"José y Rosa — Aquí empezó todo. Su familia sigue creciendo: 87 personas y contando."*
- En la reunión: sección **"Los recordamos"** con quienes partieron, en lugar de excluirlos sin más.
- Si alguien marca a un familiar como "ya partió" y hay usuarios vinculados a ese nodo, confirmar con un mensaje sensible y notificar a admins (evitar errores dolorosos).

---

## 6. Experiencia 3D (three.js)

### 6.1 Concepto: "la familia enfocada"
- En todo momento hay **una unión (pareja) en el centro** de la pantalla.
- Alrededor de ella, en capas de profundidad:
  - **Arriba / al fondo**: los padres de cada integrante de la pareja (dos familias de origen), más pequeños y difuminados por la distancia.
  - **Abajo / al frente**: sus hijos, en arco.
  - **A los lados**: hermanos de los integrantes de la pareja (sus otras ramas), sutiles.
- Se renderiza solo el **vecindario** (±2 generaciones) para mantener rendimiento.

### 6.2 Navegación (sin zoom, sin scroll)
- **Clic/tap en un hijo** → la cámara vuela suavemente hacia abajo y su unión (con su pareja) se convierte en el centro.
- **Clic/tap en un padre/madre** → la cámara sube a la familia de origen.
- **Clic en un hermano** → desplazamiento lateral.
- **Gestos**: deslizar arriba/abajo/lados en móvil; flechas en teclado.
- **Migas de linaje** arriba: `José & Rosa › María & Carlos › Ana` — clic para volver.
- **Botón "Yo"**: vuela al nodo del usuario. **Buscar** → vuela directo a cualquier persona.
- Al tocar una persona (no la unión) se abre una **tarjeta** lateral: foto, nombre, años, nota de recuerdo, estado de asistencia, acciones ("Registrar a mi hijo/a aquí").

### 6.3 Estilo visual
- Vibrante: fondo con degradado profundo y animado, partículas suaves (polen/luciérnagas), niebla de profundidad, *bloom* en los nodos.
- Nodos: retratos circulares (o iniciales con color por rama) sobre discos que flotan; uniones conectadas por "hilos" de luz curvos animados; los hijos "brotan" de la unión.
- Color por **rama** (cada hijo de los fundadores define una rama/color), heredado hacia abajo.
- Transiciones de cámara con easing (GSAP o similar), 600–1000 ms.
- **`prefers-reduced-motion`**: transiciones cortas, sin partículas.
- Modo de bajo rendimiento automático (sin post-procesado) si los FPS caen.

---

## 7. Monetización

### 7.1 Regla de árboles
- Cada cuenta puede crear **1 árbol gratis**.
- **[DECIDIR]** Interpretación de "para lograr eso pago por PayPal". Opciones:
  - **A)** Crear un **2.º árbol o más** requiere pago único por PayPal. *(Interpretación asumida en este borrador.)*
  - **B)** Crear **cualquier** árbol requiere pago por PayPal (sin árbol gratis).
  - Pendiente: precio, si es pago único o suscripción, y si el pago desbloquea 1 árbol extra o ilimitados.
- Participar como familiar en árboles ajenos es **siempre gratis e ilimitado**.

### 7.2 PayPal
- Integración con PayPal Checkout (Orders API v2). La activación del árbol extra se confirma **en el backend vía webhook** (`PAYMENT.CAPTURE.COMPLETED`), nunca solo desde el frontend.
- Tabla `Purchase (id, user_id, paypal_order_id, amount, currency, status, tree_credit_granted)`.

### 7.3 Buy Me a Coffee — mensajes del desarrollador
- Integración ligera: enlace/botón a la página de Buy Me a Coffee del desarrollador (no requiere API).
- **Mensajes humorísticos y empáticos** que aparecen en momentos naturales, nunca bloqueando la tarea:
  - Al terminar de crear el árbol.
  - Al registrarse con éxito.
  - Como "burbuja" ocasional flotando en la escena 3D (una vez por sesión como máximo).
- Ejemplos:
  - *"Por favor… muero de sed ☕ — El desarrollador (¡Apóyame, clic aquí!)"*
  - *"Este árbol no se riega solo 🌱☕ — El desarrollador"*
  - *"Cada café = una rama más de código. — El desarrollador"*
  - *"Tu familia ya tiene 50 integrantes. Yo sigo teniendo 0 cafés. — El desarrollador"*
- Reglas: descartables, con frecuencia limitada, y **nunca** junto a contenido "En memoria" ni en flujos de duelo.
- **[DECIDIR]** ¿Se ocultan los mensajes para quien ya pagó por PayPal o donó?

---

## 8. Privacidad y seguridad
- Árboles **privados por defecto**; acceso solo con enlace de invitación + sesión Google.
- El enlace de invitación se puede **regenerar** (revoca el anterior).
- Datos sensibles (fechas exactas de nacimiento, teléfonos) **no** se piden en MVP; solo año de nacimiento opcional.
- Personas vivas: el dueño puede ocultar fotos/años a no-miembros.
- Derecho a borrarse: un usuario puede desvincularse y pedir la eliminación de su nodo.
- Rate-limit en registro y en preguntas de verificación (evitar adivinar a fuerza bruta).

---

## 9. Arquitectura propuesta **[DECIDIR]**

Propuesta alineada con la experiencia previa (Angular + Tailwind):

| Capa | Propuesta | Alternativa |
|---|---|---|
| Frontend | **Angular 21** + Tailwind 4 + **three.js** (directo) + GSAP | React + react-three-fiber |
| Backend | **NestJS** (TypeScript) REST API | Next.js full-stack, Supabase |
| Base de datos | **PostgreSQL** + Prisma | — |
| Auth | Google OAuth (Passport en NestJS) + JWT en cookie httpOnly | Firebase Auth |
| Pagos | PayPal Checkout + webhooks | — |
| Archivos (fotos) | S3 compatible (Cloudflare R2) | — |
| Hosting | Front en Vercel/Netlify; API + DB en Railway/Render/Fly | — |

Repo propuesto (monorepo):

```
familytree/
├── apps/
│   ├── web/        # Angular + three.js
│   └── api/        # NestJS
├── packages/
│   └── kinship/    # Lógica pura: generación, parentescos, preguntas (TS, con tests)
└── docs/
```

`packages/kinship` es el corazón del producto: lógica pura, compartida entre front y back y fácil de probar con casos reales (homónimos, segundas nupcias, padres desconocidos).

---

## 10. Fases

**Fase 0 — Fundamentos**
- Monorepo, CI, base de datos, login con Google.
- `kinship`: cálculo de generación, parentesco y preguntas, con tests.

**Fase 1 — MVP funcional (sin 3D)**
- Crear árbol (1 por cuenta), enlace de invitación.
- Vista lista/directorio, registro con verificación, reclamar nodo.
- Reunión + confirmaciones + panel del dueño.
- Lenguaje empático completo.
- Mensajes de Buy Me a Coffee.

**Fase 2 — Experiencia 3D**
- Escena three.js con navegación por enfoque, transiciones, estilo visual.
- Tarjetas de persona y registro desde la escena.

**Fase 3 — Monetización y pulido**
- PayPal para árboles adicionales.
- Fotos, exportar CSV, notificaciones, modo bajo rendimiento.

---

## 11. Preguntas abiertas (resumen)

1. ¿PayPal cobra por el 2.º árbol en adelante (A) o por cualquier árbol (B)? ¿Precio y modelo?
2. ¿Se exige login con Google para *ver* el árbol, o solo para registrarse/confirmar?
3. ¿Registro inmediato tras verificación, o aprobación por admin?
4. ¿Una reunión por árbol o varias?
5. ¿Stack: Angular + NestJS (propuesto) o React/Next.js?
6. ¿Incluir pregunta "trampa" en la verificación?
7. ¿Ocultar mensajes de Buy Me a Coffee a quien ya apoyó?
8. ¿Idioma: solo español, o español + inglés desde el inicio?
9. ¿Se modela el árbol solo hacia abajo desde los fundadores (descendientes + parejas), o también se pueden agregar los padres de las parejas que "entran"? (Recomendación MVP: solo descendientes + parejas.)
