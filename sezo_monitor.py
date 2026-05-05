import asyncio
import os
import requests
from telethon import TelegramClient, events
from dotenv import load_dotenv

load_dotenv()

PHONE = os.getenv('TELEGRAM_PHONE')
GROUP_ID = int(os.getenv('TELEGRAM_GROUP_ID'))
SEZO_ID = int(os.getenv('SEZO_USER_ID'))
API_ID = int(os.getenv('TELEGRAM_API_ID'))
API_HASH = os.getenv('TELEGRAM_API_HASH')
SEZO_WEBHOOK = os.getenv('DISCORD_WEBHOOK_URL')
BLOOMBERG_GROUP_ID = 'bloomgerg'
BLOOMBERG_WEBHOOK = 'https://discord.com/api/webhooks/1500928737850560564/77RSuJrJjK2uHSGy2Zaa-0Jqge7dQ--qOhQR4b7u8Ob54ZtKobZ-43EWwCDpph-3UY1d'

tg = TelegramClient('sezo', API_ID, API_HASH)

def send_to_webhook(text, webhook_url, title):
    payload = {
        "embeds": [{
            "title": title,
            "description": text[:2000],
            "color": 35071,
            "footer": {"text": "🤖 Telegram Monitor"}
        }]
    }
    requests.post(webhook_url, json=payload, verify=False)
    print("✨ Discord'a gönderildi!")

@tg.on(events.NewMessage(chats=GROUP_ID))
async def sezo_handler(event):
    if event.sender_id != SEZO_ID:
        return
    text = event.text or ""
    if not text:
        return
    print(f"📨 Sezo: {text[:50]}")
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, lambda: send_to_webhook(text, SEZO_WEBHOOK, "📱 Sezo (Telegram)"))

@tg.on(events.NewMessage(chats=BLOOMBERG_GROUP_ID))
async def bloomberg_handler(event):
    text = event.text or ""
    if not text:
        return
    print(f"📰 Bloomberg: {text[:50]}")
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, lambda: send_to_webhook(text, BLOOMBERG_WEBHOOK, "📰 Bloomberg"))

async def main():
    await tg.start(PHONE)
    print("✅ Telegram bağlandı!")
    print("✨ HAZIR! Mesajlar izleniyor...")
    await tg.run_until_disconnected()

asyncio.run(main())
