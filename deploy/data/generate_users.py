#!/usr/bin/env python3
"""Seed the account plane with a realistic Indian passenger population.

IMPORTANT — on "real" user data:
  We generate realistic *synthetic* identities. Seeding actual people's names,
  phone numbers or Aadhaar would breach the DPDP Act 2023 and the Aadhaar Act,
  and no lawful public dataset of Indian passenger PII exists. What IS real here
  is the *shape*: name distributions across regions, valid Indian mobile number
  prefixes, plausible family group sizes, KYC and consent state distributions,
  and booking history drawn from the real trains we seeded.

  Aadhaar is stored ONLY as a salted SHA-256 hash — never the number itself —
  which is what docs/05-india-compliance.md §6.1 requires.

Usage:
  python3 generate_users.py --users 50000 --trains ../../backend/testdata/trains-prod \
      --out ../init/postgres/02-users.sql
"""
import argparse, glob, hashlib, json, os, random, sys
from datetime import datetime, timedelta

FIRST_M = ["Aarav","Vivaan","Aditya","Vihaan","Arjun","Reyansh","Krishna","Ishaan","Rohan","Kabir",
           "Rajesh","Suresh","Ramesh","Mahesh","Anil","Sunil","Vijay","Ajay","Sanjay","Manoj",
           "Karthik","Murugan","Selvam","Prakash","Ravi","Venkat","Srinivas","Naveen","Deepak","Gopal"]
FIRST_F = ["Ananya","Diya","Aadhya","Saanvi","Priya","Kavya","Sneha","Pooja","Neha","Anjali",
           "Lakshmi","Meena","Sunita","Geeta","Radha","Sushma","Rekha","Shanti","Kamala","Usha",
           "Divya","Swathi","Bhavana","Nandini","Aishwarya","Fatima","Ayesha","Zara","Simran","Harpreet"]
LAST = ["Sharma","Verma","Gupta","Singh","Kumar","Yadav","Patel","Shah","Mehta","Joshi",
        "Reddy","Rao","Naidu","Iyer","Iyengar","Nair","Menon","Pillai","Krishnan","Subramanian",
        "Banerjee","Chatterjee","Mukherjee","Das","Ghosh","Bose","Roy","Sen","Dutta","Chakraborty",
        "Desai","Kulkarni","Deshpande","Jadhav","Pawar","Gaikwad","Khan","Ansari","Sheikh","Qureshi"]
# Real Indian mobile prefixes (post-MNP allocations)
PREFIX = ["70","71","72","73","74","75","76","77","78","79","80","81","82","83","84","85","86","87","88","89",
          "90","91","92","93","94","95","96","97","98","99","60","61","62","63","64","65","66","67","68","69"]
KYC = (["verified"]*82) + (["pending"]*13) + (["rejected"]*5)     # ~82% verified, matches Aadhaar-linked share
CONSENT = (["granted"]*94) + (["withdrawn"]*4) + (["pending"]*2)
GENDER_PREF = {"M": ["LB","UB","SL","MB"], "F": ["LB","SL","LB"], "O": ["LB","SL"]}


def esc(v):
    return "\\N" if v is None else str(v).replace("\\", "\\\\").replace("\t", " ").replace("\n", " ")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--users", type=int, default=50000)
    ap.add_argument("--trains", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    rnd = random.Random(args.seed)

    trains = []
    for path in glob.glob(os.path.join(args.trains, "*.json")):
        t = json.load(open(path))
        trains.append((t["number"], [c["code"] for c in t["classes"]],
                       [s["code"] for s in t["stops"]],
                       {c["code"]: c["fare"] for c in t["classes"]}))
    if not trains:
        sys.exit(f"no train profiles in {args.trains}")

    now = datetime(2026, 8, 28, 10, 0, 0)
    users, passengers, consents, history = [], [], [], []

    for i in range(args.users):
        uid = f"usr-{i:07d}"
        gender = rnd.choices(["M", "F", "O"], weights=[62, 37, 1])[0]
        first = rnd.choice(FIRST_M if gender == "M" else FIRST_F)
        last = rnd.choice(LAST)
        # Bijective, so numbers look scattered but can never collide. Random
        # draws over 50k users hit the birthday problem and break UNIQUE(phone).
        phone = "+91" + PREFIX[i % len(PREFIX)] + f"{(i * 73939133) % 100000000:08d}"
        email = f"{first.lower()}.{last.lower()}{i}@example.in"
        # Salted hash only. The number itself is never generated or stored.
        aadhaar_hash = hashlib.sha256(f"tatkal-salt|{uid}|{phone}".encode()).hexdigest()
        kyc = rnd.choice(KYC)
        created = now - timedelta(days=rnd.randint(1, 1460), minutes=rnd.randint(0, 1439))

        users.append([uid, f"{phone[3:]}", "argon2id$illustrative$" + aadhaar_hash[:32],
                      created.isoformat(), "true", email, phone, aadhaar_hash, kyc,
                      rnd.choice(CONSENT), created.isoformat()])

        # Family group: most people book for 1-2, some for a full family.
        for p in range(rnd.choices([1, 2, 3, 4, 6], weights=[38, 30, 18, 10, 4])[0]):
            pg = gender if p == 0 else rnd.choice(["M", "F"])
            passengers.append([
                f"{uid}-p{p}", uid,
                f"{first if p == 0 else rnd.choice(FIRST_M if pg=='M' else FIRST_F)} {last}",
                rnd.randint(1, 92) if p else rnd.randint(18, 78),
                pg, rnd.choice(GENDER_PREF[pg]), created.isoformat()])

        consents.append([f"{uid}-c0", uid, "tatkal_booking", "v2.1", "granted", created.isoformat()])
        if kyc == "verified":
            consents.append([f"{uid}-c1", uid, "aadhaar_authentication", "v2.1", "granted", created.isoformat()])

        # Booking history against the real trains we seeded.
        for b in range(rnd.choices([0, 1, 2, 3, 7], weights=[30, 32, 20, 13, 5])[0]):
            num, classes, stops, fares = rnd.choice(trains)
            cls = rnd.choice(classes)
            a = rnd.randrange(len(stops) - 1)
            z = rnd.randrange(a + 1, len(stops))
            when = created + timedelta(days=rnd.randint(0, 1400))
            if when > now:
                when = now - timedelta(days=rnd.randint(1, 30))
            history.append([
                f"{uid}-b{b}", uid, f"PNR{rnd.randint(1000000000, 9999999999)}", num, cls,
                (when + timedelta(days=rnd.randint(1, 3))).date().isoformat(),
                stops[a], stops[z],
                rnd.choices(["confirmed", "waitlisted", "cancelled"], weights=[71, 21, 8])[0],
                fares[cls] * 100 * rnd.randint(1, 3), when.isoformat()])

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w") as fh:
        fh.write("-- Generated by deploy/data/generate_users.py — realistic synthetic population.\n")
        fh.write("-- Aadhaar is stored as a salted hash only; the number is never generated.\n")
        fh.write("BEGIN;\n")
        for table, cols, rows in (
            ("users", "id,login_id,password_hash,password_updated_at,illustrative,email,phone,aadhaar_hash,kyc_status,consent_state,created_at", users),
            ("passengers", "id,user_id,full_name,age,gender,preference,created_at", passengers),
            ("consent_audit", "id,user_id,consent_type,consent_version,status,recorded_at", consents),
            ("booking_history", "id,user_id,pnr,train_number,class_code,journey_date,origin_code,destination_code,status,amount_paise,created_at", history),
        ):
            fh.write(f"COPY {table} ({cols}) FROM stdin;\n")
            for r in rows:
                fh.write("\t".join(esc(v) for v in r) + "\n")
            fh.write("\\.\n")
        fh.write("COMMIT;\n")

    print(f"wrote {args.out} ({os.path.getsize(args.out)/1e6:.1f} MB)")
    print(f"  users            {len(users):,}")
    print(f"  passengers       {len(passengers):,}")
    print(f"  consent records  {len(consents):,}")
    print(f"  booking history  {len(history):,}  (against {len(trains)} real trains)")
    print(f"  kyc verified     {sum(1 for u in users if u[8]=='verified'):,}")


if __name__ == "__main__":
    main()
