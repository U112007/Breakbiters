import hashlib, hmac, secrets, smtplib, sqlite3, ssl, time
from datetime import datetime
from email.message import EmailMessage
from zoneinfo import ZoneInfo

import streamlit as st

import ui

DOMAIN = "@iiitm.ac.in"
MENU = {"Coffee": (20, 2), "Cold coffee": (40, 4), "Maggi": (35, 6), "Sandwich": (45, 5)}  # price, minutes
SLOT_CAP = 20      # items per 5-minute pickup slot
FREE_AT = 5        # tokens needed for one free coffee
ACTIVE = ("Waiting", "Preparing", "Ready")
PLACES = {"Academic block": 2, "Library": 5, "Hostel": 10, "Far or off campus": 20}  # edit for your campus
TOKEN_DAYS = 30
TERMS = """1. Order only for yourself with your own college email.
2. Pay at the counter when you collect.
3. 2 missed pickups pause your ordering.
4. Tokens have no cash value and expire 30 days after your last earned token.
5. Fake logins or misuse can get your account blocked.
6. We store your email and orders only to run this service."""

st.set_page_config(page_title="BreakBiters", page_icon=":material/local_cafe:", layout="centered")


def secret(key, default=""):
    try:
        return st.secrets.get(key, default)
    except FileNotFoundError:
        return default


def run(sql, args=()):
    con = sqlite3.connect("nescafe.db", timeout=10)
    con.row_factory = sqlite3.Row
    try:
        with con:
            return con.execute(sql, args).fetchall()
    finally:
        con.close()


run("""CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY, code TEXT, expires REAL DEFAULT 0,
    sent REAL DEFAULT 0, fails INT DEFAULT 0, locks INT DEFAULT 0, locked_until REAL DEFAULT 0,
    tokens INT DEFAULT 0, noshows INT DEFAULT 0, banned INT DEFAULT 0)""")
run("""CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, email TEXT, item TEXT, qty INT,
    prep INT, arrive REAL, created REAL, status TEXT, free INT)""")


run("CREATE TABLE IF NOT EXISTS extra(email TEXT PRIMARY KEY, accepted REAL DEFAULT 0, earned REAL DEFAULT 0)")


def clock(t):
    return datetime.fromtimestamp(t, ZoneInfo("Asia/Kolkata")).strftime("%I:%M %p")


def user(email):
    rows = run("SELECT * FROM users WHERE email=?", (email,))
    return rows[0] if rows else None


def mail_problem(e):
    if isinstance(e, smtplib.SMTPAuthenticationError):
        return "Gmail rejected the login. SMTP_PASSWORD must be a 16-letter app password for SMTP_USER."
    if isinstance(e, ssl.SSLCertVerificationError):
        return "This Mac could not verify Gmail's certificate. Run 'Install Certificates.command' in your Python folder."
    if isinstance(e, (OSError, smtplib.SMTPServerDisconnected)):
        return "The connection to Gmail was closed or blocked. Try your phone's hotspot."
    return f"Gmail refused the message ({type(e).__name__})."


def send_mail(to, subject, body):
    st.session_state.mail_problem = "SMTP_USER or SMTP_PASSWORD is missing in .streamlit/secrets.toml."
    sender = secret("SMTP_USER").strip()
    password = "".join(secret("SMTP_PASSWORD").split())  # also drops the odd spaces copied from Google
    if not (sender and password):
        return False
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = sender, to, subject
    msg.set_content(body)
    tls = ssl.create_default_context()
    for port in (465, 587):  # some networks block one of the two
        try:
            if port == 465:
                server = smtplib.SMTP_SSL("smtp.gmail.com", port, timeout=10, context=tls)
            else:
                server = smtplib.SMTP("smtp.gmail.com", port, timeout=10)
            with server:
                if port == 587:
                    server.starttls(context=tls)
                server.login(sender, password)
                server.send_message(msg)
            return True
        except (smtplib.SMTPException, OSError, UnicodeError) as e:
            print(f"EMAIL ERROR (port {port}):", type(e).__name__, e)
            st.session_state.mail_problem = mail_problem(e)
            if isinstance(e, smtplib.SMTPAuthenticationError):
                break
    return False


def send_code(email):
    run("INSERT OR IGNORE INTO users(email) VALUES(?)", (email,))
    u, now = user(email), time.time()
    if u["banned"]:
        return st.error("This account is blocked. Contact the admin.")
    if now < u["locked_until"]:
        return st.error(f"Locked. Try again after {clock(u['locked_until'])}.")
    if now - u["sent"] < 60:
        return st.warning("Wait 1 minute before asking for a new code.")
    code = f"{secrets.randbelow(10**6):06d}"
    run("UPDATE users SET code=?, expires=?, sent=? WHERE email=?",
        (hashlib.sha256(code.encode()).hexdigest(), now + 300, now, email))
    st.session_state.pending = email
    if send_mail(email, "Your login code", f"Code: {code} (valid 5 minutes)"):
        st.success("Code sent to your college email.")
    elif secret("DEMO", False):
        st.info(f"Demo mode. Your code is {code}")
    else:
        run("UPDATE users SET sent=0 WHERE email=?", (email,))
        st.error(f"We couldn't send the email. {st.session_state.mail_problem}")


def check_code(email, code):
    u, now = user(email), time.time()
    if u["banned"] or now < u["locked_until"]:
        return st.error("This account is locked.")
    good = u["code"] and now < u["expires"] and hmac.compare_digest(
        u["code"], hashlib.sha256(code.encode()).hexdigest())
    if good:
        run("UPDATE users SET code=NULL, fails=0 WHERE email=?", (email,))
        st.session_state.email = email
        st.rerun()
    fails = u["fails"] + 1
    if fails >= 5:
        minutes = 15 * 2 ** min(u["locks"], 6)  # 15, 30, 60 ... longer each time
        run("UPDATE users SET fails=0, locks=locks+1, locked_until=?, code=NULL WHERE email=?",
            (now + minutes * 60, email))
        st.error(f"Too many wrong tries. Locked for {minutes} minutes.")
    else:
        run("UPDATE users SET fails=? WHERE email=?", (fails, email))
        st.error(f"Wrong or expired code. {5 - fails} tries left.")


def login():
    with st.form("email_form"):
        email = st.text_input("College email", placeholder="name" + DOMAIN).strip().lower()
        ask = st.form_submit_button("Send code", type="primary", width="stretch")
    if ask:
        if email in [a.strip().lower() for a in secret("ADMIN_EMAIL").split(",") if a.strip()] or (email.endswith(DOMAIN) and email.count("@") == 1 and len(email) > len(DOMAIN)):
            send_code(email)
        else:
            st.error(f"Use your {DOMAIN} email.")
    if "pending" in st.session_state:
        with st.form("code_form"):
            code = st.text_input("6-digit code", max_chars=6, autocomplete="one-time-code")
            if st.form_submit_button("Log in", type="primary", width="stretch"):
                check_code(st.session_state.pending, code.strip())


def place_order(email, item, qty, mins, free):
    now = time.time()
    arrive, prep = now + mins * 60, MENU[item][1]
    slot = arrive // 300 * 300
    con = sqlite3.connect("nescafe.db", timeout=10, isolation_level=None)
    try:
        con.execute("BEGIN IMMEDIATE")  # stops two people taking the last place
        mine = con.execute("SELECT 1 FROM orders WHERE email=? AND status IN (?,?,?)",
                           (email, *ACTIVE)).fetchone()
        used = con.execute("""SELECT COALESCE(SUM(qty),0) FROM orders WHERE arrive>=? AND arrive<?
                           AND status NOT IN ('Cancelled','No-show')""", (slot, slot + 300)).fetchone()[0]
        if mine:
            error = "You already have an active order."
        elif used + qty > SLOT_CAP:
            error = "That time is full. Pick another time."
        elif free and con.execute("UPDATE users SET tokens=tokens-? WHERE email=? AND tokens>=?",
                                  (FREE_AT, email, FREE_AT)).rowcount == 0:
            error = "Not enough tokens."
        else:
            error = None
            con.execute("""INSERT INTO orders(email,item,qty,prep,arrive,created,status,free)
                        VALUES(?,?,?,?,?,?,'Waiting',?)""", (email, item, qty, prep, arrive, now, int(free)))
        con.execute("COMMIT")
        return error
    finally:
        con.close()


@st.fragment(run_every=5)
def my_order(email):
    rows = run("SELECT * FROM orders WHERE email=? AND status IN (?,?,?)", (email, *ACTIVE))
    if not rows:
        st.rerun()
    o = rows[0]
    st.subheader(f"Order #{o['id']}")
    st.write(f"**{o['qty']} × {o['item']}**")
    st.progress((ACTIVE.index(o["status"]) + 1) / 3, text=o["status"])
    st.write(f"Pick up around {clock(o['arrive'])}")
    if o["status"] == "Ready":
        st.success("Your order is ready. Collect it now.")
    if o["status"] == "Waiting" and st.button("Cancel order"):
        changed = run("UPDATE orders SET status='Cancelled' WHERE id=? AND status='Waiting' RETURNING free", (o["id"],))
        if changed and changed[0]["free"]:
            run("UPDATE users SET tokens=tokens+? WHERE email=?", (FREE_AT, email))
        st.rerun()


def student(u):
    run("INSERT OR IGNORE INTO extra(email) VALUES(?)", (u["email"],))
    extra = run("SELECT * FROM extra WHERE email=?", (u["email"],))[0]
    if not extra["accepted"]:
        st.subheader("Terms and conditions")
        st.markdown(TERMS)
        if st.checkbox("I agree") and st.button("Continue", type="primary"):
            run("UPDATE extra SET accepted=? WHERE email=?", (time.time(), u["email"]))
            st.rerun()
        return
    if u["tokens"] and extra["earned"] and time.time() - extra["earned"] > TOKEN_DAYS * 86400:
        run("UPDATE users SET tokens=0 WHERE email=?", (u["email"],))
        u = user(u["email"])
    st.progress(min(u["tokens"] / FREE_AT, 1.0), text=f"{u['tokens']} of {FREE_AT} tokens for a free coffee")
    if run("SELECT 1 FROM orders WHERE email=? AND status IN (?,?,?)", (u["email"], *ACTIVE)):
        return my_order(u["email"])
    if u["noshows"] >= 2:
        return st.error("Ordering is paused after 2 missed pickups. Contact the admin.")
    item = st.radio("Menu", MENU, format_func=lambda i: f"**{i}**, ₹{MENU[i][0]}",
                    captions=[f"Takes {m} min" for _, m in MENU.values()])
    free = item == "Coffee" and u["tokens"] >= FREE_AT and st.checkbox("Use tokens for a free coffee")
    qty = 1 if free else st.number_input("Quantity", 1, 5, 1)
    place = st.selectbox("Where are you now?", PLACES)
    mins = st.select_slider("Minutes until you reach", [2, 5, 10, 15, 20, 30, 45, 60], value=PLACES[place])
    total = 0 if free else MENU[item][0] * qty
    st.write(f"Pay **₹{total}** at the counter.")
    if ui.hold_button(f"Hold to order {qty} × {item}"):
        error = place_order(u["email"], item, qty, mins, free)
        if error:
            st.error(error)
        else:
            st.session_state.done = True
            st.rerun()


def finish(o, status):
    if not run("UPDATE orders SET status=? WHERE id=? AND status=? RETURNING id", (status, o["id"], o["status"])):
        return
    if status == "Ready":
        send_mail(o["email"], "Order ready", f"Order #{o['id']} is ready.")
    if status == "No-show":
        run("UPDATE users SET noshows=noshows+1 WHERE email=?", (o["email"],))
    if status == "Collected" and not o["free"]:
        day = time.time() - 86400
        count = run("""SELECT COUNT(*) c FROM orders WHERE email=? AND status='Collected'
                    AND free=0 AND created>?""", (o["email"], day))[0]["c"]
        if count <= 2:  # at most 2 tokens in 24 hours
            run("UPDATE users SET tokens=tokens+1 WHERE email=?", (o["email"],))
            run("INSERT OR IGNORE INTO extra(email) VALUES(?)", (o["email"],))
            run("UPDATE extra SET earned=? WHERE email=?", (time.time(), o["email"]))


@st.fragment(run_every=5)
def queue():
    # Start-by time = arrival minus cooking time. Old orders move up after 10 minutes.
    rows = run("""SELECT * FROM orders WHERE status IN (?,?,?)
               ORDER BY MIN(arrive - prep*60, created + 600), id""", ACTIVE)
    if not rows:
        st.info("No active orders.")
    for o in rows:
        with st.container(border=True):
            st.write(f"**#{o['id']}  {o['qty']} × {o['item']}**, {o['status']}")
            st.caption(f"{o['email']}, arrives {clock(o['arrive'])}")
            next_status = {"Waiting": "Preparing", "Preparing": "Ready", "Ready": "Collected"}[o["status"]]
            a, b = st.columns(2)
            if a.button(f"Mark {next_status.lower()}", key=f"n{o['id']}", width="stretch"):
                finish(o, next_status)
                st.rerun()
            if o["status"] == "Ready" and b.button("No-show", key=f"x{o['id']}", width="stretch"):
                finish(o, "No-show")
                st.rerun()


def admin():
    orders_tab, users_tab = st.tabs(["Queue", "Accounts"])
    with orders_tab:
        queue()
    with users_tab:
        email = st.text_input("Student email").strip().lower()
        u = user(email)
        if u:
            st.write(f"Blocked: {'yes' if u['banned'] else 'no'}. Missed pickups: {u['noshows']}")
            a, b = st.columns(2)
            if a.button("Block permanently", width="stretch"):
                run("UPDATE users SET banned=1 WHERE email=?", (email,))
                st.rerun()
            if b.button("Unlock and reset", width="stretch"):
                run("UPDATE users SET banned=0, locked_until=0, locks=0, fails=0, noshows=0 WHERE email=?", (email,))
                st.rerun()


ui.theme_button()
if st.session_state.pop("loading", False):
    ui.overlay("Brewing your break")
if st.session_state.pop("done", False):
    ui.overlay("Done")
ui.intro()
st.title("BreakBiters")
st.caption("Order from Nescafe before your break, then just collect.")
email = st.session_state.get("email")
if not email:
    login()
else:
    u = user(email)
    if st.sidebar.button("Log out") or u["banned"]:
        light = st.session_state.get("light", False)
        st.session_state.clear()
        st.session_state.update(light=light, started=True)
        st.rerun()
    st.sidebar.write(email)
    if email in [a.strip().lower() for a in secret("ADMIN_EMAIL").split(",")]:
        admin()
    else:
        student(u)
