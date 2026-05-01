from google.cloud import vision
from google.oauth2 import service_account
from app.core.config import get_settings
import os

settings = get_settings()


async def extract_text_from_image(image_bytes: bytes) -> str:
    creds_path = settings.google_cloud_credentials
    if creds_path and os.path.isfile(creds_path):
        credentials = service_account.Credentials.from_service_account_file(
            creds_path, scopes=["https://www.googleapis.com/auth/cloud-vision"]
        )
        client = vision.ImageAnnotatorClient(credentials=credentials)
    else:
        raise RuntimeError("GOOGLE_CLOUD_CREDENTIALS 未設定或檔案不存在，無法使用 OCR 功能")
    image = vision.Image(content=image_bytes)
    response = client.text_detection(image=image)
    if response.error.message:
        raise RuntimeError(f"Vision API error: {response.error.message}")
    return response.full_text_annotation.text if response.full_text_annotation else ""
