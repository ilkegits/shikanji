"""ShiKanji's ready-made topic decks. Edit the lists here, then run from the repo root:

    python -X utf8 tools/topics/topics_ja.py

It checks every word and reading against dict/ja-en.tsv, takes each word's level from dict/jlpt.tsv,
sorts each topic easiest first and writes tools/topics/topics.json (only when there are no failures).

FAIL  a word that is not in the dictionary, or whose reading is not the dictionary's (its readings are shown).
      Fix the reading or use the usual spelling; drop the word if the dictionary really does not have it.
WARN  a word twice in one topic, a word in more than 3 topics, a topic with fewer than 12 or more than 28 words,
      a meaning over 30 characters or 4 words, a word with two different meanings in two topics.

    python -X utf8 tools/topics/topics_ja.py --levels      also list each topic's words by level
    python -X utf8 tools/topics/topics_ja.py --find 開く 林檎   show the dictionary's lines for some words

A word is written the way Japanese normally writes it: kanji where that is normal, kana where the word is
normally kana. The reading is in hiragana (katakana for the katakana part of a word). The meaning is short,
lower case, verbs as "to eat".
"""
import json, pathlib, re, sys
from collections import Counter

sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(__file__).resolve().parent / 'topics.json'
COLOURS = ['#B23A2C', '#3F7A5F', '#3E5C80', '#B5893A', '#7B4B67']
MIN_WORDS, MAX_WORDS, MAX_MEANING, MAX_MEANING_WORDS, MAX_TOPICS_PER_WORD = 12, 28, 30, 4, 3
# The JLPT list has many everyday words twice: in kana at their real level and in kanji at N1 (きれい N5, 綺麗 N1;
# おもしろい N5, 面白い N1). True takes the easier of the two, so 綺麗 counts as N5. False takes the written form only.
KANA_TWIN = True
SMALL_WORDS = set('to a an the of or and in on at for by be is as one s e g etc with from'.split())

# group, key, Japanese title, English title, emblem kanji, words as "word reading = meaning" split by | or new lines
TOPICS = [
 # ───────────────────────────── Everyday ─────────────────────────────
 ('Everyday', 'colours', '色', 'Colours', '色', """
  色 いろ = colour | 赤 あか = red | 青 あお = blue | 白 しろ = white | 黒 くろ = black | 黄色 きいろ = yellow
  緑 みどり = green | 茶色 ちゃいろ = brown | 紫 むらさき = purple | 灰色 はいいろ = grey | 金色 きんいろ = gold
  銀色 ぎんいろ = silver | 水色 みずいろ = light blue | 紺色 こんいろ = navy blue | ピンク ピンク = pink
  オレンジ オレンジ = orange | 赤い あかい = red (adjective) | 青い あおい = blue (adjective)
  白い しろい = white (adjective) | 黒い くろい = black (adjective) | 黄色い きいろい = yellow (adjective)
  明るい あかるい = bright | 暗い くらい = dark | 濃い こい = deep; strong | 薄い うすい = pale; thin
  真っ赤 まっか = bright red | 真っ白 まっしろ = pure white | 真っ黒 まっくろ = pitch black"""),
 ('Everyday', 'weather', '天気', 'Weather', '雨', """
  天気 てんき = weather | 雨 あめ = rain | 雪 ゆき = snow | 風 かぜ = wind | 雲 くも = cloud | 空 そら = sky
  晴れ はれ = fine weather | 曇り くもり = cloudy weather | 晴れる はれる = to clear up | 曇る くもる = to get cloudy
  降る ふる = to fall (rain, snow) | 吹く ふく = to blow | 暑い あつい = hot (weather) | 寒い さむい = cold (weather)
  暖かい あたたかい = warm | 涼しい すずしい = cool | 蒸し暑い むしあつい = hot and humid | 台風 たいふう = typhoon
  雷 かみなり = thunder | 虹 にじ = rainbow | 霧 きり = fog | 太陽 たいよう = sun | 天気予報 てんきよほう = weather forecast
  気温 きおん = temperature | 湿度 しつど = humidity | 梅雨 つゆ = rainy season | 傘 かさ = umbrella | 大雨 おおあめ = heavy rain"""),
 ('Everyday', 'time', '時間', 'Time', '時', """
  時間 じかん = time | 今 いま = now | 今日 きょう = today | 明日 あした = tomorrow | 昨日 きのう = yesterday
  朝 あさ = morning | 昼 ひる = noon; daytime | 夜 よる = night | 夕方 ゆうがた = evening | 午前 ごぜん = morning; a.m.
  午後 ごご = afternoon; p.m. | 毎日 まいにち = every day | 今週 こんしゅう = this week | 来週 らいしゅう = next week
  先週 せんしゅう = last week | 今月 こんげつ = this month | 来月 らいげつ = next month | 先月 せんげつ = last month
  今年 ことし = this year | 来年 らいねん = next year | 去年 きょねん = last year | 何時 なんじ = what time
  半 はん = half; half past | 時計 とけい = clock; watch | 今朝 けさ = this morning | 今晩 こんばん = tonight
  週末 しゅうまつ = weekend | 昔 むかし = long ago"""),
 ('Everyday', 'calendar', '曜日と月', 'Days and months', '曜', """
  月曜日 げつようび = Monday | 火曜日 かようび = Tuesday | 水曜日 すいようび = Wednesday | 木曜日 もくようび = Thursday
  金曜日 きんようび = Friday | 土曜日 どようび = Saturday | 日曜日 にちようび = Sunday | 一月 いちがつ = January
  二月 にがつ = February | 三月 さんがつ = March | 四月 しがつ = April | 五月 ごがつ = May | 六月 ろくがつ = June
  七月 しちがつ = July | 八月 はちがつ = August | 九月 くがつ = September | 十月 じゅうがつ = October
  十一月 じゅういちがつ = November | 十二月 じゅうにがつ = December | 曜日 ようび = day of the week
  何曜日 なんようび = what day of week | 何月 なんがつ = what month | 誕生日 たんじょうび = birthday
  一日 ついたち = first of the month | 二十日 はつか = twentieth of the month | 平日 へいじつ = weekday
  祝日 しゅくじつ = national holiday | 休日 きゅうじつ = day off; holiday"""),
 ('Everyday', 'numbers', '数と数え方', 'Numbers and counters', '数', """
  一 いち = one | 二 に = two | 三 さん = three | 四 し = four | 五 ご = five | 六 ろく = six | 七 しち = seven
  八 はち = eight | 九 きゅう = nine | 十 じゅう = ten | 百 ひゃく = hundred | 千 せん = thousand | 万 まん = ten thousand
  一つ ひとつ = one (thing) | 二つ ふたつ = two (things) | 一人 ひとり = one person | 二人 ふたり = two people
  枚 まい = flat things (counter) | 個 こ = small things (counter) | 冊 さつ = books (counter)
  台 だい = machines, cars (counter) | 匹 ひき = small animals (counter) | 杯 はい = cups, glasses (counter)
  回 かい = times (counter) | 階 かい = floors (counter) | 歳 さい = years old | 円 えん = yen | 数える かぞえる = to count"""),
 ('Everyday', 'family', '家族', 'Family', '母', """
  家族 かぞく = family | 父 ちち = (my) father | 母 はは = (my) mother | 兄 あに = (my) older brother
  姉 あね = (my) older sister | 弟 おとうと = younger brother | 妹 いもうと = younger sister
  お父さん おとうさん = father; dad | お母さん おかあさん = mother; mum | お兄さん おにいさん = older brother
  お姉さん おねえさん = older sister | 両親 りょうしん = parents | 兄弟 きょうだい = siblings; brothers
  姉妹 しまい = sisters | 祖父 そふ = grandfather | 祖母 そぼ = grandmother | おじいさん おじいさん = grandfather; old man
  おばあさん おばあさん = grandmother; old woman | 夫 おっと = husband | 妻 つま = wife | 息子 むすこ = son
  娘 むすめ = daughter | 子供 こども = child | 赤ちゃん あかちゃん = baby | 孫 まご = grandchild | 親 おや = parent
  親戚 しんせき = relative | 夫婦 ふうふ = married couple"""),
 ('Everyday', 'body', '体', 'Body', '体', """
  体 からだ = body | 頭 あたま = head | 顔 かお = face | 目 め = eye | 耳 みみ = ear | 鼻 はな = nose | 口 くち = mouth
  歯 は = tooth | 髪 かみ = hair | 首 くび = neck | 肩 かた = shoulder | 腕 うで = arm | 手 て = hand | 指 ゆび = finger
  胸 むね = chest | お腹 おなか = belly; stomach | 背中 せなか = back | 腰 こし = lower back; waist | 足 あし = foot; leg
  膝 ひざ = knee | 心臓 しんぞう = heart | 胃 い = stomach | 骨 ほね = bone | 血 ち = blood | 肌 はだ = skin
  声 こえ = voice | 喉 のど = throat | 舌 した = tongue"""),
 ('Everyday', 'clothes', '服', 'Clothes', '服', """
  服 ふく = clothes | 洋服 ようふく = clothes (Western style) | 着物 きもの = kimono | 着る きる = to wear; to put on
  脱ぐ ぬぐ = to take off | 履く はく = to put on (shoes) | かぶる かぶる = to put on (a hat) | 靴 くつ = shoes
  靴下 くつした = socks | 帽子 ぼうし = hat | 上着 うわぎ = jacket; coat | 下着 したぎ = underwear | 眼鏡 めがね = glasses
  手袋 てぶくろ = gloves | 指輪 ゆびわ = ring | 制服 せいふく = uniform | 浴衣 ゆかた = yukata (summer kimono)
  水着 みずぎ = swimsuit | 半袖 はんそで = short sleeves | 長袖 ながそで = long sleeves | 帯 おび = obi; sash
  似合う にあう = to suit | 着替える きがえる = to change clothes | 試着 しちゃく = trying on (clothes)
  シャツ シャツ = shirt | ズボン ズボン = trousers | スカート スカート = skirt | セーター セーター = sweater"""),
 ('Everyday', 'home', '家', 'Home', '家', """
  家 いえ = house; home | 部屋 へや = room | 玄関 げんかん = entrance hall | 台所 だいどころ = kitchen
  居間 いま = living room | 寝室 しんしつ = bedroom | お風呂 おふろ = bath | お手洗い おてあらい = toilet; restroom
  庭 にわ = garden | 窓 まど = window | 壁 かべ = wall | 床 ゆか = floor | 天井 てんじょう = ceiling | 屋根 やね = roof
  階段 かいだん = stairs | 机 つくえ = desk | 椅子 いす = chair | 本棚 ほんだな = bookshelf
  冷蔵庫 れいぞうこ = refrigerator | 洗濯機 せんたくき = washing machine | 掃除機 そうじき = vacuum cleaner
  電気 でんき = electricity; light | 鍵 かぎ = key | 布団 ふとん = futon | 畳 たたみ = tatami mat | 鏡 かがみ = mirror
  家具 かぐ = furniture | 住む すむ = to live (somewhere)"""),
 ('Everyday', 'feelings', '気持ち', 'Feelings', '心', """
  気持ち きもち = feeling | 心 こころ = heart; mind | 嬉しい うれしい = happy; glad | 楽しい たのしい = fun; enjoyable
  悲しい かなしい = sad | 寂しい さびしい = lonely | 怖い こわい = scary | 恥ずかしい はずかしい = embarrassed; shy
  懐かしい なつかしい = nostalgic | 悔しい くやしい = frustrating; vexing | 羨ましい うらやましい = envious
  幸せ しあわせ = happiness; happy | 心配 しんぱい = worry | 安心 あんしん = relief | 不安 ふあん = anxiety
  緊張 きんちょう = nervousness; tension | 感動 かんどう = being deeply moved | 怒る おこる = to get angry
  笑う わらう = to laugh; to smile | 泣く なく = to cry | 驚く おどろく = to be surprised | 喜ぶ よろこぶ = to be glad
  困る こまる = to be troubled | 好き すき = liked; fond of | 嫌い きらい = disliked | 残念 ざんねん = regrettable; too bad
  気分 きぶん = mood | 感じる かんじる = to feel"""),
 ('Everyday', 'health', '健康と病気', 'Health and illness', '薬', """
  病気 びょうき = illness | 健康 けんこう = health | 病院 びょういん = hospital | 医者 いしゃ = doctor | 薬 くすり = medicine
  風邪 かぜ = a cold | 熱 ねつ = fever | 咳 せき = cough | 頭痛 ずつう = headache | 痛い いたい = painful; sore
  怪我 けが = injury | 元気 げんき = healthy; lively | 具合 ぐあい = condition | 入院 にゅういん = going into hospital
  退院 たいいん = leaving hospital | 手術 しゅじゅつ = surgery | 注射 ちゅうしゃ = injection
  診察 しんさつ = medical examination | 看護師 かんごし = nurse | 歯医者 はいしゃ = dentist | 薬局 やっきょく = pharmacy
  治る なおる = to get better | 倒れる たおれる = to collapse | 吐き気 はきけ = nausea | 花粉症 かふんしょう = hay fever
  症状 しょうじょう = symptom | 救急車 きゅうきゅうしゃ = ambulance | 患者 かんじゃ = patient"""),
 ('Everyday', 'shopping', '買い物', 'Shopping', '買', """
  買い物 かいもの = shopping | 買う かう = to buy | 売る うる = to sell | 店 みせ = shop | お金 おかね = money
  値段 ねだん = price | 高い たかい = expensive; high; tall | 安い やすい = cheap | 払う はらう = to pay | 財布 さいふ = wallet
  お釣り おつり = change (money) | 現金 げんきん = cash | 無料 むりょう = free of charge | 割引 わりびき = discount
  半額 はんがく = half price | 消費税 しょうひぜい = consumption tax | 領収書 りょうしゅうしょ = receipt
  店員 てんいん = shop assistant | お客さん おきゃくさん = customer | 売り場 うりば = sales counter; department
  商品 しょうひん = goods; product | 袋 ふくろ = bag | 選ぶ えらぶ = to choose | 返品 へんぴん = returning goods
  売り切れ うりきれ = sold out | 本屋 ほんや = bookshop | 商店街 しょうてんがい = shopping street | 市場 いちば = market"""),

 # ───────────────────────────── Food and drink ─────────────────────────────
 ('Food and drink', 'food', '食べ物', 'Food basics', '飯', """
  食べ物 たべもの = food | ご飯 ごはん = cooked rice; meal | 朝ご飯 あさごはん = breakfast | 昼ご飯 ひるごはん = lunch
  晩ご飯 ばんごはん = dinner | 肉 にく = meat | 魚 さかな = fish | 卵 たまご = egg | 米 こめ = rice (uncooked)
  パン パン = bread | 牛肉 ぎゅうにく = beef | 豚肉 ぶたにく = pork | 鶏肉 とりにく = chicken (meat) | 塩 しお = salt
  砂糖 さとう = sugar | 醤油 しょうゆ = soy sauce | 味噌 みそ = miso | 油 あぶら = oil | 豆腐 とうふ = tofu
  お菓子 おかし = sweets; snacks | 弁当 べんとう = boxed lunch | 食べる たべる = to eat | 美味しい おいしい = delicious
  食事 しょくじ = meal | 麺 めん = noodles | 胡椒 こしょう = pepper | 酢 す = vinegar | 小麦粉 こむぎこ = flour"""),
 ('Food and drink', 'fruit', '果物', 'Fruit', '果', """
  果物 くだもの = fruit | りんご りんご = apple | みかん みかん = mandarin orange | 桃 もも = peach
  梨 なし = pear (Japanese) | 柿 かき = persimmon | いちご いちご = strawberry | ぶどう ぶどう = grapes
  すいか すいか = watermelon | 栗 くり = chestnut | 梅 うめ = plum (Japanese apricot) | 柚子 ゆず = yuzu (citrus)
  さくらんぼ さくらんぼ = cherry | バナナ バナナ = banana | メロン メロン = melon | レモン レモン = lemon
  実 み = fruit; nut | 種 たね = seed | 皮 かわ = skin; peel | 甘い あまい = sweet | 酸っぱい すっぱい = sour
  果汁 かじゅう = fruit juice | 旬 しゅん = season (for a food) | 新鮮 しんせん = fresh | 収穫 しゅうかく = harvest
  熟す じゅくす = to ripen | 剥く むく = to peel | 果樹園 かじゅえん = orchard"""),
 ('Food and drink', 'veg', '野菜', 'Vegetables', '菜', """
  野菜 やさい = vegetables | 大根 だいこん = daikon radish | 人参 にんじん = carrot | 玉ねぎ たまねぎ = onion
  じゃがいも じゃがいも = potato | さつまいも さつまいも = sweet potato | 茄子 なす = aubergine; eggplant
  きゅうり きゅうり = cucumber | かぼちゃ かぼちゃ = pumpkin | ねぎ ねぎ = spring onion; leek
  白菜 はくさい = Chinese cabbage | 豆 まめ = beans | 大豆 だいず = soybean | 枝豆 えだまめ = edamame (green soybeans)
  生姜 しょうが = ginger | にんにく にんにく = garlic | きのこ きのこ = mushroom | 椎茸 しいたけ = shiitake mushroom
  たけのこ たけのこ = bamboo shoot | れんこん れんこん = lotus root | ほうれん草 ほうれんそう = spinach
  芋 いも = potato; tuber | 唐辛子 とうがらし = chilli pepper | 里芋 さといも = taro | 畑 はたけ = field (for crops)
  八百屋 やおや = greengrocer | キャベツ キャベツ = cabbage | トマト トマト = tomato"""),
 ('Food and drink', 'drinks', '飲み物', 'Drinks', '飲', """
  飲み物 のみもの = drink | 飲む のむ = to drink | 水 みず = water | お茶 おちゃ = tea; green tea | お湯 おゆ = hot water
  牛乳 ぎゅうにゅう = milk | 紅茶 こうちゃ = black tea | 緑茶 りょくちゃ = green tea | 麦茶 むぎちゃ = barley tea
  抹茶 まっちゃ = matcha | お酒 おさけ = alcohol; sake | 日本酒 にほんしゅ = sake | 梅酒 うめしゅ = plum wine
  氷 こおり = ice | 乾杯 かんぱい = cheers; a toast | 酔う よう = to get drunk | 冷たい つめたい = cold (to the touch)
  熱い あつい = hot (to the touch) | 注ぐ そそぐ = to pour | 水筒 すいとう = water bottle; flask
  自動販売機 じどうはんばいき = vending machine | 飲み放題 のみほうだい = all-you-can-drink | 二日酔い ふつかよい = hangover
  缶 かん = can | 瓶 びん = bottle | コーヒー コーヒー = coffee | ビール ビール = beer | ジュース ジュース = juice"""),
 ('Food and drink', 'restaurant', 'レストランで', 'At the restaurant', '食', """
  レストラン レストラン = restaurant | メニュー メニュー = menu | 注文 ちゅうもん = order | 予約 よやく = reservation
  席 せき = seat | 禁煙 きんえん = no smoking | お客様 おきゃくさま = customer; guest | 定食 ていしょく = set meal
  料理 りょうり = cooking; dish | おすすめ おすすめ = recommendation | 大盛り おおもり = large serving
  お代わり おかわり = second helping | 箸 はし = chopsticks | 皿 さら = plate | 茶碗 ちゃわん = rice bowl
  お会計 おかいけい = bill; check | 割り勘 わりかん = splitting the bill | 持ち帰り もちかえり = takeaway
  食べ放題 たべほうだい = all-you-can-eat | 満席 まんせき = full; no seats | 個室 こしつ = private room
  居酒屋 いざかや = Japanese pub | 食堂 しょくどう = dining hall; cafeteria | 喫茶店 きっさてん = coffee shop
  屋台 やたい = food stall | 頼む たのむ = to order; to ask | ご馳走 ごちそう = feast; treat | 追加 ついか = addition; extra"""),
 ('Food and drink', 'washoku', '和食', 'Japanese food', '寿', """
  和食 わしょく = Japanese food | 寿司 すし = sushi | 刺身 さしみ = sashimi | 天ぷら てんぷら = tempura
  味噌汁 みそしる = miso soup | うどん うどん = udon noodles | 蕎麦 そば = soba noodles | ラーメン ラーメン = ramen
  おにぎり おにぎり = rice ball | お好み焼き おこのみやき = okonomiyaki (savoury pancake) | たこ焼き たこやき = takoyaki (octopus balls)
  焼き鳥 やきとり = grilled chicken skewers | 焼き肉 やきにく = grilled meat; yakiniku | 牛丼 ぎゅうどん = beef bowl
  親子丼 おやこどん = chicken and egg bowl | 豚カツ とんカツ = pork cutlet | 鍋 なべ = hot pot; pot
  すき焼き すきやき = sukiyaki (beef hot pot) | 納豆 なっとう = natto (fermented soybeans) | 梅干し うめぼし = pickled plum
  漬物 つけもの = pickles | 海苔 のり = nori seaweed | 餅 もち = rice cake | 団子 だんご = sweet dumplings
  和菓子 わがし = Japanese sweets | 煎餅 せんべい = rice cracker | 卵焼き たまごやき = rolled omelette
  唐揚げ からあげ = karaage (fried chicken)"""),
 ('Food and drink', 'cooking', '料理と味', 'Cooking and taste', '味', """
  料理 りょうり = cooking; dish | 作る つくる = to make | 切る きる = to cut | 焼く やく = to grill; to bake
  煮る にる = to simmer | 炒める いためる = to stir-fry | 揚げる あげる = to deep-fry | 蒸す むす = to steam
  茹でる ゆでる = to boil (food) | 沸かす わかす = to boil (water) | 混ぜる まぜる = to mix
  温める あたためる = to warm up | 冷やす ひやす = to chill | 炊く たく = to cook (rice) | 味 あじ = taste; flavour
  甘い あまい = sweet | 辛い からい = spicy; hot | 苦い にがい = bitter | 酸っぱい すっぱい = sour
  塩辛い しおからい = salty | 包丁 ほうちょう = kitchen knife | まな板 まないた = chopping board
  材料 ざいりょう = ingredients | 強火 つよび = high heat | 弱火 よわび = low heat | 調味料 ちょうみりょう = seasoning
  刻む きざむ = to chop finely | 焦げる こげる = to burn; to scorch"""),

 # ───────────────────────────── People and work ─────────────────────────────
 ('People and work', 'people', '人', 'People', '人', """
  人 ひと = person | 男 おとこ = man | 女 おんな = woman | 男の子 おとこのこ = boy | 女の子 おんなのこ = girl
  大人 おとな = adult | 友達 ともだち = friend | 彼 かれ = he; boyfriend | 彼女 かのじょ = she; girlfriend | 私 わたし = I
  僕 ぼく = I (used by males) | 君 きみ = you (familiar) | あなた あなた = you | 誰 だれ = who | 皆さん みなさん = everyone
  自分 じぶん = oneself | 名前 なまえ = name | 若者 わかもの = young person | お年寄り おとしより = elderly person
  知り合い しりあい = acquaintance | 親友 しんゆう = close friend | 恋人 こいびと = lover; sweetheart
  他人 たにん = other people; stranger | 大勢 おおぜい = crowd; many people | 人々 ひとびと = people
  男性 だんせい = man; male | 女性 じょせい = woman; female | 仲間 なかま = companion; mate"""),
 ('People and work', 'jobs', '仕事', 'Jobs', '職', """
  仕事 しごと = job; work | 職業 しょくぎょう = occupation | 働く はたらく = to work | 会社員 かいしゃいん = office worker
  公務員 こうむいん = civil servant | 医者 いしゃ = doctor | 教師 きょうし = teacher | 警察官 けいさつかん = police officer
  消防士 しょうぼうし = firefighter | 弁護士 べんごし = lawyer | 運転手 うんてんしゅ = driver | 料理人 りょうりにん = cook; chef
  歌手 かしゅ = singer | 俳優 はいゆう = actor | 作家 さっか = writer | 画家 がか = painter | 記者 きしゃ = reporter
  通訳 つうやく = interpreter | 農家 のうか = farmer | 漁師 りょうし = fisherman | 大工 だいく = carpenter
  美容師 びようし = hairdresser | 政治家 せいじか = politician | 社長 しゃちょう = company president
  科学者 かがくしゃ = scientist | 選手 せんしゅ = player; athlete | 職人 しょくにん = craftsman
  研究者 けんきゅうしゃ = researcher"""),
 ('People and work', 'school', '学校', 'School', '学', """
  学校 がっこう = school | 学生 がくせい = student | 先生 せんせい = teacher | 教室 きょうしつ = classroom
  授業 じゅぎょう = class; lesson | 宿題 しゅくだい = homework | 勉強 べんきょう = study | 試験 しけん = exam
  小学校 しょうがっこう = primary school | 中学校 ちゅうがっこう = junior high school | 高校 こうこう = high school
  大学 だいがく = university | 生徒 せいと = pupil | 教科書 きょうかしょ = textbook | 鉛筆 えんぴつ = pencil
  消しゴム けしゴム = eraser | 黒板 こくばん = blackboard | 図書館 としょかん = library | 質問 しつもん = question
  答え こたえ = answer | 成績 せいせき = grades; results | 卒業 そつぎょう = graduation | 入学 にゅうがく = entering a school
  留学 りゅうがく = studying abroad | 夏休み なつやすみ = summer holiday | 部活 ぶかつ = club activities
  数学 すうがく = mathematics | 歴史 れきし = history"""),
 ('People and work', 'office', '会社', 'At the office', '社', """
  会社 かいしゃ = company | 会議 かいぎ = meeting | 上司 じょうし = boss; superior | 部下 ぶか = subordinate
  同僚 どうりょう = colleague | 社員 しゃいん = employee | 部長 ぶちょう = department head | 課長 かちょう = section chief
  新入社員 しんにゅうしゃいん = new employee | 残業 ざんぎょう = overtime | 出張 しゅっちょう = business trip
  給料 きゅうりょう = salary | 名刺 めいし = business card | 書類 しょるい = documents | 資料 しりょう = materials; documents
  事務所 じむしょ = office | 受付 うけつけ = reception | 面接 めんせつ = interview | 就職 しゅうしょく = getting a job
  退職 たいしょく = retirement; resignation | 転職 てんしょく = changing jobs | 通勤 つうきん = commuting
  休暇 きゅうか = holiday; leave | 締め切り しめきり = deadline | 報告 ほうこく = report | 担当 たんとう = being in charge
  打ち合わせ うちあわせ = planning meeting | 職場 しょくば = workplace"""),

 # ───────────────────────────── Places and travel ─────────────────────────────
 ('Places and travel', 'city', '町', 'In the city', '町', """
  町 まち = town | 駅 えき = station | 道 みち = road; way | 銀行 ぎんこう = bank | 郵便局 ゆうびんきょく = post office
  公園 こうえん = park | 映画館 えいがかん = cinema | 美術館 びじゅつかん = art museum | 博物館 はくぶつかん = museum
  交番 こうばん = police box | 市役所 しやくしょ = city hall | 交差点 こうさてん = intersection
  信号 しんごう = traffic light | 橋 はし = bridge | 通り とおり = street | 角 かど = corner | 建物 たてもの = building
  駐車場 ちゅうしゃじょう = car park | 横断歩道 おうだんほどう = pedestrian crossing | 工場 こうじょう = factory
  都会 とかい = big city | 田舎 いなか = countryside | 近所 きんじょ = neighbourhood | 動物園 どうぶつえん = zoo
  遊園地 ゆうえんち = amusement park | 美容院 びよういん = hair salon | デパート デパート = department store
  スーパー スーパー = supermarket"""),
 ('Places and travel', 'transport', '乗り物', 'Transport', '車', """
  乗り物 のりもの = vehicle | 車 くるま = car | 電車 でんしゃ = train | 地下鉄 ちかてつ = underground; subway
  新幹線 しんかんせん = bullet train | 自転車 じてんしゃ = bicycle | 飛行機 ひこうき = aeroplane | 船 ふね = ship; boat
  バス バス = bus | タクシー タクシー = taxi | 自動車 じどうしゃ = car; automobile | 乗る のる = to get on; to ride
  降りる おりる = to get off | 運転 うんてん = driving | 乗り換える のりかえる = to change (trains) | 道路 どうろ = road
  高速道路 こうそくどうろ = motorway; expressway | 渋滞 じゅうたい = traffic jam | 事故 じこ = accident
  交通 こうつう = traffic; transport | 運賃 うんちん = fare | 免許 めんきょ = licence | 駐車 ちゅうしゃ = parking
  徒歩 とほ = on foot | 港 みなと = port; harbour | 空港 くうこう = airport | バス停 バスてい = bus stop
  遅れる おくれる = to be late"""),
 ('Places and travel', 'directions', '方向と位置', 'Directions and positions', '右', """
  右 みぎ = right | 左 ひだり = left | 上 うえ = above; top | 下 した = below; under | 前 まえ = front; before
  後ろ うしろ = behind; back | 中 なか = inside | 外 そと = outside | 横 よこ = side; beside | 隣 となり = next to; next door
  間 あいだ = between | 近く ちかく = near; nearby | 遠い とおい = far | 近い ちかい = near; close | 東 ひがし = east
  西 にし = west | 南 みなみ = south | 北 きた = north | 向こう むこう = over there; beyond
  真っ直ぐ まっすぐ = straight ahead | 曲がる まがる = to turn | 渡る わたる = to cross | 方向 ほうこう = direction
  場所 ばしょ = place | 地図 ちず = map | 真ん中 まんなか = middle; centre | 手前 てまえ = this side; just before
  奥 おく = the back; inner part"""),
 ('Places and travel', 'travel', '旅行', 'Travel', '旅', """
  旅行 りょこう = trip; travel | 旅 たび = journey | 観光 かんこう = sightseeing | 海外 かいがい = overseas
  荷物 にもつ = luggage | 宿 やど = inn; lodging | 泊まる とまる = to stay (overnight) | 出発 しゅっぱつ = departure
  到着 とうちゃく = arrival | 案内 あんない = guidance; information | お土産 おみやげ = souvenir
  写真 しゃしん = photograph | 撮る とる = to take (a photo) | 景色 けしき = scenery | 名所 めいしょ = famous place
  観光客 かんこうきゃく = tourist | 両替 りょうがえ = money exchange | 入国 にゅうこく = entering a country
  税関 ぜいかん = customs | 航空券 こうくうけん = plane ticket | 往復 おうふく = round trip | 片道 かたみち = one way
  日帰り ひがえり = day trip | 世界遺産 せかいいさん = World Heritage Site | 滞在 たいざい = stay
  帰国 きこく = returning to one's country | パスポート パスポート = passport | ホテル ホテル = hotel"""),
 ('Places and travel', 'nature', '自然', 'Nature', '山', """
  自然 しぜん = nature | 山 やま = mountain | 川 かわ = river | 海 うみ = sea | 湖 みずうみ = lake | 池 いけ = pond
  森 もり = forest | 林 はやし = woods | 島 しま = island | 星 ほし = star | 月 つき = moon | 石 いし = stone
  岩 いわ = rock | 砂 すな = sand | 土 つち = soil; earth | 波 なみ = wave | 滝 たき = waterfall | 谷 たに = valley
  丘 おか = hill | 海岸 かいがん = coast; seashore | 砂漠 さばく = desert | 火山 かざん = volcano
  地球 ちきゅう = the Earth | 宇宙 うちゅう = universe; space | 空気 くうき = air | 光 ひかり = light
  地震 じしん = earthquake | 津波 つなみ = tsunami"""),
 ('Places and travel', 'countries', '国と言葉', 'Countries and languages', '国', """
  国 くに = country | 日本 にほん = Japan | 中国 ちゅうごく = China | 韓国 かんこく = South Korea | 台湾 たいわん = Taiwan
  アメリカ アメリカ = America | イギリス イギリス = Britain; the UK | フランス フランス = France | ドイツ ドイツ = Germany
  外国 がいこく = foreign country | 外国人 がいこくじん = foreigner | 日本人 にほんじん = Japanese person
  日本語 にほんご = Japanese (language) | 英語 えいご = English (language) | 中国語 ちゅうごくご = Chinese (language)
  韓国語 かんこくご = Korean (language) | 外国語 がいこくご = foreign language | 言葉 ことば = word; language
  世界 せかい = world | 国際 こくさい = international | 首都 しゅと = capital city | 大使館 たいしかん = embassy
  国籍 こくせき = nationality | 文化 ぶんか = culture | 国民 こくみん = the people; citizen | 国境 こっきょう = border
  出身 しゅっしん = where one is from | 国旗 こっき = national flag"""),

 # ───────────────────────────── Verbs ─────────────────────────────
 ('Verbs', 'verbs', '毎日の動詞', 'Everyday verbs', '起', """
  起きる おきる = to get up | 寝る ねる = to sleep; go to bed | 食べる たべる = to eat | 飲む のむ = to drink
  見る みる = to see; to watch | 聞く きく = to listen; to ask | 読む よむ = to read | 書く かく = to write
  する する = to do | 使う つかう = to use | 洗う あらう = to wash | 休む やすむ = to rest | 遊ぶ あそぶ = to play
  待つ まつ = to wait | 会う あう = to meet | 持つ もつ = to hold; to have | 立つ たつ = to stand | 座る すわる = to sit
  浴びる あびる = to take (a shower) | 磨く みがく = to brush; to polish | 出かける でかける = to go out
  終わる おわる = to end | 分かる わかる = to understand | ある ある = to be (things) | いる いる = to be (people, animals)
  置く おく = to put | 取る とる = to take | 知る しる = to know"""),
 ('Verbs', 'move', '移動の動詞', 'Movement', '行', """
  行く いく = to go | 来る くる = to come | 帰る かえる = to go home; to return | 歩く あるく = to walk
  走る はしる = to run | 出る でる = to go out; to leave | 入る はいる = to enter; to go in | 登る のぼる = to climb
  飛ぶ とぶ = to fly; to jump | 戻る もどる = to go back | 進む すすむ = to advance | 動く うごく = to move
  通る とおる = to pass through | 着く つく = to arrive | 向かう むかう = to head towards | 逃げる にげる = to run away
  追う おう = to chase | 転ぶ ころぶ = to fall over | 滑る すべる = to slip; to slide | 回る まわる = to turn; to go round
  近付く ちかづく = to approach | 離れる はなれる = to move away | 寄る よる = to drop by
  通う かよう = to go regularly; commute | 移る うつる = to move; to transfer | 引っ越す ひっこす = to move house
  訪ねる たずねる = to visit | 過ぎる すぎる = to pass; to go past"""),
 ('Verbs', 'think', '考える・話す', 'Thinking and speaking', '言', """
  言う いう = to say | 話す はなす = to speak; to talk | 思う おもう = to think | 考える かんがえる = to think about
  覚える おぼえる = to remember; to memorise | 忘れる わすれる = to forget | 思い出す おもいだす = to recall
  信じる しんじる = to believe | 尋ねる たずねる = to ask | 答える こたえる = to answer | 伝える つたえる = to tell; to convey
  迷う まよう = to hesitate; get lost | 悩む なやむ = to worry; be troubled | 疑う うたがう = to doubt | 願う ねがう = to wish
  祈る いのる = to pray | 叫ぶ さけぶ = to shout | 黙る だまる = to be silent | 喋る しゃべる = to chat
  語る かたる = to tell; to narrate | 述べる のべる = to state | 褒める ほめる = to praise | 叱る しかる = to scold
  謝る あやまる = to apologise | 断る ことわる = to refuse | 誘う さそう = to invite | 気付く きづく = to notice
  認める みとめる = to admit; to recognise"""),
 ('Verbs', 'give', 'あげる・もらう', 'Giving and receiving', '渡', """
  上げる あげる = to give | くれる くれる = to give (to me) | もらう もらう = to receive | 貸す かす = to lend
  借りる かりる = to borrow | 返す かえす = to give back | 渡す わたす = to hand over | 送る おくる = to send
  届く とどく = to arrive; be delivered | 届ける とどける = to deliver | 受け取る うけとる = to receive; to accept
  差し上げる さしあげる = to give (humble) | いただく いただく = to receive (humble) | くださる くださる = to give (honorific)
  預ける あずける = to leave (with someone) | 預かる あずかる = to look after; keep | 配る くばる = to hand out
  贈る おくる = to give (a gift) | 与える あたえる = to give; to grant | 受ける うける = to receive; to take
  交換 こうかん = exchange | 支払う しはらう = to pay | 譲る ゆずる = to hand over; give way
  分ける わける = to divide; to share | 贈り物 おくりもの = gift; present | お礼 おれい = thanks; thank-you gift
  お返し おかえし = return gift | 寄付 きふ = donation"""),
 ('Verbs', 'suru', 'する動詞', 'Suru verbs', '練', """
  練習 れんしゅう = practice | 掃除 そうじ = cleaning | 洗濯 せんたく = laundry; washing | 散歩 さんぽ = walk; stroll
  運動 うんどう = exercise | 電話 でんわ = telephone; call | 結婚 けっこん = marriage | 説明 せつめい = explanation
  紹介 しょうかい = introduction | 連絡 れんらく = contact | 相談 そうだん = consultation; advice
  準備 じゅんび = preparation | 用意 ようい = getting ready | 約束 やくそく = promise | 招待 しょうたい = invitation
  注意 ちゅうい = caution; attention | 利用 りよう = use | 経験 けいけん = experience | 失敗 しっぱい = failure
  成功 せいこう = success | 参加 さんか = participation | 遠慮 えんりょ = holding back; reserve
  我慢 がまん = patience; endurance | 確認 かくにん = confirmation; check | 変更 へんこう = change
  中止 ちゅうし = cancellation | 挨拶 あいさつ = greeting | 返事 へんじ = reply"""),
 ('Verbs', 'pairs', '自動詞と他動詞', 'Verb pairs', '開', """
  開く あく = to open (by itself) | 開ける あける = to open (something) | 閉まる しまる = to close (by itself)
  閉める しめる = to close (something) | 始まる はじまる = to begin (by itself) | 始める はじめる = to begin (something)
  止まる とまる = to stop (by itself) | 止める とめる = to stop (something) | 入る はいる = to enter; to go in
  入れる いれる = to put in | 出る でる = to go out; to leave | 出す だす = to take out | 消える きえる = to go out; disappear
  消す けす = to turn off; erase | 下がる さがる = to go down | 下げる さげる = to lower | 変わる かわる = to change (by itself)
  変える かえる = to change (something) | 集まる あつまる = to gather; come together | 集める あつめる = to collect
  落ちる おちる = to fall | 落とす おとす = to drop | 壊れる こわれる = to break (by itself)
  壊す こわす = to break (something) | 決まる きまる = to be decided | 決める きめる = to decide
  増える ふえる = to increase (by itself) | 増やす ふやす = to increase (something)"""),

 # ───────────────────────────── Describing ─────────────────────────────
 ('Describing', 'iadj', 'い形容詞', 'I-adjectives', '高', """
  大きい おおきい = big | 小さい ちいさい = small | 高い たかい = expensive; high; tall | 低い ひくい = low; short
  長い ながい = long | 短い みじかい = short | 新しい あたらしい = new | 古い ふるい = old | 良い よい = good
  悪い わるい = bad | 早い はやい = early | 速い はやい = fast | 遅い おそい = slow; late | 忙しい いそがしい = busy
  難しい むずかしい = difficult | 易しい やさしい = easy | 面白い おもしろい = interesting; funny
  つまらない つまらない = boring | 可愛い かわいい = cute | 美しい うつくしい = beautiful | 若い わかい = young
  危ない あぶない = dangerous | 汚い きたない = dirty | 正しい ただしい = correct | 珍しい めずらしい = rare; unusual
  素晴らしい すばらしい = wonderful | 欲しい ほしい = wanted; desired | 眠い ねむい = sleepy"""),
 ('Describing', 'naadj', 'な形容詞', 'Na-adjectives', '静', """
  静か しずか = quiet | 賑やか にぎやか = lively; bustling | 綺麗 きれい = pretty; clean | 有名 ゆうめい = famous
  親切 しんせつ = kind | 元気 げんき = healthy; lively | 便利 べんり = convenient | 簡単 かんたん = easy; simple
  複雑 ふくざつ = complicated | 大切 たいせつ = important; precious | 大事 だいじ = important | 暇 ひま = free; not busy
  丈夫 じょうぶ = sturdy; healthy | 立派 りっぱ = splendid | 必要 ひつよう = necessary | 特別 とくべつ = special
  自由 じゆう = free; freedom | 大変 たいへん = tough; serious | 変 へん = strange | 楽 らく = easy; comfortable
  無理 むり = impossible; unreasonable | 駄目 だめ = no good | 十分 じゅうぶん = enough
  丁寧 ていねい = polite; careful | 失礼 しつれい = rude; impolite | 素敵 すてき = lovely | 普通 ふつう = ordinary; normal
  不思議 ふしぎ = mysterious; strange"""),
 ('Describing', 'opposites', '反対の言葉', 'Opposites', '反', """
  多い おおい = many; much | 少ない すくない = few; little | 太い ふとい = thick; fat | 細い ほそい = thin; slender
  深い ふかい = deep | 浅い あさい = shallow | 重い おもい = heavy | 軽い かるい = light (not heavy)
  強い つよい = strong | 弱い よわい = weak | 広い ひろい = wide; spacious | 狭い せまい = narrow; cramped
  上手 じょうず = good at; skilful | 下手 へた = bad at; unskilful | 得意 とくい = strong point; good at
  苦手 にがて = weak point; bad at | 便利 べんり = convenient | 不便 ふべん = inconvenient | 安全 あんぜん = safe; safety
  危険 きけん = dangerous; danger | 最初 さいしょ = first; beginning | 最後 さいご = last; end | 入口 いりぐち = entrance
  出口 でぐち = exit | 過去 かこ = past | 未来 みらい = future | 原因 げんいん = cause | 結果 けっか = result"""),
 ('Describing', 'adverbs', '副詞', 'Adverbs', '少', """
  とても とても = very | 少し すこし = a little | 沢山 たくさん = a lot; many | もっと もっと = more
  よく よく = often; well | 時々 ときどき = sometimes | いつも いつも = always | 全然 ぜんぜん = not at all
  あまり あまり = not very; not much | まだ まだ = still; not yet | もう もう = already | ゆっくり ゆっくり = slowly
  一緒に いっしょに = together | 多分 たぶん = probably | 必ず かならず = without fail | 絶対 ぜったい = absolutely
  本当に ほんとうに = really | 特に とくに = especially | 初めて はじめて = for the first time | 急に きゅうに = suddenly
  突然 とつぜん = suddenly; abruptly | 非常に ひじょうに = extremely | 大体 だいたい = roughly; mostly
  結構 けっこう = quite; fairly | 一番 いちばん = most; number one | 全部 ぜんぶ = all | 例えば たとえば = for example
  実は じつは = actually"""),
 ('Describing', 'character', '性格', 'Personality', '性', """
  性格 せいかく = personality | 優しい やさしい = kind; gentle | 親切 しんせつ = kind | 真面目 まじめ = serious; earnest
  厳しい きびしい = strict | 正直 しょうじき = honest | 素直 すなお = obedient; open-hearted | 頑固 がんこ = stubborn
  短気 たんき = short-tempered | 大人しい おとなしい = quiet; well-behaved | 賢い かしこい = clever; wise
  勇気 ゆうき = courage | 熱心 ねっしん = enthusiastic | 内気 うちき = shy | 陽気 ようき = cheerful
  積極的 せっきょくてき = proactive; positive | 消極的 しょうきょくてき = passive | わがまま わがまま = selfish
  穏やか おだやか = calm; gentle | 無口 むくち = quiet; taciturn | 謙虚 けんきょ = modest; humble
  怠け者 なまけもの = lazy person | 意地悪 いじわる = mean; spiteful | 冷静 れいせい = calm; cool-headed
  慎重 しんちょう = careful; cautious | 活発 かっぱつ = lively; active | 長所 ちょうしょ = strong point
  短所 たんしょ = weak point"""),

 # ───────────────────────────── Japan ─────────────────────────────
 ('Japan', 'seasons', '季節と行事', 'Seasons and festivals', '祭', """
  季節 きせつ = season | 春 はる = spring | 夏 なつ = summer | 秋 あき = autumn | 冬 ふゆ = winter
  四季 しき = four seasons | 祭り まつり = festival | お正月 おしょうがつ = New Year | 花見 はなみ = cherry blossom viewing
  花火 はなび = fireworks | 紅葉 こうよう = autumn leaves | お盆 おぼん = Obon festival | 七夕 たなばた = Star Festival
  大晦日 おおみそか = New Year's Eve | 元日 がんじつ = New Year's Day | 初詣 はつもうで = New Year shrine visit
  年賀状 ねんがじょう = New Year's card | お年玉 おとしだま = New Year's gift money | 節分 せつぶん = bean-throwing festival
  ひな祭り ひなまつり = Dolls' Festival | 成人式 せいじんしき = coming-of-age ceremony | 運動会 うんどうかい = sports day
  盆踊り ぼんおどり = Bon dance | 夏祭り なつまつり = summer festival | 月見 つきみ = moon viewing
  忘年会 ぼうねんかい = year-end party | 行事 ぎょうじ = event | 連休 れんきゅう = consecutive holidays"""),
 ('Japan', 'culture', '日本の文化', 'Japanese culture', '和', """
  伝統 でんとう = tradition | 文化 ぶんか = culture | 神社 じんじゃ = shrine | お寺 おてら = temple
  鳥居 とりい = shrine gate | お守り おまもり = good-luck charm | おみくじ おみくじ = fortune slip
  茶道 さどう = tea ceremony | 書道 しょどう = calligraphy | 生け花 いけばな = flower arrangement | 俳句 はいく = haiku
  歌舞伎 かぶき = kabuki | 落語 らくご = comic storytelling | 相撲 すもう = sumo | 武士 ぶし = samurai; warrior
  城 しろ = castle | 天皇 てんのう = emperor | 将軍 しょうぐん = shogun | 神道 しんとう = Shinto
  仏教 ぶっきょう = Buddhism | 折り紙 おりがみ = origami | 浮世絵 うきよえ = ukiyo-e (woodblock print)
  盆栽 ぼんさい = bonsai | 扇子 せんす = folding fan | 提灯 ちょうちん = paper lantern | お辞儀 おじぎ = bow; bowing
  礼儀 れいぎ = manners; etiquette | 筆 ふで = writing brush"""),
 ('Japan', 'station', '駅で', 'At the station', '駅', """
  駅 えき = station | 切符 きっぷ = ticket | 改札 かいさつ = ticket gate | ホーム ホーム = platform
  各駅停車 かくえきていしゃ = local train | 急行 きゅうこう = express | 特急 とっきゅう = limited express
  快速 かいそく = rapid train | 終電 しゅうでん = last train | 始発 しはつ = first train | 乗り場 のりば = boarding area; stop
  乗り換え のりかえ = change; transfer | 定期券 ていきけん = commuter pass | 券売機 けんばいき = ticket machine
  窓口 まどぐち = ticket window; counter | 駅員 えきいん = station staff | 時刻表 じこくひょう = timetable
  北口 きたぐち = north exit | 指定席 していせき = reserved seat | 自由席 じゆうせき = unreserved seat
  優先席 ゆうせんせき = priority seat | 遅延 ちえん = delay | 発車 はっしゃ = departure (train, bus)
  踏切 ふみきり = level crossing | 駅前 えきまえ = in front of station | 駅弁 えきべん = station boxed lunch
  忘れ物 わすれもの = lost property | 終点 しゅうてん = last stop"""),
 ('Japan', 'konbini', 'コンビニ', 'At the konbini', '店', """
  コンビニ コンビニ = convenience store | レジ レジ = till; checkout | レジ袋 レジぶくろ = plastic shopping bag
  店員 てんいん = shop assistant | 温める あたためる = to warm up | 電子レンジ でんしレンジ = microwave oven
  割り箸 わりばし = disposable chopsticks | 現金 げんきん = cash | 支払い しはらい = payment | 雑誌 ざっし = magazine
  お菓子 おかし = sweets; snacks | 商品 しょうひん = goods; product | 税込み ぜいこみ = tax included
  切手 きって = postage stamp | 宅配便 たくはいびん = parcel delivery service | 肉まん にくまん = steamed pork bun
  揚げ物 あげもの = deep-fried food | 惣菜 そうざい = ready-made side dish | 冷凍食品 れいとうしょくひん = frozen food
  賞味期限 しょうみきげん = best-before date | 年中無休 ねんじゅうむきゅう = open all year round
  立ち読み たちよみ = reading without buying | 電池 でんち = battery | 日用品 にちようひん = daily necessities
  品切れ しなぎれ = out of stock | 有料 ゆうりょう = charged; not free | 小銭 こぜに = small change; coins
  お札 おさつ = banknote"""),
 ('Japan', 'places', '日本の地名', 'Places in Japan', '京', """
  東京 とうきょう = Tokyo | 京都 きょうと = Kyoto | 大阪 おおさか = Osaka | 奈良 なら = Nara
  北海道 ほっかいどう = Hokkaido | 沖縄 おきなわ = Okinawa | 富士山 ふじさん = Mount Fuji | 本州 ほんしゅう = Honshu (main island)
  九州 きゅうしゅう = Kyushu | 四国 しこく = Shikoku | 関東 かんとう = Kanto region | 関西 かんさい = Kansai region
  東北 とうほく = Tohoku region | 横浜 よこはま = Yokohama | 名古屋 なごや = Nagoya | 神戸 こうべ = Kobe
  広島 ひろしま = Hiroshima | 福岡 ふくおか = Fukuoka | 札幌 さっぽろ = Sapporo | 長崎 ながさき = Nagasaki
  仙台 せんだい = Sendai | 鎌倉 かまくら = Kamakura | 日本海 にほんかい = Sea of Japan | 太平洋 たいへいよう = Pacific Ocean
  県 けん = prefecture | 都道府県 とどうふけん = prefectures of Japan | 地方 ちほう = region
  瀬戸内海 せとないかい = Seto Inland Sea"""),
 ('Japan', 'onsen', '温泉と旅館', 'Hot springs and inns', '湯', """
  温泉 おんせん = hot spring | 旅館 りょかん = Japanese inn | 露天風呂 ろてんぶろ = open-air bath | 男湯 おとこゆ = men's bath
  女湯 おんなゆ = women's bath | 浴衣 ゆかた = yukata (summer kimono) | 畳 たたみ = tatami mat | 布団 ふとん = futon
  和室 わしつ = Japanese-style room | 女将 おかみ = landlady (of an inn) | 脱衣所 だついじょ = changing room
  大浴場 だいよくじょう = large public bath | 銭湯 せんとう = public bathhouse | 足湯 あしゆ = footbath
  湯船 ゆぶね = bathtub | 入浴 にゅうよく = bathing | 貸し切り かしきり = reserved for private use | 宿泊 しゅくはく = lodging; staying
  一泊 いっぱく = one night's stay | 夕食 ゆうしょく = dinner | 朝食 ちょうしょく = breakfast | 湯気 ゆげ = steam
  素泊まり すどまり = stay without meals | 座布団 ざぶとん = floor cushion | 民宿 みんしゅく = guesthouse
  満室 まんしつ = no vacancies | 障子 しょうじ = paper sliding door | 襖 ふすま = sliding door"""),
 ('Japan', 'keigo', '敬語', 'Polite language', '敬', """
  敬語 けいご = honorific language | 尊敬語 そんけいご = respectful language | 謙譲語 けんじょうご = humble language
  丁寧語 ていねいご = polite language | いらっしゃる いらっしゃる = to be; to go (honorific) | おっしゃる おっしゃる = to say (honorific)
  なさる なさる = to do (honorific) | 召し上がる めしあがる = to eat; drink (honorific) | ご覧になる ごらんになる = to see (honorific)
  くださる くださる = to give (honorific) | 申す もうす = to say (humble) | 参る まいる = to go; come (humble)
  伺う うかがう = to visit; ask (humble) | 拝見 はいけん = seeing (humble) | いただく いただく = to receive (humble)
  致す いたす = to do (humble) | 存じる ぞんじる = to know (humble) | ございます ございます = to be (polite)
  申し上げる もうしあげる = to say (humble) | 差し上げる さしあげる = to give (humble)
  お目にかかる おめにかかる = to meet (humble) | 承知 しょうち = understanding; consent | 少々 しょうしょう = a little; a moment
  御社 おんしゃ = your company | 弊社 へいしゃ = our company | どなた どなた = who (polite)
  申し訳ない もうしわけない = I'm sorry (formal) | 承る うけたまわる = to hear; receive (humble)"""),

 # ───────────────────────────── Exams and study ─────────────────────────────
 ('Exams and study', 'study', '日本語の勉強', 'Studying Japanese', '語', """
  漢字 かんじ = kanji | 平仮名 ひらがな = hiragana | 片仮名 かたかな = katakana | 文法 ぶんぽう = grammar
  単語 たんご = word; vocabulary | 文章 ぶんしょう = text; writing | 意味 いみ = meaning | 発音 はつおん = pronunciation
  読み方 よみかた = reading; how to read | 書き方 かきかた = how to write | 音読み おんよみ = on reading (of kanji)
  訓読み くんよみ = kun reading (of kanji) | 部首 ぶしゅ = radical (of a kanji) | 画数 かくすう = stroke count
  書き順 かきじゅん = stroke order | 送り仮名 おくりがな = kana ending (after kanji) | 振り仮名 ふりがな = furigana (reading aid)
  熟語 じゅくご = kanji compound | 名詞 めいし = noun | 動詞 どうし = verb | 形容詞 けいようし = adjective
  助詞 じょし = particle | 辞書 じしょ = dictionary | 例文 れいぶん = example sentence | 会話 かいわ = conversation
  作文 さくぶん = composition; essay | 語彙 ごい = vocabulary | 復習 ふくしゅう = review; revision"""),
 ('Exams and study', 'n5', 'N5 はじめの言葉', 'N5 starters', '本', """
  これ これ = this | それ それ = that | あれ あれ = that (over there) | どれ どれ = which | ここ ここ = here | そこ そこ = there
  あそこ あそこ = over there | どこ どこ = where | 何 なに = what | いつ いつ = when | いくら いくら = how much
  どうして どうして = why | 本 ほん = book | 紙 かみ = paper | 手紙 てがみ = letter | 物 もの = thing | 所 ところ = place
  話 はなし = talk; story | 問題 もんだい = problem; question | 本当 ほんとう = truth; real | 同じ おなじ = same
  次 つぎ = next | 半分 はんぶん = half | 後 あと = after; later | 大丈夫 だいじょうぶ = all right; OK | 休み やすみ = holiday; break
  箱 はこ = box | 新聞 しんぶん = newspaper"""),
 ('Exams and study', 'n4', 'N4 基本の言葉', 'N4 essentials', '習', """
  意見 いけん = opinion | 理由 りゆう = reason | 場合 ばあい = case; situation | 予定 よてい = plan; schedule
  習慣 しゅうかん = habit; custom | 都合 つごう = convenience; circumstances | 気 き = spirit; mind | 用事 ようじ = errand; business
  興味 きょうみ = interest | 関係 かんけい = relation; connection | 社会 しゃかい = society | 法律 ほうりつ = law
  規則 きそく = rule; regulation | 技術 ぎじゅつ = technology; skill | 人口 じんこう = population
  番組 ばんぐみ = programme (TV, radio) | 途中 とちゅう = on the way; midway | 以外 いがい = other than; except
  夢 ゆめ = dream | 力 ちから = power; strength | 形 かたち = shape | 線 せん = line | 点 てん = point; dot
  将来 しょうらい = future | 世話 せわ = care; looking after | 字 じ = character; letter | 嘘 うそ = lie
  最近 さいきん = recently"""),
 ('Exams and study', 'n3', 'N3 の言葉', 'N3 words', '験', """
  状態 じょうたい = state; condition | 状況 じょうきょう = situation | 環境 かんきょう = environment | 影響 えいきょう = influence
  印象 いんしょう = impression | 態度 たいど = attitude | 能力 のうりょく = ability | 努力 どりょく = effort
  目的 もくてき = purpose | 目標 もくひょう = goal; target | 方法 ほうほう = method | 内容 ないよう = content
  種類 しゅるい = kind; type | 特徴 とくちょう = characteristic | 部分 ぶぶん = part | 全体 ぜんたい = the whole
  程度 ていど = degree; extent | 平均 へいきん = average | 可能 かのう = possible | 現在 げんざい = present; now
  事実 じじつ = fact | 情報 じょうほう = information | 条件 じょうけん = condition; terms | 責任 せきにん = responsibility
  価値 かち = value | 希望 きぼう = hope; wish | 効果 こうか = effect | 変化 へんか = change"""),
 ('Exams and study', 'n3news', 'N3 社会とニュース', 'N3 society and news', '政', """
  経済 けいざい = economy | 政治 せいじ = politics | 政府 せいふ = government | 首相 しゅしょう = prime minister
  大臣 だいじん = minister | 国会 こっかい = the Diet; parliament | 議員 ぎいん = member (of parliament)
  投票 とうひょう = voting | 企業 きぎょう = company; enterprise | 景気 けいき = business conditions | 利益 りえき = profit
  予算 よさん = budget | 税金 ぜいきん = tax | 契約 けいやく = contract | 物価 ぶっか = prices (of goods)
  価格 かかく = price | 需要 じゅよう = demand | 供給 きょうきゅう = supply | 貿易 ぼうえき = trade
  輸出 ゆしゅつ = export | 輸入 ゆにゅう = import | 競争 きょうそう = competition | 事件 じけん = incident; case
  犯罪 はんざい = crime | 逮捕 たいほ = arrest | 裁判 さいばん = trial | 被害 ひがい = damage; harm
  記事 きじ = article (news)"""),
 ('Exams and study', 'n2', 'N2 ビジネスとニュース', 'N2 business and news', '商', """
  売上 うりあげ = sales; turnover | 為替 かわせ = exchange (of currency) | 通貨 つうか = currency | 課税 かぜい = taxation
  給与 きゅうよ = pay; salary | 年度 ねんど = fiscal year | 実績 じっせき = results; track record | 統計 とうけい = statistics
  商業 しょうぎょう = commerce | 商社 しょうしゃ = trading company | 重役 じゅうやく = executive; director
  就任 しゅうにん = taking office | 募集 ぼしゅう = recruitment | 申請 しんせい = application (official)
  宣伝 せんでん = advertising; publicity | 発売 はつばい = release; going on sale | 民間 みんかん = private sector
  官庁 かんちょう = government office | 総理大臣 そうりだいじん = prime minister | 政党 せいとう = political party
  可決 かけつ = approval (of a bill) | 過半数 かはんすう = majority | 改正 かいせい = revision; amendment
  方針 ほうしん = policy; course | 対策 たいさく = countermeasure | 公表 こうひょう = official announcement
  社説 しゃせつ = editorial | 縮小 しゅくしょう = reduction; cutback"""),
 ('Exams and study', 'n1', 'N1 抽象的な言葉', 'N1 abstract words', '概', """
  概念 がいねん = concept | 抽象 ちゅうしょう = abstraction | 本質 ほんしつ = essence | 矛盾 むじゅん = contradiction
  理屈 りくつ = reasoning; argument | 論理 ろんり = logic | 根拠 こんきょ = basis; grounds | 前提 ぜんてい = premise
  観点 かんてん = point of view | 意義 いぎ = significance | 意図 いと = intention | 認識 にんしき = recognition; awareness
  偏見 へんけん = prejudice | 妥協 だきょう = compromise | 把握 はあく = grasp; understanding | 配慮 はいりょ = consideration
  促進 そくしん = promotion; encouragement | 秩序 ちつじょ = order (in society) | 象徴 しょうちょう = symbol
  曖昧 あいまい = vague; ambiguous | 主観 しゅかん = subjectivity | 客観 きゃっかん = objectivity
  要因 よういん = factor; cause | 普遍 ふへん = universality | 理性 りせい = reason; rationality
  錯覚 さっかく = illusion | 依存 いぞん = dependence | 定義 ていぎ = definition"""),

 # ───────────────────────────── Fun ─────────────────────────────
 ('Fun', 'animals', '動物', 'Animals', '犬', """
  動物 どうぶつ = animal | 犬 いぬ = dog | 猫 ねこ = cat | 馬 うま = horse | 牛 うし = cow | 豚 ぶた = pig | 羊 ひつじ = sheep
  猿 さる = monkey | うさぎ うさぎ = rabbit | 熊 くま = bear | 狐 きつね = fox | 狸 たぬき = raccoon dog | 鹿 しか = deer
  虎 とら = tiger | 象 ぞう = elephant | ライオン ライオン = lion | ねずみ ねずみ = mouse; rat | 蛇 へび = snake
  亀 かめ = turtle; tortoise | 蛙 かえる = frog | 狼 おおかみ = wolf | 猪 いのしし = wild boar | 竜 りゅう = dragon
  子犬 こいぬ = puppy | 飼う かう = to keep (a pet) | 鳴く なく = to cry (of animals) | 尻尾 しっぽ = tail
  餌 えさ = feed; bait"""),
 ('Fun', 'creatures', '鳥・虫・魚', 'Birds, bugs and sea life', '魚', """
  鳥 とり = bird | 虫 むし = insect; bug | 魚 さかな = fish | 鶏 にわとり = chicken | 鳩 はと = pigeon; dove
  鶴 つる = crane | 鷹 たか = hawk | 雀 すずめ = sparrow | 白鳥 はくちょう = swan | 鴨 かも = wild duck
  蝶 ちょう = butterfly | 蜂 はち = bee; wasp | 蚊 か = mosquito | 蝉 せみ = cicada | 蛍 ほたる = firefly
  鯨 くじら = whale | 鮫 さめ = shark | 海老 えび = prawn; shrimp | 貝 かい = shellfish | 鮭 さけ = salmon
  鯛 たい = sea bream | 鯉 こい = carp | 金魚 きんぎょ = goldfish | 鰻 うなぎ = eel | 羽 はね = feather; wing
  巣 す = nest | 昆虫 こんちゅう = insect | 翼 つばさ = wing"""),
 ('Fun', 'plants', '花と木', 'Flowers and trees', '花', """
  花 はな = flower | 木 き = tree | 草 くさ = grass | 葉 は = leaf | 枝 えだ = branch | 根 ね = root | 種 たね = seed
  芽 め = bud; sprout | 桜 さくら = cherry blossom | 松 まつ = pine | 竹 たけ = bamboo | 菊 きく = chrysanthemum
  杉 すぎ = cedar | 椿 つばき = camellia | 藤 ふじ = wisteria | 百合 ゆり = lily | 朝顔 あさがお = morning glory
  紫陽花 あじさい = hydrangea | ひまわり ひまわり = sunflower | 咲く さく = to bloom | 枯れる かれる = to wither
  散る ちる = to fall; to scatter | 植える うえる = to plant | 育てる そだてる = to grow; to raise
  花束 はなたば = bouquet | 花びら はなびら = petal | 植物 しょくぶつ = plant | 満開 まんかい = full bloom"""),
 ('Fun', 'sports', 'スポーツ', 'Sports', '球', """
  スポーツ スポーツ = sport | 野球 やきゅう = baseball | 卓球 たっきゅう = table tennis | 水泳 すいえい = swimming
  柔道 じゅうどう = judo | 剣道 けんどう = kendo | 空手 からて = karate | 相撲 すもう = sumo | サッカー サッカー = football; soccer
  テニス テニス = tennis | 試合 しあい = match; game | 選手 せんしゅ = player; athlete | 勝つ かつ = to win
  負ける まける = to lose | 優勝 ゆうしょう = winning the championship | 泳ぐ およぐ = to swim | 投げる なげる = to throw
  打つ うつ = to hit | 蹴る ける = to kick | 応援 おうえん = cheering; support | 大会 たいかい = tournament
  得点 とくてん = score; points | 引き分け ひきわけ = draw; tie | 決勝 けっしょう = final | 監督 かんとく = coach; manager
  審判 しんぱん = referee | 体操 たいそう = gymnastics | 登山 とざん = mountain climbing"""),
 ('Fun', 'hobbies', '趣味', 'Hobbies', '趣', """
  趣味 しゅみ = hobby | 読書 どくしょ = reading | 映画 えいが = film; movie | 写真 しゃしん = photograph
  絵 え = picture; painting | 描く えがく = to draw; to paint | 釣り つり = fishing | 小説 しょうせつ = novel
  将棋 しょうぎ = shogi (Japanese chess) | 囲碁 いご = go (board game) | 園芸 えんげい = gardening
  編み物 あみもの = knitting | 手芸 しゅげい = handicrafts | 陶芸 とうげい = pottery | 踊る おどる = to dance
  撮影 さつえい = photography; filming | 手品 てじな = magic tricks | 占い うらない = fortune-telling
  裁縫 さいほう = sewing | 習い事 ならいごと = lessons (as a hobby) | 楽しむ たのしむ = to enjoy
  夢中 むちゅう = absorbed in | 日記 にっき = diary | 山登り やまのぼり = mountain climbing
  食べ歩き たべあるき = food tour; eating around | 麻雀 マージャン = mahjong | ゲーム ゲーム = game | カラオケ カラオケ = karaoke"""),
 ('Fun', 'music', '音楽', 'Music', '歌', """
  音楽 おんがく = music | 歌 うた = song | 歌う うたう = to sing | 聴く きく = to listen (to music)
  弾く ひく = to play (piano, guitar) | 楽器 がっき = musical instrument | 音 おと = sound | 曲 きょく = tune; song
  歌詞 かし = lyrics | 歌手 かしゅ = singer | 作曲 さっきょく = composing (music) | 演奏 えんそう = musical performance
  合唱 がっしょう = chorus; choir | 楽譜 がくふ = sheet music; score | 太鼓 たいこ = drum
  三味線 しゃみせん = shamisen (three-stringed lute) | 琴 こと = koto (Japanese harp) | 笛 ふえ = flute; whistle
  演歌 えんか = enka (Japanese ballad) | 民謡 みんよう = folk song | 拍手 はくしゅ = applause | 指揮者 しきしゃ = conductor
  主題歌 しゅだいか = theme song | 口笛 くちぶえ = whistling | 録音 ろくおん = recording | 音量 おんりょう = volume
  ピアノ ピアノ = piano | ギター ギター = guitar"""),
 ('Fun', 'tech', 'パソコンとネット', 'Tech and internet', '電', """
  携帯 けいたい = mobile phone | メール メール = email | パソコン パソコン = computer; PC | インターネット インターネット = internet
  スマホ スマホ = smartphone | アプリ アプリ = app | 画面 がめん = screen | 検索 けんさく = search | 入力 にゅうりょく = input
  保存 ほぞん = saving (a file) | 削除 さくじょ = deletion | 送信 そうしん = sending | 返信 へんしん = reply
  接続 せつぞく = connection | 充電 じゅうでん = charging (a battery) | 電源 でんげん = power (supply)
  設定 せってい = settings | 登録 とうろく = registration | 暗証番号 あんしょうばんごう = PIN | 通知 つうち = notification
  更新 こうしん = update; renewal | 動画 どうが = video | 画像 がぞう = image | 添付 てんぷ = attachment
  再起動 さいきどう = restart | 絵文字 えもじ = emoji | 共有 きょうゆう = sharing | 投稿 とうこう = post; posting"""),
 ('Fun', 'anime', 'アニメと漫画', 'Anime and manga', '漫', """
  漫画 まんが = manga; comic | アニメ アニメ = anime | 主人公 しゅじんこう = main character; hero
  登場人物 とうじょうじんぶつ = characters (in a story) | 声優 せいゆう = voice actor | 物語 ものがたり = story; tale
  最終回 さいしゅうかい = final episode | 悪役 あくやく = villain | 敵 てき = enemy | 仲間 なかま = companion; mate
  魔法 まほう = magic | 冒険 ぼうけん = adventure | 戦う たたかう = to fight | 必殺技 ひっさつわざ = finishing move
  忍者 にんじゃ = ninja | 侍 さむらい = samurai | 妖怪 ようかい = supernatural creature | 鬼 おに = ogre; demon
  勇者 ゆうしゃ = hero; brave person | 伝説 でんせつ = legend | 変身 へんしん = transformation
  先輩 せんぱい = senior (at school, work) | 後輩 こうはい = junior (at school, work) | 連載 れんさい = serialisation
  原作 げんさく = original work | せりふ せりふ = lines; dialogue | 刀 かたな = sword; katana | 字幕 じまく = subtitles"""),
]

# ───────────────────────────── checker and builder ─────────────────────────────
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
KANA = re.compile(r'^[ぁ-ゖァ-ヺー]+$')
KANJI = re.compile(r'^[㐀-鿿豈-﫿]$')


def rows(name):
    for line in (ROOT / 'dict' / name).read_text(encoding='utf-8').splitlines():
        if line and line[0] != '#':
            yield line.split('\t')


def load():
    dic = {}                      # written form -> the dictionary's readings, in file order
    for r in rows('ja-en.tsv'):
        if len(r) >= 2 and r[1] not in dic.setdefault(r[0], []):
            dic[r[0]].append(r[1])
    by_word, by_reading = {}, {}  # JLPT: written form -> [(level, reading, meaning words)], reading -> [(level, written form, meaning words)]
    for r in rows('jlpt.tsv'):
        lv, means = 6 - int(r[0]), set(re.findall(r'[a-z]+', r[3].lower())) - SMALL_WORDS
        by_word.setdefault(r[1], []).append((lv, hira(r[2]), means))
        by_reading.setdefault(hira(r[2]), []).append((lv, r[1], means))
    return dic, by_word, by_reading


def level(word, reading, by_word, by_reading):
    """1 (N5) .. 5 (N1) when the word is on the JLPT list, else 9. Same written form first (that reading, then any);
    if the written form is not there, the same reading where the list's entry or our word is the kana form.
    With KANA_TWIN a word found by its written form also counts at the level of the list's kana entry, if easier."""
    rd = hira(reading)
    twins = [(lv, m) for lv, w, m in by_reading.get(rd, []) if hira(w) == rd]      # the list's entries written in kana
    if word in by_word:
        mine = [x for x in by_word[word] if x[1] == rd] or by_word[word]
        means = set().union(*(m for _, _, m in mine))
        # a kana twin is the same word only when the two meanings share a word (杯 "cup" is not はい "yes")
        same_word = [lv for lv, m in twins if m & means] if KANA_TWIN else []
        return min([lv for lv, _, _ in mine] + same_word)
    found = [lv for lv, _ in twins] + ([lv for lv, _, _ in by_reading.get(rd, [])] if hira(word) == rd else [])
    return min(found) if found else 9


def meaning_words(e):
    """words in a meaning, not counting the "to" that starts a verb"""
    return sum(len([x for i, x in enumerate(part.split()) if not (i == 0 and x == 'to')]) for part in e.split(';'))


def band(levels):
    """The topic's band from the middle level of its JLPT words: 1 = N5-N4, 3 = N3, 4 = N2-N1."""
    lv = sorted(l for l in levels if l < 9)
    m = lv[(len(lv) - 1) // 2] if lv else 4
    return 1 if m <= 2 else 3 if m == 3 else 4


def parse(raw):
    for item in (x.strip() for x in raw.replace('\n', '|').split('|')):
        if item:
            m = re.match(r'^(\S+)\s+(\S+)\s+=\s+(.+)$', item)
            yield (m.group(1), m.group(2), m.group(3).strip()) if m else (None, None, item)


def build():
    dic, by_word, by_reading = load()
    out, fails, warns, used, said, total = [], [], [], {}, {}, 0
    keys = [t[1] for t in TOPICS]
    for k, n in Counter(keys).items():
        if n > 1 or not re.match(r'^[a-z0-9]+$', k):
            fails.append(f'topic key "{k}" is used {n} times or is not short ascii')
    for i, (g, key, ja, en, hz, raw) in enumerate(TOPICS):
        if not KANJI.match(hz):
            fails.append(f'{key}: emblem "{hz}" is not a single kanji')
        words, seen = [], set()
        for n, (w, r, e) in enumerate(parse(raw)):
            if w is None:
                fails.append(f'{key}: cannot read "{e}"'); continue
            if w in seen:
                warns.append(f'{key}: {w} is in the topic twice'); continue
            seen.add(w)
            if not KANA.match(r):
                fails.append(f'{key}: {w} reading "{r}" is not kana')
            elif w not in dic:
                fails.append(f'{key}: {w} ({r}) is not in the dictionary')
            elif hira(r) not in [hira(x) for x in dic[w]]:
                fails.append(f'{key}: {w} reading {r} differs; the dictionary has {", ".join(dic[w])}')
            elif r not in dic[w]:
                warns.append(f'{key}: {w} reading {r} is in another script than the dictionary\'s {", ".join(dic[w])}')
            if len(e) > MAX_MEANING:
                warns.append(f'{key}: {w} meaning is {len(e)} characters long: "{e}"')
            if meaning_words(e) > MAX_MEANING_WORDS:
                warns.append(f'{key}: {w} meaning has more than {MAX_MEANING_WORDS} words: "{e}"')
            if (w, r) in said and said[(w, r)][1] != e:
                warns.append(f'{key}: {w} means "{e}" here but "{said[(w, r)][1]}" in {said[(w, r)][0]}')
            said.setdefault((w, r), (key, e))
            used.setdefault(w, []).append(key)
            words.append((level(w, r, by_word, by_reading), n, w, r, e))
        words.sort()
        if len(words) < MIN_WORDS:
            warns.append(f'{key}: only {len(words)} words (fewer than {MIN_WORDS})')
        if len(words) > MAX_WORDS:
            warns.append(f'{key}: {len(words)} words (more than {MAX_WORDS})')
        total += len(words)
        out.append({'g': g, 'k': key, 'zh': ja, 'en': en, 'hz': hz, 'c': COLOURS[i % len(COLOURS)],
                    'b': band([x[0] for x in words]), 'w': [[w, r, e, lv] for lv, _, w, r, e in words]})
    for w, ks in used.items():
        if len(ks) > MAX_TOPICS_PER_WORD:
            warns.append(f'{w} is used in {len(ks)} topics: {", ".join(ks)}')
    return out, fails, warns, total


def main():
    if '--find' in sys.argv:
        want = set(sys.argv[sys.argv.index('--find') + 1:])
        for name in ('ja-en.tsv', 'jlpt.tsv'):
            col = 0 if name == 'ja-en.tsv' else 1
            for r in rows(name):
                if r[col] in want or (len(r) > col + 1 and r[col + 1] in want):
                    print(name, ' | '.join(r)[:110])
        return
    out, fails, warns, total = build()
    names = {1: 'N5-N4', 3: 'N3', 4: 'N2-N1'}
    group = None
    for t in out:
        if t['g'] != group:
            group = t['g']; print(f'\n{group}')
        lv = Counter(w[3] for w in t['w'])
        print(f"  {t['k']:<11}{t['hz']} {names[t['b']]:<6}{len(t['w']):>3} words  {t['zh']} / {t['en']}"
              + (f"   [{' '.join(f'{k}:{v}' for k, v in sorted(lv.items()))}]" if '--levels' in sys.argv else ''))
        if '--levels' in sys.argv:
            print('      ' + ' '.join(f'{w[0]}{w[3]}' for w in t['w']))
    print()
    for f in fails: print('FAIL', f)
    for w in warns: print('WARN', w)
    print(f'{len(out)} topics in {len({t["g"] for t in out})} groups, {total} words '
          f'({len({w[0] for t in out for w in t["w"]})} different); bands: '
          + ', '.join(f'{names[b]} {n}' for b, n in sorted(Counter(t['b'] for t in out).items()))
          + f'; {len(fails)} failures, {len(warns)} warnings')
    if fails:
        sys.exit('not written: fix the failures first')
    OUT.write_text('[\n' + ',\n'.join(json.dumps(t, ensure_ascii=False, separators=(',', ':')) for t in out) + '\n]\n',
                   encoding='utf-8', newline='\n')
    print(f'wrote {OUT.relative_to(ROOT).as_posix()}')


if __name__ == '__main__':
    main()
