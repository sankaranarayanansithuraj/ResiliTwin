# Bellandur vulnerability reference

Run python -m scripts.check_bellandur_site from the project root at 265bddb. For reruns supply --output with a fresh directory. Requires the existing Python scripts and committed road and lake snapshots. No new packages.

Source: [Karnataka Legislative Council reply archive, 18 March 2021, 1395 (1532)](https://kla.kar.nic.in/council/Replies/unstarred/18032021/1395%281532%29.pdf#page=7). Bellandur row 5 in the vulnerable locations table lists latitude 12.926464, longitude 77.678116 and a 50 m buffer. The reply date is not an inundation date. Coordinates are interpreted as WGS84. Source location accuracy and subsequent drainage changes are uncertain.

The script projects vertices to a local WGS84 east/north plane and computes minimum point-to-polyline distances including segment interiors. Membership uses unrounded distance <= 50 m. Geometry count collapses identical coordinate sequences in either direction. Intersecting an edge does not put its entire length inside the buffer. A screen flag can reflect conditions elsewhere along a long edge.

Outputs in data/processed/validation/bellandur_site_v1 are summary.json, matches.csv and site.geojson (reference point plus full matching road lines). Geometry © OpenStreetMap contributors, ODbL. The lake rule and expanded 100 m screen are evaluated unchanged, with the 3-degree gentle subset. Counts describe one reference location. No negative controls, event labels, calibration, accuracy, inference of road closure or changes to stress-v1. Do not use this source as wet or dry evidence.
