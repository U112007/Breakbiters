import streamlit as st
from config import APP_NAME
from database import init_db
from auth import register, login
from pages.menu import student_page
from pages.admin import admin_page

st.set_page_config(page_title=APP_NAME, page_icon="☕", layout="wide")
init_db()

if "user" not in st.session_state:
    st.session_state.user = None

st.markdown("""
<style>
.block-container {max-width: 1050px; padding-top: 2rem;}
[data-testid="stMetric"] {border: 1px solid rgba(128,128,128,.2); padding: 12px; border-radius: 12px;}
</style>
""", unsafe_allow_html=True)

st.title("☕ BreakBiters")
st.caption("Beat the queue. Own your break.")

if st.session_state.user is None:
    tab_login, tab_register = st.tabs(["Login", "Create account"])
    with tab_login:
        email = st.text_input("College email", key="login_email")
        password = st.text_input("Password", type="password", key="login_password")
        if st.button("Login", type="primary"):
            user, msg = login(email, password)
            if user:
                st.session_state.user = user
                st.rerun()
            st.error(msg)
    with tab_register:
        name = st.text_input("Your name")
        email_new = st.text_input("College email", key="register_email")
        password_new = st.text_input("Create password", type="password")
        confirm = st.text_input("Confirm password", type="password")
        if st.button("Register"):
            if password_new != confirm:
                st.error("Passwords do not match.")
            else:
                ok, msg = register(name, email_new, password_new)
                (st.success if ok else st.error)(msg)
    st.info("Demo note: registration validates the college email domain, but does not yet verify mailbox ownership.")
else:
    user = st.session_state.user
    with st.sidebar:
        st.write(f"Signed in as **{user['name']}**")
        st.caption(user["email"])
        page = st.radio("Navigate", ["Student ordering", "Cafeteria dashboard"])
        if st.button("Log out"):
            st.session_state.user = None
            st.rerun()
    if page == "Student ordering":
        student_page(user)
    else:
        admin_page(user)

st.divider()
st.caption("BreakBiters prototype · Do not use with real payments or sensitive student data.")
