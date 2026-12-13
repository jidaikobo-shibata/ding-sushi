# Desktop Icons NG — Sushi プレビュー修正版

Ubuntu 標準の DING をベースに、Sushi のファイルプレビューに対応したローカル版です。拡張機能のインストール先を、そのまま開発用のGitリポジトリとして使います。

## ベースとライセンス

- 上流: https://gitlab.com/rastersoft/desktop-icons-ng
- Ubuntuパッケージ: `gnome-shell-extension-desktop-icons-ng`
- ベースのバージョン: `base-version.txt` を参照
- ライセンス: GPL-3.0-or-later。各ファイルの著作権表示を保持しています。
- 新しい依存ライブラリの追加はありません。

## 改修内容

Sushi の Previewer2 API に対応します。デスクトップ上のファイルを選び、Space キーでプレビューを開きます。

Ubuntuでは標準IDのユーザー版が読み込まれないため、独立したIDを使用しています。
公式版とローカル版は同時に有効にしないでください。DINGの設定は共有します。

## 操作

リポジトリ直下で実行します。

```bash
./switch.sh status
./switch.sh official
./switch.sh local
```

`status` は状態確認、`official` は公式版へ切替、`local` はローカル版へ切替です。
切替時にはデスクトップのアイコンが一時的に消えます。
ファイル自体は削除されません。

コードを直接編集する場合も、変更を反映するにはDINGの再起動が必要です。
公式パッケージ更新時は、公式版で修正済みか確認してください。
修正がまだ必要なら、新しい公式版をベースに差分を適用し直します。

## 動作確認

ローカル版に切り替えたあと、デスクトップ上のテキストファイルを選んで Space キーを押し、Sushi のプレビューが開くことを確認します。同じファイルを選んだ状態で再度 Space キーを押すと閉じます。
