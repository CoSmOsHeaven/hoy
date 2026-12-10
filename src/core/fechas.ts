// src/core: lógica compartida en TypeScript puro (regla 5 de compatibilidad).
// Nada de Tauri, SQL ni DOM aquí: este código se reutilizará tal cual en el móvil
// y se prueba con tests unitarios. Aquí irán el parser, el orden de Hoy y la repetición.

/** Timestamp en el formato de la base de datos: ISO 8601 en UTC (termina en "Z"). */
export function aIsoUtc(fecha: Date): string {
  return fecha.toISOString();
}
