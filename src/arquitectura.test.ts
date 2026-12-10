// Comprueba las reglas 5 y 6 de compatibilidad mirando los imports del código.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, ".");

function ficheros(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? ficheros(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

const codigo = ficheros(SRC)
  .filter((f) => !f.endsWith(".test.ts"))
  .map((f) => ({ ruta: relative(SRC, f), texto: readFileSync(f, "utf8") }));

describe("reglas de arquitectura", () => {
  it("solo src/data/ usa el plugin SQL", () => {
    const infractores = codigo
      .filter((f) => f.texto.includes("@tauri-apps/plugin-sql") && !f.ruta.startsWith("data/"))
      .map((f) => f.ruta);
    expect(infractores).toEqual([]);
  });

  it("src/core/ no depende de Tauri", () => {
    const infractores = codigo
      .filter((f) => f.ruta.startsWith("core/") && f.texto.includes("@tauri-apps/"))
      .map((f) => f.ruta);
    expect(infractores).toEqual([]);
  });
});
