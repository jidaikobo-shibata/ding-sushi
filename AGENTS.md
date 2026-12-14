# DING Sushi の開発方針

- extensions.gnome.org（GNOME Extensions）での公開を想定し、変更と配布物を [GNOME Shell Extensions Review Guidelines](https://gjs.guide/extensions/review-guidelines/review-guidelines.html) に照らして確認する。
- リポジトリ直下を `ding-sushi@jidaikobo.shibata` の開発元とインストール先にする。Ubuntu 標準の GTK 3 版 Desktop Icons NG を有効にしたまま、Sushi のファイルプレビューに必要な範囲を補う。矢印キーによるプレビュー切替と、閉じたときのデスクトップへのフォーカス復帰を含む。Ubuntu 標準版に合わせて互換性を確認する。
- 開発と普段の実行は同じソースを使う。独立した設定と D-Bus を使う分離環境で検証し、普段のセッションへの再読み込みは適用の指示があるときに行う。従来の DING 派生版は `legacy/` に比較・復旧用として保管する。
- 機能は GJS で実装し、Gio、GLib、GNOME Shell、Mutter など GJS から利用できる GNOME の API を使う。Sushi との連携には Gio の D-Bus API を使い、追加のランタイム、別言語の補助スクリプト、機能のための外部コマンドや権限昇格を導入しない。開発・テスト・梱包用のツールは利用できる。
- GNOME Shell 内で動くコードと GTK 3 の子プロセスを分離する。シグナル、タイマー、D-Bus の公開や購読は、所有する側が無効化または終了時に片付ける。
- 公開前に、対応を表明する環境で動作と有効化・無効化を確認する。配布 ZIP には実行に必要なソース、同梱する設定スキーマ、ライセンスを含め、上流の著作権表示を保持する。開発用スクリプト、テスト、作業記録は ZIP から除く。
