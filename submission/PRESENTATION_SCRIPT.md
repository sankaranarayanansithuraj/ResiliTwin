# ResiliTwin | Ten-minute run sheet

CODE4CLIMATE · Team 4 · Namma Pasanga

Sankara Narayanan S. · Magesh S. · Madugundu Nanda Kishore

Climate-Resilient Infrastructure and Urban Planning

**Before the clock starts** Open https://resilitwin.onrender.com and load Bellandur Live. Run the ₹25 lakh and ₹35 lakh plans to warm the service. Return to Normal with a 15-minute threshold. Keep the report PDF and the team’s own slides open.

## 0:00–3:00 · Explanation

**0:00–1:00 · Speaker 1**

“Imagine a hospital that is open during a storm but impossible to reach because a nearby pump lost power. Which investment would restore access for more neighbourhoods? We built ResiliTwin to explore that question in Bellandur, Bengaluru. We use 3,421 directed road edges, 15 equally weighted origins and two reviewed emergency destinations. Each origin counts once. Our percentage measures sampled origins reaching care within 15 minutes. We use mapped geography and hypothetical stress areas, utilities and costs. These numbers describe a scenario. We would need local observations before recommending a real investment. Next, we’ll show why a working pump can still leave a road closed.”

**1:00–2:00 · Speaker 2**

“We evaluate the power supplies before the pumps, then calculate flood stress on every road. At full exposure, a working pump with 30 percent protection leaves stress at 0.70. The road closes at 0.60. Backup power alone keeps the pump running but still leaves that road closed. Stronger protection alone does nothing when power is down. Together they lower stress to 0.50. We remove closed roads and run multi-source Dijkstra from the hospitals on the reversed network. Then we score each affordable portfolio. Greedy can miss this pair because neither action helps immediately. Next, we’ll show how a judge can inspect the result.”

**2:00–3:00 · Speaker 3**

“On the map we can trace a power failure through the drainage system and inspect the hospital routes it affects. Every comparison uses the same flood, storm and travel threshold. The exact plan for ₹25 lakh restores access for three origins. Greedy restores two even though it reopens more road edges. The location of the reopened roads matters. We can also change the budget and examine nine precomputed sensitivity cases. The dashboard exports a report so another evaluator can check our choices. Let’s start with the normal network and change just the hazard scenario.”

## 3:00–7:00 · Live demonstration

| Time | Speaker | Screen action and spoken checkpoint |
|---|---|---|
| 3:00–3:30 | Speaker 3 | Open Workspace → Bellandur Live → Normal → Run Simulation. Point to 15/15 timely. Toggle Healthcare reference and explain the 26 records are for display. |
| 3:30–4:00 | Speaker 3 | Select Compound, both severities 1.00, threshold 15, Run Simulation. Show 10 timely and 5 disconnected. “Let’s trace the failure.” |
| 4:00–4:35 | Speaker 2 | Cascade Explorer → select grid-0 → Focused chain → Play. Explain that 273 events include infrastructure and closed roads. Playback indicates order. |
| 4:35–5:20 | Speaker 2 | Set 2500000 → Optimize Portfolio. Explain pump 1 backup and protection. Use Before and After to show 10 to 13 timely. “What if we have another ten lakh?” |
| 5:20–6:10 | Speaker 1 | Compare budgets → show 66.67%, 80%, 86.67%, 100%. Close and optimize at 3500000. Compare portfolios → greedy 80%, exact 100%. |
| 6:10–6:40 | Speaker 3 | Sensitivity Analysis → compare 15 min at 0.4 and 0.5. Explain this panel fixes ₹25 lakh. Close and show the current plan’s Download PDF and Download JSON controls. |
| 6:40–7:00 | Speaker 1 | “Reconnecting a critical route can matter more than reopening the most roads. Our next step is to verify these assumptions with local agencies. We welcome your questions.” |

## 7:00–10:00 · Questions

Invite questions on data, algorithms and the demonstration. Keep each answer to 30–40 seconds. Finish by 10:00.

**Fallback** If a request stalls for 15 seconds, switch to the prepared local build or show report pages 4–7. Identify saved evidence explicitly. Skip repeated optimization and use the comparison table. Preserve the full Q&A window.
