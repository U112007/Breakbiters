import hashlib, hmac, json, os, re, secrets, smtplib, sqlite3, ssl, threading, time
from email.message import EmailMessage
from functools import lru_cache, wraps
from pathlib import Path

from flask import Flask, g, jsonify, request, send_from_directory, session
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.security import check_password_hash, generate_password_hash

ROOT = Path(__file__).parent
if (ROOT / ".env").exists():
    for line in (ROOT / ".env").read_text().splitlines():
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())

DOMAIN = "@iiitm.ac.in"
SLOT_CAP, FREE_AT = 20, 5
ACTIVE = ("Payment check", "Waiting", "Accepted", "Ready")
DB = os.getenv("DB_PATH", str(ROOT / "breakbiters.db"))
PG_URL = os.getenv("DATABASE_URL", "")  # Supabase; empty means the local SQLite file
ON_VERCEL = bool(os.getenv("VERCEL"))
if ON_VERCEL and not (PG_URL and os.getenv("SECRET_KEY")):
    raise RuntimeError("Set DATABASE_URL and SECRET_KEY in Vercel.")

app = Flask(__name__, static_folder="static")
key = os.getenv("SECRET_KEY", "")
app.secret_key = key if key and not key.startswith("change") else secrets.token_hex(32)
app.config.update(SESSION_COOKIE_SAMESITE="Strict", SESSION_COOKIE_HTTPONLY=True,
                  SESSION_COOKIE_SECURE=ON_VERCEL or os.getenv("HTTPS") == "1", MAX_CONTENT_LENGTH=20_000)
if ON_VERCEL:  # read the visitor's real address, not Vercel's proxy
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY, pw TEXT, blocked INT DEFAULT 0,
  tokens INT DEFAULT 0, noshows INT DEFAULT 0, accepted REAL);
CREATE TABLE IF NOT EXISTS otps(email TEXT PRIMARY KEY, code TEXT, pw TEXT, expires REAL, sent REAL, tries INT);
CREATE TABLE IF NOT EXISTS locks(k TEXT PRIMARY KEY, fails INT, until REAL);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, email TEXT, status TEXT, total INT,
  pay TEXT, ref TEXT, created REAL, eta REAL, free INT);
CREATE TABLE IF NOT EXISTS likes(email TEXT, item TEXT, PRIMARY KEY(email,item));
CREATE TABLE IF NOT EXISTS items(order_id INT, name TEXT, qty INT, price INT);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, at REAL, kind TEXT, email TEXT, ip TEXT, seen INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS requests(email TEXT PRIMARY KEY, by TEXT, at REAL);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
-- indexes on the columns we search or sort by (primary keys are indexed already)
CREATE INDEX IF NOT EXISTS i_orders_email ON orders(email, status);
CREATE INDEX IF NOT EXISTS i_orders_status ON orders(status, eta);
CREATE INDEX IF NOT EXISTS i_orders_eta ON orders(eta);
CREATE INDEX IF NOT EXISTS i_items_order ON items(order_id);
CREATE INDEX IF NOT EXISTS i_events_seen ON events(seen);
"""


class Postgres:
    """Gives psycopg the same few calls the app makes on sqlite3."""
    def __init__(self):
        import psycopg
        from psycopg.rows import dict_row
        # prepare_threshold=None: Supabase's transaction pooler has no prepared statements
        self.con = psycopg.connect(PG_URL, autocommit=True, row_factory=dict_row, prepare_threshold=None)

    def execute(self, sql, args=()):
        return self.con.execute(sql.replace("?", "%s"), args or None)

    def executemany(self, sql, rows):
        self.con.cursor().executemany(sql.replace("?", "%s"), rows)

    def close(self):
        self.con.close()


def connect():
    if PG_URL:
        return Postgres()
    con = sqlite3.connect(DB, timeout=10, isolation_level=None)
    con.row_factory = sqlite3.Row
    return con


def setup():
    con = connect()
    if not PG_URL:
        con.executescript(SCHEMA)
    elif not con.execute("SELECT to_regclass('public.settings') AS t").fetchone()["t"]:
        sql = SCHEMA.replace("INTEGER PRIMARY KEY", "BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY")
        sql = sql.replace(" REAL", " DOUBLE PRECISION")  # Postgres REAL is too coarse for timestamps
        # Row level security blocks Supabase's public API; this server connects as the owner.
        for table in re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)", SCHEMA):
            sql += f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;"
        con.execute(sql)
    con.close()


setup()


def db():
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close(_):
    if "db" in g:
        g.db.close()


def q(sql, *args):
    cur = db().execute(sql, args)
    return cur.fetchall() if cur.description else []


def one(sql, *args):
    return db().execute(sql, args).fetchone()


def fail(msg, code=400):
    return jsonify(error=msg), code


def emails(name):
    return {e.strip().lower() for e in os.getenv(name, "").split(",") if e.strip()}


def role_of(email):
    if email in emails("MODIFIER_EMAILS"):
        return "modifier"
    return "admin" if email in emails("ADMIN_EMAILS") else "customer"


def alert(kind, email=""):
    """Shows up in the Modifier's notifications."""
    q("INSERT INTO events(at,kind,email,ip) VALUES(?,?,?,?)", time.time(), kind, email[:80], request.remote_addr)


hits = {}


@app.before_request
def guard():
    if request.method == "POST":
        if request.headers.get("X-BB") != "1":  # other websites cannot send this header
            return fail("Bad request", 403)
        now, ip = time.time(), request.remote_addr
        recent = [t for t in hits.get(ip, []) if now - t < 60] + [now]
        hits[ip] = recent
        if len(recent) > 60:
            if len(recent) == 61:
                alert("Spam: too many requests")
            return fail("Too many requests. Wait a minute.", 429)


@app.after_request
def headers(r):
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["X-Frame-Options"] = "DENY"
    if request.path.startswith("/api/") and request.path != "/api/menu":
        r.headers["Cache-Control"] = "no-store"
    return r


def stamp(pw_hash):
    """Changes when the password does, so older logins stop working."""
    return hashlib.sha256(pw_hash.encode()).hexdigest()[:16]


def need(*roles):
    def wrap(fn):
        @wraps(fn)
        def inner(*a, **kw):
            u = one("SELECT * FROM users WHERE email=?", session.get("email"))
            if not u or u["blocked"] or session.get("v") != stamp(u["pw"]):
                session.pop("email", None)
                return fail("Please log in.", 401)
            if roles and role_of(u["email"]) not in roles:
                alert("Tried to open a staff action", u["email"])
                return fail("Not allowed.", 403)
            g.user, g.role = u, role_of(u["email"])
            return fn(*a, **kw)
        return inner
    return wrap


def body():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


# ---------- email ----------
def send_mail(to, subject, text):
    user, pw = os.getenv("SMTP_USER", ""), "".join(os.getenv("SMTP_PASSWORD", "").split())
    if os.getenv("DEMO") == "1":
        print(f"\n[DEMO MAIL] to {to}: {text}\n", flush=True)
    if not (user and pw):
        return

    def work():
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = user, to, subject
        msg.set_content(text)
        try:
            with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=15, context=ssl.create_default_context()) as s:
                s.login(user, pw)
                s.send_message(msg)
        except (smtplib.SMTPException, OSError) as e:
            print("EMAIL ERROR:", e, flush=True)

    if ON_VERCEL:  # a background thread can be frozen once the reply is sent
        work()
    else:
        threading.Thread(target=work, daemon=True).start()


# ---------- sign up and log in: password first, then a code by email ----------
def digest(code):
    return hashlib.sha256(code.encode()).hexdigest()


def start_code(email, pw_hash, send=True, subject="BreakBiters code"):
    now = time.time()
    old = one("SELECT sent FROM otps WHERE email=?", email)
    if old and now - old["sent"] < 60:
        return fail("Wait 1 minute before asking for a new code.", 429)
    code = f"{secrets.randbelow(10**6):06d}"
    q("""INSERT INTO otps VALUES(?,?,?,?,?,0) ON CONFLICT(email) DO UPDATE SET
         code=excluded.code, pw=excluded.pw, expires=excluded.expires, sent=excluded.sent, tries=0""", email, digest(code), pw_hash, now + 300, now)
    if send:
        send_mail(email, subject, f"Your code is {code}. It is valid for 5 minutes.")
    session["pending"] = email
    return jsonify(ok=True)


@app.post("/api/signup")
def signup():
    d = body()
    email, pw = str(d.get("email", "")).strip().lower(), str(d.get("password", ""))
    staff = role_of(email) != "customer"
    if not (staff or re.fullmatch(r"[a-z0-9._+-]+" + re.escape(DOMAIN), email)):
        return fail(f"Use your {DOMAIN} email.")
    if not 8 <= len(pw) <= 128:
        return fail("Password needs 8 or more characters.")
    if d.get("agree") is not True:
        return fail("Tick the box to accept the terms.")
    if one("SELECT 1 FROM users WHERE email=?", email):
        return fail("Account exists. Log in instead.")
    return start_code(email, generate_password_hash(pw))


@app.post("/api/login")
def login():
    d = body()
    email, pw = str(d.get("email", "")).strip().lower(), str(d.get("password", ""))[:128]
    k, now = f"{email}|{request.remote_addr}", time.time()  # a stranger can't lock your own device
    lock = one("SELECT * FROM locks WHERE k=?", k)
    if lock and now < lock["until"]:
        return fail("Too many wrong tries. Try again later.", 429)
    u = one("SELECT * FROM users WHERE email=?", email)
    if not u or not check_password_hash(u["pw"], pw):
        fails = (lock["fails"] if lock else 0) + 1
        until = now + 15 * 60 * 2 ** min(fails // 5 - 1, 6) if fails % 5 == 0 else 0
        q("INSERT INTO locks VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET fails=excluded.fails, until=excluded.until", k, fails, until)
        if until:
            alert("Locked: repeated wrong password", email)
        if role_of(email) != "customer":
            alert("Wrong password on a staff account", email)
        return fail("Wrong email or password.", 401)
    if u["blocked"]:
        return fail("This account is blocked.", 403)
    q("DELETE FROM locks WHERE k=?", k)
    return start_code(email, None)


# ---------- forgot password: email a code, then choose a new password ----------
RESETS_PER_DAY = 5  # caps code guessing, since no password is needed to ask


@app.post("/api/forgot")
def forgot():
    email, now = str(body().get("email", "")).strip().lower(), time.time()
    if not re.fullmatch(r"[a-z0-9._+-]+@[a-z0-9.-]+", email) or len(email) > 80:
        return fail("Enter your email.")
    k = f"reset|{email}"
    used = one("SELECT * FROM locks WHERE k=?", k)
    if used and now >= used["until"]:
        used = None
    if used and used["fails"] >= RESETS_PER_DAY:
        return fail("Too many reset codes today. Try tomorrow.", 429)
    # unknown emails get the same answer, so nobody can check who has an account
    r = start_code(email, "reset", send=bool(one("SELECT 1 FROM users WHERE email=?", email)),
                   subject="BreakBiters password reset")
    if not isinstance(r, tuple):  # a code was made
        q("DELETE FROM locks WHERE k=?", k)
        q("INSERT INTO locks VALUES(?,?,?)", k, (used["fails"] if used else 0) + 1,
          used["until"] if used else now + 86400)
    return r


@app.post("/api/reset")
def reset():
    email, old, until = session.get("reset") or ("", "", 0)
    pw = str(body().get("password", ""))
    u = one("SELECT * FROM users WHERE email=?", email)
    if not u or time.time() > until or stamp(u["pw"]) != old:
        return fail("Reset expired. Start again.")
    if not 8 <= len(pw) <= 128:
        return fail("Password needs 8 or more characters.")
    q("UPDATE users SET pw=? WHERE email=?", generate_password_hash(pw), email)
    q("DELETE FROM locks WHERE substr(k,1,?)=?", len(email) + 1, email + "|")
    session.clear()
    return jsonify(ok=True)


@app.post("/api/verify")
def verify():
    email, code = session.get("pending"), str(body().get("code", ""))
    o = one("SELECT * FROM otps WHERE email=?", email)
    if not o or time.time() > o["expires"] or not q(
            "UPDATE otps SET tries=tries+1 WHERE email=? AND tries<5 RETURNING tries", email):
        return fail("Code expired. Start again.")
    if not hmac.compare_digest(o["code"], digest(code)):
        if o["tries"] == 4:
            alert("5 wrong email codes", email)
        return fail("Wrong code.")
    if o["pw"] == "reset":  # proves the email only: no login until the password is changed
        u = one("SELECT pw FROM users WHERE email=?", email)
        q("DELETE FROM otps WHERE email=?", email)
        if not u:
            return fail("Code expired. Start again.")
        session.clear()
        session["reset"] = (email, stamp(u["pw"]), time.time() + 600)
        return jsonify(ok=True, reset=True)
    if o["pw"]:
        q("INSERT INTO users(email,pw,accepted) VALUES(?,?,?) ON CONFLICT DO NOTHING", email, o["pw"], time.time())
    q("DELETE FROM otps WHERE email=?", email)
    session.clear()
    session["email"] = email
    session["v"] = stamp(one("SELECT pw FROM users WHERE email=?", email)["pw"])
    return jsonify(ok=True)


@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@app.get("/api/me")
@need()
def me():
    return jsonify(email=g.user["email"], role=g.role, tokens=g.user["tokens"], upi=os.getenv("UPI_ID", ""))


# ---------- menu (cached: it rarely changes) ----------
@lru_cache(maxsize=1)
def menu():
    extras = json.loads((ROOT / "extras.json").read_text())
    return {m["id"]: m | {"extras": extras if m.get("extras") else []}
            for m in json.loads((ROOT / "menu.json").read_text())}


@app.get("/api/menu")
def get_menu():
    r = jsonify(list(menu().values()))
    r.headers["Cache-Control"] = "public, max-age=300"
    return r


# ---------- likes ----------
def like_counts():
    return {r["item"]: r["n"] for r in q("SELECT item, COUNT(*) n FROM likes GROUP BY item")}


@app.get("/api/likes")
@need("customer")
def likes():
    mine = [r["item"] for r in q("SELECT item FROM likes WHERE email=?", g.user["email"])]
    return jsonify(counts=like_counts(), mine=mine)


@app.post("/api/likes")
@need("customer")
def like():
    d = body()
    item, on = str(d.get("item", "")), d.get("on") is True
    if item not in menu():
        return fail("No such item.", 404)
    q("INSERT INTO likes VALUES(?,?) ON CONFLICT DO NOTHING" if on else "DELETE FROM likes WHERE email=? AND item=?",
      g.user["email"], item)
    return jsonify(ok=True)


# ---------- orders ----------
def approval_on():
    """ON (the default): the Modifier must complete each UPI transaction."""
    row = one("SELECT v FROM settings WHERE k='approval'")
    return not row or row["v"] == "1"


def load_orders(where, args):
    """One query for orders and their items together, so there is no N+1."""
    rows = q(f"""SELECT o.*, i.name, i.qty, i.price FROM orders o JOIN items i ON i.order_id=o.id
                 WHERE {where} ORDER BY o.eta, o.id""", *args)
    out = {}
    for r in rows:
        o = out.setdefault(r["id"], {k: r[k] for k in
                           ("id", "email", "status", "total", "pay", "ref", "created", "eta", "free")} | {"items": []})
        o["items"].append({"name": r["name"], "qty": r["qty"], "price": r["price"]})
    return list(out.values())


@app.get("/api/orders")
@need()
def orders():
    if g.role == "admin":
        return jsonify(orders=load_orders("o.status IN (?,?,?)", ACTIVE[1:]), now=time.time())
    return jsonify(orders=load_orders("o.email=? AND o.status IN (?,?,?,?)", (g.user["email"], *ACTIVE)),
                   now=time.time())


@app.post("/api/orders")
@need("customer")
def place():
    d, email, now = body(), g.user["email"], time.time()
    try:
        cart = {k: int(v) for k, v in d["cart"].items() if int(v) > 0}
        mins, pay = int(d["mins"]), d["pay"]
        items = [(menu()[k], n) for k, n in cart.items()]
        lines = []  # (name, qty, unit price); extra prices always come from the server
        for k, n in cart.items():
            m, wanted = menu()[k], set(d.get("extras", {}).get(k, []))
            picked = [x for x in m["extras"] if x["id"] in wanted]
            if len(picked) != len(wanted):
                return fail("Bad order.")
            name = m["name"] + (f" ({', '.join(x['name'] for x in picked)})" if picked else "")
            lines.append((name, n, m["price"] + sum(x["price"] for x in picked)))
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
        return fail("Bad order.")
    count = sum(cart.values())
    if not 1 <= count <= 8 or not 2 <= mins <= 60 or pay not in ("counter", "upi"):
        return fail("Choose 1 to 8 items and a time.")
    ref = str(d.get("ref", ""))
    if pay == "upi" and not (os.getenv("UPI_ID") and re.fullmatch(r"\d{12}", ref)):
        return fail("Enter the 12-digit UPI reference number.")
    total = sum(price * n for _, n, price in lines)
    free = bool(d.get("free"))
    eta = now + max(mins, max(m["prep"] for m, _ in items)) * 60
    slot = eta // 300 * 300
    con = db()
    # one order at a time, so two people cannot take the last place
    con.execute("BEGIN" if PG_URL else "BEGIN IMMEDIATE")
    try:
        if PG_URL:
            con.execute("SELECT pg_advisory_xact_lock(1)")
        u = one("SELECT tokens,noshows FROM users WHERE email=?", email)
        used = one("""SELECT COALESCE(SUM(i.qty),0) n FROM orders o JOIN items i ON i.order_id=o.id
                      WHERE o.eta>=? AND o.eta<? AND o.status NOT IN ('Cancelled','Rejected')""",
                   slot, slot + 300)["n"]
        problem = ("Ordering is paused after 2 missed pickups." if u["noshows"] >= 2 else
                   "You already have an active order." if one(
                       "SELECT 1 FROM orders WHERE email=? AND status IN (?,?,?,?)", email, *ACTIVE) else
                   "That time is full. Pick another." if used + count > SLOT_CAP else
                   "Not enough tokens." if free and u["tokens"] < FREE_AT else None)
        if problem:
            con.execute("ROLLBACK")
            return fail(problem, 409)
        if free:  # the cheapest item is free
            total -= min(m["price"] for m, _ in items)
            q("UPDATE users SET tokens=tokens-? WHERE email=?", FREE_AT, email)
        status = "Payment check" if pay == "upi" and approval_on() else "Waiting"
        oid = con.execute("INSERT INTO orders(email,status,total,pay,ref,created,eta,free) VALUES(?,?,?,?,?,?,?,?) RETURNING id",
                          (email, status, total, pay, ref, now, eta, int(free))).fetchone()["id"]
        con.executemany("INSERT INTO items VALUES(?,?,?,?)", [(oid, *line) for line in lines])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    return jsonify(id=oid, status=status)


MOVES = {"admin": {"Accepted": "Waiting", "Rejected": "Waiting", "Ready": "Accepted",
                   "Collected": "Ready", "No-show": "Ready"},
         "customer": {"Cancelled": ("Waiting", "Payment check")}}


@app.post("/api/orders/<int:oid>")
@need("admin", "customer")
def move(oid):
    to = str(body().get("status", ""))
    before = MOVES[g.role].get(to)
    o = one("SELECT * FROM orders WHERE id=?", oid)
    if not before or not o or (g.role == "customer" and o["email"] != g.user["email"]):
        return fail("Not allowed.", 403)
    allowed = before if isinstance(before, tuple) else (before,)
    if o["status"] not in allowed or not q("UPDATE orders SET status=? WHERE id=? AND status=? RETURNING id",
                                           to, oid, o["status"]):
        return fail("This order already changed.", 409)
    if to in ("Cancelled", "Rejected") and o["free"]:
        q("UPDATE users SET tokens=tokens+? WHERE email=?", FREE_AT, o["email"])
    if to == "Collected" and not o["free"]:
        q("UPDATE users SET tokens=tokens+1 WHERE email=?", o["email"])
    if to == "No-show":
        q("UPDATE users SET noshows=noshows+1 WHERE email=?", o["email"])
    if to in ("Accepted", "Ready", "Rejected"):
        send_mail(o["email"], "BreakBiters order", f"Order #{oid} is {to.lower()}.")
    return jsonify(ok=True)


# ---------- payments (Modifier only) ----------
@app.get("/api/payments")
@need("modifier")
def payments():
    return jsonify(approval=approval_on(), orders=load_orders("o.status=?", ("Payment check",)))


@app.post("/api/payments")
@need("modifier")
def payments_action():
    d = body()
    if isinstance(d.get("approval"), bool):
        q("INSERT INTO settings VALUES('approval',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", "1" if d["approval"] else "0")
        return jsonify(ok=True)
    oid, ok = d.get("id"), d.get("ok")
    if not isinstance(oid, int) or not isinstance(ok, bool):
        return fail("Bad request.")
    rows = q("UPDATE orders SET status=? WHERE id=? AND status='Payment check' RETURNING email,free",
             "Waiting" if ok else "Rejected", oid)
    if not rows:
        return fail("This order already changed.", 409)
    if not ok and rows[0]["free"]:
        q("UPDATE users SET tokens=tokens+? WHERE email=?", FREE_AT, rows[0]["email"])
    return jsonify(ok=True)


# ---------- accounts ----------
@app.get("/api/staff")
@need("admin", "modifier")
def staff():
    users = [dict(r) | {"role": role_of(r["email"])} for r in
             q("""SELECT u.email,u.blocked,u.noshows, r.by AS asked FROM users u
                  LEFT JOIN requests r ON r.email=u.email ORDER BY u.email""")]
    events = []
    if g.role == "modifier":
        events = [dict(r) for r in q("SELECT * FROM events WHERE seen=0 ORDER BY id DESC LIMIT 50")]
    return jsonify(users=users, events=events)


@app.post("/api/staff")
@need("admin", "modifier")
def staff_action():
    d = body()
    act, email = d.get("action"), str(d.get("email", ""))
    if act == "seen" and g.role == "modifier":
        if not isinstance(d.get("id"), int) or not 0 <= d["id"] < 2**62:
            return fail("Bad request.")
        q("UPDATE events SET seen=1 WHERE id<=?", d["id"])
        return jsonify(ok=True)
    if not one("SELECT 1 FROM users WHERE email=?", email):
        return fail("No such account.", 404)
    if email == g.user["email"] or (g.role == "admin" and role_of(email) != "customer"):
        alert("Admin tried to change a staff account", g.user["email"])
        return fail("Not allowed.", 403)
    if act == "block":
        q("UPDATE users SET blocked=1 WHERE email=?", email)
    elif act == "ask" and g.role == "admin":
        q("INSERT INTO requests VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET by=excluded.by, at=excluded.at", email, g.user["email"], time.time())
        alert("Admin asks to unblock", email)
    elif act == "unblock" and g.role == "modifier":
        q("UPDATE users SET blocked=0, noshows=0 WHERE email=?", email)
        q("DELETE FROM requests WHERE email=?", email)
        q("DELETE FROM locks WHERE substr(k,1,?)=?", len(email) + 1, email + "|")
    elif act == "delete" and g.role == "modifier":
        q("UPDATE orders SET status='Cancelled' WHERE email=? AND status IN (?,?,?,?)", email, *ACTIVE)
        q("UPDATE orders SET email='deleted account' WHERE email=?", email)
        for table in ("users", "otps", "requests", "likes"):
            q(f"DELETE FROM {table} WHERE email=?", email)
    else:
        alert("Tried an action without permission", g.user["email"])
        return fail("Only the Modifier can do that.", 403)
    return jsonify(ok=True)


# ---------- pages ----------
@app.get("/")
def home():
    return send_from_directory("static", "index.html")


@app.get("/legal/<any(terms,privacy,refund):page>")
def legal(page):
    return send_from_directory("legal", page + ".html")


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", 5000)), threaded=True)
