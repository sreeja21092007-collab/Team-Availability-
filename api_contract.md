# API Contract — Team Availability Tracker

## Base URL

- Local Flask server: `http://127.0.0.1:5000`

## Endpoints

### `GET /members`

Retrieves all team members stored in SQLite (`members.db`).

**Response (`200 OK`)**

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

- Returns a JSON array ordered by `id`.
- Every object contains `id` (integer), `name` (string), `role` (string), and `available` (actual JSON boolean `true` or `false`).

### `PATCH /members/<id>`

Updates a single team member's availability.

**Request Body**

```json
{
  "available": false
}
```

**Validation Rules**

- Body must be valid JSON and must be a JSON object.
- The `available` field is mandatory.
- `available` must be an actual JSON boolean (`true` or `false`).
- Strings (`"yes"`, `"false"`, `"true"`), integers (`1`, `0`), arrays, objects, and `null` are rejected.

**Responses**

- `200 OK` — Returns the updated member object read back from SQLite:
  ```json
  {
    "id": 1,
    "name": "Harini Agarwal",
    "role": "Project lead",
    "available": false
  }
  ```
- `400 Bad Request` — Invalid JSON, non-object body, missing `available`, or non-boolean value:
  ```json
  {
    "error": "Send {\"available\": true} or false."
  }
  ```
- `404 Not Found` — Member ID does not exist:
  ```json
  {
    "error": "No member with id 99."
  }
  ```
- `500 Internal Server Error` — Returned on every `PATCH` when `FAIL_PATCH=1` is set:
  ```json
  {
    "error": "Simulated server failure (FAIL_PATCH=1)."
  }
  ```
