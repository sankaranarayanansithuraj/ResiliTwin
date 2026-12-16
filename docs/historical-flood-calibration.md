# Bellandur historical flood calibration

This offline workflow uses the archive and lake screening CSV from ResiliTwin 5bde148. It fits a binary screening rule, rather than estimating flood depth, probability or closure times. The application continues to use stress-v1.

## Run from the repository root

Extract the ZIP at the repository root on a research branch from 5bde148. Keep the existing processed geography. The two observation CSVs are starter files. Preserve any reviewed entries when updating the starter.

```powershell
python -m scripts.calibrate_flood --output data/processed/validation/calibration.json
python -m pytest -q -rs
```

Choose a fresh output filename for subsequent runs. Python's standard library is sufficient for the calibration command. The test suite uses the repository dependencies.

## Evidence and reviewed labels

events.csv contains three reports for one September 2022 event. India Today documents waterlogging on Bellandur Outer Ring Road. The News Minute cites police reports of road traffic impact near Ecospace and on Yemalur Main Road. Traffic disruption can come from adjoining flooding. The precise segments, footprint and confirmed dry stretches are unavailable from these reports.

Enter a row in reviewed_road_labels.csv only when the source locates an observed wet or dry road segment during a defined event. Record the validated road ID, archive version (04fd2b9c5d3f0093 for this snapshot), source link, and a short locator with observation time or map reference and spatial uncertainty. A coarse place name stays in events.csv. A missing report is unlabeled. Use a dry label only with independent evidence of conditions for that segment and event. Keep repeated reports for the same flood episode under the same event ID.

Assign complete events to train or holdout before reviewing model scores. Both groups need independently reviewed flooded and dry examples. One event per group is a minimum for execution, not a robust sample. Review spatial coverage, urban mapping limitations and uneven media reporting before interpreting results. The tool rejects conflicting labels on geometrically identical reverse edges within an event and counts them once. Other nearby or parallel segments can remain correlated. No automatic geocoding or inference of flooded stretches is applied.

## Threshold selection

Nine tagged-lake screening rules combine maximum lake distances of 50, 100 and 200 m with relative heights strictly below 0, −0.5 and −1 m. Blank lake distance does not trigger any tested rule. It means no mapped lake within the 1 km search limit. The calibration chooses maximum training balanced accuracy, the mean of flood recall and dry specificity. Ties prefer the smaller radius then the stricter height cutoff. It then evaluates the chosen rule once on the event holdout. Report confusion counts, labeled sample sizes and missing distances alongside metrics. A predicted positive is a screening candidate, not a closure.

The initial run matched 3,421 directed edges. With zero verified road labels, it returned insufficient_reviewed_labels and no threshold. The earlier 110 lake-adjacent candidates are independent of the historical evidence.
