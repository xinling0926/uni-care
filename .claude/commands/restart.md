重啟 Uni-Care 後端與前端服務。

Execute the following steps in order:

## 1. 停止現有服務
```bash
pkill -f "uvicorn app.main:app" 2>/dev/null && echo "Backend stopped" || echo "Backend was not running"
pkill -f "next dev" 2>/dev/null && echo "Frontend stopped" || echo "Frontend was not running"
sleep 1
```

## 2. 啟動後端（背景執行）
```bash
cd "$CLAUDE_PROJECT_DIR/backend" && uvicorn app.main:app --reload --port 8000
```
API 文件：http://localhost:8000/docs

> 若 `uvicorn` 不在 PATH 中，請先啟用 venv（如 `source .venv/bin/activate`）或安裝為使用者套件。

## 3. 啟動前端（背景執行）
```bash
cd "$CLAUDE_PROJECT_DIR/frontend" && npm run dev
```
前端：http://localhost:3000

## 4. 確認服務狀態
```bash
sleep 6
curl -s -o /dev/null -w "Backend  HTTP %{http_code}\n" http://localhost:8000/docs
curl -s -o /dev/null -w "Frontend HTTP %{http_code}\n" http://localhost:3000
```
Backend 回傳 200、Frontend 回傳 200 或 307 表示正常。

## 注意事項
- Log 輸出分別在 `/tmp/unicare_backend.log` 與 `/tmp/unicare_frontend.log`
