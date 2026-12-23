import os
import re
from pathlib import Path
from datetime import datetime, date, time
from difflib import SequenceMatcher

import psycopg
from psycopg.rows import dict_row

from dotenv import load_dotenv

from flask import Flask, request, jsonify
from flask_cors import CORS

from sentence_transformers import SentenceTransformer, util


# =====================================================
# 1. FLASK CONFIGURATION
# =====================================================

app = Flask(__name__)
CORS(app)


# =====================================================
# 2. LOAD ENVIRONMENT VARIABLES
# =====================================================

load_dotenv(Path(__file__).with_name(".env"), override=True)

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL is missing. Please check your backend/.env file."
    )


# =====================================================
# 3. SUPABASE DATABASE CONNECTION
# =====================================================

def get_db_connection():

    return psycopg.connect(
        DATABASE_URL,
        row_factory=dict_row
    )


# =====================================================
# 4. LOAD AI MODEL
# =====================================================

print("Loading AI duplicate detection model...")

model = SentenceTransformer("all-MiniLM-L6-v2")

print("AI model loaded successfully!")


# =====================================================
# 5. GLOBAL VARIABLES
# =====================================================

# These are temporary caches for AI processing.
# Permanent complaint and incident records are stored
# in Supabase PostgreSQL.

incidents = []

complaint_embeddings = {}

SIMILARITY_THRESHOLD = 0.55


# =====================================================
# 6. HELPER FUNCTIONS
# =====================================================

def serialize_value(value):

    if isinstance(value, (datetime, date, time)):
        return value.isoformat()

    return value


def serialize_record(record):

    return {
        key: serialize_value(value)
        for key, value in record.items()
    }


def format_incident_id(database_id):

    return f"INC{int(database_id):04d}"


def normalize_text(text):

    if not text:
        return ""

    text = text.lower().strip()

    text = re.sub(r"[^a-z0-9\s]", " ", text)

    text = re.sub(r"\s+", " ", text)

    return text


def locations_match(location1, location2):

    loc1 = normalize_text(location1)
    loc2 = normalize_text(location2)

    if not loc1 or not loc2:
        return False

    if loc1 == loc2:
        return True

    similarity = SequenceMatcher(
        None,
        loc1,
        loc2
    ).ratio()

    return similarity >= 0.75


# =====================================================
# 7. FIND MATCHING INCIDENT USING AI
# =====================================================

def find_matching_incident(
    department,
    category,
    location,
    embedding
):

    best_match = None
    best_score = 0

    for incident in incidents:

        # Department must match.

        if normalize_text(incident["department"]) != normalize_text(department):
            continue

        # Category must match.

        if normalize_text(incident["category"]) != normalize_text(category):
            continue

        # Location must match.

        if not locations_match(
            incident["location"],
            location
        ):
            continue

        # Compare with complaints already belonging
        # to this incident.

        for complaint_id in incident["complaint_ids"]:

            existing_embedding = complaint_embeddings.get(
                complaint_id
            )

            if existing_embedding is None:
                continue

            similarity = util.cos_sim(
                embedding,
                existing_embedding
            ).item()

            if similarity > best_score:

                best_score = similarity

                best_match = incident

    if best_match and best_score >= SIMILARITY_THRESHOLD:

        return best_match, best_score

    return None, best_score


# =====================================================
# 8. LOAD EXISTING DATA FROM SUPABASE
# =====================================================

def load_database_cache():

    global incidents
    global complaint_embeddings

    print("Loading existing records from Supabase...")

    with get_db_connection() as conn:

        # Load incidents.

        incident_rows = conn.execute(
            """
            SELECT *
            FROM incidents
            ORDER BY id
            """
        ).fetchall()

        # Load complaints.

        complaint_rows = conn.execute(
            """
            SELECT *
            FROM complaints
            ORDER BY id
            """
        ).fetchall()

    incidents = []

    complaint_embeddings = {}

    # Build incident cache.

    for row in incident_rows:

        incident = {

            "db_id": row["id"],

            "incident_id": format_incident_id(row["id"]),

            "department": row["department"],

            "category": row["category"],

            "location": row["location"],

            "representative_description": row[
                "representative_description"
            ],

            "complaint_ids": [],

            "complaint_count": 0,

            "created_at": serialize_value(
                row.get("created_at")
            )
        }

        incidents.append(incident)

    # Associate complaints with their incidents.

    for row in complaint_rows:

        incident_db_id = row.get("incident_id")

        if incident_db_id is None:
            continue

        for incident in incidents:

            if incident["db_id"] == incident_db_id:

                incident["complaint_ids"].append(
                    row["id"]
                )

                incident["complaint_count"] += 1

                break

    # Rebuild embeddings for existing complaints.

    descriptions = [
        row["description"]
        for row in complaint_rows
        if row.get("description")
    ]

    valid_rows = [
        row
        for row in complaint_rows
        if row.get("description")
    ]

    if descriptions:

        embeddings = model.encode(
            descriptions,
            convert_to_tensor=True,
            normalize_embeddings=True
        )

        for index, row in enumerate(valid_rows):

            complaint_embeddings[row["id"]] = embeddings[index]

    print("Database records loaded successfully!")

    print("Existing incidents:", len(incidents))

    print("Existing complaints:", len(complaint_rows))


# Load database records when backend starts.

load_database_cache()


# =====================================================
# 9. HOME ROUTE
# =====================================================

@app.route("/", methods=["GET"])
def home():

    return jsonify({

        "success": True,

        "message": "ComplainSphere Backend is Running!",

        "database": "Supabase PostgreSQL",

        "ai_engine": "Sentence Transformers"

    })


# =====================================================
# 10. HEALTH CHECK ROUTE
# =====================================================

@app.route("/api/health", methods=["GET"])
def health():

    try:

        with get_db_connection() as conn:

            conn.execute("SELECT 1")

        return jsonify({

            "success": True,

            "message": "Backend and database are connected."

        })

    except Exception as e:

        print("Health check error:", e)

        return jsonify({

            "success": False,

            "message": "Database connection failed."

        }), 500


# =====================================================
# 11. ADD NEW COMPLAINT
# =====================================================

@app.route("/api/complaints", methods=["POST"])
def add_complaint():

    global incidents
    global complaint_embeddings

    try:

        data = request.get_json()

        if not data:

            return jsonify({

                "success": False,

                "message": "Invalid request data."

            }), 400

        # Get complaint details.

        department = data.get("department")

        description = data.get("description")

        location = data.get("location")

        category = data.get("category")

        severity = data.get("severity")

        complaint_date = data.get("date") or None

        complaint_time = data.get("time") or None

        # Validate required fields.

        if not all([
            department,
            description,
            location,
            category,
            severity
        ]):

            return jsonify({

                "success": False,

                "message": "Please provide all required complaint details."

            }), 400

        # Generate AI embedding.

        embedding = model.encode(
            description,
            convert_to_tensor=True,
            normalize_embeddings=True
        )

        # Search for an existing incident.

        matching_incident, similarity_score = find_matching_incident(

            department,

            category,

            location,

            embedding

        )

        # =================================================
        # CASE 1: DUPLICATE COMPLAINT
        # =================================================

        if matching_incident:

            incident_db_id = matching_incident["db_id"]

            is_duplicate = True

            representative_incident = matching_incident

        # =================================================
        # CASE 2: NEW UNIQUE INCIDENT
        # =================================================

        else:

            incident_db_id = None

            is_duplicate = False

            representative_incident = None

        # =================================================
        # SAVE TO SUPABASE
        # =================================================

        with get_db_connection() as conn:

            # Create a new incident if no match exists.

            if not is_duplicate:

                incident_row = conn.execute(
                    """
                    INSERT INTO incidents
                    (
                        department,
                        category,
                        location,
                        representative_description
                    )
                    VALUES (%s, %s, %s, %s)

                    RETURNING id, created_at
                    """,

                    (
                        department,
                        category,
                        location,
                        description
                    )

                ).fetchone()

                incident_db_id = incident_row["id"]

            # Insert complaint.

            complaint_row = conn.execute(
                """
                INSERT INTO complaints
                (
                    department,
                    description,
                    location,
                    category,
                    severity,
                    "date",
                    "time",
                    status,
                    incident_id,
                    is_duplicate,
                    similarity_score
                )

                VALUES
                (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s, %s
                )

                RETURNING *
                """,

                (

                    department,

                    description,

                    location,

                    category,

                    severity,

                    complaint_date,

                    complaint_time,

                    "Pending",

                    incident_db_id,

                    is_duplicate,

                    float(similarity_score) if is_duplicate else 0.0

                )

            ).fetchone()

        # =================================================
        # UPDATE RAM CACHE AFTER SUCCESSFUL DATABASE SAVE
        # =================================================

        complaint_id = complaint_row["id"]

        complaint_embeddings[complaint_id] = embedding

        if is_duplicate:

            matching_incident["complaint_ids"].append(
                complaint_id
            )

            matching_incident["complaint_count"] += 1

        else:

            new_incident = {

                "db_id": incident_db_id,

                "incident_id": format_incident_id(
                    incident_db_id
                ),

                "department": department,

                "category": category,

                "location": location,

                "representative_description": description,

                "complaint_ids": [complaint_id],

                "complaint_count": 1,

                "created_at": serialize_value(
                    complaint_row.get("created_at")
                )

            }

            incidents.append(new_incident)

            representative_incident = new_incident

        # =================================================
        # RESPONSE
        # =================================================

        complaint_response = serialize_record(
            complaint_row
        )

        complaint_response["incident_id"] = format_incident_id(
            incident_db_id
        )

        return jsonify({

            "success": True,

            "message": (
                "Duplicate complaint detected and linked to an existing incident."
                if is_duplicate
                else "New complaint submitted and unique incident created."
            ),

            "complaint": complaint_response,

            "incident_id": format_incident_id(
                incident_db_id
            ),

            "is_duplicate": is_duplicate,

            "similarity_score": round(
                float(similarity_score), 4
            ),

            "total_complaints": get_total_complaints(),

            "unique_incidents": get_total_incidents()

        }), 201

    except Exception as e:

        print("Complaint submission error:", e)

        return jsonify({

            "success": False,

            "message": "Unable to submit complaint. Please check the backend logs."

        }), 500


# =====================================================
# 12. GET TOTAL COMPLAINT COUNT
# =====================================================

def get_total_complaints():

    with get_db_connection() as conn:

        result = conn.execute(
            """
            SELECT COUNT(*) AS total
            FROM complaints
            """
        ).fetchone()

        return result["total"]


# =====================================================
# 13. GET TOTAL UNIQUE INCIDENT COUNT
# =====================================================

def get_total_incidents():

    with get_db_connection() as conn:

        result = conn.execute(
            """
            SELECT COUNT(*) AS total
            FROM incidents
            """
        ).fetchone()

        return result["total"]


# =====================================================
# 14. GET ALL COMPLAINTS
# =====================================================

@app.route("/api/complaints", methods=["GET"])
def get_complaints():

    try:

        department = request.args.get("department")

        with get_db_connection() as conn:

            if department:

                rows = conn.execute(
                    """
                    SELECT *
                    FROM complaints
                    WHERE LOWER(department) = LOWER(%s)
                    ORDER BY id DESC
                    """,

                    (department,)

                ).fetchall()

                incident_count = conn.execute(
                    """
                    SELECT COUNT(*)
                    FROM incidents
                    WHERE LOWER(department) = LOWER(%s)
                    """,

                    (department,)

                ).fetchone()["count"]

            else:

                rows = conn.execute(
                    """
                    SELECT *
                    FROM complaints
                    ORDER BY id DESC
                    """
                ).fetchall()

                incident_count = get_total_incidents()

        complaints_response = []

        for row in rows:

            complaint = serialize_record(row)

            if complaint.get("incident_id") is not None:

                complaint["incident_id"] = format_incident_id(
                    complaint["incident_id"]
                )

            complaints_response.append(complaint)

        return jsonify({

            "success": True,

            "total": len(complaints_response),

            "unique_incidents": incident_count,

            "complaints": complaints_response

        })

    except Exception as e:

        print("Get complaints error:", e)

        return jsonify({

            "success": False,

            "message": "Unable to retrieve complaints."

        }), 500


# =====================================================
# 15. GET ALL UNIQUE INCIDENTS
# =====================================================

@app.route("/api/incidents", methods=["GET"])
def get_incidents():

    try:

        department = request.args.get("department")

        with get_db_connection() as conn:

            if department:

                incident_rows = conn.execute(
                    """
                    SELECT *
                    FROM incidents
                    WHERE LOWER(department) = LOWER(%s)
                    ORDER BY id DESC
                    """,

                    (department,)

                ).fetchall()

            else:

                incident_rows = conn.execute(
                    """
                    SELECT *
                    FROM incidents
                    ORDER BY id DESC
                    """
                ).fetchall()

            complaint_rows = conn.execute(
                """
                SELECT id, incident_id
                FROM complaints
                """
            ).fetchall()

        # Group complaint IDs by incident.

        complaint_groups = {}

        for complaint in complaint_rows:

            incident_id = complaint["incident_id"]

            if incident_id not in complaint_groups:

                complaint_groups[incident_id] = []

            complaint_groups[incident_id].append(
                complaint["id"]
            )

        incidents_response = []

        for row in incident_rows:

            incident_db_id = row["id"]

            complaint_ids = complaint_groups.get(
                incident_db_id,
                []
            )

            incident = serialize_record(row)

            incident["db_id"] = incident_db_id

            incident["incident_id"] = format_incident_id(
                incident_db_id
            )

            incident["complaint_ids"] = complaint_ids

            incident["complaint_count"] = len(
                complaint_ids
            )

            incidents_response.append(incident)

        return jsonify({

            "success": True,

            "total_unique_incidents": len(
                incidents_response
            ),

            "incidents": incidents_response

        })

    except Exception as e:

        print("Get incidents error:", e)

        return jsonify({

            "success": False,

            "message": "Unable to retrieve incidents."

        }), 500


# =====================================================
# 16. START FLASK SERVER
# =====================================================

if __name__ == "__main__":

    app.run(
        debug=True,
        port=5000
    )