const GUIAS: [RegExp, string[]][] = [
  [/^pr[aá]ctica de handstand/i, [
    'Tocas Empezar una vez: el reloj te marca 30 s arriba y 30 s de descanso, 5 veces.',
    'Cuando diga arriba, sube con el pecho hacia la pared y aguanta con el cuerpo recto.',
    'Ya arriba, despega un pie y luego los dos unos segundos; vuelve a tocar la pared con las puntas.',
    'Suena y vibra en cada cambio. Si la postura se cae, baja antes y espera el siguiente intento.',
  ]],
  [/^handstand (pecho a la pared|contra (la )?pared)/i, [
    'Empieza en lagartija con los pies contra la pared.',
    'Camina con los pies hacia arriba y acerca las manos hasta quedar a un palmo de la pared.',
    'Empuja el piso con los hombros hacia las orejas, costillas adentro, glúteos apretados y puntas estiradas.',
    'Para bajar, camina con las manos hacia atrás. No te dejes caer.',
  ]],
  [/^despegar pies en handstand/i, [
    'Sube con el pecho hacia la pared como siempre.',
    'Despega las puntas de la pared 1 a 3 s, primero una y luego las dos.',
    'Si sientes que te vas hacia afuera, aprieta los dedos contra el piso.',
    'Regresa las puntas a la pared con suavidad. Cada despegue cuenta como una.',
  ]],
  [/^negativas de handstand a ranita/i, [
    'Sube a handstand con la pared en la espalda (pateando suave).',
    'Baja lento, en 3 a 5 s: dobla un poco los codos y lleva las rodillas hacia los brazos.',
    'Termina en ranita y aguántala un momento antes de bajar los pies.',
  ]],
  [/^handstand toque de hombros/i, [
    'Sube con el pecho hacia la pared.',
    'Pasa el peso a una mano y toca el hombro contrario con la otra.',
    'Alterna lados. Que el cuerpo no gire: aprieta abdomen y glúteos.',
  ]],
  [/^handstand push up/i, [
    'Pecho o espalda a la pared, manos un poco más abiertas que los hombros.',
    'Baja hasta que la cabeza quede un poco adelante de las manos, formando un triángulo.',
    'Codos hacia atrás, no abiertos. Sube empujando hasta estirar los brazos.',
  ]],
  [/^handstand libre/i, [
    'Busca un lugar donde puedas caer sin pegarle a nada.',
    'Sube pateando con una pierna y junta las piernas arriba, cuerpo recto.',
    'Si te vas de espaldas, aprieta los dedos; si regresas, empuja con la base de la mano.',
    'Para salir, gira de lado como rueda de carro y cae de pie.',
  ]],
  [/^ranita/i, [
    'Agáchate con las manos al ancho de los hombros y los dedos bien abiertos.',
    'Apoya las rodillas sobre la parte de atrás de los brazos, cerca de los codos.',
    'Inclínate hacia adelante hasta que se despeguen los pies. Mira un poco al frente.',
    'Si te da miedo caer de frente, pon una almohada adelante.',
  ]],
  [/^tuck planche/i, [
    'Manos al ancho de los hombros y brazos totalmente rectos.',
    'Inclínate hasta que los hombros pasen por delante de las manos.',
    'Rodillas al pecho, espalda redonda y empuja el piso; despega los pies.',
    'La cadera arriba, a la altura de los hombros.',
  ]],
  [/^planche lean/i, [
    'Ponte en lagartija con los brazos rectos.',
    'Lleva los hombros por delante de las manos, sin doblar los codos.',
    'Espalda un poco redonda, empujando el piso, y el cuerpo recto de pies a cabeza.',
  ]],
  [/^pseudo planche push ups?/i, [
    'Lagartija con las manos a la altura de la cintura y los dedos hacia afuera.',
    'Lleva los hombros por delante de las manos y no los regreses en toda la serie.',
    'Baja con los codos pegados al cuerpo y sube empujando el piso.',
  ]],
  [/^planche/i, [
    'Como el tuck planche, pero con las piernas rectas y juntas.',
    'Brazos rectos, hombros muy por delante de las manos y espalda un poco redonda.',
    'El cuerpo recto y paralelo al piso. Si no llegas, abre las piernas.',
  ]],
  [/^pike push ups?/i, [
    'Sube la cadera en V invertida, con los pies cerca de las manos.',
    'Baja la cabeza un poco adelante de las manos, formando un triángulo.',
    'Codos hacia atrás, no abiertos. Sube empujando hasta estirar los brazos.',
    'Cuando te salgan 8 limpias en todas las series, pon los pies en una silla.',
  ]],
  [/^front lever tuck/i, [
    'Cuélgate con los brazos rectos y baja los hombros, lejos de las orejas.',
    'Lleva las rodillas al pecho y sube la cadera hasta que la espalda quede paralela al piso.',
    'Jala la barra hacia la cadera sin doblar los codos.',
  ]],
  [/^front lever/i, [
    'Cuélgate con los brazos rectos y baja los hombros, lejos de las orejas.',
    'Sube el cuerpo recto hasta quedar paralelo al piso, boca arriba.',
    'Jala la barra hacia la cadera y aprieta glúteos y abdomen.',
  ]],
  [/^back lever/i, [
    'Desde la barra, pasa las piernas entre los brazos y baja lento con la espalda hacia el piso.',
    'Brazos rectos. En tuck, rodillas al pecho; completo, cuerpo recto y paralelo al piso.',
    'Entra y sal despacio. Si te duele el hombro, para.',
  ]],
  [/^muscle up/i, [
    'Cuélgate y haz un jalón explosivo, llevando la barra hacia el pecho bajo.',
    'Arriba, pasa rápido las muñecas sobre la barra y lleva el pecho por encima.',
    'Termina con un fondo hasta estirar los brazos. Baja controlado.',
  ]],
  [/^l[ -]?sit/i, [
    'Manos junto a la cadera y brazos rectos: empuja el piso.',
    'Hombros abajo, lejos de las orejas.',
    'Piernas rectas y juntas al frente. Si aún no puedes, dobla las rodillas al pecho.',
  ]],
  [/^compresi[oó]n sentado/i, [
    'Siéntate con las piernas rectas y las manos al lado de las rodillas.',
    'Sube las dos piernas sin ayuda de las manos y aguanta 1 a 2 s.',
    'Baja lento. Es lo que te va a dar fuerza para el press a handstand.',
  ]],
  [/^estiramiento pancake y pike/i, [
    'Pike: piernas juntas y rectas; dobla desde la cadera con la espalda larga.',
    'Pancake: piernas abiertas; lleva el pecho hacia el piso, también desde la cadera.',
    'Más o menos 1 minuto cada posición, respirando y sin rebotar.',
  ]],
]

export function guiaDe(nombre: string): string[] | null {
  const n = nombre.trim()
  return GUIAS.find(([re]) => re.test(n))?.[1] ?? null
}
