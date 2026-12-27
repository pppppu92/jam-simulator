# 渋滞シミュレーター

円形コースを走る最大100台の車で、渋滞が生まれて後ろへ伝わる様子を観察できる Web アプリです。
車両グループの速度や台数、追い越しルール、サグ部、1車線規制（ファスナー合流の有無）を走行中に変えられます。

**今すぐ使う: https://pppppu92.github.io/jam-simulator/**

## 開発

```bash
npm install
npm run dev     # 開発サーバー
npm test        # エンジンのテスト
npm run build   # 単一の HTML ファイル「渋滞シミュレーター.html」を生成
```

`main` に push すると、テストのあと GitHub Pages が自動で更新されます。
