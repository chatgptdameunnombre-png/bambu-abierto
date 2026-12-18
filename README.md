# Bambú con las dos versiones

Un solo Bambú donde están la versión de Gael y la de Kiki, completas, y cada quien elige cuál usar. Cada quien entra con su cuenta y las dos versiones leen la misma base.

## El siguiente paso

Todo está listo y probado en una copia. **Falta instalarlo en el Bambú de Gael.** Hay dos maneras:

**A. Lo instala Gael o su asistente (recomendada).** Sigue los pasos 0 a 4 de aquí abajo, en ese orden. Así no tiene que darle a nadie acceso a su base.

**B. Lo instala Kiki.** Para eso Gael tiene que:

1. Invitar a Kiki al repositorio `GaelProspectlab21/bambu-abierto`, con permiso de escritura.
2. Invitar a Kiki a su organización de Supabase, con el rol Developer. El acceso a GitHub no incluye la base. **Ojo:** Supabase invita por organización, así que Kiki vería todos los proyectos y datos que tenga ahí. Limitarlo a un solo proyecto solo se puede en los planes Team y Enterprise. El enlace dura 24 horas y al terminar conviene quitar el acceso. ([Documentación de Supabase](https://supabase.com/docs/guides/platform/access-control))
3. Aprobar el [PR 38](https://github.com/GaelProspectlab21/bambu-abierto/pull/38). Quien abre un PR no puede aprobarlo.

También se pueden combinar: Gael hace los pasos 1 y 2 y aprueba, y Kiki junta el PR y comprueba. Para eso basta la invitación de GitHub.

## Cómo va

| Parte | Estado al 18 de diciembre |
|---|---|
| Código de las dos versiones | Listo en el PR 38 |
| Pruebas automáticas del PR | Pasan |
| Base y funciones en Supabase | Falta instalar |
| Página en el link principal | Falta juntar el PR 38 |
| Cuenta de Kiki | La crea cuando quede arriba |
| Prueba en iPhone, con Google y con el reloj físico | Después de instalar |

Las dos marcas rojas de Vercel en el PR no son una falla. Piden que Gael autorice el link de prueba, porque el cambio viene de otra cuenta.

## Para qué es

- **Por el momento:** va en el link principal para que compitan Gael y Kiki, cada quien con su estilo.
- **A largo plazo:** sirve para decidir con cuál se quedan o qué mezclan, y para probar estilos en un solo link.

## Cómo se usa

La de Gael sigue en `/` y es la que sale al entrar. La de Kiki vive en `/kiki/`. Se cambia en Ajustes, en "¿Qué Bambú quieres usar?", o en la pantalla de entrada. El teléfono se acuerda de la última que elegiste.

![Cambio de versión](capturas/1-cambio-de-version.png)

Lo que contó la cámara o el reloj lleva un sello. Lo escrito a mano no.

![Reloj y sello](capturas/2-reloj-y-sello.png)

![En computadora](capturas/3-compu.png)

Las capturas son de una prueba con cuentas inventadas.

## Qué trae cada PR

Solo hay que juntar el **38**, que ya incluye los otros dos. El 36 y el 37 son las mismas partes por separado, por si quieres revisarlas en pedazos.

| PR | Qué trae | Qué se instala aparte |
|---|---|---|
| [36](https://github.com/GaelProspectlab21/bambu-abierto/pull/36) | Crear cuenta con correo ya no pide código en la pantalla | Nada |
| [37](https://github.com/GaelProspectlab21/bambu-abierto/pull/37) | Buzón del reloj, widget con rutina y los avisos de Kiki | Base y tres funciones |
| [38](https://github.com/GaelProspectlab21/bambu-abierto/pull/38) | Lo anterior más la carpeta `kiki/`, el cambio de versión y el sello de medido | Lo del 37 |

No hay secretos ni variables nuevas. No se borra ni se cambia ninguna fila.

# Instalación

Si un paso no da lo que dice aquí, detente ahí y no sigas con el siguiente.

## Paso 0. Antes de empezar

1. Revisa el PR 38, sobre todo `supabase/` y `vercel.json`.
2. Confirma que "pruebas" esté en verde.
3. Está armado sobre `main` en `10d6e46` (PR 35). Si `main` ya avanzó, primero hay que actualizar la rama y repetir `node checks/features.cjs` y `pnpm build`.
4. Baja la rama:

```bash
gh pr checkout 38
```

## Paso 1. La base

En el SQL Editor de Supabase corre primero esto. Debe dar `true` y `true`:

```sql
select to_regclass('public.bambu_widget') is not null as lista,
       to_regclass('public.bambu_reloj') is null as falta;
```

Luego pega completo `supabase/migrations/20261218000000_bambu_reloj_avisos.sql` y córrelo una sola vez. Corre solo ese archivo, no uses `supabase db push`.

Agrega dos tablas (`bambu_reloj` y `bambu_avisos`), una columna en `bambu_widget` y sube el tope del widget de 4096 a 8192 bytes. Va dentro de una transacción: si algo falla, no queda nada a medias.

Para comprobarlo, esto debe dar 2 filas, las dos en `true`:

```sql
select relname, relrowsecurity and relforcerowsecurity as protegida
from pg_class where relname in ('bambu_reloj', 'bambu_avisos');
```

## Paso 2. Las funciones

Desde la rama del PR 38:

```bash
supabase functions deploy bambu-llave --no-verify-jwt
```

```bash
supabase functions deploy bambu-remind --no-verify-jwt
```

```bash
supabase functions deploy bambu-nfc --no-verify-jwt
```

`bambu-nfc` no cambia por dentro, pero lleva su copia de `core.js` y los registros tienen campos nuevos (segundos, nota, privada). Con la copia vieja, una etiqueta NFC podría borrarlos.

Para comprobarlo, esto debe contestar `400`. Si contesta `405`, sigue la versión vieja:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST -d '{}' "https://TU-PROYECTO.supabase.co/functions/v1/bambu-llave"
```

## Paso 3. La página

Aprueba el PR 38 y júntalo con "Create a merge commit", no con squash. Así el 36 y el 37 se marcan como juntados solos. Vercel publica `main`.

Si publicas la página antes que la base, las dos abren y funcionan, pero no jalan el reloj ni los avisos de Kiki.

## Paso 4. Comprobar

1. Abre el link: sale la versión de Gael, igual que siempre.
2. Ajustes, "¿Qué Bambú quieres usar?", Kiki. Se abre la otra con tu misma cuenta.
3. Marca un hábito ahí y regresa a la de Gael: debe salir marcado.

Si en `/kiki/` todavía sale la versión de Gael, la página nueva no se ha publicado.

# Si algo no te gusta

## Cómo deshacerlo

Al revés de como se instaló:

1. **Página:** en Vercel, regresa al despliegue anterior, o revierte el PR 38.
2. **Funciones:** vuelve a desplegar las tres desde `10d6e46`.
3. **Base:** corre `supabase/deshacer/20261218000000_bambu_reloj_avisos.sql`. Solo se pierde lo que el reloj mandó y nadie recogió, y la hora de los avisos de Kiki.

Puedes parar en cualquiera de los tres pasos: quitar solo la página deja la base y las funciones sin estorbar. La base nunca se quita antes que las funciones. Nadie pierde registros, rachas, retos ni amigos.

# Los detalles

## Qué cambia en la versión de Gael

- **Ajustes y entrada:** el selector de versión.
- **Sello de medido:** lo que contó la cámara o el reloj lleva una palomita azul. Lo escrito a mano no lleva nada.
- **Amigos:** junto a cada quien sale qué parte de su semana fue medida.
- **Crear cuenta:** ya no pide código. Tu base ya lo permitía desde el 30 de noviembre, faltaba la pantalla.
- **Avisos:** suenan los de la última versión donde los prendiste, nunca los dos.
- **Borrar cuenta:** también borra la copia de la otra versión en ese teléfono.

Lo demás de tu diseño queda igual.

## Lo que hay que saber

- **La racha no coincide entre versiones.** La tuya cuenta círculos cerrados y la de Kiki cuenta hábitos. El XP puede variar un poco por lo mismo. La tabla de puntos entre amigos usa tu cálculo en las dos.
- **Los ajustes que solo existen en la de Kiki** se guardan en un registro aparte (`meta/ajustesKiki`), así tu limpieza de ajustes no los borra.
- **El fin del pase** llega entre 0 y 5 minutos después, porque tu tarea corre cada 5 minutos.
- **La carpeta `kiki/`** usa tu conexión, tu entrada con Google y tu política de seguridad. No trae Firebase.
- **Pendiente tuyo:** `src/lib/legal.ts` línea 36 todavía dice que los datos se guardan en Firebase. No lo toqué.

## Qué se probó

En una copia limpia, con tu base reconstruida desde tus migraciones, tus permisos y tus funciones:

| Prueba | Resultado |
|---|---|
| `node checks/features.cjs` (las tuyas más las de Kiki) | 142 grupos, pasa |
| Base: permisos entre cuentas, topes, instalar y deshacer | 32 de 32 |
| Funciones: reloj, widget y avisos | 39 de 39 |
| `checks/social-sql.cjs` y `checks/reloj-sql.cjs` | 44 y 18, pasan |
| Las dos páginas en navegador, de crear cuenta a borrarla | 31 de 31 |
| La página nueva sobre la base vieja | Abren las dos |
| Romper el código a propósito | 28 de 28 detectadas |
| `core.js` contra `pnpm build:remind` | Idéntico |
| La de Kiki, sección por sección, contra la que usa hoy | Mismo diseño. Se corrigieron botones que se cortaban en teléfonos angostos |
| Tocar cada botón de las 12 secciones, en teléfono y compu | 810 toques, sin errores |
| Cámara contando, con video de una persona real | Cuenta igual que la que usa hoy |
| Avisos por el servicio de Google, en las dos versiones | Llegan y se muestran |
| Widget: los 3 diseños en 4 tamaños, y el pase de Atajos | Leen bien de la base |
| Reloj Garmin en el simulador: serie, hábito, gasto, carrera y sesión corta | Llegan los 5, una sola vez, y aguanta que la base falle |

**Falta probar en lo real, porque necesita la base instalada:** un iPhone, entrar con Google y el reloj físico mandando a esta base.

## Qué sigue cuando quede arriba

1. Kiki crea su cuenta en el link y se lleva su historial con "Descargar respaldo" y "Restaurar respaldo", en Ajustes, Avanzado.
2. Kiki cambia su widget, su atajo y su reloj a esta base. Hoy apuntan a la suya.
3. Se prueba en los dos teléfonos: cámara, avisos, widget y reloj.
4. Gael y Kiki se agregan como amigos y empieza la competencia.
5. Cada quien prueba la versión del otro y apuntan qué les gusta, para armar la combinada.

La versión de Kiki recibió el 18 de diciembre un cambio chico del reloj que todavía no va en el PR 38. No estorba para instalar y se agrega después.
