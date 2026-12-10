import { v7 } from "uuid";

/** UUID v7: ordenable por fecha de creación y sin choques entre dispositivos (regla 1). */
export function nuevoId(): string {
  return v7();
}
