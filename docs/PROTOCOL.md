# Dot BLEプロトコル調査記録

## 既知情報

| 項目 | 値 | 状態 | 情報源 |
|---|---|---|---|
| デバイス名 | `TIMEMORE_Dot` | 実機確認済み | ユーザー提供の検証結果 |
| Service UUID | `FFF0` | 実機確認済み | ユーザー提供の検証結果 |
| Notify Characteristic | `FFF1` | 実機確認済み | ユーザー提供の検証結果 |
| 追加Characteristic | `FFF2` | 存在を確認済み | ユーザー提供の検証結果 |
| Manufacturer ID | `FFFF` | 実機確認済み | ユーザー提供の検証結果 |
| Manufacturer Data | `0201` | 実機確認済み | ユーザー提供の検証結果 |
| 計量仕様 | 0.2〜1,200 g、0.1 g単位 | 公式記載 | TIMEMORE公式製品ページ |

## v0.14.0 の受信仕様

[Timemore Black Mirror Scale BLE Protocol v1.0.3](https://github.com/TIMEMORE-COFFEE/open-scale-protocol/blob/main/Timemore%20Black%20Mirror%20SCALE%20BLE%20Protocol.md) の第2〜4章と第5.1〜5.4節を参照。FFF2へ送信するのは電池と単位のReadのみ。機器の設定は変更しない。

- FFF1の1通知に含まれる完全なフレームを、ヘッダーとペイロード長に沿って順番に読む。複数の重量が含まれる場合は最後の重量を画面に反映する。分割された不完全な通知は再構成せず、異常として記録する。
- CRCは初期値FFFF、反転多項式A001、ビッグエンディアンで照合する。実機ログの末尾00 00は未検証と表示して受け入れる。非ゼロCRCは合成テストで確認。
- 0x01の重量は符号付き32ビットで、g換算係数は既知重量との実測照合に基づく。アプリ表示域は従来の−4.3〜1094.1 g。機器の定格とは異なる。
- 本体流速と経過秒数は診断表示に使用する。範囲外の補助値は欠測として扱う。過負荷フラグ1は即時に重量計測を無効化する。
- 単位の応答前は従来どおりg前提と明示。ozを検出した場合は計測を無効化し風袋を解除する。タイマー状態通知はアプリの時計を変えない。
- 実測通知と合成通知の区別は test/ble-utils.test.js に記載。Bluefyでの新しい読取応答は未確認。

## 初期調査時の記録（以下は旧版の検証手順）

2026-12-16 提供の静止時の17バイト通知で、先頭を1番として（9番目 × 256 ＋ 10番目）÷ 10 g を照合。無負荷から190 gまでの測定点で比較秤との差は最大0.1 g。符号、フィールド全幅、動作中の他バイト、チェックサム、状態フラグは未確定。

## 実測手順

同じ条件を最低5秒維持し、各条件の連続通知を保存してください。物体の実重量は、校正済み分銅または信頼できる別の秤で確認した値だけを「既知重量」とします。

| 順序 | 条件 | 入力する既知重量 | メモ例 |
|---:|---|---:|---|
| 1 | 無負荷・安定 | 0.0 g | `zero_before` |
| 2 | 既知重量A・安定 | 実測値 | `weight_a_stable` |
| 3 | 無負荷へ戻す | 0.0 g | `zero_after_a` |
| 4 | 既知重量B・安定 | 実測値 | `weight_b_stable` |
| 5 | 既知重量A+B・安定 | 合計実測値 | `weight_a_b_stable` |
| 6 | 物体を載せる途中 | 空欄 | `transition_up` |
| 7 | 物体を降ろす途中 | 空欄 | `transition_down` |

v0.2.0の測定表は ZERO1、A〜I、ZERO2 の順で、各行の「記録」で約1秒間隔の3通知に実測値と記号を付けます。各回に比較用スケールから同じ物を移してください。手動記録は1通知ずつです。ラベルなしの通知もCSVへ残ります。

## CSVのデータ区分

- `raw_observation`: 既知重量ラベルを付けていない生の観測値
- `measured_with_known_weight`: ユーザーが既知重量を入力して紐づけた実測データ

ダミーデータ生成機能はありません。自動テスト内の固定値はソフトウェア変換テスト専用であり、実機測定値ではありません。

## 解析開始条件

次のすべてを満たすCSVを受領後、差分と反復性を調べます。

1. 0 gを含む3点以上の既知重量
2. 各点で複数回の通知
3. 同じ重量へ戻した際の再現データ
4. 使用した既知重量と測定方法のメモ

この条件を満たしても、対応関係が一意に確認できなければデコーダーは実装しません。

## 参照資料

- [TIMEMORE Black Mirror Dot 公式製品ページ](https://timemore.jp/products/timemore-black-mirror-dot-coffee-weighing-platform)
- [Google Chrome Web Bluetooth Notifications Sample](https://googlechrome.github.io/samples/web-bluetooth/notifications.html)
- [MDN Web Bluetooth API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API)
