"""
Automated API Contract Checker for Team Availability Tracker.
Verifies all 14 contract assertions against a running server.

Usage:
    python check_members.py
    BASE_URL=http://127.0.0.1:3000 python check_members.py
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from typing import Any

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:5000").rstrip("/")


def send_request(
    method: str,
    path: str,
    raw_body: str | None = None,
    content_type: str = "application/json",
) -> tuple[int, Any]:
    url = f"{BASE_URL}{path}"
    data = raw_body.encode("utf-8") if raw_body is not None else None
    headers = {"Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = content_type

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            text = resp.read().decode("utf-8")
            try:
                return resp.status, json.loads(text)
            except ValueError:
                return resp.status, text
    except urllib.error.HTTPError as err:
        text = err.read().decode("utf-8")
        try:
            return err.code, json.loads(text)
        except ValueError:
            return err.code, text


def assert_check(number: int, description: str, condition: bool, detail: str = "") -> None:
    if condition:
        print(f"[PASS] {number:02d}. {description}")
    else:
        suffix = f" -> {detail}" if detail else ""
        print(f"[FAIL] {number:02d}. {description}{suffix}")
        sys.exit(1)


def main() -> None:
    print(f"Checking Team Availability Tracker API at {BASE_URL}\n")

    # 1. GET /members returns HTTP 200
    status, members = send_request("GET", "/members")
    assert_check(1, "GET /members returns HTTP 200", status == 200, f"got {status}")

    # 2. Response contains 5-8 members
    assert_check(
        2,
        "Response contains 5-8 members",
        isinstance(members, list) and 5 <= len(members) <= 8,
        f"got {type(members).__name__} len={len(members) if isinstance(members, list) else 'n/a'}",
    )

    # 3. Every member contains id, name, role, and available
    required_keys = {"id", "name", "role", "available"}
    has_fields = all(isinstance(m, dict) and required_keys.issubset(m.keys()) for m in members)
    assert_check(3, "Every member contains id, name, role, and available", has_fields)

    # 4. Availability is returned as an actual JSON boolean
    all_bools = all(type(m["available"]) is bool for m in members)
    assert_check(4, "Availability is returned as an actual JSON boolean", all_bools)

    target = members[0]
    member_id = target["id"]
    original_state = target["available"]
    toggled_state = not original_state

    # 5. PATCH /members/<id> successfully updates availability
    status, updated = send_request(
        "PATCH", f"/members/{member_id}", json.dumps({"available": toggled_state})
    )
    assert_check(
        5,
        f"PATCH /members/{member_id} updates availability to {toggled_state}",
        status == 200 and isinstance(updated, dict) and updated.get("available") is toggled_state,
        f"got {status} {updated}",
    )

    # 6. Updated availability is saved in SQLite (re-read via GET /members)
    status, refreshed = send_request("GET", "/members")
    matched = next((m for m in refreshed if m["id"] == member_id), None)
    assert_check(
        6,
        "Updated availability is persisted in SQLite",
        status == 200 and matched is not None and matched["available"] is toggled_state,
        f"got {matched}",
    )

    expected_error = 'Send {"available": true} or false.'

    # 7. Invalid string values return HTTP 400
    s1, b1 = send_request("PATCH", f"/members/{member_id}", json.dumps({"available": "yes"}))
    s2, b2 = send_request("PATCH", f"/members/{member_id}", json.dumps({"available": "false"}))
    assert_check(
        7,
        "Invalid string values return HTTP 400",
        s1 == 400
        and s2 == 400
        and isinstance(b1, dict)
        and b1.get("error") == expected_error
        and isinstance(b2, dict)
        and b2.get("error") == expected_error,
        f"got ({s1}, {b1}) and ({s2}, {b2})",
    )

    # 8. Integer values return HTTP 400
    s1, b1 = send_request("PATCH", f"/members/{member_id}", json.dumps({"available": 1}))
    s2, b2 = send_request("PATCH", f"/members/{member_id}", json.dumps({"available": 0}))
    assert_check(
        8,
        "Integer values return HTTP 400",
        s1 == 400 and s2 == 400 and b1.get("error") == expected_error and b2.get("error") == expected_error,
        f"got ({s1}, {b1}) and ({s2}, {b2})",
    )

    # 9. Missing available field returns HTTP 400
    status, body = send_request("PATCH", f"/members/{member_id}", json.dumps({}))
    assert_check(
        9,
        "Missing available field returns HTTP 400",
        status == 400 and isinstance(body, dict) and body.get("error") == expected_error,
        f"got {status} {body}",
    )

    # 10. Null values return HTTP 400
    status, body = send_request("PATCH", f"/members/{member_id}", json.dumps({"available": None}))
    assert_check(
        10,
        "Null values return HTTP 400",
        status == 400 and isinstance(body, dict) and body.get("error") == expected_error,
        f"got {status} {body}",
    )

    # 11. Invalid JSON returns HTTP 400
    status, body = send_request("PATCH", f"/members/{member_id}", "{invalid json")
    assert_check(
        11,
        "Invalid JSON returns HTTP 400",
        status == 400 and isinstance(body, dict) and body.get("error") == expected_error,
        f"got {status} {body}",
    )

    # 12. Unknown member IDs return HTTP 404
    status, body = send_request("PATCH", "/members/99", json.dumps({"available": True}))
    assert_check(
        12,
        "Unknown member IDs return HTTP 404",
        status == 404 and isinstance(body, dict) and body.get("error") == "No member with id 99.",
        f"got {status} {body}",
    )

    # 13. Invalid requests do not change the saved state
    status, after_invalid = send_request("GET", "/members")
    matched_after = next((m for m in after_invalid if m["id"] == member_id), None)
    assert_check(
        13,
        "Invalid requests do not change the saved state",
        status == 200 and matched_after is not None and matched_after["available"] is toggled_state,
        f"got {matched_after}",
    )

    # 14. The member can be switched back to the original state
    status, restored = send_request(
        "PATCH", f"/members/{member_id}", json.dumps({"available": original_state})
    )
    assert_check(
        14,
        "Member can be switched back to the original state",
        status == 200 and isinstance(restored, dict) and restored.get("available") is original_state,
        f"got {status} {restored}",
    )

    print("\nAll 14 API contract checks passed successfully.")


if __name__ == "__main__":
    main()
