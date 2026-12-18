# Bambú con las dos versiones: cómo instalarlo

Las dos versiones en el mismo link, con la misma cuenta y la misma base. La tuya sigue en `/` y la de Kiki vive en `/kiki/`. Se cambia en Ajustes o en la pantalla de entrada, no flota ningún botón.

Está armado sobre tu `main` en `10d6e46` (PR 35). Son tres PR, en este orden:

| # | Rama | Qué trae | Qué instalas tú |
|---|---|---|---|
| 1 | `ricardo/cuenta-sin-codigo` | Crear cuenta con correo ya no pide código en la pantalla | Nada |
| 2 | `ricardo/reloj-y-avisos` | Buzón del reloj, widget con rutina y los avisos de Kiki | Base y tres funciones |
| 3 | `ricardo/dos-versiones` | La carpeta `kiki/`, el cambio de versión y el sello de medido | Nada |

No hay secretos ni variables nuevas. No se borra ni se cambia ninguna fila.

## Paso 1. La base

Abre el SQL Editor de Supabase, pega completo `supabase/migrations/20261218000000_bambu_reloj_avisos.sql` y córrelo una vez.

Agrega dos tablas (`bambu_reloj` y `bambu_avisos`), una columna en `bambu_widget` y sube el tope del widget de 4096 a 8192 bytes. Va dentro de una transacción: si algo falla, no queda nada a medias.

Para comprobarlo, esto debe dar 2 filas, las dos en `true`:

```sql
select relname, relrowsecurity and relforcerowsecurity as protegida
from pg_class where relname in ('bambu_reloj', 'bambu_avisos');
```

## Paso 2. Las funciones

Desde la rama `ricardo/reloj-y-avisos`:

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

Aprueba y junta los PR en orden: 1, 2 y 3. Vercel publica solo. `pnpm build` ahora construye las dos versiones.

Para comprobarlo, en el teléfono:

1. Abre el link: sale tu versión, igual que siempre.
2. Ajustes, "¿Qué Bambú quieres usar?", Kiki. Se abre la otra con tu misma cuenta.
3. Regresa a la tuya desde los Ajustes de Kiki.
4. Marca un hábito en una, ábrelo en la otra: debe salir marcado.

Si publicas la página antes que la base, las dos abren y funcionan, pero no jalan el reloj ni los avisos de Kiki.

## Cómo deshacerlo

Al revés de como se instaló:

1. **Página:** en Vercel, regresa al despliegue anterior, o revierte el PR 3.
2. **Funciones:** vuelve a desplegar las tres desde `10d6e46`.
3. **Base:** corre `supabase/deshacer/20261218000000_bambu_reloj_avisos.sql`. Solo se pierde lo que el reloj mandó y nadie recogió, y la hora de los avisos de Kiki.

Puedes parar en cualquiera de los tres: quitar solo la página deja la base y las funciones sin estorbar. La base nunca se quita antes que las funciones. Nadie pierde registros, rachas, retos ni amigos.

## Qué cambia en tu versión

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

**Falta probar en lo real:** un iPhone, un aviso push de verdad, entrar con Google de verdad, la cámara contando y el reloj contra tu base.
