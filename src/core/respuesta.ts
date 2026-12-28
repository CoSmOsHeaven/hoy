// La respuesta de la captura: lo que Halo ha entendido y no se ve en lo escrito.
// "Lunes 28 dic, 09:00 · en 6 días · cada lunes".

import { describirCuando, describirDia, describirPreaviso, diasEntre, horaLocal } from "./formato";
import type { Interpretacion } from "./lenguaje";
import type { Opciones } from "./opciones";
import { deRrule, describirRepeticion } from "./repeticion";

/** A partir de aquí, "en 3 meses" dice más que "en 92 días". */
const DIAS_EN_MESES = 60;

function cuantoFalta(fecha: Date, has_time: boolean, ahora: Date): string {
  const dias = diasEntre(ahora, fecha);
  if (dias < 0) return "ya ha pasado";
  if (dias === 0) {
    if (!has_time) return "hoy";
    const minutos = Math.round((fecha.getTime() - ahora.getTime()) / 60_000);
    if (minutos < 0) return "ya ha pasado";
    if (minutos === 0) return "ahora mismo";
    if (minutos < 60) return `en ${minutos} min`;
    const [h, m] = [Math.floor(minutos / 60), minutos % 60];
    return m === 0 ? `en ${h} h` : `en ${h} h ${m} min`;
  }
  if (dias === 1) return "mañana";
  if (dias < DIAS_EN_MESES) return `en ${dias} días`;
  const meses = Math.round(dias / 30.44);
  if (meses < 12) return `en ${meses} meses`;
  const años = Math.round(meses / 12);
  return años === 1 ? "en un año" : `en ${años} años`;
}

/** Las partes de la respuesta, en orden. La primera es la principal. */
export function responder(entendido: Interpretacion, ahora: Date): string[] {
  const partes: string[] = [];
  if (entendido.due_at) {
    const fecha = new Date(entendido.due_at);
    const dia = describirDia(fecha).replace(",", "");
    const año = fecha.getFullYear() === ahora.getFullYear() ? "" : ` ${fecha.getFullYear()}`;
    partes.push(dia + año + (entendido.has_time ? `, ${horaLocal(entendido.due_at)}` : ""));
    partes.push(cuantoFalta(fecha, entendido.has_time, ahora));
  } else {
    partes.push("Sin fecha", "te espera en Hoy");
  }
  const regla = entendido.rrule ? deRrule(entendido.rrule) : null;
  if (regla) {
    const repeticion = describirRepeticion(regla);
    partes.push(repeticion.charAt(0).toLocaleLowerCase("es") + repeticion.slice(1));
  }
  if (entendido.preaviso_sin_hora) partes.push("sin hora no hay preaviso");
  else if (entendido.due_at && entendido.remind_before_min !== null) {
    const preaviso = new Date(entendido.due_at).getTime() - entendido.remind_before_min * 60_000;
    partes.push(preaviso > ahora.getTime() ? `avisa ${describirPreaviso(entendido.remind_before_min)}` : "avisa solo a su hora");
  }
  // Lo importante ya lo dicen el "!" y el anillo; que además insista, no.
  if (entendido.insistent) partes.push("insistirá");
  return partes;
}

/**
 * Cuándo avisará lo escrito si se guarda ahora, con las horas de los ajustes: "Avisa el viernes
 * a las 09:00". Sigue las reglas de src-tauri/src/programador.rs (momentos, llega_tarde y debe_avisar).
 */
export function cuandoAvisa(entendido: Interpretacion, ahora: Date, { horaSinHora }: Pick<Opciones, "horaSinHora">): string {
  const { due_at, has_time, insistent, remind_before_min } = entendido;
  if (!due_at) return "Sin fecha: te espera en Hoy, sin aviso";
  const fecha = new Date(due_at);
  if (!has_time) fecha.setHours(horaSinHora.h, horaSinHora.m, 0, 0);
  if (fecha <= ahora) {
    // Lo de hoy avisa aunque llegue tarde, salvo si la hora la puso Halo.
    const enseguida = diasEntre(ahora, fecha) === 0 && (has_time || insistent);
    return enseguida ? "Avisa nada más guardarlo" : "No avisa: su hora ya ha pasado";
  }
  const iso = fecha.toISOString();
  const dia = describirCuando(iso, false, ahora).toLocaleLowerCase("es");
  const cuando = `Avisa ${diasEntre(ahora, fecha) > 1 ? "el " : ""}${dia} a las ${horaLocal(iso)}`;
  const conPreaviso = has_time && remind_before_min !== null && fecha.getTime() - remind_before_min * 60_000 > ahora.getTime();
  return conPreaviso ? `${cuando} y ${describirPreaviso(remind_before_min)}` : cuando;
}
