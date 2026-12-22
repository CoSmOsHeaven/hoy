import { describe, expect, it } from "vitest";
import { cieloDe, degradado, faseLunar, horasDeSol, luminancia, trazoDeLuna } from "./cielo";

// TZ=Europe/Madrid (vite.config.ts).
describe("horasDeSol", () => {
  it.each([
    ["2026-12-21T12:00:00+01:00", 8 * 60 + 35, 17 * 60 + 51],
    ["2026-06-21T12:00:00+02:00", 6 * 60 + 45, 21 * 60 + 48],
  ])("%s se parece al de Madrid (± 20 min)", (fecha, amanecer, ocaso) => {
    const sol = horasDeSol(new Date(fecha));
    expect(Math.abs(sol.amanecer - amanecer)).toBeLessThan(20);
    expect(Math.abs(sol.ocaso - ocaso)).toBeLessThan(20);
  });
});

describe("faseLunar", () => {
  it("luna llena y luna nueva conocidas (eclipses de 2024 y 2025)", () => {
    expect(Math.abs(faseLunar(new Date("2025-03-14T06:55:00Z")) - 0.5)).toBeLessThan(0.03);
    const nueva = faseLunar(new Date("2024-04-08T18:21:00Z"));
    expect(Math.min(nueva, 1 - nueva)).toBeLessThan(0.03);
  });

  it("la sombra se curva hacia la luz antes de media luna y al revés después", () => {
    expect(trazoDeLuna(0.1, 6)).toMatch(/0 0 1 0 6A.* 0 0 0 0 -6Z$/);
    expect(trazoDeLuna(0.4, 6)).toMatch(/0 0 1 0 6A.* 0 0 1 0 -6Z$/);
    expect(trazoDeLuna(0.9, 6)).toMatch(/0 0 0 0 6A.* 0 0 1 0 -6Z$/);
  });
});

describe("cieloDe", () => {
  it("de noche hay luna y estrellas; a mediodía, sol en lo alto", () => {
    expect(cieloDe(new Date("2026-12-10T23:30:00+01:00"))).toMatchObject({ oscuro: true, estrellas: 1, astro: { tipo: "luna" } });
    const mediodia = cieloDe(new Date("2026-12-10T13:15:00+01:00"));
    expect(mediodia).toMatchObject({ oscuro: false, estrellas: 0, astro: { tipo: "sol" } });
    expect(mediodia.astro.altura).toBeGreaterThan(0.95);
  });

  it.each(["2026-12-21", "2026-03-20", "2026-06-21"])("%s: el texto se lee a cualquier hora", (dia) => {
    const [a, m, d] = dia.split("-").map(Number);
    let peor = Infinity;
    for (let minuto = 0; minuto < 24 * 60; minuto += 1) {
      const fecha = new Date(a, m - 1, d, 0, minuto);
      const cielo = cieloDe(fecha);
      expect(cielo.astro.x).toBeGreaterThanOrEqual(0);
      expect(cielo.astro.x).toBeLessThanOrEqual(1);
      const texto = cielo.oscuro ? 1 : 0;
      for (const color of degradado(fecha)) {
        const l = luminancia(color);
        peor = Math.min(peor, (Math.max(l, texto) + 0.05) / (Math.min(l, texto) + 0.05));
      }
    }
    expect(peor).toBeGreaterThan(3);
  });
});
