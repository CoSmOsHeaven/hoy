import { describe, expect, it } from "vitest";
import { nuevoId } from "./ids";

describe("nuevoId", () => {
  it("genera UUID v7", () => {
    expect(nuevoId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("son ordenables por momento de creación", () => {
    const ids = Array.from({ length: 50 }, nuevoId);
    expect([...ids].sort()).toEqual(ids);
  });
});
