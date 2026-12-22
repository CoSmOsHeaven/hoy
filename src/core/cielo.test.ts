import { describe, expect, it } from "vitest";
import { cieloDe, faseLunar, horasDeSol, trazoDeLuna } from "./cielo";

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

/** Luminancia relativa (WCAG). */
function luminancia(color: number[]): number {
  const [r, g, b] = color.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contraste = (a: number[], b: number[]) => {
  const [x, y] = [luminancia(a), luminancia(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe("cieloDe", () => {
  it("de noche hay luna y estrellas; a mediodía, sol en lo alto", () => {
    expect(cieloDe(new Date("2026-12-10T23:30:00+01:00"))).toMatchObject({ estrellas: 1, astro: { tipo: "luna" } });
    const mediodia = cieloDe(new Date("2026-12-10T13:15:00+01:00"));
    expect(mediodia).toMatchObject({ estrellas: 0, astro: { tipo: "sol" } });
    expect(mediodia.astro.altura).toBeGreaterThan(0.95);
  });

  it.each(["2026-12-21", "2026-03-20", "2026-06-21"])("%s: el texto de cada tema se lee a cualquier hora", (dia) => {
    const [a, m, d] = dia.split("-").map(Number);
    let peor = Infinity;
    for (let minuto = 0; minuto < 24 * 60; minuto++) {
      const { claro, oscuro, astro } = cieloDe(new Date(a, m - 1, d, 0, minuto));
      expect(astro.x >= 0 && astro.x <= 1).toBe(true);
      // --texto de estilos.css en cada tema.
      for (const c of claro) peor = Math.min(peor, contraste(c, [29, 29, 31]));
      for (const c of oscuro) peor = Math.min(peor, contraste(c, [245, 245, 243]));
    }
    expect(peor).toBeGreaterThan(5);
  });
});
