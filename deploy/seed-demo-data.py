#!/usr/bin/env python3
"""Loads demonstration data into a running deployment through the public API (no database access).

    BASE_URL=https://host/api/v1 ADMIN_EMAIL=... ADMIN_PASSWORD=... python3 seed-demo-data.py

Creates four apartments, assigns the demo resident (residente.demo@example.com) to A-101 and creates three common
areas. Idempotent: what already exists is left as it is. Nothing is deleted.
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.request

BASE_URL = os.environ["BASE_URL"].rstrip("/")
ADMIN_EMAIL = os.environ["ADMIN_EMAIL"]
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]
RESIDENT_EMAIL = os.environ.get("RESIDENT_EMAIL", "residente.demo@example.com")


def call(method, path, body=None, token=None, headers=None):
    request = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
        headers={"Content-Type": "application/json", **(headers or {})},
    )
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read().decode()
            return response.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as error:
        raw = error.read().decode()
        try:
            return error.code, json.loads(raw)
        except ValueError:
            return error.code, raw


status, session = call(
    "POST",
    "/authentication/login",
    {"email": ADMIN_EMAIL},
    headers={"credential-auth": base64.b64encode(ADMIN_PASSWORD.encode()).decode()},
)
if status != 201 or not isinstance(session, dict) or "token" not in session:
    sys.exit(f"login failed with HTTP {status}")
token = session["token"]

APARTMENTS = [("A", "101", 1), ("A", "102", 1), ("A", "201", 2), ("A", "202", 2)]
apartment_ids = {}
for tower, number, floor in APARTMENTS:
    status, apartment = call("POST", "/apartment/create", {"tower": tower, "number": number, "floor": floor}, token)
    if status == 201:
        apartment_ids[(tower, number)] = apartment["id"]
        print(f"apartment {tower}-{number} created")
    elif status == 409:
        print(f"apartment {tower}-{number} already exists")
    else:
        sys.exit(f"creating {tower}-{number} failed with HTTP {status}: {apartment}")

if ("A", "101") not in apartment_ids:
    status, page = call("GET", "/apartment/list?search=101&limit=50", token=token)
    for item in (page or {}).get("items", []):
        if item.get("tower") == "A" and item.get("number") == "101":
            apartment_ids[("A", "101")] = item["id"]

status, page = call("GET", "/apartment/available-residents", token=token)
residents = page if isinstance(page, list) else (page or {}).get("items", [])
resident = next((r for r in residents if r.get("email") == RESIDENT_EMAIL), None)
if resident and ("A", "101") in apartment_ids:
    status, result = call(
        "POST", f"/apartment/{apartment_ids[('A', '101')]}/residents", {"userId": resident["id"], "relation": "tenant"}, token
    )
    print(f"resident {RESIDENT_EMAIL} assigned to A-101 (HTTP {status})")
else:
    print(f"resident {RESIDENT_EMAIL} not available (already assigned or missing): nothing to assign")

AREAS = [
    {"name": "Salon social", "description": "Salon para reuniones y fiestas", "capacity": 40, "openTime": "08:00", "closeTime": "22:00", "requiresApproval": True, "isActive": True},
    {"name": "Zona BBQ", "description": "Asadores y mesas al aire libre", "capacity": 20, "openTime": "09:00", "closeTime": "21:00", "requiresApproval": False, "isActive": True},
    {"name": "Gimnasio", "description": "Equipos de cardio y pesas", "capacity": 12, "openTime": "05:00", "closeTime": "22:00", "requiresApproval": False, "isActive": True},
]
status, page = call("GET", "/common-area/list", token=token)
existing = {item.get("name") for item in (page or {}).get("items", [])} if isinstance(page, dict) else set()
for area in AREAS:
    if area["name"] in existing:
        print(f"common area {area['name']} already exists")
        continue
    status, created = call("POST", "/common-area/create", area, token)
    print(f"common area {area['name']}: HTTP {status}")
print("done")
