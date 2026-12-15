# 雪の結晶メーカー ❄️

折りたたんだ紙を指でなぞって切ると、ひらいたときの雪の結晶がすぐに見られます。

公開URL: https://xmas-snowflake.naokiondawork.workers.dev

## できること

- はさみ：なぞって囲んだ部分を切りとる / 穴あけ：タップで丸い穴
- 1つ戻す・おまかせ（ランダムな切りこみ）
- 完成した結晶は背景色をえらんで PNG で保存・シェア

スマホ・パソコンのどちらでも遊べます。ビルド不要の静的サイト（HTML / CSS / JavaScript）です。

## ローカルで動かす

```bash
npm install
npm run dev
```

または `public/` をそのまま静的サーバーで開いても動きます。

## デプロイ

Cloudflare Workers（静的アセット）に GitHub 連携でデプロイしています。`main` に push すると自動で反映されます。

- ビルドコマンド：なし
- デプロイコマンド：`npx wrangler deploy`

## OGP画像

`public/og.png` は `tools/og.html` をヘッドレス Chrome で 1200×630 に撮影したものです（ローカルサーバー経由で開いてください）。
