import os
from datetime import date, datetime, timezone
from html import escape

import streamlit as st
from dotenv import load_dotenv
from supabase import create_client

from reminders import send_reminder

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

st.set_page_config(page_title="LicenseTrack", page_icon="📋", layout="wide")

# ------------------------------------------------------------------
# Look and feel
# ------------------------------------------------------------------
st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;700&family=Source+Sans+3:wght@400;600&display=swap');

:root {
  --ink:#14202B; --muted:#5B6B78; --line:#DDE3E8; --paper:#FFFFFF;
  --teal:#0F5C5A; --red:#B8321C; --amber:#C98A00; --blue:#2F6F9F; --green:#2E7D5B;
}
html, body, .stApp, [class*="css"] { font-family:'Source Sans 3', sans-serif; color:var(--ink); }
h1,h2,h3,.lt-brand,.lt-days { font-family:'Bricolage Grotesque', sans-serif !important; letter-spacing:-0.01em; }
#MainMenu, footer, [data-testid="stHeader"] { display:none; }
.block-container { padding-top:1.6rem; max-width:1150px; }

.lt-brand { font-size:1.6rem; font-weight:700; color:var(--teal); }
.lt-sub { color:var(--muted); margin-top:-0.2rem; }

/* summary strip */
.lt-strip { display:grid; grid-template-columns:repeat(4,1fr); gap:0; background:var(--paper);
  border:1px solid var(--line); border-radius:10px; overflow:hidden; margin:1rem 0 1.4rem; }
.lt-stat { padding:1rem 1.2rem; border-left:1px solid var(--line); border-top:4px solid var(--c); }
.lt-stat:first-child { border-left:none; }
.lt-stat b { display:block; font-family:'Bricolage Grotesque'; font-size:2rem; line-height:1.1; color:var(--c); }
.lt-stat span { color:var(--muted); font-size:.95rem; }

/* deadline rows */
.lt-row { display:flex; align-items:center; gap:1.1rem; background:var(--paper);
  border:1px solid var(--line); border-left:6px solid var(--c); border-radius:8px;
  padding:.8rem 1.1rem; }
.lt-days { min-width:84px; text-align:center; color:var(--c); font-weight:700; font-size:1.7rem; line-height:1; }
.lt-days small { display:block; font-family:'Source Sans 3'; font-weight:600; font-size:.78rem; color:var(--muted); margin-top:.25rem; }
.lt-main { flex:1; }
.lt-main strong { font-size:1.05rem; }
.lt-main div { color:var(--muted); font-size:.93rem; }
.lt-pill { font-size:.82rem; font-weight:600; color:var(--c); border:1px solid var(--c); border-radius:99px; padding:.15rem .7rem; white-space:nowrap; }

/* controls */
.stButton button, .stFormSubmitButton button { border-radius:8px; font-weight:600; }
[data-baseweb="tab-list"] { gap:.4rem; border-bottom:1px solid var(--line); }
[data-testid="stForm"] { background:var(--paper); border:1px solid var(--line); border-radius:10px; }
@media (max-width:700px){ .lt-strip{grid-template-columns:repeat(2,1fr);} .lt-row{flex-wrap:wrap;} }
</style>
""", unsafe_allow_html=True)


# ------------------------------------------------------------------
# Supabase + auth
# ------------------------------------------------------------------
def create_supabase_client():
    if not SUPABASE_URL or not SUPABASE_KEY:
        st.error("Supabase credentials are missing. Add SUPABASE_URL and SUPABASE_KEY to your .env file.")
        st.stop()
    return create_client(SUPABASE_URL, SUPABASE_KEY)


supabase = create_supabase_client()


def logout():
    for key in ("access_token", "refresh_token", "user_email"):
        st.session_state.pop(key, None)
    st.rerun()


def get_data(table_name):
    return supabase.table(table_name).select("*").execute().data or []


if "access_token" not in st.session_state:
    st.session_state.access_token = None

if not st.session_state.access_token:
    _, mid, _ = st.columns([1, 1.2, 1])
    with mid:
        st.markdown('<div class="lt-brand" style="margin-top:4rem">📋 LicenseTrack</div>'
                    '<div class="lt-sub">Know which Licences to Operate expire next, and tell your clients before they do.</div>',
                    unsafe_allow_html=True)
        with st.form("login_form"):
            login_email = st.text_input("Email address")
            password = st.text_input("Password", type="password")
            login_clicked = st.form_submit_button("Sign in", type="primary", use_container_width=True)

        if login_clicked:
            try:
                response = supabase.auth.sign_in_with_password(
                    {"email": login_email.strip(), "password": password})
                session = response.session
                if session:
                    st.session_state.access_token = session.access_token
                    st.session_state.refresh_token = session.refresh_token
                    st.session_state.user_email = login_email.strip()
                    st.rerun()
                else:
                    st.error("Sign-in failed. Try again.")
            except Exception:
                st.error("Could not sign in. Check your email and password.")
    st.stop()

try:
    response = supabase.auth.set_session(
        st.session_state.access_token, st.session_state.refresh_token)
    if response.session:
        st.session_state.access_token = response.session.access_token
        st.session_state.refresh_token = response.session.refresh_token
except Exception:
    logout()


# ------------------------------------------------------------------
# Data
# ------------------------------------------------------------------
try:
    companies = get_data("companies")
    branches = get_data("branches")
    lto_records = get_data("lto_records")
except Exception:
    st.error("Could not load records. Check your database security policies and this user's profile.")
    st.stop()

company_by_id = {c["id"]: c for c in companies}
branch_by_id = {b["id"]: b for b in branches}
lto_by_branch = {r["branch_id"]: r for r in lto_records}
today = date.today()

BUCKETS = {  # key: (label, colour)
    "expired": ("Expired", "var(--red)"),
    "soon": ("Within 30 days", "var(--amber)"),
    "upcoming": ("Within 90 days", "var(--blue)"),
    "ok": ("More than 90 days", "var(--green)"),
    "cancelled": ("Cancelled", "var(--muted)"),
}


def bucket_for(days_left, status):
    if status == "cancelled":
        return "cancelled"
    if days_left < 0:
        return "expired"
    if days_left <= 30:
        return "soon"
    if days_left <= 90:
        return "upcoming"
    return "ok"


items = []
for rec in lto_records:
    branch = branch_by_id.get(rec["branch_id"], {})
    company = company_by_id.get(branch.get("company_id"), {})
    days_left = (date.fromisoformat(rec["expiry_date"]) - today).days
    items.append({
        "rec": rec, "branch": branch, "company": company,
        "days": days_left, "bucket": bucket_for(days_left, rec["renewal_status"]),
    })
items.sort(key=lambda i: i["rec"]["expiry_date"])
count = lambda key: sum(1 for i in items if i["bucket"] == key)


# ------------------------------------------------------------------
# Header + summary
# ------------------------------------------------------------------
left, right = st.columns([6, 1])
with left:
    st.markdown('<div class="lt-brand">📋 LicenseTrack</div>', unsafe_allow_html=True)
    st.markdown(f'<div class="lt-sub">Signed in as {escape(st.session_state.get("user_email", ""))}'
                f' · {len(companies)} companies · {len(branches)} branches</div>', unsafe_allow_html=True)
with right:
    if st.button("Sign out", use_container_width=True):
        logout()

st.markdown(f"""
<div class="lt-strip">
  <div class="lt-stat" style="--c:var(--red)"><b>{count('expired')}</b><span>Expired</span></div>
  <div class="lt-stat" style="--c:var(--amber)"><b>{count('soon')}</b><span>Expire within 30 days</span></div>
  <div class="lt-stat" style="--c:var(--blue)"><b>{count('upcoming')}</b><span>Expire in 31–90 days</span></div>
  <div class="lt-stat" style="--c:var(--green)"><b>{count('ok')}</b><span>More than 90 days left</span></div>
</div>
""", unsafe_allow_html=True)

deadlines_tab, clients_tab, lto_tab = st.tabs(["Deadlines", "Companies and branches", "Update LTO"])


# ------------------------------------------------------------------
# Deadlines
# ------------------------------------------------------------------
with deadlines_tab:
    if not items:
        st.info("No LTO records yet. Register a company and a branch, then enter the LTO expiry date.")
    else:
        filter_options = ["All", "Expired", "Within 30 days", "Within 90 days"]
        choice = st.segmented_control("Show", filter_options, default="All", label_visibility="collapsed")
        wanted = {
            "Expired": {"expired"},
            "Within 30 days": {"expired", "soon"},
            "Within 90 days": {"expired", "soon", "upcoming"},
        }.get(choice)

        shown = [i for i in items if wanted is None or i["bucket"] in wanted]
        if not shown:
            st.success("Nothing in this range. Every branch is clear.")

        for item in shown:
            rec, branch, company = item["rec"], item["branch"], item["company"]
            label, colour = BUCKETS[item["bucket"]]
            days = item["days"]
            big = "—" if item["bucket"] == "cancelled" else str(abs(days))
            small = ("cancelled" if item["bucket"] == "cancelled"
                     else "days overdue" if days < 0 else "today" if days == 0 else "days left")
            ref = escape(rec.get("lto_reference") or "no reference")
            row_col, btn_col = st.columns([6, 1.3], vertical_alignment="center")
            with row_col:
                st.markdown(f"""
                <div class="lt-row" style="--c:{colour}">
                  <div class="lt-days">{big}<small>{small}</small></div>
                  <div class="lt-main">
                    <strong>{escape(company.get('company_name', 'Unknown company'))} · {escape(branch.get('branch_name', ''))}</strong>
                    <div>Expires {rec['expiry_date']} · {ref}</div>
                  </div>
                  <span class="lt-pill">{escape(rec['renewal_status'].replace('_', ' '))}</span>
                </div>""", unsafe_allow_html=True)
            with btn_col:
                if item["bucket"] in ("expired", "soon"):
                    if st.button("Email reminder", key=f"mail_{rec['id']}", use_container_width=True):
                        to_email = company.get("email")
                        if not to_email:
                            st.error("This company has no email address.")
                        else:
                            try:
                                send_reminder(to_email, company["company_name"],
                                              branch.get("branch_name", ""), rec["expiry_date"], days)
                                st.toast(f"Reminder sent to {to_email}")
                            except Exception as error:
                                st.error(f"Email not sent: {error}")


# ------------------------------------------------------------------
# Companies and branches
# ------------------------------------------------------------------
with clients_tab:
    col_a, col_b = st.columns(2)

    with col_a:
        st.subheader("Add a company")
        with st.form("company_form", clear_on_submit=True):
            company_name = st.text_input("Company name *", placeholder="e.g. Remi Station Limited")
            contact_name = st.text_input("Contact person")
            phone = st.text_input("Phone number")
            company_email = st.text_input("Email address (reminders go here)")
            company_saved = st.form_submit_button("Save company", type="primary")

        if company_saved:
            if not company_name.strip():
                st.error("Enter the company name.")
            else:
                try:
                    supabase.table("companies").insert({
                        "company_name": company_name.strip(),
                        "contact_name": contact_name.strip() or None,
                        "phone": phone.strip() or None,
                        "email": company_email.strip() or None,
                    }).execute()
                    st.rerun()
                except Exception as error:
                    st.error(f"Could not save company: {error}")

    with col_b:
        st.subheader("Add a branch")
        if not companies:
            st.info("Add a company first, then register its branches here.")
        else:
            company_options = {c["company_name"]: c["id"] for c in companies}
            with st.form("branch_form", clear_on_submit=True):
                selected_company = st.selectbox("Company *", list(company_options.keys()))
                branch_name = st.text_input("Branch name *", placeholder="e.g. Ikeja")
                address = st.text_input("Branch address")
                branch_saved = st.form_submit_button("Save branch", type="primary")

            if branch_saved:
                if not branch_name.strip():
                    st.error("Enter the branch name.")
                else:
                    try:
                        supabase.table("branches").insert({
                            "company_id": company_options[selected_company],
                            "branch_name": branch_name.strip(),
                            "address": address.strip() or None,
                        }).execute()
                        st.rerun()
                    except Exception as error:
                        st.error("Could not save branch. This company may already have a branch "
                                 f"with that name. Details: {error}")


# ------------------------------------------------------------------
# Update LTO
# ------------------------------------------------------------------
with lto_tab:
    st.subheader("Add or renew a branch's LTO")

    if not branches:
        st.info("Register a branch first.")
    else:
        branch_options = {
            f"{company_by_id.get(b['company_id'], {}).get('company_name', 'Unknown company')} — {b['branch_name']}": b["id"]
            for b in branches
        }
        selected_branch = st.selectbox("Branch *", list(branch_options.keys()))
        branch_id = branch_options[selected_branch]
        existing = lto_by_branch.get(branch_id, {})

        if existing:
            st.info("This branch already has an LTO. Saving updates it.")

        status_options = ["active", "renewal_in_progress", "expired", "cancelled"]
        current = existing.get("renewal_status", "active")

        # key includes the branch so fields reset when you switch branch
        with st.form(f"lto_form_{branch_id}"):
            lto_reference = st.text_input("LTO reference number", value=existing.get("lto_reference") or "")
            issue_date = st.date_input("Issue date (optional)", value=None)
            expiry_date = st.date_input(
                "Expiry date *",
                value=date.fromisoformat(existing["expiry_date"]) if existing else today,
            )
            renewal_status = st.selectbox(
                "Renewal status", status_options,
                index=status_options.index(current) if current in status_options else 0,
            )
            lto_saved = st.form_submit_button("Save LTO", type="primary")

        if lto_saved:
            payload = {
                "branch_id": branch_id,
                "lto_reference": lto_reference.strip() or None,
                "issue_date": issue_date.isoformat() if issue_date else None,
                "expiry_date": expiry_date.isoformat(),
                "renewal_status": renewal_status,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
            try:
                supabase.table("lto_records").upsert(payload, on_conflict="branch_id").execute()
                st.rerun()
            except Exception as error:
                st.error(f"Could not save LTO record: {error}")
