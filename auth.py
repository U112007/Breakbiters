import re
from datetime import datetime, timedelta, timezone
import bcrypt
from config import COLLEGE_DOMAIN, MAX_LOGIN_ATTEMPTS, LOCK_MINUTES
from database import connect, log_security

def valid_college_email(email):
    email = email.strip().lower()
    return bool(re.fullmatch(r"[a-z0-9._%+-]+@iiitm\.ac\.in", email))

def register(name, email, password):
    name, email = name.strip(), email.strip().lower()
    if not name or len(name) > 80:
        return False, "Enter a valid name."
    if not valid_college_email(email):
        return False, "Use your @iiitm.ac.in college email."
    if len(password) < 10:
        return False, "Password must contain at least 10 characters."
    if len(password) > 72:
        return False, "Password is too long for this password-hashing configuration."
    hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
    try:
        with connect() as c:
            c.execute("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)",
                      (name, email, hashed))
            user_id = c.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone()["id"]
            c.execute("INSERT INTO rewards(user_id,points) VALUES(?,0)", (user_id,))
        log_security(email, "registration", "Account created; email ownership not independently verified.")
        return True, "Account created. Note: this prototype checks the email domain but does not verify mailbox ownership."
    except Exception:
        return False, "That email may already be registered."

def login(email, password):
    email = email.strip().lower()
    with connect() as c:
        user = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if not user:
            log_security(email, "login_failure", "Unknown account")
            return None, "Email or password is incorrect."
        if user["locked_until"]:
            locked = datetime.fromisoformat(user["locked_until"])
            if datetime.now(timezone.utc) < locked:
                return None, "Account temporarily locked. Try again later."
        ok = bcrypt.checkpw(password.encode(), user["password_hash"].encode())
        if not ok:
            attempts = user["failed_attempts"] + 1
            locked_until = None
            if attempts >= MAX_LOGIN_ATTEMPTS:
                locked_until = (datetime.now(timezone.utc) + timedelta(minutes=LOCK_MINUTES)).isoformat()
                attempts = 0
            c.execute("UPDATE users SET failed_attempts=?, locked_until=? WHERE id=?",
                      (attempts, locked_until, user["id"]))
            log_security(email, "login_failure", "Incorrect password")
            return None, "Incorrect credentials. Temporary lockout applies after repeated failures."
        c.execute("UPDATE users SET failed_attempts=0,locked_until=NULL WHERE id=?", (user["id"],))
        return dict(user), "Login successful."
