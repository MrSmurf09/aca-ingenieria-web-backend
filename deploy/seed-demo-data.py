#!/usr/bin/env python3
"""Loads demonstration data into a running deployment through the public API (no database access).

    BASE_URL=https://host/api/v1 ADMIN_EMAIL=... ADMIN_PASSWORD=... python3 seed-demo-data.py

Creates four apartments, assigns the demo resident (residente.demo@example.com) to A-101, creates three common
areas and, when RESIDENT_PASSWORD and PORTER_PASSWORD are set, example visits, reservations and incidents in several
states. Idempotent: what already exists is left as it is. Nothing is deleted.
"""
import datetime
import uuid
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
RESIDENT_PASSWORD = os.environ.get("RESIDENT_PASSWORD")
PORTER_EMAIL = os.environ.get("PORTER_EMAIL", "porteria.demo@example.com")
PORTER_PASSWORD = os.environ.get("PORTER_PASSWORD")


def call(method, path, body=None, token=None, headers=None):
    request = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
        headers={"Content-Type": "application/json", **({"Idempotency-Key": str(uuid.uuid4())} if method == "POST" else {}), **(headers or {})},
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


def login(email, password):
    status, session = call(
        "POST",
        "/authentication/login",
        {"email": email},
        headers={"credential-auth": base64.b64encode(password.encode()).decode()},
    )
    if status != 201 or not isinstance(session, dict) or "token" not in session:
        sys.exit(f"login of {email} failed with HTTP {status}")
    return session["token"]


token = login(ADMIN_EMAIL, ADMIN_PASSWORD)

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

def items_of(page):
    return page if isinstance(page, list) else (page or {}).get("items", [])


if RESIDENT_PASSWORD and PORTER_PASSWORD:
    resident_token = login(RESIDENT_EMAIL, RESIDENT_PASSWORD)
    porter_token = login(PORTER_EMAIL, PORTER_PASSWORD)
    today = datetime.date.today()
    day = lambda offset: (today + datetime.timedelta(days=offset)).isoformat()

    if items_of(call("GET", "/visit/list?limit=1", token=token)[1]):
        print("visits already exist: skipped")
    else:
        visits = [
            ("Carlos Gomez", "CC1020304050", 0, "check-in+out"),
            ("Marta Rojas", "CC52123456", 0, "check-in"),
            ("Domicilios Express", "NIT9001234", 0, None),
            ("Andres Pardo", "CC80765432", 1, None),
            ("Laura Mejia", "CC1098765432", 3, "cancel"),
        ]
        for name, document, offset, action in visits:
            status, visit = call(
                "POST", "/visit/create", {"visitorName": name, "visitorDocument": document, "visitDate": day(offset)}, resident_token
            )
            print(f"visit {name}: HTTP {status}")
            if status != 201:
                continue
            if action and action.startswith("check-in"):
                call("POST", f"/visit/{visit['id']}/check-in", token=porter_token)
            if action == "check-in+out":
                call("POST", f"/visit/{visit['id']}/check-out", token=porter_token)
            if action == "cancel":
                call("POST", f"/visit/{visit['id']}/cancel", token=resident_token)

    if items_of(call("GET", "/reservation/list?limit=1", token=token)[1]):
        print("reservations already exist: skipped")
    else:
        areas = {a["name"]: a["id"] for a in items_of(call("GET", "/common-area/list", token=token)[1])}
        reservations = [
            ("Salon social", 5, "15:00", "19:00", "approve"),
            ("Zona BBQ", 2, "12:00", "15:00", None),
            ("Gimnasio", 1, "06:00", "07:00", None),
            ("Salon social", 9, "18:00", "21:00", "cancel"),
        ]
        for area, offset, start, end, action in reservations:
            if area not in areas:
                continue
            status, reservation = call(
                "POST", "/reservation/create", {"commonAreaId": areas[area], "date": day(offset), "startTime": start, "endTime": end}, resident_token
            )
            print(f"reservation {area} {day(offset)}: HTTP {status}")
            if status != 201:
                continue
            if action == "approve":
                call("POST", f"/reservation/{reservation['id']}/approve", token=token)
            if action == "cancel":
                call("POST", f"/reservation/{reservation['id']}/cancel", token=resident_token)

    if items_of(call("GET", "/incident/list?limit=1", token=token)[1]):
        print("incidents already exist: skipped")
    else:
        incidents = [
            ("Fuga de agua en el pasillo del piso 1", "Hay agua saliendo por el techo cerca del ascensor.", "high", ["in_progress"], "Ya enviamos al plomero."),
            ("Bombillo dañado en el parqueadero", "El bombillo del cupo 14 no enciende desde el lunes.", "low", [], None),
            ("Ruido excesivo despues de las 10 pm", "El apartamento vecino hace fiestas entre semana.", "medium", ["in_progress", "resolved", "closed"], "Se hablo con los vecinos."),
        ]
        for title, description, priority, steps, comment in incidents:
            status, incident = call("POST", "/incident/create", {"title": title, "description": description, "priority": priority}, resident_token)
            print(f"incident {title[:30]}: HTTP {status}")
            if status != 201:
                continue
            for step in steps:
                call("POST", f"/incident/{incident['id']}/status", {"status": step}, token)
            if comment:
                call("POST", f"/incident/{incident['id']}/comment", {"body": comment}, token)
else:
    print("RESIDENT_PASSWORD and PORTER_PASSWORD not set: visits, reservations and incidents skipped")
print("done")
