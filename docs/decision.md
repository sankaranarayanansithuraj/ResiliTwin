# Bellandur investment decision

Under the simulated compound event, 10 of 15 equally weighted origins retained timely access. The ₹25 lakh pump-1 backup and protection package restored three origins at 50% and 60% upgraded protection. At 40% it restored none. The ₹10 lakh pump-0 backup restored two in all nine runs.

| Upgraded protection | No action | Pump-0 backup | Pump-1 package | Highest access |
| --- | --- | --- | --- | --- |
| 40% | 10/15 | 12/15 | 10/15 | Pump-0 backup |
| 50% | 10/15 | 12/15 | 13/15 | Pump-1 package |
| 60% | 10/15 | 12/15 | 13/15 | Pump-1 package |

The 5, 10 and 15 minute thresholds produced identical counts. At full flood severity and exposure 1, 40% protection leaves stress 0.60. The model closes roads at or above 0.60. Validate this threshold and pump performance before using the result for planning.

For the higher worst-case access of these two plans, choose pump-0 backup. For maximum modeled access at 50% protection, choose the pump-1 package. Its extra ₹15 lakh buys one additional timely origin at that setting.

These nine designed cases carry no probability weights. Roads use mapped geometry and an assumed speed of 20 km/h. Facility suitability, hazard areas, power dependencies, performance and costs require verification. Results measure sampled origins, not population coverage.

Reproduce with `python -m scripts.sensitivity` using dataset `04fd2b9c5d3f0093-stress-v1`. See [raw results](../data/processed/sensitivity.json).
