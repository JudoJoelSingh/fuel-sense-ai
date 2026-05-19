import { useState, useEffect, useCallback } from "react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";

// ─── Persistent Storage ────────────────────────────────────────────────────
async function loadEntries() {
  try {
    const r = await window.storage.get("fuelsense_entries");
    return r ? JSON.parse(r.value) : [];
  } catch { return []; }
}
async function saveEntries(entries) {
  try { await window.storage.set("fuelsense_entries", JSON.stringify(entries)); } catch {}
}

// ─── Helpers ───────────────────────────────────────────────────────────────
const fmt = (n, d = 1) => Number(n).toFixed(d);
const INR = (n) => `₹${fmt(n, 2)}`;

function calcMileage(entries) {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => a.odo - b.odo);
  const dist = sorted[sorted.length - 1].odo - sorted[0].odo;
  const fuel = sorted.slice(1).reduce((s, e) => s + e.litres, 0);
  return fuel > 0 ? dist / fuel : null;
}

function getMonthLabel(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleString("default", { month: "short", year: "2-digit" });
}

// ─── AI Insights ──────────────────────────────────────────────────────────
async function fetchAIInsights(entries) {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
  const summary = sorted.slice(-10).map(e =>
    `Date: ${e.date}, Litres: ${e.litres}L, Price/L: ₹${e.price}, Odo: ${e.odo}km, Type: ${e.fuelType}`
  ).join("\n");

  const totalSpent = entries.reduce((s, e) => s + e.litres * e.price, 0);
  const mileage = calcMileage(entries);

  const prompt = `You are FuelSense AI, a smart fuel analytics assistant for Indian drivers.
Analyze this fuel log and give 3 sharp, personalized insights. Be specific with numbers.
Keep each insight to 1-2 sentences. Use ₹ for currency and km/L for mileage.

Fuel Log (recent entries):
${summary}

Total entries: ${entries.length}
Total spent: ₹${fmt(totalSpent, 0)}
Overall mileage: ${mileage ? fmt(mileage, 1) + " km/L" : "insufficient data"}

Give 3 insights as a JSON array: [{"icon":"emoji","title":"short title","text":"insight text","type":"good|warning|neutral"}]
Only respond with the JSON array, no markdown.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }]
    })
  });
  const data = await res.json();
  const text = data.content?.map(c => c.text || "").join("") || "[]";
  try { return JSON.parse(text.replace(/```json|```/g, "").trim()); }
  catch { return null; }
}

// ─── CSS ──────────────────────────────────────────────────────────────────
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;1,9..40,300&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg: #0d0f14;
    --bg2: #13161d;
    --bg3: #1a1e28;
    --border: rgba(255,255,255,0.07);
    --amber: #f5a623;
    --amber-dim: rgba(245,166,35,0.15);
    --teal: #00c9a7;
    --teal-dim: rgba(0,201,167,0.12);
    --red: #ff4d6d;
    --red-dim: rgba(255,77,109,0.12);
    --text: #e8eaf0;
    --muted: #6b7280;
    --card-shadow: 0 4px 24px rgba(0,0,0,0.4);
  }

  body { background: var(--bg); color: var(--text); font-family: 'DM Sans', sans-serif; }

  .app { min-height: 100vh; display: flex; flex-direction: column; }

  /* ── Header ── */
  .header {
    padding: 0 24px;
    height: 64px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid var(--border);
    background: rgba(13,15,20,0.95);
    backdrop-filter: blur(12px);
    position: sticky; top: 0; z-index: 100;
  }
  .logo { display: flex; align-items: center; gap: 10px; }
  .logo-icon {
    width: 36px; height: 36px;
    background: linear-gradient(135deg, var(--amber), #e8901a);
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    font-size: 18px; font-weight: 700;
    box-shadow: 0 0 16px rgba(245,166,35,0.4);
  }
  .logo-text { font-family: 'Rajdhani', sans-serif; font-size: 20px; font-weight: 700; letter-spacing: 0.5px; }
  .logo-text span { color: var(--amber); }

  .nav { display: flex; gap: 4px; }
  .nav-btn {
    padding: 6px 16px; border-radius: 8px; border: none;
    font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 500;
    cursor: pointer; transition: all 0.2s;
    background: transparent; color: var(--muted);
  }
  .nav-btn:hover { background: var(--bg3); color: var(--text); }
  .nav-btn.active { background: var(--amber-dim); color: var(--amber); }

  /* ── Content ── */
  .content { flex: 1; padding: 28px 24px; max-width: 1200px; margin: 0 auto; width: 100%; }

  /* ── Stat Cards ── */
  .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 28px; }
  @media(max-width:900px){ .stats-grid { grid-template-columns: repeat(2,1fr); } }
  @media(max-width:500px){ .stats-grid { grid-template-columns: 1fr 1fr; } }

  .stat-card {
    background: var(--bg2);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px;
    position: relative; overflow: hidden;
    transition: transform 0.2s;
  }
  .stat-card:hover { transform: translateY(-2px); }
  .stat-card::before {
    content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px;
  }
  .stat-card.amber::before { background: linear-gradient(90deg, var(--amber), transparent); }
  .stat-card.teal::before { background: linear-gradient(90deg, var(--teal), transparent); }
  .stat-card.red::before { background: linear-gradient(90deg, var(--red), transparent); }
  .stat-card.blue::before { background: linear-gradient(90deg, #6366f1, transparent); }

  .stat-icon { font-size: 24px; margin-bottom: 10px; }
  .stat-label { font-size: 11px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
  .stat-value { font-family: 'Rajdhani', sans-serif; font-size: 28px; font-weight: 700; line-height: 1; }
  .stat-card.amber .stat-value { color: var(--amber); }
  .stat-card.teal .stat-value { color: var(--teal); }
  .stat-card.red .stat-value { color: var(--red); }
  .stat-card.blue .stat-value { color: #818cf8; }
  .stat-sub { font-size: 11px; color: var(--muted); margin-top: 4px; }

  /* ── Charts ── */
  .charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 28px; }
  @media(max-width:700px){ .charts-grid { grid-template-columns: 1fr; } }

  .chart-card {
    background: var(--bg2); border: 1px solid var(--border);
    border-radius: 16px; padding: 20px;
  }
  .chart-title { font-family: 'Rajdhani', sans-serif; font-size: 15px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; margin-bottom: 18px; }

  /* ── Table ── */
  .table-card {
    background: var(--bg2); border: 1px solid var(--border);
    border-radius: 16px; padding: 20px; margin-bottom: 28px; overflow: hidden;
  }
  .table-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
  .table-title { font-family: 'Rajdhani', sans-serif; font-size: 16px; font-weight: 700; }

  table { width: 100%; border-collapse: collapse; }
  th { font-size: 11px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; padding: 8px 12px; text-align: left; border-bottom: 1px solid var(--border); }
  td { padding: 12px; font-size: 14px; border-bottom: 1px solid var(--border); }
  tr:last-child td { border-bottom: none; }
  tr:hover td { background: rgba(255,255,255,0.02); }

  .badge {
    display: inline-block; padding: 2px 8px; border-radius: 20px;
    font-size: 11px; font-weight: 600;
  }
  .badge-petrol { background: var(--amber-dim); color: var(--amber); }
  .badge-diesel { background: var(--teal-dim); color: var(--teal); }

  .del-btn {
    background: none; border: none; color: var(--muted); cursor: pointer;
    font-size: 14px; padding: 2px 6px; border-radius: 4px; transition: all 0.2s;
  }
  .del-btn:hover { background: var(--red-dim); color: var(--red); }

  /* ── Form ── */
  .form-card {
    background: var(--bg2); border: 1px solid var(--border);
    border-radius: 16px; padding: 28px; max-width: 600px; margin: 0 auto;
  }
  .form-title { font-family: 'Rajdhani', sans-serif; font-size: 22px; font-weight: 700; margin-bottom: 24px; }
  .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media(max-width:500px){ .form-grid { grid-template-columns: 1fr; } }

  .field { display: flex; flex-direction: column; gap: 6px; }
  .field.full { grid-column: 1/-1; }
  label { font-size: 12px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: 0.8px; }

  input, select {
    background: var(--bg3); border: 1px solid var(--border);
    border-radius: 10px; padding: 12px 14px;
    font-family: 'DM Sans', sans-serif; font-size: 14px; color: var(--text);
    outline: none; transition: border-color 0.2s;
    width: 100%;
  }
  input:focus, select:focus { border-color: var(--amber); }
  select option { background: var(--bg3); }

  .mileage-preview {
    background: var(--bg3); border: 1px dashed var(--teal);
    border-radius: 10px; padding: 14px; margin: 4px 0;
    text-align: center;
  }
  .mileage-preview .val { font-family: 'Rajdhani', sans-serif; font-size: 28px; color: var(--teal); }
  .mileage-preview .lbl { font-size: 11px; color: var(--muted); }

  .submit-btn {
    width: 100%; padding: 14px;
    background: linear-gradient(135deg, var(--amber), #e8901a);
    border: none; border-radius: 12px;
    font-family: 'Rajdhani', sans-serif; font-size: 16px; font-weight: 700;
    color: #0d0f14; cursor: pointer; transition: all 0.2s;
    margin-top: 8px; letter-spacing: 0.5px;
  }
  .submit-btn:hover { transform: translateY(-1px); box-shadow: 0 8px 24px rgba(245,166,35,0.35); }
  .submit-btn:active { transform: none; }

  /* ── AI Insights ── */
  .insights-section { margin-bottom: 28px; }
  .insights-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
  .insights-title { font-family: 'Rajdhani', sans-serif; font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
  .insights-title .spark { color: var(--amber); }

  .insights-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  @media(max-width:700px){ .insights-grid { grid-template-columns: 1fr; } }

  .insight-card {
    background: var(--bg2); border: 1px solid var(--border);
    border-radius: 14px; padding: 18px;
    animation: fadeUp 0.4s ease both;
  }
  .insight-card.good { border-color: rgba(0,201,167,0.25); }
  .insight-card.warning { border-color: rgba(245,166,35,0.25); }

  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .insight-icon { font-size: 22px; margin-bottom: 8px; }
  .insight-title { font-size: 13px; font-weight: 600; color: var(--text); margin-bottom: 4px; }
  .insight-text { font-size: 12px; color: var(--muted); line-height: 1.6; }

  .ai-btn {
    background: var(--amber-dim); border: 1px solid rgba(245,166,35,0.3);
    color: var(--amber); font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 500;
    padding: 7px 16px; border-radius: 8px; cursor: pointer; transition: all 0.2s;
    display: flex; align-items: center; gap: 6px;
  }
  .ai-btn:hover { background: rgba(245,166,35,0.25); }
  .ai-btn:disabled { opacity: 0.5; cursor: not-allowed; }

  .loading-shimmer {
    height: 90px; background: linear-gradient(90deg, var(--bg2) 25%, var(--bg3) 50%, var(--bg2) 75%);
    background-size: 200% 100%; animation: shimmer 1.4s infinite;
    border-radius: 14px;
  }
  @keyframes shimmer { to { background-position: -200% 0; } }

  /* ── Empty State ── */
  .empty {
    text-align: center; padding: 60px 20px; color: var(--muted);
  }
  .empty-icon { font-size: 48px; margin-bottom: 12px; }
  .empty-text { font-size: 14px; }

  /* ── Custom Tooltip ── */
  .custom-tooltip {
    background: var(--bg3); border: 1px solid var(--border);
    border-radius: 10px; padding: 10px 14px; font-size: 13px;
  }
  .custom-tooltip .label { color: var(--muted); font-size: 11px; margin-bottom: 4px; }
  .custom-tooltip .val { color: var(--text); font-weight: 600; }

  /* ── Section title ── */
  .section-title { font-family: 'Rajdhani', sans-serif; font-size: 20px; font-weight: 700; margin-bottom: 20px; }

  /* ── Toast ── */
  .toast {
    position: fixed; bottom: 24px; right: 24px;
    background: var(--teal); color: #0d0f14;
    padding: 12px 20px; border-radius: 10px;
    font-size: 14px; font-weight: 600;
    animation: slideIn 0.3s ease;
    z-index: 999;
  }
  @keyframes slideIn { from { opacity: 0; transform: translateX(20px); } }
`;

// ─── Custom Tooltip ────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label, prefix = "", suffix = "" }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="custom-tooltip">
      <div className="label">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="val" style={{ color: p.color }}>
          {prefix}{fmt(p.value, 1)}{suffix}
        </div>
      ))}
    </div>
  );
};

// ─── Main App ──────────────────────────────────────────────────────────────
export default function FuelSenseAI() {
  const [tab, setTab] = useState("dashboard");
  const [entries, setEntries] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [toast, setToast] = useState("");

  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    litres: "", price: "", odo: "", fuelType: "Petrol", notes: ""
  });

  // Load on mount
  useEffect(() => {
    loadEntries().then(e => { setEntries(e); setLoaded(true); });
  }, []);

  // Save on change
  useEffect(() => {
    if (loaded) saveEntries(entries);
  }, [entries, loaded]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

  // ── Computed stats ──
  const totalSpent = entries.reduce((s, e) => s + e.litres * e.price, 0);
  const totalLitres = entries.reduce((s, e) => s + e.litres, 0);
  const avgMileage = calcMileage(entries);

  const sortedByDate = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));

  // Monthly expense data
  const monthMap = {};
  entries.forEach(e => {
    const k = getMonthLabel(e.date);
    monthMap[k] = (monthMap[k] || 0) + e.litres * e.price;
  });
  const monthlyData = Object.entries(monthMap).map(([month, spent]) => ({ month, spent: Math.round(spent) }));

  // Price trend
  const priceTrend = sortedByDate.slice(-12).map(e => ({
    date: e.date.slice(5),
    price: e.price
  }));

  // Fuel type pie
  const typeMap = { Petrol: 0, Diesel: 0 };
  entries.forEach(e => { typeMap[e.fuelType] = (typeMap[e.fuelType] || 0) + e.litres; });
  const pieData = Object.entries(typeMap)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value: Math.round(value * 10) / 10 }));

  // Mileage trend
  const mileageTrend = [];
  const sorted2 = [...entries].sort((a, b) => a.odo - b.odo);
  for (let i = 1; i < sorted2.length; i++) {
    const dist = sorted2[i].odo - sorted2[i - 1].odo;
    const fuel = sorted2[i].litres;
    if (fuel > 0 && dist > 0) {
      mileageTrend.push({ date: sorted2[i].date.slice(5), km_per_l: Math.round(dist / fuel * 10) / 10 });
    }
  }

  // Cost per km
  const costPerKm = avgMileage && entries.length
    ? (entries.reduce((s, e) => s + e.price / 1, 0) / entries.length) / avgMileage
    : null;

  // ── Add Entry ──
  const handleSubmit = () => {
    if (!form.litres || !form.price || !form.odo) {
      showToast("⚠️ Fill required fields"); return;
    }
    const entry = {
      id: Date.now(),
      date: form.date,
      litres: parseFloat(form.litres),
      price: parseFloat(form.price),
      odo: parseInt(form.odo),
      fuelType: form.fuelType,
      notes: form.notes
    };
    setEntries(prev => [...prev, entry]);
    setForm(f => ({ ...f, litres: "", price: "", notes: "" }));
    setInsights(null);
    showToast("✅ Entry added!");
    setTab("dashboard");
  };

  const handleDelete = (id) => {
    setEntries(prev => prev.filter(e => e.id !== id));
    setInsights(null);
  };

  // ── AI Insights ──
  const getInsights = useCallback(async () => {
    setInsightsLoading(true);
    const result = await fetchAIInsights(entries);
    setInsights(result);
    setInsightsLoading(false);
  }, [entries]);

  // ── Render ──
  return (
    <>
      <style>{css}</style>
      <div className="app">
        {/* Header */}
        <header className="header">
          <div className="logo">
            <div className="logo-icon">⛽</div>
            <span className="logo-text">Fuel<span>Sense</span> AI</span>
          </div>
          <nav className="nav">
            {["dashboard", "add", "analytics", "history"].map(t => (
              <button key={t} className={`nav-btn ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
                {t === "dashboard" ? "📊 Dashboard" : t === "add" ? "➕ Add" : t === "analytics" ? "📈 Analytics" : "🗒 History"}
              </button>
            ))}
          </nav>
        </header>

        <main className="content">

          {/* ══ DASHBOARD ══ */}
          {tab === "dashboard" && (
            <>
              {/* Stat cards */}
              <div className="stats-grid">
                <div className="stat-card amber">
                  <div className="stat-icon">💸</div>
                  <div className="stat-label">Total Spent</div>
                  <div className="stat-value">{INR(totalSpent)}</div>
                  <div className="stat-sub">{entries.length} fill-ups</div>
                </div>
                <div className="stat-card teal">
                  <div className="stat-icon">🏁</div>
                  <div className="stat-label">Avg Mileage</div>
                  <div className="stat-value">{avgMileage ? `${fmt(avgMileage)} km/L` : "—"}</div>
                  <div className="stat-sub">overall average</div>
                </div>
                <div className="stat-card red">
                  <div className="stat-icon">🛢️</div>
                  <div className="stat-label">Total Fuel</div>
                  <div className="stat-value">{fmt(totalLitres, 1)}L</div>
                  <div className="stat-sub">litres consumed</div>
                </div>
                <div className="stat-card blue">
                  <div className="stat-icon">📍</div>
                  <div className="stat-label">Cost / km</div>
                  <div className="stat-value">{costPerKm ? INR(costPerKm) : "—"}</div>
                  <div className="stat-sub">per kilometre</div>
                </div>
              </div>

              {/* AI Insights */}
              <div className="insights-section">
                <div className="insights-header">
                  <div className="insights-title">
                    <span className="spark">✦</span> AI Insights
                  </div>
                  <button className="ai-btn" onClick={getInsights} disabled={insightsLoading || entries.length < 2}>
                    {insightsLoading ? "⏳ Analysing..." : "🤖 Generate Insights"}
                  </button>
                </div>

                {insightsLoading && (
                  <div className="insights-grid">
                    {[0, 1, 2].map(i => <div key={i} className="loading-shimmer" style={{ animationDelay: `${i * 0.15}s` }} />)}
                  </div>
                )}

                {insights && !insightsLoading && (
                  <div className="insights-grid">
                    {insights.map((ins, i) => (
                      <div key={i} className={`insight-card ${ins.type}`} style={{ animationDelay: `${i * 0.1}s` }}>
                        <div className="insight-icon">{ins.icon}</div>
                        <div className="insight-title">{ins.title}</div>
                        <div className="insight-text">{ins.text}</div>
                      </div>
                    ))}
                  </div>
                )}

                {!insights && !insightsLoading && entries.length >= 2 && (
                  <div style={{ background: "var(--bg2)", border: "1px dashed var(--border)", borderRadius: 14, padding: "24px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
                    Click "Generate Insights" to get AI-powered fuel analysis ✨
                  </div>
                )}

                {entries.length < 2 && (
                  <div style={{ background: "var(--bg2)", border: "1px dashed var(--border)", borderRadius: 14, padding: "24px", textAlign: "center", color: "var(--muted)", fontSize: 13 }}>
                    Add at least 2 entries to unlock AI insights 🔒
                  </div>
                )}
              </div>

              {/* Quick chart */}
              {monthlyData.length > 0 && (
                <div className="chart-card">
                  <div className="chart-title">Monthly Expenses (₹)</div>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis dataKey="month" tick={{ fill: "#6b7280", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#6b7280", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip prefix="₹" />} />
                      <Bar dataKey="spent" fill="var(--amber)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {entries.length === 0 && (
                <div className="empty">
                  <div className="empty-icon">⛽</div>
                  <div className="empty-text">No entries yet. Add your first fill-up!</div>
                </div>
              )}
            </>
          )}

          {/* ══ ADD ENTRY ══ */}
          {tab === "add" && (
            <div className="form-card">
              <div className="form-title">⛽ New Fill-Up</div>
              <div className="form-grid">
                <div className="field">
                  <label>Date *</label>
                  <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Fuel Type</label>
                  <select value={form.fuelType} onChange={e => setForm(f => ({ ...f, fuelType: e.target.value }))}>
                    <option>Petrol</option>
                    <option>Diesel</option>
                  </select>
                </div>
                <div className="field">
                  <label>Litres Filled *</label>
                  <input type="number" placeholder="e.g. 10.5" value={form.litres} onChange={e => setForm(f => ({ ...f, litres: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Price per Litre (₹) *</label>
                  <input type="number" placeholder="e.g. 104.50" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
                </div>
                <div className="field full">
                  <label>Odometer Reading (km) *</label>
                  <input type="number" placeholder="e.g. 12450" value={form.odo} onChange={e => setForm(f => ({ ...f, odo: e.target.value }))} />
                </div>

                {/* Live mileage preview */}
                {form.litres && form.odo && entries.length > 0 && (() => {
                  const prev = [...entries].sort((a, b) => b.odo - a.odo)[0];
                  const dist = parseInt(form.odo) - prev.odo;
                  const km_l = dist > 0 ? dist / parseFloat(form.litres) : null;
                  return km_l ? (
                    <div className="field full">
                      <div className="mileage-preview">
                        <div className="val">{fmt(km_l)} km/L</div>
                        <div className="lbl">Estimated mileage ({dist} km from last fill-up)</div>
                      </div>
                    </div>
                  ) : null;
                })()}

                <div className="field full">
                  <label>Notes (optional)</label>
                  <input type="text" placeholder="e.g. highway trip, AC on" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                </div>

                <div className="field full">
                  {form.litres && form.price && (
                    <div style={{ background: "var(--bg3)", borderRadius: 10, padding: "12px 14px", fontSize: 13, color: "var(--muted)", marginBottom: 8 }}>
                      💰 Total cost: <strong style={{ color: "var(--amber)" }}>{INR(parseFloat(form.litres || 0) * parseFloat(form.price || 0))}</strong>
                    </div>
                  )}
                  <button className="submit-btn" onClick={handleSubmit}>ADD FILL-UP →</button>
                </div>
              </div>
            </div>
          )}

          {/* ══ ANALYTICS ══ */}
          {tab === "analytics" && (
            <>
              <div className="section-title">📈 Analytics</div>
              {entries.length < 2 ? (
                <div className="empty">
                  <div className="empty-icon">📊</div>
                  <div className="empty-text">Add more entries to see analytics</div>
                </div>
              ) : (
                <>
                  <div className="charts-grid">
                    {/* Price Trend */}
                    <div className="chart-card">
                      <div className="chart-title">Fuel Price Trend (₹/L)</div>
                      <ResponsiveContainer width="100%" height={200}>
                        <LineChart data={priceTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="date" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
                          <Tooltip content={<CustomTooltip prefix="₹" suffix="/L" />} />
                          <Line type="monotone" dataKey="price" stroke="var(--amber)" strokeWidth={2} dot={{ fill: "var(--amber)", r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Mileage Trend */}
                    <div className="chart-card">
                      <div className="chart-title">Mileage Performance (km/L)</div>
                      <ResponsiveContainer width="100%" height={200}>
                        <LineChart data={mileageTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="date" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
                          <Tooltip content={<CustomTooltip suffix=" km/L" />} />
                          <Line type="monotone" dataKey="km_per_l" stroke="var(--teal)" strokeWidth={2} dot={{ fill: "var(--teal)", r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Monthly Bar */}
                    <div className="chart-card">
                      <div className="chart-title">Monthly Expenses (₹)</div>
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={monthlyData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="month" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomTooltip prefix="₹" />} />
                          <Bar dataKey="spent" fill="var(--amber)" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Pie */}
                    {pieData.length > 1 && (
                      <div className="chart-card">
                        <div className="chart-title">Petrol vs Diesel (Litres)</div>
                        <ResponsiveContainer width="100%" height={200}>
                          <PieChart>
                            <Pie data={pieData} cx="50%" cy="50%" outerRadius={70} dataKey="value" label={({ name, value }) => `${name}: ${value}L`}>
                              {pieData.map((_, i) => (
                                <Cell key={i} fill={i === 0 ? "var(--amber)" : "var(--teal)"} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {/* ══ HISTORY ══ */}
          {tab === "history" && (
            <>
              <div className="table-card">
                <div className="table-header">
                  <div className="table-title">🗒 Fill-Up History</div>
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>{entries.length} entries</span>
                </div>
                {entries.length === 0 ? (
                  <div className="empty">
                    <div className="empty-icon">📋</div>
                    <div className="empty-text">No entries yet</div>
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Litres</th>
                          <th>₹/L</th>
                          <th>Total</th>
                          <th>Odometer</th>
                          <th>Notes</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...entries].sort((a, b) => new Date(b.date) - new Date(a.date)).map(e => (
                          <tr key={e.id}>
                            <td>{e.date}</td>
                            <td><span className={`badge badge-${e.fuelType.toLowerCase()}`}>{e.fuelType}</span></td>
                            <td>{fmt(e.litres, 1)}L</td>
                            <td>₹{fmt(e.price, 2)}</td>
                            <td style={{ color: "var(--amber)", fontWeight: 600 }}>{INR(e.litres * e.price)}</td>
                            <td>{e.odo.toLocaleString()} km</td>
                            <td style={{ color: "var(--muted)", fontSize: 13 }}>{e.notes || "—"}</td>
                            <td><button className="del-btn" onClick={() => handleDelete(e.id)}>✕</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
