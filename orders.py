from database import connect
from config import REWARD_POINTS_PER_RUPEE

STATUSES = ["Placed", "Accepted", "Preparing", "Ready", "Collected", "Cancelled"]

def place_order(user_id, cart):
    if not cart:
        return False, "Your cart is empty."
    with connect() as c:
        total = 0.0
        lines = []
        for item_id, qty in cart.items():
            if int(qty) < 1 or int(qty) > 20:
                return False, "Invalid quantity."
            item = c.execute("SELECT * FROM menu_items WHERE id=? AND available=1",
                             (int(item_id),)).fetchone()
            if not item:
                return False, "An item is no longer available. Refresh the menu."
            total += item["price"] * int(qty)
            lines.append((item["id"], item["name"], int(qty), item["price"]))
        cur = c.execute("INSERT INTO orders(user_id,total,status) VALUES(?,?,?)",
                        (user_id, total, "Placed"))
        order_id = cur.lastrowid
        c.executemany("""INSERT INTO order_items(order_id,item_id,item_name,quantity,unit_price)
                         VALUES(?,?,?,?,?)""",
                      [(order_id, *line) for line in lines])
        return True, f"Order #{order_id} placed. Total: ₹{total:.2f}"

def user_orders(user_id):
    with connect() as c:
        return c.execute("SELECT * FROM orders WHERE user_id=? ORDER BY id DESC",
                         (user_id,)).fetchall()

def order_lines(order_id):
    with connect() as c:
        return c.execute("SELECT * FROM order_items WHERE order_id=?", (order_id,)).fetchall()

def update_status(order_id, status):
    if status not in STATUSES:
        return False
    with connect() as c:
        order = c.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()
        if not order:
            return False
        c.execute("UPDATE orders SET status=? WHERE id=?", (status, order_id))
        if status == "Collected" and order["status"] != "Collected":
            points = int(order["total"] * REWARD_POINTS_PER_RUPEE)
            if points > 0:
                c.execute("UPDATE rewards SET points=points+? WHERE user_id=?", (points, order["user_id"]))
                c.execute("INSERT INTO reward_events(user_id,points,reason) VALUES(?,?,?)",
                          (order["user_id"], points, f"Order #{order_id} collected"))
        return True
