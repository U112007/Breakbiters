import os

APP_NAME = "BreakBiters"
COLLEGE_DOMAIN = "@iiitm.ac.in"
DB_PATH = os.getenv("BREAKBITERS_DB", "breakbiters.db")
MAX_LOGIN_ATTEMPTS = 5
LOCK_MINUTES = 15
REWARD_POINTS_PER_RUPEE = 0.01  # 1 point per ₹100 spent; adjust with cafeteria approval
