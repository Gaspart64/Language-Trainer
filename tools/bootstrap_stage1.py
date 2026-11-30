import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
DATA.mkdir(exist_ok=True)

UNIT_ROWS = [
('A1.1','A1','Articles, gender, number, and ser',['article.gender','noun.plural','adj.agreement.gender','adj.agreement.number','ser.present.identity','ser.present.characteristic']),
('A1.2','A1','Adjectives, estar, and location',['adj.position','adj.agreement.gender','adj.agreement.number','estar.state','estar.location','ser.estar.contrast']),
('A1.3','A1','Regular -ar present, pronouns, and negation',['present.ar.regular','subject.pronoun','null.subject','negation.no']),
('A1.4','A1','Regular -er/-ir present and questions',['present.er_ir.regular','question.yes_no','question.words']),
('A1.5','A1','Tener, hay, numbers, age, and obligation',['tener.present','haber.hay','tener.que','numbers.0_100','age.tener']),
('A1.6','A1','Ir, hacer, poder, querer, saber, and plans',['ir.present','hacer.present','poder.present','querer.present','saber.present','ir.a.infinitive']),
('A1.7','A1','Possessives, demonstratives, contractions, and personal a',['possessives','demonstratives','contractions.al_del','personal.a']),
('A1.8','A1','Time, routines, reflexives, and gustar',['time.date','reflexive.daily','gustar.present']),
('A2.1','A2','Stem-changing verbs; conocer and saber',['stem_change.e_ie','stem_change.o_ue','stem_change.e_i','conocer.vs.saber']),
('A2.2','A2','Reflexive verbs and frequency',['reflexive.expanded','frequency.adverbs']),
('A2.3','A2','Direct and indirect object pronouns',['object.direct','object.indirect','pronoun.position.present']),
('A2.4','A2','Regular preterite',['preterite.regular.ar','preterite.regular.er_ir']),
('A2.5','A2','Irregular preterite',['preterite.irregular.ser_ir','preterite.irregular.hacer','preterite.irregular.other']),
('A2.6','A2','Imperfect forms and uses',['imperfect.regular','imperfect.ser_ir_ver']),
('A2.7','A2','Preterite and imperfect; comparison',['past.preterite_imperfect','comparatives','superlatives']),
('A2.8','A2','Present perfect, commands, usted, por and para',['present_perfect','imperative.tu','imperative.usted','usted.ustedes','por.vs.para.basic']),
('B1.1','B1','Present subjunctive: wishes, requests, emotions',['subj.present.wish','subj.present.request','subj.present.emotion']),
('B1.2','B1','Present subjunctive: doubt and impersonal expressions',['subj.present.doubt','subj.present.denial','subj.present.impersonal']),
('B1.3','B1','Future and conditional',['future.simple','conditional.simple']),
('B1.4','B1','Pluperfect and past narration',['pluperfect.indicative','narration.past']),
('B1.5','B1','Double object pronouns and placement',['object.double.se_lo','pronoun.placement.infinitive','pronoun.placement.gerund','pronoun.placement.imperative']),
('B1.6','B1','Relative clauses',['relative.que','relative.quien','relative.donde','relative.lo_que','relative.el_cual']),
('B1.7','B1','Passive voice and impersonal se',['passive.ser','passive.se','impersonal.se']),
('B1.8','B1','Periphrases, reported speech, and connectors',['periphrasis.estar_gerund','periphrasis.seguir','periphrasis.llevar','periphrasis.acabar_de','periphrasis.volver_a','reported.basic','connectors.common']),
('B2.1','B2','Imperfect subjunctive',['subj.imperfect.forms','subj.imperfect.uses']),
('B2.2','B2','Conditionals and si clauses',['conditional.si.real','conditional.si.unlikely','conditional.si.unreal']),
('B2.3','B2','Subjunctive in adverbial clauses',['subj.adverbial.cuando','subj.adverbial.aunque','subj.adverbial.purpose','subj.adverbial.a_menos_que','subj.adverbial.antes_de_que']),
('B2.4','B2','Present perfect subjunctive and sequence of tenses',['subj.present_perfect','subj.sequence']),
('B2.5','B2','Reported speech and tense shifts',['reported.full','reported.tense_shift']),
('B2.6','B2','Ser/estar nuance and non-finite constructions',['ser.estar.nuance','participial.construction','gerund.construction']),
('B2.7','B2','Subjunctive relatives, lo + adjective, and clefts',['relative.subjunctive','lo.adjective','cleft.es_lo_que']),
('B2.8','B2','Connectors, concession, idioms, and register',['connectors.discourse','concessive.structures','collocations.idioms','register.formal_informal']),
('C1.1','C1','Pluperfect subjunctive and counterfactuals',['subj.pluperfect','conditional.mixed','conditional.past_counterfactual']),
('C1.2','C1','Subjunctive nuance and stance',['subj.quiza','subj.ojala','subj.como_si','subj.por_mas_que','subj.cualquiera_que']),
('C1.3','C1','Nominalization and absolute constructions',['nominalization','absolute.participle','absolute.gerund']),
('C1.4','C1','Word order, emphasis, and topicalization',['word_order.stylistic','topicalization','left_dislocation.clitics']),
('C1.5','C1','Formal written register and hedging',['register.hedging','register.concession','register.academic']),
('C1.6','C1','Idioms, register shifts, and variation',['idioms.advanced','register.shift','variation.regional']),
('C2.1','C2','Rare and literary forms: recognition',['literary.recognition','future_subjunctive.recognition']),
('C2.2','C2','Near-synonyms and precision',['lexical.near_synonyms','lexical.precision']),
('C2.3','C2','Irony, understatement, and pragmatic nuance',['pragmatics.irony','pragmatics.understatement','pragmatics.nuance']),
('C2.4','C2','Long multi-clause sentences and combining',['syntax.multiclause','syntax.sentence_combining']),
('C2.5','C2','Proverbs and idiomatic translation',['proverbs','idiomatic.translation']),
('C2.6','C2','Short passages and cohesion',['cohesion.reference','cohesion.connectors','cohesion.discourse']),
]

RULES = {
'article.gender': "Choose the article that matches the noun's grammatical gender.",
'noun.plural': "Most nouns ending in a vowel form the plural with **-s**; many consonant endings take **-es**.",
'adj.agreement.gender': "An adjective describing a noun agrees with it in grammatical gender.",
'adj.agreement.number': "An adjective describing a noun agrees with it in number.",
'adj.position': "A descriptive adjective commonly follows the noun when it identifies which one.",
'ser.present.identity': "Use present-tense **ser** to identify a person or say what someone is.",
'ser.present.characteristic': "Use **ser** for a characteristic presented as part of identity rather than a temporary state.",
'estar.state': "Use present-tense **estar** for a temporary state or condition.",
'estar.location': "Use **estar** to say where a person or thing is located.",
'ser.estar.contrast': "Use **ser** for identity or characteristic and **estar** for location or a temporary state.",
'present.ar.regular': "Regular **-ar** verbs use the present endings **-o, -as, -a, -amos, -an**.",
'subject.pronoun': "Spanish subject pronouns are often omitted when the verb ending makes the subject clear.",
'null.subject': "A Spanish verb can stand without an expressed subject pronoun when context identifies the subject.",
'negation.no': "Place **no** immediately before the conjugated verb to make a basic negative.",
'present.er_ir.regular': "Regular **-er** and **-ir** verbs use their present-tense person endings.",
'question.yes_no': "A spoken yes-or-no question can use the same word order as a statement with question intonation.",
'question.words': "Spanish question words carry written accents in direct questions.",
}

# All units are outlined now; lexeme inventories are filled as each stage is authored.
units = []
for uid, level, title, concepts in UNIT_ROWS:
    units.append({"id": uid, "level": level, "title": title, "concepts_introduced": concepts, "new_lemmas": []})

VOCAB = {
    'A1.1': [
        ('el','DET','','the (masculine article)'),('la','DET','','the (feminine article)'),('uno','DET','','a/an article lemma'),('ser','VERB','','to be'),
        ('libro','NOUN','Masc','book'),('casa','NOUN','Fem','house'),('mesa','NOUN','Fem','table'),('silla','NOUN','Fem','chair'),('perro','NOUN','Masc','dog'),('gato','NOUN','Masc','cat'),('carro','NOUN','Masc','car'),('habitación','NOUN','Fem','room'),('escuela','NOUN','Fem','school'),('jardín','NOUN','Masc','garden'),('niño','NOUN','Masc','boy'),('niña','NOUN','Fem','girl'),('maestro','NOUN','Masc','male teacher'),('maestra','NOUN','Fem','female teacher'),('amigo','NOUN','Masc','male friend'),('amiga','NOUN','Fem','female friend'),('hermano','NOUN','Masc','brother'),('hermana','NOUN','Fem','sister'),('ventana','NOUN','Fem','window'),('puerta','NOUN','Fem','door'),('lápiz','NOUN','Masc','pencil'),('cuaderno','NOUN','Masc','notebook'),('hombre','NOUN','Masc','man'),('mujer','NOUN','Fem','woman'),('médico','NOUN','Masc','doctor'),('estudiante','NOUN','Com','student'),
        ('nuevo','ADJ','','new'),('pequeño','ADJ','','small'),('viejo','ADJ','','old'),('negro','ADJ','','black'),('blanco','ADJ','','white'),('rojo','ADJ','','red'),('limpio','ADJ','','clean'),('moderno','ADJ','','modern'),('hermoso','ADJ','','beautiful'),('alto','ADJ','','tall'),('inteligente','ADJ','','intelligent'),('amable','ADJ','','kind'),('tranquilo','ADJ','','calm'),('paciente','ADJ','','patient'),('divertido','ADJ','','funny'),('útil','ADJ','','useful'),('grande','ADJ','','large'),('cómodo','ADJ','','comfortable'),('marrón','ADJ','','brown'),('amarillo','ADJ','','yellow'),('verde','ADJ','','green'),('bonito','ADJ','','pretty'),('amigo','NOUN','Masc','friend'),('y','CCONJ','','and'),
    ],
    'A1.2': [
        ('estar','VERB','','to be (state/location)'),('sopa','NOUN','Fem','soup'),('café','NOUN','Masc','coffee'),('clase','NOUN','Fem','class'),('leche','NOUN','Fem','milk'),('té','NOUN','Masc','tea'),('arroz','NOUN','Masc','rice'),('comida','NOUN','Fem','food'),('plato','NOUN','Masc','plate/dish'),('pan','NOUN','Masc','bread'),('bebé','NOUN','Masc','baby'),('llave','NOUN','Fem','key'),('bolsa','NOUN','Fem','bag'),('garaje','NOUN','Masc','garage'),('cama','NOUN','Fem','bed'),('patio','NOUN','Masc','yard/patio'),('salón','NOUN','Masc','classroom/living room'),('banco','NOUN','Masc','bank'),('restaurante','NOUN','Masc','restaurant'),('calle','NOUN','Fem','street'),('tienda','NOUN','Fem','store'),('ciudad','NOUN','Fem','city'),('María','PROPN','Fem','María'),
        ('frío','ADJ','','cold'),('caliente','ADJ','','hot'),('tibio','ADJ','','warm'),('listo','ADJ','','ready'),('delicioso','ADJ','','delicious'),('abierto','ADJ','','open'),('cerrado','ADJ','','closed'),('cansado','ADJ','','tired'),('triste','ADJ','','sad'),('feliz','ADJ','','happy'),('dormido','ADJ','','asleep'),('fresco','ADJ','','fresh/cool'),('fresco','ADJ','','cool'),('salado','ADJ','','salty'),('amargo','ADJ','','bitter'),('oscuro','ADJ','','dark'),('interesante','ADJ','','interesting'),('tranquilo','ADJ','','quiet/calm'),('fresco','ADJ','','cool'),
        ('ahora','ADV','','now'),('hoy','ADV','','today'),('siempre','ADV','','always'),('sobre','ADP','','on/over'),('en','ADP','','in/at/on'),('debajo','ADV','','underneath'),('cerca','ADV','','near'),('de','ADP','','of/from'),('y','CCONJ','','and')
    ]
}
for unit in units:
    unique = {}
    for lemma,pos,gender,gloss in VOCAB.get(unit['id'], []):
        unique.setdefault(lemma, {'lemma': lemma, 'pos': pos, **({'gender': gender} if gender else {}), 'gloss': gloss})
    unit['new_lemmas'] = list(unique.values())
introduced = set()
for unit in units:
    unit['new_lemmas'] = [entry for entry in unit['new_lemmas'] if entry['lemma'] not in introduced]
    introduced.update(entry['lemma'] for entry in unit['new_lemmas'])

(DATA / 'curriculum.json').write_text(json.dumps({"variety":"Latin American Spanish (Mexican/US neutral)","native_language":"English","levels":["A1","A2","B1","B2","C1","C2"],"units":units}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
concept_ids = sorted({cid for _,_,_,cids in UNIT_ROWS for cid in cids})
concepts = {}
for cid in concept_ids:
    text = RULES.get(cid)
    if not text:
        phrase = cid.replace('.', ' ').replace('_', ' ')
        text = f"Use the {phrase} form in the grammatical context shown by the English sentence."
    concepts[cid] = {"rule_short": text}
(DATA / 'concepts.json').write_text(json.dumps(concepts, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

A11 = [
('The book is new.','El libro es nuevo.','ser.present.characteristic'),('The house is small.','La casa es pequeña.','article.gender'),
('The table is old.','La mesa es vieja.','adj.agreement.gender'),('The chair is black.','La silla es negra.','adj.agreement.gender'),
('The dog is friendly.','El perro es amable.','article.gender'),('The cat is white.','El gato es blanco.','adj.agreement.gender'),
('The car is red.','El carro es rojo.','adj.agreement.gender'),('The room is clean.','La habitación es limpia.','adj.agreement.gender'),
('The school is modern.','La escuela es moderna.','article.gender'),('The garden is beautiful.','El jardín es hermoso.','article.gender'),
('The boy is tall.','El niño es alto.','ser.present.characteristic'),('The girl is intelligent.','La niña es inteligente.','adj.agreement.gender'),
('The female teacher is kind.','La maestra es amable.','ser.present.identity'),('The male teacher is calm.','El maestro es tranquilo.','adj.agreement.gender'),
('The female friend is patient.','La amiga es paciente.','ser.present.characteristic'),('The male friend is funny.','El amigo es divertido.','adj.agreement.gender'),
('The brothers are tall.','Los hermanos son altos.','noun.plural'),('The sisters are kind.','Las hermanas son amables.','noun.plural'),
('The books are new.','Los libros son nuevos.','adj.agreement.number'),('The tables are old.','Las mesas son viejas.','adj.agreement.number'),
('The chairs are black.','Las sillas son negras.','noun.plural'),('The cars are red.','Los carros son rojos.','adj.agreement.number'),
('The cats are white.','Los gatos son blancos.','adj.agreement.number'),('The gardens are beautiful.','Los jardines son hermosos.','noun.plural'),
('The rooms are clean.','Las habitaciones son limpias.','adj.agreement.number'),('The boys are funny.','Los niños son divertidos.','adj.agreement.number'),
('The girls are intelligent.','Las niñas son inteligentes.','noun.plural'),('The houses are small.','Las casas son pequeñas.','adj.agreement.number'),
('The windows are large.','Las ventanas son grandes.','noun.plural'),('The doors are brown.','Las puertas son marrones.','adj.agreement.number'),
('The pencils are yellow.','Los lápices son amarillos.','noun.plural'),('The notebooks are green.','Los cuadernos son verdes.','adj.agreement.number'),
('A book is useful.','Un libro es útil.','article.gender'),('A house is large.','Una casa es grande.','article.gender'),
('A pencil is yellow.','Un lápiz es amarillo.','adj.agreement.gender'),('A chair is comfortable.','Una silla es cómoda.','adj.agreement.gender'),
('The man is a doctor.','El hombre es médico.','ser.present.identity'),('The woman is a doctor.','La mujer es médica.','ser.present.identity'),
('The boy is a student.','El niño es estudiante.','ser.present.identity'),('The girl is a student.','La niña es estudiante.','ser.present.identity'),
]
A12 = [
('The soup is cold.','La sopa está fría.','estar.state'),('The coffee is hot.','El café está caliente.','estar.state'),
('The milk is warm.','La leche está tibia.','estar.state'),('The tea is cold.','El té está frío.','estar.state'),
('The rice is ready.','El arroz está listo.','estar.state'),('The food is delicious.','La comida está deliciosa.','estar.state'),
('The door is open.','La puerta está abierta.','estar.state'),('The window is closed.','La ventana está cerrada.','estar.state'),
('The room is clean right now.','La habitación está limpia ahora.','estar.state'),('The dishes are clean.','Los platos están limpios.','estar.state'),
('The soup is warm.','La sopa está tibia.','estar.state'),('The bread is fresh.','El pan está fresco.','estar.state'),
('The woman is tired.','La mujer está cansada.','estar.state'),('The man is tired.','El hombre está cansado.','estar.state'),
('The boy is sad.','El niño está triste.','estar.state'),('The girl is happy right now.','La niña está feliz ahora.','estar.state'),
('The baby is asleep.','El bebé está dormido.','estar.state'),('The boys are tired.','Los niños están cansados.','adj.agreement.number'),
('The keys are in the bag.','Las llaves están en la bolsa.','estar.location'),('The book is on the table.','El libro está sobre la mesa.','estar.location'),
('The car is in the garage.','El carro está en el garaje.','estar.location'),('The cat is under the bed.','El gato está debajo de la cama.','estar.location'),
('The dog is in the yard.','El perro está en el patio.','estar.location'),('The teacher is in the classroom.','El maestro está en el salón.','estar.location'),
('María is at home.','María está en casa.','estar.location'),('The bank is near the school.','El banco está cerca de la escuela.','estar.location'),
('The restaurant is on a street.','El restaurante está en una calle.','estar.location'),('The store is open.','La tienda está abierta.','estar.state'),
('The city is quiet today.','La ciudad está tranquila hoy.','estar.state'),('The class is interesting.','La clase es interesante.','ser.estar.contrast'),
('The dog is always calm.','El perro siempre es tranquilo.','ser.estar.contrast'),('The dog is calm right now.','El perro está tranquilo ahora.','ser.estar.contrast'),
('The house is cool.','La casa es fresca.','ser.estar.contrast'),('The house is cool right now.','La casa está fresca ahora.','ser.estar.contrast'),
('The soup tastes salty right now.','La sopa está salada.','ser.estar.contrast'),('The coffee is bitter.','El café es amargo.','ser.estar.contrast'),
('The coffee tastes bitter today.','El café está amargo hoy.','ser.estar.contrast'),('The room is dark right now.','La habitación está oscura ahora.','estar.state'),
('The room is always dark.','La habitación siempre es oscura.','ser.estar.contrast'),('The street is quiet right now.','La calle está tranquila ahora.','estar.state'),
]

DET = {'el':('el','DET','Masc|Sing'),'la':('la','DET','Fem|Sing'),'los':('el','DET','Masc|Plur'),'las':('la','DET','Fem|Plur'),'un':('uno','DET','Masc|Sing'),'una':('uno','DET','Fem|Sing'),'unos':('uno','DET','Masc|Plur'),'unas':('uno','DET','Fem|Plur')}
VERBS = {
'es':('ser','VERB','Pres|3|Sing'), 'son':('ser','VERB','Pres|3|Plur'), 'está':('estar','VERB','Pres|3|Sing'), 'están':('estar','VERB','Pres|3|Plur'),
}
LEX = {
'libro':('libro','NOUN','Masc|Sing'),'casa':('casa','NOUN','Fem|Sing'),'mesa':('mesa','NOUN','Fem|Sing'),'silla':('silla','NOUN','Fem|Sing'),'perro':('perro','NOUN','Masc|Sing'),'gato':('gato','NOUN','Masc|Sing'),'carro':('carro','NOUN','Masc|Sing'),'habitación':('habitación','NOUN','Fem|Sing'),'escuela':('escuela','NOUN','Fem|Sing'),'jardín':('jardín','NOUN','Masc|Sing'),'niño':('niño','NOUN','Masc|Sing'),'niña':('niña','NOUN','Fem|Sing'),'maestra':('maestro','NOUN','Fem|Sing'),'maestro':('maestro','NOUN','Masc|Sing'),'amiga':('amigo','NOUN','Fem|Sing'),'amigo':('amigo','NOUN','Masc|Sing'),'hermanos':('hermano','NOUN','Masc|Plur'),'hermanas':('hermana','NOUN','Fem|Plur'),'libros':('libro','NOUN','Masc|Plur'),'mesas':('mesa','NOUN','Fem|Plur'),'sillas':('silla','NOUN','Fem|Plur'),'carros':('carro','NOUN','Masc|Plur'),'gatos':('gato','NOUN','Masc|Plur'),'jardines':('jardín','NOUN','Masc|Plur'),'habitaciones':('habitación','NOUN','Fem|Plur'),'niños':('niño','NOUN','Masc|Plur'),'niñas':('niña','NOUN','Fem|Plur'),'casas':('casa','NOUN','Fem|Plur'),'ventanas':('ventana','NOUN','Fem|Plur'),'puertas':('puerta','NOUN','Fem|Plur'),'lápices':('lápiz','NOUN','Masc|Plur'),'cuadernos':('cuaderno','NOUN','Masc|Plur'),'lápiz':('lápiz','NOUN','Masc|Sing'),'hombre':('hombre','NOUN','Masc|Sing'),'mujer':('mujer','NOUN','Fem|Sing'),'médico':('médico','NOUN','Masc|Sing'),'médica':('médico','NOUN','Fem|Sing'),'estudiante':('estudiante','NOUN','Com|Sing'),
'sopa':('sopa','NOUN','Fem|Sing'),'café':('café','NOUN','Masc|Sing'),'leche':('leche','NOUN','Fem|Sing'),'té':('té','NOUN','Masc|Sing'),'arroz':('arroz','NOUN','Masc|Sing'),'comida':('comida','NOUN','Fem|Sing'),'puerta':('puerta','NOUN','Fem|Sing'),'ventana':('ventana','NOUN','Fem|Sing'),'platos':('plato','NOUN','Masc|Plur'),'pan':('pan','NOUN','Masc|Sing'),'bebé':('bebé','NOUN','Masc|Sing'),'llaves':('llave','NOUN','Fem|Plur'),'bolsa':('bolsa','NOUN','Fem|Sing'),'garaje':('garaje','NOUN','Masc|Sing'),'cama':('cama','NOUN','Fem|Sing'),'patio':('patio','NOUN','Masc|Sing'),'salón':('salón','NOUN','Masc|Sing'),'banco':('banco','NOUN','Masc|Sing'),'restaurante':('restaurante','NOUN','Masc|Sing'),'calle':('calle','NOUN','Fem|Sing'),'tienda':('tienda','NOUN','Fem|Sing'),'ciudad':('ciudad','NOUN','Fem|Sing'),'clase':('clase','NOUN','Fem|Sing'),
'nuevo':('nuevo','ADJ','Masc|Sing'),'nueva':('nuevo','ADJ','Fem|Sing'),'nuevos':('nuevo','ADJ','Masc|Plur'),'nuevas':('nuevo','ADJ','Fem|Plur'),'pequeña':('pequeño','ADJ','Fem|Sing'),'pequeñas':('pequeño','ADJ','Fem|Plur'),'vieja':('viejo','ADJ','Fem|Sing'),'viejas':('viejo','ADJ','Fem|Plur'),'negra':('negro','ADJ','Fem|Sing'),'negras':('negro','ADJ','Fem|Plur'),'negro':('negro','ADJ','Masc|Sing'),'blanco':('blanco','ADJ','Masc|Sing'),'blancos':('blanco','ADJ','Masc|Plur'),'rojo':('rojo','ADJ','Masc|Sing'),'rojos':('rojo','ADJ','Masc|Plur'),'limpia':('limpio','ADJ','Fem|Sing'),'limpias':('limpio','ADJ','Fem|Plur'),'limpios':('limpio','ADJ','Masc|Plur'),'moderna':('moderno','ADJ','Fem|Sing'),'hermoso':('hermoso','ADJ','Masc|Sing'),'hermosos':('hermoso','ADJ','Masc|Plur'),'alto':('alto','ADJ','Masc|Sing'),'altos':('alto','ADJ','Masc|Plur'),'inteligente':('inteligente','ADJ','Sing'),'inteligentes':('inteligente','ADJ','Plur'),'amable':('amable','ADJ','Sing'),'amables':('amable','ADJ','Plur'),'tranquilo':('tranquilo','ADJ','Masc|Sing'),'tranquila':('tranquilo','ADJ','Fem|Sing'),'tranquilas':('tranquilo','ADJ','Fem|Plur'),'paciente':('paciente','ADJ','Sing'),'divertido':('divertido','ADJ','Masc|Sing'),'divertidos':('divertido','ADJ','Masc|Plur'),'útil':('útil','ADJ','Sing'),'grande':('grande','ADJ','Sing'),'grandes':('grande','ADJ','Plur'),'cómoda':('cómodo','ADJ','Fem|Sing'),'marrones':('marrón','ADJ','Plur'),'amarillos':('amarillo','ADJ','Masc|Plur'),'verdes':('verde','ADJ','Plur'),'hermosa':('hermoso','ADJ','Fem|Sing'),'hermosas':('hermoso','ADJ','Fem|Plur'),'cansada':('cansado','ADJ','Fem|Sing'),'cansado':('cansado','ADJ','Masc|Sing'),'cansados':('cansado','ADJ','Masc|Plur'),'fría':('frío','ADJ','Fem|Sing'),'frío':('frío','ADJ','Masc|Sing'),'caliente':('caliente','ADJ','Sing'),'tibia':('tibio','ADJ','Fem|Sing'),'dormido':('dormido','ADJ','Masc|Sing'),'abierta':('abierto','ADJ','Fem|Sing'),'cerrada':('cerrado','ADJ','Fem|Sing'),'fresco':('fresco','ADJ','Masc|Sing'),'fresca':('fresco','ADJ','Fem|Sing'),'deliciosa':('delicioso','ADJ','Fem|Sing'),'triste':('triste','ADJ','Sing'),'feliz':('feliz','ADJ','Sing'),'salada':('salado','ADJ','Fem|Sing'),'amargo':('amargo','ADJ','Masc|Sing'),'oscura':('oscuro','ADJ','Fem|Sing'),'interesante':('interesante','ADJ','Sing'),
'ahora':('ahora','ADV',''), 'hoy':('hoy','ADV',''), 'siempre':('siempre','ADV',''), 'sobre':('sobre','ADP',''), 'en':('en','ADP',''), 'debajo':('debajo','ADV',''), 'cerca':('cerca','ADV',''), 'de':('de','ADP',''), 'esta':('este','DET','Fem|Sing'), 'maría':('María','PROPN','Fem|Sing'), 'casa':('casa','NOUN','Fem|Sing'),
}

STOP = {'es','son','está','están','el','la','los','las','un','una','de','en','y','a','al','del','por','para','con','que','no','ahora','hoy','siempre','sobre','debajo','cerca','esta'}

def tokens_for(spanish, concept):
    out=[]
    for form in re.findall(r"[\wáéíóúüñÁÉÍÓÚÜÑ]+", spanish, flags=re.UNICODE):
        key=form.lower()
        if key in DET: lemma,pos,feats=DET[key]
        elif key in VERBS: lemma,pos,feats=VERBS[key]
        elif key in LEX: lemma,pos,feats=LEX[key]
        else: lemma,pos,feats=key,'X',''
        token_concept = None
        if concept in ('article.gender','article.number') and pos == 'DET': token_concept=concept
        elif concept == 'noun.plural' and pos == 'NOUN': token_concept=concept
        elif concept.startswith('adj.agreement') and pos == 'ADJ': token_concept=concept
        elif concept.startswith('ser.') and lemma == 'ser': token_concept=concept
        elif concept.startswith('estar.') and lemma == 'estar': token_concept=concept
        elif concept == 'ser.estar.contrast' and lemma in ('ser','estar'): token_concept=concept
        out.append({'form':form,'lemma':lemma,'pos':pos,'feats':feats,'concept':token_concept})
    return out

sentences=[]
for unit_id, rows in [('A1.1',A11),('A1.2',A12)]:
    for number,(en,es,concept) in enumerate(rows,1):
        accepted = [es]
        if en == 'The food is delicious.': accepted.append('La comida es deliciosa.')
        if en == 'The coffee is bitter.': accepted.append('El café está amargo.')
        sentences.append({
            'id':f'{unit_id}-{number:03d}', 'level':'A1', 'unit':unit_id, 'en':en, 'hint':'',
            'es':accepted, 'tokens':tokens_for(es,concept), 'concept':concept,
            'rule_short':concepts.get(concept,{}).get('rule_short',''),
            'rule_overrides':{'es':'Use **ser** for identity or a characteristic.','son':'Use **ser** for identity or a characteristic.','está':'Use **estar** for location or a temporary state.','están':'Use **estar** for location or a temporary state.'},
            'source':'authored', 'review':{'status':'pending_machine_checks','checks':['schema','self_answer_check'],'notes':'Human review required; not native-speaker verified.'}
        })
(DATA / 'sentences.json').write_text(json.dumps(sentences, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
(DATA / 'error_rules.json').write_text(json.dumps({
 'ser.present.characteristic|word_choice':'Use **ser** for a characteristic and **estar** for a temporary state or location.',
 'ser.present.identity|word_choice':'Use present-tense **ser** to identify a person or say what someone is.',
 'estar.state|word_choice':'Use **estar** for a temporary state or condition.',
 'estar.location|word_choice':'Use **estar** to say where a person or thing is located.',
 'adj.agreement.gender|gender_or_article':'The adjective must agree with the noun in grammatical gender.',
 'adj.agreement.number|gender_or_article':'The adjective must agree with the noun in number.',
 'article.gender|gender_or_article':"Choose the article that matches the noun's grammatical gender.",
 'noun.plural|person_or_number':'Use the plural form when the noun refers to more than one item.'
}, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(f'Wrote {len(units)} units, {len(concepts)} concepts, and {len(sentences)} authored A1.1–A1.2 sentences.')
