# Próximas versiones: 0.5 y 0.6

Encargo para dos agentes, uno por versión. Cada uno lee **"Para los dos"** y su parte.

| Versión | Nombre | Qué trae |
| --- | --- | --- |
| [0.5](#05--avisos-con-alma) | Avisos con alma | Aviso propio, cuenta atrás en la barra y preaviso |
| [0.6](#06--tu-día-completo) | Tu día completo | Calendario en Hoy, captura con contexto y cierre del día |

La 0.4 ("Los planes cambian") ya está en `main`: mover con `R`, deshacer con `⌘Z`, repeticiones con intervalo y series que no se rompen al moverlas.

Lo marcado como **Decidido** viene de la sesión de discovery. Lo marcado como **Propuesta** es el punto de partida recomendado: se puede cambiar si hay un motivo, y se cuenta al entregar. Lo de **Preguntar** lo decide el usuario antes de programar esa parte.

---

## Para los dos

### Qué leer primero

1. [`docs/producto.md`](producto.md): principios, modelo de datos y las 8 reglas de compatibilidad.
2. [`README.md`](../README.md): comandos, atajos y dónde está cada cosa.
3. `src/core/` (lógica pura), `src/data/repo.ts` (único acceso a datos) y `src/ventanas/Panel.tsx`.

### Lo que no se negocia

- **Sin sobreinformación**: ni proyectos, ni etiquetas, ni rachas, ni estadísticas.
- **Todo se puede hacer con el teclado**, y el ratón también funciona.
- **Local primero**: nada depende de la red.
- `src/core/` no importa Tauri, y solo `src/data/` usa el plugin SQL (`src/arquitectura.test.ts` lo vigila).
- Los avisos se recalculan siempre desde la base de datos.
- Toda acción del panel que cambie datos pasa por `hacer()` en `Panel.tsx`, para que `⌘Z` la deshaga.
- Con "reducir movimiento" no hay animaciones. Todo se revisa en claro y en oscuro.
- Código, comentarios, interfaz y commits en español, con el tono del repo.
- **El repositorio es público**: ni datos personales, ni rutas de usuario, ni claves, ni nombres reales en ejemplos.
- Fuera de alcance: sincronización (aparcada) y puente con Recordatorios de Apple (descartado).

### Cuidado con la base de datos real

La app de desarrollo usa el mismo identificador que la instalada y, por tanto, **la misma base de datos**. Arrancar una rama con una migración nueva la aplica a los datos reales, y una versión anterior puede dejar de abrirlos.

Para desarrollar, usa otro identificador:

```sh
npm run tauri dev -- --config '{"identifier":"com.rzubasti.hoy.dev"}'
```

Probado en la 0.5: crea su propia carpeta en `~/Library/Application Support/` y no toca la de `com.rzubasti.hoy`. El atajo global choca si hay otra copia de Halo abierta. Los permisos de macOS también van por identificador.

### Trabajar a la vez

- Un worktree y una rama por versión: `meta-0.5-avisos` y `meta-0.6-dia-completo`, ambas desde `main`.
- **Migraciones**: la `005` es de la 0.5. La 0.6 no debería necesitar ninguna; si la necesita, es la `006`. Una migración que ya esté en `main` no se edita nunca.
- El puerto 1420 es fijo: solo puede haber un `tauri dev` a la vez.
- Ficheros que tocarán los dos: `Panel.tsx`, `Opciones.tsx`, `src/core/opciones.ts`, `estilos.css`, `lib.rs`, `tauri.conf.json`, `capabilities/default.json` y `producto.md`. Cambios pequeños y localizados, sin reordenar lo que ya hay.
- **Se integra primero la 0.5**; la 0.6 hace rebase encima.
- Commits pequeños. Integrar en `main`, subir y publicar (`npm run publicar -- menor`) solo con el sí del usuario.

### Recetas del repo

- **Opción nueva**: `Opciones`, `OPCIONES_POR_DEFECTO`, `CLAVES`, lectura y escritura en `src/core/opciones.ts`; su `Fila` en la pestaña que le toque de `Opciones.tsx`; si la usa Rust, `ajustes_desde` en `programador.rs`. La ventana de Ajustes tiene pestañas (General, Horas, Avisos): un tema nuevo, como el calendario, lleva la suya.
- **Campo nuevo en `items`**: migración, registro en `basedatos.rs`, `item.ts`, `filas.ts`, `crear` y `completar` en `repo.ts` (¿lo hereda la siguiente ocurrencia?) y los elementos de prueba de `halo.test.ts` y `vistas.test.ts`.
- **Ventana nueva**: `tauri.conf.json`, `capabilities/default.json`, el mapa `vistas` de `App.tsx` y, si es de adorno o no debe retener el foco, la excepción de `ventanas::ocultar`.
- **Mostrar sin robar el foco**: `orderFrontRegardless()`, como en `vuelo.rs`. `show()` y `ventanas::mostrar` dan el foco.
- **Icono de la barra**: su rectángulo (`RectIcono`) sirve para centrar el panel y para dirigir el vuelo.

### Terminado significa

- `npm test`, `npm run typecheck`, `npm run build` y, en `src-tauri/`, `cargo test` y `cargo fmt --check` en verde.
- Tests nuevos para toda la lógica pura, en TypeScript y en Rust.
- Interfaz probada de verdad. En la 0.4 funcionó bien esto: Vite con alias que sustituyen `@tauri-apps/*` por un simulador, SQLite en memoria con las migraciones reales (`node:sqlite`) y Chromium sin ventana, haciendo capturas de cada vista. Al simular `listen`, cada suscripción debe ser independiente: React en modo estricto se suscribe dos veces con la misma función.
- Lo nativo (ventanas, permisos, avisos) probado en la app. Si algo no se ha podido probar, se dice.
- `producto.md` y `README.md` al día.

---

## 0.5 · Avisos con alma

**Problema.** macOS solo enseña un botón directo en una notificación, así que hoy el aviso solo tiene Hecho. Posponer exige abrir el panel y pulsar una tecla: demasiado para el momento en que más se necesita.

**Resultado.** Respondes a cualquier aviso con un clic y ves venir lo próximo sin abrir nada.

### 1. Aviso propio

**Decidido.** Una tarjeta de cristal que sale bajo el icono de la barra, con **Hecho**, **+10 min**, **Esta tarde** y **Mañana**.

**Primero, una prueba corta.** De ella depende el resto: una ventana que aparezca **sin quitar el foco** a la app en la que estás y cuyos botones respondan **al primer clic**. Puntos de partida: `focusable: false`, `acceptFirstMouse: true` y el nivel y los espacios de `vuelo::preparar`. Si al hacer clic se activa Halo, habrá que usar un `NSPanel` no activable. Si no sale bien, para y cuéntalo antes de seguir.

**Propuesta de comportamiento**

- Contenido: título, "Hoy, 17:30", marca de importante o insistente y los cuatro botones.
- "Esta tarde" usa `horaTarde`. Si ya ha pasado, el botón es "Esta noche" (`horaNoche`); si también ha pasado, no sale.
- Clic en el título: abre el panel con el elemento seleccionado (el camino que ya usa `accion-aviso` con `abrir`).
- Varios a la vez: una sola tarjeta con el más antiguo y "y 2 más". Al responder, pasa al siguiente.
- Lo normal se retira solo a los 20 s y se queda en Hoy. Con el ratón encima no se retira. Lo insistente se queda hasta que respondas.
- Si se completa, mueve o borra desde el panel, la tarjeta desaparece.
- Suena como ahora: el sonido de alerta de macOS.
- Entrada: la luz del icono baja y se abre en tarjeta, con el lenguaje visual del vuelo.

**Cómo encaja**

- `programador.rs` sigue decidiendo cuándo se avisa; solo cambia a quién llama `lanzar`.
- La tarjeta no escribe en la base: manda la acción al panel, como hace `avisos.rs`, y la aplica `accionesDeAvisos.ts` con el `repo`. Se añaden `posponer`, `tarde` y `manana`.
- Mover algo que se repite conserva su serie: usa `aManana` y `mover` de `src/core/posponer.ts`, no escribas `due_at` a mano.
- Esas acciones deben poder deshacerse con `⌘Z` en el panel.

**Preguntar**

- Una ventana propia **no respeta los modos de concentración** de macOS y se ve al compartir pantalla. Propuesta: opción "Avisos: de Halo / de macOS", con Halo por defecto y las notificaciones de macOS tal como están ahora.
- Con la tarjeta de Halo no queda rastro en el Centro de notificaciones. ¿Importa?

### 2. Cuenta atrás en la barra

**Decidido.** En los últimos 15 minutos antes de algo con hora, junto al icono sale "Dentista · 12 min".

**Propuesta**

- Solo lo próximo de hoy con hora. Si se pospuso, cuenta hasta `snoozed_until`.
- Título recortado a unos 18 caracteres con "…". En el último minuto, "ahora"; desaparece al avisar.
- Interruptor en Ajustes, activado por defecto.
- Se calcula en Rust como función pura con tests y se pone con `set_title` en el icono (`tray_by_id("principal")`), solo si cambia.
- El programador duerme hasta 30 s: suficiente para minutos, pero debe despertar también al empezar la cuenta atrás.

**Ojo.** Con texto, el rectángulo del icono se ensancha. El panel se centra en él y el vuelo apunta a su centro: ambos deben seguir yendo al anillo.

### 3. Preaviso

**Decidido.** "dentista mañana a las 10, avisa 30 min antes".

**Propuesta**

- Se entiende: "avisa(me) N min/horas antes", "N min antes", "media hora antes", "una hora antes" y "un día antes".
- Hoy "avísame 10 min antes de reunión mañana a las 10" se entiende mal (crea algo dentro de 10 minutos). Debe quedar "Reunión", mañana a las 10, con preaviso de 10.
- Migración 005: `remind_before_min INTEGER`, opcional. Lo hereda la siguiente ocurrencia.
- Avisa **dos veces**: el preaviso ("En 30 min") y a su hora. Con `notified_at` basta para distinguirlos: el momento que toca es el último de los dos que ya ha llegado.
- El preaviso no insiste, aunque el elemento sea insistente.
- Si al apuntarlo el momento del preaviso ya ha pasado, solo avisa a su hora.
- Sin hora no hay preaviso: la captura lo dice en la respuesta.
- Al mover con `R` se mantiene. `P` pospone el aviso que toque, sin perder el de la hora.
- Se ilumina en azul en la captura, como las fechas, y se ve en el detalle.

### Terminada cuando

- [ ] Se responde a un aviso con un clic, sin que la app en la que estabas pierda el foco.
- [ ] Funciona con dos pantallas de distinta escala y sobre una app a pantalla completa.
- [ ] Varios avisos a la vez no se pisan, y ninguno se repite al reiniciar.
- [ ] La cuenta atrás aparece, baja y desaparece sin mover el panel ni el vuelo de sitio.
- [ ] El preaviso y el aviso llegan los dos, también tras dormir el Mac.

---

## 0.6 · Tu día completo

**Problema.** Hoy solo enseña lo que apuntas en Halo, no tus reuniones, así que no ves si algo cabe. Y apuntar algo que estás leyendo obliga a copiarlo a mano.

**Resultado.** Hoy es de verdad tu día, y capturar desde cualquier app no hace perder el hilo.

### 1. Calendario en Hoy, solo lectura

**Decidido.** Los eventos salen atenuados entre tus cosas, en su hora. Halo no crea ni cambia eventos.

**Primero, una prueba corta** del permiso con la app **empaquetada**: la firma es ad hoc (`signingIdentity: "-"`) y macOS puede volver a pedirlo en cada actualización. Compila dos versiones seguidas y compruébalo. Si lo pide siempre, cuéntalo antes de seguir: puede que convenga esperar a la firma de Apple.

**Propuesta técnica**

- EventKit desde Rust con `objc2-event-kit` (la 0.3 es de la misma familia que el `objc2-app-kit` del proyecto).
- Texto del permiso, `NSCalendarsFullAccessUsageDescription`, en `src-tauri/Info.plist`. Ese fichero aún no existe; Tauri lo mezcla con el suyo al empaquetar.
- Un comando devuelve los eventos de hoy; se accede desde `src/data/calendario.ts`, no desde la interfaz.
- Se relee al abrir el panel y cuando EventKit avisa de cambios (`EKEventStoreChangedNotification`).
- Los eventos **no se guardan** en la base de datos.

**Propuesta de comportamiento**

- **Desactivado por defecto**. Se activa en Ajustes, y solo entonces se pide el permiso. Si se deniega, se explica cómo darlo en Ajustes del Sistema.
- En Ajustes se elige qué calendarios se ven.
- La fila lleva la hora, una barra fina con el color del calendario en lugar del círculo, y el título en tono suave. Lo pasado se apaga, como lo demás.
- Los eventos de todo el día van en una línea discreta arriba, sin ocupar filas. Los rechazados y los cancelados no salen.
- No cuentan en el número de la pestaña, ni en el anillo de la barra, ni en los halos, y no avisan.
- Las flechas los saltan. Clic: abre Calendario. Si hay enlace de videollamada, un botón para entrar.
- El marcador "ahora" los tiene en cuenta.

**Cómo encaja.** `itemsDeHoy` e `indiceDeAhora` (`src/core/vistas.ts`) trabajan con `Item[]`, y la selección del panel es un índice de esa lista. No metas eventos disfrazados de `Item`: crea en `src/core/` una función pura que mezcle ambas cosas en filas con tipo (`item` o `evento`) y deja la selección solo sobre elementos.

**Preguntar**

- Si el usuario ve bien que solo salgan en Hoy. Propuesta: sí, no en Próximos.

### 2. Captura con contexto

**Decidido.** Seleccionas texto en cualquier app, lo mandas a Halo y se abre la captura con ese texto, y con su enlace si lo hay.

**Propuesta**

- Un **Servicio de macOS** ("Capturar en Halo"): sale en clic derecho → Servicios, admite atajo propio y **no pide permisos**. Leer la selección con el atajo de siempre exigiría Accesibilidad, así que queda fuera.
- Se declara con `NSServices` en `Info.plist` y se atiende desde Rust. Coordina ese fichero con el del calendario. Los servicios solo aparecen con la app instalada, y macOS puede tardar en verlos.
- Texto corto (una línea, hasta unos 120 caracteres): va al campo, seleccionado, para escribir la fecha detrás. Texto largo: la primera frase al campo y todo a las notas, que se abren.
- Si lo que llega es o contiene un enlace, va a las notas como enlace de Markdown.
- **El texto ajeno no debe poner fechas por sorpresa**: "la reunión del lunes" dentro de lo seleccionado no programa nada. Propuesta: solo se interpreta lo que el usuario escriba después.
- Enter guarda y devuelve el foco a la app de la que venías.

**Límite conocido.** Un servicio recibe la selección, no la dirección de la página. Conseguirla del navegador pide permiso de Automatización para cada uno: fuera de esta versión, salvo que el usuario lo pida.

**Cómo encaja.** `Captura.tsx` se limpia cada vez que se abre (`alAbrir`). El texto inicial tiene que llegar sin que esa limpieza lo borre.

### 3. Cierre del día

**Decidido.** Al completar lo último de hoy, el halo del día se dibuja entero en el panel.

**Propuesta**

- Salta cuando se completa lo último con fecha de hoy o anterior y hay al menos una cosa hecha hoy: lo mismo que cierra el anillo de la barra (`estado_del_dia` en `icono.rs`). Lo que no tiene fecha no cuenta.
- Se dibuja trazo a trazo, en el orden en que se hizo, en unos 2 s. Debajo, una línea: "Día completo · 7 cosas". Sin confeti, sin récords y sin comparar con otros días.
- Se quita con cualquier tecla o clic, que además hacen lo suyo. Una vez al día.
- Después, si Hoy está vacío, el estado vacío enseña ese halo en lugar del amanecer.
- Espera a que pase el margen para deshacer (3 s): si se deshace, no hay cierre.
- Si se completa desde el aviso con el panel cerrado, se ve al abrirlo ese mismo día.
- Reutiliza `trazosDe` (`src/core/halo.ts`) y el componente `Halo` de `src/ventanas/Halo.tsx`, que ahora no se exporta.

### Terminada cuando

- [ ] Con el calendario desactivado, no se pide ningún permiso y todo sigue como en la 0.5.
- [ ] Los eventos salen en su sitio, y no afectan a contadores, halos, avisos ni teclado.
- [ ] Denegar o retirar el permiso no rompe nada.
- [ ] Se captura texto desde Safari, Mail y un editor, y el foco vuelve a su sitio.
- [ ] El cierre sale una vez al día, respeta "reducir movimiento" y no aparece si se deshace.

---

## Ideas sin versión

No entran en la 0.5 ni en la 0.6. Se apuntan para no perderlas.

- **Buscar** (`⌘F`), también en lo hecho hace más de 30 días.
- **Atrasadas sin culpa**: a partir de tres, plegadas en "4 de días anteriores", para pasarlas a hoy o soltarlas.
- **Tu año en halos**: mosaico de 365 anillos, exportable como imagen.
- **Próximos con aire**: agrupado por Mañana, Esta semana y Más adelante.
- **Frases que aún no se entienden**: "la semana que viene", "el finde", "a final de mes", "luego", "dentro de media hora", "todas las noches", "de 10 a 11", "cada año" y "el último viernes de cada mes".
