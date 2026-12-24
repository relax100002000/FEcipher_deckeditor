/*
	index.html 與 search/index.html 共用：常數、卡片索引、卡圖、構築規則、Deck Code 解析
	(先載入 card_info.js 再載入本檔)
*/

// 卡圖直接連 Cipher Compendium。改成 false 時全部改用文字卡 (不讀取該站圖片)
const SHOW_CARD_IMG = true;

const DECK_MIN = 50;	// 含主人公；沒有上限
const SAME_NAME_MAX = 4;

const NO_SYMBOL = "なし";
const SYMBOL_LIST = ["光の剣", "聖痕", "白夜", "暗夜", "メダリオン", "神器", "聖戦旗", "女神紋", NO_SYMBOL];
const SYMBOL_HEX = { "光の剣": "#cf3a30", "聖痕": "#2f6fd0", "白夜": "#efeadd", "暗夜": "#2b2b33", "メダリオン": "#2e8b57", "神器": "#7b3fa0", "聖戦旗": "#d9a400", "女神紋": "#8a5a2b", "なし": "#8c8c8c" };
const ARM_LIST = ["剣", "槍", "斧", "弓", "魔法", "杖", "牙", "竜石", "暗器", "拳"];
const TYPE_LIST = ["アーマー", "飛行", "獣馬", "竜", "幻影", "魔物"];
const RANK_LIST = ["下級職", "上級職", "最上級職", "初級職", "中級職", "特級職", "固定職", "特殊職", "オーバークラス"];
const RANGE_LIST = ["1", "1-2", "2", "1-3", "2-3", "3", NO_SYMBOL];
const SUP_LIST = ["0", "10", "20", "30", "50", "X"];
// キーワードスキル的略號 → 正式名稱 (総合ルール 21.2.2)
const SP_SKILL = { "CCS": "クラスチェンジスキル", "LvS": "レベルアップスキル", "BS": "ボンドスキル", "CP": "クレストパワー", "CF": "カルネージフォーム", "DB": "ドラゴンブラッド", "FS": "フォーメーションスキル", "US": "ユニオンスキル", "HS": "ヒーロースキル", "LIS": "レジェンダリーアイテムスキル", "IS": "インクリーズスキル", "AS": "アウェイクニングスキル", "TS": "ツインスキル", "竜脈": "竜脈" };

var cardById = {};		// 卡號 → cardData 列
var cardByName = {};	// 正規化卡名 → [列]
var artToId = {};		// 版本卡號 → 卡號
var artByUpper = {};	// 大寫版本卡號 → 版本卡號
var unitCards = {};		// ユニット名 → [列]
var setByCode = {};
const ART = 18;	// 牌組列才有：所選版本的卡號

(function() {
	var put = function(k, c) { if(k) (cardByName[k] = cardByName[k] || []).push(c); };
	SET_LIST.forEach(function(x) { setByCode[x[0]] = x; });
	cardData.forEach(function(c) {
		cardById[c[ID]] = c;
		put(nameKey(fullName(c)), c);
		put(nameKey(c[EN]), c);
		(unitCards[c[UNIT]] = unitCards[c[UNIT]] || []).push(c);
		ALT_ART[c[ID]].forEach(function(v) { artToId[v[0]] = c[ID]; artByUpper[v[0].toUpperCase()] = v[0]; });
	});
})();

function escapeHtml(s)
{
	return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// 全形／半形、大小寫、空白統一 (搜尋與卡名比對用)
function nameKey(s) { return String(s).normalize("NFKC").toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, "\"").replace(/\s+/g, " ").trim(); }
// カード名 = 称号 + ユニット名 (総合ルール 4.14)
function fullName(c) { return c[TITLE] + " " + c[UNIT]; }
function symbolList(c) { return c[SYMBOL] ? c[SYMBOL].split("|") : [NO_SYMBOL]; }
function typeList(c) { return c[TYPE] ? c[TYPE].split("|") : []; }
function canLead(c) { return c[COST] === "1"; }
function setOf(no) { return no.slice(0, no.indexOf("-")); }
function setLabel(code) { var s = setByCode[code]; return s ? "[" + code + "] " + s[1] : code; }
// 能力行：{sp: 特殊スキル, name, kind, body}
function skillLines(c) { return c[TEXT] ? c[TEXT].split("\n") : []; }
function specialSkills(c)
{
	var out = [];
	skillLines(c).forEach(function(l) {
		((l.match(/^(?:\[[^\]]+\])+/) || [""])[0].match(/\[[^\]]+\]/g) || []).concat(/^\[支援[^〕]*〕\[IS\]/.test(l) ? ["[IS]"] : []).forEach(function(t) {
			t = t.slice(1, -1).replace(/^LvS.*$/, "LvS");
			if(SP_SKILL[t] && out.indexOf(t) == -1) out.push(t);
		});
	});
	return out;
}
// 支援スキル：{kind: 攻/防/攻防, name}；沒有則為 null
function supportSkill(c)
{
	var l = skillLines(c).filter(function(x) { return x.indexOf("[支援(") == 0; })[0];
	if(!l) return null;
	var m = l.match(/^\[支援\((.+?)\)\](?:〔([^〕]+)〕)?/);
	return { kind: m[1], name: m[2] || "" };
}

/* ========================================================= */
/*  Card image (text placeholder when the image cannot load)  */
/* ========================================================= */

var placeholderCache = {};
var failedSrc = {};
var srcCard = {};	// 圖片網址 → 卡 (讀取失敗時做文字卡用)

function deckCardId(row) { return row[ART] || row[ID]; }

function artRow(card)
{
	var pid = deckCardId(card), v = ALT_ART[card[ID]];
	for(var i = 0; i < v.length; i++) if(v[i][0] == pid) return v[i];
	return v[0];
}

// size: s = 150px、m = 300px、l = 450px。部分版本 (+ 等) 中、大圖只有 500px 一種
function artUrl(art, size)
{
	var f = art[0].replace(/\+/g, "plus");
	if(size == "s") return IMG_BASE + "lw_150/" + f + "_SAMPLE.webp";
	if(art[1]) return IMG_BASE + "md_500/" + f + "_SAMPLE.webp";
	return IMG_BASE + (size == "m" ? "hd_300/" : "hd_450/") + f + ".webp";
}

function artSrc(card, art, size)
{
	if(!SHOW_CARD_IMG) return makePlaceholder(card);
	var src = artUrl(art, size || "s");
	srcCard[src] = card;
	return failedSrc[src] ? makePlaceholder(card) : src;
}

function cardImgSrc(card, size) { return card ? artSrc(card, artRow(card), size) : "img/empty.jpg"; }

document.addEventListener('error', function(e) {
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var src = img.getAttribute('src') || "";
	if(src.indexOf(IMG_BASE) != 0) return;
	failedSrc[src] = true;
	if(srcCard[src]) img.setAttribute('src', makePlaceholder(srcCard[src]));
}, true);

function makePlaceholder(card)
{
	if(placeholderCache[card[ID]]) return placeholderCache[card[ID]];
	var sy = symbolList(card), dark = sy[0] == "白夜" ? "#222" : "#fff";
	var t = function(y, fs, fill, s) { return "<text x='230' y='" + y + "' font-size='" + fs + "' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='" + fill + "'>" + escapeHtml(s) + "</text>"; };
	var name = (card[TITLE].match(/.{1,11}/g) || []);
	var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='459' height='641' viewBox='0 0 459 641'>" +
		"<rect width='459' height='641' rx='22' fill='#111'/>" +
		"<rect x='14' y='14' width='431' height='613' rx='16' fill='" + SYMBOL_HEX[sy[0]] + "'/>" +
		"<rect x='30' y='100' width='399' height='340' rx='12' fill='#fff' opacity='0.92'/>" +
		t(70, 34, dark, card[ID]);
	name.forEach(function(l, i) { svg += t(180 + i * 40, 32, "#555", l); });
	svg += t(350, card[UNIT].length > 8 ? 34 : 50, "#222", card[UNIT]) +
		t(500, 30, dark, "コスト " + card[COST] + (card[CC] !== "" ? "(" + card[CC] + ")" : "") + "　" + sy.join("・")) +
		t(545, 28, dark, card[JOB]) + t(598, 38, dark, "戦" + card[ATK] + "　支" + card[SUP]) + "</svg>";
	return placeholderCache[card[ID]] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* ========================================================= */
/*  構築規則 (総合ルール Ver.1.35 12.1.1、12.2.1.1)             */
/* ========================================================= */

function maxCopies(c) { return c[FREE] ? Infinity : SAME_NAME_MAX; }
function countByName(c, arr) { var n = fullName(c); return arr.filter(function(x) { return fullName(x) == n; }).length; }
function countByUnit(c, arr) { return arr.filter(function(x) { return x[UNIT] == c[UNIT]; }).length; }

// 加不進去的理由；可以加回傳 ""。同名張數把主人公也算進去
function limitReason(c, zone, leaders, main)
{
	if(zone == "leader")
	{
		if(!canLead(c)) return "主人公只能選出撃コスト 1 的卡";
		if(leaders.length) return "已有主人公，請先移出再放入另一張";
	}
	if(countByName(c, leaders.concat(main)) >= maxCopies(c)) return "同名卡（称号＋ユニット名）最多 " + SAME_NAME_MAX + " 張";
	return "";
}

function ranked(cards, fn)
{
	var n = {}, order = [];
	cards.forEach(function(c) { var v = fn(c); if(!n[v]) { n[v] = 0; order.push(v); } n[v]++; });
	return order.sort(function(a, b) { return n[b] - n[a]; });
}

function deckWarnings(leaders, main)
{
	var w = [], all = leaders.concat(main);
	if(!all.length) return w;
	if(!leaders.length) w.push("還沒選主人公（出撃コスト 1 的卡）");
	if(all.length < DECK_MIN) w.push("還差 " + (DECK_MIN - all.length) + " 張（含主人公 " + DECK_MIN + " 張以上）");
	ranked(all, fullName).forEach(function(n) {
		var c = all.filter(function(x) { return fullName(x) == n; })[0];
		if(countByName(c, all) > maxCopies(c)) w.push("『" + n + "』超過 " + SAME_NAME_MAX + " 張");
	});
	return w;
}

// 牌組已有的シンボル；「只顯示牌組シンボル的卡」用。無色卡一律可用
function deckSymbols(cards)
{
	var s = [];
	cards.forEach(function(c) { symbolList(c).forEach(function(k) { if(k != NO_SYMBOL && s.indexOf(k) == -1) s.push(k); }); });
	return s;
}
function fitsSymbols(c, syms) { return !syms.length || !c[SYMBOL] || symbolList(c).some(function(k) { return syms.indexOf(k) != -1; }); }

// 平均支援力 (X 不計)
function avgSupport(cards)
{
	var v = cards.map(function(c) { return parseInt(c[SUP], 10); }).filter(function(n) { return !isNaN(n); });
	return v.length ? (v.reduce(function(a, b) { return a + b; }, 0) / v.length).toFixed(1) : "-";
}

/* ========================================================= */
/*  Sort helpers                                              */
/* ========================================================= */

function numOf(c, col) { var n = parseInt(c[col], 10); return isNaN(n) ? -1 : n; }
function symbolIdx(c) { return SYMBOL_LIST.indexOf(symbolList(c)[0]); }
function cmpText(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
function cmpDeck(a, b)
{
	return numOf(a, COST) - numOf(b, COST) || symbolIdx(a) - symbolIdx(b) || cmpText(a[UNIT], b[UNIT]) || cmpText(a[ID], b[ID]) || cmpText(deckCardId(a), deckCardId(b));
}

/* ========================================================= */
/*  スキル文字                                                 */
/* ========================================================= */

const KIND_HEX = { "起": "#c62828", "自": "#1565c0", "常": "#2e7d32", "特": "#6a1b9a", "絆": "#ad7a00" };

function iconHtml(k)
{
	if(SYMBOL_HEX[k]) return "<i class='tk" + (k == "白夜" ? " tk-w" : "") + "' style='background:" + SYMBOL_HEX[k] + "'>" + k + "</i>";
	var label = k, bg = "#5a6472", title = "", sp = k.replace(/^LvS.*$/, "LvS");
	if(KIND_HEX[k]) bg = KIND_HEX[k];
	else if(SP_SKILL[sp]) { bg = "#c05a00"; title = SP_SKILL[sp]; }
	else if(k == "行動済にする") { label = "行動済"; bg = "#37474f"; title = "このユニットを行動済みにする"; }
	else if(k.indexOf("絆裏返") == 0) { bg = "#37474f"; title = "絆カードを" + k.slice(3) + "枚裏向きにする"; }
	else if(k == "1ターンに1回") bg = "#37474f";
	else if(k.indexOf("支援") == 0) { bg = "#00796b"; }
	return "<i class='tk' style='background:" + bg + "'" + (title ? " title='" + title + "'" : "") + ">" + escapeHtml(label) + "</i>";
}

function formatText(t)
{
	return t.split("\n").map(function(line) {
		return "<div class='skill'>" + escapeHtml(line).replace(/〔([^〕]+)〕/, "<b class='skname'>$1</b>").replace(/\[([^\]]+)\]/g, function(m, k) { return iconHtml(k); }) + "</div>";
	}).join("");
}

/* ========================================================= */
/*  Deck Code                                                 */
/* ========================================================= */

/* 支援兩種格式:
 *   leader,B01-003HN / main,B01-001SR,B01-001SR,...      (本站 Deck Code；leader = 主人公)
 *   主人公: / デッキ: / 4 称号 ユニット名 (或 4 B01-001SR、4 Marth, Savior of His Realm)   (文字牌表) */
function parseCode(text)
{
	var r = { leader: [], main: [], unknown: [] }, section = "main";
	var put = function(c, n) {
		for(; n > 0; n--) r[section == "leader" && !r.leader.length && canLead(c) ? "leader" : "main"].push(c);
	};
	String(text || "").replace(/\r/g, "").split("\n").forEach(function(line) {
		line = line.trim();
		if(!line) return;
		var m = line.match(/^(leader|main character|主人公|main deck|main|deck|デッキ)\s*(?:[,:：]|$)/i);
		if(m)
		{
			section = /^(leader|main character|主人公)$/i.test(m[1]) ? "leader" : "main";
			line = line.slice(m[0].length).trim();
			if(!line) return;
		}
		var single = cardFromName(line);
		if(single) { put(single, 1); return; }
		m = line.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
		if(m)
		{
			var c = cardFromCode(m[2].trim()) || cardFromName(m[2]);
			if(c) put(c, Math.min(+m[1], 99)); else r.unknown.push(m[2]);
			return;
		}
		line.split(",").forEach(function(p) {
			p = p.trim();
			if(!p) return;
			var c2 = cardFromCode(p);
			if(c2) put(c2, 1); else r.unknown.push(p);
		});
	});
	return r;
}

function cardFromName(name) { return (cardByName[nameKey(name).replace(/\+$/, "")] || [])[0] || null; }

function withArt(card, key)
{
	if(!card || !key || artToId[key] != card[ID]) return card;
	var c = cardById[card[ID]];
	if(key == c[ID]) return c;
	c = c.slice();
	c[ART] = key;
	return c;
}

// Deck Code 的 1 項 (版本卡號) → 牌組列；只有編號沒有稀有度 (B01-001) 也可以
function cardFromCode(code)
{
	var u = String(code).toUpperCase(), k = artByUpper[u];
	if(!k && /^[BSP]\d+-\d+[A-C]?$/.test(u))
	{
		var c = cardData.filter(function(x) { return x[ID].toUpperCase().match(/^[BSP]\d+-\d+[A-C]?/)[0] == u; })[0];
		k = c && c[ID];
	}
	return k ? withArt(cardById[artToId[k]], k) : null;
}
