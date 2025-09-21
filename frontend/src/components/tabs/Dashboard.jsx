import React, { useEffect, useMemo, useState } from 'react'
import { Bar } from 'react-chartjs-2'
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'
import { getInvoices, getAppointments, getStocks, getServices, getPatients } from '../../services/api'
import { currency } from '../../utils/format'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend)

/* ---- Palette & helpers (shared vibe with Reports) ---- */
const PALETTE = [
  '#ef4444','#f59e0b','#10b981','#3b82f6','#a855f7',
  '#14b8a6','#f43f5e','#eab308','#22c55e','#0ea5e9',
  '#8b5cf6','#06b6d4','#f97316','#84cc16','#64748b'
]
const colorsFor = (n, offset=0) => Array.from({length:n}, (_,i)=> PALETTE[(i+offset)%PALETTE.length])
const hexToRgba = (hex, a=0.4) => {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if(!m) return hex
  const [_,r,g,b] = m
  return `rgba(${parseInt(r,16)}, ${parseInt(g,16)}, ${parseInt(b,16)}, ${a})`
}

export default function Dashboard({ summary, goto }) {
  const [invoices, setInvoices] = useState([])
  const [appts, setAppts] = useState([])
  const [stocks, setStocks] = useState([])
  const [services, setServices] = useState([])
  const [patients, setPatients] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    (async () => {
      try {
        setLoading(true); setError('')
        const [i, a, s, sv, p] = await Promise.all([
          getInvoices(), getAppointments(), getStocks(), getServices(), getPatients()
        ])
        setInvoices(i); setAppts(a); setStocks(s); setServices(sv); setPatients(p)
      } catch (e) {
        setError(e?.message || 'Failed to load dashboard data')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  /* -------------------- ADDED: timezone-aware KPIs + clinical flags -------------------- */
  const LOCAL_TZ = 'Asia/Manila'
  const todayStr = useMemo(() => new Date().toLocaleDateString('en-CA', { timeZone: LOCAL_TZ }), [])
  const currentMonthStr = useMemo(() => todayStr.slice(0, 7), [todayStr])

  const apptsToday = useMemo(
    () => appts.filter(a => a.date === todayStr).length,
    [appts, todayStr]
  )

  const revenueMTD = useMemo(
    () => invoices
      .filter(i => i.status === 'paid' && i.date?.slice(0,7) === currentMonthStr)
      .reduce((sum, i) => sum + Number(i.total || 0), 0),
    [invoices, currentMonthStr]
  )

  const medStats = useMemo(() => {
    let penAllergy = 0, latexAllergy = 0, asthma = 0, diabetes = 0, pregnancy = 0
    patients.forEach(p => {
      const m = p?.medical || {}
      if (m.allergies?.penicillinAntibiotics) penAllergy++
      if (m.allergies?.latex) latexAllergy++
      if (m.conditions?.asthma) asthma++
      if (m.conditions?.diabetesType1 || m.conditions?.diabetesType2) diabetes++
      if (m.lifestyle?.pregnant === true) pregnancy++
    })
    const totalFlags = penAllergy + latexAllergy + asthma + diabetes + pregnancy
    return { penAllergy, latexAllergy, asthma, diabetes, pregnancy, totalFlags }
  }, [patients])
  /* ------------------------------------------------------------------------------------- */

  // Lookups
  const serviceNameById = useMemo(() => {
    const m = new Map(services.map(s => [s.id, s.name || 'Service']))
    return (id) => m.get(id) || 'Service'
  }, [services])

  const patientNameById = useMemo(() => {
    const m = new Map(patients.map(p => [p.id, [p?.info?.lastName, p?.info?.firstName].filter(Boolean).join(', ')]))
    return (id) => m.get(id) || '—'
  }, [patients])

  // Top services (by appointment count)
  const serviceCounts = useMemo(() => {
    const cnt = {}
    appts.forEach(a => { cnt[a.serviceId] = (cnt[a.serviceId] || 0) + 1 })
    return cnt
  }, [appts])
  const topServices = Object.entries(serviceCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, count]) => ({ name: serviceNameById(id), count }))
  const topColors = colorsFor(topServices.length, 4)
  const maxTop = Math.max(1, ...topServices.map(s => s.count))

  // Low stock
  const lowStock = stocks.filter(s => (s.quantity || 0) <= (s.reorderLevel || 0))

  // Upcoming (next 5 from today)  --- UPDATED to use PH-local todayStr
  const upcoming = useMemo(() => {
    return [...appts]
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .filter(a => a.date >= todayStr)
      .slice(0, 5)
  }, [appts, todayStr])

  // Chart data: last 6 months
  const { labels, revenue, appointments } = useMemo(() => {
    const months = []
    const now = new Date()
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    }
    const rev = months.map(() => 0)
    const apc = months.map(() => 0)

    invoices.filter(i => i.status === 'paid').forEach(i => {
      const m = i.date?.slice(0, 7)
      const idx = months.indexOf(m)
      if (idx > -1) rev[idx] += Number(i.total || 0)
    })
    appts.forEach(a => {
      const m = a.date?.slice(0, 7)
      const idx = months.indexOf(m)
      if (idx > -1) apc[idx]++
    })

    return { labels: months, revenue: rev, appointments: apc }
  }, [invoices, appts])

  // Colors for chart bars
  const monthColorsRevenue = useMemo(()=> colorsFor(labels.length, 0), [labels])
  const monthColorsAppt    = useMemo(()=> colorsFor(labels.length, 8).map(c => hexToRgba(c, 0.45)), [labels])

  // Dual y-axes: currency left, counts right
  const data = {
    labels,
    datasets: [
      { label: 'Revenue', data: revenue, yAxisID: 'yRevenue', backgroundColor: monthColorsRevenue, borderRadius: 6, maxBarThickness: 28 },
      { label: 'Appointments', data: appointments, yAxisID: 'yAppt', backgroundColor: monthColorsAppt, borderRadius: 6, maxBarThickness: 28 }
    ]
  }
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      yRevenue: {
        position: 'left',
        ticks: { callback: (v) => currency(v), font: { size: 11 } },
        grid: { color: 'rgba(0,0,0,0.05)' }
      },
      yAppt: {
        position: 'right',
        ticks: { precision: 0, font: { size: 11 } },
        grid: { drawOnChartArea: false }
      },
      x: {
        ticks: { font: { size: 11 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 6 },
        grid: { display: false }
      }
    },
    plugins: {
      tooltip: {
        bodyFont: { size: 11 }, titleFont: { size: 11 },
        callbacks: {
          label: (ctx) =>
            ctx.dataset.label === 'Revenue'
              ? ` ${ctx.dataset.label}: ${currency(ctx.parsed.y)}`
              : ` ${ctx.dataset.label}: ${ctx.parsed.y}`
        }
      },
      legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'rectRounded', font: { size: 11 } } }
    }
  }

  return (
    <div className="space-y-6">
      {/* KPIs with splashes of color */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi">
          <div className="kpi-label">Patients</div>
          <div className="kpi-value text-sky-700">{summary?.patients ?? patients.length}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Appointments Today</div>
          {/* UPDATED: use computed apptsToday when summary not provided */}
          <div className="kpi-value text-indigo-700">{summary?.apptsToday ?? apptsToday}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Revenue (MTD)</div>
          {/* UPDATED: use computed revenueMTD when summary not provided */}
          <div className="kpi-value text-emerald-700">{currency(summary?.revenueMTD ?? revenueMTD)}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Low Stock Items</div>
          <div className="kpi-value text-rose-700">{summary?.lowStock ?? lowStock.length}</div>
        </div>
      </section>

      {error && <div className="card text-rose-700 text-sm">{error}</div>}

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Revenue & Appointments (6 months)</h2>
            <div className="space-x-2">
              <button className="btn btn-primary" onClick={() => goto('REPORTS')}>Open Reports</button>
            </div>
          </div>
          <div className="h-64 lg:h-72">
            <Bar data={data} options={options} />
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <div className="font-semibold mb-2">Upcoming Appointments</div>
            <ul className="space-y-2">
              {upcoming.map(a => (
                <li key={a.id} className="flex items-center justify-between">
                  <div className="text-sm">
                    <div className="font-medium">{a.date} • {a.time}</div>
                    <div className="text-gray-500">
                      {patientNameById(a.patientId)} {serviceNameById(a.serviceId) ? `• ${serviceNameById(a.serviceId)}` : ''}
                    </div>
                  </div>
                  <button className="btn btn-info" onClick={() => goto('APPOINTMENTS')}>View</button>
                </li>
              ))}
              {upcoming.length === 0 && <div className="text-sm text-gray-500">{loading ? 'Loading…' : 'No upcoming appointments.'}</div>}
            </ul>
          </div>

          {/* ADDED: Clinical Alerts card derived from patient medical data */}
          <div className="card">
            <div className="font-semibold mb-2">Clinical Alerts</div>
            {medStats.totalFlags === 0 ? (
              <div className="text-sm text-gray-500">No flagged conditions.</div>
            ) : (
              <ul className="text-sm space-y-1">
                {medStats.penAllergy > 0 && (
                  <li className="flex justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Penicillin allergy</span>
                    <span>{medStats.penAllergy}</span>
                  </li>
                )}
                {medStats.latexAllergy > 0 && (
                  <li className="flex justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800">Latex allergy</span>
                    <span>{medStats.latexAllergy}</span>
                  </li>
                )}
                {medStats.asthma > 0 && (
                  <li className="flex justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">Asthma</span>
                    <span>{medStats.asthma}</span>
                  </li>
                )}
                {medStats.diabetes > 0 && (
                  <li className="flex justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">Diabetes</span>
                    <span>{medStats.diabetes}</span>
                  </li>
                )}
                {medStats.pregnancy > 0 && (
                  <li className="flex justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-fuchsia-100 text-fuchsia-800">Pregnancy</span>
                    <span>{medStats.pregnancy}</span>
                  </li>
                )}
              </ul>
            )}
          </div>

          <div className="card">
            <div className="font-semibold mb-2">Low Stock Alerts</div>
            <ul className="space-y-2">
              {lowStock.map(s => (
                <li key={s.id} className="flex items-center justify-between">
                  <span className="text-sm">{s.productName || s.name}</span>
                  <span className="text-sm">{s.quantity} / {s.reorderLevel}</span>
                </li>
              ))}
              {lowStock.length === 0 && <div className="text-sm text-gray-500">All inventory is healthy.</div>}
            </ul>
          </div>

          <div className="card">
            <div className="font-semibold mb-2">Top Services</div>
            <ul className="space-y-2">
              {topServices.map((s, i) => (
                <li key={s.name} className="text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{s.name}</span>
                    <span>{s.count}</span>
                  </div>
                  {/* colorful mini progress bar */}
                  <div className="w-full h-2 rounded-full bg-slate-100 mt-1">
                    <div
                      className="h-2 rounded-full"
                      style={{ width: `${(s.count / maxTop) * 100}%`, backgroundColor: topColors[i] }}
                    />
                  </div>
                </li>
              ))}
              {topServices.length === 0 && <div className="text-sm text-gray-500">No data yet.</div>}
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
