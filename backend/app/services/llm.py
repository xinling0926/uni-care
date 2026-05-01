import json
import hashlib
import time
import asyncio
import google.generativeai as genai
from google.api_core import retry as api_retry
from app.core.config import get_settings

settings = get_settings()
genai.configure(api_key=settings.gemini_api_key)
_model = genai.GenerativeModel("gemini-2.5-flash")
_no_retry = {"retry": api_retry.AsyncRetry(predicate=lambda _: False)}

# 解析結果快取（key=輸入 md5，value=(result, expiry)）
_parse_cache: dict[str, tuple[dict, float]] = {}
_PARSE_TTL = 1800  # 30 分鐘

# 全域速率限制：每 6 秒最多 1 次（10 RPM）
_last_call_time: float = 0.0
_rate_lock = asyncio.Lock()

async def _call_model(prompt: str) -> str:
    global _last_call_time
    async with _rate_lock:
        elapsed = time.time() - _last_call_time
        if elapsed < 6:
            await asyncio.sleep(6 - elapsed)
        _last_call_time = time.time()
    response = await _model.generate_content_async(prompt, request_options=_no_retry)
    return response.text.strip()

FOOD_PARSE_SYSTEM = """你是 Uni-Care 的飲食紀錄解析員，服務需要嚴格飲食控管的長照家庭。
根據照護者的描述，輸出符合以下 JSON schema 的結果。
若無法識別某食物的營養素，該欄位設為 null，並將 confidence 設為 "low"。
不可猜測或捏造數值。參考台灣衛福部食品營養成分資料庫。

輸出 JSON（不要加 markdown）:
{
  "items": [{"food_name":string,"quantity_desc":string|null,"quantity_g":number|null,"calories_kcal":number|null,"sodium_mg":number|null,"potassium_mg":number|null,"phosphorus_mg":number|null,"water_ml":number|null,"is_flagged":false}],
  "totals": {"calories_kcal":number|null,"sodium_mg":number|null,"potassium_mg":number|null,"phosphorus_mg":number|null,"water_ml":number|null,"protein_g":number|null,"fat_g":number|null,"carbs_g":number|null},
  "confidence": "high"|"medium"|"low",
  "warnings": [string]
}"""

OCR_PARSE_SYSTEM = """你是營養標示解析員。以下是從包裝食品營養成分表 OCR 擷取的文字。
請識別並輸出以下 JSON（不要加 markdown），欄位單位均為每份（per serving）。若某欄位找不到，設為 null。
{"serving_size_g":number|null,"calories_kcal":number|null,"protein_g":number|null,"fat_g":number|null,"carbs_g":number|null,"sodium_mg":number|null,"potassium_mg":number|null,"phosphorus_mg":number|null,"confidence":"high"|"medium"|"low"}"""

TRANSLATE_SYSTEM = """你是 Uni-Care 的照護助理，請將以下今日剩餘營養素額度，轉化為照護者能直接執行的簡短建議（每項不超過 20 字）。
語氣溫暖、具體，使用台灣日常用語。
輸出 JSON（不要加 markdown）: {"tips":[{"nutrient":string,"suggestion":string}]}"""


async def parse_food_text(raw_input: str) -> dict:
    key = hashlib.md5(raw_input.lower().strip().encode()).hexdigest()
    cached = _parse_cache.get(key)
    if cached and time.time() < cached[1]:
        return cached[0]
    text = await _call_model(f"{FOOD_PARSE_SYSTEM}\n\n照護者描述：{raw_input}")
    result = json.loads(text)
    _parse_cache[key] = (result, time.time() + _PARSE_TTL)
    return result


async def parse_ocr_text(raw_text: str) -> dict:
    key = hashlib.md5(raw_text.lower().strip().encode()).hexdigest()
    cached = _parse_cache.get(key)
    if cached and time.time() < cached[1]:
        return cached[0]
    text = await _call_model(f"{OCR_PARSE_SYSTEM}\n\nOCR 文字：{raw_text}")
    result = json.loads(text)
    _parse_cache[key] = (result, time.time() + _PARSE_TTL)
    return result


PRESCRIPTION_PARSE_SYSTEM = """你是 Uni-Care 的藥品處方解析員。以下是從藥單（處方箋）OCR 擷取的文字。
請識別藥品清單並輸出以下 JSON（不要加 markdown）。若某欄位無法識別，設為 null。
服藥時間請依照藥單推測，格式為 HH:MM，預設為 "08:00"。
{"medications":[{"name":string,"dosage_desc":string|null,"schedule_times":["08:00"],"doses_per_day":number|null,"notes":string|null}],"confidence":"high"|"medium"|"low"}"""


async def parse_prescription_text(raw_text: str) -> dict:
    key = hashlib.md5(("rx:" + raw_text.lower().strip()).encode()).hexdigest()
    cached = _parse_cache.get(key)
    if cached and time.time() < cached[1]:
        return cached[0]
    text = await _call_model(f"{PRESCRIPTION_PARSE_SYSTEM}\n\nOCR 文字：{raw_text}")
    result = json.loads(text)
    _parse_cache[key] = (result, time.time() + _PARSE_TTL)
    return result


async def translate_budget(remaining: dict) -> dict:
    prompt = f"{TRANSLATE_SYSTEM}\n\n今日剩餘額度（mg/ml/kcal）：{json.dumps(remaining, ensure_ascii=False)}"
    return json.loads(await _call_model(prompt))


async def generate_daily_summary(records_text: str) -> str:
    return await _call_model(f"你是 Uni-Care 的照護助理。請用溫暖繁體中文，以 2-3 句話總結今日飲食狀況：\n{records_text}")
