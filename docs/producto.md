# App de tareas y recordatorios: documento de producto

10 dic 2026

## Visión

Una app de barra de menú para Mac donde capturas cualquier cosa en menos de 3 segundos con un atajo global y vives el día desde una única lista. La v1 es 100 % local y de un solo usuario. Sincronización y móvil llegan después, sin rehacer nada.

La idea central es el **elemento único**. No hay tres apps (recordatorios, tareas, notas), hay un solo tipo de elemento que cambia según lo que le añadas:

| Le pones… | Se comporta como… |
| --- | --- |
| Solo texto | Tarea sin fecha: sale al final de Hoy hasta que la completes |
| Texto + fecha (y hora opcional) | Recordatorio, aparece en Hoy y avisa |
| Cualquiera de los dos + descripción | Lleva su nota en Markdown |

Es un proyecto para aprender (Tauri, Rust, sincronización), sin prisa, pero cada meta tiene que dejar algo que se pueda usar de verdad.

## Principios de producto

1. **Capturar primero, organizar después.** Meter algo nunca puede costar más de 3 segundos ni pedir más de un campo.
2. **El día se vive, no se planifica.** No hay ritual de planificación: lo que tiene fecha aparece solo en Hoy y lo que no se hizo sale como atrasado.
3. **Nada de sobreinformación.** Tres vistas (Hoy, Próximos, Hechas), sin proyectos, sin etiquetas, con una sola marca de prioridad.
4. **Teclado primero.** Todo se puede hacer sin ratón. El ratón también funciona.
5. **Local primero.** La app funciona entera sin conexión y los avisos nunca dependen de la red.

## Alcance de la v1

| Área | Qué incluye |
| --- | --- |
| Captura | Atajo global. Modal tipo Spotlight. Lenguaje natural en español ("mañana 10:00 llamar a Pepe !"). Previsualización de lo entendido antes de Enter. |
| Prioridad | Una sola marca: importante sí/no, con `!` al escribir. `!!` además lo hace insistente. |
| Vista Hoy | Orden: atrasadas → con hora (cronológico) → sin hora → sin fecha (tareas, bajo un separador). Lo importante va destacado dentro de cada grupo. |
| Otras vistas | Próximos (fechas futuras) y Hechas (historial). Lo sin fecha no tiene vista propia: va al final de Hoy (se unificó con la antigua Bandeja tras H6). |
| Avisos | Isla negra que crece desde la muesca de la pantalla del Mac (aunque haya otras; sin muesca, flota bajo la barra de menú), sin quitar el foco a la app en la que estés: Hecho, +10 min, Esta tarde y Mañana, con un clic. En Opciones se puede volver a las notificaciones de macOS. Modo insistente opcional por elemento: repite hasta que actúes. |
| Preaviso | "avisa 30 min antes": avisa dos veces, antes y a su hora. |
| Cuenta atrás | En los últimos 15 minutos antes de algo con hora, junto al icono: "Dentista · 12 min". Se quita en Opciones. |
| Fecha sin hora | Avisa a una hora fija, configurable en opciones (9:00 por defecto). |
| Atrasadas | Lo no completado de días anteriores sale arriba en Hoy, marcado como atrasado. |
| Repetición | Cada N horas, diaria, semanal (días concretos) y mensual, con intervalo si hace falta ("cada 2 semanas"), también en lenguaje natural ("cada lunes 9:00"). |
| Mover | `R` abre un campo en la fila y se escribe la nueva fecha ("viernes", "a las 18", "en 2 horas", "sin fecha"). Lo que no se dice se mantiene. |
| Deshacer | `⌘Z` deshace lo último hecho en el panel: borrar, mover, posponer, completar, reabrir o marcar importante. Hasta 20 pasos, mientras la app siga abierta. |
| Completadas | Se tachan, desaparecen a los pocos segundos y quedan en un historial. |
| Notas | Descripción en Markdown dentro de cada elemento. |
| Luz del día | En la cabecera del panel, el sol o la luna dan un resplandor discreto que sigue la hora, la estación y la fase de la luna. Al guardar, el anillo de la captura vuela al icono, que late. Lo entendido se ilumina mientras escribes: azul para el tiempo, naranja para lo importante. Cada día deja en Hechas su halo: un trazo por cosa hecha, a su hora. Con "reducir movimiento" no hay animaciones. |
| Interfaz | Todo en el desplegable de la barra de menú: pestañas Hoy, Próximos y Hechas (historial), y un detalle para las notas. Manejo completo con teclado. Estética minimal con personalidad. |
| Datos | SQLite local. Sin cuenta, sin red. |

## Fuera de la v1

- **Sincronización** con backend propio (Supabase), con cuenta y login.
- **App móvil** (iOS/Android).
- **Despliegue y distribución**: firma y notarización de Apple. (Las actualizaciones automáticas ya están: se adelantaron tras H6.)
- **Notas sueltas o diario**, sin tarea asociada.
- **Repeticiones complejas**: "el último viernes del mes", "cada año".
- **IA para el parser** de fechas, como plan B de chrono.
- **Proyectos, etiquetas, subtareas, compartir.** No están previstos ni para después.

## Flujos principales

### Captura

1. Desde cualquier app, el atajo global abre el modal centrado, con el cursor ya en el campo.
2. Escribes en lenguaje natural: `mañana 10:00 llamar a Pepe !`.
3. Mientras escribes, debajo se ve lo entendido: "Llamar a Pepe · Mañana 10:00 · Importante".
4. `Enter` guarda y cierra. `⌘Enter` guarda y deja el modal abierto para otra. `Tab` abre la descripción. `Esc` cancela.

| Escribes | Resultado |
| --- | --- |
| `comprar pilas` | Tarea sin fecha, al final de Hoy |
| `mañana comprar pilas` | Mañana a la hora de "mañana" de Opciones (9:00 por defecto) |
| `viernes 17:30 dentista !` | Viernes 17:30, importante |
| `en 20 min sacar la ropa` | Hoy, ahora + 20 min |
| `cada lunes 9:00 reunión de equipo` | Semanal, lunes 9:00 |
| `cada lunes y jueves a las 19 gimnasio` | Semanal, lunes y jueves 19:00 |
| `entre semana a las 7:30 correr` | De lunes a viernes, 7:30 (también "de lunes a viernes", "días laborables") |
| `cada día comprar pan` | Diaria, sin hora (también "todos los días", "a diario") |
| `pagar el alquiler el 1 de cada mes` | Mensual, el día 1 (también "cada mes el 15"; "cada mes" a secas usa el día de hoy) |
| `esta tarde revisar PR` | Hoy 16:00 (hora configurable para "esta tarde") |
| `esta noche sacar la basura` | Hoy 21:00 (hora configurable para "esta noche") |
| `a las 5 recoger al niño` | Las 17:00: de la 1 a las 6, sin más, es por la tarde. "De la mañana", "5am" o "05:00" para la madrugada |
| `cada 2 semanas el lunes informe` | Lunes alternos (también "cada 3 días", "cada 2 meses el 15") |
| `dentista mañana a las 10, avisa 30 min antes` | Mañana 10:00, con preaviso a las 9:30 (también "avísame 10 min antes de…", "media hora antes", "un día antes") |
| `cada 8 horas antibiótico` | La primera dentro de 8 h; con "a las 14", a esa hora |

### Revisar el día

1. Clic en el icono de la barra (o un atajo) despliega el panel con Hoy.
2. Arriba, las atrasadas. Luego, lo que tiene hora. Al final, lo que no tiene hora.
3. Flechas para moverse. `Espacio` marca como hecho, `P` pospone, `M` pasa a mañana, `R` mueve a otra fecha, `I` cambia importante, `Supr` borra y `⌘Z` deshace.
4. Tab o ⌘1–3 cambian de pestaña: Próximos y Hechas (lo completado de los últimos 30 días). ↩ abre el detalle de un elemento con sus notas.

### Aviso

1. A su hora, el icono late y la muesca de la pantalla del Mac crece en una isla negra con cuatro botones: **Hecho**, **+10 min**, **Esta tarde** (o **Esta noche**, si la tarde ya ha pasado) y **Mañana**. Responden al primer clic y la app en la que estés no pierde el foco. Al responder dice un momento lo elegido ("Mañana, 9:00") y se recoge.
2. Hecho → se completa. Si se repite, se crea la siguiente ocurrencia. +10 min reprograma el aviso sin cambiar la fecha original. Todo se puede deshacer con `⌘Z` en el panel.
3. Un clic en el título abre el panel con el elemento seleccionado.
4. Varios a la vez: una sola tarjeta con el más antiguo y "+2"; al responder, pasa al siguiente. Lo insistente espera detrás de lo normal, para no taparlo. Si se resuelve desde el panel, la tarjeta se va.
5. Lo normal se retira solo a los 20 s a la vista, los que tarda en vaciarse su anillo (con el ratón encima o la sesión bloqueada no corre el tiempo). No deja rastro en el Centro de notificaciones: el rastro es Hoy.
6. La tarjeta se ve aunque haya un modo de concentración activo y al compartir pantalla. Para evitarlo, "Avisos: de macOS" en Opciones: notificación con un botón, Hecho (macOS esconde en un menú las que tienen más de uno), y un clic en ella abre el panel para `P` o `M`.
7. Si lo ignoras: un elemento normal se queda en Hoy (y pasa a atrasado al cambiar de día). Uno insistente vuelve a avisar cada N minutos hasta que actúes.

## Modelo de datos

Una tabla principal, `items`, guarda todos los elementos. Otra pequeña, `settings`, guarda las opciones.

### items

| Campo | Tipo | Para qué |
| --- | --- | --- |
| `id` | UUID v7 (texto) | Lo genera la app, así que no hay choques entre dispositivos. |
| `title` | texto | Lo que escribiste, ya sin la fecha ni el `!`. |
| `notes` | texto, opcional | Descripción en Markdown. |
| `due_at` | timestamp UTC, opcional | Cuándo toca. Vacío = tarea sin fecha (al final de Hoy). |
| `has_time` | booleano | Distingue "mañana" de "mañana a las 10". |
| `tz` | texto | Zona horaria con la que se creó (Europe/Madrid). |
| `important` | booleano | La marca `!`. |
| `insistent` | booleano | Repite el aviso hasta que actúes. |
| `rrule` | texto, opcional | Repetición en formato iCal: `FREQ=WEEKLY;BYDAY=MO`. |
| `series_due_at` | timestamp UTC, opcional | Se repite y se ha movido: cuándo tocaba según su serie. De ahí sale la siguiente. |
| `series_has_time` | booleano, opcional | Si esa fecha de la serie tenía hora. |
| `previous_id` | UUID, opcional | Se repite: la ocurrencia de la que viene. |
| `snoozed_until` | timestamp UTC, opcional | Próximo aviso si se pospuso. No cambia `due_at`. |
| `remind_before_min` | entero, opcional | Preaviso: avisa también estos minutos antes de su hora. Lo hereda la siguiente ocurrencia. |
| `completed_at` | timestamp UTC, opcional | Vacío = pendiente. |
| `created_at` | timestamp UTC | Alta. |
| `updated_at` | timestamp UTC | Se actualiza en cada cambio. La sincronización lo usa para saber qué cambió. |
| `deleted_at` | timestamp UTC, opcional | Borrado lógico: la fila nunca se elimina. |

### settings

Pares clave-valor: hora por defecto para fechas sin hora (9:00), hora de "esta tarde" (16:00) y de "esta noche" (21:00), intervalo de insistencia (5 min), avisos (de Halo o de macOS), cuenta atrás (sí), atajo global.

### avisos_lanzados

Estado local de cada dispositivo, que no se sincroniza: `item_id` y `notified_at` (UTC, último aviso lanzado). Evita repetir avisos al reiniciar la app y sirve para posponer y para el modo insistente. No va como columna de `items` porque cambiarla movería `updated_at` y la sincronización lo tomaría por una edición.

### Reglas que se derivan

- **Atrasado** = `due_at` anterior a hoy y `completed_at` vacío. Se calcula, no se guarda.
- **Repetición**: al completar una ocurrencia, esa fila queda completada y se crea una nueva con la siguiente fecha según la `rrule`: la siguiente posterior a su día que no haya pasado ya. Si se completa con retraso, las ocurrencias perdidas no se crean. Los intervalos se cuentan desde la fecha de la serie.
- **Mover algo que se repite** (`M` o `R`) cambia solo esa vez; la serie sigue igual. Para cambiar la serie se escribe la repetición nueva ("cada martes").
- **Reabrir algo que se repite** borra la siguiente ocurrencia si está intacta. Si ya se tocó o se completó, la serie sigue por ella y lo reabierto deja de repetirse.
- **Sin hora y apuntado o movido después de la hora por defecto**: ese día no avisa (salvo lo insistente), porque lo acabas de escribir.
- **Su hora** = `due_at`, o la fecha a la hora por defecto si `has_time` es falso.
- **Momentos en los que avisa**: su hora y, si tiene preaviso, también esos minutos antes. Posponer cambia el que toque: hasta después de su hora la sustituye; hasta antes, sustituye al preaviso y el de su hora se mantiene.
- **El preaviso** no insiste aunque el elemento sea insistente, y se salta si al apuntarlo o moverlo ya había pasado.
- **Se avisa** cuando el último momento que ha llegado, es de hoy y no se ha avisado desde entonces (`notified_at` anterior a ese momento). Lo de días anteriores no se avisa al arrancar: ya sale como atrasado en Hoy.

## Arquitectura y stack

Tres capas: interfaz en React, lógica compartida en TypeScript puro y núcleo en Rust con SQLite. La interfaz solo toca los datos a través de la capa repo.

```mermaid
flowchart TB
  subgraph UI["Interfaz · React + TypeScript"]
    modal["Modal de captura"]
    panel["Panel de la barra"]
    opciones["Opciones"]
  end
  logic["Lógica compartida (TS puro)<br/>parser · orden de Hoy · repetición"]
  repo["Capa repo<br/>único acceso a los datos"]
  supa["Supabase (fase 2)"]
  subgraph CORE["Núcleo · Rust (Tauri 2)"]
    db["SQLite"]
    sched["Programador de avisos"]
    notif["Tarjeta de Halo<br/>o notificación de macOS"]
  end
  UI --> logic
  UI --> repo
  repo -.-> supa
  repo --> db
  db --> sched --> notif
```

| Pieza | Elección | Por qué |
| --- | --- | --- |
| Contenedor de app | Tauri 2 | Binario ligero, atajos globales, barra de menú y notificaciones. Compila también para iOS/Android. |
| Interfaz | React + TypeScript + Vite | Stack conocido. |
| Base de datos | SQLite (plugin SQL de Tauri) | Local, sin servidor, con migraciones. |
| Parser de fechas | chrono-node (es) + reglas propias | Instantáneo y sin conexión. Se puede probar con tests. |
| Repetición | Módulo propio (`src/core/repeticion.ts`) | Escribe y lee RRULE de iCal. Para lo que cubre la v1 basta con unas decenas de líneas, y calcula en hora local sin los rodeos de zona horaria que pide rrule.js. Si llegan las repeticiones complejas, se cambia por rrule.js sin tocar los datos. |
| Tests | Vitest | Para la lógica compartida. |
| Backend (fase 2) | Supabase | Postgres + login. |

## Reglas de compatibilidad futura

| # | Regla | Qué habilita después |
| --- | --- | --- |
| 1 | IDs UUID v7 generados en la app, nunca autoincrementales. | Varios dispositivos creando elementos sin choques. |
| 2 | `created_at`, `updated_at` y `deleted_at` en cada fila. Borrar = marcar. | Saber qué cambió y qué se borró desde la última sincronización. |
| 3 | Horas en UTC + `has_time` + `tz`. | Mismo elemento correcto en otro dispositivo o zona horaria. |
| 4 | Repetición como RRULE (iCal). | Postgres, móvil y calendarios lo entienden sin traducción. |
| 5 | Parser, orden de Hoy y repetición en TypeScript puro, sin Tauri ni SQL. | Reutilizarlos tal cual en el móvil. Se prueban con tests unitarios. |
| 6 | Acceso a datos solo a través de una capa propia (`repo.items.*`). | Añadir la cola de sincronización sin tocar la interfaz. |
| 7 | Migraciones numeradas desde el día 1, con tipos que también existan en Postgres. | Crear el esquema de Supabase espejo del local. |
| 8 | Los avisos se recalculan siempre desde la base de datos local. | Cuando llegue un cambio sincronizado, basta con reprogramar. |

Queda fuera a propósito, porque se añade después sin romper nada: `user_id`, login y la cola de cambios pendientes de sincronizar.

## Metas del MVP local

| Meta | Qué se construye | Terminada cuando… |
| --- | --- | --- |
| **H0 · Esqueleto** | Proyecto Tauri 2 + React/TS. Icono en la barra de menú, sin icono en el Dock. Atajo global que abre una ventana vacía. SQLite con la migración 001. | El atajo abre y cierra el modal desde cualquier app. |
| **H1 · Capturar y listar** | Modal de captura (solo texto). Capa `repo`. Panel Hoy/Bandeja. Marcar hecho y borrar. | Usas la app a diario como lista de tareas. |
| **H2 · Lenguaje natural** | Parser con chrono-node (es) + reglas propias. Previsualización en vivo. Tests unitarios con los ejemplos. | Todos los ejemplos de la tabla de captura pasan sus tests. En "cada lunes 9:00" solo se reconoce la primera ocurrencia (próximo lunes 9:00); la `rrule` llega en H5. |
| **H3 · Avisos** | Primero, la prueba de las notificaciones con acciones. Luego, el programador de avisos en Rust. Aviso a hora por defecto. | Un recordatorio avisa a su hora con la app en segundo plano. |
| **H4 · Posponer e insistencia** | Hecho en el aviso; +10 min y Mañana desde el panel. Modo insistente (`!!`). Pantalla de opciones con el atajo configurable. | Respondes a un aviso sin abrir la app. |
| **H5 · Repetición** | Parser de "cada…" a RRULE (H2 ya deja la fecha de la primera ocurrencia). Siguiente ocurrencia al completar. Tests. | "cada lunes 9:00" se crea, avisa y se regenera. |
| **H6 · Panel y pulido** | Historial como pestaña Hechas (30 días) y detalle con notas en Markdown, todo dentro del panel: no hay ventana completa (decidido en H6). Todos los atajos. Estética final y modo oscuro. Arranque al iniciar sesión. | Cubre todo el alcance de la v1. |

## Fases posteriores

1. **Sincronización (Supabase).** Esquema Postgres espejo del local, login de un solo usuario y una cola de cambios en la capa `repo`. Gana el cambio más reciente por `updated_at`; los borrados viajan como `deleted_at`.
2. **Despliegue.** Firma y notarización de Apple, para que macOS abra la app sin avisos. Las actualizaciones automáticas ya funcionan: el updater de Tauri consulta un `latest.json` en GitHub Releases y solo instala lo firmado con la clave propia (`scripts/publicar.sh`).
3. **Móvil.** Tauri 2 para iOS/Android, reutilizando parser, orden y repetición.

## Riesgos y preguntas abiertas

| Riesgo | Impacto | Plan |
| --- | --- | --- |
| El plugin de notificaciones de Tauri no da acciones en escritorio macOS. | El flujo de aviso pierde su gracia. | Probar al inicio de H3. Si falla: código nativo en Rust (UserNotifications) o una ventanita flotante propia. |
| macOS duerme o cierra la app y se pierden avisos. | Avisos que no llegan. | Al despertar o arrancar, recalcular desde la base de datos y lanzar los vencidos. |
| chrono-node no cubre bien algunas expresiones en español. | Fechas mal entendidas. | Previsualización, reglas propias y tests con frases reales. |
| `⌘⇧N` lo usa Finder para "Nueva carpeta". | El atajo pisa otra función. | Atajo configurable. Elegir uno libre por defecto. |

- [x] Nombre de la app: **Halo**, como el anillo del icono de la barra. El identificador sigue siendo `com.rzubasti.hoy`.
- [x] Atajo por defecto: ⌥Space (configurable en H4).
- [x] Intervalo por defecto del modo insistente: 5 min (configurable en Opciones).
- [x] "Mañana" usa una hora configurable en Opciones, 9:00 por defecto: al capturar "mañana" sin hora y al pulsar `M`.
