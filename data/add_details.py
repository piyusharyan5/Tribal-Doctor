"""Add a Wikipedia summary to every plant in plants_full.json.

Run inside the data folder:  python add_details.py
Stop any time with Ctrl+C and run again: it continues where it stopped.
"""
import json, os, time, urllib.error, urllib.parse, urllib.request

FILE = "plants_full.json"
API = "https://en.wikipedia.org/w/api.php"


def fetch(names):
    """Return {name: details} for the names that have an article."""
    query = {"action": "query", "format": "json", "formatversion": 2,
             "prop": "extracts|info", "inprop": "url", "exintro": 1,
             "explaintext": 1, "exlimit": 20, "redirects": 1,
             "titles": "|".join(names)}
    request = urllib.request.Request(
        API + "?" + urllib.parse.urlencode(query),
        headers={"User-Agent": "TribalDoctor/1.0 (student plant project)"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                data = json.load(response)["query"]
            break
        except (urllib.error.URLError, TimeoutError, KeyError, ValueError):
            if attempt == 5:
                raise
            time.sleep(10 * (attempt + 1))  # slow down, then retry

    moved = {m["from"]: m["to"]
             for key in ("normalized", "redirects") for m in data.get(key, [])}
    pages = {p["title"]: p for p in data["pages"]}
    found = {}
    for name in names:
        title = name
        for _ in range(3):
            title = moved.get(title, title)
        page = pages.get(title, {})
        # A redirect to the genus page is not about this species: skip it.
        if page.get("extract") and title != name.split()[0]:
            found[name] = {"summary": page["extract"][:900],
                           "source": page["fullurl"]}
    return found


def save(plants):
    with open(FILE + ".tmp", "w", encoding="utf-8") as f:
        json.dump(plants, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(FILE + ".tmp", FILE)


def main():
    with open(FILE, encoding="utf-8") as f:
        plants = json.load(f)
    todo = [p for p in plants if "details" not in p]
    try:
        for i in range(0, len(todo), 20):
            batch = todo[i:i + 20]
            found = fetch([p["scientific_name"] for p in batch])
            for p in batch:
                p["details"] = found.get(p["scientific_name"])  # None = no article
            if i % 1000 == 0:
                save(plants)
                print(f"{i + len(batch)} of {len(todo)} checked")
            time.sleep(1)
    finally:
        save(plants)
        print(sum(bool(p.get("details")) for p in plants), "plants have details")


if __name__ == "__main__":
    main()
