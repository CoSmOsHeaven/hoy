import { describe, expect, it } from "vitest";
import { filaAItem, valorASql } from "./filas";

describe("filaAItem", () => {
  it("convierte 0/1 en booleanos y deja los vacíos como null", () => {
    const item = filaAItem({
      id: "a", title: "comprar pilas", notes: null, due_at: null, has_time: 0, tz: "Europe/Madrid",
      important: 1, insistent: false, rrule: null, snoozed_until: null, completed_at: null,
      created_at: "2026-12-10T09:00:00.000Z", updated_at: "2026-12-10T09:00:00.000Z", deleted_at: null,
    });
    expect(item.has_time).toBe(false);
    expect(item.important).toBe(true);
    expect(item.insistent).toBe(false);
    expect(item.notes).toBeNull();
  });
});

describe("lectura de booleanos", () => {
  it("el texto 'false' que dejaba el plugin SQL no se lee como true", () => {
    const base = { id: "a", title: "t", tz: "UTC", created_at: "x", updated_at: "x" };
    expect(filaAItem({ ...base, has_time: "false", important: "true", insistent: 1 })).toMatchObject({
      has_time: false,
      important: true,
      insistent: true,
    });
  });
});

describe("valorASql", () => {
  it("convierte booleanos en 0/1 y deja el resto igual", () => {
    expect([true, false, null, "x", 3].map(valorASql)).toEqual([1, 0, null, "x", 3]);
  });
});
