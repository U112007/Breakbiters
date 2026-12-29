from database import connect

def security_events(limit=100):
    with connect() as c:
        return c.execute(
            "SELECT created_at,email,event,detail FROM security_events ORDER BY id DESC LIMIT ?",
            (limit,)
        ).fetchall()

def set_user_role(user_id, role):
    if role not in ("student", "staff", "admin"):
        return False
    with connect() as c:
        c.execute("UPDATE users SET role=? WHERE id=?", (role, user_id))
        return c.total_changes > 0
