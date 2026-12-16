# Bellandur emergency destination review

For general emergency access, count a campus once when a mapped site can be matched to a hospital publishing a general accident or emergency service. This is a conservative selection from the supplied records. It is not a city-wide inventory. Review [every source record](facility-review.csv) and [site metadata](../data/processed/emergency-sites.json).

- [Sakra World Hospital](https://www.sakraworldhospital.com/emergency-service) keeps directory-HOS-BLR-7678. Both that point and node-13666515767 lie within way-631580848. All three snap to 429783966. The retained point is 65.31 m away.
- [Manipal Hospitals Sarjapur Road](https://www.manipalhospitals.com/sarjapurroad/specialities/accident-and-emergency-care/) uses way-611385979. The campus match is inferred from the OSM footprint and the operator's Iblur-area address. Its projected representative point snaps 51.76 m to 5774292417. Alternative 5774292427 at 51.91 m gives the same four 15-minute access counts and INR 25 lakh plan. Compound median changes from 7.36 to 7.40 min. Neither snap certifies an ambulance entrance.

Both sites have inbound paths from all 15 origins. Model availability is assumed. Physical access, capacity, traffic, actual travel times and emergency acceptance are unverified. Recheck the site matches and entrances with local operators before planning use. OSM geometry © OpenStreetMap contributors, https://www.openstreetmap.org/copyright.

The original OSM and directory inputs have identical road and origin features. OSM routed 9/15 origins to Apollo Pharmacy. The directory routed 14/15 to Cloudnine. All three runs return 100% baseline timely access at 15 min. Median minutes were 1.546 (26), 1.976 (3) and 4.345 (2). The two-site split is 11 Sakra and 4 Manipal. Cloudnine way-1071044455 snaps to 7263316326 on a two-node isolated component. Leave it out pending service and entrance review. Node-4448133411 is absent from the exported features. Its 29.82 m road snap implies the same-name proximity screen triggered. The matching identity cannot be confirmed without raw records.

## Recomputed compound stress test

At full severity and 15 minutes, timely access rises from 10/15 to 13/15 under the INR 25 lakh pump-1 backup and protection pair. Adding pump-0 backup reaches 15/15 for INR 35 lakh. These are modeled outcomes under illustrative costs and hazards.

| Threshold | Best at 40% protection | Best at 50% or 60% |
|---|---|---|
| 5 min | pump-2 pair, 5/15 | pump-2 pair, 5/15 |
| 10 min | pump-0 backup, 11/15 | pump-1 pair, 12/15 |
| 15 min | pump-0 backup, 12/15 | pump-1 pair, 13/15 |

The INR 25 lakh reference choice recurs in 4/9 designed cases. This frequency is not a probability. Run python -m scripts.sensitivity to reproduce the [grid](../data/processed/sensitivity.json).
