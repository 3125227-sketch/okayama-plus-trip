# OKATRI

## 観光地データ

`src/tourist-spots.json` は岡山県内の名前付き観光・史跡・自然・公園の地点を [OpenStreetMap](https://www.openstreetmap.org/copyright) から抽出したものです。© OpenStreetMap contributors。データは [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/) に従います。`node scripts/build-spot-catalog.mjs` で再生成できます。所在地が元データにない地点では、候補を選んだときに位置から補います。

## 表示言語

設定の「表示」から日本語・英語・簡体字中国語を選べます。元データは変更せず、翻訳結果は端末に保存します。Android APKでは無料のML Kit端末内翻訳を使用します。対応するChromeではブラウザー内の翻訳を使用します。いずれも最初の利用時に言語データのダウンロードが必要な場合があります。端末内翻訳に対応しない環境では、共通の画面ラベルのみ辞書で切り替え、投稿・コメントなどは原文で表示します。翻訳用の有料APIは呼び出しません。

Android APKの端末内翻訳は[Google 翻訳](https://translate.google.com/)を利用しています。自動翻訳の正確性は保証されないため、必要に応じて日本語の原文を確認してください。

## Android版APK

[OKATRIのAndroid版APKをダウンロード](https://github.com/3125227-sketch/okayama-plus-trip/releases/download/apk-preview/OKATRI-preview.apk)

GitHub Actionsがmainブランチの更新時にプレビューAPKを作成し、上記のリンクで公開します。Android端末でAPKを開き、表示されるインストール手順に従ってください。プレビュー版はGitHub Actionsのデバッグ用署名でビルドされるため、別のビルドをインストールする際は古い版のアンインストールが必要になる場合があります。

GitHub Pages serves `index.html`, which opens the app in `src/index.html`.

## Route planning API

The browser no longer contains a Gemini API key. It calls the Supabase Edge Function in `supabase/functions/route-plan/index.js`. If the function is unavailable, route creation uses a simpler local plan, labelled **簡易プラン**.

To enable AI plans:

1. Rotate the Gemini key that was previously committed to this repository. Removing it from the current file does not erase it from Git history.
2. In the Supabase Dashboard for this app, add the **new** key as an Edge Function secret named `GEMINI_API_KEY`. Never commit the value or put it in browser code. [Supabase secret setup](https://supabase.com/docs/guides/functions/secrets).
3. Sign in with the Supabase CLI and deploy `route-plan` to the existing project: `supabase functions deploy route-plan --project-ref <project-ref>`. The function's `verify_jwt = false` setting is in `supabase/config.toml`. [Deployment guide](https://supabase.com/docs/guides/functions/deploy).
4. Set a Gemini API quota appropriate for the project. The public endpoint has an origin check and a basic in-memory request limit, but these do not replace account-level quotas or authentication.

The Supabase publishable key and EmailJS public key remain in browser code because those services designate them for client use. Supabase data access must be protected with Row Level Security.

