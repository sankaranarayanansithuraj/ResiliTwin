from io import BytesIO
from textwrap import wrap

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas


def decision_pdf(report):
    output = BytesIO()
    page = Canvas(output, pagesize=A4)
    page.setTitle("ResiliTwin | Bellandur decision report")

    def line(y, label, size=11, bold=False, color="#17334A", x=40):
        page.setFillColor(color)
        page.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        page.drawString(x, y, label)

    def paragraph(y, message):
        for row in wrap(message, 87):
            line(y, row)
            y -= 16
        return y

    params = report["input_snapshot"]
    line(795, "RESILITWIN    /    BELLANDUR    /    MODELLED SCENARIO", 10, True, "#08776B")
    line(752, "Healthcare access under climate stress", 24, True)
    line(718, f"Flood {params['flood_severity']:.2f}    |    Storm {params['storm_severity']:.2f}"
         f"    |    Threshold {params['access_threshold_min']:g} min")
    line(695, f"Budget INR {params['budget_inr']:,}    |    {report['evaluated_portfolios']} feasible portfolios")
    paragraph(655, report["explanation"])
    for i, (name, key) in enumerate([("Plan", None), ("No action", "no_action"),
                                      ("Greedy", "greedy_comparison"), ("Maximum access", "exact")]):
        cells = [name, "Cost (INR)", "Timely access", "Disconnected", "Closed edges"]
        if key:
            plan = report[key]
            summary = plan["summary"]
            cells = [name, f"{plan['total_cost_inr']:,}", f"{summary['accessibility_percent']:.2f}%",
                     str(len(summary["disconnected_zones"])), str(plan["closed_road_count"])]
        for x, value in zip([40, 160, 255, 365, 470], cells):
            line(591-i*29, value, 10, i in (0, 3), x=x)
    line(460, "Selected upgrades", 15, True, "#08776B")
    y = paragraph(436, ", ".join(report["selected_interventions"]) or "No upgrades selected")
    line(y-8, f"Unspent budget INR {report['remaining_budget_inr']:,}")
    y = paragraph(y-38, "Newly timely origins: " + (", ".join(report["newly_timely_zone_ids"]) or "none"))
    paragraph(y-10, "Still underserved: " + (", ".join(report["underserved_zone_ids"]) or "none"))
    line(195, "Assumptions and limits", 14, True)
    paragraph(170, " ".join(report["warnings"]))
    line(64, "Roads: © OpenStreetMap contributors  |  www.openstreetmap.org/copyright", 9)
    line(45, f"Dataset {report['dataset_version']}    /    Model {report['model_version']}", 9)
    page.save()
    return output.getvalue()
