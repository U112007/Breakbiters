# Password reset and sign-in checks: python3 test_auth.py
import io, os, re, contextlib, tempfile
os.environ.update(DEMO="1", SMTP_USER="", SMTP_PASSWORD="", DATABASE_URL="", DB_PATH=tempfile.mktemp())
import app as m

H, E = {"X-BB": "1"}, "c@iiitm.ac.in"


def post(c, url, data, code=200):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        r = c.post("/api/" + url, json=data, headers=H)
    assert r.status_code == code, (url, data, r.status_code, r.json)
    sent = re.search(r"code is (\d{6})", out.getvalue())
    return r.json, sent and sent[1]


def wait():  # skip the 1 minute pause between codes
    con = m.connect()
    con.execute("UPDATE otps SET sent=0")
    con.close()


old = m.app.test_client()
_, code = post(old, "signup", {"email": E, "password": "first-pass", "agree": True})
post(old, "verify", {"code": code})
assert old.get("/api/me").status_code == 200

c = m.app.test_client()
post(c, "reset", {"password": "no-code-yet"}, 400)
_, code = post(c, "forgot", {"email": E})
data, _ = post(c, "verify", {"code": code})
assert data["reset"] and c.get("/api/me").status_code == 401, "a reset code must not log in"
post(c, "reset", {"password": "short"}, 400)
post(c, "reset", {"password": "second-pass"})
post(c, "reset", {"password": "third-pass"}, 400)  # single use
assert old.get("/api/me").status_code == 401, "older logins must end"
wait()
post(c, "login", {"email": E, "password": "first-pass"}, 401)
_, code = post(c, "login", {"email": E, "password": "second-pass"})
post(c, "verify", {"code": code})

# an unknown email looks the same but gets no mail, and guesses are limited
x = m.app.test_client()
_, code = post(x, "forgot", {"email": "nobody@iiitm.ac.in"})
assert code is None
for _ in range(5):
    assert post(x, "verify", {"code": "x"}, 400)[0]["error"] == "Wrong code."
assert "expired" in post(x, "verify", {"code": "x"}, 400)[0]["error"]
for _ in range(m.RESETS_PER_DAY - 1):
    wait()
    post(x, "forgot", {"email": "nobody@iiitm.ac.in"})
wait()
post(x, "forgot", {"email": "nobody@iiitm.ac.in"}, 429)
print("ok")
