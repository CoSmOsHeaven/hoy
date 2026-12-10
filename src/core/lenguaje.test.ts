import { describe, expect, it } from "vitest";
import { interpretar } from "./lenguaje";
import { OPCIONES_POR_DEFECTO } from "./opciones";

// Los tests corren con TZ=Europe/Madrid (vite.config.ts).
// Referencia: jueves 10 dic 2026, 12:00 en Madrid (UTC+1).
const ahora = new Date("2026-12-10T12:00:00+01:00");

/** Hora local de Madrid → ISO UTC, para escribir los casos en hora de aquí. */
const madrid = (local: string) => new Date(`${local}+01:00`).toISOString();

describe("ejemplos de docs/producto.md (criterio de terminado de H2)", () => {
  it.each([
    ["comprar pilas", { title: "Comprar pilas", due_at: null, has_time: false, important: false }],
    ["mañana comprar pilas", { title: "Comprar pilas", due_at: madrid("2026-12-11T09:00:00"), has_time: true }],
    ["viernes 17:30 dentista !", { title: "Dentista", due_at: madrid("2026-12-11T17:30:00"), has_time: true, important: true }],
    ["en 20 min sacar la ropa", { title: "Sacar la ropa", due_at: madrid("2026-12-10T12:20:00"), has_time: true }],
    // H2 solo fija la primera ocurrencia; la RRULE llega en H5.
    ["cada lunes 9:00 reunión de equipo", { title: "Reunión de equipo", due_at: madrid("2026-12-14T09:00:00"), has_time: true, repite: true }],
    ["esta tarde revisar PR", { title: "Revisar PR", due_at: madrid("2026-12-10T16:00:00"), has_time: true }],
    ["mañana 10:00 llamar a Pepe !", { title: "Llamar a Pepe", due_at: madrid("2026-12-11T10:00:00"), has_time: true, important: true }],
  ])("%s", (entrada, esperado) => {
    expect(interpretar(entrada, ahora)).toMatchObject(esperado);
  });
});

describe("reglas propias", () => {
  it("'esta tarde' usa la hora configurada", () => {
    const r = interpretar("esta tarde revisar PR", ahora, { ...OPCIONES_POR_DEFECTO, horaTarde: { h: 17, m: 30 } });
    expect(r.due_at).toBe(madrid("2026-12-10T17:30:00"));
  });

  it("pasado mañana", () => {
    expect(interpretar("pasado mañana dentista", ahora)).toMatchObject({
      title: "Dentista",
      due_at: madrid("2026-12-12T00:00:00"),
      has_time: false,
    });
  });

  it("quita los conectores sueltos: 'el', 'a', 'para el'", () => {
    expect(interpretar("comprar pan a las 8", ahora)).toMatchObject({
      title: "Comprar pan",
      due_at: madrid("2026-12-11T08:00:00"),
    });
    expect(interpretar("ver el partido el sábado", ahora).title).toBe("Ver el partido");
    expect(interpretar("informe para el lunes", ahora).title).toBe("Informe");
  });

  it("'y media' y 'menos cuarto'", () => {
    expect(interpretar("cita a las 9 y media", ahora)).toMatchObject({
      title: "Cita",
      due_at: madrid("2026-12-11T09:30:00"),
    });
    expect(interpretar("salir a las 10 menos cuarto", ahora).due_at).toBe(madrid("2026-12-11T09:45:00"));
  });

  it("'por la mañana/tarde/noche' detrás de la fecha", () => {
    expect(interpretar("mañana por la mañana correr", ahora)).toMatchObject({
      title: "Correr",
      due_at: madrid("2026-12-11T09:00:00"),
      has_time: true,
    });
    expect(interpretar("el lunes por la tarde llamar al banco", ahora)).toMatchObject({
      title: "Llamar al banco",
      due_at: madrid("2026-12-14T16:00:00"),
      has_time: true,
    });
  });

  it("'mañana' sin hora usa la hora de las opciones; con hora, la suya", () => {
    const opciones = { ...OPCIONES_POR_DEFECTO, horaManana: { h: 8, m: 15 } };
    expect(interpretar("mañana gimnasio", ahora, opciones).due_at).toBe(madrid("2026-12-11T08:15:00"));
    expect(interpretar("mañana a las 18 gimnasio", ahora, opciones).due_at).toBe(madrid("2026-12-11T18:00:00"));
    expect(interpretar("mañana por la noche cenar", ahora, opciones)).toMatchObject({ has_time: false });
    expect(interpretar("pasado mañana dentista", ahora, opciones)).toMatchObject({ has_time: false });
  });

  it("'a mediodía' tiene hora", () => {
    expect(interpretar("mañana a mediodía comer con Luis", ahora)).toMatchObject({
      title: "Comer con Luis",
      due_at: madrid("2026-12-11T12:00:00"),
      has_time: true,
    });
  });
});

describe("lo que no es una fecha", () => {
  it.each(["llamar a Mar", "llamar a Domingo", "leer 1984", "revisar el PR 120", "pagar 15 euros a Juan"])(
    "%s → Bandeja",
    (entrada) => {
      expect(interpretar(entrada, ahora)).toMatchObject({ due_at: null, title: entrada.charAt(0).toUpperCase() + entrada.slice(1) });
    },
  );

  it("'!!' marca importante e insistente; '!' solo importante", () => {
    expect(interpretar("en 20 min sacar la ropa !!", ahora)).toMatchObject({
      title: "Sacar la ropa",
      important: true,
      insistent: true,
    });
    expect(interpretar("dentista !", ahora)).toMatchObject({ important: true, insistent: false });
  });

  it("un '!' dentro de una palabra no marca importante", () => {
    expect(interpretar("¡hola!", ahora)).toMatchObject({ title: "¡hola!", important: false });
  });

  it("si solo hay fecha, el título es el texto entero", () => {
    expect(interpretar("mañana", ahora).title).toBe("Mañana");
  });
});
