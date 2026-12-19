"""
Team Availability Tracker - Flask + SQLite3 Backend
VirtualWorks Full Stack Development Internship | Task 5
"""

from __future__ import annotations

import json
import os
import sqlite3
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "members.db"
SEED_PATH = BASE_DIR / "members.json"
STATIC_DIR = BASE_DIR / "static"

INVALID_BODY_ERROR = 'Send {"available": true} or false.'

app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")


def get_db_connection() -> sqlite3.Connection:
    """Open a SQLite connection with dict-like row access."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create the members table and seed initial records only once."""
    with get_db_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS members (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                available INTEGER NOT NULL DEFAULT 0
            )
            """
        )

        row_count = conn.execute("SELECT COUNT(*) FROM members").fetchone()[0]
        if row_count == 0 and SEED_PATH.exists():
            with SEED_PATH.open("r", encoding="utf-8") as seed_file:
                seed_members: list[dict[str, Any]] = json.load(seed_file)

            conn.executemany(
                """
                INSERT INTO members (id, name, role, available)
                VALUES (?, ?, ?, ?)
                """,
                [
                    (
                        int(member["id"]),
                        str(member["name"]),
                        str(member["role"]),
                        1 if bool(member.get("available", False)) else 0,
                    )
                    for member in seed_members
                ],
            )
        conn.commit()


def serialize_member(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a SQLite row into the API contract JSON structure."""
    return {
        "id": int(row["id"]),
        "name": str(row["name"]),
        "role": str(row["role"]),
        "available": bool(row["available"]),
    }


def fail_patch_enabled() -> bool:
    """Return True when FAIL_PATCH=1 is configured for failure testing."""
    return os.environ.get("FAIL_PATCH") == "1"


@app.route("/")
def index():
    """Serve the dashboard frontend."""
    return send_from_directory(STATIC_DIR, "index.html")


@app.get("/members")
def list_members():
    """Return all team members and their saved availability as JSON booleans."""
    with get_db_connection() as conn:
        rows = conn.execute(
            "SELECT id, name, role, available FROM members ORDER BY id ASC"
        ).fetchall()
    return jsonify([serialize_member(row) for row in rows]), 200


@app.patch("/members/<member_id>")
def update_member(member_id: str):
    """Update a member's availability after strict JSON boolean validation."""
    if fail_patch_enabled():
        return jsonify({"error": "Simulated server failure (FAIL_PATCH=1)."}), 500

    # Parse JSON body safely so malformed payloads always produce HTTP 400 JSON.
    raw_body = request.get_data(cache=False, as_text=True)
    if not raw_body or not raw_body.strip():
        return jsonify({"error": INVALID_BODY_ERROR}), 400

    try:
        payload = json.loads(raw_body)
    except (ValueError, TypeError):
        return jsonify({"error": INVALID_BODY_ERROR}), 400

    if not isinstance(payload, dict):
        return jsonify({"error": INVALID_BODY_ERROR}), 400

    if "available" not in payload:
        return jsonify({"error": INVALID_BODY_ERROR}), 400

    available = payload["available"]
    # Strictly require an actual JSON boolean (reject 0, 1, "true", "false", "yes", null).
    if type(available) is not bool:
        return jsonify({"error": INVALID_BODY_ERROR}), 400

    if not (member_id.isascii() and member_id.isdigit()):
        return jsonify({"error": f"No member with id {member_id}."}), 404

    numeric_id = int(member_id)
    available_int = 1 if available else 0

    with get_db_connection() as conn:
        cursor = conn.execute(
            "UPDATE members SET available = ? WHERE id = ?",
            (available_int, numeric_id),
        )
        if cursor.rowcount == 0:
            return jsonify({"error": f"No member with id {numeric_id}."}), 404

        conn.commit()
        updated_row = conn.execute(
            "SELECT id, name, role, available FROM members WHERE id = ?",
            (numeric_id,),
        ).fetchone()

    return jsonify(serialize_member(updated_row)), 200


# Ensure database exists and is seeded even when imported by a WSGI server.
init_db()


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=False)
