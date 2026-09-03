#!/usr/bin/env python3
"""
Extracts an Overture Places metro as import-ready CSV.

This supersedes the ad-hoc extract that produced the first Chicago file. That one dropped
geometry, which cost the directory every proximity feature it had — no `geo` in schema.org, no
distance sort, no local-pack eligibility — and needed a separate re-pull and backfill to
recover. Coordinates are a first-class column here so that cannot recur.

WHAT IS FILTERED OUT, AND WHY

  operating_status = 'closed'   A directory that sends someone to a shut business is worse than
                                one that omits it. Overture states this; we should honour it.
  names.primary IS NULL         A listing with no name has nothing to show and no slug.
  confidence < --min-confidence Overture's own certainty that the place is real. Default 0
                                (keep everything) so the choice is explicit, not silent.

Places are POINT geometries, so bbox degenerates to the point itself (xmin == xmax) — exact
coordinates without the spatial extension or WKB decoding, and Overture sorts on bbox, so the
same predicate prunes row groups before they are fetched.

Only the FIRST address, phone, website and email are taken. Overture may hold several; a
directory row has one of each, and picking the first is Overture's own ordering rather than a
judgement we are equipped to make.

Usage:
    python3 extract-overture-places.py --release 2026-08-19.0 \
        --bbox -87.95,41.63,-87.51,42.03 --city Chicago --out chicago.csv
"""
import argparse
import sys
import time

try:
    import duckdb
except ImportError:
    sys.exit("duckdb is required: pip install duckdb")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--release", required=True)
    ap.add_argument("--bbox", required=True, help="west,south,east,north")
    ap.add_argument("--out", required=True)
    ap.add_argument("--city", default=None,
                    help="If given, keeps only rows whose address locality matches (case-insensitive). "
                         "A bounding box crosses municipal lines; the importer's one-city safety "
                         "mode would reject those anyway, so drop them before they are counted.")
    ap.add_argument("--min-confidence", type=float, default=0.0)
    args = ap.parse_args()

    try:
        west, south, east, north = (float(v) for v in args.bbox.split(","))
    except ValueError:
        sys.exit("--bbox must be four comma-separated numbers: west,south,east,north")
    if west >= east or south >= north:
        sys.exit("--bbox must be west<east and south<north")

    src = f"s3://overturemaps-us-west-2/release/{args.release}/theme=places/type=place/*"
    city_clause = ""
    if args.city:
        safe = args.city.replace("'", "''")
        city_clause = f"AND lower(addresses[1].locality) = lower('{safe}')"

    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET enable_progress_bar=false;")

    started = time.time()
    con.execute(f"""
        COPY (
            SELECT
                id                      AS external_id,
                names.primary           AS name,
                addresses[1].freeform   AS address,
                addresses[1].locality   AS city,
                addresses[1].region     AS state,
                addresses[1].postcode   AS postcode,
                addresses[1].country    AS country,
                categories.primary      AS category,
                phones[1]               AS phone,
                websites[1]             AS website,
                emails[1]               AS email,
                bbox.ymin               AS latitude,
                bbox.xmin               AS longitude,
                confidence
              FROM read_parquet('{src}')
             WHERE bbox.xmin BETWEEN {west} AND {east}
               AND bbox.ymin BETWEEN {south} AND {north}
               AND names.primary IS NOT NULL
               AND (operating_status IS NULL OR operating_status <> 'closed')
               AND coalesce(confidence, 0) >= {args.min_confidence}
               {city_clause}
        ) TO '{args.out}' (HEADER, DELIMITER ',')
    """)

    stats = con.execute(f"""
        SELECT count(*),
               count(phone), count(website), count(category), count(latitude)
          FROM read_csv_auto('{args.out}')
    """).fetchone()
    n = stats[0]
    if n == 0:
        sys.exit("no rows matched — check --release, --bbox and --city")

    print(f"  rows       : {n:,}")
    print(f"  phone      : {stats[1]:,} ({stats[1]*100//n}%)")
    print(f"  website    : {stats[2]:,} ({stats[2]*100//n}%)")
    print(f"  category   : {stats[3]:,} ({stats[3]*100//n}%)")
    print(f"  coordinates: {stats[4]:,} ({stats[4]*100//n}%)")
    print(f"  elapsed    : {time.time()-started:.0f}s")
    print(f"  out        : {args.out}")


if __name__ == "__main__":
    main()
