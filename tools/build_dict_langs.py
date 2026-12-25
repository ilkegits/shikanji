"""The dictionary in German, French, Italian, Spanish and Portuguese: dict/<lang>/... for the app this file sits in
   (the same file is in ShiHanzi, ShiKanji and ShiHangul).

   python -X utf8 tools/build_dict_langs.py C:/Users/ilkem/.shicards/dict-src --todo      lists what is not translated yet, then in dict-src:
   node mt.mjs de todo-hanzi.json      (fr, it, es, pt; todo-kanji.json, todo-hangul.json)
   python -X utf8 tools/build_dict_langs.py C:/Users/ilkem/.shicards/dict-src

   dict/<lang>/words.tsv    place in the app's own dictionary file (0 = its first word) <TAB> word <TAB> meanings ("; " between senses).
                            The word is there to check the place: after a rebuild of the English file, run this again.
   dict/<lang>/more/N.tsv   ShiHangul: the explanations, line for line with dict/more/N.tsv, senses split by " || "
   dict/<lang>/kanji.tsv    ShiKanji: kanji <TAB> meanings <TAB> the meanings of its example words, split by "|"

   Where a dictionary written by people exists it is used: HanDeDict (Chinese-German), CFDICT (Chinese-French), JMdict's own
   German, French and Spanish, KANJIDIC2's French, Spanish and Portuguese, KRDict's own Spanish and French. The rest is a machine
   translation of the English meanings (dict-src/tm/<lang>.json, made by dict-src/mt.mjs), which also decides which sense of a
   people-made entry comes first, so both languages open with the same meaning. Only the common words are in so far (COMMON)."""
import sys, os, re, json, unicodedata
SRC = sys.argv[1]; DICT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dict')
LANGS = ['de', 'fr', 'it', 'es', 'pt']
APP = next(a for a, f in (('hanzi', 'zh-en.tsv'), ('kanji', 'ja-en.tsv'), ('hangul', 'ko-en.tsv')) if os.path.exists(os.path.join(DICT, f)))
BASE = {'hanzi': 'zh-en.tsv', 'kanji': 'ja-en.tsv', 'hangul': 'ko-en.tsv'}[APP]
rd = lambda *p: open(os.path.join(*p), encoding='utf8')
TM = {l: json.load(rd(SRC, 'tm', l + '.json')) if os.path.exists(os.path.join(SRC, 'tm', l + '.json')) else {} for l in LANGS}

rows = []   # exactly the lines the app keeps (loadDict)
for l in rd(DICT, BASE):
    c = l.rstrip('\r\n').split('\t')
    if l[0] != '#' and len(c) > 2 and c[2]: rows.append(c)
if APP == 'hanzi':   # the HSK words and the 15,000 most used
    hsk = {l.split('\t')[1] for l in rd(DICT, 'hsk.tsv') if l[0] != '#' and '\t' in l}
    common = [i for i, r in enumerate(rows) if i < 15000 or r[0] in hsk]
elif APP == 'kanji': common = list(range(22000))   # the JLPT words, then JMdict's common ones
else: common = [i for i, r in enumerate(rows) if len(r) > 4 and r[4]]   # the TOPIK words

fold = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c)).replace('ß', 'ss')
stems = lambda s: {w[:6] for w in re.findall(r'[a-z]{3,}', fold(re.sub(r'\([^)]*\)', ' ', s)))}
SEX = re.compile(r'geschlechtsv|homosex|koitus|sexo|sexual|penis|vulva|vagin|rapport', re.I)
SEXEN = re.compile(r'sex|penis|vagin|vulva|intercourse|testic|homo', re.I)
def join(senses, mt, en):
    """a people-made entry as one line: at most 5 senses of 4 words, the sense the English opens with first"""
    out, seen = [], set()
    ms = [stems(x) for x in (mt or '').split('; ')]
    if not SEXEN.search(en): senses = [s for s in senses if not SEX.search(' '.join(s))] or senses
    core = lambda x: re.sub(r"^(sich|se|s'|der|die|das|le|la|les|el|un|une|una|ein|eine) ?", '', re.sub(r'\s*\([^)]*\)', '', fold(x))).strip()
    whole = [{core(y) for y in x.split(', ')} for x in (mt or '').split('; ')]
    def rank(i):   # which of the machine's senses this one shares a word with; the word alone ("sich treffen") before a phrase with it ("auf ... treffen")
        k = next((k for k, m in enumerate(ms) if m & stems(' '.join(senses[i]))), 99)
        return k, 0 if k < 99 and any(core(g) in whole[k] for g in senses[i]) else 1, i
    order = sorted(range(len(senses)), key=rank)
    for i in order:
        g = []
        for x in senses[i]:
            x = re.sub(r'\s+', ' ', x).replace(';', ',').strip(' ,.')
            if x and x.lower() not in seen and len(x) < 90: seen.add(x.lower()); g.append(x)
        if g: out.append(', '.join(g[:4]))
        if len(out) == 5: break
    return '; '.join(out)

# ---------- the machine's lines ----------
# The dictionaries' own labels are translated by hand: a machine read "(bound form)" as a paper form. "bound form" itself is left
# out, it says nothing to a learner. sb and sth are written out, so "to help sb" reads as a sentence
LABEL = {k: dict(zip(['de', 'fr', 'it', 'es', 'pt'], v.split('|'))) if v else None for k, v in {
    'bound form': '', 'fig.': 'fig.|fig.|fig.|fig.|fig.', 'lit.': 'wörtl.|litt.|lett.|lit.|lit.', 'lit. and fig.': 'wörtl. und fig.|litt. et fig.|lett. e fig.|lit. y fig.|lit. e fig.',
    'literary': 'literarisch|littéraire|letterario|literario|literário', 'classical': 'klassisch|classique|classico|clásico|clássico', 'coll.': 'umg.|fam.|colloq.|coloq.|coloq.',
    'idiom': 'Redewendung|expression|modo di dire|modismo|expressão', 'dialect': 'Dialekt|dialecte|dialetto|dialecto|dialeto', 'old': 'veraltet|vieilli|antiquato|anticuado|antiquado',
    'archaic': 'veraltet|vieilli|antiquato|anticuado|antiquado', 'computing': 'Informatik|informatique|informatica|informática|informática', 'math.': 'Mathematik|mathématiques|matematica|matemáticas|matemática',
    'slang': 'Slang|argot|gergo|jerga|gíria', 'Internet slang': 'Internetslang|argot Internet|gergo di Internet|jerga de Internet|gíria da internet', 'loanword': 'Lehnwort|emprunt|prestito|préstamo|empréstimo',
    'onom.': 'lautmalerisch|onomatopée|onomatopea|onomatopeya|onomatopeia', 'Tw': 'Taiwan|Taïwan|Taiwan|Taiwán|Taiwan', 'military': 'Militär|militaire|militare|militar|militar', 'sports': 'Sport|sport|sport|deporte|esporte',
    'physics': 'Physik|physique|fisica|física|física', 'chemistry': 'Chemie|chimie|chimica|química|química', 'medicine': 'Medizin|médecine|medicina|medicina|medicina', 'derog.': 'abwertend|péjoratif|spregiativo|despectivo|pejorativo',
    'attributive': 'attributiv|épithète|attributivo|atributivo|atributivo', 'disparaging': 'abwertend|péjoratif|spregiativo|despectivo|pejorativo', 'euphemism': 'verhüllend|euphémisme|eufemismo|eufemismo|eufemismo'}.items()}
LAB = re.compile(r'^\((' + '|'.join(re.escape(k) for k in sorted(LABEL, key=len, reverse=True)) + r')\)\s*')
def bare(m):
    """one meaning without its labels, and the labels"""
    labs = []
    while (x := LAB.match(m)) and len(m) > x.end(): labs.append(x[1]); m = m[x.end():]
    if APP == 'kanji': m = re.sub(r'^\(([^()]{1,30})\) (?=\w)', r'\1 ', m)   # "(common) cold", "(flower) vase": the machine lost one bracket of these
    m = m.replace('good(-tasting)', 'good-tasting')
    for a, b in ((r"\bsb's\b", "someone's"), (r'\bsb\b', 'someone'), (r'\bsth\b', 'something'), (r'\babbr\. (for|of)\b', 'abbreviation of'), (r'\besp\.', 'especially'), (r'\busu\.', 'usually')): m = re.sub(a, b, m)
    return m, labs
ask = lambda en: '; '.join(bare(m)[0] for m in en.split('; '))   # what the machine is given
LEAD = {'de': r'^zu (?=\w+e?n$)', 'fr': r'^pour (?=\w+(?:er|ir|re)\b)', 'it': r'^per (?=\w+(?:are|ere|ire)\b)', 'es': r'^para (?=\w+(?:ar|er|ir|ír)(?:se)?\b)', 'pt': r'^para (?=\w+(?:ar|er|ir|or)\b)'}
ORDER = ['de', 'fr', 'it', 'es', 'pt']
# "to be decided" read as "in order to be decided" (pt "a ser decidido"): the plain verb (the same rule as verb() in tools/i18n/translate.mjs)
TO = {'es': r'^(?:para|a) (?=\w+(?:[aeií]r|[aeiáéí]r(?:se|te|le|la|lo))(?!\w))', 'pt': r'^(?:para|a) (?=(?:se )?\w*(?:[aeiô]r|[aeiáêí](?:r-se|-l[ao]))(?!\w))',
    'fr': r"^(?:pour |à )(?=(?:se |s[’']|ne pas )?\w+(?:er|ir|re|oir)(?!\w))", 'it': r'^(?:per|ad?) (?=\w+(?:[aei]re|rre|[aei]r(?:si|ti|lo|la|gli))(?!\w))', 'de': r'^zu (?=[a-zäöüß]+n(?!\w))'}
SPLIT = 'auseinander|zusammen|zurück|weiter|heraus|hinaus|vorbei|kennen|herunter|hinunter|hinein|herein|fest|statt|fern|teil|auf|aus|ein|mit|vor|weg|nach|los|her|ab|an|zu|um|frei|bei|durch|wieder|stehen|spazieren|gut'
KEEPS = {'den', 'einen', 'jemanden', 'ihn', 'in', 'an', 'von', 'sich', 'ihnen', 'seinen', 'gegen', 'dagegen', 'davon', 'daran', 'darin'}   # may stand before "zu"; any other word in -n there is a verb that needs it ("anfangen zu reden")
def plain_verb(l, g):
    def one(x, first):
        if l != 'de': return re.sub(TO[l], '', x)
        m = re.match(rf'^((?:[\wäöüß]+ ){{0,4}}?)(?:zu ([a-zäöüß]+n)|({SPLIT})zu(?!ck)([a-zäöüß]+n))$', x)
        if not m or (m[1] and not first) or any(w.endswith('n') and w[0].islower() and w not in KEEPS or w.lower() in ('um', 'ohne', 'schwer', 'leicht', 'bereit') for w in m[1].split()): return x
        return m[1] + (m[2] or m[3] + m[4])
    ps = re.split(r', (?![^()]*\))', g); r = [one(ps[0], True)]
    return ', '.join(r + [one(x, False) if r[0] != ps[0] else x for x in ps[1:]])   # a later part only when the first was one too
# small words the machine gets wrong on their own, written by hand (by the English meaning) ...
GLOSS = {k: dict(zip(ORDER, v.split('|'))) for k, v in {
    'Turkey': 'Türkei|Turquie|Turchia|Turquía|Turquia', 'un-': 'un-|in-|non, in-|in-, no|in-, não', 'non-': 'nicht-|non-|non-|no|não', 'I': 'ich|je|io|yo|eu', 'me': 'mich, mir|moi|me|me, mí|me, mim', 'we': 'wir|nous|noi|nosotros|nós', 'he': 'er|il|lui|él|ele', 'she': 'sie|elle|lei|ella|ela', 'no': 'nein|non|no|no|não', 'yes': 'ja|oui|sì|sí|sim', 'not': 'nicht|ne … pas|non|no|não',
    'a.m.': 'vormittags|du matin|di mattina|de la mañana|da manhã', 'p.m.': 'nachmittags|de l’après-midi|di pomeriggio|de la tarde|da tarde', 'China': 'China|Chine|Cina|China|China', 'belly': 'Bauch|ventre|pancia|vientre|barriga',
    'sake': 'Sake|saké|sakè|sake|saquê', 'gloomy': 'düster|sombre|cupo|sombrío|sombrio', 'marriage': 'Ehe|mariage|matrimonio|matrimonio|casamento', 'near': 'nah|proche|vicino|cerca|perto', 'hey': 'hey|hé|ehi|oye|ei',
    'spring (season)': 'Frühling|printemps|primavera|primavera|primavera', 'to like': 'mögen|aimer|piacere|gustar|gostar de', 'and': 'und|et|e|y|e', 'who': 'wer|qui|chi|quién|quem', 'when': 'wann|quand|quando|cuándo|quando', 'where': 'wo|où|dove|dónde|onde',
    'what': 'was|quoi, que|che cosa|qué|o que', 'how': 'wie|comment|come|cómo|como', 'why': 'warum|pourquoi|perché|por qué|por que', 'this': 'dies|ceci|questo|esto|isto', 'that': 'das, jenes|cela|quello|eso|isso', 'here': 'hier|ici|qui|aquí|aqui',
    'there': 'dort|là|lì|allí|ali', 'fish': 'Fisch|poisson|pesce|pez, pescado|peixe', 'rain': 'Regen|pluie|pioggia|lluvia|chuva', 'to be': 'sein|être|essere|ser, estar|ser, estar', 'to have': 'haben|avoir|avere|tener|ter', 'to know': 'wissen, kennen|savoir, connaître|sapere, conoscere|saber, conocer|saber, conhecer'}.items()}
# ... these only next to other meanings that say which one it is (meaning, needs one of, must not have)
CONTEXT = [('table', r'chart|\blist|\bform\b|tabul|diagram|graph', r'\bstand\b|desk|furniture|dining|seat', 'Tabelle|tableau|tabella|tabla|tabela'), ('fry', 'fish', '', 'Fischbrut|alevins|avannotti|alevines|alevinos'),
    ('may', '', '', 'dürfen, können|pouvoir|potere|poder|poder'), ('can', '', r'\btin\b|\bjar\b|\bpot\b|\bcanned|canister|gallon|watering|bucket', 'können|pouvoir|potere|poder|poder'),
    ('can', r'\btin\b|\bjar\b|\bpot\b|\bcanned|canister', '', 'Dose|boîte|lattina|lata|lata'), ('like', '', '', 'wie|comme|come|como|como'), ('must', '', 'grape', 'müssen|devoir|dovere|deber|dever'), ('fall', 'autumn', '', 'Herbst|automne|autunno|otoño|outono'), ('spring', 'fountain|well|water', '', 'Quelle|source|sorgente|fuente|fonte')]
# ... and by the word itself, where the English could be read two ways
WORD = {k: dict(zip(ORDER, v.split('|'))) for k, v in {
    'hanzi': {'鹤': 'Kranich||||', '派': '|groupe, clan; faction; école (de pensée); envoyer, déléguer|||', '他': 'er; ihn, ihm|il; lui|lui|él|ele', '会': '|||poder, saber (hacer algo); ser probable que; reunirse, encontrarse|poder, saber (fazer algo); ser provável que; reunir-se, encontrar-se', '你': 'du; dich, dir|tu; toi|tu|tú|você, tu', '您': 'Sie (höflich)|vous (politesse)|Lei (cortese)|usted|o senhor, a senhora',
              '右': '||destra (lato)|derecha (lado)|direita (lado)', '右边': '||destra, lato destro|derecha, lado derecho|direita, lado direito', '这': 'dies, dieser; diese (Plural)|ce, ceci; ces|questo; questi|este, esto; estos|este, isto; estes', '那': 'jener, das da; dann|ce, cela; alors|quello; allora|ese, eso; entonces|esse, aquilo; então'},
    'kanji': {'先': '||punta; inizio, testa (di una fila); destinazione; futuro||ponta; frente (de uma fila); destino; futuro', '右': '||destra||direita', '軽い': '||leggero; facile; lieve||leve; fácil; ligeiro', '日本': 'Japan||||', '五': 'fünf||||', '九': 'neun||||', '嫌い': 'nicht mögen, hassen||||', '嫌': 'unangenehm, widerlich||||',
              '多い': '||molti, numerosi||muitos, numerosos', '時計': '||orologio||relógio', '薄い': '||sottile; chiaro, pallido; leggero, annacquato||fino; claro, pálido; fraco, aguado', '近い': '||vicino; prossimo||perto; próximo', '今日は': 'hallo, guten Tag||ciao, buongiorno||olá, boa tarde', '一緒': 'zusammen, gemeinsam||||', '一': 'eins||||'},
    'hangul': {'오른쪽': 'rechts, rechte Seite||destra, lato destro||direita, lado direito', '왼쪽': 'links, linke Seite||sinistra, lato sinistro||esquerda, lado esquerdo', '가볍다': 'leicht; unbedeutend||leggero; lieve||leve; ligeiro', '뒤': 'hinten, Rückseite; danach, später||dietro, retro; dopo, più tardi||atrás, parte de trás; depois, mais tarde',
               '예쁘다': 'hübsch, schön||carino, bello||bonito, lindo'}}[APP].items()}
# ... and only the first meaning, where the English word alone has two ("cold" the illness, "party" the political one): word ... = it|es|pt|de, by the first English word it stands for
FIRST = {}
for line in '''能 可以 会=potere|poder|poder|können
缶 캔=lattina||lata|Dose
将 就要=stare per (futuro)|ir a (futuro)|ir (futuro)
意志 意欲=volontà|voluntad|vontade
同 如同=come|como|como
必须 必 须=dovere|deber|dever
类 种类=tipo|tipo|tipo
親切=gentile||gentil
便=semplice|simple|simples
地味=semplice, sobrio||simples, sóbrio
平野=pianura||planície
無地=tinta unita||liso
あからさま=evidente||evidente
领导=guidare|liderar, dirigir|liderar, dirigir
省 저금하다=risparmiare|ahorrar|economizar, poupar|sparen
党 정당=partito|partido|partido|Partei
一行=gruppo|grupo|grupo
字=carattere, lettera|letra, carácter|letra, caractere
문자=lettera (dell’alfabeto)||letra|Buchstabe
文字=carattere, scrittura|carácter, escritura|caractere, escrita
得到 拿到=ottenere|obtener|obter
途径=via, modo|vía, camino|via, caminho
提高 增加=aumentare|aumentar|aumentar
养殖 育てる=allevare|criar|criar
内容 含量=contenuto|contenido|conteúdo
权力=potere|poder|poder
力 力量 势力 势 威 威力=forza|fuerza|força
别=separarsi|separarse|separar-se
平 扁=piatto, piano|plano|plano
光 明かり 灯 빛=luce|luz|luz|Licht
明るい=luminoso||claro, luminoso
轻=leggero|ligero|leve
轻松=leggero, rilassato|ligero, relajado|leve, relaxado
令 命じる 命ずる=ordinare|ordenar, mandar|ordenar, mandar
物质=materia|materia|matéria
登陆=sbarcare|desembarcar|desembarcar
赢=vincere, battere|ganar, vencer|vencer, ganhar
やっつける=sconfiggere||derrotar
末=punta, estremità|punta, extremo|ponta, extremidade
チップ=mancia||gorjeta
硬 固 硬い=duro|duro|duro
质 品质=qualità, natura|calidad, carácter|qualidade, caráter
脾气=carattere, temperamento|carácter, temperamento|temperamento
板=asse|tabla|tábua
环 輪 반지=anello|anillo|anel|Ring
挥 振る=agitare, sventolare|agitar|agitar
密切=stretto, intimo|estrecho, íntimo|próximo, íntimo
친하다=intimo, amico||íntimo, próximo|eng befreundet, vertraut
休息 休み 休憩 休養 安静=riposo|descanso|descanso
标志 記号 符号=segno, simbolo|señal, símbolo|sinal, símbolo
合図 標識=segnale||sinal
优良=eccellente|excelente|excelente
精细=fine, accurato|fino, detallado|fino, detalhado
盛 容=contenere|contener|conter
坚决=fermo, risoluto|firme|firme
绕 巻く=avvolgere|enrollar|enrolar
季节 季 季節 계절=stagione|estación|estação|Jahreszeit
扇=ventaglio, ventilatore|abanico, ventilador|leque, ventilador
선풍기=ventilatore||ventilador|Ventilator
팬=fan||fã|Fan
静=calmo, immobile|quieto, tranquilo|quieto, calmo
形状=forma|forma|forma
采 따다=cogliere|recoger|colher|pflücken
呼 唤 号召=chiamare|llamar|chamar
钉 釘 못=chiodo|clavo|prego|Nagel
凉 涼しい 시원하다=fresco|fresco|fresco|kühl
平気=calmo, indifferente||calmo, tranquilo
手掌 손바닥=palmo della mano|palma de la mano|palma da mão|Handfläche
公正 允=giusto|justo|justo
막=appena||agora mesmo|gerade eben
단지=soltanto||apenas|nur
後ろ=dietro||atrás
背 등=schiena||costas|Rücken
バック=sfondo, dietro||fundo, atrás
도로=indietro, di nuovo||de volta|zurück
뒤쪽=parte posteriore, dietro||atrás, parte de trás|Rückseite, hinten
お皿 皿 접시=piatto||prato|Teller
辛い=piccante||picante
生徒=alunno||aluno
눈동자=pupilla||pupila|Pupille
めがね=occhiali||óculos
構う=preoccuparsi, badare||importar-se
試合=partita, incontro||partida, jogo
泉=sorgente||fonte, nascente
およそ おおよそ=circa||cerca de
係=incaricato, responsabile||encarregado
株=azioni||ações
かもしれない=potrebbe, forse||talvez, pode ser
交際=compagnia, frequentazione||companhia, relações
最終 마지막=ultimo||último|letzter
さて=beh, allora||bem, então
叩く 殴る=colpire, picchiare||bater
段=gradino, livello||degrau, etapa
手段=mezzo, modo||meio, modo
ドライブ=giro in macchina||passeio de carro
不 無=(prefisso) non, in-||(prefixo) não, in-
데이트=appuntamento||encontro|Date, Verabredung
文 句=frase|frase, oración|frase
メモ=appunto, nota||nota, anotação
お辞儀=inchino||reverência
用語 术语=termine|término|termo
酒場 술집=bar||bar|Bar, Kneipe
シーツ=lenzuolo||lençol
低下=calo, diminuzione||queda, redução
잘=bene||bem|gut
너무=troppo||demais, muito|zu, zu sehr
가을=autunno||outono|Herbst
감기=raffreddore||resfriado|Erkältung
날리다=far volare||fazer voar|fliegen lassen
한턱내다=offrire||pagar para os outros|ausgeben, einladen
정류장 정류소=fermata||ponto, parada|Haltestelle
클럽=club||clube|Club
발바닥=pianta del piede||sola do pé|Fußsohle
계층=classe||classe|Schicht, Klasse
자유롭다=libero||livre|frei
질서=ordine||ordem|Ordnung
주문=ordinazione, ordine||pedido|Bestellung
주문하다 시키다=ordinare||pedir|bestellen
남기다=lasciare||deixar|übrig lassen, hinterlassen
박쥐=pipistrello||morcego|Fledermaus
파리=mosca||mosca|Fliege
오렌지=arancia||laranja|Orange
발급=emissione, rilascio||emissão|Ausstellung
뜰=cortile, giardino||pátio, quintal|Hof, Garten
주시=osservazione||observação|Beobachtung
이자=interessi||juros|Zinsen
표=tabella||tabela|Tabelle
ほくろ=neo||pinta
判=sigillo, timbro||selo, carimbo
鹤=gru|grulla|grou
泽=stagno, palude|estanque, pantano|lagoa, pântano
漫=libero|libre|livre
债券=obbligazione|bono|título
罪名=accusa|cargo, acusación|acusação
矿山=miniera|mina|mina
卧=sdraiarsi|acostarse|deitar-se
単独=solo, singolo||sozinho, único
胴=tronco, torso||tronco
見逃す=lasciarsi sfuggire||deixar passar
細胞=cellula||célula
行進=marcia||marcha'''.splitlines():
    k, v = line.split('=')
    for w in k.split(): FIRST[w] = dict(zip(('it', 'es', 'pt', 'de'), v.split('|')))
AMBIG = set('''can|will|like|must|kind|plain|lead|to save|party|letter|character|to get|way|to raise|content|power|to leave|flat|light|to order|matter|to land|to beat|tip|hard|board|ring|to wave|close|rest|sign|fine|to hold|firm|to wind|time|fan|still|form|to pick|to call|nail|cool|palm|just|back|plate|spicy|pupil|glasses|to mind|match|spring|about|charge|stock|may|company|last|well|to strike|step|means|drive|un-|date|sentence|note|bow|term|bar|sheet|fall|too|cold|to fly|to treat|stop|club|sole|class|free|order|bat|fly|orange|issue|yard|watch|interest|mole|seal|crane|pool|bond|mine|to lie|trunk|to miss|cell|march|season|table'''.split('|'))
the = {l: {} for l in ORDER}   # "fish" read as the verb: asked again as "the fish"
ART = {'fr': r"^(?:le |la |les |l['’])", 'it': r"^(?:il |lo |la |i |gli |le |l['’])", 'es': r'^(?:el |la |los |las )', 'pt': r'^(?:o |a |os |as )'}
VERB = {'fr': r'^\w+(?:er|ir|re)$', 'it': r'^\w+(?:are|ere|ire|arsi|ersi|irsi)$', 'es': r'^\w+(?:ar|er|ir|arse|erse|irse)$', 'pt': r'^\w+(?:ar|er|ir|or)$'}
def machine(l, en):
    t = TM[l].get(ask(en))
    if not t: return ''
    out, seen = [], set()
    src = en.split('; '); got = re.sub(r'\s+;', ';', t).split('; ')
    for i, g in enumerate(got):
        e, labs = bare(src[i]) if i < len(src) else ('', [])
        g = re.sub(LEAD[l], '', g.strip()).strip()
        if l in VERB and re.match(VERB[l], g) and re.fullmatch(r"[A-Za-z][A-Za-z' -]*", e) and not e.startswith('to '):
            the[l][e] = 1; n = re.sub(ART[l], '', TM[l].get('the ' + e, ''), flags=re.I)
            if n: g = n
        if e.startswith('to '): g = plain_verb(l, g)
        if e in GLOSS: g = GLOSS[e][l]
        for c, inn, out_, v in CONTEXT:
            if e == c and (not inn or re.search(inn, en)) and not (out_ and re.search(out_, en)): g = v.split('|')[ORDER.index(l)]
        if g.count('(') != g.count(')'): g = re.sub(r'\s+', ' ', g.replace('(', '').replace(')', '')).strip(' .')
        if g.endswith(').') or (g.endswith('.') and not e.endswith('.')): g = g[:-1]
        if g.isupper() and not e.isupper() or e == 'I': g = g.lower()   # "IO", "SÌ"
        elif l != 'de' and e[:1].islower() and g[:1].isupper() and not g[1:2].isupper(): g = g[0].lower() + g[1:]   # not a name
        if ', ' in g and '(' not in g: g = ', '.join(dict.fromkeys(g.split(', ')))   # "problema, problema"
        labs = [LABEL[x][l] for x in labs if LABEL[x]]
        if not g or fold(g) in seen: continue
        seen.add(fold(g)); out.append(''.join(f'({x}) ' for x in labs) + g)
    return '; '.join(out)
if '--todo' in sys.argv:   # the lines mt.mjs still has to translate
    todo = {ask(rows[i][2]): 1 for i in common}
    if APP == 'hangul': todo.update((s.split(' | ')[0].strip(), 1) for N in range(common[-1] // 1000 + 1) for line in rd(DICT, 'more', f'{N}.tsv') for s in line.rstrip('\r\n').split(' || '))
    if APP == 'kanji': todo.update((ask(x), 1) for line in rd(DICT, 'kanji.tsv') if line[0] != '#' for c in [line.rstrip('\r\n').split('\t')] if len(c) > 7 for x in [c[7]] + [p.split('|')[3] for p in c[8:] if p.count('|') > 2])
    for x in list(todo):
        for l in VERB: machine(l, x)
    todo.update(('the ' + x, 1) for l in VERB for x in the[l])
    todo.pop('', 0); json.dump(list(todo), open(os.path.join(SRC, f'todo-{APP}.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print('lines', len(todo), 'missing', {l: sum(x not in TM[l] for x in todo) for l in LANGS}); sys.exit()

# ---------- people-made sources ----------
MARK = {'a': 'āáǎà', 'e': 'ēéěè', 'i': 'īíǐì', 'o': 'ōóǒò', 'u': 'ūúǔù', 'ü': 'ǖǘǚǜ'}
def tone(s):   # xue2 -> xué
    m = re.fullmatch(r'([a-zü:]+?)([1-5])', s.lower().replace('u:', 'ü').replace('v', 'ü'))
    if not m: return s.lower()
    b, t = m[1], int(m[2])
    if t == 5: return b
    i = next((b.index(v) for v in ('a', 'e') if v in b), None)
    if i is None: i = b.index('o') if 'ou' in b else max((k for k, c in enumerate(b) if c in MARK), default=None)
    return b if i is None else b[:i] + MARK[b[i]][t - 1] + b[i + 1:]
def cedict(f, lang):
    by = {}
    for l in rd(SRC, f):
        m = re.match(r'(\S+) (\S+) \[([^\]]*)\] /(.*)/\s*$', l)
        if not m: continue
        ss = []
        for s in m[4].split('/'):
            s = re.sub(r'[;,.]?\s*Bsp\.:.*$', '', s)
            if lang == 'de': s = re.sub(r'\s*\((?:u\.E\.|[A-Z][A-Za-zäöü]{0,7}\.?(?:, ?[A-Za-zäöü0-9 .]+)*)\)', '', s)
            g = [x.strip() for x in re.split(r'[;,]\s*(?![^()]*\))', s) if x.strip() and not re.search(r'[\u3400-\u9fff]', x)]
            g = [x for x in g if not re.match(r'Radikal|ZEW|Zähl|\([^)]*\)$', x)]   # "radical no. 96", "(family name)" alone: not a meaning
            if g: ss.append(g)
        if ss: by.setdefault(m[2], {}).setdefault(''.join(tone(x) for x in m[3].split()), []).extend(ss)
    return by
def jmdict(f):
    by = {}
    for w in json.load(rd(SRC, f))['words']:
        ss = [[g['text'] for g in s['gloss']] for s in w['sense']]
        for k in [k['text'] for k in w['kanji']] or [k['text'] for k in w['kana']]:
            for r in w['kana']: by.setdefault((k, r['text']), ss)
    return by
own = {}
if APP == 'hanzi': own = {'de': cedict('handedict.u8', 'de'), 'fr': cedict('cfdict.u8', 'fr')}
elif APP == 'kanji': own = {l: jmdict(f'jmdict-{k}.json') for l, k in (('de', 'ger'), ('fr', 'fre'), ('es', 'spa'))}
else: KO = json.load(rd(SRC, 'ko-langs.json'))
per = {}
if APP == 'hanzi':
    for i in common: per[rows[i][0]] = per.get(rows[i][0], 0) + 1
def people(l, i):
    r = rows[i]
    if APP == 'hangul': return None
    if APP == 'kanji': return own.get(l, {}).get((r[0], r[1]))
    if l not in own or re.match(r'surname |variant of|old variant|see |\(bound form', r[2]) or re.search(r'particle|marker|classifier', r[2].split('; ')[0]): return None
    e = own[l].get(r[0])
    if not e: return None
    k = r[1].replace(' ', '').lower()
    return e.get(k) or (next(iter(e.values())) if len(e) == 1 and per[r[0]] == 1 and fold(next(iter(e))) == fold(k) else None)

HEAD = {
    'hanzi': 'CC-CEDICT (CC BY-SA 4.0, mdbg.net)' , 'kanji': 'JMdict (EDRDG, edrdg.org, CC BY-SA 4.0)', 'hangul': '한국어기초사전 KRDict (National Institute of Korean Language, CC BY-SA 2.0 KR)'}[APP]
PLUS = {('hanzi', 'de'): ' and HanDeDict (handedict.zydeo.net, CC BY-SA 2.0 DE)', ('hanzi', 'fr'): ' and CFDICT (chine-informations.com, CC BY-SA 3.0)'}
for l in LANGS:
    os.makedirs(os.path.join(DICT, l), exist_ok=True)
    n = {'people': 0, 'machine': 0}; out = []; done = set()
    for i in (range(len(rows)) if APP == 'hangul' and l in ('es', 'fr') else common):
        en = rows[i][2]; mt = machine(l, en)
        if APP == 'hangul' and l in ('es', 'fr'):
            t = '; '.join(g for g, _ in KO[i][1].get(l, [])); assert KO[i][0] == rows[i][0]; n['people'] += bool(t)
        else:
            p = people(l, i); t = join(p, mt, en) if p else ''
            n['people' if t else 'machine'] += 1
            if not t:
                t = mt; f1 = FIRST.get(rows[i][0], {}).get(l); x = t.split('; ')
                if f1 and bare(en.split('; ')[0])[0] in AMBIG: t = '; '.join([f1] + [g for g in x[1:] if g not in f1.split(', ')])
        w = WORD.get(rows[i][0], {}).get(l)
        if w and rows[i][0] not in done and not re.match('variant of|used in|surname|old variant', en): t = w; done.add(rows[i][0])   # only its first, most used line
        if t: out.append(f'{i}\t{rows[i][0]}\t{t}')
    with open(os.path.join(DICT, l, 'words.tsv'), 'w', encoding='utf8', newline='\n') as f:
        f.write(f'# {HEAD}{PLUS.get((APP, l), "")}; what people did not write in this language is machine translated. Built by tools/build_dict_langs.py\n' + '\n'.join(out) + '\n')
    print(APP, l, len(out), n, os.path.getsize(os.path.join(DICT, l, 'words.tsv')) // 1024, 'KB')

if APP == 'hangul':
    last = common[-1] // 1000 + 1
    for l in LANGS:
        os.makedirs(os.path.join(DICT, l, 'more'), exist_ok=True)
        for N in range(last):
            L = []
            for j, line in enumerate(rd(DICT, 'more', f'{N}.tsv')):
                ex = [s.split(' | ')[0].strip() for s in line.rstrip('\r\n').split(' || ')]
                if l in ('es', 'fr'):
                    t = [d for _, d in KO[N * 1000 + j][1].get(l, [])]; L.append(' || '.join(t) if len(t) == len(ex) else '')
                else: L.append(' || '.join(TM[l].get(x, '') for x in ex))
            open(os.path.join(DICT, l, 'more', f'{N}.tsv'), 'w', encoding='utf8', newline='\n').write('\n'.join(L) + '\n')
if APP == 'kanji':
    KD = {c['literal']: c for c in json.load(rd(SRC, 'kanjidic2-all.json'))['characters']}
    for l in LANGS:
        L, np = [], 0
        for line in rd(DICT, 'kanji.tsv'):
            c = line.rstrip('\r\n').split('\t')
            if line[0] == '#' or len(c) < 8: continue
            g = [m['value'].replace(';', ',') for x in (KD.get(c[0], {}).get('readingMeaning') or {}).get('groups', []) for m in x['meanings'] if m['lang'] == l]
            np += bool(g)
            ex = [p[3] if len(p) > 3 else '' for p in (x.split('|') for x in c[8:])]
            L.append('\t'.join([c[0], '; '.join(g[:6]) or machine(l, c[7]), '|'.join(machine(l, x).replace('|', '/') for x in ex)]))
        open(os.path.join(DICT, l, 'kanji.tsv'), 'w', encoding='utf8', newline='\n').write('# KANJIDIC2 and JMdict (EDRDG, CC BY-SA 4.0); the rest machine translated. Built by tools/build_dict_langs.py\n' + '\n'.join(L) + '\n')
        print('kanji', l, len(L), 'by people', np)
