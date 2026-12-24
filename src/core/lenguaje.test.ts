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
    ["cada lunes 9:00 reunión de equipo", { title: "Reunión de equipo", due_at: madrid("2026-12-14T09:00:00"), has_time: true, rrule: "FREQ=WEEKLY;BYDAY=MO" }],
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
    expect(interpretar("pasado mañana dentista", ahora, opciones)).toMatchObject({ has_time: false });
  });

  it("'esta noche' y 'por la noche' usan la hora de las opciones", () => {
    expect(interpretar("esta noche sacar la basura", ahora)).toMatchObject({
      title: "Sacar la basura",
      due_at: madrid("2026-12-10T21:00:00"),
      has_time: true,
    });
    const opciones = { ...OPCIONES_POR_DEFECTO, horaNoche: { h: 22, m: 30 } };
    expect(interpretar("mañana por la noche cenar", ahora, opciones).due_at).toBe(madrid("2026-12-11T22:30:00"));
  });

  it("'esta noche' cuando su hora ya pasó: hoy, sin hora", () => {
    const tarde = new Date("2026-12-10T23:00:00+01:00");
    expect(interpretar("esta noche sacar la basura", tarde)).toMatchObject({ due_at: madrid("2026-12-10T00:00:00"), has_time: false });
  });

  it.each([
    ["a las 5 recoger al niño", "2026-12-10T17:00:00"],
    ["a la 1 comer", "2026-12-10T13:00:00"],
    ["a las 5 y media recoger al niño", "2026-12-10T17:30:00"],
    ["a la 1 menos cuarto comer", "2026-12-10T12:45:00"],
    ["mañana a las 5 café", "2026-12-11T17:00:00"],
    ["el viernes a las 5 café", "2026-12-11T17:00:00"],
    ["hoy a las 5 café", "2026-12-10T17:00:00"],
    ["a las 9 de la noche cenar", "2026-12-10T21:00:00"],
    ["a las 8 de la tarde cenar", "2026-12-10T20:00:00"],
    ["a las 5 de la mañana vuelo", "2026-12-11T05:00:00"],
    ["a las 5 y media de la mañana vuelo", "2026-12-11T05:30:00"],
    ["mañana a las 2 de la madrugada copia", "2026-12-11T02:00:00"],
    ["a las 05:00 vuelo", "2026-12-11T05:00:00"],
    ["5am vuelo", "2026-12-11T05:00:00"],
    ["a las 7 correr", "2026-12-11T07:00:00"],
    ["en 15 horas mirar el horno", "2026-12-11T03:00:00"],
  ])("la hora que quieres decir: %s", (texto, esperado) => {
    const r = interpretar(texto, ahora);
    expect(r.due_at).toBe(madrid(esperado));
    expect(r.title).toMatch(/^(Recoger al niño|Comer|Café|Cenar|Vuelo|Copia|Correr|Mirar el horno)$/);
  });

  it("si la tarde también ha pasado, mañana por la tarde", () => {
    expect(interpretar("a las 5 llamar", new Date("2026-12-10T18:00:00+01:00")).due_at).toBe(madrid("2026-12-11T17:00:00"));
  });

  it("'el lunes que viene'", () => {
    expect(interpretar("el lunes que viene dentista", ahora)).toMatchObject({ title: "Dentista", due_at: madrid("2026-12-14T00:00:00") });
    expect(interpretar("el lunes que viene a las 18:30 dentista", ahora)).toMatchObject({ title: "Dentista", due_at: madrid("2026-12-14T18:30:00") });
    expect(interpretar("preparar la semana que viene", ahora)).toMatchObject({ title: "Preparar la semana que viene", due_at: null });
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
    "%s → sin fecha",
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

describe("repetición", () => {
  // Jueves 10 dic 2026, 12:00.
  it.each<[string, string, string, boolean, string]>([
    ["cada día comprar pan", "FREQ=DAILY", "2026-12-10T00:00:00", false, "Comprar pan"],
    ["todos los días a las 8 pastilla", "FREQ=DAILY", "2026-12-11T08:00:00", true, "Pastilla"],
    ["tomar vitaminas a diario", "FREQ=DAILY", "2026-12-10T00:00:00", false, "Tomar vitaminas"],
    ["cada lunes 9:00 reunión de equipo", "FREQ=WEEKLY;BYDAY=MO", "2026-12-14T09:00:00", true, "Reunión de equipo"],
    ["todos los martes yoga", "FREQ=WEEKLY;BYDAY=TU", "2026-12-15T00:00:00", false, "Yoga"],
    ["cada lunes y jueves a las 19 gimnasio", "FREQ=WEEKLY;BYDAY=MO,TH", "2026-12-10T19:00:00", true, "Gimnasio"],
    ["regar cada lunes, miércoles y sábado", "FREQ=WEEKLY;BYDAY=MO,WE,SA", "2026-12-12T00:00:00", false, "Regar"],
    ["entre semana a las 7:30 correr", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "2026-12-11T07:30:00", true, "Correr"],
    ["de lunes a viernes fichar", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "2026-12-10T00:00:00", false, "Fichar"],
    ["cada fin de semana limpiar", "FREQ=WEEKLY;BYDAY=SA,SU", "2026-12-12T00:00:00", false, "Limpiar"],
    ["cada semana el viernes compra", "FREQ=WEEKLY;BYDAY=FR", "2026-12-11T00:00:00", false, "Compra"],
    ["cada semana sacar la basura", "FREQ=WEEKLY;BYDAY=TH", "2026-12-10T00:00:00", false, "Sacar la basura"],
    ["pagar el alquiler el 1 de cada mes", "FREQ=MONTHLY;BYMONTHDAY=1", "2027-01-01T00:00:00", false, "Pagar el alquiler"],
    ["cada mes el día 15 a las 10 factura", "FREQ=MONTHLY;BYMONTHDAY=15", "2026-12-15T10:00:00", true, "Factura"],
    ["cada 2 semanas regar las plantas", "FREQ=WEEKLY;INTERVAL=2;BYDAY=TH", "2026-12-10T00:00:00", false, "Regar las plantas"],
    ["cada dos semanas el lunes a las 9 informe", "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO", "2026-12-14T09:00:00", true, "Informe"],
    ["cada 3 días regar", "FREQ=DAILY;INTERVAL=3", "2026-12-10T00:00:00", false, "Regar"],
    ["cada 3 días desde el lunes regar", "FREQ=DAILY;INTERVAL=3", "2026-12-14T00:00:00", false, "Regar"],
    ["cada quince días a las 10 cuentas", "FREQ=DAILY;INTERVAL=15", "2026-12-11T10:00:00", true, "Cuentas"],
    ["cada 8 horas antibiótico", "FREQ=HOURLY;INTERVAL=8", "2026-12-10T20:00:00", true, "Antibiótico"],
    ["cada 8 horas a las 14 antibiótico", "FREQ=HOURLY;INTERVAL=8", "2026-12-10T14:00:00", true, "Antibiótico"],
    ["cada 2 meses el 15 factura", "FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=15", "2026-12-15T00:00:00", false, "Factura"],
    ["cada 1 día pan", "FREQ=DAILY", "2026-12-10T00:00:00", false, "Pan"],
    ["cada día a las 5 merienda", "FREQ=DAILY", "2026-12-10T17:00:00", true, "Merienda"],
    ["revisar cuentas cada mes", "FREQ=MONTHLY;BYMONTHDAY=10", "2026-12-10T00:00:00", false, "Revisar cuentas"],
  ])("%s", (texto, rrule, primera, has_time, title) => {
    expect(interpretar(texto, ahora)).toMatchObject({ rrule, due_at: madrid(primera), has_time, title });
  });

  it("lo que no se repite no lleva regla", () => {
    expect(interpretar("mañana 10:00 llamar a Pepe", ahora).rrule).toBeNull();
    expect(interpretar("el lunes dentista", ahora).rrule).toBeNull();
    expect(interpretar("comprar pan", ahora).rrule).toBeNull();
  });

  it("'cada día 9:00' es diaria a las 9, no mensual", () => {
    expect(interpretar("cada día 9:00 meditar", ahora)).toMatchObject({ rrule: "FREQ=DAILY", has_time: true });
  });

  it("'!' y repetición juntos", () => {
    expect(interpretar("cada lunes 9:00 reunión !", ahora)).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO", important: true, title: "Reunión" });
  });
});

describe("preaviso", () => {
  // [texto, título, hora local, minutos antes]
  it.each<[string, string, string, number]>([
    ["dentista mañana a las 10, avisa 30 min antes", "Dentista", "2026-12-11T10:00", 30],
    ["avísame 10 min antes de reunión mañana a las 10", "Reunión", "2026-12-11T10:00", 10],
    ["avísame 10 min antes de la reunión mañana a las 10", "Reunión", "2026-12-11T10:00", 10],
    ["avisa 2 horas antes del partido mañana a las 21", "Partido", "2026-12-11T21:00", 120],
    ["mañana a las 10 dentista 15 minutos antes", "Dentista", "2026-12-11T10:00", 15],
    ["mañana 10:00 dentista, media hora antes", "Dentista", "2026-12-11T10:00", 30],
    ["dentista mañana 10:00 avisa una hora antes !", "Dentista", "2026-12-11T10:00", 60],
    ["mañana 10:00 vuelo, avísame un día antes", "Vuelo", "2026-12-11T10:00", 1440],
    ["mañana 10:00 vuelo avisa hora y media antes", "Vuelo", "2026-12-11T10:00", 90],
    ["cada lunes 9:00 reunión, avisa 5 min antes", "Reunión", "2026-12-14T09:00", 5],
    ["dentista mañana, avisa 30 min antes", "Dentista", "2026-12-11T09:00", 30],
  ])("%s", (texto, title, local, minutos) => {
    const r = interpretar(texto, ahora);
    expect(r).toMatchObject({ title, has_time: true, remind_before_min: minutos, preaviso_sin_hora: false });
    expect(r.due_at).toBe(new Date(`${local}:00+01:00`).toISOString());
  });

  it.each(["comprar pan, avisa 10 min antes", "el lunes comprar pan, avisa 10 min antes"])("sin hora no hay: %s", (texto) => {
    expect(interpretar(texto, ahora)).toMatchObject({ title: "Comprar pan", remind_before_min: null, preaviso_sin_hora: true });
  });

  it.each([
    ["llegar 10 min antes", "Llegar 10 min antes"],
    ["10 min antes de comer, la pastilla", "10 min antes de comer, la pastilla"],
    ["avisar a Ana mañana 10:00", "Avisar a Ana"],
    ["la pastilla media hora antes de comer", "La pastilla media hora antes de comer"],
  ])("no lo confunde: %s", (texto, title) => {
    expect(interpretar(texto, ahora)).toMatchObject({ title, remind_before_min: null, preaviso_sin_hora: false });
  });
});

describe("tramos entendidos (lo que ilumina la captura)", () => {
  it.each<[string, [string, string][]]>([
    ["comprar pilas", []],
    ["mañana 10:00 llamar a Pepe !", [["fecha", "mañana 10:00"], ["importante", "!"]]],
    ["comprar pan a las 9 y media", [["fecha", "a las 9 y media"]]],
    ["informe para el lunes", [["fecha", "para el lunes"]]],
    ["cada lunes 9:00 reunión !!", [["repeticion", "cada lunes"], ["fecha", "9:00"], ["importante", "!!"]]],
    ["! pagar el alquiler el 1 de cada mes", [["importante", "!"], ["repeticion", "el 1 de cada mes"]]],
    ["llamar a Domingo", []],
    ["dentista mañana a las 10, avisa 30 min antes", [["fecha", "mañana a las 10"], ["preaviso", "avisa 30 min antes"]]],
  ])("%s", (texto, esperado) => {
    const { tramos } = interpretar(texto, ahora);
    expect(tramos.map((t) => [t.tipo, texto.slice(t.inicio, t.fin)])).toEqual(esperado);
  });
});
