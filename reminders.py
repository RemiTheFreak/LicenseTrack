"""Email reminders for LicenseTrack.

- send_reminder(): used by the "Email reminder" button in app.py
- run_daily():     run once a day by a scheduler (python reminders.py)
"""
import os
from datetime import date
from html import escape

import resend
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

# Send a reminder when an LTO is this many days (or fewer) from expiry.
MILESTONES = [60, 30, 14, 7, 1]
FROM_ADDRESS = os.getenv("REMINDER_FROM", "LicenseTrack <onboarding@resend.dev>")


def build_email(company, branch, expiry, days_left):
    if days_left < 0:
        subject = f"OVERDUE: {branch} LTO expired {-days_left} day(s) ago"
        line = f"The LTO for {branch} expired on {expiry}. Renewal is overdue."
    elif days_left == 0:
        subject = f"{branch} LTO expires today"
        line = f"The LTO for {branch} expires today ({expiry})."
    else:
        subject = f"{branch} LTO expires in {days_left} day(s)"
        line = f"The LTO for {branch} expires on {expiry}, in {days_left} day(s)."

    text = f"Hello {company},\n\n{line}\nPlease start the NMDPRA renewal process.\n\nLicenseTrack"
    html = (
        f"<p>Hello {escape(company)},</p><p>{escape(line)}</p>"
        "<p>Please start the NMDPRA renewal process.</p><p>LicenseTrack</p>"
    )
    return subject, text, html


def send_reminder(to_email, company, branch, expiry, days_left):
    api_key = os.getenv("RESEND_API_KEY")
    if not api_key:
        raise ValueError("RESEND_API_KEY is missing from .env")
    resend.api_key = api_key

    subject, text, html = build_email(company, branch, expiry, days_left)
    params = {
        "from": FROM_ADDRESS,
        "to": [to_email],
        "subject": subject,
        "text": text,
        "html": html,
    }
    cc = os.getenv("REMINDER_CC")  # your own address, so you see what went out
    if cc:
        params["cc"] = [cc]
    return resend.Emails.send(params)


def milestone_for(days_left):
    """Which reminder is due? Smallest milestone >= days_left; weekly once overdue."""
    if days_left < 0:
        return -(1 + (-days_left) // 7)  # -1 first week overdue, -2 next, ...
    return min((m for m in MILESTONES if days_left <= m), default=None)


def run_daily():
    # The scheduler has no signed-in user, so it needs the service-role key.
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    today = date.today()

    companies = {c["id"]: c for c in db.table("companies").select("*").execute().data}
    branches = {b["id"]: b for b in db.table("branches").select("*").execute().data}
    records = db.table("lto_records").select("*").execute().data

    sent = skipped = failed = 0
    for rec in records:
        if rec["renewal_status"] == "cancelled":
            continue
        days_left = (date.fromisoformat(rec["expiry_date"]) - today).days
        milestone = milestone_for(days_left)
        if milestone is None:
            continue

        branch = branches.get(rec["branch_id"], {})
        company = companies.get(branch.get("company_id"), {})
        if not company.get("email"):
            skipped += 1
            print(f"No email for {company.get('company_name', '?')} - skipped")
            continue

        already = (
            db.table("reminder_log").select("id")
            .eq("lto_id", rec["id"]).eq("expiry_date", rec["expiry_date"])
            .eq("milestone", milestone).execute().data
        )
        if already:
            continue

        try:
            send_reminder(company["email"], company["company_name"],
                          branch.get("branch_name", ""), rec["expiry_date"], days_left)
            db.table("reminder_log").insert({
                "lto_id": rec["id"], "expiry_date": rec["expiry_date"],
                "milestone": milestone, "sent_to": company["email"],
            }).execute()
            sent += 1
        except Exception as error:
            failed += 1
            print(f"Failed for {branch.get('branch_name')}: {error}")

    print(f"Done. Sent {sent}, skipped {skipped} (no email), failed {failed}.")


if __name__ == "__main__":
    run_daily()
