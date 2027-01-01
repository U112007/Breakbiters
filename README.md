# BreakBiters

## Run on a Mac
    pip3 install -r requirements.txt
    cp .env.example .env        # then edit .env (keep an existing one)
    python3 app.py

Open http://127.0.0.1:5000. (If port 5000 is busy, AirPlay uses it: run `PORT=8000 python3 app.py`.)
With DEMO=1 the email codes appear in the Terminal.

## Roles
- Customer: any @iiitm.ac.in email.
- Admin: emails in ADMIN_EMAILS. Accepts and finishes orders, blocks customers, asks to unblock.
- Modifier: emails in MODIFIER_EMAILS. Sees alerts, blocks, unblocks and deletes accounts.
Staff create their account on the same sign up page.

## Menu
Edit menu.json, put photos in static/, restart. The menu is cached.

## Before real use
- Set DEMO off, add a Gmail app password, host on https and set HTTPS=1.
- UPI payments are NOT verified automatically. With Manual approval ON, the Modifier checks the money
  and presses Complete transaction. With it OFF, the Admin must check the reference before accepting.
- Use a real server such as gunicorn or waitress, with one process.

## Test
    python3 test_auth.py && node test_motion.js

## Go live on Vercel with Supabase
1. Supabase: make a project, press Connect, copy the **Transaction pooler** URL and put your database password in it.
2. Vercel: Add New > Project, import this repository.
3. Add these environment variables: `DATABASE_URL`, `SECRET_KEY` (long random text), `ADMIN_EMAILS`,
   `MODIFIER_EMAILS`, `SMTP_USER`, `SMTP_PASSWORD`, `UPI_ID` (optional). Do not set `DEMO`.
4. Deploy. The tables are created on the first visit.

The 60 requests per minute limit is counted per server instance, so it is weaker on Vercel.
