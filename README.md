# OKATRI

## 観光地データ

`src/tourist-spots.json` は岡山県内の名前付き観光・史跡・自然・公園の地点を [OpenStreetMap](https://www.openstreetmap.org/copyright) から抽出したものです。© OpenStreetMap contributors。データは [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/) に従います。`node scripts/build-spot-catalog.mjs` で再生成できます。住所や市町村が元データにない地点では投稿時に利用者が入力します。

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

