# Halo

App de barra de menú para Mac donde capturas cualquier cosa en menos de 3 segundos con un atajo global y vives el día desde una única lista. Tareas, recordatorios y notas son un mismo tipo de elemento: con fecha es un recordatorio, sin fecha es una tarea, y cualquiera puede llevar una nota.

> Antes se llamaba "Hoy" (nombre provisional). El identificador interno sigue siendo `com.rzubasti.hoy` para conservar los datos y los permisos de notificaciones.

## Estado

| Meta | Qué es | Estado |
| --- | --- | --- |
| Prototipo web | Captura en lenguaje natural, panel Hoy y avisos simulados | Hecho ([`prototipo/`](prototipo/index.html)) |
| H0 · Esqueleto | Tauri 2 + React/TS en la barra de menú, atajo global, SQLite con la migración 001 | Hecho |
| H1 · Capturar y listar | Modal, capa `repo`, panel Hoy/Bandeja, marcar hecho | Hecho |
| H2 · Lenguaje natural | chrono-node (es) + reglas propias, previsualización, tests | Hecho |
| H2.5 · Diseño y animaciones | Ventanas de cristal redondeadas, pestañas tipográficas, animaciones con Motion, atajo ⌥Space | Hecho |
| H3 · Avisos | Notificaciones con acciones y programador en Rust | Hecho |
| H4 · Posponer e insistencia | Hecho en el aviso, +10 min y Mañana desde el panel, modo insistente (`!!`), opciones | Hecho |
| H5 · Repetición | "cada lunes 9:00" → RRULE, siguiente ocurrencia al completar | Hecho |
| H6 · Panel y pulido | Pestaña Hechas (historial de 30 días), detalle con notas en Markdown, atajos, abrir al iniciar sesión | Hecho |

Después del MVP local: sincronización (Supabase), despliegue y móvil.

## Stack

Tauri 2 · React + TypeScript + Vite · SQLite · chrono-node · Motion · rrule.js · Vitest. Supabase en la fase de sincronización.

## Documentación

- [Documento de producto](docs/producto.md): visión, alcance de la v1, flujos, modelo de datos, arquitectura, reglas de compatibilidad, metas y riesgos.
- [Próximas versiones](docs/proximas-versiones.md): encargo detallado de la 0.5 (avisos) y la 0.6 (calendario, captura con contexto y cierre del día).

## Desarrollo

Requisitos: Node, Rust (`rustup`) y Xcode Command Line Tools.

```sh
npm install
npm run tauri dev   # arranca la app en la barra de menú
npm test            # Vitest
npm run typecheck   # TypeScript de la app, la config y los tests
```

- **Atajo de captura:** `⌥Space` por defecto. Se cambia en Opciones (clic derecho en el icono → Opciones…, o ⌘, en el panel).
- **Base de datos:** `~/Library/Application Support/com.rzubasti.hoy/hoy.db`. Las migraciones están en `src-tauri/migrations/` y se registran en `src-tauri/src/basedatos.rs`.
- **Lenguaje natural:** `src/core/lenguaje.ts` (chrono-node en español + reglas propias). Las horas de "esta tarde" y "esta noche" están en `src/core/opciones.ts`.
- **Avisos:** `src-tauri/src/programador.rs` revisa la base de datos (como mucho cada 30 s) y lanza los avisos de hoy; `avisos_lanzados` evita repetirlos. Lo sin hora avisa a las 9:00. Salen en la tarjeta de Halo (`tarjeta.rs` y `src/ventanas/Aviso.tsx`) o como notificación de macOS (`avisos.rs`), según Opciones; lo que respondes lo aplica el panel.
- **La tarjeta no quita el foco:** es un `NSPanel` no activable creado a mano, al que se muda el contenido de la ventana "aviso" de Tauri. Con una ventana normal, aunque sea `focusable: false`, el clic activa Halo.
- **Cuenta atrás:** `src-tauri/src/cuenta.rs`. Con texto, el icono se ensancha: para colocar algo bajo el anillo, usa `bandeja::anillo`, no el rectángulo del icono.
- **Preaviso:** "avisa 30 min antes" al capturar o con R; "sin preaviso" con R lo quita.
- **Probar sin tocar tus datos:** la app de desarrollo comparte base de datos con la instalada. Con otro identificador usa su propia carpeta: `npm run tauri dev -- --config '{"identifier":"com.rzubasti.hoy.dev"}'`.
- **Tests de Rust:** se pasan con `cargo test` dentro de `src-tauri/`.
- **Capas:** `src/core/` es lógica en TypeScript puro y `src/data/repo.ts` es el único acceso a datos. `src/arquitectura.test.ts` vigila las dos reglas.
- **Panel:** pestañas Hoy, Próximos y Hechas. Hoy incluye al final lo que no tiene fecha (las tareas).
  - ↑↓ moverse · Espacio hecho (en Hechas, reabrir) · P +10 min · M a mañana · R mover a otra fecha (escrita) · I importante · ⌫ borrar · ⌘Z deshacer.
  - ↩ (o doble clic) abre el detalle: título, fecha (clic para cambiarla) y notas en Markdown. Esc vuelve a la lista; ⌘↩ también.
  - Tab/⇧Tab o ⌘1–3 cambian de pestaña · ⌘N abre la captura · ⌘, las opciones · Esc cierra.
- **Luz del día:** el resplandor de la cabecera (`src/core/cielo.ts`, sin ubicación: usa la latitud del centro de la península) y los halos de Hechas (`src/core/halo.ts`) se calculan en local. El vuelo al guardar va en una ventana transparente aparte (`src-tauri/src/vuelo.rs` y `src/ventanas/Vuelo.tsx`).
- **Captura:** Enter guarda y cierra · ⌘Enter guarda y sigue · Tab abre las notas (⌘↩ guarda con ellas) · Esc cancela.
- **Abrir al iniciar sesión:** se activa solo la primera vez que arranca la app instalada; se quita en Opciones. En desarrollo no se toca.
- **Salir:** clic derecho en el icono de la barra → Salir de Halo.

## Instalar y actualizar

- **Instalar:** descarga [Halo.dmg](https://github.com/CoSmOsHeaven/hoy/releases/latest/download/Halo.dmg) y arrastra Halo a Aplicaciones. Solo para Mac con chip de Apple.
- **Primera vez:** la app no está firmada por Apple y macOS la bloquea. Intenta abrirla una vez y ve a Ajustes del Sistema → Privacidad y seguridad → "Abrir igualmente". O desde Terminal: `xattr -dr com.apple.quarantine /Applications/Halo.app`.
- **Actualizaciones:** la app las busca al rato de arrancar y cada 6 horas (o a mano: clic derecho en el icono → Buscar actualizaciones…). Si hay una nueva, avisa y el menú ofrece "Instalar Halo X y reiniciar".

## Publicar una versión

```sh
npm run publicar                     # parche (0.2.1 → 0.2.2); notas = commits desde la anterior
npm run publicar -- menor            # 0.3.0 (o mayor: 1.0.0)
npm run publicar -- 0.5.0 "Notas"    # versión y notas a mano
```

Desde `main` y sin cambios pendientes. Enseña la versión y las notas y pide confirmación. Luego sube la versión, pasa los tests, compila, firma la actualización, crea el `.dmg` y el `latest.json`, hace commit y tag, y publica la release en GitHub. Las apps instaladas la verán en su próxima consulta.

- **La clave privada** está en `~/.tauri/halo.key` (la pública, en `tauri.conf.json`). No está en el repo: guárdala también en un sitio seguro. Sin ella, las apps instaladas no aceptan actualizaciones y habría que reinstalar a mano.
- **`npm run tauri build` a mano** necesita la clave, porque también genera la actualización firmada: `TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/halo.key)" npm run tauri build`.

## Probar el prototipo

Abre `prototipo/index.html` en el navegador. Pulsa `N` o `⌘K` para capturar.
