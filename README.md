# Hoy

App de barra de menú para Mac donde capturas cualquier cosa en menos de 3 segundos con un atajo global y vives el día desde una única lista. Tareas, recordatorios y notas son un mismo tipo de elemento: con fecha es un recordatorio, sin fecha es una tarea, y cualquiera puede llevar una nota.

> "Hoy" es un nombre provisional.

## Estado

| Meta | Qué es | Estado |
| --- | --- | --- |
| Prototipo web | Captura en lenguaje natural, panel Hoy y avisos simulados | Hecho ([`prototipo/`](prototipo/index.html)) |
| H0 · Esqueleto | Tauri 2 + React/TS en la barra de menú, atajo global, SQLite con la migración 001 | Siguiente |
| H1 · Capturar y listar | Modal, capa `repo`, panel Hoy/Bandeja, marcar hecho | Pendiente |
| H2 · Lenguaje natural | chrono-node (es) + reglas propias, previsualización, tests | Pendiente |
| H3 · Avisos | Notificaciones con acciones y programador en Rust | Pendiente |
| H4 · Posponer e insistencia | +10 min, Mañana, modo insistente, opciones | Pendiente |
| H5 · Repetición | "cada lunes 9:00" → RRULE | Pendiente |
| H6 · Ventana y pulido | Bandeja, Próximos, historial, teclado completo, estética | Pendiente |

Después del MVP local: sincronización (Supabase), despliegue y móvil.

## Stack

Tauri 2 · React + TypeScript + Vite · SQLite · chrono-node · rrule.js · Vitest. Supabase en la fase de sincronización.

## Documentación

- [Documento de producto](docs/producto.md): visión, alcance de la v1, flujos, modelo de datos, arquitectura, reglas de compatibilidad, metas y riesgos.
- Versión editable del documento: <https://claude.ai/artifact/M9r7E7dGjpFyHjJh9RjvGc>

## Probar el prototipo

Abre `prototipo/index.html` en el navegador. Pulsa `N` o `⌘K` para capturar.
