// Cómo se enseña una fecha: "Hoy 16:00", "Mañana", "Viernes 17:30", "24 dic".

const formatoHora = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" });
const formatoDiaSemana = new Intl.DateTimeFormat("es-ES", { weekday: "long" });
const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });
const formatoFechaConAño = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });

const mayuscula = (s: string) => s.charAt(0).toLocaleUpperCase("es") + s.slice(1);

/** Días naturales (locales) de `desde` a `hasta`. */
export function diasEntre(desde: Date, hasta: Date): number {
  const a = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const b = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function horaLocal(iso: string): string {
  return formatoHora.format(new Date(iso));
}

export function describirCuando(due_at: string, has_time: boolean, ahora: Date): string {
  const fecha = new Date(due_at);
  const dias = diasEntre(ahora, fecha);
  let dia: string;
  if (dias === 0) dia = "Hoy";
  else if (dias === 1) dia = "Mañana";
  else if (dias === -1) dia = "Ayer";
  else if (dias > 1 && dias < 7) dia = mayuscula(formatoDiaSemana.format(fecha));
  else if (fecha.getFullYear() === ahora.getFullYear()) dia = formatoFecha.format(fecha).replace(".", "");
  else dia = formatoFechaConAño.format(fecha).replace(".", "");
  return has_time ? `${dia} ${horaLocal(due_at)}` : dia;
}

/** Antelación de un preaviso: "30 min antes", "1 h 30 min antes", "1 día antes". */
export function describirPreaviso(minutos: number): string {
  const [d, h, m] = [Math.floor(minutos / 1440), Math.floor((minutos % 1440) / 60), minutos % 60];
  const partes = [d && (d === 1 ? "1 día" : `${d} días`), h && `${h} h`, m && `${m} min`];
  return `${partes.filter(Boolean).join(" ")} antes`;
}

const formatoCabecera = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "short" });

/** Cabecera del panel: "Jueves, 10 dic". */
export function describirDia(fecha: Date): string {
  return mayuscula(formatoCabecera.format(fecha).replace(".", ""));
}

/** Cabecera de un día pasado en Hechas: "Hoy", "Ayer", "Lunes, 7 dic". */
export function describirDiaPasado(fecha: Date, ahora: Date): string {
  const dias = diasEntre(fecha, ahora);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  return describirDia(fecha);
}

const formatoDiaCorto = new Intl.DateTimeFormat("es-ES", { weekday: "short" });

/** Cuándo tocaba algo atrasado, corto para la columna de la hora: "ayer", "lun", "9 dic". */
export function describirAtraso(due_at: string, ahora: Date): string {
  const fecha = new Date(due_at);
  const dias = diasEntre(fecha, ahora);
  if (dias === 1) return "ayer";
  if (dias < 7) return formatoDiaCorto.format(fecha).replace(".", "");
  return formatoFecha.format(fecha).replace(".", "");
}
