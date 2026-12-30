"""Build plants_full.json: your curated list plus every species Pl@ntNet lists.

Setup:  get a free API key at https://my.plantnet.org
Run:    PLANTNET_API_KEY=yourkey python build_full_plants.py
        (Windows PowerShell: $env:PLANTNET_API_KEY="yourkey"; python build_full_plants.py)

Reads plants.json from the current folder. Writes plants_full.json and review.txt.
"""
import json
import os
import time
import urllib.parse
import urllib.request

# Check certificates the way Windows does, if truststore is installed.
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass


def get(url, params, tries=3):
    full = url + "?" + urllib.parse.urlencode(params)
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(full, timeout=120) as r:
                return json.load(r)
        except Exception:
            if attempt == tries - 1:
                raise
            time.sleep(5 * (attempt + 1))


def gbif_match(name):
    return get("https://api.gbif.org/v1/species/match",
               {"name": name, "kingdom": "Plantae", "strict": "true"})


def plantnet_species(key):
    page, size = 1, 1000
    while True:
        try:
            batch = get("https://my-api.plantnet.org/v2/species",
                        {"api-key": key, "page": page, "pageSize": size})
        except urllib.error.HTTPError as e:
            if e.code == 404 and page > 1:
                return
            raise
        yield from batch
        if len(batch) < size:
            return
        page += 1


def add_unique(entry, field, values):
    current = entry.get(field, [])
    for v in values:
        if v and v not in current:
            current.append(v)
    if current:
        entry[field] = current


def merge_synonyms(plants, review):
    """Merge entries only when GBIF gives an exact match to the same species."""
    merged, out = {}, []
    for p in plants:
        m = gbif_match(p["scientific_name"])
        if m.get("matchType") != "EXACT" or m.get("rank") != "SPECIES":
            review.append(f"Not merged, check by hand: {p['scientific_name']} "
                          f"({m.get('matchType')}, {m.get('rank')})")
            out.append(p)
            continue
        key = m.get("acceptedUsageKey") or m["usageKey"]
        accepted = m.get("species") or p["scientific_name"]
        if key not in merged:
            entry = dict(p, gbif_id=str(key))
            if accepted != p["scientific_name"]:
                add_unique(entry, "aliases", [p["scientific_name"]])
                entry["scientific_name"] = accepted
            merged[key] = entry
            out.append(entry)
            continue
        entry = merged[key]
        old_names = [p["scientific_name"]] + p.get("aliases", [])
        add_unique(entry, "aliases",
                   [n for n in old_names if n != entry["scientific_name"]])
        for field, other in (("english_name", "other_english_names"),
                             ("hindi_name", "other_hindi_names")):
            if p[field] != entry[field]:
                add_unique(entry, other, [p[field]])
        if p.get("toxic"):
            entry["toxic"] = True
        review.append(f"Merged {p['scientific_name']} into {entry['scientific_name']}")
    return out


def add_plantnet(plants, species, review):
    by_id = {p["gbif_id"]: p for p in plants if p.get("gbif_id")}
    by_name = {}
    for p in plants:
        for n in [p["scientific_name"]] + p.get("aliases", []):
            by_name[n.lower()] = p
    added = 0
    for s in species:
        name = s["scientificNameWithoutAuthor"]
        gbif_id = str(s.get("gbifId") or "")
        found = by_id.get(gbif_id) or by_name.get(name.lower())
        if found:
            if gbif_id:
                found["gbif_id"] = gbif_id
            if name != found["scientific_name"]:
                add_unique(found, "aliases", [name])
            continue
        common = s.get("commonNames") or []
        entry = {"scientific_name": name,
                 "english_name": common[0] if common else "",
                 "hindi_name": "",
                 "gbif_id": gbif_id,
                 "data_status": "name_only"}
        plants.append(entry)
        by_name[name.lower()] = entry
        if gbif_id:
            by_id[gbif_id] = entry
        added += 1
    review.append(f"Added {added} species from Pl@ntNet (names only)")
    return plants


def main():
    key = os.environ.get("PLANTNET_API_KEY")
    if not key:
        raise SystemExit("Set PLANTNET_API_KEY first (see the top of this file).")
    with open("plants.json", encoding="utf-8") as f:
        plants = json.load(f)
    review = []
    plants = merge_synonyms(plants, review)
    plants = add_plantnet(plants, plantnet_species(key), review)
    with open("plants_full.json", "w", encoding="utf-8") as f:
        json.dump(plants, f, ensure_ascii=False, indent=2)
    with open("review.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(review))
    print(f"{len(plants)} plants written to plants_full.json. Read review.txt.")


if __name__ == "__main__":
    main()