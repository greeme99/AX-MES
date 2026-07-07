"""
MES AI 품질예측 서비스 (FastAPI)
- PostgreSQL inspection/operation 데이터 기반 불량률 예측
- 이동평균 + 2σ 이상탐지 알고리즘
- DB 연결 실패 시 시뮬레이션 데이터 자동 fallback
"""

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
import os, math, random
from datetime import datetime, timedelta
from dotenv import load_dotenv
from typing import Optional
import numpy as np

load_dotenv()

app = FastAPI(title="MES AI Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://mesuser:mespassword@localhost:5432/mesdb")


# ─────────────────────────────────────────────────────────────────────────────
# DB 연결 (psycopg2)
# ─────────────────────────────────────────────────────────────────────────────
def get_db_conn():
    try:
        import psycopg2
        conn = psycopg2.connect(DATABASE_URL, connect_timeout=3)
        return conn
    except Exception:
        return None


# ─────────────────────────────────────────────────────────────────────────────
# 공통 유틸
# ─────────────────────────────────────────────────────────────────────────────
def risk_level(defect_rate: float) -> str:
    if defect_rate >= 0.08:
        return "CRITICAL"
    if defect_rate >= 0.05:
        return "HIGH"
    if defect_rate >= 0.02:
        return "MEDIUM"
    return "LOW"

def risk_color(level: str) -> str:
    return {"CRITICAL": "#ef4444", "HIGH": "#f97316", "MEDIUM": "#eab308", "LOW": "#22c55e"}.get(level, "#6b7280")


# ─────────────────────────────────────────────────────────────────────────────
# 시뮬레이션 데이터 생성 (DB 연결 실패 시 fallback)
# ─────────────────────────────────────────────────────────────────────────────
WORK_CENTERS = [
    {"id": "wc-sim-1", "name": "SMT 라인 A"},
    {"id": "wc-sim-2", "name": "SMT 라인 B"},
    {"id": "wc-sim-3", "name": "조립 라인"},
    {"id": "wc-sim-4", "name": "검사 라인"},
]

ITEMS = [
    {"id": "item-sim-1", "name": "PCB-ASSY-001"},
    {"id": "item-sim-2", "name": "SENSOR-MODULE"},
    {"id": "item-sim-3", "name": "CONTROLLER-UNIT"},
]

random.seed(42)
_BASE_RATES = {
    ("wc-sim-1", "item-sim-1"): 0.032,
    ("wc-sim-1", "item-sim-2"): 0.018,
    ("wc-sim-1", "item-sim-3"): 0.055,
    ("wc-sim-2", "item-sim-1"): 0.012,
    ("wc-sim-2", "item-sim-2"): 0.071,
    ("wc-sim-2", "item-sim-3"): 0.009,
    ("wc-sim-3", "item-sim-1"): 0.024,
    ("wc-sim-3", "item-sim-2"): 0.006,
    ("wc-sim-3", "item-sim-3"): 0.041,
    ("wc-sim-4", "item-sim-1"): 0.003,
    ("wc-sim-4", "item-sim-2"): 0.007,
    ("wc-sim-4", "item-sim-3"): 0.015,
}

def simulate_heatmap():
    result = []
    for wc in WORK_CENTERS:
        for item in ITEMS:
            base = _BASE_RATES.get((wc["id"], item["id"]), 0.02)
            noise = random.gauss(0, base * 0.15)
            rate = max(0.001, min(0.15, base + noise))
            trend_vals = [max(0.001, base + random.gauss(0, base * 0.2)) for _ in range(7)]
            mean = np.mean(trend_vals)
            std  = np.std(trend_vals) if np.std(trend_vals) > 0 else 0.001
            z_score = (rate - mean) / std
            level = risk_level(rate)
            result.append({
                "workCenterId":   wc["id"],
                "workCenterName": wc["name"],
                "itemId":         item["id"],
                "itemName":       item["name"],
                "defectRate":     round(rate, 4),
                "riskLevel":      level,
                "riskColor":      risk_color(level),
                "zScore":         round(z_score, 2),
                "anomaly":        abs(z_score) >= 2.0,
                "sampleSize":     random.randint(80, 400),
            })
    return result

def simulate_trend(work_center_id: Optional[str], item_id: Optional[str], days: int = 14):
    key = (work_center_id or "wc-sim-1", item_id or "item-sim-1")
    base = _BASE_RATES.get(key, 0.025)
    today = datetime.now()
    points = []
    for i in range(days, -1, -1):
        date = (today - timedelta(days=i)).strftime("%m/%d")
        # 점진적 상승 추세 주입 (예측 시나리오)
        trend = base * (1 + 0.03 * (days - i) / days)
        actual = max(0.001, trend + random.gauss(0, base * 0.25))
        points.append({"date": date, "actual": round(actual, 4), "predicted": round(trend, 4)})
    return points

def simulate_anomalies():
    anomalies = []
    heatmap = simulate_heatmap()
    for row in heatmap:
        if row["anomaly"]:
            anomalies.append({
                "id":             f"anomaly-{row['workCenterId']}-{row['itemId']}",
                "workCenterName": row["workCenterName"],
                "itemName":       row["itemName"],
                "defectRate":     row["defectRate"],
                "riskLevel":      row["riskLevel"],
                "zScore":         row["zScore"],
                "detectedAt":     (datetime.now() - timedelta(minutes=random.randint(5, 120))).isoformat(),
                "message":        f"{row['workCenterName']} × {row['itemName']} 불량률 {row['defectRate']*100:.1f}% — 통계적 이상치 탐지 (z={row['zScore']})",
            })
    return sorted(anomalies, key=lambda x: abs(x["zScore"]), reverse=True)


# ─────────────────────────────────────────────────────────────────────────────
# DB 기반 실적 분석
# ─────────────────────────────────────────────────────────────────────────────
def db_heatmap(conn):
    """실제 inspection + operation 데이터로 히트맵 생성"""
    cur = conn.cursor()
    cur.execute("""
        SELECT
            wc.id          AS wc_id,
            wc.name        AS wc_name,
            i.id           AS item_id,
            i."itemName"   AS item_name,
            COUNT(ins.id)  AS total,
            SUM(CASE WHEN ins.result = 'FAIL' THEN 1 ELSE 0 END) AS fails
        FROM "Inspection" ins
        JOIN "Operation"  op  ON ins."operationId" = op.id
        JOIN "WorkOrder"  wo  ON op."workOrderId"  = wo.id
        JOIN "Item"       i   ON wo."itemId"        = i.id
        JOIN "WorkCenter" wc  ON op."workCenterId"  = wc.id
        WHERE ins."inspectedAt" >= NOW() - INTERVAL '30 days'
        GROUP BY wc.id, wc.name, i.id, i."itemName"
        HAVING COUNT(ins.id) > 0
    """)
    rows = cur.fetchall()
    cur.close()
    result = []
    for row in rows:
        wc_id, wc_name, item_id, item_name, total, fails = row
        rate = fails / total if total > 0 else 0
        level = risk_level(rate)
        result.append({
            "workCenterId":   wc_id,
            "workCenterName": wc_name,
            "itemId":         item_id,
            "itemName":       item_name,
            "defectRate":     round(rate, 4),
            "riskLevel":      level,
            "riskColor":      risk_color(level),
            "zScore":         0.0,
            "anomaly":        False,
            "sampleSize":     total,
        })

    # z-score 계산 (workCenter 기준)
    if result:
        rates = np.array([r["defectRate"] for r in result])
        mean, std = float(np.mean(rates)), float(np.std(rates))
        if std > 0:
            for r in result:
                z = (r["defectRate"] - mean) / std
                r["zScore"] = round(z, 2)
                r["anomaly"] = abs(z) >= 2.0

    return result or simulate_heatmap()


def db_trend(conn, work_center_id, item_id, days):
    cur = conn.cursor()
    cur.execute("""
        SELECT
            DATE(ins."inspectedAt") AS day,
            COUNT(*)                AS total,
            SUM(CASE WHEN ins.result = 'FAIL' THEN 1 ELSE 0 END) AS fails
        FROM "Inspection" ins
        JOIN "Operation"  op ON ins."operationId" = op.id
        JOIN "WorkOrder"  wo ON op."workOrderId"  = wo.id
        WHERE ins."inspectedAt" >= NOW() - INTERVAL '%s days'
          AND (%s IS NULL OR op."workCenterId" = %s)
          AND (%s IS NULL OR wo."itemId"        = %s)
        GROUP BY DATE(ins."inspectedAt")
        ORDER BY day
    """, (days, work_center_id, work_center_id, item_id, item_id))
    rows = cur.fetchall()
    cur.close()

    if not rows:
        return simulate_trend(work_center_id, item_id, days)

    # 선형회귀로 예측선 생성
    rates = [r[2] / r[1] if r[1] > 0 else 0 for r in rows]
    x = np.arange(len(rates))
    if len(x) > 1:
        coeffs = np.polyfit(x, rates, 1)
        poly    = np.poly1d(coeffs)
    else:
        poly = lambda i: rates[0] if rates else 0.02

    points = []
    for idx, row in enumerate(rows):
        day_str = row[0].strftime("%m/%d")
        actual  = round(row[2] / row[1], 4) if row[1] > 0 else 0
        pred    = round(max(0, float(poly(idx))), 4)
        points.append({"date": day_str, "actual": actual, "predicted": pred})
    return points


# ─────────────────────────────────────────────────────────────────────────────
# API 엔드포인트
# ─────────────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    conn = get_db_conn()
    db_ok = conn is not None
    if conn:
        conn.close()
    return {
        "status":    "ok",
        "db":        "connected" if db_ok else "disconnected (simulation mode)",
        "timestamp": datetime.now().isoformat(),
    }


@app.get("/predict/quality/heatmap")
def quality_heatmap():
    """작업장 × 품목 불량률 히트맵 + 이상탐지"""
    conn = get_db_conn()
    if conn:
        try:
            data = db_heatmap(conn)
        except Exception:
            data = simulate_heatmap()
        finally:
            conn.close()
    else:
        data = simulate_heatmap()

    high_risk = [r for r in data if r["riskLevel"] in ("HIGH", "CRITICAL")]
    return {
        "heatmap":     data,
        "highRiskCount": len(high_risk),
        "anomalyCount":  sum(1 for r in data if r["anomaly"]),
        "avgDefectRate": round(float(np.mean([r["defectRate"] for r in data])), 4) if data else 0,
        "mode":        "db" if conn else "simulation",
        "generatedAt": datetime.now().isoformat(),
    }


@app.get("/predict/quality/trend")
def quality_trend(
    workCenterId: Optional[str] = Query(None),
    itemId:       Optional[str] = Query(None),
    days:         int           = Query(14, ge=7, le=90),
):
    """불량률 추이 + 선형회귀 예측선"""
    conn = get_db_conn()
    if conn:
        try:
            points = db_trend(conn, workCenterId, itemId, days)
        except Exception:
            points = simulate_trend(workCenterId, itemId, days)
        finally:
            conn.close()
    else:
        points = simulate_trend(workCenterId, itemId, days)

    if points:
        actuals   = [p["actual"]    for p in points]
        predicted = [p["predicted"] for p in points]
        latest    = actuals[-1]
        level     = risk_level(latest)
    else:
        latest, level, actuals, predicted = 0, "LOW", [], []

    return {
        "points":          points,
        "currentRate":     round(latest, 4),
        "predictedRate":   round(predicted[-1], 4) if predicted else 0,
        "riskLevel":       level,
        "riskColor":       risk_color(level),
        "trend":           "UP" if len(actuals) >= 2 and actuals[-1] > actuals[0] else "DOWN",
        "workCenterId":    workCenterId,
        "itemId":          itemId,
        "generatedAt":     datetime.now().isoformat(),
    }


@app.get("/predict/quality/anomalies")
def quality_anomalies():
    """현재 이상탐지 알람 목록"""
    conn = get_db_conn()
    if conn:
        try:
            heatmap = db_heatmap(conn)
            anomalies = [
                {
                    "id":             f"anomaly-{r['workCenterId']}-{r['itemId']}",
                    "workCenterName": r["workCenterName"],
                    "itemName":       r["itemName"],
                    "defectRate":     r["defectRate"],
                    "riskLevel":      r["riskLevel"],
                    "zScore":         r["zScore"],
                    "detectedAt":     datetime.now().isoformat(),
                    "message":        f"{r['workCenterName']} × {r['itemName']} 불량률 {r['defectRate']*100:.1f}% 이상 탐지",
                }
                for r in heatmap if r["anomaly"]
            ]
        except Exception:
            anomalies = simulate_anomalies()
        finally:
            conn.close()
    else:
        anomalies = simulate_anomalies()

    return {
        "anomalies": sorted(anomalies, key=lambda x: abs(x["zScore"]), reverse=True),
        "count":     len(anomalies),
        "generatedAt": datetime.now().isoformat(),
    }


@app.get("/predict/quality/summary")
def quality_summary():
    """대시보드 KPI 요약"""
    conn = get_db_conn()
    if conn:
        try:
            heatmap = db_heatmap(conn)
        except Exception:
            heatmap = simulate_heatmap()
        finally:
            conn.close()
    else:
        heatmap = simulate_heatmap()

    rates  = [r["defectRate"] for r in heatmap]
    levels = [r["riskLevel"]  for r in heatmap]

    return {
        "totalCells":    len(heatmap),
        "avgDefectRate": round(float(np.mean(rates)), 4) if rates else 0,
        "maxDefectRate": round(float(np.max(rates)),  4) if rates else 0,
        "criticalCount": levels.count("CRITICAL"),
        "highCount":     levels.count("HIGH"),
        "mediumCount":   levels.count("MEDIUM"),
        "lowCount":      levels.count("LOW"),
        "anomalyCount":  sum(1 for r in heatmap if r["anomaly"]),
        "generatedAt":   datetime.now().isoformat(),
    }
