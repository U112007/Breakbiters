# BreakBiters

## Run on a Mac
    pip3 install -r requirements.txt
    cp .env.example .env        # then edit .env (keep an existing one)
    python3 app.py

The screens are already built into static/app. To change them (needs Node.js 20.19 or newer):

    cd web
    npm install
    npm run build               # then restart python3 app.py

Screen code is in web/src. Python (app.py) still handles login, codes and orders.
Hold the Theme button for 5 seconds for the night scene.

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
    python3 test_auth.py
