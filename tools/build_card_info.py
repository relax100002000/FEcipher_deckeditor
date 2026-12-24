#!/usr/bin/env python3
"""日文卡表 + 英文卡名 + 補充卡 → js/card_info.js

用法: python tools/build_card_info.py <CardList.json> <cardlist.json>
  CardList.json  https://github.com/raiga020/FECardSercher  FECardSercher/Resources/CardList.json (日文全文)
  cardlist.json  https://github.com/Decksteria/Decksteria.FECipher  Decksteria.FECipher/cardlist.json (英文卡名、補充卡的屬性)
tools/extra_cards.txt：日文卡表缺的 65 種 (取自 Cipher Compendium 的日文頁)。

同一種卡 = カード名 (称号＋ユニット名) 與武器・職業・性別・シンボル都相同；各版本放進 ALT_ART。
"""
import collections, datetime, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'js', 'card_info.js')

SETS = {
    'B01': '英雄たちの戦刃', 'B02': '光と闇の神焔', 'B03': '希望への雙剣', 'B04': '煌めき幻奏', 'B05': '相剋を越えて', 'B06': '閃駆ノ騎影',
    'B07': '士道を征く', 'B08': '生と死－運命の先へ', 'B09': '響地轟轟', 'B10': 'クロスローズ', 'B11': '赫赫たる双撃', 'B12': '荒れ狂う破濤',
    'B13': '炎と鋼と想と哀と', 'B14': '瞳の見つめる未来', 'B15': '輝く世界', 'B16': '勇気よ燃ゆる魂よ', 'B17': '英雄総進軍', 'B18': '雄飛のオラトリオ',
    'B19': '覇天の聖焔', 'B20': 'その手が導く夜明け', 'B21': '劫火の嵐', 'B22': '英雄たちの凱歌',
    'S01': '暗黒戦争篇', 'S02': '覚醒篇', 'S03': '白夜篇', 'S04': '暗夜篇', 'S05': '蒼炎の軌跡篇', 'S06': '幻影篇', 'S07': '封印動乱篇',
    'S08': '聖戦の系譜篇', 'S09': '神々の大地篇', 'S10': '烈火の剣篇', 'S11': '絆の戦士たち篇', 'S12': '風花雪月篇'}
S_SERIES = {'S01': 1, 'S02': 1, 'S03': 2, 'S04': 2, 'S05': 3, 'S06': 4, 'S07': 5, 'S08': 6, 'S09': 9, 'S10': 13, 'S11': 17, 'S12': 18}

# 卡圖站有、兩份資料都沒有的再錄版
EXTRA_PRINTINGS = ['B01-003ST', 'B01-064ST', 'B02-069ST', 'B02-072ST', 'B02-073ST', 'B02-078ST', 'B02-079ST', 'B02-082ST', 'B02-088ST', 'B03-013ST']
# 英文資料裡的無效版本代碼
BAD_CODES = {'B02-093+', 'B03-047+', 'B04-009+', 'P14-009X', 'P16-009X'}
# 大圖只有 md_500 的版本 (「+」版另外處理)
MD500 = {'B05-054SR', 'B15-056R', 'B19-045HN', 'P02-004PR', 'P11-013PR', 'P11-014PR', 'S05-003ST', 'S05-004ST', 'S05-005ST',
         'S01-001ST+', 'S02-001ST+', 'S03-001ST+', 'S04-001ST+', 'S05-001ST+', 'S06-001ST+', 'S07-001ST+', 'S08-001ST+', 'S09-001ST+', 'S10-001ST+', 'S11-002ST+', 'S12-001ST+'}

EN_COLOR = {'Red': '光の剣', 'Blue': '聖痕', 'White': '白夜', 'Black': '暗夜', 'Green': 'メダリオン', 'Purple': '神器', 'Yellow': '聖戦旗', 'Brown': '女神紋'}
EN_SEX = {'Male': '男', 'Female': '女'}
EN_ARM = {'Sword': '剣', 'Lance': '槍', 'Axe': '斧', 'Bow': '弓', 'Tome': '魔法', 'Staff': '杖', 'Fang': '牙', 'Knife': '暗器', 'Dragonstone': '竜石', 'Fist': '拳', 'Brawl': '拳'}
EN_TYPE = {'Armor': 'アーマー', 'Armored': 'アーマー', 'Flier': '飛行', 'Flying': '飛行', 'Beast': '獣馬', 'Dragon': '竜', 'Mirage': '幻影', 'Monster': '魔物'}
SYMBOLS = ['光の剣', '聖痕', '白夜', '暗夜', 'メダリオン', '神器', '聖戦旗', '女神紋']
TYPES = ['アーマー', '飛行', '獣馬', '竜', '幻影', '魔物']

MACRO = {
    '<1T>': '[1ターンに1回]', '{T}': '[行動済にする]', '{1}': '[絆裏返1]', '{2}': '[絆裏返2]', '{3}': '[絆裏返3]',
    '<ccu>': '（[CCS]はこのユニットがクラスチェンジしていなければ使用できない）', '<cce>': '（[CCS]はこのユニットがクラスチェンジしていなければ有効にならない）',
    '<grow>': '（成長したユニットはレベルアップしているユニットとして扱う。[CCS]を持つ場合は[CCS]を使用できる）',
    '<fly>': '〔飛行特効〕[常]このユニットが[飛行]を攻撃している場合、このユニットの戦闘力は＋３０される。',
    '<arm>': '〔重装の心得〕[常]このユニットが[魔法]以外に攻撃されている場合、このユニットの戦闘力は＋２０される。',
    '<edu>': '〔戦場の教育役〕[特]このカードは絆エリアに置くことができない。',
    '<atk>': '[支援(攻)]〔攻撃の紋章〕戦闘終了まで、自分の攻撃ユニットの戦闘力は＋２０される。',
    '<atk2>': '[支援(攻)]〔攻撃の紋章〕戦闘終了まで、攻撃ユニットの戦闘力は＋２０される。',
    '<def>': '[支援(防)]〔防御の紋章〕戦闘終了まで、自分の防御ユニットの戦闘力は＋２０される。',
    '<dark>': '[支援(攻)]〔暗闇の紋章〕相手の手札が５枚以上の場合、相手は自分の手札を１枚選び、退避エリアに置く。',
    '<pray>': '[支援(防)]〔祈りの紋章〕戦闘終了まで、相手の攻撃ユニットは必殺攻撃できない。',
    '<sky>': '[支援(攻)]〔天空の紋章〕自分の攻撃ユニット以外の味方を１体選ぶ。その味方を移動させてもよい。'}

KIND = r'\[(?:起|自|常|特|絆)\]'
SPECIAL = r'\[(?:CCS|BS|LvS[２-９]|CP|DB|CF|FS|US|HS|LIS|IS|AS|TS|竜脈)\]'
HEAD = re.compile(r'((?:' + SPECIAL + r')*)((?:' + KIND + r')+)(?!スキル)')


def split_skills(t):
    """原始文字 → 每個能力一行：[特殊]〔名稱〕[種類]本文"""
    t = re.sub(r'\s*\[\s*([^\]]*?)\s*\]\s*', lambda m: '[' + m[1].replace('ターンに１回', 'ターンに1回').replace('１ターン', '1ターン') + ']', t)
    t = re.sub(r'絆裏返([１-９])', lambda m: '絆裏返' + str('０１２３４５６７８９'.index(m[1])), t)
    t = t.replace('−', '-')
    t = re.sub(r'\n', '', t)
    t = re.sub(r'([【】]) +| +([【】])', lambda m: m[1] or m[2], t).strip()
    support = ''
    i = t.find('[支援(')
    if i >= 0:
        t, support = t[:i].strip(), t[i:].strip()
        m = re.match(r'(\[支援\([^)]+\)\])\s*(天かける王女|私設の応援団|..への..|..の..)?(.*)$', support)
        name = m[2] or ''
        if name and name[2] not in 'のへか設':
            name = ''
        if name.startswith('自分の'):
            name, body = '', support[len(m[1]):].strip()
        else:
            body = m[3].strip()
        support = m[1] + ('〔' + name + '〕' if name else '') + body
    # 深度 0 (不在括號內) 的 [種類] 才是能力開頭
    depth, heads = 0, []
    pairs = {'（': 1, '【': 1, '“': 1, '）': -1, '】': -1, '”': -1}
    j = 0
    while j < len(t):
        if t[j] in pairs:
            depth = max(0, depth + pairs[t[j]])
        elif t[j] == '[' and depth == 0:
            m = HEAD.match(t, j)
            if m:
                k = max(t.rfind(c, 0, j) for c in '。）”') + 1
                if heads:
                    k = max(k, heads[-1][1])
                heads.append((k, m.end(), t[k:j].strip(), m[1], m[2]))
                j = m.end()
                continue
        j += 1
    if t and (not heads or heads[0][0] != 0):
        raise ValueError('無法分段: ' + t)
    lines = []
    for n, (k, end, name, sp, kind) in enumerate(heads):
        body = t[end:heads[n + 1][0] if n + 1 < len(heads) else len(t)].strip()
        lines.append(sp + ('〔' + name + '〕' if name else '') + kind + body)
    if support:
        lines.append(support)
    return '\n'.join(lines)


def crest(t):
    """日文原始資料漏掉 [女神紋] 圖示，依前後文補回 (已和英文資料逐張比對)"""
    t = t.replace('のの', 'の[女神紋]の').replace('がの場合', 'が[女神紋]の場合').replace('手札のを', '手札の[女神紋]を')
    return re.sub(r'(【|】|,|、|\[常\]|から|以外で)の(味方|絆カード|攻撃ユニット|カード)', r'\1[女神紋]の\2', t)


def expand(t):
    for _ in range(2):
        for k, v in MACRO.items():
            t = t.replace(k, v)
    return t.replace('¶', '\n')


def pick(value, table):
    """「飛行獣馬」→ ['飛行', '獣馬']"""
    rest, out = value, []
    for k in table:
        if k in rest:
            out.append(k)
            rest = rest.replace(k, '')
    if rest not in ('', '（なし）'):
        sys.exit('未知的值: ' + value)
    return '|'.join(out)


def series(code):
    s = code.split('-')[0]
    return S_SERIES.get(s) or int(s[1:])


def order(code):
    """新 → 舊用；同一弾內 B → S → P"""
    s, n = code.split('-')
    return (-series(code), 'BSP'.index(s[0]), s, int(re.match(r'\d+', n)[0]), n)


def main(ja_path, en_path):
    fix = lambda s: re.sub(r'_SAMPLE$', '', s.rsplit('.', 1)[0]).replace('%2B', 'plus').replace('plus', '+')
    en = {}
    for c in json.load(open(en_path, encoding='utf-8-sig')):
        for a in c['AlternateArts']:
            en[fix(a['FileName'])] = c
    num = lambda c: re.match(r'[A-Z]+\d+-\d+[a-c]?', c)[0]
    en_num = {}
    for k, c in en.items():
        en_num.setdefault(num(k), c)

    nn = lambda v: '' if v in ('（なし）', '-') else v.replace('Ｘ', 'X')
    cards = {}
    for x in json.load(open(ja_path, encoding='utf-8-sig')):
        code = fix(x['_image'])
        name = re.sub(r'(\S+) \1$', r'\1', x['_name'])
        text = split_skills(x['_skill'])
        cards[code] = [code, x['_title'], name, pick(x['_symbol'], SYMBOLS), nn(x['_cost']), nn(x['_ccost']), nn(x['_class']), nn(x['_job']), nn(x['_sex']), nn(x['_arm']),
                       pick(x['_type'], TYPES), nn(x['_attack']), nn(x['_range']), nn(x['_support']), text, x['_illustrator']]
    for line in open(os.path.join(HERE, 'extra_cards.txt'), encoding='utf-8'):
        code, title, name, cls, job, cost, cc, atk, sup, rng, ill, text = line.rstrip('\n').split('|')
        e = en[code]
        ty = [t for t in e['Type']]
        unknown = [t for t in ty if t not in EN_SEX and t not in EN_ARM and t not in EN_TYPE]
        if unknown:
            sys.exit(f'{code} 未知的屬性 {unknown}')
        cards[code] = [code, title, name, '|'.join(s for s in SYMBOLS if s in [EN_COLOR.get(c) for c in e['Color']]), cost, nn(cc), cls, job, ''.join(EN_SEX[t] for t in ty if t in EN_SEX),
                       ''.join(EN_ARM[t] for t in ty if t in EN_ARM), '|'.join(t for t in TYPES if t in [EN_TYPE.get(z) for z in ty]), atk, nn(rng), sup, expand(text), ill]

    # 只有版本資料的卡，沿用同卡號的內容
    known = {}
    for code, c in cards.items():
        known.setdefault(num(code), c)
    for code in sorted((set(en) - BAD_CODES | set(EXTRA_PRINTINGS)) - set(cards)):
        cards[code] = [code] + known[num(code)][1:]

    # 官方勘誤 (https://fecipher.jp/howto/errata/)；其餘勘誤原始資料已套用
    c = cards['B18-070HN']
    new = c[14].replace('自分のターン開始時、コストを支払うなら、自分のデッキの', '自分のターン開始時、自分のオーブが４つ以下の場合、コストを支払うなら、デッキの')
    assert new != c[14]
    c[14] = new
    for c in cards.values():
        c[14] = crest(c[14]) if series(c[0]) >= 18 else c[14]
        c[14] = c[14].replace('（はこのカードが手札', '（[CP]はこのカードが手札').replace('（は手札にある', '（[CP]は手札にある')

    groups = collections.OrderedDict()
    for c in cards.values():
        groups.setdefault((c[1], c[2], c[3], c[7], c[8], c[9]), []).append(c)

    rows, alts = [], {}
    rank = lambda code: (code[0] == 'P', '+' in code or 'X' in code, series(code), 'BSP'.index(code[0]), code.endswith('ST'), code)
    for g in groups.values():
        g.sort(key=lambda c: rank(c[0]))
        r = list(g[0])
        m = re.search(r'デッキに５枚以上入れてもよい', r[14])
        e = en.get(r[0]) or en_num.get(num(r[0]))
        r += [1 if m else 0, e['Character'].strip() + ', ' + e['Title'].strip()]
        rows.append(r)
        # 0 = hd_450、1 = md_500
        alts[r[0]] = [[c[0], 1 if (re.search(r'(SR|R)\+$|X$', c[0]) and not re.search(r'(HNX|PRX)$', c[0])) or c[0] in MD500 else 0, c[15]] for c in g]
    rows.sort(key=lambda r: order(r[0]))

    codes = {c.split('-')[0] for c in cards}
    sets = sorted(codes, key=lambda s: ('BSP'.index(s[0]), -int(s[1:])))
    label = lambda s: SETS.get(s) or f'プロモーション 第{int(s[1:])}弾'
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    out = f'''/*
	ファイアーエムブレム0（サイファ） card data
	source: https://github.com/raiga020/FECardSercher (日文全文)、https://cipher-compendium.com/ (補 65 種、卡圖)、
	        https://github.com/Decksteria/Decksteria.FECipher (英文卡名)、https://fecipher.jp/howto/errata/ (勘誤)
	built: {datetime.date.today()} ({len(rows)} cards / {len(cards)} printings)
	regenerate: python tools/build_card_info.py <CardList.json> <cardlist.json>
	© Nintendo / INTELLIGENT SYSTEMS
*/

const ID = 0;	// 卡號 (最早的一般版)
const TITLE = 1;	// 称号
const UNIT = 2;	// ユニット名
const SYMBOL = 3;	// シンボル (| 區隔，無色為空)
const COST = 4;	// 出撃コスト
const CC = 5;	// クラスチェンジコスト
const RANK = 6;	// 下級職 / 上級職 ...
const JOB = 7;	// 兵種
const SEX = 8;
const ARM = 9;	// 武器
const TYPE = 10;	// 属性 (| 區隔)
const ATK = 11;	// 戦闘力
const RANGE = 12;	// 射程
const SUP = 13;	// 支援力
const TEXT = 14;	// 每行一個能力；〔〕= スキル名、[] = アイコン
const ILLUST = 15;
const FREE = 16;	// 1 = デッキに５枚以上入れてもよい
const EN = 17;	// 英文卡名「ユニット名, 称号」 (搜尋、匯入用)

const IMG_BASE = "https://cipher-compendium.com/images/cards/";

// [代碼, 商品名] 新 → 舊
const SET_LIST = [
''' + ',\n'.join('\t' + dump([s, label(s)]) for s in sets) + '\n];\n\nconst cardData = [\n' + ',\n'.join(dump(r) for r in rows) + \
        '\n];\n\n// 卡號 → [[版本卡號, 大圖資料夾 (0 = hd_450、1 = md_500), イラスト], ...]\nconst ALT_ART = {\n' + ',\n'.join(dump(k) + ':' + dump(v) for k, v in alts.items()) + '\n};\n'
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(out)
    print(f'{len(rows)} cards / {len(cards)} printings')


if __name__ == '__main__':
    main(*sys.argv[1:3])
