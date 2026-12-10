import { describe, expect, it } from "vitest";
import { alternarCasilla, limpiarNotas } from "./notas";

describe("alternarCasilla", () => {
  const md = "Compra:\n- [ ] pan\n- [x] leche\n- huevos";

  it("marca la casilla de esa línea", () => {
    expect(alternarCasilla(md, md.indexOf("- [ ] pan"))).toBe("Compra:\n- [x] pan\n- [x] leche\n- huevos");
  });

  it("desmarca", () => {
    expect(alternarCasilla(md, md.indexOf("- [x] leche"))).toBe("Compra:\n- [ ] pan\n- [ ] leche\n- huevos");
  });

  it("si la línea no tiene casilla, no toca la de otra línea", () => {
    const otra = "- huevos\n- [ ] sal";
    expect(alternarCasilla(otra, 0)).toBe(otra);
  });
});

describe("limpiarNotas", () => {
  it("vacío o solo espacios → sin notas", () => {
    expect(limpiarNotas("  \n ")).toBeNull();
  });

  it("quita lo sobrante del final y respeta el resto", () => {
    expect(limpiarNotas("  sangría\nlínea 2 \n\n")).toBe("  sangría\nlínea 2");
  });
});
