# Halo Cloud: épica de sincronización

10 dic 2026 · Estado: definición (sin código)

Halo es y seguirá siendo una app 100 % local. Halo Cloud es opcional: quien quiera puede activarlo para tener las mismas tareas en varios ordenadores (y, más adelante, en el móvil). Sin activarlo, nada cambia y nada sale del Mac.

De momento, el único usuario de Halo Cloud es su autor. El diseño admite más cuentas, pero el registro está cerrado: abrirlo a más gente es una decisión para más adelante, con sus costes, límites y requisitos legales.

## Decisiones tomadas

| Tema | Decisión |
| --- | --- |
| Para quién | Por ahora, una sola cuenta: la del autor. El registro está cerrado (solo entra un email autorizado). Cada cuenta es de una persona y no se comparten listas, así que abrirlo más adelante no exige rehacer nada. |
| Acceso | Email con un código de 6 cifras para escribir en Halo (y un enlace `halo://` que abre la app). Sin contraseñas. |
| Privacidad | Cifrado de extremo a extremo. El servidor solo guarda datos cifrados: nadie más que tus dispositivos puede leerlos, tampoco quien gestiona el servidor. |
| Llave en un dispositivo nuevo | Se aprueba desde un dispositivo que ya está dentro (emparejar), o se escribe el código de recuperación. |
| Pérdida total | Sin ningún dispositivo y sin código de recuperación, los datos de la nube se pierden. Se explica con claridad al activar. |
| Qué se sincroniza | Tareas y recordatorios (con notas, fechas, repetición e importancia), lo completado (historial completo), la respuesta a los avisos (hecho, pospuesto) y las opciones que cambian cómo se entiende lo que capturas: hora sin hora, hora de "mañana", hora de "esta tarde" e intervalo de insistencia. Así "mañana" es la misma hora en todos los dispositivos. |
| Qué no se sincroniza | Lo propio de cada Mac: tema, atajo de captura y abrir al iniciar sesión. Tampoco el registro local de avisos lanzados. |
| Conflictos | Fusión por campo: cada cambio se aplica a su campo; si dos dispositivos cambian el mismo campo, gana el cambio más reciente. |
| Unir un dispositivo con datos | Se fusiona todo: lo local sube, lo de la nube baja, y al final todos tienen la suma. |
| Avisos con varios Macs | Saltan en todos. Al responder en uno (Hecho, +10 min, Mañana), desaparecen en los demás y no vuelven a insistir. |
| Rapidez | Segundos o pocos minutos, sin tiempo real. Al abrir el panel se sincroniza en el momento. |
| Salir de la nube en un Mac | Ese Mac vuelve a ser 100 % local y conserva todo lo que tenía. |
| Dispositivos | Máximo 3 por cuenta. Se ven en Opciones (nombre, última sincronización) y se pueden desconectar. Desconectar cambia la llave: ese dispositivo deja de poder leer lo nuevo. |
| Borrar la cuenta | Al momento, con confirmación: se borran la cuenta y todos los datos del servidor. Los dispositivos conservan su copia local. |
| Interfaz | Una sección "Halo Cloud" en Opciones y un indicador discreto de estado en el panel. |
| Coste | Gratis: con un solo usuario basta el plan gratuito de Supabase. |
| Servidor | Supabase, alojado en la UE: autenticación por email, Postgres y API. Solo almacena datos cifrados. |
| Protección de datos | Datos en la UE, cifrado de extremo a extremo, el email como único dato personal y borrado completo de la cuenta (CU14). Si se abre a más gente, hará falta además una política de privacidad. |

## Casos de uso

Cada caso lleva quién, qué hace y cómo se sabe que funciona.

### CU1 · Activar Halo Cloud en el primer Mac

1. En Opciones → Halo Cloud pulsas "Activar" y escribes tu email.
2. Llega un email con un enlace o un código de 6 cifras. Al usarlo, la cuenta queda creada.
3. Halo genera la llave de cifrado en el Mac y te enseña el **código de recuperación**. Para seguir, tienes que confirmar que lo has guardado (por ejemplo, escribiendo unas palabras del código).
4. Tus tareas locales se cifran y se suben.

**Funciona si:**
- Al terminar, el indicador del panel dice "Sincronizado".
- En el servidor solo hay datos ilegibles.
- Sin confirmar el código de recuperación no se sube nada.

### CU2 · Añadir un segundo Mac aprobándolo desde el primero

1. En el Mac nuevo activas Halo Cloud con el mismo email y usas el enlace.
2. El Mac nuevo dice "Apruébalo desde otro dispositivo" y enseña un código corto de verificación.
3. En el primer Mac aparece una petición ("MacBook de Rubén quiere unirse") con el mismo código. Si coinciden, la apruebas.
4. El primer Mac le pasa la llave al nuevo de forma cifrada, y los datos se fusionan (CU5).

**Funciona si:**
- Sin la aprobación, el Mac nuevo no puede leer nada aunque haya entrado con el enlace.
- Si ya hay 3 dispositivos, el nuevo no puede unirse: Halo dice que desconectes uno antes (CU11).
- Si los códigos no coinciden y rechazas, no pasa nada.

### CU3 · Añadir un Mac con el código de recuperación

1. Si no tienes otro dispositivo a mano, en el paso 2 de CU2 eliges "Usar código de recuperación" y lo escribes.

**Funciona si:**
- Con el código correcto, el Mac entra y fusiona sus datos.
- Con uno incorrecto no entra, y no hay forma de descifrar nada.

### CU4 · Lo que capturas en un Mac aparece en el otro

1. Capturas "mañana 10:00 dentista" en el Mac A.
2. Al cabo de unos segundos, o al abrir el panel en el Mac B, aparece allí con su fecha, sus notas y su repetición.

**Funciona si:**
- Llega en menos de un par de minutos con los dos Macs conectados.
- Al abrir el panel en B, se sincroniza en ese momento.

### CU4b · Las opciones de captura son las mismas en todos los Macs

Cambias la hora de "mañana" a las 8:00 en el Mac A. En el Mac B también pasa a ser a las 8:00.

**Funciona si:**
- "mañana comprar pan" se guarda a la misma hora capture donde capture.
- El tema y el atajo de cada Mac no se tocan.

### CU5 · Unir un Mac que ya tenía tareas

1. El Mac B tenía 10 tareas locales y la cuenta tenía 20 (con algún solapamiento, si alguna vez fueron el mismo Mac).
2. Al activar Halo Cloud en B, todo se fusiona.

**Funciona si:**
- Los dos Macs acaban con la suma.
- Nada se duplica: lo que comparte identificador es lo mismo.

### CU6 · Cambios sin conexión en dos Macs

1. Sin internet, en el Mac A completas "Llamar a Pepe" y en el Mac B le cambias el título a "Llamar a Pepe por lo del coche".
2. Al reconectar, la tarea queda **completada** y con el **título nuevo**.

**Funciona si:**
- Ningún cambio se pierde cuando tocan campos distintos.
- Si los dos tocan el mismo campo, gana el más reciente.

### CU7 · Completar algo que se repite en dos Macs a la vez

1. "Cada lunes 9:00 reunión" se completa en el Mac A, y sin conexión también en el Mac B.
2. Al sincronizar, existe **una sola** ocurrencia del lunes siguiente, no dos.

**Funciona si:** completar en varios dispositivos nunca duplica ocurrencias.

### CU8 · Borrar en un Mac

Borras una tarea en el Mac A y desaparece del Mac B.

**Funciona si:** lo borrado no "resucita" aunque B lo hubiera editado sin conexión. El borrado gana a la edición.

### CU9 · El aviso salta en los dos Macs y se apaga en los dos

1. A las 10:00 el aviso de "Dentista" salta en el Mac A y en el Mac B.
2. Le das a Hecho en A, o lo pospones 10 min o a mañana.
3. En B, la notificación desaparece del Centro de notificaciones y no vuelve a insistir, aunque sea insistente.

**Funciona si:**
- Responder en uno apaga el aviso en todos, en cuanto se sincroniza.
- Si lo pospusiste, vuelve a saltar en todos a la nueva hora.

### CU10 · Ver el estado de la sincronización

- En el panel, un indicador discreto muestra uno de estos estados: sincronizado, sincronizando, sin conexión (los cambios esperan) o con un problema (por ejemplo, la sesión ha caducado).
- En Opciones → Halo Cloud, la cuenta, la última sincronización y "Sincronizar ahora".

**Funciona si:**
- Sin conexión, todo funciona igual y los cambios se acumulan.
- Al volver la conexión, se envían solos.

### CU11 · Ver y desconectar un dispositivo

1. En Opciones → Halo Cloud → Dispositivos ves "MacBook de Rubén · hace 2 min" e "iMac · hace 3 días".
2. Desconectas el iMac, que has perdido.
3. La llave cambia, y los demás dispositivos reciben la nueva sin que hagas nada.

**Funciona si:**
- El iMac no puede leer nada creado después.
- El iMac conserva lo que ya tenía en local (no se puede borrar a distancia), y así se explica en la app.

### CU12 · Nuevo código de recuperación

Desde Opciones generas un código nuevo, por ejemplo si crees que alguien vio el anterior.

**Funciona si:** el antiguo deja de servir.

### CU13 · Salir de Halo Cloud en un Mac

Pulsas "Salir de Halo Cloud" en un Mac.

**Funciona si:**
- Ese Mac sigue teniendo todas sus tareas, ya solo en local.
- Desaparece de la lista de dispositivos de los demás.
- Su llave se borra del llavero.

### CU14 · Borrar la cuenta

Desde Opciones, con confirmación explícita (escribir el email, por ejemplo), se borran la cuenta y todos los datos del servidor.

**Funciona si:**
- Al instante, en el servidor no queda nada de esa cuenta.
- Los dispositivos siguen funcionando en local.

### CU15 · Perderlo todo

Sin ningún dispositivo y sin código de recuperación no hay forma de recuperar los datos.

**Funciona si:** la app lo explica al activar (CU1) y al ver el código. Soporte no puede hacer nada, y está bien que sea así.

## Fuera de esta épica

- App móvil. Se prepara el terreno: el formato de los datos y el cifrado no dependen del Mac.
- Compartir tareas o listas con otras personas.
- Tiempo real (sincronizar al instante).
- Registro abierto a otras personas, pagos y límites de uso para terceros.
- Versión web para ver las tareas desde el navegador. Con cifrado de extremo a extremo exigiría descifrar en el navegador.
- Borrar a distancia los datos locales de un dispositivo perdido.

## Lo que implica (para la implementación, sin decidir aún el cómo)

- **Marcas de tiempo por campo.** La fusión por campo necesita saber cuándo cambió cada campo, no solo `updated_at` de la fila. El reloj de cada Mac puede ir desfasado, así que hará falta algo más robusto que la hora local, por ejemplo un reloj híbrido.
- **Cola de cambios local.** Todo cambio se apunta para enviarlo cuando haya conexión. La capa `repo` es el sitio natural (regla 6).
- **Ocurrencias deterministas.** El id de la siguiente ocurrencia de algo que se repite tiene que poder calcularse a partir de la anterior, para que dos Macs generen la misma (CU7).
- **Qué va en claro en el servidor.** Lo mínimo para sincronizar (id del elemento, cuenta, versión o marca de tiempo, si está borrado). El resto (título, notas, fechas…) va cifrado. Hay que asumir que el servidor ve cuántos elementos tienes y cuándo cambian.
- **Los avisos se siguen calculando en cada Mac** desde su base de datos local (regla 8). Lo que viaja es la respuesta (`completed_at`, `snoozed_until`). `avisos_lanzados` sigue siendo local.
- **La llave vive en el llavero de macOS** (Keychain), nunca en la base de datos ni en el repositorio.
- **El historial completo** se sincroniza, no solo los 30 días que enseña la pestaña Hechas.

## Riesgos

| Riesgo | Plan |
| --- | --- |
| **El plan gratuito de Supabase pausa los proyectos tras una semana sin actividad.** | Con los Macs sincronizando cada pocos minutos no debería pasar. Si se pausa (por ejemplo, tras unas vacaciones con todo apagado), Halo sigue funcionando en local y avisa con el estado "con un problema"; se reactiva desde el panel de Supabase. |
| **El enlace del email se abre en el navegador, no en Halo.** | El email lleva un código de 6 cifras para escribir en Halo, y además un enlace `halo://` que abre la app directamente. |
| **El servidor ve metadatos aunque no lea el contenido** (cuántos elementos hay y cuándo cambian). | Aceptado: es el mínimo para poder sincronizar. |
| **Abrirlo a más gente más adelante.** | El diseño ya separa los datos por cuenta. Lo que faltaría es abrir el registro, revisar costes y límites y escribir la política de privacidad. |

## Orden propuesto (para dividir la épica)

1. **Preparar el terreno (solo local):** marcas de tiempo por campo, cola de cambios en `repo` e ids deterministas para las repeticiones. La app no cambia por fuera.
2. **Cuenta y primer Mac (CU1):** proyecto de Supabase en la UE con registro cerrado, email con código, llave, código de recuperación y subida cifrada.
3. **Bajar y fusionar (CU3, CU4, CU4b, CU5, CU6, CU7, CU8):** el segundo Mac con código de recuperación, sincronización periódica y fusión por campo.
4. **Estado (CU10):** indicador en el panel y sección en Opciones.
5. **Avisos entre Macs (CU9).**
6. **Emparejar desde otro dispositivo (CU2).**
7. **Dispositivos, nuevo código, salir y borrar cuenta (CU11 a CU15).**

Con 1 a 4 ya puedes usar dos Macs sincronizados de verdad. El resto lo completa.
