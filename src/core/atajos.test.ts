import { describe, expect, it } from "vitest";
import { atajoDesdePulsacion, teclasDeAtajo, type Pulsacion } from "./atajos";

const pulsar = (code: string, mods: Partial<Pulsacion> = {}): Pulsacion => ({
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  code,
  ...mods,
});

describe("atajoDesdePulsacion", () => {
  it("modificadores + tecla, en orden fijo", () => {
    expect(atajoDesdePulsacion(pulsar("Space", { altKey: true }))).toBe("Alt+Space");
    expect(atajoDesdePulsacion(pulsar("KeyN", { shiftKey: true, metaKey: true }))).toBe("Cmd+Shift+KeyN");
  });

  it("solo modificadores: todavía no es un atajo", () => {
    expect(atajoDesdePulsacion(pulsar("AltLeft", { altKey: true }))).toBeNull();
  });

  it("sin ⌘, ⌃ ni ⌥ no vale (robaría una tecla normal)", () => {
    expect(atajoDesdePulsacion(pulsar("KeyN"))).toBeNull();
    expect(atajoDesdePulsacion(pulsar("KeyN", { shiftKey: true }))).toBeNull();
  });
});

describe("teclasDeAtajo", () => {
  it.each([
    ["Alt+Space", ["⌥", "Espacio"]],
    ["Cmd+Shift+KeyN", ["⇧", "⌘", "N"]],
    ["Ctrl+Alt+Digit1", ["⌃", "⌥", "1"]],
    ["Cmd+Comma", ["⌘", ","]],
  ])("%s", (atajo, esperado) => {
    expect(teclasDeAtajo(atajo)).toEqual(esperado);
  });
});
