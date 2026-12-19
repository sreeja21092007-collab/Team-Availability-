# Team Availability Tracker

**VirtualWorks – Full Stack Development Internship | Task 5**

A full-stack Team Availability Tracker built with **HTML5, CSS3, Vanilla JavaScript (Fetch API), Python Flask, and SQLite3**. It displays all eight team members, lets users toggle availability with server-confirmed updates, persists every change in SQLite, and rolls back cleanly whenever a request fails.

## Project Objectives

- View all team members with their names, roles, avatars/initials, and saved availability status.
- Toggle a member between **Available** and **Unavailable** via an accessible switch.
- Persist every availability update in a local SQLite database (`members.db`).
- Keep the dashboard summary counts strictly synchronized with server-confirmed data.
- Prevent unsaved UI states through safe pending locks and failure rollback.

## Features

- **Server-confirmed updates**: Card colour, status label, and summary counts update only after HTTP `200` confirmation from the backend.
- **Strict request validation**: Accepts only valid JSON objects with an actual JSON boolean `available` field (`true` or `false`).
- **Reliable failure rollback**: Handles `FAIL_PATCH=1` (`HTTP 500`), offline mode, network failures, and slow connections without leaving stale state.
- **Duplicate-request guard**: Disables a pending member's toggle and dims its card while its `PATCH` request is in flight.
- **Persistent SQLite seeding**: Loads all 8 members from `members.json` once on initial startup and preserves saved states across restarts.
- **Responsive dashboard**: CSS Grid layout adapts from single-column mobile phones to multi-column desktop monitors with touch targets `>= 44 × 44 px`.
- **Availability filter tabs**: Filter cards by `All`, `Available`, or `Unavailable` while keeping summary totals reflective of the entire team.

## Technology Stack

- **Frontend**: HTML5, CSS3 (CSS Grid & Flexbox), Vanilla JavaScript, Fetch API
- **Backend**: Python 3, Flask REST API
- **Database**: SQLite3 (`members.db`, parameterized queries)

## Database Schema

Table: `members` (inside `members.db`)

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY` | Unique member ID |
| `name` | `TEXT` | `NOT NULL` | Full member name |
| `role` | `TEXT` | `NOT NULL` | Job role |
| `available` | `INTEGER` | `NOT NULL DEFAULT 0` | Stored as `0` (unavailable) or `1` (available) |

On first startup, the server reads `members.json` and inserts the 8 sample team members once. Existing rows are never duplicated or overwritten on restart.

## API Documentation

### `GET /members`

Returns all team members ordered by `id` with `available` converted to a real JSON boolean (`200 OK`):

```json
[
  {
    "id": 1,
    "name": "Harini Agarwal",
    "role": "Project lead",
    "available": true
  },
  {
    "id": 2,
    "name": "Deepa Gupta",
    "role": "Frontend developer",
    "available": false
  }
]
```

### `PATCH /members/<id>`

Request body:

```json
{
  "available": false
}
```

Status codes:
- `200 OK` — Returns the updated member read back from SQLite.
- `400 Bad Request` — `{"error": "Send {\"available\": true} or false."}`
- `404 Not Found` — `{"error": "No member with id 99."}`
- `500 Internal Server Error` — Returned when `FAIL_PATCH=1` is set.

See [api_contract.md](api_contract.md) for full details.

## Installation & Running Locally

### Windows (PowerShell)

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

### macOS / Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5000` in your browser.

## Testing the API

With the Flask server running in one terminal, open a second terminal and run:

**Windows**

```powershell
.venv\Scripts\python check_members.py
```

**macOS / Linux**

```bash
.venv/bin/python check_members.py
```

All 14 contract checks must print `[PASS]`.

## Failure Testing

See [failure_testing.md](failure_testing.md) for step-by-step tests:

1. **Flask Failure Simulation (`FAIL_PATCH=1`)**:
   - Windows PowerShell: `$env:FAIL_PATCH = "1"; .venv\Scripts\python app.py`
   - macOS / Linux: `FAIL_PATCH=1 .venv/bin/python app.py`
2. **Browser Offline Mode**: DevTools -> Network -> Offline, then toggle a card.
3. **Slow Network**: DevTools -> Network -> Slow 3G, verify card dims, toggle disables, and duplicate requests are blocked.

## Mobile Testing

Open DevTools -> Toggle Device Toolbar (`Ctrl+Shift+M` / `Cmd+Shift+M`) and verify `375×812`, `390×844`, and `768×1024` against [mobile_checklist.md](mobile_checklist.md).

## Project Folder Structure

```text
team-availability-tracker/
├── app.py
├── members.json
├── requirements.txt
├── members.db            (generated automatically on first run)
├── check_members.py
├── api_contract.md
├── failure_testing.md
├── mobile_checklist.md
├── README.md
└── static/
    ├── index.html
    ├── app.js
    └── style.css
```

## Screenshots

- **Desktop View**: *(Capture `docs/desktop-screenshot.png` at `1440×900` and link here)*
- **Mobile View**: *(Capture `docs/mobile-screenshot.png` at `390×844` and link here)*

## Key Learning Outcomes

- Designing a strict REST API contract with real JSON boolean validation and meaningful HTTP status codes.
- Using SQLite3 safely with parameterized queries, transactions, and idempotent initial seeding.
- Implementing server-authoritative UI updates without relying on `localStorage`.
- Building accessible, responsive dashboards with CSS Grid and `>= 44 px` touch controls.
- Handling failure scenarios gracefully with pending locks, rollback logic, and user-friendly error alerts.

## Publishing to GitHub

```bash
git init
git add .
git commit -m "Complete Team Availability Tracker (VirtualWorks Task 5)"
git branch -M main
git remote add origin https://github.com/<your-username>/team-availability-tracker.git
git push -u origin main
```
