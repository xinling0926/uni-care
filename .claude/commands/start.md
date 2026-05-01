Start the Uni-Care development environment.

Execute the following steps in order:

## 1. 確認環境變數
Check that backend `.env` and frontend `.env.local` exist:
```bash
ls /Users/zhangcaili/www/uni-care/backend/.env
ls /Users/zhangcaili/www/uni-care/frontend/.env.local
```
If either is missing, copy from the `.env.example` and fill in the values before continuing.

## 2. 安裝後端依賴
```bash
cd /Users/zhangcaili/www/uni-care/backend && pip install -r requirements.txt
```

## 3. 執行資料庫 Migration
```bash
cd /Users/zhangcaili/www/uni-care/backend && psql $DATABASE_URL -f migrations/001_initial.sql
```

## 4. 啟動後端（背景執行）
```bash
cd /Users/zhangcaili/www/uni-care/backend && uvicorn app.main:app --reload --port 8000
```
API 文件：http://localhost:8000/docs

## 5. 安裝前端依賴
```bash
cd /Users/zhangcaili/www/uni-care/frontend && npm install
```

## 6. 啟動前端
```bash
cd /Users/zhangcaili/www/uni-care/frontend && npm run dev
```
前端：http://localhost:3000

## 注意事項
- PostgreSQL 與 Redis 必須先啟動（Supabase / Upstash 雲端服務可略過本機啟動）
- VAPID 金鑰可用 `npx web-push generate-vapid-keys` 產生
- OCR 需要 Google Cloud Vision 服務帳號 JSON 金鑰
