# Bellandur emergency model

bellandur.json is the archived three-site directory source. The live map and simulation load emergency-sites.json over its roads and origins. The API serves bellandur-ed-v1 and bellandur-ed-v1-stress-v1. Use python -m scripts.audit_bellandur for current destinations or pass a source file explicitly for raw inventory checks. Run python -m scripts.check_network to rebuild network.json. See [selection and limits](../../docs/decision.md).

Roads, derived origins and Manipal geometry © OpenStreetMap contributors, https://www.openstreetmap.org/copyright under ODbL https://opendatacommons.org/licenses/odbl/1-0/. Directory coordinates from https://www.dredge-india.com/files/vidal-hosp-list.pdf. All utility positions, hazard assumptions and costs are synthetic. Model access is based on equal sample weights and assumed 20 km/h travel speed.
