import { describe, expect, it } from "vitest";
import { ajustesDesdeOpciones, describirIntervalo, intervalosDeInsistencia, leerHora, OPCIONES_POR_DEFECTO, opcionesDesdeAjustes } from "./opciones";

describe("leerHora", () => {
  it.each([
    ["09:00", { h: 9, m: 0 }],
    ["9:05", { h: 9, m: 5 }],
    ["23:59", { h: 23, m: 59 }],
    ["24:00", null],
    ["9:60", null],
    ["nueve", null],
  ])("%s", (texto, esperado) => {
    expect(leerHora(texto)).toEqual(esperado);
  });
});

describe("intervalos de insistencia", () => {
  it("conserva el que ya había, en su sitio", () => {
    expect(intervalosDeInsistencia(5)).toEqual([1, 2, 5, 10, 15, 30, 60]);
    expect(intervalosDeInsistencia(7)).toEqual([1, 2, 5, 7, 10, 15, 30, 60]);
  });

  it("se leen seguidos", () => {
    expect([1, 5, 60].map(describirIntervalo)).toEqual(["cada minuto", "cada 5 min", "cada hora"]);
  });
});

describe("opciones ↔ settings", () => {
  it("sin ajustes, los valores por defecto", () => {
    expect(opcionesDesdeAjustes({})).toEqual(OPCIONES_POR_DEFECTO);
  });

  it("lo no válido se queda con su valor por defecto", () => {
    const o = opcionesDesdeAjustes({ hora_tarde: "25:00", insistencia_min: "0", atajo: "  ", tema: "rosa", avisos: "paloma", cuenta_atras: "" });
    expect(o.avisos).toBe("halo");
    expect(o.cuentaAtras).toBe(true);
    expect(o.tema).toBe("sistema");
    expect(o.horaTarde).toEqual(OPCIONES_POR_DEFECTO.horaTarde);
    expect(o.insistenciaMin).toBe(OPCIONES_POR_DEFECTO.insistenciaMin);
    expect(o.atajo).toBe(OPCIONES_POR_DEFECTO.atajo);
  });

  it("ida y vuelta", () => {
    const o = { horaSinHora: { h: 8, m: 30 }, horaManana: { h: 7, m: 0 }, horaTarde: { h: 17, m: 0 }, horaNoche: { h: 22, m: 30 }, insistenciaMin: 10, avisos: "macos" as const, cuentaAtras: false, tema: "oscuro" as const, atajo: "Cmd+Shift+Space" };
    expect(ajustesDesdeOpciones(o)).toEqual({
      hora_sin_hora: "08:30",
      hora_manana: "07:00",
      hora_tarde: "17:00",
      hora_noche: "22:30",
      insistencia_min: "10",
      avisos: "macos",
      cuenta_atras: "0",
      tema: "oscuro",
      atajo: "Cmd+Shift+Space",
    });
    expect(opcionesDesdeAjustes(ajustesDesdeOpciones(o))).toEqual(o);
  });
});
