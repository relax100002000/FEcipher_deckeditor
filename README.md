# FEcipher_deckeditor

ファイアーエムブレム0（サイファ）（聖火降魔錄 Zero／Fire Emblem Cipher）的組牌器，以 WIXOSS_deckeditor 系列為基礎改寫。**非官方**愛好者工具，非營利。

## 使用方式
直接用瀏覽器開啟 `index.html`（卡圖從外站讀取，需要連網；讀不到時改用文字卡）。

- 搜尋結果點一下 → 加入「加入到」所選的位置（デッキ／主人公）；牌組中點一下 → 移除；右鍵 → 再加一張
- 主人公：「加入到」選主人公後點卡，或在出撃コスト 1 的卡片預覽按「設為主人公」（從牌組預覽時會把那一張移過去）。已有主人公時要先移出
- 牌組裡和主人公同一ユニット的卡有金色外框
- 滑鼠移到卡片上顯示大圖與效果；按住 ALT 可鎖定預覽。「同名單位・列出」會列出同一ユニット的所有卡
- 點預覽大圖（或 ALT＋點牌組的卡）→ 選擇該卡的其他卡圖（SR+／ST／PR 等）
- 關鍵字：空白 = AND，`-字` = 排除，`"片語"` 用引號；英文卡名和繪師也搜得到
- Deck Code：匯出／匯入、下載 CSV、存到 Deck List (localStorage)；也能貼上「`4 称号 ユニット名`」「`4 Marth, Savior of His Realm`」「`4 B01-001SR`」的文字牌表
- Comment：每張卡可寫備註，可匯出／匯入 JSON

## 卡片搜尋頁（search/index.html）
手機友善，可安裝成 App；牌組與註解和 `index.html` 共用（localStorage）。

- 搜尋語法：`c:`シンボル `w:`武器 `ty:`属性 `job:`兵種 `k:`キーワードスキル `e:`支援スキル `s:`商品代碼 `unit:`ユニット名 `a:`繪師 `is:`標記；`cost` `cc` `atk` `sup` 可用 `= > >= < <= !=`。例：`c:紅 w:剣 cost<=3`、`マルス is:lead`、`ty:飛行 e:天空`
- 底部牌組列：展開時點卡＝加入，長按＝看詳細；長按牌組裡的卡＝換卡圖
- 更新檔案後要把 `search/sw.js` 的 `CACHE` 版本往上加

## 構築規則
依[総合ルール Ver.1.35](https://fecipher.jp/pdf/fecipher_rule_135.pdf)（2020/10/26，最終版）12.1。

- 含主人公 50 張以上，沒有上限；主人公是出撃コスト 1 的卡
- 同カード名（称号＋ユニット名）4 張，主人公也算在內；寫明「デッキに５枚以上入れてもよい」的卡不限張數
- 規則裡沒有禁止・制限卡，シンボル也可以自由混搭

## 檔案
- `js/card_info.js`：卡片資料（由 `tools/build_card_info.py` 產生，勿手改）
- `js/common.js`：兩頁共用的構築規則、卡圖、Deck Code 解析
- `js/function.js`：`index.html` 專用；`search/app.js`：搜尋頁專用
- `tools/extra_cards.txt`：日文卡表缺的 65 種卡

## 資料
B01～B22、S01～S12、P01～P22，共 2417 種／3177 個版本（不含マーカーカード）。

- 日文全文：[FECardSercher](https://github.com/raiga020/FECardSercher)；缺的 65 種取自 [Cipher Compendium](https://cipher-compendium.com/) 的日文頁
- 英文卡名：[Decksteria.FECipher](https://github.com/Decksteria/Decksteria.FECipher)（也用來比對、補回日文資料漏掉的女神紋圖示）
- 已套用[官方勘誤](https://fecipher.jp/howto/errata/)
- 重建：`python tools/build_card_info.py <CardList.json> <cardlist.json>`

## 卡圖
卡圖外連 [Cipher Compendium](https://cipher-compendium.com/)，本 repo 不含卡圖。把 `js/common.js` 的 `SHOW_CARD_IMG` 改成 `false` 會全部改用文字卡。

© Nintendo / INTELLIGENT SYSTEMS

## Release note
20261231 v1.06
1. search/：牌組面板新增「刪除」按鈕，可刪除已儲存的牌組（與 deckeditor 主頁共用）

20261230 v1.05
1. search/：卡圖依捲動位置優先讀取（進入畫面才讀，快速捲過還沒讀完的卡圖會取消，讓頻寬留給目前看得到的卡）

20261228 v1.04
1. search/：黑暗模式下卡片資料表內的按鈕（如「列出專用卡」「關聯卡」）看不到字，改為淺色底深色字

20261228 v1.03
1. search/：卡片詳細不再顯示畫師（Illust.）與英文卡名

20261228 v1.02
1. search/ 禁限卡外框樣式統一

20261224 v1.01
1. search/：卡圖讀取失敗時自動重試（隔 1.5／4／8 秒，仍失敗則捲回畫面時再試），修正手機快速滑動時部分卡圖讀不出來

20261223 v1.00
1. First release.
