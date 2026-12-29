# Nescafe pre-order

Students order before the break and collect without queuing.

## Run
    pip install -r requirements.txt
    cp .streamlit/secrets.example.toml .streamlit/secrets.toml   # Windows: copy
    streamlit run app.py

Set ADMIN_EMAIL to your own college email. DEMO shows login codes on screen, so never use it for real users.

## Demo (use two browsers)
1. Student: log in, accept terms, order.
2. Admin: Queue, mark preparing, ready, collected.
3. Student: watch the status change and a token appear.
4. Enter 5 wrong codes on another account to show the lock.

## Logic
Start time = arrival time - cooking time. Orders older than 10 minutes move up.
20 items per 5-minute slot. Lock: 15, 30, 60 minutes and longer.

## Limits
No online payment or GPS. Refresh logs you out. SQLite suits a demo; use a hosted database for launch.
