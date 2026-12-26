# TIMEMORE Dot BLE通信診断

TIMEMORE Black Mirror DotからWeb Bluetooth APIでBLE通知を受信し、重量プロトコルを実測で特定するためのPhase 1診断アプリです。iPhoneのBLE対応ブラウザBluefyでの利用を想定しています。

## 現在できること

- `TIMEMORE_Dot`を名前で選択し、Service `FFF0`へ接続
- Characteristic `FFF1`のNotifyを受信
- 生パケットを16進数・10進バイト列で表示
- 既知重量と任意メモを「次の1通知」に紐づけ
- 受信時刻・経過時間・生データ・既知重量をCSV出力
- 静的ファイルだけで動作し、外部サーバーへ測定データを送信しない

- 本体・アプリのTare、タイマー自動開始、抽出曲線、注湯目標と進捗表示
- 本体流速・経過秒数・過負荷・電池・単位の診断表示

## 実機確認が必要な項目

- 電池と単位の読取応答、本体タイマー作動時の通知、非ゼロCRC、取り外し自動停止

容器込み1,094.1 gまで。容器を載せて「Dot 本体」または「アプリ」を選び「Tare」を押します。本体Tareを戻すには、容器を外して空の状態で本体Tareを再実行します。切断時にアプリの補正値は消去されます。抽出タイマーは手動で開始し、一時停止後に再開またはリセットします。平均流速の負値は0表示です。照合範囲は [docs/PROTOCOL.md](docs/PROTOCOL.md) を参照してください。

## Bluefyでの実機確認

1. GitHub Pagesの公開URLをBluefyで開く。
2. TIMEMORE公式アプリなど、Dotへ接続中の他アプリを終了する。
3. Dotの電源を入れ、「Dotに接続」を押す。
4. デバイス選択画面で `TIMEMORE_Dot` を選ぶ。
5. 最新通知のHEXが更新されることを確認する。
6. 測定チェックリストでは別の秤で量った同じ物を載せ、5秒待ち、実測値を入力して「記録」を1回押す。約1秒間隔で3通知にラベルが付くまで荷重を一定に保つ。手動記録は1通知ずつ。
7. 0 g、既知重量数点、安定時と変化中を採取し、CSV出力する。

実機確認の詳しい採取表は [docs/PROTOCOL.md](docs/PROTOCOL.md) にあります。

## ローカル確認

Web Bluetoothはセキュアコンテキストが必要です。公開時はGitHub PagesのHTTPSを使います。ユーティリティテストはNode.jsだけで実行できます。

```powershell
node --test
node --check app.js
node --check ble-utils.js
node --check service-worker.js
```

## 公開方法

1. GitHubで公開リポジトリを作成し、このファイル一式を`main`ブランチへpushする。
2. リポジトリの **Settings → Pages** を開く。
3. **Build and deployment** のSourceを **Deploy from a branch** にする。
4. Branchを **main**、Folderを **/(root)** にして保存する。
5. 表示されたHTTPS URLをBluefyで開く。

## データとプライバシー

通信ログはブラウザのメモリ内に保持され、ページの再読み込みや終了で消えます。残したいログは事前にCSVで出力してください。APIキーやアカウント情報は使用しません。

## 根拠資料

- [TIMEMORE公式製品ページ](https://timemore.jp/products/timemore-black-mirror-dot-coffee-weighing-platform) — Bluetooth 5.2、0.1 g単位、0.2〜1,200 g等の製品仕様
- [Google Chrome Web Bluetooth: Get Characteristics Sample](https://googlechrome.github.io/samples/web-bluetooth/get-characteristics.html)
- [Google Chrome Web Bluetooth: Notifications Sample](https://googlechrome.github.io/samples/web-bluetooth/notifications.html)
- [MDN Web Bluetooth API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API) — 実験的API、セキュアコンテキスト要件

## ライセンス

[MIT License](LICENSE)
