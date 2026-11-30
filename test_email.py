
import os
import resend
from dotenv import load_dotenv

load_dotenv()

api_key = os.getenv("RESEND_API_KEY")

if not api_key:
    raise ValueError("RESEND_API_KEY was not found in .env")

resend.api_key = api_key

email = {
    "from": "LicenseTrack Test <onboarding@resend.dev>",
    "to": ["delivered@resend.dev"],
    "subject": "LicenseTrack email test",
    "text": (
        "Success! LicenseTrack has connected to Resend. "
        "This is a test email, not an actual LTO reminder."
    ),
}

try:
    result = resend.Emails.send(email)
    print("Email request accepted by Resend.")
    print("Response:", result)
except Exception as error:
    print("Email test failed.")
    print(error)
