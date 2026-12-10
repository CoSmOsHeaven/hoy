import { describe, expect, it } from "vitest";
import { filaAItem } from "./filas";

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
