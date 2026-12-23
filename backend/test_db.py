from pathlib import Path
from dotenv import load_dotenv
import os
import psycopg
from psycopg.conninfo import conninfo_to_dict

load_dotenv(Path(__file__).with_name(".env"), override=True)

db_url = os.getenv("DATABASE_URL")

if not db_url:
    print("DATABASE_URL not found!")
else:
    details = conninfo_to_dict(db_url)

    print("Username:", details.get("user"))
    print("Host:", details.get("host"))
    print("Database:", details.get("dbname"))

    try:
        conn = psycopg.connect(db_url)
        print("Database connected successfully!")
        conn.close()

    except Exception as e:
        print("Connection failed:", e)