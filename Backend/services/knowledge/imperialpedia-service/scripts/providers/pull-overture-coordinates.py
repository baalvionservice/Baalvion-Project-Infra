#!/usr/bin/env python3
"""
Pulls point coordinates for an Overture Places extract and writes them as CSV.

WHY THIS EXISTS SEPARATELY FROM THE IMPORTER

The first Chicago extract was prepared as a CSV of business fields and dropped geometry. That
left 40,480 listings with no coordinates, which costs more than it sounds: no `geo` node in
schema.org, no distance sort, no "near me", and no local-pack eligibility. Proximity queries
are the highest-intent traffic a directory receives, and all of it was closed off by one
missing column.

HOW IT READS THE DATA CHEAPLY

Places are POINT geometries, so each row's bbox degenerates to the point itself: xmin == xmax
and ymin == ymax. Reading bbox.xmin/bbox.ymin therefore yields exact coordinates without
loading DuckDB's spatial extension or decoding WKB — and because Overture sorts its parquet on
bbox, the same predicate prunes row groups before they are fetched. A Chicago-sized window
returns in about half a minute against the public bucket.

The bucket is public, so no credentials are needed and none should ever be added here.

Usage:
    python3 pull-overture-coordinates.py --release 2026-08-19.0 \
        --bbox -87.95,41.63,-87.51,42.03 --out /path/to/coords.csv

Find the current release with:
    curl -s 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/?list-type=2&prefix=release/&delimiter=/'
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
    ap.add_argument("--release", required=True, help="Overture release, e.g. 2026-08-19.0")
    ap.add_argument("--bbox", required=True, help="west,south,east,north in degrees")
    ap.add_argument("--out", required=True, help="destination CSV")
    args = ap.parse_args()

    try:
        west, south, east, north = (float(v) for v in args.bbox.split(","))
    except ValueError:
        sys.exit("--bbox must be four comma-separated numbers: west,south,east,north")
    if west >= east or south >= north:
        sys.exit("--bbox must be west<east and south<north")

    src = f"s3://overturemaps-us-west-2/release/{args.release}/theme=places/type=place/*"

    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
    con.execute("SET enable_progress_bar=false;")

    started = time.time()
    con.execute(
        f"""
        COPY (
            SELECT id,
                   bbox.xmin AS longitude,
                   bbox.ymin AS latitude
              FROM read_parquet('{src}')
             WHERE bbox.xmin BETWEEN {west} AND {east}
               AND bbox.ymin BETWEEN {south} AND {north}
        ) TO '{args.out}' (HEADER, DELIMITER ',')
        """
    )
    rows = con.execute(
        f"SELECT count(*) FROM read_csv_auto('{args.out}')"
    ).fetchone()[0]
    print(f"  rows    : {rows:,}")
    print(f"  elapsed : {time.time() - started:.0f}s")
    print(f"  out     : {args.out}")
    if rows == 0:
        sys.exit("no rows matched the bounding box — check --release and --bbox")


if __name__ == "__main__":
    main()
