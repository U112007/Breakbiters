import streamlit as st
from database import connect
from orders import place_order, user_orders
from rewards import points_for

def student_page(user):
    st.title("☕ BreakBiters")
    st.caption("Beat the queue. Own your break.")
    with connect() as c:
        menu = c.execute("SELECT * FROM menu_items WHERE available=1 ORDER BY name").fetchall()
    st.subheader("Today's menu")
    if "cart" not in st.session_state:
        st.session_state.cart = {}
    for item in menu:
        a, b, d = st.columns([3, 1, 1])
        a.markdown(f"**{item['name']}**  \n{item['description']}")
        b.write(f"₹{item['price']:.0f}")
        qty = d.number_input("Qty", 0, 20, st.session_state.cart.get(item["id"], 0),
                             key=f"qty_{item['id']}")
        st.session_state.cart[item["id"]] = qty
    cart = {k:v for k,v in st.session_state.cart.items() if v > 0}
    st.divider()
    st.subheader("Your cart")
    total = 0
    for item in menu:
        qty = cart.get(item["id"], 0)
        if qty:
            subtotal = qty * item["price"]
            total += subtotal
            st.write(f"{item['name']} × {qty} — ₹{subtotal:.2f}")
    st.write(f"**Total: ₹{total:.2f}**")
    if st.button("Place order", type="primary", disabled=not cart):
        ok, msg = place_order(user["id"], cart)
        (st.success if ok else st.error)(msg)
        if ok:
            st.session_state.cart = {}
            st.rerun()
    st.metric("Reward points", points_for(user["id"]))
    st.caption("Prototype rewards are awarded only after staff marks an order Collected.")
    st.subheader("Your orders")
    for order in user_orders(user["id"]):
        st.write(f"**Order #{order['id']}** · ₹{order['total']:.2f} · {order['status']} · {order['created_at']}")
