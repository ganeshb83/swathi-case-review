"""Fetch only aggregate counts and publish no raw events or distinct IDs."""
import datetime as dt
import json
import os
import re
import urllib.request
from pathlib import Path
PROJECT = "829200"
HOST = "https://us.posthog.com"
key = os.environ.get("POSTHOG_QUERY_KEY", "")
if not key:
    raise SystemExit("POSTHOG_QUERY_KEY is not configured; no data published.")
where = "event = 'swathi_pageview' AND properties.site = 'swathi-case-review'"
def query(sql):
    body = json.dumps({"query":{"kind":"HogQLQuery","query":sql,"name":"Public case-study aggregate"}}).encode()
    req = urllib.request.Request(f"{HOST}/api/projects/{PROJECT}/query/", data=body, headers={"Authorization":f"Bearer {key}","Content-Type":"application/json"},method="POST")
    try:
        with urllib.request.urlopen(req,timeout=60) as response:
            result=json.load(response)
        return result["results"]
    except Exception as exc:
        raise SystemExit(f"PostHog query failed ({type(exc).__name__}); existing aggregates retained.") from None
totals = query(f"SELECT uniqExact(distinct_id), count() FROM events WHERE {where}")
country = query(f"SELECT properties.$geoip_country_code AS country, uniqExact(distinct_id) AS browsers FROM events WHERE {where} AND timestamp >= now() - INTERVAL 30 DAY GROUP BY country HAVING browsers >= 5 ORDER BY browsers DESC")
cities = query(f"""SELECT properties.$geoip_country_code AS country, properties.$geoip_city_name AS city, uniqExact(distinct_id) AS browsers FROM events WHERE {where} AND properties.city_aggregate_consent = true AND timestamp >= now() - INTERVAL 30 DAY GROUP BY country, city HAVING browsers >= 5 ORDER BY browsers DESC""")
if len(totals)!=1 or len(totals[0])!=2:raise SystemExit("Unexpected aggregate result; no data published.")
visitors, views=map(int,totals[0])
result={"status":"ready","generated_at":dt.datetime.now(dt.timezone.utc).isoformat(),"visitors":visitors,"pageviews":views,"country_window_days":30,"minimum_country_visitors":5,"countries":[],"city_window_days":30,"minimum_city_visitors":5,"cities":[]}
for code,count in country:
    if isinstance(code,str) and re.fullmatch("[A-Z]{2}",code) and int(count)>=5:
        result["countries"].append({"code":code,"visitors":int(count)})
for code,city,count in cities:
    if (isinstance(code,str) and re.fullmatch("[A-Z]{2}",code)
        and isinstance(city,str) and 0 < len(city.strip()) <= 100
        and not any(ord(c) < 32 for c in city) and int(count)>=5):
        result["cities"].append({"code":code,"city":city.strip(),"visitors":int(count)})
Path("visitor-stats.json").write_text(json.dumps(result,indent=2)+"\n")
print("Aggregate snapshot generated; no raw visitor records returned to public branch.")
