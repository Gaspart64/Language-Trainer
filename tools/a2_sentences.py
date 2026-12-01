"""Authored A2 content: new vocabulary, concept rules, and 40 drills per unit.

Line format (sentence blocks):   English | Spanish | options
  - A leading "(Yo) " in the Spanish marks an optional subject pronoun: the shown answer drops it, the pronoun
    version is accepted too. A leading pronoun without parentheses is part of the answer; the dropped version is
    accepted as an alternate.
  - options are separated by " ; ":  alt=other answer // another ; hint=text shown with the prompt ;
    fix=form=tagpart,form=tagpart  (resolves an ambiguous form, e.g. fue=ir:pret).
Lines starting with "##" switch the concept for the lines that follow.
Everything here is machine-checked only; none of it is native-speaker approved.
"""

EXTRA_VOCAB = """
pensar;VERB;to think
empezar;VERB;to begin, to start
entender;VERB;to understand
preferir;VERB;to prefer
cerrar;VERB;to close
perder;VERB;to lose
dormir;VERB;to sleep
volver;VERB;to return, to come back
almorzar;VERB;to have lunch
costar;VERB;to cost
encontrar;VERB;to find
recordar;VERB;to remember
jugar;VERB;to play (a game or sport)
pedir;VERB;to ask for, to order
servir;VERB;to serve
repetir;VERB;to repeat
seguir;VERB;to follow
conocer;VERB;to know (a person or place), to be familiar with
despertarse;VERB;to wake up
acostarse;VERB;to go to bed
sentarse;VERB;to sit down
vestirse;VERB;to get dressed
divertirse;VERB;to have fun
sentirse;VERB;to feel
llamarse;VERB;to be called
preocuparse;VERB;to worry
dar;VERB;to give
decir;VERB;to say, to tell
ver;VERB;to see, to watch
traer;VERB;to bring
mandar;VERB;to send
invitar;VERB;to invite
terminar;VERB;to finish
llegar;VERB;to arrive
ganar;VERB;to win
poner;VERB;to put, to place
llover;VERB;to rain
pregunta;NOUN;question;F
lección;NOUN;lesson;F
viaje;NOUN;trip;M
menú;NOUN;menu;M
mesero;NOUN;waiter;M
pescado;NOUN;fish (as food);M
examen;NOUN;exam;M
cuenta;NOUN;bill, check;F
palabra;NOUN;word;F
vez;NOUN;time, occasion;F
pastel;NOUN;cake;M
concierto;NOUN;concert;M
verdad;NOUN;truth;F
verano;NOUN;summer;M
día;NOUN;day;M
señor;NOUN;sir, Mr.;M
nombre;NOUN;name;M
favor;NOUN;favor;M
ayuda;NOUN;help;F
tren;NOUN;train;M
fácil;ADJ;easy
difícil;ADJ;difficult
largo;ADJ;long
pasado;ADJ;last, past
rápido;ADJ;fast
mejor;ADJ;better, best
peor;ADJ;worse, worst
mayor;ADJ;older, oldest
menor;ADJ;younger, youngest
usted;PRON;you (formal singular)
ustedes;PRON;you (plural)
ti;PRON;you (after a preposition)
lo;PRON;him, it (direct object)
la;PRON;her, it (direct object)
los;PRON;them (masculine, direct object)
las;PRON;them (feminine, direct object)
nada;PRON;nothing, anything
ayer;ADV;yesterday
muy;ADV;very
bien;ADV;well
más;ADV;more
menos;ADV;less, fewer
tan;ADV;as, so
normalmente;ADV;usually
frecuentemente;ADV;often
nunca;ADV;never
despacio;ADV;slowly
cuando;SCONJ;when
mientras;SCONJ;while
porque;SCONJ;because
como;SCONJ;as, like (in comparisons)
gracias;INTJ;thanks
sala;NOUN;living room;F
generalmente;ADV;generally
usualmente;ADV;usually
frecuencia;NOUN;frequency;F
regresar;VERB;to return, to go back
acordarse;VERB;to remember
cuarto;NOUN;room;M
adónde;ADV;where (to)
joven;ADJ;young
doctora;NOUN;doctor (female);F
"""

RULES = {
    'stem_change.e_ie': 'In stem-changing verbs, the stressed **e** becomes **ie** in yo, tú, él and ellos forms (pienso, piensas, piensa, piensan) but not in nosotros (pensamos).',
    'stem_change.o_ue': 'In stem-changing verbs, the stressed **o** becomes **ue** in yo, tú, él and ellos forms (duermo, duermes, duerme, duermen) but not in nosotros (dormimos).',
    'stem_change.e_i': 'In these **-ir** verbs the stressed **e** becomes **i** in yo, tú, él and ellos forms (pido, pides, pide, piden) but not in nosotros (pedimos).',
    'conocer.vs.saber': 'Use **conocer** for people and places you are familiar with (with personal **a** before a person) and **saber** for facts, answers and skills.',
    'reflexive.expanded': 'Reflexive verbs need a pronoun that matches the subject (me, te, se, nos, se) before the conjugated verb: me despierto, se acuesta.',
    'frequency.adverbs': 'Frequency words (**siempre**, **nunca**, **normalmente**, **a veces**) go before the verb; **nunca** already makes the sentence negative, so do not add **no**.',
    'object.direct': 'Direct object pronouns (lo, la, los, las, me, te, nos) replace the thing or person receiving the action and agree with it in gender and number.',
    'object.indirect': 'Indirect object pronouns (me, te, le, nos, les) say to or for whom something is done: **le** doy el libro = I give him/her the book.',
    'pronoun.position.present': 'Object pronouns go directly before the conjugated verb, after **no**: **no lo** veo, **me** llama.',
    'preterite.regular.ar': 'Regular **-ar** verbs form the preterite with -é, -aste, -ó, -amos, -aron (hablé, hablaste, habló, hablamos, hablaron).',
    'preterite.regular.er_ir': 'Regular **-er / -ir** verbs form the preterite with -í, -iste, -ió, -imos, -ieron (comí, comiste, comió, comimos, comieron).',
    'preterite.irregular.ser_ir': '**Ser** and **ir** share one preterite: fui, fuiste, fue, fuimos, fueron. Context tells you which verb it is.',
    'preterite.irregular.hacer': '**Hacer** has an irregular preterite stem: hice, hiciste, hizo, hicimos, hicieron.',
    'preterite.irregular.other': 'Many common verbs have irregular preterite stems and no accents (tuve, estuve, pude, puse, vine, dije, traje, di, vi). Some -ir verbs change the stem in él and ellos (durmió, pidieron).',
    'imperfect.regular': 'The imperfect describes habits and background in the past: -aba, -abas, -aba, -ábamos, -aban for -ar verbs; -ía, -ías, -ía, -íamos, -ían for -er and -ir verbs.',
    'imperfect.ser_ir_ver': 'Only three verbs are irregular in the imperfect: **ser** (era), **ir** (iba) and **ver** (veía).',
    'past.preterite_imperfect': 'Use the imperfect for background, habits and actions in progress, and the preterite for completed events that interrupt or follow them.',
    'comparatives': 'Compare with **más / menos + adjective + que** and equality with **tan + adjective + como**. Irregular: mejor, peor, mayor, menor.',
    'superlatives': 'The superlative is **el / la / los / las (+ noun) + más / menos + adjective + de**, and **el mejor / el peor** for best and worst.',
    'present_perfect': 'The present perfect is **haber** (he, has, ha, hemos, han) + past participle (-ado / -ido); irregular participles include hecho, dicho, escrito, visto, puesto, abierto.',
    'imperative.tu': 'The affirmative **tú** command usually equals the él form of the present (habla, come, abre). Irregular: di, haz, ve, pon, sal, ten, ven, sé.',
    'imperative.usted': 'The **usted** command uses the "opposite" vowel: -ar verbs take **-e** (hable), -er and -ir verbs take **-a** (coma, escriba); add **-n** for ustedes.',
    'usted.ustedes': '**Usted** (formal, one person) and **ustedes** (plural, formal or informal) take the same verb forms as él and ellos.',
    'por.vs.para.basic': 'Use **para** for purpose, recipient and deadline; use **por** for cause, exchange, duration and movement through a place.',
}

ALIASES = {}

CLITIC_NOTES = {
    'lo': '**lo** replaces a masculine thing (it) or a man (him) and goes before the conjugated verb.',
    'la': '**la** replaces a feminine thing (it) or a woman (her) and goes before the conjugated verb.',
    'los': '**los** replaces masculine or mixed plural things or people (them).',
    'las': '**las** replaces feminine plural things or people (them).',
    'me': '**me** means me (or to me) and goes before the conjugated verb.',
    'te': '**te** means you (or to you) and goes before the conjugated verb.',
    'nos': '**nos** means us (or to us) and goes before the conjugated verb.',
    'le': '**le** means to him, to her or to you (usted).',
    'les': '**les** means to them or to you all (ustedes).',
}

UNITS = {}

UNITS['A2.1'] = """
## stem_change.e_ie
I think the lesson is easy. | Pienso que la lección es fácil. ; hint=use pensar
The class starts at nine. | La clase empieza a las nueve.
We understand the question. | Entendemos la pregunta.
Do you prefer tea or coffee? | ¿Prefieres té o café?
He closes the window. | Él cierra la ventana.
They lose the keys. | Ellos pierden las llaves.
I want a new bicycle. | Quiero una bicicleta nueva.
The children prefer the park. | Los niños prefieren el parque.
She thinks about the trip. | Ella piensa en el viaje.
We start the project now. | Empezamos el proyecto ahora.
Do you understand the teacher? | ¿Entiendes a la maestra? ; alt=¿Entiendes al maestro?
I close the door at night. | Cierro la puerta por la noche.
He wants to eat now. | Él quiere comer ahora.
## stem_change.o_ue
I sleep eight hours. | Duermo ocho horas.
The coffee costs two pesos. | El café cuesta dos pesos.
We can study at home. | Podemos estudiar en casa.
She returns home at six. | Ella vuelve a casa a las seis. ; alt=Ella regresa a casa a las seis.
They find the keys on the table. | Ellos encuentran las llaves sobre la mesa.
I remember the song. | Recuerdo la canción. ; alt=Me acuerdo de la canción.
Do you have lunch at noon? | ¿Almuerzas al mediodía?
The boy sleeps in the bed. | El niño duerme en la cama.
We return to school on Monday. | Volvemos a la escuela el lunes. ; alt=Regresamos a la escuela el lunes.
Can you help my mom? | ¿Puedes ayudar a mi mamá?
The tickets cost fifty pesos. | Los boletos cuestan cincuenta pesos.
I play in the park on Saturday. | Juego en el parque el sábado.
They can't find the answer. | Ellos no encuentran la respuesta. ; alt=Ellos no pueden encontrar la respuesta.
## stem_change.e_i
I ask for the menu. | Pido el menú.
The waiter serves the soup. | El mesero sirve la sopa.
We ask for water. | Pedimos agua.
She repeats the question. | Ella repite la pregunta.
What do you ask for? | ¿Qué pides?
They serve fish at the restaurant. | (Ellos) sirven pescado en el restaurante.
I follow the teacher. | Sigo a la maestra. ; alt=Sigo al maestro.
He repeats the word two times. | Él repite la palabra dos veces.
## conocer.vs.saber
I know María. | Conozco a María.
I know the answer. | Sé la respuesta.
Do you know this city? | ¿Conoces esta ciudad?
We know how to cook. | Sabemos cocinar.
She knows my brother. | Ella conoce a mi hermano.
They know where the store is. | Ellos saben dónde está la tienda.
"""

UNITS['A2.2'] = """
## reflexive.expanded
I wake up at seven. | Me despierto a las siete.
She goes to bed at ten. | Ella se acuesta a las diez.
We sit in the living room. | Nos sentamos en el salón. ; alt=Nos sentamos en la sala.
He gets dressed quickly. | Él se viste rápido. ; fix=viste=vestirse
I feel happy. | Me siento feliz. ; alt=Yo me siento feliz. ; fix=siento=sentirse
They have fun at the party. | Ellos se divierten en la fiesta.
My name is Pedro. | Me llamo Pedro. ; fix=llamo=llamarse
What is your name? | ¿Cómo te llamas? ; fix=llamas=llamarse
You sit next to the door. | Te sientas junto a la puerta.
We go to bed at eleven. | Nos acostamos a las once.
She gets dressed in the bedroom. | Ella se viste en la habitación. ; fix=viste=vestirse
I sit near the window. | Me siento cerca de la ventana. ; fix=siento=sentarse
The children have fun in the garden. | Los niños se divierten en el jardín.
I feel tired. | Me siento cansado. ; alt=Me siento cansada. ; fix=siento=sentirse
She feels sad today. | Ella se siente triste hoy.
We wake up at six thirty. | Nos despertamos a las seis y media.
They go to bed early. | Ellos se acuestan temprano.
I get dressed and I eat. | Me visto y como. ; fix=como=comer
He is called Luis. | Él se llama Luis. ; fix=llama=llamarse
I don't wake up early on Sunday. | No me despierto temprano el domingo.
She doesn't go to bed at eleven. | Ella no se acuesta a las once.
We have fun with our friends. | Nos divertimos con nuestros amigos.
I worry about the exam. | Me preocupo por el examen.
You wake up early. | Te despiertas temprano.
## frequency.adverbs
I always wake up at six. | Siempre me despierto a las seis.
She never goes to bed early. | Ella nunca se acuesta temprano.
We usually eat at home. | Normalmente comemos en casa. ; alt=Generalmente comemos en casa. // Usualmente comemos en casa.
He never sleeps in the afternoon. | Él nunca duerme por la tarde.
They always have lunch together. | Siempre almuerzan juntos.
Sometimes I go to the park. | A veces voy al parque.
Do you always eat fruit? | ¿Siempre comes fruta?
She often reads the newspaper. | Ella lee el periódico frecuentemente. ; alt=Ella lee el periódico con frecuencia.
We never lose the keys. | Nunca perdemos las llaves.
I usually drink tea in the morning. | Normalmente bebo té por la mañana. ; alt=Generalmente bebo té por la mañana. // Usualmente bebo té por la mañana.
He always asks for coffee. | Él siempre pide café.
They never return early. | Ellos nunca vuelven temprano. ; alt=Ellos nunca regresan temprano.
Sometimes we prefer to walk. | A veces preferimos caminar.
I never sleep eight hours. | Nunca duermo ocho horas.
She always repeats the question. | Ella siempre repite la pregunta.
Usually the class starts at nine. | Normalmente la clase empieza a las nueve. ; alt=Generalmente la clase empieza a las nueve. // Usualmente la clase empieza a las nueve.
"""

UNITS['A2.3'] = """
## object.direct
I buy the book and I read it. | Compro el libro y lo leo.
She has the keys and uses them. | Ella tiene las llaves y las usa.
We see María and we call her. | Vemos a María y la llamamos.
He sees the children and helps them. | Él ve a los niños y los ayuda. ; fix=los=PRON
I make the soup and I eat it. | Preparo la sopa y la como. ; fix=como=comer ; alt=Hago la sopa y la como.
They buy the tickets and use them. | Ellos compran los boletos y los usan.
You see me. | Me ves.
I call you at six. | Te llamo a las seis.
She helps us. | Ella nos ayuda.
Do you see us? | ¿Nos ves?
They invite me to the party. | Me invitan a la fiesta.
I know him. | Lo conozco.
I know her. | La conozco.
I need the watch and I look for it. | Necesito el reloj y lo busco.
The teacher sees you. | La maestra te ve. ; alt=El maestro te ve.
I open the windows and I close them. | Abro las ventanas y las cierro.
## object.indirect
I give the book to Ana. | Le doy el libro a Ana.
She tells me the answer. | Ella me dice la respuesta.
We write a letter to them. | Les escribimos una carta.
He gives me the keys. | Él me da las llaves.
I tell you the answer. | Te digo la respuesta.
The teacher teaches us Spanish. | La maestra nos enseña español. ; alt=El maestro nos enseña español.
They give her the gift. | Ellos le dan el regalo.
I send you a photo. | Te mando una foto.
She buys me a coffee. | Ella me compra un café.
We bring the food to the children. | Les traemos la comida a los niños.
He writes me a letter. | Él me escribe una carta.
I send them the email. | Les mando el correo.
Do you give him the money? | ¿Le das el dinero?
She doesn't tell us the answer. | Ella no nos dice la respuesta.
## pronoun.position.present
I don't see the car and I don't hear it. | No veo el carro y no lo escucho.
I don't know her. | No la conozco.
He doesn't call me. | Él no me llama.
I read the letter and I don't understand it. | Leo la carta y no la entiendo.
Why don't you call me? | ¿Por qué no me llamas?
I always call her on Sunday. | Siempre la llamo el domingo.
They never help us. | Ellos nunca nos ayudan.
She never tells me anything. | Ella nunca me dice nada.
I look for my keys and I find them on the table. | Busco mis llaves y las encuentro sobre la mesa.
She calls him at night. | Ella lo llama por la noche.
"""

UNITS['A2.4'] = """
## preterite.regular.ar
Yesterday I spoke with the teacher. | Ayer hablé con la maestra. ; alt=Ayer hablé con el maestro.
She worked at the school yesterday. | Ella trabajó en la escuela ayer.
We studied for the exam. | Estudiamos para el examen.
They bought a new car. | Ellos compraron un carro nuevo.
You cooked the soup. | Cocinaste la sopa.
I arrived home at six. | Llegué a casa a las seis.
He listened to the music. | Él escuchó la música.
We walked in the park yesterday. | Ayer caminamos en el parque.
I looked for my keys. | Busqué mis llaves.
She called her mother. | Ella llamó a su mamá.
They danced at the party. | Ellos bailaron en la fiesta.
I paid the bill. | Pagué la cuenta.
You visited the museum. | Visitaste el museo.
We rested on Sunday. | Descansamos el domingo.
He helped his brother. | Él ayudó a su hermano.
They traveled to Mexico last year. | Ellos viajaron a México el año pasado.
I started the project. | Empecé el proyecto.
She prepared the food. | Ella preparó la comida.
We used the telephone. | Usamos el teléfono.
You practiced the song. | Practicaste la canción.
## preterite.regular.er_ir
I ate fruit. | Comí fruta.
She drank juice. | Ella bebió jugo.
We lived in Mexico for two years. | Vivimos en México dos años.
They sold the house. | Ellos vendieron la casa.
You learned Spanish. | Aprendiste español.
I read the letter. | Leí la carta.
He ran in the park. | Él corrió en el parque.
We opened the door. | Abrimos la puerta.
She wrote a poem. | Ella escribió un poema.
They received the money. | Ellos recibieron el dinero.
I decided to study. | Decidí estudiar.
You understood the answer. | Entendiste la respuesta.
We shared the food. | Compartimos la comida.
He lost his keys. | Él perdió sus llaves.
I went up to the room. | Subí a la habitación. ; alt=Subí al cuarto.
They read the newspaper. | Ellos leyeron el periódico.
She attended the meeting. | Ella asistió a la reunión.
We ate at the restaurant. | Comimos en el restaurante.
I described the house. | Describí la casa.
You returned home at eleven. | Volviste a casa a las once. ; alt=Regresaste a casa a las once.
"""

UNITS['A2.5'] = """
## preterite.irregular.ser_ir
I went to the market. | Fui al mercado. ; fix=fui=ir
She went to the cinema. | Ella fue al cine. ; fix=fue=ir
We went to the beach. | Fuimos a la playa. ; fix=fuimos=ir
They went to the museum. | Ellos fueron al museo. ; fix=fueron=ir
You went to the party. | Fuiste a la fiesta. ; fix=fuiste=ir
The movie was interesting. | La película fue interesante. ; fix=fue=ser
It was a long trip. | Fue un viaje largo. ; fix=fue=ser
He was my teacher last year. | Él fue mi maestro el año pasado. ; fix=fue=ser ; alt=Fue mi maestro el año pasado. // Él fue mi maestro el año pasado.
I was a student for four years. | Fui estudiante cuatro años. ; fix=fui=ser
The exam was difficult. | El examen fue difícil. ; fix=fue=ser
Where did you go yesterday? | ¿A dónde fuiste ayer? ; fix=fuiste=ir ; alt=¿Adónde fuiste ayer?
We were friends for ten years. | Fuimos amigos diez años. ; fix=fuimos=ser
The concert was on Friday. | El concierto fue el viernes. ; fix=fue=ser
She went to work. | Ella fue al trabajo. ; fix=fue=ir
## preterite.irregular.hacer
I did the homework. | Hice la tarea.
You made the soup. | Hiciste la sopa.
She did the exercise. | Ella hizo el ejercicio.
We made a plan. | Hicimos un plan.
They did the project. | Ellos hicieron el proyecto.
What did you do yesterday? | ¿Qué hiciste ayer?
He made a cake. | Él hizo un pastel.
I did the exercise at home. | Hice el ejercicio en casa.
## preterite.irregular.other
I had a problem. | Tuve un problema.
She was at home yesterday. | Ella estuvo en casa ayer.
Yesterday we could not go. | Ayer no pudimos ir.
I put the book on the table. | Puse el libro sobre la mesa.
They came on Friday. | Ellos vinieron el viernes.
He gave the answer. | Él dio la respuesta.
I brought the food. | Traje la comida.
She gave me a gift. | Ella me dio un regalo.
We saw a movie. | Vimos una película.
You said no. | Dijiste que no.
I saw your brother. | Vi a tu hermano.
They gave the keys to the teacher. | Ellos dieron las llaves al maestro. ; alt=Ellos dieron las llaves a la maestra.
We were in the park for two hours. | Estuvimos en el parque dos horas.
He wanted to sleep, but he could not. | Él quiso dormir, pero no pudo.
She refused to come. | Ella no quiso venir.
They put the books here. | Ellos pusieron los libros aquí.
He slept in the garden. | Él durmió en el jardín.
They asked for water. | Ellos pidieron agua.
"""

UNITS['A2.6'] = """
## imperfect.regular
When I was a child, I played in the park. | Cuando era niño, jugaba en el parque. ; alt=Cuando era niña, jugaba en el parque. // Cuando yo era niño, yo jugaba en el parque. ; fix=era=1S,jugaba=1S
We used to live in Mexico. | Vivíamos en México.
She used to work at a school. | Ella trabajaba en una escuela.
They used to eat at home. | Ellos comían en casa.
I used to sleep nine hours. | Dormía nueve horas. ; fix=dormía=1S
He used to walk to school. | Él caminaba a la escuela.
You used to study at night. | Estudiabas por la noche.
We used to read the newspaper. | Leíamos el periódico.
My grandfather used to cook. | Mi abuelo cocinaba.
The children used to sing. | Los niños cantaban.
She used to dance very well. | Ella bailaba muy bien.
We used to have a dog. | Teníamos un perro.
I used to want a bicycle. | Quería una bicicleta. ; fix=quería=1S
My mother always told the truth. | Mi mamá siempre decía la verdad. ; fix=decía=3S
You used to help your brother. | Ayudabas a tu hermano.
He used to drink coffee. | Él bebía café.
We used to travel in the summer. | Viajábamos en verano.
I used to live near the beach. | Vivía cerca de la playa. ; fix=vivía=1S
She used to sell fruit. | Ella vendía fruta.
They used to run in the morning. | Ellos corrían por la mañana.
It was raining. | Llovía. ; fix=llovía=3S ; hint=use the imperfect
I was tired and I wanted to sleep. | Estaba cansado y quería dormir. ; alt=Estaba cansada y quería dormir. ; fix=estaba=1S,quería=1S
We were at home when you called. | Estábamos en casa cuando llamaste.
My teacher used to teach English. | Mi maestra enseñaba inglés. ; alt=Mi maestro enseñaba inglés.
I used to listen to music. | Escuchaba música. ; fix=escuchaba=1S
They used to have a garden. | Ellos tenían un jardín.
You used to know the song. | Sabías la canción.
My house was near the park. | Mi casa estaba cerca del parque.
## imperfect.ser_ir_ver
I was a student. | Era estudiante. ; fix=era=1S
She was very kind. | Ella era muy amable.
We used to go to the beach. | Íbamos a la playa.
They used to go to the park on Sundays. | Ellos iban al parque los domingos.
I used to see my friends. | Veía a mis amigos. ; fix=veía=1S
You used to be my neighbor. | Eras mi vecino.
The city was small. | La ciudad era pequeña.
He used to go to the library. | Él iba a la biblioteca.
We used to see movies at the cinema. | Veíamos películas en el cine.
I used to go to school. | Iba a la escuela. ; fix=iba=1S
They used to be friends. | Ellos eran amigos.
The house was big. | La casa era grande.
"""

UNITS['A2.7'] = """
## past.preterite_imperfect
I was sleeping when you called. | Dormía cuando llamaste. ; fix=dormía=1S ; hint=use the imperfect
It was raining when we arrived. | Llovía cuando llegamos. ; fix=llovía=3S ; hint=use the imperfect
When I was a child, I went to the beach in the summer. | Cuando era niño, iba a la playa en verano. ; alt=Cuando era niña, iba a la playa en verano. ; fix=era=1S,iba=1S
Yesterday I went to the market. | Ayer fui al mercado. ; fix=fui=ir
She was cooking when I arrived. | Ella cocinaba cuando llegué. ; hint=use the imperfect
We were tired and we slept. | Estábamos cansados y dormimos. ; alt=Estábamos cansadas y dormimos.
He was reading the newspaper while I cooked. | Él leía el periódico mientras yo cocinaba. ; fix=leía=3S,cocinaba=1S ; hint=use the imperfect
I was tired and I went home. | Estaba cansado y volví a casa. ; alt=Estaba cansada y volví a casa. ; fix=estaba=1S
I had a dog when I was a child. | Tenía un perro cuando era niño. ; alt=Tenía un perro cuando era niña. ; fix=tenía=1S,era=1S
We bought the tickets yesterday. | Compramos los boletos ayer.
While we were walking, it started to rain. | Mientras caminábamos, empezó a llover. ; hint=use the imperfect
The movie started when we arrived. | La película empezó cuando llegamos.
I knew the answer, but I didn't say it. | Sabía la respuesta, pero no la dije. ; fix=sabía=1S,dije=pret
They were studying when the teacher arrived. | Ellos estudiaban cuando llegó la maestra. ; alt=Ellos estudiaban cuando llegó el maestro. ; hint=use the imperfect
Every Sunday we visited my grandmother. | Los domingos visitábamos a mi abuela.
Last Sunday we visited my grandmother. | El domingo pasado visitamos a mi abuela.
I wanted to sleep, but I had to study. | Quería dormir, pero tuve que estudiar. ; fix=quería=1S
She was happy because she won the game. | Ella estaba feliz porque ganó el juego.
## comparatives
My brother is taller than I. | Mi hermano es más alto que yo.
This book is more interesting than that book. | Este libro es más interesante que ese libro.
She is less tired than I. | Ella está menos cansada que yo.
The house is as big as the school. | La casa es tan grande como la escuela. ; fix=como=como:SCONJ
My mother is older than my father. | Mi mamá es mayor que mi papá.
This soup is better than that soup. | Esta sopa es mejor que esa sopa.
The coffee is worse than the tea. | El café es peor que el té.
I have more books than you. | Tengo más libros que tú.
He has fewer problems than I. | Él tiene menos problemas que yo.
The exam was easier than the project. | El examen fue más fácil que el proyecto. ; fix=fue=ser
The train is faster than the car. | El tren es más rápido que el carro.
My sister is as intelligent as my brother. | Mi hermana es tan inteligente como mi hermano. ; fix=como=como:SCONJ
The water is colder than yesterday. | El agua está más fría que ayer.
I am younger than my brother. | Soy menor que mi hermano. ; alt=Soy más joven que mi hermano.
## superlatives
She is the tallest girl in the class. | Ella es la niña más alta de la clase.
This is the best restaurant in the city. | Este es el mejor restaurante de la ciudad.
This is the biggest city in Mexico. | Esta es la ciudad más grande de México.
He is the most intelligent student. | Él es el estudiante más inteligente.
This is the worst day of the week. | Este es el peor día de la semana.
The oldest book is on the table. | El libro más viejo está sobre la mesa.
María is the youngest of my friends. | María es la menor de mis amigos. ; alt=María es la más joven de mis amigos.
That was the most difficult exam of the year. | Ese fue el examen más difícil del año. ; fix=fue=ser
"""

UNITS['A2.8'] = """
## present_perfect
I have eaten. | (Yo) he comido.
She has finished the homework. | Ella ha terminado la tarea.
We have seen that movie. | Hemos visto esa película.
They have returned home. | Ellos han vuelto a casa. ; alt=Ellos han regresado a casa.
Have you written the letter? | ¿Has escrito la carta?
I have never been in Mexico. | Nunca he estado en México.
He has done the homework. | Él ha hecho la tarea.
We have opened the windows. | Hemos abierto las ventanas. ; fix=abierto=abrir
Have you told him the answer? | ¿Le has dicho la respuesta?
She has put the books on the table. | Ella ha puesto los libros sobre la mesa.
## imperative.tu
Speak slowly. | Habla despacio. ; hint=tú (informal command) ; fix=habla=imp ; alt=Habla más despacio.
Eat the fruit. | Come la fruta. ; hint=tú (informal command) ; fix=come=imp
Open the door. | Abre la puerta. ; hint=tú (informal command) ; fix=abre=imp
Say the answer. | Di la respuesta. ; hint=tú (informal command) ; fix=di=decir:imp
Do the exercise. | Haz el ejercicio. ; hint=tú (informal command)
Come here. | Ven aquí. ; hint=tú (informal command) ; fix=ven=venir
Go to the garden. | Ve al jardín. ; hint=tú (informal command) ; fix=ve=ir
Be patient. | Sé paciente. ; hint=tú (informal command) ; fix=sé=ser
## imperative.usted
Speak slowly, please. | Hable despacio, por favor. ; hint=usted (formal command) ; alt=Hable más despacio, por favor.
Open the window, please. | Abra la ventana, por favor. ; hint=usted (formal command)
Eat the soup. | Coma la sopa. ; hint=usted (formal command)
Write your name. | Escriba su nombre. ; hint=usted (formal command)
Come here, please. | Venga aquí, por favor. ; hint=usted (formal command)
Close the door. | Cierre la puerta. ; hint=usted (formal command)
Wait here. | Espere aquí. ; hint=usted (formal command)
Read the letter. | Lea la carta. ; hint=usted (formal command)
## usted.ustedes
Sir, you are very kind. | Señor, usted es muy amable. ; hint=usted
Do you speak English? | ¿Ustedes hablan inglés? ; hint=ustedes (you, plural) ; alt=¿Hablan ustedes inglés? // ¿Hablan inglés?
Are you a doctor? | ¿Usted es doctor? ; alt=¿Es usted doctor? // ¿Usted es doctora? // ¿Es usted doctora? ; hint=usted (formal)
You are my friends. | Ustedes son mis amigos. ; hint=ustedes (you, plural)
Speak slowly, please. | Hablen despacio, por favor. ; hint=ustedes (formal command, plural)
Do you have the key? | ¿Tiene usted la llave? ; alt=¿Usted tiene la llave? ; hint=usted (formal)
## por.vs.para.basic
This gift is for you. | Este regalo es para ti.
I study for the exam. | Estudio para el examen.
Thank you for the help. | Gracias por la ayuda. ; fix=la=el ; noverb=1
We walk through the park. | Caminamos por el parque.
She works for her father. | Ella trabaja para su papá.
I pay ten pesos for the coffee. | Pago diez pesos por el café.
The book is for my brother. | El libro es para mi hermano.
I am going to the park to play. | Voy al parque para jugar.
"""
