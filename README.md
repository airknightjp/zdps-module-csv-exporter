# ZDPS Module CSV Exporter

ZDPSのモジュール一覧をCSV出力するブラウザ用ツールです。

出力したCSVファイルをAI（高速な計算機）に食わせる事で理想の組み合わせを素早く抽出する事を目的としています。

---
プロンプト例：

添付したCSVファイルを参照して、モジュール5つを選び、効果が20以上となる組み合わせが最も多いものを抽出して下さい。又、20以上を満たさない場合、16以上を探して下さい。HP変動20以上を必ず含めて下さい。結果をエクセルで出力して下さい。

---
## ツールを開く

以下のURLから使用できます。

https://airknightjp.github.io/zdps-module-csv-exporter/

## 使い方

1. URLをブラウザで開く
2. 「ZDPSフォルダを選択」を押す
3. ZDPS 本体フォルダを選択する
4. 「CSVを出力」を押す
5. `module_list_YYYYMMDD_HHMMSS.csv` が保存される

## 自動で読み込むファイル

ZDPS フォルダ配下の以下ファイルを読み込みます。

- `Data/ModEffectTable.json`
- `Data/ModTable.json`
- `Data/ModulesSaveData.json`

効果値は、現在の保存形式の `ModulesPackage.Items[UUID].ModPartLevel.Levels[効果ID]` から取得します。
効果IDは `ModNewAttr.ModParts` の順に対応させ、新しい値がない場合は従来の `Mod.ModInfos[UUID].InitLinkNums` を使用します。

## 出力CSV

出力列は以下です。

| モジュールID | モジュール名 | 効果1 | 効果1値 | 効果2 | 効果2値 | 効果3 | 効果3値 |
| ------- | ------ | --- | ---: | --- | ---: | --- | ---: |
| 1001       | 卓越攻撃型モジュール      | 極・ダメージ増強   |    10 | 集中・会心   |    10 | 精鋭打撃   |    5 |


## 注意

このツールはブラウザ内で完結して動作します。選択した JSON ファイルは外部サーバーへ送信されません。

## 開発時の検証

Node.jsの標準テストランナーで、配布用スクリプトのフォルダ選択からCSV生成までを検証できます。

```sh
node --test tests/export.test.cjs
```

環境変数 `ZDPS_DATA_DIR` にZDPSの `Data` フォルダを指定すると、保存ファイル内の全モジュールの値も検証します。実データはリポジトリに含めません。

環境変数 `EXPORTER_SITE_URL` に公開ページのURLを指定すると、公開HTMLが参照するスクリプトで同じテストを実行します。
`assets/app.js` の更新時は、`index.html` の読み込みURLの `v` も更新して、ブラウザに古いスクリプトが残ることを防いでください。
