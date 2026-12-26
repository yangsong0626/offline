"""Check docs/events.json against the weekly-update rules before building; exit 1 if any rule is broken.

Errors (must fix): missing fields, bad values, duplicate ids, end_date before date, events that have already ended,
a weekend that isn't Fri–Sun, a week that isn't Fri–Thu.
Warnings (worth a look): a city with fewer than 5 free events, NYC/NJ without 5–8 weekend picks (why + tips),
a pick with only one language, an event without coordinates, a link to a home or listing page without "find".
--prune removes ended events (end_date, or date for one-day events, before today) and rewrites the file.
Usage: python3 tools/check.py [--prune] [--today YYYY-MM-DD]
"""
import json, os, re, sys
from datetime import date

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "events.json")
REQUIRED = ["id", "tier", "title_zh", "title_en", "venue", "address", "date", "free", "desc_zh", "desc_en", "url", "audience", "cat"]
ALLOWED = {"cat": {"fest", "out", "show", "lib", "mus", "food"}, "tier": {"A", "B", "C"}, "audience": {"family", "adult", "all"}, "free": {True, False}}
PICK_CITIES, PICKS, MIN_FREE = ("nyc", "nj"), range(5, 9), 5
LISTING = re.compile(r"^https?://[^/]+(/(events?|calendars?|things-to-do|whats-on|programs?|activities|kids|kids_week)?)?/?$", re.I)
DAY, TIME = re.compile(r"\d{4}-\d{2}-\d{2}$"), re.compile(r"(\d{2}:\d{2})?$")

def last_day(e): return e.get("end_date") or e["date"]

def event_errors(e):
    missing = [k for k in REQUIRED if k not in e or e[k] == ""]
    if missing: return ["missing " + ", ".join(missing)]
    errs = [f"{k}={e[k]!r}" for k, ok in ALLOWED.items() if e[k] not in ok]
    errs += [f"{k}={e[k]!r} is not YYYY-MM-DD" for k in ("date", "end_date") if k in e and not DAY.match(e[k])]
    errs += [f"{k}={e[k]!r} is not HH:MM" for k in ("start", "end") if not TIME.match(e.get(k) or "")]
    if e.get("end_date", e["date"]) < e["date"]: errs.append(f"end_date {e['end_date']} is before date {e['date']}")
    if not e["url"].startswith(("http://", "https://")): errs.append(f"url {e['url']!r}")
    return errs

def range_errors(data):
    wd = lambda d: date.fromisoformat(d).weekday()
    wk, full = data["weekend"], data.get("week")
    errs = [] if (wd(wk["start"]), wd(wk["end"])) == (4, 6) else [f"weekend {wk['start']}..{wk['end']} is not Fri–Sun"]
    if full and (full["start"] != wk["start"] or wd(full["end"]) != 3):
        errs.append(f"week {full['start']}..{full['end']} is not the weekend's Friday through Thursday")
    return errs

ONLINE_REQUIRED = ["id", "emoji", "audience", "title_zh", "title_en", "desc_zh", "desc_en", "url"]

def online_errors(data):
    """events.json "online": the stay-in picks shown on rainy days."""
    errs, seen = [], set()
    for o in data.get("online", []):
        miss = [k for k in ONLINE_REQUIRED if not o.get(k)]
        if miss: errs.append(f"online {o.get('id', '?')}: missing {', '.join(miss)}"); continue
        if o["id"] in seen: errs.append(f"online {o['id']}: duplicate id")
        seen.add(o["id"])
        if o["audience"] not in ALLOWED["audience"]: errs.append(f"online {o['id']}: audience={o['audience']!r}")
        if not o["url"].startswith("https://"): errs.append(f"online {o['id']}: url {o['url']!r}")
    return errs

def check(data, today):
    errors, warnings, seen = [f"(file) {x}" for x in range_errors(data) + online_errors(data)], [], set()
    wk = data["weekend"]
    for cid, city in data["cities"].items():
        evs = city["events"]
        for e in evs:
            where = f"{cid}/{e.get('id', '?')}"
            errors += [f"{where}: {x}" for x in event_errors(e)]
            if e.get("id") in seen: errors.append(f"{where}: duplicate id")
            seen.add(e.get("id"))
            if "date" in e and last_day(e) < today: errors.append(f"{where}: ended {last_day(e)} (run with --prune)")
            if e.get("url") and LISTING.match(e["url"]) and not e.get("find"):
                warnings.append(f"{where}: url is a home or listing page; link the event's own page or add \"find\"")
            if not e.get("geo"): warnings.append(f"{where}: no geo; give a full street address and rerun geocode.py")
            for f in ("why", "tips"):
                if bool(e.get(f + "_zh")) != bool(e.get(f + "_en")): warnings.append(f"{where}: {f}_zh / {f}_en only in one language")
        free = sum(1 for e in evs if e.get("free"))
        if free < MIN_FREE: warnings.append(f"{cid}: {free} free events (want at least {MIN_FREE})")
        if cid in PICK_CITIES:
            picks = [e for e in evs if e.get("why_zh") and e.get("date", "") <= wk["end"] and last_day(e) >= wk["start"]]
            if len(picks) not in PICKS: warnings.append(f"{cid}: {len(picks)} weekend picks with why_zh (want {PICKS.start}–{PICKS.stop - 1})")
            warnings += [f"{cid}/{e['id']}: weekend pick without tips_zh" for e in picks if not e.get("tips_zh")]
    return errors, warnings

def prune(data, today):
    n = 0
    for city in data["cities"].values():
        keep = [e for e in city["events"] if last_day(e) >= today]
        n += len(city["events"]) - len(keep)
        city["events"] = keep
    return n

def main():
    args = sys.argv[1:]
    today = args[args.index("--today") + 1] if "--today" in args else date.today().isoformat()
    data = json.load(open(PATH, encoding="utf-8"))
    if "--prune" in args:
        n = prune(data, today)
        json.dump(data, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        print(f"pruned {n} ended events")
    errors, warnings = check(data, today)
    for w in warnings: print("warning:", w)
    for x in errors: print("ERROR:", x)
    total = sum(len(c["events"]) for c in data["cities"].values())
    print(f"{total} events, {len(errors)} errors, {len(warnings)} warnings")
    sys.exit(1 if errors else 0)

if __name__ == "__main__":
    main()
