from database import connect

def points_for(user_id):
    with connect() as c:
        row = c.execute("SELECT points FROM rewards WHERE user_id=?", (user_id,)).fetchone()
        return row["points"] if row else 0
