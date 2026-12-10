import { describe, expect, it } from "vitest";
import { posicion, rangoDelDia, tinteDeLaHora } from "./dia";

// TZ=Europe/Madrid.
const local = (texto: string) => new Date(`${texto}+01:00`);
const ahora = local("2026-12-10T12:00:00");

describe("rangoDelDia", () => {
  it("de 7 a 23 por defecto", () => {
    const r = rangoDelDia(ahora, []);
    expect(r.inicio).toEqual(local("2026-12-10T07:00:00"));
    expect(r.fin).toEqual(local("2026-12-10T23:00:00"));
  });

  it("se amplía si algo cae fuera", () => {
    const r = rangoDelDia(ahora, [local("2026-12-10T06:30:00"), local("2026-12-10T23:15:00")]);
    expect(r.inicio).toEqual(local("2026-12-10T06:00:00"));
    expect(r.fin).toEqual(local("2026-12-11T00:00:00"));
  });
});

describe("posicion", () => {
  const r = rangoDelDia(ahora, []);
  it.each([
    ["2026-12-10T07:00:00", 0],
    ["2026-12-10T15:00:00", 0.5],
    ["2026-12-10T23:00:00", 1],
    ["2026-12-10T05:00:00", 0],
  ])("%s → %s", (hora, esperado) => {
    expect(posicion(local(hora), r)).toBeCloseTo(esperado);
  });
});

describe("tinteDeLaHora", () => {
  it("neutro a mediodía", () => {
    expect(tinteDeLaHora(local("2026-12-10T13:00:00"))).toBe("rgba(255, 255, 255, 0.000)");
  });

  it("cálido al atardecer", () => {
    expect(tinteDeLaHora(local("2026-12-10T19:00:00"))).toBe("rgba(255, 140, 70, 0.070)");
  });

  it("interpola entre puntos", () => {
    // 7:00 está a mitad de camino entre la noche (6:00) y el amanecer (8:00).
    expect(tinteDeLaHora(local("2026-12-10T07:00:00"))).toBe("rgba(163, 135, 150, 0.065)");
  });
});
