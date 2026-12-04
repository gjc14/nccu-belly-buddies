# Belly Buddy（政大揪團吃飯）
Belly Buddy 是以政大學生為情境的揪團吃飯網站。使用者可瀏覽目前的飯局房間、查看餐廳、加入或管理自己的揪團，並透過電子郵件登入。這份程式碼是 [gjc14/nccu-belly-buddies](https://github.com/gjc14/nccu-belly-buddies) 的個人 fork；本 fork 的部署與資料庫應與原專案分開。
**目前部署網址：** [nccu-belly-buddies.vercel.app](https://nccu-belly-buddies.vercel.app)（登入頁已上線；寄件服務與登入流程仍待配置驗證）。

## 技術架構
- React Router v7（TypeScript、Node.js）、Tailwind CSS、shadcn/ui
- PostgreSQL、Drizzle ORM
- Better Auth 驗證、Resend 郵件
- 從 Papa 範本延伸；範本的管理介面、物件儲存、Turnstile 與 AI 整合仍保留在程式碼中，部分功能需要額外服務與設定。
## 本機啟動
需要 Node.js 20 以上、npm，以及**自己控制**的 PostgreSQL 資料庫。不要使用原團隊的連線字串或寄件金鑰。
```bash
git clone https://github.com/nanachen00/nccu-belly-buddies.git
cd nccu-belly-buddies
npm ci
cp .env.example .env
# 編輯 .env，填入自己的服務設定
npm run db:push
npm run dev
```
預設在 http://localhost:5173 開啟。首頁的 loader 會查詢資料庫，因此資料庫連線與 schema 必須先備妥。`npm run db:push` 會修改目標資料庫結構，只能指向自己的資料庫。`npm run init` 還包含範本的物件儲存、管理員及其他初始化腳本；要使用這條指令，先配置相應服務並確認腳本要寫入的資料。
## 環境變數
從 [.env.example](.env.example) 複製成不提交的 `.env`。在 Vercel 則於自己的專案設定中配置相同名稱。以 `VITE_` 開頭的值可能出現在瀏覽器，請勿把密碼或私密金鑰放入其中。
| 名稱 | 用途 |
| --- | --- |
| `DATABASE_URL` | 自己的 PostgreSQL 連線字串；serverless 部署建議使用供應商的 pooled URL。 |
| `AUTH_SECRET` | Better Auth 的隨機簽章密鑰；各環境獨立產生並保密。 |
| `VITE_BASE_URL` | 本機 `http://localhost:5173`；部署後改為自己的 HTTPS 網址。 |
| `APP_NAME` | 顯示用名稱，例如 `Belly Buddy`。 |
| `AUTH_EMAIL` | 自己的、已獲郵件服務驗證的寄件地址。 |
| `RESEND_API_KEY` | 自己的 Resend API 金鑰，用於驗證郵件。 |
| `VITE_TURNSTILE_SITE_KEY`、`TURNSTILE_SECRET_KEY` | 若啟用 Cloudflare Turnstile，分別填入公開 site key 與伺服器端私密 key。 |
| `BUCKET_NAME`、`OBJECT_STORAGE_ACCESS_KEY_ID`、`OBJECT_STORAGE_SECRET_ACCESS_KEY`、`OBJECT_STORAGE_ACCOUNT_ID` | 使用範本的物件儲存／初始化功能時配置自己的 R2 資源。 |
| `GOOGLE_GENERATIVE_AI_API_KEY`、`OPENAI_API_KEY`、`ANTHROPIC_API_KEY` | 只有使用範本的 AI 功能時才配置自己的金鑰。 |
可用 `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` 產生 `AUTH_SECRET`。不要把 `.env`、資料庫密碼或金鑰提交到 GitHub。
## 獨立部署
1. 在**自己的 Vercel 帳號／團隊**匯入 `nanachen00/nccu-belly-buddies`，確認 Git repository 指向這個 fork，不要建立到別人的 GitHub 帳號或沿用原團隊專案。
2. 準備自己的 PostgreSQL（例如新的 Neon project），用自己的 `DATABASE_URL` 執行 `npm run db:push`。
3. 在自己的郵件服務設定並驗證寄件網域或地址，將 `AUTH_EMAIL` 與 `RESEND_API_KEY` 設在 Vercel。一般公開測試需要可寄給測試者的已驗證寄件來源。
4. 設定 `AUTH_SECRET`、`APP_NAME`、`VITE_BASE_URL` 等環境變數，建置後確認首頁、登入郵件、加入房間等流程。部署完成後再實際測試登入郵件與加入房間。
`npm run build` 建置、`npm run start` 啟動 Node 伺服器、`npm run typecheck` 檢查型別。部署平台需支援此 React Router 伺服器端應用；單純靜態網站託管不能執行資料庫 loader。

`npm test` 使用程序內的 PostgreSQL 測試資料庫與假的登入工作階段，驗證搜尋、入團、
房主管理、餐廳編輯、檢舉及升級腳本，不讀取正式資料庫或寄送郵件。
## Docker（自架 Node 版）

Docker 將同一套 React Router 伺服器與前端靜態檔一起打包，不包含 PostgreSQL，
也不是推送 GitHub 或部署 Vercel 的必要步驟。若要在本機以容器方式啟動：

```bash
docker build --build-arg VITE_BASE_URL=http://localhost:3000 -t belly-buddy .
docker run --rm -p 127.0.0.1:3000:3000 --env-file .env belly-buddy
```

容器使用獨立的 PostgreSQL 連線。請在 `.env` 設定 `VITE_BASE_URL=http://localhost:3000`
和可從容器連到的 `DATABASE_URL`。容器內的 `localhost` 指容器本身，不是主機。
上線時，建置參數和執行環境的 `VITE_BASE_URL` 都用正式 HTTPS 網址；資料庫、OTP 金鑰
只注入執行中的容器，不作為建置參數。先依下節更新自己的資料庫 schema。

## 更新既有部署

既有資料庫可使用 [20261204-room-moderation.sql](scripts/db/20261204-room-moderation.sql)
做定向升級，不必對正式環境執行整份 schema 差異同步。它只會建立 `room_report` 表與索引，
並將飯局對餐廳的外鍵由連帶刪除改為限制刪除。不會清除既有飯局或成員。
[20261204-otp-resend.sql](scripts/db/20261204-otp-resend.sql) 則讓同一登入 Email
只保留最新一組驗證碼，不會更動帳號或工作階段。
[20261204-auth-team-schema.sql](scripts/db/20261204-auth-team-schema.sql)
補上新版 Better Auth 所需的團隊欄位與資料表，並保留既有的有效團隊成員關係。

先在**自己控制的測試資料庫**驗證，再於正式上線前對已核對的目標資料庫執行。
可使用資料庫管理介面的 SQL 編輯器；如果 `psql` 已指向正確目標，也可以執行：

```bash
psql --set ON_ERROR_STOP=on --file scripts/db/20261204-room-moderation.sql
psql --set ON_ERROR_STOP=on --file scripts/db/20261204-otp-resend.sql
psql --set ON_ERROR_STOP=on --file scripts/db/20261204-auth-team-schema.sql
```

這些腳本各自以交易套用，在符合舊版或新版預期結構的資料庫上可以重跑。
新資料庫仍依「本機啟動」一節，用 `npm run db:push` 建立完整結構。
房主權限以飯局的 `creator_id` 為準，舊的成員角色不會賦予刪房權限；
如曾使用舊版的房主移交，請核對受影響房間的現任房主。

登入後可透過飯局網址開啟詳情並送出檢舉，管理員可在 `/admin/reports` 查看並
標記為已處理。飯局日期和時間依台灣時區輸入。

## 來源與授權
原專案：[gjc14/nccu-belly-buddies](https://github.com/gjc14/nccu-belly-buddies)。本 fork 保留原始提交歷史與 [LICENSE](LICENSE)；這裡的開發與部署不會修改原始 repository。
