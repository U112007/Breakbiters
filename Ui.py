"""Look and motion for BreakBiters: theme switch, opening screens, hold-to-order button."""
import streamlit as st

CUP = """<svg viewBox="0 0 64 64" width="{s}" height="{s}" fill="none" stroke="currentColor" stroke-width="4"
stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 26h32v16a14 14 0 0 1-14 14h-4a14 14 0 0 1-14-14z"/>
<path d="M44 30h4a8 8 0 0 1 0 16h-5M22 8v8M34 8v8"/></svg>"""

BASE = """<style>
.bb-over{position:fixed;inset:0;z-index:1000000;display:flex;flex-direction:column;gap:16px;align-items:center;
  justify-content:center;background:#1A110E;color:#F5E9E2;font-size:1.6rem;font-weight:700;pointer-events:none;
  animation:bb-out .4s ease 1.8s forwards}
.bb-over svg{animation:bb-pop .6s cubic-bezier(.2,.9,.3,1.3) both}
.bb-logo{display:flex;justify-content:center;font-size:clamp(2.2rem,11vw,4.5rem);font-weight:800;margin:18vh 0 2rem}
.bb-logo span{display:inline-block;animation:bb-pop .5s cubic-bezier(.2,.9,.3,1.3) both}
@keyframes bb-pop{from{transform:scale(.15);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes bb-out{to{opacity:0;visibility:hidden}}
@media (prefers-reduced-motion:reduce){.bb-over svg,.bb-logo span{animation:none}}
</style>"""

# config.toml is the dark theme; this repaints it light.
LIGHT = """<style>
.stApp,[data-testid="stHeader"]{background:#FFF!important;color:#2B1B17!important}
[data-testid="stSidebar"]{background:#F3ECE8!important}
.stApp :is(h1,h2,h3,p,label,li,[data-testid="stCaptionContainer"],[data-testid="stWidgetLabel"]){color:#2B1B17!important}
.stApp :is([data-baseweb="input"],[data-baseweb="base-input"],[data-baseweb="select"]>div,input,
  [data-testid="stNumberInputContainer"],[data-testid="stNumberInput"] button){background:#F3ECE8!important;color:#2B1B17!important}
.stApp button[kind="secondary"],.stApp button[kind="secondaryFormSubmit"]{background:#FFF!important;border-color:#D9CCC5!important}
.stApp button[kind^="primary"] p{color:#FFF!important}
[data-baseweb="popover"] :is(ul,li){background:#FFF!important;color:#2B1B17!important}
[data-testid="stProgressBarTrack"]{background:#EADFD8!important}
[data-testid="stRadioOption"]:not([data-selected]) > div > div:first-child{background:#D9CCC5!important}
[data-testid="stRadioOption"]:not([data-selected]) > div > div:first-child > div{background:#FFF!important}
[data-testid="stSelectbox"] [role="group"],[data-testid="stSelectbox"] button{background:#F3ECE8!important;color:#2B1B17!important}
[role="listbox"],[role="option"],div:has(>[role="listbox"]){background:#FFF!important;color:#2B1B17!important}
[data-testid="stForm"],[data-testid="stVerticalBlockBorderWrapper"]{border-color:#D9CCC5!important}
</style>"""


def theme_button():
    light = st.session_state.get("light", False)
    _, right = st.columns([3, 1])
    if right.button("Dark mode" if light else "Light mode",
                    icon=":material/dark_mode:" if light else ":material/light_mode:", width="stretch"):
        st.session_state.light = not light
        st.rerun()
    st.html(BASE + (LIGHT if light else ""))  # st.markdown would eat ":first-child{...}"


def overlay(text):
    st.markdown(f'<div class="bb-over" role="status">{CUP.format(s=140)}<div>{text}</div></div>',
                unsafe_allow_html=True)


def intro():
    """Logo screen once per visit; stops the page until Start is pressed."""
    if st.session_state.get("started"):
        return
    letters = "".join(f'<span style="animation-delay:{i * .08:.2f}s">{c}</span>' for i, c in enumerate("BreakBiters"))
    st.markdown(f'<div class="bb-logo" aria-label="BreakBiters">{letters}</div>', unsafe_allow_html=True)
    if st.button("Start", type="primary", width="stretch"):
        st.session_state.started = st.session_state.loading = True
        st.rerun()
    st.stop()


_hold = st.components.v2.component(
    "hold_to_order",
    html='<button type="button"><i></i><span></span></button><small>Press and hold to order</small>',
    css="""
button{position:relative;overflow:hidden;width:100%;height:64px;border:2px solid #8B5A3C;border-radius:8px;
  background:#F3E5D8;color:#2B1B17;font:700 1.05rem sans-serif;cursor:pointer;touch-action:none;
  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
button:focus-visible{outline:3px solid #E0A070;outline-offset:2px}
i{position:absolute;inset:0;background:#6F4228;transform:scaleY(0);transform-origin:bottom;transition:transform .25s}
button.on i{transform:scaleY(1);transition:transform 1.5s linear}
span{position:relative;background:#F3E5D8;padding:4px 10px;border-radius:4px}
small{display:block;text-align:center;margin-top:4px;color:#9A8278;font:0.8rem sans-serif}
""",
    js="""
export default function ({ parentElement, data, setTriggerValue }) {
  const b = parentElement.querySelector("button");
  b.querySelector("span").textContent = data;
  let timer;
  const stop = () => { clearTimeout(timer); timer = null; b.classList.remove("on"); };
  const start = () => {
    if (timer) return;
    b.classList.add("on");
    timer = setTimeout(() => { stop(); setTriggerValue("done", true); }, 1500);
  };
  const key = (e) => e.key === " " || e.key === "Enter";
  b.onpointerdown = (e) => { if (e.button === 0) start(); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = b.onblur = stop;
  b.onkeydown = (e) => { if (key(e)) { e.preventDefault(); if (!e.repeat) start(); } };
  b.onkeyup = (e) => { if (key(e)) stop(); };
  b.oncontextmenu = (e) => e.preventDefault();
  return stop;
}
""",
)


def hold_button(label):
    return bool(_hold(key="hold_order", data=label, on_done_change=lambda: None).done)
