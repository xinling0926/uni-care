#!/usr/bin/env python3
"""
Stop hook script: reads /tmp/unicare_new_issues.json and appends to 測試報告.docx.
Claude writes to the staging file after fixing an issue; this script picks it up.
"""
import json
import sys
import os
from pathlib import Path

PROJECT_ROOT = Path(os.environ.get("CLAUDE_PROJECT_DIR") or Path(__file__).resolve().parent.parent)
STAGING = Path("/tmp/unicare_new_issues.json")
REPORT  = PROJECT_ROOT / "docs" / "測試報告.docx"

def main():
    if not STAGING.exists():
        sys.exit(0)

    try:
        issues = json.loads(STAGING.read_text(encoding="utf-8"))
    except Exception as e:
        print(json.dumps({"systemMessage": f"⚠️ update_report.py: 無法讀取暫存檔 — {e}"}))
        sys.exit(0)

    if not issues:
        STAGING.unlink(missing_ok=True)
        sys.exit(0)

    try:
        from docx import Document
        from docx.shared import Cm
        from datetime import date

        doc = Document(str(REPORT))

        headers = ["問題名稱", "發生階段", "錯誤訊息", "根本原因", "解決方式", "狀態"]

        for issue in issues:
            doc.add_heading(f'#{issue.get("title", "新問題")}', level=2)
            table = doc.add_table(rows=len(headers), cols=2)
            table.style = "Table Grid"
            fields = ["title", "stage", "error", "cause", "solution", "status"]
            for j, (header, field) in enumerate(zip(headers, fields)):
                row = table.rows[j]
                row.cells[0].text = header
                row.cells[0].paragraphs[0].runs[0].bold = True
                row.cells[1].text = str(issue.get(field, ""))
                row.cells[0].width = Cm(3)
                row.cells[1].width = Cm(13)
            doc.add_paragraph("")

        # Update last-modified date in second paragraph
        today = date.today().isoformat()
        if len(doc.paragraphs) > 1:
            para = doc.paragraphs[1]
            if "最後更新" in para.text:
                for run in para.runs:
                    if "最後更新" in run.text:
                        run.text = f"最後更新：{today}　環境：macOS / Python 3.9 / Next.js 14 / Supabase"
                        break

        doc.save(str(REPORT))
        STAGING.unlink(missing_ok=True)

        names = [i.get("title", "?") for i in issues]
        print(json.dumps({"systemMessage": f"✅ 測試報告已更新：{', '.join(names)}"}))

    except Exception as e:
        print(json.dumps({"systemMessage": f"⚠️ update_report.py 失敗 — {e}"}))

if __name__ == "__main__":
    main()
