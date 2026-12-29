import streamlit as st
from database import connect
from orders import STATUSES, update_status
from security import security_events

def admin_page(user):
    st.title("Cafeteria operations")
    if user["role"] not in ("staff", "admin"):
        st.error("You do not have permission to access this page.")
        return
    with connect() as c:
        orders = c.execute("""SELECT o.*,u.name,u.email FROM orders o
                              JOIN users u ON u.id=o.user_id ORDER BY o.id DESC LIMIT 100""").fetchall()
    st.subheader("Incoming orders")
    for order in orders:
        with st.expander(f"Order #{order['id']} · {order['name']} · ₹{order['total']:.2f} · {order['status']}"):
            with connect() as c:
                lines = c.execute("SELECT * FROM order_items WHERE order_id=?", (order["id"],)).fetchall()
            for line in lines:
                st.write(f"{line['item_name']} × {line['quantity']}")
            new_status = st.selectbox("Update status", STATUSES,
                                      index=STATUSES.index(order["status"]),
                                      key=f"status_{order['id']}")
            if st.button("Save status", key=f"save_{order['id']}"):
                update_status(order["id"], new_status)
                st.success("Status updated.")
                st.rerun()
    if user["role"] == "admin":
        st.subheader("Recent security events")
        for event in security_events():
            st.caption(f"{event['created_at']} · {event['email']} · {event['event']} · {event['detail']}")
