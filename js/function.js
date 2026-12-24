/*
	ファイアーエムブレム0（サイファ） Deck Builder
	based on WIXOSS_deckeditor / SVE_deckeditor

	規則依據：総合ルール Ver.1.35 (2020/10/26)
*/

const PAGE_SIZE = 10;

const DECK_LIST_KEY = "FEZDeckNameList";
const DECK_KEY_PREFIX = "FEZ_deck_";
const COMMENT_SUFFIX = "_FEZcomment";
const DARK_KEY = "fez_dark_mode";

var rdeckArr = [];
var page = 0;

var leaderArr = [];	// 主人公 (0～1 張)
var mainArr = [];	// 主人公以外的牌組

var deckNamelist = [];

var costobj = null, symbolobj = null, supobj = null;

/* ========================================================= */
/*  Init                                                      */
/* ========================================================= */

// function.js is loaded before jQuery, so wait for DOMContentLoaded instead of $(document).ready
window.addEventListener('DOMContentLoaded', function() {
	buildFilterControls();
	$("#leaderZone").html(slotImg("leader", 0, 147, 205));
	buildResultSlots();
	buildCharts();
	showInfotable(null);

	document.getElementById('fileinput').addEventListener('change', readSingleFile, false);
	document.getElementById('commentFileinput').addEventListener('change', readSingleCommentFile, false);

	$("#textsearch").keydown(function(event) {
		if(event.keyCode == 13) search();
	});
	$(".filter-select, #onlyUsable, #onlyLead").change(search);

	onloaddeck();
	showAlldeck();
	search();
	updateDarkModeButton();
	applyDarkModeImages();
});

function hideInfo()
{
	$('#cardinformation').css('visibility', 'hidden');
}

function fillSelect(sel, all, list, labelFn)
{
	var str = "<option value=\"0\">" + all + "</option>";
	for(var i = 0; i < list.length; i++) str += "<option value=\"" + escapeHtml(list[i]) + "\">" + escapeHtml(labelFn ? labelFn(list[i]) : list[i]) + "</option>";
	$(sel).html(str);
}

function buildFilterControls()
{
	var chk = function(id, cls, label, on, color) {
		return "<input type='checkbox' id='" + id + "' class='" + cls + "'" + (on ? " checked" : "") + "><span onclick='clickSpan(this)'>" +
			(color ? "<i class='color-chip' style='background:" + color + "'></i>" : "") + label + " </span>&ensp;";
	};
	$("#symbolBox").html(SYMBOL_LIST.map(function(k, i) { return chk("k_" + i, "symbol-check", k, true, SYMBOL_HEX[k]); }).join(""));
	$("#costBox").html([0, 1, 2, 3, 4, 5, 6].map(function(n) { return chk("cost_" + n, "cost-check", n == 6 ? "6+" : n, true); }).join(""));

	var jobs = {}, sups = {};
	cardData.forEach(function(c) {
		jobs[c[JOB]] = (jobs[c[JOB]] || 0) + 1;
		var s = supportSkill(c);
		if(s && s.name) sups[s.name] = (sups[s.name] || 0) + 1;
	});
	var byCount = function(o) { return Object.keys(o).sort(function(a, b) { return o[b] - o[a]; }); };
	fillSelect("#selectArm", "--全部武器--", ARM_LIST.concat([NO_SYMBOL]), function(x) { return x == NO_SYMBOL ? "武器なし" : x; });
	fillSelect("#selectType", "--全部属性--", TYPE_LIST.concat([NO_SYMBOL]), function(x) { return x == NO_SYMBOL ? "属性なし" : x; });
	fillSelect("#selectSex", "--性別--", ["男", "女"]);
	fillSelect("#selectRange", "--射程--", RANGE_LIST, function(x) { return x == NO_SYMBOL ? "射程なし" : "射程 " + x; });
	fillSelect("#selectSup", "--支援力--", SUP_LIST, function(x) { return "支援力 " + x; });
	fillSelect("#selectRank", "--全部階級--", RANK_LIST);
	fillSelect("#selectJob", "--全部兵種--", byCount(jobs));
	fillSelect("#selectSkill", "--キーワードスキル--", Object.keys(SP_SKILL), function(x) { return SP_SKILL[x] == x ? x : x + "（" + SP_SKILL[x] + "）"; });
	fillSelect("#selectSupport", "--支援スキル--", ["*", "-", "@攻", "@防"].concat(byCount(sups)), function(x) { return { "*": "有支援スキル", "-": "沒有支援スキル", "@攻": "攻撃型", "@防": "防御型" }[x] || x; });
	fillSelect("#selectProduct", "--全部商品--", SET_LIST.map(function(x) { return x[0]; }), setLabel);
}

/* ========================================================= */
/*  Slots                                                     */
/* ========================================================= */

function slotImg(zone, idx, w, h)
{
	return "<img id=\"" + zone + "_" + idx + "\" class=\"deck-slot\" width=\"" + w + "px\" height=\"" + h + "px\" src=\"img/empty.jpg\" alt=\"\"" +
		" onmouseover=\"onmouseShow(this, 'deck');\"" +
		" onclick=\"delDeck('" + zone + "', " + idx + ");\"" +
		" oncontextmenu=\"addCopy('" + zone + "', this); return false;\">";
}

// 沒有張數上限：至少 50 格，超過就 10 張 10 張往下加
function buildMainSlots()
{
	var n = Math.max(DECK_MIN, Math.ceil((mainArr.length + 1) / 10) * 10), str = "";
	if($("#mainZone img").length == n) return;
	for(var i = 0; i < n; i++)
	{
		str += slotImg("main", i, 86, 120);
		if(i % 10 == 9 && i != n - 1) str += "<br>";
	}
	$("#mainZone").html(str);
}

function buildResultSlots()
{
	var i, s0 = "", s1 = "";
	for(i = 0; i < PAGE_SIZE; i++)
	{
		var tag = "<img id=\"rdeck_" + i + "\" class=\"deck-slot\" onmouseover=\"onmouseShow(this, 'search');\" onclick=\"addDeck(this)\" oncontextmenu=\"addDeck(this); return false;\" alt=\"\" height=\"172px\" width=\"123px\" src=\"img/empty.jpg\"> ";
		if(i < PAGE_SIZE / 2) s0 += tag; else s1 += tag;
	}
	$("#resultRow0").html(s0);
	$("#resultRow1").html(s1);
}

/* ========================================================= */
/*  Search                                                    */
/* ========================================================= */

var hayCache = {};
function haystack(c)
{
	if(hayCache[c[ID]]) return hayCache[c[ID]];
	return hayCache[c[ID]] = nameKey([fullName(c), c[EN], symbolList(c).join(" "), c[RANK], c[JOB], c[ARM], c[TYPE], c[TEXT].replace(/[\[\]〔〕]/g, " ").replace(/\n/g, " "),
		ALT_ART[c[ID]].map(function(a) { return a[0] + " " + a[2]; }).join(" ")].join(" "));
}

function checkedOf(cls, list)
{
	return $(cls).toArray().filter(function(x) { return x.checked; }).map(function(x) { return list ? list[+x.id.split("_")[1]] : x.id.split("_")[1]; });
}

function supportMatch(c, v)
{
	var s = supportSkill(c);
	if(v == "-") return !s;
	if(!s) return false;
	return v == "*" || (v.charAt(0) == "@" ? s.kind.indexOf(v.charAt(1)) != -1 : s.name == v);
}

function search(keepPage)
{
	// "..." 內的空白視為同一個關鍵字；開頭 - 為排除
	var keywords = (nameKey($("#textsearch").val()).match(/-?"[^"]+"|[^\s"]+/g) || []).map(function(k) {
		var not = k.length > 1 && k.charAt(0) == "-";
		return { not: not, k: (not ? k.slice(1) : k).replace(/"/g, "") };
	});
	var val = {};
	$(".filter-select").each(function() { val[this.id] = $(this).val(); });
	var symbols = checkedOf(".symbol-check", SYMBOL_LIST), costs = checkedOf(".cost-check");
	var syms = $("#onlyUsable").prop("checked") ? deckSymbols(leaderArr.concat(mainArr)) : [];
	var onlyLead = $("#onlyLead").prop("checked");
	var is = function(sel, v) { return val[sel] == "0" || val[sel] == (v === "" ? NO_SYMBOL : v); };

	rdeckArr = cardData.filter(function(c) {
		if(!symbolList(c).some(function(k) { return symbols.indexOf(k) != -1; })) return false;
		if(numOf(c, COST) >= 0 && costs.indexOf(String(Math.min(numOf(c, COST), 6))) == -1) return false;
		if(onlyLead && !canLead(c)) return false;
		if(!fitsSymbols(c, syms)) return false;
		if(!is("selectArm", c[ARM]) || !is("selectSex", c[SEX]) || !is("selectRange", c[RANGE]) || !is("selectSup", c[SUP]) || !is("selectRank", c[RANK]) || !is("selectJob", c[JOB])) return false;
		if(val.selectType != "0" && (val.selectType == NO_SYMBOL ? c[TYPE] : typeList(c).indexOf(val.selectType) == -1)) return false;
		if(val.selectSkill != "0" && specialSkills(c).indexOf(val.selectSkill) == -1) return false;
		if(val.selectSupport != "0" && !supportMatch(c, val.selectSupport)) return false;
		if(val.selectProduct != "0" && !ALT_ART[c[ID]].some(function(a) { return setOf(a[0]) == val.selectProduct; })) return false;
		if(!keywords.length) return true;
		var hay = haystack(c);
		return keywords.every(function(k) { return (hay.indexOf(k.k) != -1) != k.not; });
	});

	// cardData 為新→舊；Array.sort 為穩定排序，同值時維持原順序
	var sorters = {
		"cost": function(a, b) { return numOf(a, COST) - numOf(b, COST) || symbolIdx(a) - symbolIdx(b); },
		"unit": function(a, b) { return cmpText(a[UNIT], b[UNIT]) || numOf(a, COST) - numOf(b, COST); },
		"symbol": function(a, b) { return symbolIdx(a) - symbolIdx(b) || numOf(a, COST) - numOf(b, COST); },
		"atk": function(a, b) { return numOf(b, ATK) - numOf(a, ATK); },
		"sup": function(a, b) { return numOf(b, SUP) - numOf(a, SUP); }
	};
	var sort = $("#selectSort").val();
	if(sort == "old") rdeckArr.reverse();
	else if(sorters[sort]) rdeckArr.sort(sorters[sort]);

	if(keepPage !== true) page = 0;
	page = Math.min(page, Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1));
	showrdeck();
}

// 列出同一個ユニット的所有卡 (同名才能疊放レベルアップ／クラスチェンジ)
function searchUnit(id)
{
	var u = cardById[id][UNIT];
	uncheckall();
	checkall();
	$("#onlyUsable, #onlyLead").prop("checked", false);
	$("#selectSort").val("cost");
	$("#textsearch").val("\"" + u + "\"");
	search();
	rdeckArr = rdeckArr.filter(function(c) { return c[UNIT] == u; });
	page = 0;
	showrdeck();
}

function checkall()
{
	$("#filterBox input[type=checkbox]").not("#onlyUsable, #onlyLead").prop("checked", true);
}

function uncheckall()
{
	$("#filterBox input[type=checkbox]").prop("checked", false);
	$("#textsearch").val("");
	$(".filter-select").each(function() { this.selectedIndex = 0; });
}

function clickSpan(x)
{
	var cb = $(x).prev("input");
	cb.prop("checked", cb.attr("type") == "radio" ? true : !cb.prop("checked")).change();
}

function showrdeck()
{
	for(var i = 0; i < PAGE_SIZE; i++)
	{
		var c = rdeckArr[page * PAGE_SIZE + i];
		$("#rdeck_" + i).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "");
	}
	applyDarkModeImages();
	$("#totalCard").html(rdeckArr.length);
	$("#pageInput").val(rdeckArr.length ? page + 1 : 0);
	$("#pageMax").text(Math.ceil(rdeckArr.length / PAGE_SIZE));
}

function changePage(x)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	if(x == "back") page = (page > 0) ? page - 1 : maxPage;
	else page = (page < maxPage) ? page + 1 : 0;
	showrdeck();
}

function gotoPage(v)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	page = Math.max(0, Math.min(maxPage, (parseInt(v, 10) || 1) - 1));
	showrdeck();
}

/* ========================================================= */
/*  Add / Delete                                              */
/* ========================================================= */

var toastTimer = null;
function toast(msg)
{
	var el = document.getElementById("fezToast");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "fezToast";
		el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(40,40,40,0.92);color:#fff;padding:8px 16px;border-radius:8px;z-index:10001;font-size:14px;pointer-events:none;transition:opacity .2s;max-width:80vw;";
		document.body.appendChild(el);
	}
	el.textContent = msg;
	el.style.opacity = "1";
	clearTimeout(toastTimer);
	toastTimer = setTimeout(function(){ el.style.opacity = "0"; }, 2600);
}

function addTarget() { return $("input[name=addto]:checked").val() || "main"; }

function addDeck(x)
{
	var c = cardById[x.alt];
	if(!c || !addRow(withArt(c, pendingArtKey), addTarget())) return;
	// 主人公放好後切回デッキ，避免下一張又送往主人公
	if(addTarget() == "leader") { $("#addMain").prop("checked", true); toast("主人公：" + fullName(c)); }
}

function addCopy(zone, x)
{
	var row = zoneArr(zone)[+x.id.split("_")[1]];
	if(row) addRow(row, "main");
}

function addRow(row, zone)
{
	var why = limitReason(row, zone, leaderArr, mainArr);
	if(why) { toast(why); return false; }
	zoneArr(zone).push(row);
	mainArr.sort(cmpDeck);
	deckChanged();
	return true;
}

// 預覽裡的「設為主人公」：預覽來自牌組時把那一張移過去，否則另外加入一張
function setLeader()
{
	var c = null, fromDeck = bigPicSource == "deck" && bigPicZone == "main";
	if(fromDeck) c = mainArr[bigPicIdx];
	else c = cardById[$("#big_pic").attr("alt")];
	if(!c) return;
	if(!fromDeck) { if(addRow(c, "leader")) toast("主人公：" + fullName(c)); return; }
	if(leaderArr.length) { toast(limitReason(c, "leader", leaderArr, [])); return; }
	leaderArr.push(mainArr.splice(bigPicIdx, 1)[0]);
	bigPicZone = ""; bigPicIdx = -1; bigPicSource = "";
	deckChanged();
	toast("主人公：" + fullName(c));
}

function delDeck(zone, idx)
{
	var arr = zoneArr(zone);
	if(idx >= arr.length) return;
	// ALT＋點牌組的卡：替換這一張的卡圖（不刪除）
	if(window.event && window.event.altKey)
	{
		openArtPicker(cardById[arr[idx][ID]], {zone: zone, index: idx});
		return;
	}
	arr.splice(idx, 1);
	deckChanged();

	// keep preview in sync with what is now under the cursor
	var img = document.getElementById(zone + "_" + idx);
	if(img) onmouseShow(img, 'deck');
}

function deckChanged()
{
	showAlldeck();
	if($("#onlyUsable").prop("checked")) search(true);
}

function cleardeck()
{
	if(!confirm("It will clear current deck. Are you sure?")) return;
	dataInit();
}

function dataInit()
{
	leaderArr = [];
	mainArr = [];
	deckChanged();
}

/* ========================================================= */
/*  Render deck                                               */
/* ========================================================= */

function renderZone(zone)
{
	var arr = zoneArr(zone), slots = document.querySelectorAll("#" + zone + "Zone img"), lead = leaderArr[0];
	for(var i = 0; i < slots.length; i++)
	{
		var c = arr[i];
		$(slots[i]).attr("src", cardImgSrc(c, zone == "leader" ? "m" : "s")).attr("alt", c ? c[ID] : "")
			.toggleClass("same-unit", zone == "main" && !!c && !!lead && c[UNIT] == lead[UNIT]);
	}
}

function showAlldeck()
{
	var all = leaderArr.concat(mainArr), lead = leaderArr[0];
	buildMainSlots();
	renderZone("leader");
	renderZone("main");

	$("#mainCount").text("含主人公 " + all.length + " / " + DECK_MIN + " 以上").toggleClass("ok", !!lead && all.length >= DECK_MIN);
	$("#mainDetail").text(all.length ? "平均支援力 " + avgSupport(all) + "　出撃コスト 1：" + all.filter(canLead).length + " 張" : "");

	$("#leaderInfo").html(lead ? "<span class='sub-note'>" + escapeHtml(lead[TITLE]) + "</span><br><b>" + escapeHtml(lead[UNIT]) + "</b><br>" + symbolChips(lead) +
		"<br>戦闘力 " + lead[ATK] + "　支援力 " + lead[SUP] + "<br><br>同名單位（含主人公）<b>" + countByUnit(lead, all) + "</b> 張" : "「加入到」選主人公後點搜尋結果，或在卡片預覽按「設為主人公」");

	$("#deckWarn").html(deckWarnings(leaderArr, mainArr).map(function(s) { return "⚠ " + escapeHtml(s); }).join("<br>"));

	applyDarkModeImages();
	updatechart();
}

function symbolChips(c)
{
	return symbolList(c).map(function(k) { return chip(SYMBOL_HEX[k], k); }).join("　");
}

/* ========================================================= */
/*  Charts                                                    */
/* ========================================================= */

function getLegendColor()
{
	return document.body.classList.contains('dark-mode') ? '#e6e6e6' : 'rgb(0, 0, 0)';
}

function makeDoughnut(id, labels, colors)
{
	if(typeof Chart === 'undefined') return null;	// 離線時圖表省略
	return new Chart(document.getElementById(id), {
		type: 'doughnut',
		data: {
			labels: labels,
			datasets: [{ data: labels.map(function(){ return 0; }), backgroundColor: colors, hoverOffset: 4 }]
		},
		options: {
			plugins: {
				legend: { display: true, labels: { color: getLegendColor(), font: { size: 11 }, boxWidth: 12 } }
			}
		}
	});
}

var chartBase = {};
const SUP_HEX = ["#cfd8dc", "#ffe0b2", "#ffb74d", "#f57c00", "#bf360c", "#7e57c2"];

function buildCharts()
{
	costobj = makeDoughnut('costChart', ['0', '1', '2', '3', '4', '5', '6+', 'X'],
		['#eaf4fb', '#d6eaf8', '#aed6f1', '#85c1e9', '#5dade2', '#2e86c1', '#1b4f72', '#999999']);
	symbolobj = makeDoughnut('symbolChart', SYMBOL_LIST, SYMBOL_LIST.map(function(t) { return SYMBOL_HEX[t]; }));
	supobj = makeDoughnut('supChart', SUP_LIST.map(function(s) { return "支援" + s; }), SUP_HEX);
}

// 圖例標示張數；0 張的項目不列
function setChart(obj, labels, colors, data)
{
	var idx = data.map(function(n, i) { return i; }).filter(function(i) { return data[i]; });
	obj.data.labels = idx.map(function(i) { return labels[i] + " (" + data[i] + ")"; });
	obj.data.datasets[0].data = idx.map(function(i) { return data[i]; });
	obj.data.datasets[0].backgroundColor = idx.map(function(i) { return colors[i]; });
	obj.update();
}

function updatechart()
{
	if(!costobj) return;
	if(!chartBase.cost) [["cost", costobj], ["symbol", symbolobj], ["sup", supobj]].forEach(function(x) { chartBase[x[0]] = [x[1].data.labels.slice(), x[1].data.datasets[0].backgroundColor.slice()]; });
	var cost = [0, 0, 0, 0, 0, 0, 0, 0], symbol = SYMBOL_LIST.map(function() { return 0; }), sup = SUP_LIST.map(function() { return 0; });
	leaderArr.concat(mainArr).forEach(function(c) {
		cost[numOf(c, COST) < 0 ? 7 : Math.min(numOf(c, COST), 6)]++;
		symbolList(c).forEach(function(k) { symbol[SYMBOL_LIST.indexOf(k)]++; });
		sup[SUP_LIST.indexOf(c[SUP])]++;
	});
	setChart(costobj, chartBase.cost[0], chartBase.cost[1], cost);
	setChart(symbolobj, chartBase.symbol[0], chartBase.symbol[1], symbol);
	setChart(supobj, chartBase.sup[0], chartBase.sup[1], sup);
}

function updateChartsTheme()
{
	var color = getLegendColor();
	[costobj, symbolobj, supobj].forEach(function(obj) {
		if(obj) { obj.options.plugins.legend.labels.color = color; obj.update(); }
	});
}

/* ========================================================= */
/*  Card preview                                              */
/* ========================================================= */

var bigPicLocked = false;
(function setupBigPicAltLock(){
	function setLocked(v) {
		if(v === bigPicLocked) return;
		bigPicLocked = v;
		window.bigPicLocked = v;
		document.body.classList.toggle('bigpic-locked', v);
	}
	function sync(e) { setLocked(!!e.altKey); }
	window.addEventListener('keydown', function(e) {
		if((e.key === 'Alt' || e.keyCode === 18) && !e.ctrlKey && !e.shiftKey && !e.metaKey) e.preventDefault();
		sync(e);
	}, true);
	window.addEventListener('keyup', sync, true);
	window.addEventListener('mousemove', sync, true);
	window.addEventListener('mouseover', sync, true);
	window.addEventListener('mousedown', sync, true);
	window.addEventListener('blur', function() { setLocked(false); });
})();

function onmouseShow(x, source)
{
	if(bigPicLocked) return;
	// 空白欄位：不影響目前預覽
	if(!x.alt) return;

	if(source == 'search') $('#cardinformation').css('margin', '150px 0px 0px 40px');
	else $('#cardinformation').css('margin', '150px 0px 0px 960px');

	var c = cardById[x.alt];
	// 記住預覽來源；牌組的卡顯示該張的卡圖與資料
	bigPicSource = source; bigPicZone = ""; bigPicIdx = -1;
	var m = source == 'deck' ? x.id.match(/^(leader|main)_(\d+)$/) : null;
	if(m && zoneArr(m[1])[+m[2]])
	{
		bigPicZone = m[1]; bigPicIdx = +m[2];
		c = zoneArr(m[1])[+m[2]];
	}

	$("#cardinformation").css("visibility", "visible");
	$("#big_pic").attr("src", cardImgSrc(c, "l")).attr("alt", c[ID]);
	showInfotable(c);
}

function infoRow(label, value)
{
	return "<tr><td class='label'>" + label + "</td><td>" + value + "</td></tr>";
}

function chip(color, text)
{
	return "<i class='color-chip' style='background:" + color + "'></i>" + escapeHtml(text);
}

function showInfotable(c)
{
	if(!c)
	{
		$("#infoTable").html(infoRow("卡號", "") + infoRow("卡名", "") + infoRow("シンボル", ""));
		return;
	}
	var arts = ALT_ART[c[ID]], str = "", art = artRow(c);
	str += infoRow("卡號", escapeHtml(art[0]) + (arts.length > 1 ? "　<span class='sub-note'>（點卡圖：共 " + arts.length + " 個版本）</span>" : ""));
	str += infoRow("卡名", "<span class='sub-note'>" + escapeHtml(c[TITLE]) + "</span><br><b>" + escapeHtml(c[UNIT]) + "</b>");
	str += infoRow("シンボル", symbolChips(c));
	str += infoRow("出撃コスト", c[COST] + (c[CC] !== "" ? "　（クラスチェンジ " + c[CC] + "）" : "") + (canLead(c) ? "　<button class='small-btn' onclick='setLeader();'>設為主人公</button>" : ""));
	str += infoRow("兵種", escapeHtml([c[RANK], c[JOB]].filter(function(x) { return x; }).join("・")));
	str += infoRow("性別/武器/属性", escapeHtml([c[SEX] || "-", c[ARM] || "-", typeList(c).join("・") || "-"].join(" / ")));
	str += infoRow("戦闘力/支援力", escapeHtml(c[ATK] + " / " + c[SUP]) + "　射程 " + (c[RANGE] || "-"));
	if(c[FREE]) str += infoRow("<b style='color:#2e7d32;'>張數</b>", "同名卡可放 5 張以上");
	if(unitCards[c[UNIT]].length > 1) str += infoRow("同名單位", unitCards[c[UNIT]].length + " 種　<button class='small-btn' onclick=\"searchUnit('" + c[ID] + "')\">列出</button>");
	if(c[TEXT]) str += "<tr><td colspan='2'>" + formatText(c[TEXT]) + "</td></tr>";
	str += "<tr><td colspan='2' class='sub-note'>Illust. " + escapeHtml(art[2]) + "　/　" + escapeHtml(c[EN]) + "</td></tr>";

	var comment = "";
	try { comment = localStorage.getItem(c[ID] + COMMENT_SUFFIX) || ""; } catch(e) {}
	str += "<tr><td colspan='2'><textarea id='comment' placeholder='Comment' style='width: 270px; height: 40px; resize: vertical; vertical-align: middle;'>" + escapeHtml(comment) + "</textarea>" +
		"<button style='vertical-align: middle; margin-left: 6px;' onclick=\"setComment('" + c[ID] + "')\">更新</button>" +
		"<span id='commentMsg' style='font-size: 12px; color: #2e7d32; margin: 0 0 0 6px;'></span></td></tr>";
	$("#infoTable").html(str);
}



function setComment(id)
{
	try {
		var v = $("#comment").val();
		if(v != "") localStorage.setItem(id + COMMENT_SUFFIX, v);
		else localStorage.removeItem(id + COMMENT_SUFFIX);
		$("#commentMsg").text(v != "" ? "已儲存" : "已刪除");
	} catch(e) {
		$("#commentMsg").text("Failed");
	}
}

/* ========================================================= */
/*  Popup windows                                             */
/* ========================================================= */

function showPopup(containerId)
{
	var el = document.getElementById(containerId);
	el.style.display = "block";
	window.onmousedown = function(e) {
		if(e.target == el) el.style.display = "none";
	};
}

function openWindow(x)
{
	if(x == "view")
	{
		showDeckView();
		showPopup("window-container");
	}
	else
	{
		showList();
		showPopup("window-container-list");
	}
}

function viewRow(title, arr, w, h)
{
	var s = "<div class='view-row'><span class='view-title'>" + title + " (" + arr.length + ")</span>";
	for(var i = 0; i < arr.length; i++)
	{
		s += "<img width='" + w + "px' height='" + h + "px' src='" + cardImgSrc(arr[i], "m") + "' alt='' title='" + escapeHtml(deckCardId(arr[i]) + " " + fullName(arr[i])) + "'>";
	}
	return s + "</div>";
}

function showDeckView()
{
	var str = "";
	var title = $("#selectDeck").val() || "";
	if(title) str += "<div style='font-size:20px;font-weight:bold;margin-bottom:8px;'>" + escapeHtml(title) + "</div>";
	str += viewRow("主人公", leaderArr, 172, 240);
	str += viewRow("デッキ", mainArr, 115, 160);
	$("#deckView").html(str);
}

function groupList(arr)
{
	var list = [], idx = {};
	for(var i = 0; i < arr.length; i++)
	{
		var id = arr[i][ID];
		if(idx[id] === undefined) { idx[id] = list.length; list.push([arr[i], 0]); }
		list[idx[id]][1]++;
	}
	return list;
}

function listTable(title, arr)
{
	var s = "<br><b>" + title + " (" + arr.length + ")</b><br><br><table>";
	groupList(arr).forEach(function(g) {
		var c = g[0];
		s += "<tr><td style='width: 30px;'>" + g[1] + "</td><td style='width: 100px;'>" + escapeHtml(c[ID]) + "</td><td style='width: 50px;'>" + escapeHtml(c[COST] + (c[CC] !== "" ? "(" + c[CC] + ")" : "")) + "</td><td>" + escapeHtml(fullName(c)) + "</td></tr>";
	});
	return s + "</table>";
}

function showList()
{
	var str = "<button class='small-btn' onclick='copyTextList(this);'>複製文字牌表</button><table><tr><td style='vertical-align: top;'>";
	var low = mainArr.filter(function(c) { return numOf(c, COST) <= 2; }), high = mainArr.filter(function(c) { return numOf(c, COST) > 2; });
	str += listTable("主人公", leaderArr) + listTable("デッキ　コスト 0～2・X", low);
	str += "</td><td style='vertical-align: top; padding-left: 60px;'>";
	str += listTable("デッキ　コスト 3 以上", high);
	str += "</td></tr></table>";
	$("#decklist").html(str);
}

// 「張數 称号 ユニット名」的純文字牌表 (Load code 也讀得回來)；同名不同卡 (屍兵等) 改寫卡號
function buildTextList()
{
	var part = function(t, arr) {
		return arr.length ? [t + ":"].concat(groupList(arr).map(function(g) { return g[1] + " " + (cardByName[nameKey(fullName(g[0]))].length > 1 ? g[0][ID] : fullName(g[0])); })).join("\n") : "";
	};
	return [part("主人公", leaderArr), part("デッキ", mainArr)].filter(function(s) { return s; }).join("\n\n");
}

function copyTextList(btn)
{
	var ta = document.createElement("textarea");
	ta.value = buildTextList();
	btn.parentNode.appendChild(ta);
	ta.select();
	document.execCommand("copy");
	ta.parentNode.removeChild(ta);
	btn.textContent = "已複製";
}

/* ========================================================= */
/*  Deck code / save / load                                   */
/* ========================================================= */

function buildCode()
{
	return [["leader", leaderArr], ["main", mainArr]].map(function(z) {
		return [z[0]].concat(z[1].map(deckCardId)).join(",");
	}).join("\n");
}

function applyCode(text)
{
	var r = parseCode(text);
	leaderArr = r.leader;
	mainArr = r.main.sort(cmpDeck);
	deckChanged();
	if(r.unknown.length) toast("找不到的卡: " + r.unknown.slice(0, 8).join(", ") + (r.unknown.length > 8 ? " …等 " + r.unknown.length + " 筆" : ""));
	return r;
}

function openCodeWindow()
{
	$("#textCode").val(buildCode());
	$("#deckTitle").val($("#selectDeck").val() || $("#deckTitle").val() || "Simple Deck");
	$("#deckStr").html("&emsp;");
	showPopup("window-container-code");
}

function loadFromCode()
{
	var r = applyCode($("#textCode").val());
	$("#deckStr").html(r.unknown.length ? "Deck code loaded（" + r.unknown.length + " not found）" : "Deck code loaded.");
}

function downloadDeck()
{
	var content = buildCode();
	$("#textCode").val(content);
	var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', ($("#deckTitle").val() || "deck") + ".csv");
	a.click();
}

function readSingleFile(evt)
{
	var f = evt.target.files[0];
	if(!f) { alert("Failed to load file"); return; }
	$("#deckTitle").val(f.name.replace(/\.(csv|txt)$/i, ""));
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCode").val(e.target.result);
		applyCode(e.target.result);
		$("#deckStr").html("Deck file loaded.");
	};
	r.readAsText(f);
	$("#fileinput").val("");
}

function copyClipboard()
{
	var t = document.querySelector('#textCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#deckStr").html("Deck code copied!");
}

function saveDeckNameList()
{
	try { localStorage.setItem(DECK_LIST_KEY, JSON.stringify(deckNamelist)); } catch(e) {}
}

function onloaddeck()
{
	try {
		deckNamelist = JSON.parse(localStorage.getItem(DECK_LIST_KEY)) || [];
	} catch(e) {
		deckNamelist = [];
	}
	updateDecklist("");
}

function updateDecklist(select)
{
	var str = "<option value=''>--Select Deck--</option>";
	for(var i = 0; i < deckNamelist.length; i++)
	{
		var n = escapeHtml(deckNamelist[i]);
		str += "<option value='" + n + "'" + (select == deckNamelist[i] ? " selected" : "") + ">" + n + "</option>";
	}
	$("#selectDeck").html(str);
}

function selectDeck()
{
	var deck = $("#selectDeck").val();
	if(!deck) { dataInit(); return; }
	var code = "";
	try { code = localStorage.getItem(DECK_KEY_PREFIX + deck) || ""; } catch(e) {}
	applyCode(code);
}

function addDecklist()
{
	var title = $.trim($("#deckTitle").val());
	if(title == "") { alert("Do not set empty string as title."); return; }

	var exists = deckNamelist.indexOf(title) != -1;
	if(exists && !confirm("Deck exist. Do you want to overwrite it?")) return;

	applyCode($("#textCode").val());
	try { localStorage.setItem(DECK_KEY_PREFIX + title, buildCode()); } catch(e) { alert("Failed to save deck."); return; }
	if(!exists) deckNamelist.push(title);
	saveDeckNameList();
	updateDecklist(title);
	$("#deckStr").html("Deck has been added.");
}

function deletedecklist()
{
	var deck = $("#selectDeck").val();
	if(!deck) return;
	if(!confirm("It will delete this deck. Are you sure?")) return;
	try { localStorage.removeItem(DECK_KEY_PREFIX + deck); } catch(e) {}
	var idx = deckNamelist.indexOf(deck);
	if(idx != -1) deckNamelist.splice(idx, 1);
	saveDeckNameList();
	updateDecklist("");
	dataInit();
}

function resetAllDecks()
{
	if(!confirm("Delete ALL saved decks? This cannot be undone.")) return;
	for(var i = 0; i < deckNamelist.length; i++)
	{
		try { localStorage.removeItem(DECK_KEY_PREFIX + deckNamelist[i]); } catch(e) {}
	}
	deckNamelist = [];
	saveDeckNameList();
	updateDecklist("");
	$("#deckStr").html("All saved decks were deleted.");
}

/* ========================================================= */
/*  Comment manager                                           */
/* ========================================================= */

function collectCurrentComments()
{
	var obj = {};
	try {
		for(var i = 0; i < localStorage.length; i++)
		{
			var k = localStorage.key(i);
			if(k && k.length > COMMENT_SUFFIX.length && k.slice(-COMMENT_SUFFIX.length) == COMMENT_SUFFIX)
			{
				obj[k.slice(0, -COMMENT_SUFFIX.length)] = localStorage.getItem(k);
			}
		}
	} catch(e) {}
	return obj;
}

function openCommentManager()
{
	$("#textCommentCode").val(JSON.stringify(collectCurrentComments(), null, 2));
	$("#commentStr").html("&emsp;");
	showPopup("window-container-comment");
}

function applyCommentText()
{
	var obj;
	try { obj = JSON.parse($("#textCommentCode").val()); } catch(e) { $("#commentStr").html("Invalid JSON."); return; }
	var n = 0;
	for(var k in obj)
	{
		if(!cardById[k]) continue;
		try {
			if(obj[k]) localStorage.setItem(k + COMMENT_SUFFIX, String(obj[k]));
			else localStorage.removeItem(k + COMMENT_SUFFIX);
			n++;
		} catch(e) {}
	}
	$("#commentStr").html(n + " comment(s) applied.");
}

function downloadCommentBlob()
{
	var content = JSON.stringify(collectCurrentComments(), null, 2);
	var blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', "fez_comment.json");
	a.click();
}

function copyCommentClipboard()
{
	var t = document.querySelector('#textCommentCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#commentStr").html("Comment copied!");
}

function readSingleCommentFile(evt)
{
	var f = evt.target.files[0];
	if(!f) return;
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCommentCode").val(e.target.result);
		applyCommentText();
	};
	r.readAsText(f);
	$("#commentFileinput").val("");
}

function resetAllComments()
{
	if(!confirm("Delete ALL comments? This cannot be undone.")) return;
	var obj = collectCurrentComments();
	for(var k in obj)
	{
		try { localStorage.removeItem(k + COMMENT_SUFFIX); } catch(e) {}
	}
	$("#textCommentCode").val("{}");
	$("#commentStr").html("All comments were deleted.");
}

/* ========================================================= */
/*  Dark mode                                                 */
/* ========================================================= */

function updateDarkModeButton()
{
	var btn = document.getElementById('darkModeToggle');
	if(btn) btn.textContent = document.body.classList.contains('dark-mode') ? '☀ Light' : '🌙 Dark';
}

function swapImageForDarkMode(img, isDark)
{
	var src = img.getAttribute('src');
	if(!src || src.indexOf("img/") != 0) return;
	var pairs = [["empty.jpg", "empty_black.jpg"], ["cancel_icon.png", "cancel_icon_black.png"], ["larrow.png", "larrow_black.png"], ["rarrow.png", "rarrow_black.png"]];
	for(var i = 0; i < pairs.length; i++)
	{
		if(isDark && src == "img/" + pairs[i][0]) { img.setAttribute('src', "img/" + pairs[i][1]); return; }
		if(!isDark && src == "img/" + pairs[i][1]) { img.setAttribute('src', "img/" + pairs[i][0]); return; }
	}
}

function applyDarkModeImages()
{
	var isDark = document.body.classList.contains('dark-mode');
	var imgs = document.getElementsByTagName('img');
	for(var i = 0; i < imgs.length; i++) swapImageForDarkMode(imgs[i], isDark);
}

function toggleDarkMode()
{
	document.body.classList.toggle('dark-mode');
	var isDark = document.body.classList.contains('dark-mode');
	try { localStorage.setItem(DARK_KEY, isDark ? '1' : '0'); } catch(e) {}
	updateDarkModeButton();
	updateChartsTheme();
	applyDarkModeImages();
}

/* ========================================================= */
/*  About                                                     */
/* ========================================================= */

function showVersion()
{
	alert("ファイアーエムブレム0（サイファ） Deck Builder（非官方）\n" +
		"(based on WIXOSS_deckeditor by ZZZ)\n\n" +
		"20261223 v1.00\n" +
		"1.First release.\n" +
		"2.收錄 B01～B22、S01～S12、P01～P22 全 " + cardData.length + " 種卡片 / " + Object.keys(artToId).length + " 個版本\n" +
		"3.search/index.html：手機版卡片搜尋＋組牌（可安裝成 App），牌組與本頁共用\n\n" +
		"卡片資料: FECardSercher、Cipher Compendium\n" +
		"卡圖: https://cipher-compendium.com/\n" +
		"© Nintendo / INTELLIGENT SYSTEMS\n");
}

/* ========================================================= */
/*  版本切換（同一張卡的不同系列／再錄／異圖）: ALT_ART          */
/* ========================================================= */
/* 牌組列是 cardData 的複本：ART 欄記版本卡號 (例: B01-001SR+)。
 * 張數限制以卡名計算；存檔／Deck Code 寫版本卡號，註解以原卡號存取。 */
function cardArts(card)
{
	return ALT_ART[card[ID]].map(function(a) { return {key: a[0], src: artSrc(card, a, "m"), big: artSrc(card, a, "l")}; });
}

// 預覽大圖：記住預覽來自哪裡（牌組的話點大圖＝替換那一張）
var bigPicSource = "", bigPicZone = "", bigPicIdx = -1;

function onBigPicClick(x)
{
	if(!x || !x.alt) return;
	var c = cardById[x.alt];
	if(!c) return;
	if(bigPicSource == "deck" && bigPicZone)
	{
		var arr = zoneArr(bigPicZone);
		if(arr[bigPicIdx] && arr[bigPicIdx][ID] == c[ID]) { openArtPicker(c, {zone: bigPicZone, index: bigPicIdx}); return; }
	}
	if(cardArts(c).length <= 1) { addDeck(x); return; }
	openArtPicker(c, null);
}

function deckCopies(card)
{
	var out = [];
	["leader", "main"].forEach(function(z) {
		zoneArr(z).forEach(function(r, i) { if(r[ID] == card[ID]) out.push({zone: z, index: i}); });
	});
	return out;
}

function zoneArr(z) { return z == "leader" ? leaderArr : mainArr; }

function artPickerTouch() { return !!(window.matchMedia && window.matchMedia('(hover: none)').matches); }

function openArtPicker(card, replace)
{
	closeArtPicker();
	var arts = cardArts(card);
	var copies = replace ? [] : deckCopies(card);
	var pmode = "add", target = 0;
	var current = replace ? deckCardId(zoneArr(replace.zone)[replace.index]) : card[ID];
	var touch = artPickerTouch();
	var ov = document.createElement("div");
	ov.id = "artPicker";
	ov.setAttribute("style", "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;padding:16px;box-sizing:border-box;");
	var html = '<div style="width:100%;max-width:1100px;display:flex;align-items:center;gap:12px;color:#fff;margin-bottom:10px;">' +
		'<b style="font-size:18px;flex:1;">' + escapeHtml(card[ID] + "　" + fullName(card)) + '　共 ' + arts.length + ' 個版本' + (replace ? '　<span style="color:#f0c040;">［替換卡圖］</span>' : '') + '</b>' +
		'<span id="artPickerMsg" style="color:#9f9;font-size:14px;"></span>' +
		'<button type="button" id="artPickerClose" style="font-size:16px;padding:4px 14px;cursor:pointer;">✕</button></div>' +
		'<div style="color:#ddd;font-size:13px;width:100%;max-width:1100px;margin-bottom:8px;">' +
		(replace ? '點選卡圖即替換牌組裡的這一張（只換這一張）。' : '點選卡圖即以該卡圖加入牌組（存檔記錄該版本的卡號）。' + (copies.length ? '牌組已有這張卡，可切換成「替換」。' : '')) +
		'點背景或按 Esc 關閉。</div>' +
		(copies.length ? '<div id="artPickerMode" style="width:100%;max-width:1100px;color:#fff;font-size:14px;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;"></div>' : '') +
		'<div id="artPickerGrid" style="width:100%;max-width:1100px;flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (touch ? 110 : 160) + 'px,1fr));gap:10px;align-content:start;">';
	arts.forEach(function(a) {
		html += '<div class="artPickerItem" data-art="' + escapeHtml(a.key) + '" data-big="' + escapeHtml(a.big) + '" style="cursor:pointer;background:#222;border-radius:8px;padding:6px;text-align:center;' + (a.key == current ? 'outline:3px solid #f0c040;' : '') + '">' +
			'<img loading="lazy" src="' + escapeHtml(a.src) + '" alt="" style="width:100%;border-radius:6px;display:block;">' +
			'<div style="color:#fff;font-size:13px;margin-top:4px;">' + escapeHtml(a.key) + (a.key == current ? '（目前）' : '') + '</div></div>';
	});
	html += '</div><img id="artPickerZoom" alt="" style="position:fixed;display:none;pointer-events:none;z-index:10000;width:400px;max-width:45vw;max-height:90vh;object-fit:contain;border-radius:14px;box-shadow:0 6px 30px rgba(0,0,0,.8);background:#111;">';
	ov.innerHTML = html;
	document.body.appendChild(ov);

	var modeBar = document.getElementById("artPickerMode");
	function renderMode()
	{
		if(!modeBar) return;
		var btn = function(m, label) { return '<button type="button" data-pmode="' + m + '" style="padding:5px 12px;border-radius:999px;cursor:pointer;border:1px solid #f0c040;' + (pmode == m ? 'background:#f0c040;color:#000;font-weight:bold;' : 'background:transparent;color:#f0c040;') + '">' + label + '</button>'; };
		var h = btn("add", "加入一張") + btn("rep", "替換牌組裡的一張（" + copies.length + " 張）");
		if(pmode == "rep")
		{
			h += '<span style="margin-left:6px;color:#ddd;">要換哪一張：</span>';
			copies.forEach(function(cp, n) {
				var row = zoneArr(cp.zone)[cp.index];
				h += '<span data-copy="' + n + '" style="cursor:pointer;display:inline-flex;flex-direction:column;align-items:center;font-size:11px;color:#fff;padding:2px;border-radius:6px;' + (n == target ? 'outline:3px solid #f0c040;' : 'outline:1px solid #555;') + '">' +
					'<img src="' + escapeHtml(cardImgSrc(row)) + '" alt="" style="height:64px;border-radius:4px;">' + escapeHtml(deckCardId(row)) + '</span>';
			});
		}
		modeBar.innerHTML = h;
	}
	renderMode();

	var zoom = document.getElementById("artPickerZoom");
	function placeZoom(e)
	{
		var w = zoom.offsetWidth || 400, h = zoom.offsetHeight || 560, gap = 24;
		var x = e.clientX + gap, y = e.clientY - h / 2;
		if(x + w > window.innerWidth - 8) x = e.clientX - gap - w;
		if(x < 8) x = 8;
		y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
		zoom.style.left = x + "px"; zoom.style.top = y + "px";
	}
	ov.addEventListener("mouseover", function(e) {
		if(touch) return;
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) { zoom.style.display = "none"; return; }
		var src = item.getAttribute("data-big");
		if(zoom.getAttribute("src") != src) zoom.setAttribute("src", src);
		zoom.style.display = "block";
		placeZoom(e);
	});
	ov.addEventListener("mousemove", function(e) { if(zoom.style.display == "block") placeZoom(e); });
	ov.addEventListener("mouseleave", function() { zoom.style.display = "none"; });

	ov.addEventListener("click", function(e) {
		if(e.target === ov || e.target.id == "artPickerClose") { closeArtPicker(); return; }
		var pm = e.target.closest ? e.target.closest("[data-pmode]") : null;
		if(pm) { pmode = pm.getAttribute("data-pmode"); renderMode(); return; }
		var cpEl = e.target.closest ? e.target.closest("[data-copy]") : null;
		if(cpEl) { target = +cpEl.getAttribute("data-copy"); renderMode(); return; }
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) return;
		var key = item.getAttribute("data-art");
		var msg = document.getElementById("artPickerMsg");
		if(replace)
		{
			zoneArr(replace.zone)[replace.index] = withArt(card, key);
			showAlldeck();
			closeArtPicker();
			return;
		}
		if(pmode == "rep" && copies[target])
		{
			zoneArr(copies[target].zone)[copies[target].index] = withArt(card, key);
			showAlldeck();
			copies = deckCopies(card);
			if(target >= copies.length) target = 0;
			renderMode();
			if(msg) msg.textContent = "已替換成：" + key;
			return;
		}
		var before = leaderArr.length + mainArr.length;
		pendingArtKey = key;
		try { addDeck({alt: card[ID]}); } finally { pendingArtKey = null; }
		if(leaderArr.length + mainArr.length > before)
		{
			if(msg) msg.textContent = "已加入：" + key;
			if(!modeBar) { closeArtPicker(); openArtPicker(card, null); var m2 = document.getElementById("artPickerMsg"); if(m2) m2.textContent = "已加入：" + key; }
			else { copies = deckCopies(card); renderMode(); }
		}
		else if(copies.length)
		{
			pmode = "rep"; renderMode();
			if(msg) msg.textContent = "無法再加入，已切換成「替換」：選要換的那張，再點卡圖";
		}
	});
	document.addEventListener("keydown", artPickerKey);
}

var pendingArtKey = null;

function artPickerKey(e) { if(e.key == "Escape") closeArtPicker(); }

function closeArtPicker()
{
	var ov = document.getElementById("artPicker");
	if(ov) ov.parentNode.removeChild(ov);
	document.removeEventListener("keydown", artPickerKey);
}
