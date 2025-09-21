import React, { useEffect, useMemo, useState } from 'react'
import { getFinancialReport } from '../../services/api'
import { Bar, Doughnut } from 'react-chartjs-2'
import { Chart as ChartJS, BarElement, ArcElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'
import { currency } from '../../utils/format'
ChartJS.register(BarElement, ArcElement, CategoryScale, LinearScale, Tooltip, Legend)

/* ---- Palette helpers ---- */
const PALETTE = [
  '#ef4444','#f59e0b','#10b981','#3b82f6','#a855f7',
  '#14b8a6','#f43f5e','#eab308','#22c55e','#0ea5e9',
  '#8b5cf6','#06b6d4','#f97316','#84cc16','#64748b'
]
const colorsFor = (n, offset=0) => Array.from({length:n}, (_,i)=> PALETTE[(i+offset)%PALETTE.length])

function toCSV(rows){
  if(!rows || rows.length===0) return ''
  const headers = Object.keys(rows[0])
  const esc = v => (v==null?'':String(v).replace(/"/g,'""'))
  const lines = [headers.join(',')].concat(rows.map(r=>headers.map(h=>`"${esc(r[h])}"`).join(',')))
  return lines.join('\n')
}
function downloadCSV(name, rows){
  const csv = toCSV(rows)
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'})
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}

export default function Reports(){
  const today = new Date().toISOString().slice(0,10)
  const startDefault = new Date(Date.now()-90*24*3600*1000).toISOString().slice(0,10)

  const [start, setStart] = useState(startDefault)
  const [end, setEnd] = useState(today)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)

  async function load(){
    setLoading(true)
    try { setData(await getFinancialReport(start, end)) }
    finally { setLoading(false) }
  }
  useEffect(()=>{ load() }, [])

  const monthLabels = useMemo(()=> Object.keys(data?.revenueByMonth||{}).sort(), [data])
  const monthVals = monthLabels.map(k => data.revenueByMonth[k])
  const svcLabels = useMemo(()=> Object.keys(data?.revenueByService||{}).sort((a,b)=> (data.revenueByService[b]-data.revenueByService[a])), [data])
  const svcVals = svcLabels.map(k => data.revenueByService[k])
  const payLabels = useMemo(()=> Object.keys(data?.revenueByPaymentType||{}), [data])
  const payVals = payLabels.map(k => data.revenueByPaymentType[k])

  // Colors per chart
  const monthColors = useMemo(()=> colorsFor(monthLabels.length, 0), [monthLabels])
  const svcColors   = useMemo(()=> colorsFor(svcLabels.length, 4), [svcLabels])
  const payColors   = useMemo(()=> colorsFor(payLabels.length, 8), [payLabels])

  // Shared compact chart options
  const compactLegend = {
    position: 'bottom',
    labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'rectRounded', font: { size: 10 } }
  }
  const compactTooltip = {
    bodyFont: { size: 11 },
    titleFont: { size: 11 }
  }
  const compactGrid = { color: 'rgba(0,0,0,0.05)' }
  const compactTicks = { font: { size: 10 } }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Financial Reports</h2>
        <div className="flex gap-2 items-center">
          <input type="date" value={start} onChange={e=>setStart(e.target.value)} />
          <span className="text-gray-500">to</span>
          <input type="date" value={end} onChange={e=>setEnd(e.target.value)} />
          <button className="btn btn-primary" onClick={load} disabled={loading}>{loading? 'Loading…' : 'Run'}</button>
        </div>
      </div>

      {data && (
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Added subtle color accents to KPIs */}
            <div className="kpi bg-emerald-50 border border-emerald-100 rounded-lg">
              <div className="kpi-label text-emerald-800/80">Paid Revenue</div>
              <div className="kpi-value text-emerald-700">{currency(data.totals.paidRevenue)}</div>
            </div>
            <div className="kpi bg-rose-50 border border-rose-100 rounded-lg">
              <div className="kpi-label text-rose-800/80">Outstanding</div>
              <div className="kpi-value text-rose-700">{currency(data.totals.unpaidTotal)}</div>
            </div>
            <div className="kpi bg-sky-50 border border-sky-100 rounded-lg">
              <div className="kpi-label text-sky-800/80">Range Start</div>
              <div className="kpi-value">{data.start}</div>
            </div>
            <div className="kpi bg-violet-50 border border-violet-100 rounded-lg">
              <div className="kpi-label text-violet-800/80">Range End</div>
              <div className="kpi-value">{data.end}</div>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Revenue by Month (slightly smaller height) */}
            <div className="card lg:col-span-2">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">Revenue by Month</h3>
                <button className="btn btn-outline" onClick={()=>downloadCSV('revenue-by-month.csv', monthLabels.map((k,i)=>({ month:k, revenue: monthVals[i] })))}>Export CSV</button>
              </div>
              <div className="h-52 lg:h-56">
                <Bar
                  data={{
                    labels: monthLabels,
                    datasets: [{
                      label: 'Revenue',
                      data: monthVals,
                      backgroundColor: monthColors,
                      maxBarThickness: 26,
                      borderRadius: 6
                    }]
                  }}
                  options={{
                    maintainAspectRatio: false,
                    scales: {
                      x: { ticks: { ...compactTicks, maxRotation: 0, autoSkip: true, maxTicksLimit: 6 }, grid: { display: false } },
                      y: { ticks: { ...compactTicks, callback: v => currency(v) }, grid: compactGrid }
                    },
                    plugins: {
                      legend: compactLegend,
                      tooltip: { ...compactTooltip, callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${currency(ctx.parsed.y)}` } }
                    }
                  }}
                />
              </div>
            </div>

            {/* Revenue by Payment Type (added Export, slightly smaller) */}
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">Revenue by Payment Type</h3>
                <button
                  className="btn btn-outline"
                  onClick={()=>downloadCSV('revenue-by-payment-type.csv', payLabels.map((k,i)=>({ paymentType:k, revenue: payVals[i] })))}
                >
                  Export CSV
                </button>
              </div>
              <div className="h-44 lg:h-52">
                <Doughnut
                  data={{
                    labels: payLabels,
                    datasets: [{
                      label: 'Revenue',
                      data: payVals,
                      backgroundColor: payColors,
                      borderColor: '#ffffff',
                      borderWidth: 2
                    }]
                  }}
                  options={{
                    maintainAspectRatio: false,
                    plugins: {
                      legend: compactLegend,
                      tooltip: { ...compactTooltip, callbacks: { label: (ctx)=> ` ${ctx.label}: ${currency(ctx.parsed)}` } }
                    },
                    layout: { padding: 4 },
                    cutout: '62%'
                  }}
                />
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Services (slightly smaller height) */}
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">Top Services by Revenue</h3>
                <button className="btn btn-outline" onClick={()=>downloadCSV('revenue-by-service.csv', svcLabels.map((k,i)=>({ service:k, revenue: svcVals[i] })))}>Export CSV</button>
              </div>
              <div className="h-60 lg:h-64">
                <Bar
                  data={{
                    labels: svcLabels,
                    datasets: [{
                      label: 'Revenue',
                      data: svcVals,
                      backgroundColor: svcColors,
                      maxBarThickness: 24,
                      borderRadius: 6
                    }]
                  }}
                  options={{
                    indexAxis:'y',
                    maintainAspectRatio:false,
                    scales: {
                      x: { ticks: { ...compactTicks, callback: v => currency(v) }, grid: compactGrid },
                      y: { ticks: compactTicks, grid: { display: false } }
                    },
                    plugins: {
                      legend: compactLegend,
                      tooltip: { ...compactTooltip, callbacks: { label: (ctx) => ` ${currency(ctx.parsed.x)}` } }
                    },
                    layout: { padding: { right: 6 } }
                  }}
                />
              </div>
            </div>

            {/* Table unchanged */}
            <div className="card overflow-x-auto">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">Outstanding Invoices</h3>
                <button className="btn btn-outline" onClick={()=>downloadCSV('outstanding-invoices.csv', data.outstanding)}>Export CSV</button>
              </div>
              <table className="table">
                <thead className="text-left text-gray-500">
                  <tr><th className="py-2">Date</th><th>Patient</th><th className="text-right">Total</th><th>Status</th><th>Payment</th></tr>
                </thead>
                <tbody className="divide-y">
                  {data.outstanding.map(o => (
                    <tr key={o.id}><td className="py-2">{o.date}</td><td>{o.patientName}</td><td className="text-right">{currency(o.total)}</td><td className="capitalize">{o.status}</td><td>{o.paymentType}</td></tr>
                  ))}
                  {data.outstanding.length===0 && <tr><td colSpan="5" className="py-2 text-sm text-gray-500">No outstanding invoices.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  )
}
