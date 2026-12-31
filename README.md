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

## Use Supabase for the data
1. Make a Supabase project, press Connect, copy the **Transaction pooler** URL and put your database password in it.
2. Set it as `DATABASE_URL`. The tables are created on the first start. Without it the app uses the local SQLite file.
3. On a live host also set `HTTPS=1` and a long random `SECRET_KEY`, and leave `DEMO` unset.
