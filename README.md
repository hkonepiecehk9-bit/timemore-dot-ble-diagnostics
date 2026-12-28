# TIMEMORE Dot 抽出スケール

iPhone・iPadのBluefyからTIMEMORE Black Mirror Dotに接続する抽出用Webアプリです。

## 現在できること

- `TIMEMORE_Dot`を名前で選択し、Service `FFF0`へ接続
- Characteristic `FFF1`のNotifyを受信
- 3秒カウントダウン、目標到達音、流速比較CSVのコピー
- 静的ファイルだけで動作し、外部サーバーへ測定データを送信しない

- 本体・アプリのTare、タイマー自動開始、抽出曲線、注湯目標と進捗表示
- 本体流速・経過秒数・過負荷・電池・単位の診断表示

## レシピ（v0.20.0）

1. 「レシピ」を開き、「＋ 現在の目標から新規登録」を選びます。
2. 名前、豆量、注湯量または倍率を入力し「登録する」を押します。ドリッパー、湯温、挽き目、メモは任意です。
3. 一覧で選び「このレシピを使う」を押すと目標に反映されます。抽出中はレシピを切り替えられません。
4. 「編集」で内容を更新した後は、もう一度「このレシピを使う」を押してください。削除しても適用済みの目標値は残ります。

レシピは同じ端末・ブラウザのローカルストレージに保存します。端末間の自動同期はありません。ブラウザのサイトデータを消すとレシピも消えます。

## 各投の設定（v0.21.0）

レシピの登録・編集画面で「＋ 1投目を追加」を押します。抽出開始からの分・秒と、各回で追加する湯量を入力します。蒸らしから始める場合は1投目を0分0秒にします。時刻を昇順にし、各投の合計を目標に合わせて保存します。設定しない場合は行をすべて削除します。

「このレシピを使う」で進捗バーの下に予定を表示します。タイマーに合わせて各投の累計目標と次の開始時刻が切り替わります。実際の投数の自動判定は行いません。通常の目標設定で上書きすると各投の表示は解除されます。

各投の開始音と累計目標の到達音は [注湯計画と通知](docs/POURS.md) を参照してください。

## 豆量と出来上がり量（v0.23.0）

各投は個別重量、累計重量、割合（合計100%）で登録できます。「このレシピを使う」から「今回の豆量」を開き、使用する豆量を入力します。保存レシピを基準に各投の累計を0.1 g単位に丸め、差分から個別量を計算します。直接指定した総量も元の豆量に比例します。「今回の抽出に反映」でタイマーの予定と通知目標が切り替わります。元のレシピは変わりません。適用した目標は再読み込み後も保持します。

「出来上がり量」に空のサーバー重量を登録します。保存枠はこのブラウザに1件です。抽出停止後にドリッパーを外し、サーバーとコーヒーだけを載せ、安定後に①を押します。サーバーを持ち上げ、何も載っていない状態で安定したら②を押します。途中でTareや再接続をせず、登録時と同じ付属品を使ってください。①と②の重量差から空の重量を引いた結果を表示します。結果の履歴保存は未対応です。

## 実機確認が必要な項目

- 3秒カウントダウン後の注湯自動開始、実際の注湯時の目標到達音

容器込み1,094.1 gまで。容器を載せて「Dot 本体」または「アプリ」を選び「Tare」を押します。本体Tareを戻すには、容器を外して空の状態で本体Tareを再実行します。切断時にアプリの補正値は消去されます。抽出タイマーは手動で開始し、一時停止後に再開またはリセットします。平均流速の負値は0表示です。照合範囲は [docs/PROTOCOL.md](docs/PROTOCOL.md) を参照してください。

## Bluefyでの実機確認

1. GitHub Pagesの公開URLをBluefyで開く。
2. TIMEMORE公式アプリなど、Dotへ接続中の他アプリを終了する。
3. Dotの電源を入れ、「Dotに接続」を押す。
4. デバイス選択画面で `TIMEMORE_Dot` を選ぶ。
5. 器具と粉を載せ「Tareして注湯を待つ」を押す。ゼロ確認後、3秒のカウントダウンが終わり「注湯待ち」が表示されてから注ぐ。注ぎ始めるとタイマーが動く。
6. カウントダウンを省くには「注湯前の3秒カウントダウン」をオフにする。手動の「開始」は常に即時。

v0.19.0で測定表、生通知の表示・記録、通信ログCSVを廃止。旧診断画面の実装は [v0.18.0のコード](https://github.com/hkonepiecehk9-bit/timemore-dot-ble-diagnostics/tree/6dc0407) を参照。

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

抽出曲線はリセットや再読み込みで消えます。必要なときは事前に流速比較CSVをコピーしてください。APIキーやアカウント情報は使用しません。

## 根拠資料

- [TIMEMORE公式製品ページ](https://timemore.jp/products/timemore-black-mirror-dot-coffee-weighing-platform) — Bluetooth 5.2、0.1 g単位、0.2〜1,200 g等の製品仕様
- [Google Chrome Web Bluetooth: Get Characteristics Sample](https://googlechrome.github.io/samples/web-bluetooth/get-characteristics.html)
- [Google Chrome Web Bluetooth: Notifications Sample](https://googlechrome.github.io/samples/web-bluetooth/notifications.html)
- [MDN Web Bluetooth API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API) — 実験的API、セキュアコンテキスト要件

## ライセンス

[MIT License](LICENSE)
