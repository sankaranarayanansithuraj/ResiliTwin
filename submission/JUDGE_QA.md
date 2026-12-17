# ResiliTwin | 45 questions for the judges’ discussion

CODE4CLIMATE · Team 4 · Namma Pasanga

Sankara Narayanan S. · Magesh S. · Madugundu Nanda Kishore

Climate-Resilient Infrastructure and Urban Planning

**1. Why focus on healthcare access?**

It gives a road failure a practical consequence. An origin may lose every timely route even if nearby hospitals remain open.

**2. Who is the intended user?**

Planning and resilience teams comparing hypothetical investments before commissioning surveys or engineering design.

**3. What distinguishes the approach?**

The same scenario links power, pumps, roads and hospital routes. Reviewers can replay a chosen bundle and compare it with no action and greedy selection.

**4. What is real in Bellandur?**

Mapped roads, their geometries and source facilities anchor the geography. The team selected origins and reviewed two campus locations.

**5. What is hypothetical?**

Exposure, tolerance, grid and pump positions, dependencies, speeds, costs and intervention effects are assumptions.

**6. What did OpenStreetMap contribute?**

Road direction and geometry, local context and healthcare records. Attribute OpenStreetMap contributors under ODbL.

**7. What did OSMnx do?**

It extracted the drive graph and converted graph nodes into geographic records for processing.

**8. How did you avoid collapsing parallel roads?**

The edge ID includes source node, target node and parallel key. Routing chooses the fastest open edge per direction and uses a stable ID for equal times.

**9. How were origins sampled?**

We sorted eligible residential node IDs and sampled 15 evenly spaced entries. This is a reproducible proxy with equal weights, not a census.

**10. Why route to only two hospitals?**

We reviewed campus identities and published emergency services. The 26 reference features include unsuitable destinations and duplicates.

**11. How accurate is snapping?**

Representative points are 65.31 m and 51.76 m from their chosen nodes. Entrance and ambulance access need field checks.

**12. Why are three facilities in the raw file?**

The archived directory extract is preserved. The modeled loader replaces its destination collection with the reviewed two-campus file.

**13. How is road travel time computed?**

At an assumed 20 km/h, multiply metres by 0.003 for minutes. Congestion and junction delay are omitted.

**14. Why a directed graph?**

A one-way journey to a hospital may be possible in only one direction. Ignoring direction can invent a feasible route.

**15. Why topological sorting?**

It resolves upstream supplies before dependent pumps. Cyclic dependencies are rejected. Lexicographic ordering makes independent choices repeatable.

**16. What do ANY and ALL mean?**

ANY needs at least one operating input. ALL requires every listed input. A source with no inputs does not fail just because it has no parent.

**17. When do supplies fail?**

Grid 0 at storm severity ≥ 0.70, grid 1 at ≥ 0.85. Grid 0 supports pumps 0 and 2. Grid 1 supports pump 1.

**18. What does the flood equation mean?**

Stress equals flood severity × exposure × (1 − effective protection), bounded to [0,1]. A value at least 0.60 closes a Bellandur edge.

**19. How do you identify a cascade?**

Recalculate road stress with the configured pump functioning. If the edge would remain open, its closure depends on lost protection.

**20. Why 273 events but 268 road closures?**

The five additional failures are two supplies and three pumps. Animation order is computational, without measured timestamps.

**21. Why multi-source Dijkstra?**

With nonnegative travel times, reversing open edges lets both hospitals seed one search. Reversing each reconstructed path returns a legal trip toward care.

**22. What is the routing complexity?**

The binary-heap shortest-path search costs O((V + E) log V). Edge sorting adds O(E log E), and retaining paths adds output-dependent cost.

**23. How do you count disconnected zones?**

They stay in the denominator, have null travel time and contribute nothing to timely access. Reachable but late origins are delayed.

**24. Why did the median rise after investment?**

The reachable group changed from 10 to 13. Its median rose from 7.36 to 8.29 minutes. Only matched routes can show individual changes.

**25. How do you score access?**

Divide the total weight of timely origins by all origin weights and multiply by 100. Three additional origins out of 15 mean 20 percentage points.

**26. Where do prices come from?**

Illustrative costs are ₹10 lakh for backup and ₹15 lakh for stronger protection. Obtain local quotations before investment.

**27. What is exact about the optimizer?**

It considers every feasible subset of the offered catalogue and maximizes modeled timely access. It prefers lower cost then sorted IDs for ties.

**28. Why does greedy leave money unused?**

It only adds actions with positive immediate gain per rupee. After pump 0 backup it sees no single improving addition.

**29. Why does pump 1 need two upgrades?**

Backup alone leaves stress 0.70. Protection alone is inactive without supply. Both together lower stress to 0.50, below tolerance.

**30. How does the optimization scale?**

For k options there are at most 2^k subsets. Six yield 64. The implementation stores feasible simulations and uses them for both methods. Larger catalogues need pruning and benchmarking.

**31. Why can 100% coexist with 70 closures?**

All sampled origins retain at least one timely path. The objective does not require every road to operate.

**32. What does the synthetic case prove?**

A small controlled example checks dependency logic and replay. Backup and pump_upgrade move one timely origin out of three to all three.

**33. How do you test sensitivity?**

Nine fixed combinations use 5, 10 and 15 minutes with protection 0.4, 0.5 and 0.6 at ₹25 lakh. They illustrate changes in decisions, not probabilities.

**34. How was elevation used?**

Rasterio sampled Copernicus GLO-30 surface elevations along roads. Relative height and slope support research screening. Buildings and vegetation may bias measurements.

**35. What does water proximity establish?**

A spatial relationship to mapped lakes, drains or channels. It cannot establish flow direction, inundation or drainage capacity.

**36. Have you calibrated against historical floods?**

No. Reports identify corridors and a government site indicates vulnerability. Independent wet and dry road observations are missing. No historical accuracy is claimed.

**37. How would you validate scientifically?**

Hold out complete storm events. Compare predictions against reviewed wet and dry observations, report precision, recall and balanced accuracy and preserve uncertainty.

**38. What do the tests establish?**

The release recorded 233 backend tests, 13 browser cases and 42 input-lifecycle checks. They assess software behaviour and reproducibility.

**39. How are stale results prevented?**

Plan visibility depends on matching inputs. Optimization keys include model version, hazards, threshold, budget and loader. Changed pinned input metadata can produce HTTP 503.

**40. Can the cache detect every file replacement?**

No. Stop all workers before replacing the approved data pair. Validate hashes, restart and replay benchmarks.

**41. How is the service hosted?**

One non-root Docker service runs FastAPI on Render in Singapore and serves compiled React assets. The free service may sleep. A local build is the fallback.

**42. What safeguards exist?**

Strict schemas, finite travel weights, cycle rejection and immutable operating inputs. A public demo still needs security and load reviews before institutional use.

**43. What environmental impact can you claim?**

The comparison can guide targeted inspections and adaptation planning. It does not measure emissions, flood prevention or avoided damage.

**44. What would government adoption require?**

Verify drainage assets and dependencies, entrances, observed travel times and prices. Pilot with local agencies, affected residents and emergency providers.

**45. What does ResiliTwin add to a flood map?**

A map shows where flooding might occur. ResiliTwin checks which origins lose timely access to care, traces dependent failures and compares affordable upgrades under the same conditions.
