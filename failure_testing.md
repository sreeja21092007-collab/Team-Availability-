# Failure Testing Guide — Team Availability Tracker

Verify that the frontend never displays unsaved availability states when requests fail, disconnect, or stall.

## Test 1: Flask Failure Simulation (`FAIL_PATCH=1`)

**Windows PowerShell**

```powershell
$env:FAIL_PATCH = "1"
.venv\Scripts\python app.py
```

**macOS / Linux**

```bash
FAIL_PATCH=1 .venv/bin/python app.py
```

**Steps**
1. Open the dashboard in your browser (`http://127.0.0.1:5000`).
2. Note the current Available Members count and a member's card colour.
3. Click the member's toggle switch.

**Expected Result**
- `PATCH /members/<id>` returns HTTP `500`.
- The toggle switches back to its original position.
- The card keeps its original green or grey colour.
- The Available Members and Unavailable Members counts do not change.
- A clear error notification banner appears.

## Test 2: Browser Offline Mode

1. Run the server normally (without `FAIL_PATCH=1`).
2. Open Browser Developer Tools (`F12`).
3. Go to the **Network** tab and select **Offline**.
4. Click an availability toggle.

**Expected Result**
- The `PATCH` request fails due to the lost connection.
- The toggle returns to its previous position.
- The dashboard summary counts remain unchanged.
- A friendly error notification explains the connection failure.

## Test 3: Slow Network (Slow 3G)

1. In Developer Tools -> **Network**, choose **Slow 3G**.
2. Click an availability toggle (and try clicking it again immediately).

**Expected Result**
- The toggle becomes temporarily disabled while the request is in flight.
- The card dims slightly and displays `Updating…`.
- Duplicate `PATCH` requests are blocked until the first request settles.
- The card colour and dashboard summary update only after HTTP `200` is received.
