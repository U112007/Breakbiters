# BreakBiters

Campus food ordering and queue-management prototype built with Python and Streamlit.

## Run locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
streamlit run app.py
```

## Included in this prototype

- College-domain email format check (`@iiitm.ac.in`)
- Password hashing with bcrypt
- Basic repeated-login lockout
- Student menu and cart
- Order placement and order history
- Staff/admin order status dashboard
- Basic reward points after an order is marked collected
- Security event log for admin accounts

## Important limitations before real deployment

This is a hackathon MVP, not a production-ready campus service.

1. Email domain checking does not prove mailbox ownership. Add OTP or signed email-link verification before real use.
2. The first registered account is a student. A trusted operator must provision staff/admin roles through a controlled setup process; do not expose role assignment to users.
3. Add CSRF/session hardening, rate limiting at the hosting layer, secure cookies, backups, monitoring, dependency scanning and a professional security review.
4. Use PostgreSQL for concurrent multi-user production use and add database migrations.
5. Do not collect precise location in this prototype. Walking-time estimates can be added with explicit consent and minimal retention.
6. Do not accept real payments or store payment credentials.
7. Get written approval from the institute and cafeteria, and review applicable privacy and data-protection requirements before collecting real student data.

## Admin provisioning

For this prototype, create the first account normally. To provision a staff/admin account for local testing, use a trusted local Python shell and update the role in the SQLite database. Never expose this operation in the public UI.

Example:

```python
import sqlite3
db = sqlite3.connect("breakbiters.db")
db.execute("UPDATE users SET role='admin' WHERE email=?", ("your_verified_admin@iiitm.ac.in",))
db.commit()
db.close()
```

Only do this on a local test database and only for an authorized administrator.
