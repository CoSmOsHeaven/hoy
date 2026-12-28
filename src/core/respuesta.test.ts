import { describe, expect, it } from "vitest";
import { interpretar } from "./lenguaje";
import { OPCIONES_POR_DEFECTO } from "./opciones";
import { cuandoAvisa, responder } from "./respuesta";

// TZ=Europe/Madrid (vite.config.ts). Martes 22 dic 2026, 12:00.
const ahora = new Date("2026-12-22T12:00:00+01:00");

describe("responder", () => {
  it.each<[string, string]>([
    ["comprar pilas", "Sin fecha · te espera en Hoy"],
    ["comprar pilas !", "Sin fecha · te espera en Hoy"],
    ["cada lunes 9:00 reunión", "Lunes 28 dic, 09:00 · en 6 días · cada lunes"],
    ["mañana 10:00 llamar a Pepe !", "Miércoles 23 dic, 10:00 · mañana"],
    ["en 20 min sacar la ropa !!", "Martes 22 dic, 12:20 · en 20 min · insistirá"],
    ["esta tarde revisar PR", "Martes 22 dic, 16:00 · en 4 h"],
    ["hoy a las 13:30 comer", "Martes 22 dic, 13:30 · en 1 h 30 min"],
    ["entre semana correr", "Martes 22 dic · hoy · entre semana"],
    ["pagar el alquiler el 1 de cada mes", "Viernes 1 ene 2027 · en 10 días · cada mes, el 1"],
    ["el 15 de junio renovar el DNI", "Martes 15 jun 2027 · en 6 meses"],
    ["mañana 10:00 dentista, avisa 30 min antes", "Miércoles 23 dic, 10:00 · mañana · avisa 30 min antes"],
    ["hoy a las 12:20 dentista, avisa 30 min antes", "Martes 22 dic, 12:20 · en 20 min · avisa solo a su hora"],
    ["el viernes dentista, avisa 30 min antes", "Viernes 25 dic · en 3 días · sin hora no hay preaviso"],
  ])("%s → %s", (texto, esperado) => {
    expect(responder(interpretar(texto, ahora), ahora).join(" · ")).toBe(esperado);
  });
});

describe("cuandoAvisa", () => {
  const opciones = { ...OPCIONES_POR_DEFECTO, horaManana: { h: 10, m: 0 }, horaSinHora: { h: 8, m: 30 } };

  it.each<[string, string]>([
    ["comprar pilas", "Sin fecha: te espera en Hoy, sin aviso"],
    ["mañana comprar pilas", "Avisa mañana a las 10:00"],
    ["el viernes comprar pilas", "Avisa el viernes a las 08:30"],
    ["llamar a Ana esta tarde", "Avisa hoy a las 16:00"],
    ["el 15 de junio renovar el DNI", "Avisa el 15 jun 2027 a las 08:30"],
    ["mañana 11:00 dentista, avisa 30 min antes", "Avisa mañana a las 11:00 y 30 min antes"],
    ["hoy comprar pilas", "No avisa: su hora ya ha pasado"],
    ["hoy comprar pilas !!", "Avisa nada más guardarlo"],
  ])("%s → %s", (texto, esperado) => {
    expect(cuandoAvisa(interpretar(texto, ahora, opciones), ahora, opciones)).toBe(esperado);
  });
});
