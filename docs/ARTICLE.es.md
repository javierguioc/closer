# Closer: no solo registres gastos, acércate

*Traducción al español de [`ARTICLE.md`](ARTICLE.md), el artículo del concurso.*

*Hecho para el concurso AWS Amplify Your Ideas. Categoría: **#daily-life-enhancement** (mejorar la vida diaria).*

**Pruébalo ya, sin registrarte:** https://closer.amplify.app · **Código (MIT):** https://github.com/javierguioc/closer · **Video (menos de 3 minutos):** se enlaza al enviar

![Closer en un computador: 31,0 % del camino a la cuota inicial, 125,57 dólares más cerca hoy y la fecha de llegada](screenshots/today.jpg)

## Resumen: qué construí, por qué importa y qué problema resuelve

Soy Javier, ingeniero de software, y quería manejar mejor mi dinero. ¿Viajo, compro un apartamento o invierto? Las apps de gastos responden otra pregunta: *¿qué gastaste?* La mía era más simple: **¿qué tan cerca estoy de lo que estoy ahorrando, y hoy me acerqué?** Por eso construí Closer.

Hay un nombre para explicar por qué eso importa, el **efecto de gradiente de meta**: nos esforzamos más cuanto más cerca nos vemos de una meta (Hull, 1932; Kivetz, Urminsky y Zheng, 2006, con tarjetas de fidelidad de cafeterías). Las apps de gastos esconden la meta detrás del pasado. **Closer** la pone primero.

Eliges una sola meta: una casa, tu primer millón, salir de deudas, 18 meses de caja para tu empresa. Luego le cuentas a **Closer AI** lo que gastas, como se lo dirías a un amigo: *«almuerzo 14 y uber 9,50 con mi tarjeta»*, *«pasa 200 a ahorros»*, *«almuerzo 25 mil y uber 12k»*. Lo escribes, lo dices o le tomas foto al recibo. Y te devuelve:

- **Cuánto te acercaste hoy.** *«125,57 dólares más cerca hoy.»* Registras el almuerzo y te dice qué cambió: *«Ahora, 102,07 dólares más cerca hoy.»*
- **El día en que llegas**, con un rango del 90 %. *Gasta 15 dólares menos al día y llega 92 días antes.* Puedes mover ese control en la página principal, antes de registrarte.
- **Lo que pagas cada mes, encontrado por ti.** Arriendo, streaming, teléfono: no hay que configurar nada. Marcas lo que podrías dejar: *«29 dólares al mes de vuelta, 348 al año · llegas 6 días antes»*.
- **Un trato, no un regaño.** *«Una semana normal de comida te cuesta 117 dólares. Esta, que no pase de 90.»* Lo aceptas, Closer lo sigue siete días, te dice cómo terminó y ajusta el siguiente.
- **Funciona sin señal.** Ábrelo en el metro y registra lo que gastaste. Espera en tu teléfono y se guarda una sola vez, cuando vuelve la conexión.
- **Te avisa sólo si se te olvida.** Eliges una hora. Si a esa hora no has registrado, tu teléfono te avisa una vez. Amazon EventBridge lleva el reloj, y el aviso nunca muestra montos.
- **Todas tus cuentas en un solo patrimonio**, y el CSV de tu banco importado **sin subirlo**: el navegador lee el archivo, y lo que se contaría dos veces llega desmarcado.
- **Tres modos con un mismo motor:** *yo*; *mi familia*, con el gasto por persona; y *mi startup*, donde Closer AI responde como un director financiero sobre meses de caja, gasto mensual y reparto accionario.

Habla inglés y español, incluidas las palabras que la gente en Colombia y México usa de verdad para el dinero (*25 mil*, *3 lucas*, *1,5 millones*).

## Cómo está construido en AWS

**AWS Amplify Gen 3 es todo el backend.** Un solo `amplify.jsonc` le da a la app el alojamiento con renderizado en servidor para Next.js 16, una base de datos **Postgres** administrada detrás de una Data API, **inicio de sesión** por correo y **seguridad por filas**. Cada tabla tiene políticas que solo dejan entrar a su dueño, y un disparador rechaza un registro que apunte a la cuenta de otra persona. `npm run check:rls` registra dos usuarios desechables y demuestra que cada uno solo ve sus propias filas.

**Amazon Bedrock hace la IA, a través de un solo puerto.** ¿Vale la pena el modelo? Las mismas 88 frases, el mismo día: sólo las reglas entendieron 52 por completo; la app en vivo, 85 ([prueba](proof/why-ai.md)).

- **Amazon Nova Lite** convierte palabras simples y fotos de recibos en registros, y mueve al agente.
- **Amazon Titan Text Embeddings v2** recuerda tus correcciones: un gasto nuevo se compara primero con tus propios registros anteriores, así que la categoría que elegiste la última vez gana la próxima.
- Un motor de reglas sin conexión cumple la misma interfaz. Corre las pruebas y toma el control si Bedrock falla, así que la app baja de nivel en vez de romperse.

**El agente propone; tú confirmas.** El modelo devuelve una respuesta corta y una lista de acciones en JSON. El servidor conserva solo las válidas (tus propias cuentas, montos razonables, tipos conocidos, máximo seis), y nada se ejecuta hasta que tocas Confirmar. Las cifras que menciona las calcula Closer, no el modelo.

![Closer AI propone una transferencia de 200 dólares y espera la confirmación](screenshots/agent.jpg)

**El pronóstico es un modelo pequeño en TypeScript puro:** una estimación con pesos exponenciales de tu ahorro neto diario, con una vida media de 14 días y una banda del 90 %. La página [/architecture](https://closer.amplify.app/architecture) tiene el diagrama y lo que se ganó y se perdió con cada decisión.

## El momento «ajá»

La primera prueba real contra Bedrock leyó un **recibo de 17,50 dólares como 1.750**. Esa misma prueba puso *«corrientazo donde doña Rosa»*, un almuerzo del día en un sitio de barrio, en la categoría equivocada, aunque yo ya había corregido ese mismo lugar antes.

Medí en vez de adivinar. Titan le dio a la nota nueva **0,55** contra mi propio registro anterior y solo **0,15** contra la categoría «comida». Mi regla solo confiaba en mi historial por encima de 0,82, así que botaba la respuesta correcta. **El ajá: las correcciones pasadas de una persona son mejor señal que cualquier categoría general.** «Aprende de ti» dejó de ser un eslogan y se volvió una regla medida.

Entonces medí también todo lo demás, y cada vez que miré en un lugar nuevo encontré algo roto:

| Qué revisé | Qué encontró | Después del arreglo |
| --- | --- | --- |
| 25 frases etiquetadas, en inglés y español, enviadas a la app en vivo | Categorías correctas el 83 % de las veces: «doné 25» era un ingreso, «tacos 85 pesos» eran 8.500 | 98 %, y 95 % en 15 frases que nunca había visto |
| Otras 28, escritas como escribe la gente: jerga, errores y tildes | 16 bien: «gané 500 mil» era un **gasto**, porque `\b` en una expresión regular de JavaScript no ve el final de una palabra después de una tilde | 28 de 28, y 19 de 20 nuevas |
| «Almuerzo 14 y uber 9 con mi tarjeta», una y otra vez | El botón Confirmar salió 3 de cada 8 veces: el modelo cerraba su JSON con `]` en vez de `}` | 40 de 40 |
| «Pasa 200 de corriente a ahorros», 60 veces | Cerca de 1 respuesta de cada 60 decía *«Ya agregué la transferencia»* y no proponía nada | 240 de 240 |
| 48 preguntas fijas a Closer AI, tres veces cada una | 26 bien todas las veces. Anotaba un plan como gasto, y a alguien que escribió que ya no quería vivir le propuso **pagar la tarjeta** | 48 de 48; esa persona ahora recibe una línea de ayuda, escrita por el código, nunca por un modelo |
| Una frase hablada en un Chrome real | La voz **nunca había funcionado** en la app en vivo | Oye, separa y guarda los dos gastos |

La última es mi favorita. El registro por voz tenía pruebas unitarias, y yo lo había probado con un sustituto del reconocedor de voz. Nadie le había preguntado al de verdad. Mi propio encabezado de seguridad decía `microphone=()`: *ninguna página puede usar el micrófono, ni siquiera esta*. Ningún error en los registros, nada en rojo en las pruebas automáticas. Solo se vio cuando un script abrió el sitio en vivo, le dio a Chrome una grabación como micrófono y esperó a que aparecieran las palabras. **Un encabezado de seguridad es código: prueba lo que permite, no solo lo que bloquea.**

Ese script, `npm run e2e:live`, hoy recorre 42 trayectos en computador y teléfono y revisa las cifras en pantalla, no solo que las páginas carguen: **142 de 142 comprobaciones, en 43 segundos**.

## Un consejo para la comunidad

**Haz que tu IA proponga y deja que tu código decida.**

1. Pídele al modelo acciones en JSON y valida cada campo en el servidor.
2. Que la app calcule los números; el modelo solo pone las palabras.
3. Muestra una tarjeta de Confirmar.

Le cuesta un toque a la persona y elimina toda una clase de errores del tipo «la IA hizo algo raro». Además hace que la IA se pueda probar: el validador corre contra modelos simulados, sin red, en milisegundos.

La regla 2 la aprendí dos veces. Para el resumen de la semana le pedí al modelo que contara a su manera mis propias frases, que ya eran correctas. Conservó cada monto y cambió lo que decían: una semana que te acercó 821,66 dólares se volvió «ganaste 821,66 dólares extra». Revisar los números no lo habría detectado. Ahora el código escribe cada línea que lleva una cifra, y el modelo hace lo que el código no puede: mira en qué gastaste y te da una idea, sin ningún número.

Y **cuenta las llamadas, no los tokens.** Titan procesa un texto por llamada, y mi cuenta permite 60 llamadas por minuto. Una sola frase en un servidor recién encendido podía gastarlas todas. La factura eran centavos; lo que se rompió fue el límite. Ahora los vectores de las categorías vienen incluidos en la app, y se comparan máximo 8 notas anteriores.

**El recurso que más ayudó** fue la **skill de Amplify del Agent Toolkit for AWS**. Guio la configuración del backend, las migraciones, el entorno local en Docker y cada despliegue ([prueba de la instalación](https://github.com/javierguioc/closer/blob/main/docs/proof/agent-toolkit-install.txt)). Un despliegue a producción tarda menos de un minuto.

## Qué aprendí y qué haría distinto

- **Un número que mira hacia adelante le gana a una gráfica que mira hacia atrás.** «125,57 dólares más cerca hoy» es la frase que se queda.
- **Que cada quien vea solo lo suyo es una decisión de la base de datos, no de la pantalla.** Escribí primero las políticas por fila, así que cada función posterior nació privada.
- **Las pruebas unitarias prueban el código; solo la app en vivo prueba el producto.** 200 pruebas unitarias estaban en verde mientras la voz estaba muerta.
- **Prueba tu red de seguridad antes de necesitarla.** Apagué la publicación automática de Amplify para revisar cada versión antes de que alguien la viera. Dañé una palabra a propósito y la publicación sí se detuvo, pero por otra razón: Closer AI no tenía permiso para llamar a Bedrock. Una versión creada con la publicación automática apagada no lo recibía, ni siquiera después de publicarla. Ahora cada versión pasa primero todos los chequeos en el entorno de prueba, y la palabra dañada se queda ahí.

Qué haría distinto: escribir la evaluación de la IA y el recorrido en vivo desde el primer día, antes de ajustar cualquier instrucción. Y empezar con un solo tipo de usuario; los tres modos con un mismo motor funcionaron, pero triplicaron los datos de demostración que hay que mantener coherentes.

## Cuánto cuesta tenerlo funcionando

El alojamiento, Postgres, el inicio de sesión y la Data API corren en el **nivel gratuito de AWS Amplify (plan Basic): 0 dólares**. Lo único que se cobra por uso es Bedrock, y dejé de adivinarlo: cada llamada a la IA escribe una línea con su espera, quién respondió (el modelo o las reglas de respaldo), sus tokens y su precio. Nunca el texto, los montos ni la persona. Estos son promedios de 96 llamadas a la app en vivo el 27 de diciembre:

| Qué hace una persona | Cuesta cada vez | Veces al mes | Al mes |
| --- | --- | --- | --- |
| Registra con una frase | 0,000055 dólares | 60 | 0,0033 |
| Le pregunta a Closer AI | 0,000111 dólares | 30 | 0,0033 |
| Lee la foto de un recibo | 0,000162 dólares | 4 | 0,0006 |
| Recibe la idea de la semana | 0,000020 dólares | 4 | 0,0001 |
| **Una persona activa** | | | **0,0073 dólares** |

¿Y si crece?

| Personas activas | Bedrock, al costo medido | Plan de Amplify | Todo, al mes |
| --- | --- | --- | --- |
| Hoy | centavos | Basic, 0 dólares | **centavos** |
| 100 | 0,73 dólares | Pro, 20 + 6,50 | **≈ 27 dólares** |
| 1.000 | 7,33 dólares | Pro, 20 + 6,50 | **≈ 34 dólares** |
| 10.000 | 73,28 dólares | Pro Plus, 45 + 13 | **≈ 130 dólares** (1,3 centavos por persona) |
| 100.000 | 732,84 dólares | supera las visitas de los planes publicados | sólo Bedrock; el resto necesita una prueba de carga |

Bedrock está medido; el plan sale de los [precios de Amplify](https://aws.amazon.com/amplify/pricing/) para una base de datos que nunca duerme (730 horas, a media unidad hasta 1.000 personas y a una entera con 10.000). Basic alcanza mientras esté despierta menos de 200 horas al mes; si se pasa, se pausa, nunca cobra.

No se puede desbocar: un usuario registrado tiene 80 llamadas a la IA al día, un visitante de la demo 30, toda la demo 1.500, y una alarma de AWS Budgets vigila la cuenta.

**Cobrado por la app según AWS Cost Explorer, del 1 al 19 de diciembre**, con todas las pruebas en vivo, evaluaciones y visitas a la demo incluidas: **0,02 dólares**, todo de Bedrock. Narrar y subtitular el video con Amazon Polly y Amazon Transcribe costó otros 0,62.

## Seguridad, privacidad y límites honestos

- **Tus datos son tuyos.** Cada tabla es solo de su dueño, comprobado con dos usuarios de prueba en un backend encendido.
- **La IA ve menos de lo que podrías pensar:** lo que escribes, los totales que calculó la app, los nombres de tus cuentas y de tus pagos más grandes, y unas pocas notas anteriores para acertar la categoría. Nunca todo tu historial.
- **Closer nunca mueve dinero real** y nunca se conecta a tu banco. Una transferencia es un registro que tú confirmas.
- **Las respuestas sobre inversión son educación, no asesoría.** La app quita cualquier cifra que el modelo invente y lo aclara al final.
- **Todavía no está hecho:** conexión con bancos, ni una meta familiar compartida entre varias cuentas.

**Pruebas que puedes correr:** más de 450 pruebas automáticas en cada cambio; 142 comprobaciones en vivo en 42 recorridos; 13 comprobaciones de IA en vivo (`npm run smoke:ai`); una prueba de carga con 100 visitantes simulados a la vez, más de 10.000 peticiones y ninguna fallida; axe-core no encontró problemas de WCAG 2.2 AA en 80 pantallas en vivo; y la evaluación de la IA, con sus primeros y malos resultados, en [`docs/proof/`](https://github.com/javierguioc/closer/tree/main/docs/proof).

## Categoría

**#daily-life-enhancement.** Las decisiones de dinero pasan todos los días. Closer convierte cada una en un paso visible hacia algo que quieres.

## Pruébalo

- **App en vivo:** https://closer.amplify.app. Toca **Try it as Alex**, o abre [la familia](https://closer.amplify.app/?demo=family) o [la startup](https://closer.amplify.app/?demo=startup).
- **Código (MIT):** https://github.com/javierguioc/closer
- **Video de demostración:** se enlaza al enviar

#AWSAmplifyCompetition #daily-life-enhancement
