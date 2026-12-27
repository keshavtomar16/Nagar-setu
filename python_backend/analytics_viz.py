"""Generate NagarSetu civic analytics charts using Pandas, Matplotlib, and Plotly."""
import json
from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd
import plotly.express as px

ROOT = Path(__file__).resolve().parent.parent
STORE_PATH = ROOT / "data" / "nagarsetu_store.json"
OUT_DIR = Path(__file__).resolve().parent / "charts"
OUT_DIR.mkdir(exist_ok=True)


def main():
    store = json.loads(STORE_PATH.read_text(encoding="utf-8"))
    df = pd.DataFrame(store.get("incidents", []))
    if df.empty:
        print("No incidents found in data/nagarsetu_store.json")
        return

    print("=== NagarSetu Dataset Summary ===")
    print(f"Total incidents: {len(df)}")
    print(df.groupby("departmentId")["priorityScore"].agg(["count", "mean", "max"]).round(1))

    # 1. Interactive Plotly chart: Priority vs Effort scatter per department
    fig = px.scatter(
        df,
        x="effortScore",
        y="priorityScore",
        color="departmentId",
        hover_data=["ticketCode", "title", "status", "ward"],
        title="NagarSetu Priority vs Effort Matrix (All 9 Departments)",
        template="plotly_dark",
    )
    fig.write_html(OUT_DIR / "priority_vs_effort.html")

    # 2. Static Matplotlib bar chart: Avg Priority by Department
    avg_p = df.groupby("departmentId")["priorityScore"].mean().sort_values(ascending=True)
    plt.figure(figsize=(10, 5.5))
    avg_p.plot(kind="barh", color="#0ea5e9")
    plt.title("Average Priority Score by Department — NagarSetu")
    plt.xlabel("Average Priority (0-100)")
    plt.tight_layout()
    plt.savefig(OUT_DIR / "department_priority.png", dpi=150)
    plt.close()

    # 3. CSV export for Excel / BI tools
    df[["ticketCode", "departmentId", "title", "ward", "priorityScore", "effortScore", "priorityLevel", "status"]].to_csv(
        OUT_DIR / "nagarsetu_incidents_export.csv", index=False
    )
    print(f"Charts & CSV saved in: {OUT_DIR}")


if __name__ == "__main__":
    main()
