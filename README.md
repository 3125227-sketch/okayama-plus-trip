# OKATRI

## 観光地データ

`src/tourist-spots.json` は岡山県内の名前付き観光・史跡・自然・公園の地点を [OpenStreetMap](https://www.openstreetmap.org/copyright) から抽出したものです。© OpenStreetMap contributors。データは [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/) に従います。`node scripts/build-spot-catalog.mjs` で再生成できます。所在地が元データにない地点では、候補を選んだときに位置から補います。

## 表示言語

設定の「表示」から日本語・英語・簡体字中国語を選べます。画面に表示された文章を翻訳し、投稿・コメントなど後から表示される文章も対象にします。元データは変更せず、翻訳結果は端末に保存します。対応ブラウザーでは端末内の翻訳を使い、それ以外ではSupabaseの`translate` Edge Functionを使います。Geminiの利用量を抑えるため、翻訳は選択された言語の表示中の文章だけに行い、重複する文章はキャッシュします。

### Google Cloud Translationへの切り替え

`supabase/functions/translate-cloud/index.js` にCloud Translation Basic (v2)版を用意しています。APIキーと請求設定ができるまでは既存の`translate`を利用します。切り替えると翻訳にGemini APIを使わなくなります。ルート作成のAI機能は別です。

1. Google Cloudで請求先を設定し、Cloud Translation APIを有効にします。Cloud Translation APIだけに制限したAPIキーを作ります。料金と利用上限を確認してください。
2. SupabaseのEdge Function secretに`GOOGLE_CLOUD_TRANSLATION_API_KEY`としてキーを登録します。キーの値をリポジトリやブラウザー側に入れないでください。
3. `supabase functions deploy translate-cloud --project-ref <project-ref>`で関数を公開し、ログインした状態で英語と簡体字中国語への翻訳を確認します。
4. `src/i18n.js`の`db.functions.invoke('translate', ...)`を`db.functions.invoke('translate-cloud', ...)`に変更して公開します。切り替え後に旧`translate`関数を停止できます。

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

