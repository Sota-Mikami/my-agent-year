# My Agent Year 2026

Your year with AI agents, in one image. Each line is a day: Claude Code and Codex on the outside, GitHub on the inside.

![A sample image with made-up numbers](https://my-agent-year.pages.dev/og.png)

```sh
cd ~ && npx my-agent-year@1.0.0
```

It counts January 1 to December 31, 2026 on your own machine and prints the numbers. When you press Enter, it opens <https://my-agent-year.pages.dev> with them. Pick the headline number, the color and the shape, then save an image or a video. (`--json` prints the numbers and never opens the page.)

Needs Node.js 20 or later, on macOS or Linux. Commits and PRs from GitHub need the [GitHub CLI](https://cli.github.com) (`gh`), signed in. If `npx` asks to install the package, press `y`.

Start from your home folder (`cd ~`). Inside a repository you don't trust, `npx` may run a different program with the same name.

To read the code first, make an empty folder, run `npm pack my-agent-year@1.0.0` in it, unpack the file, read `my-agent-year.mjs`, then run that file with `node`.

## What it reads

- **Claude Code and Codex logs on your machine.** These files contain your prompts. The script keeps only token counts, timestamps, session ids and folder paths.
- **GitHub, through your own `gh`**: your login, the number of commits and PRs, and your daily contribution counts
- **git, in the folders where you used an agent**: your git email, to find your own commits, and the number of lines they added

The program is one file with no dependencies: [`cli/my-agent-year.mjs`](https://github.com/Sota-Mikami/my-agent-year/blob/main/cli/my-agent-year.mjs).

## Where your numbers go

- There is no account and no database. The site only serves static files.
- The numbers travel after the `#` of the page's URL. Browsers do not send that part to the server.
- That URL holds totals, the number of days with token records, and an activity level (0 to 4) for each day. Prompts, file names, repository names, email addresses and your login are not in it.
- **Anyone you give that URL to can see the numbers**, and it stays in your browser history. Share the image instead.
- The lines show your days off, in the image too. You can leave numbers out, or switch the lines to weekly averages, under "More options".
- The page cannot make background requests: see `connect-src 'none'` in [`web/_headers`](https://github.com/Sota-Mikami/my-agent-year/blob/main/web/_headers). The button that opens X puts a short text and the site's address in the draft. It adds nothing about you unless you fill in "Shipped this year".

## How it counts

| Number | What it is |
|---|---|
| Tokens | Input, output and cache, as each tool records them. **Most of them are usually cache reads**, so compare them with that in mind. |
| Sessions | Conversations you started. Subagents are not counted. |
| Commits | The larger of what GitHub and your local git know. They are never added together. |
| Lines added | Your own commits on default branches, code files only. Generated files are left out, and so is any commit that adds more than 50,000 lines (usually a copied-in project). |
| PRs | Pull requests you opened. |
| Days with AI | Days with at least one message to an agent, or any agent activity in the logs. |

- **Tokens on older days are an estimate.** Claude Code deletes old logs (after 30 days by default) but keeps daily totals. Those totals add the same response once for every log line it was written on, often two or three times. The script measures that overlap in the logs you still have and divides by it. Your terminal shows how many tokens are estimated and by how much they were divided. Days with no logs and no totals are missing.
- Codex tokens and sessions belong to the day a conversation started, so one that began last year is not in this year's total. If fewer than half of your days have token records, the image starts with "days with AI" instead.
- Something that could not be read is "unknown" in the terminal, not 0, and a total that may be too low because of it gets "or more" (a plus sign in the image). For example, Codex totals need its SQLite database, which takes Node.js 22.13 or later, or the `sqlite3` command.
- Several accounts on one machine are added together, and copied logs are counted once. Logs in other places: `--claude-dir`, `--codex-dir`. Other computers are not included.

A number looks wrong? [Tell me](https://github.com/Sota-Mikami/my-agent-year/issues/new/choose), without pasting your numbers. Run it with `--help` to see every option.

## 日本語

AI Agent と開発した1年を、1枚の画像にします。線1本が1日で、外側が Claude Code と Codex、内側が GitHub です。

```sh
cd ~ && npx my-agent-year@1.0.0
```

- 数えるのは、2026年1月1日から12月31日までの分です。いつ実行しても変わりません。
- 数えるのは自分のパソコンの中だけです。アカウントもデータベースもありません。
- 先に数字を表示し、Enter を押すとページを開きます。主役の数字・色・形を選んで、画像か動画で保存します。
- 会話の記録のファイルを開きますが、使うのはトークンの数・日時・セッションの番号・フォルダの場所だけです。
- 数字は URL の `#` より後ろに入り、サーバーには送られません。会話の内容、ファイル名、repo 名、メールアドレスは入りません。
- その URL を渡した相手には数字が見えます。見せ合う時は、画像を使ってください。
- 線からは、休んだ日も分かります。「ほかの設定」で、載せる数字を減らしたり、線を週ごとの平均に変えたりできます。
- トークンの多くは、キャッシュの読み込みです。古い会話の記録は Claude Code が消すため、消えた日のトークンは見積もりです。Claude Code に残る日ごとの集計は、同じ応答を2〜3回重ねて数えています。残っている記録で重なりを測り、その分を割ります。
- コミットは、GitHub と手元の git の多い方です。追加した行からは、生成物と、1回で5万行を超えるコミットを除きます。
- 読めなかった数字は、0 でなく「不明」と出します。
- Node.js 20 以上が必要です。Mac と Linux に対応しています。GitHub の数字には、ログイン済みの `gh` を使います。
- 数字がおかしい時は、[報告](https://github.com/Sota-Mikami/my-agent-year/issues/new/choose)してください。数字や URL は貼らなくて大丈夫です。

## Development

```sh
node serve.mjs 4317
node cli/my-agent-year.mjs --site http://localhost:4317
node --test test/*.test.mjs
```

Not affiliated with Anthropic, OpenAI or GitHub. MIT License. The fonts in `web/fonts` have their own [license](https://github.com/Sota-Mikami/my-agent-year/blob/main/web/fonts/LICENSE).
