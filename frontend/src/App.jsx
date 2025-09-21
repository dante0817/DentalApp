import React, { useEffect, useState } from 'react'
import { getSummary, getSettings } from './services/api'
import Dashboard from './components/tabs/Dashboard'
import Patients from './components/tabs/Patients'
import Appointments from './components/tabs/Appointments'
import Services from './components/tabs/Services'
import Stocks from './components/tabs/Stocks'
import Staff from './components/tabs/Staff'
import Reports from './components/tabs/Reports'
import Settings from './components/tabs/Settings'
import Suppliers from './components/tabs/Suppliers'
import Finance from './components/tabs/Finance'

const TABS = [
  { key: 'Dashboard',    label: 'Dashboard' },
  { key: 'PATIENTS',     label: 'Patients' },
  { key: 'APPOINTMENTS', label: 'Appointments' },
  { key: 'SERVICES',     label: 'Services' },
  { key: 'STOCKS',       label: 'Stocks' },
  { key: 'SUPPLIERS',    label: 'Suppliers' },
  { key: 'STAFF',        label: 'Staff' },
  { key: 'REPORTS',      label: 'Reports' },
  { key: 'FINANCE',      label: 'Finance' },
  { key: 'Settings',     label: 'Settings' },
]

export default function App() {
  const [active, setActive] = useState('Dashboard')
  const [summary, setSummary] = useState(null)
  const [settings, setSettings] = useState({ clinicName:'flowbe7 dental', logo:'/logo.png', currency:'PHP' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function refresh(){
    try {
      setError('')
      setLoading(true)
      const [sum, setts] = await Promise.all([ getSummary(), getSettings() ])
      setSummary(sum || {})
      setSettings(setts || settings)
    } catch (e) {
      setError(e?.message || 'Failed to load initial data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(()=>{ refresh() }, [])
  useEffect(()=>{ if (active === 'Dashboard') refresh() }, [active])

  const isActive = (key) => active === key

  // Guard the very first paint so we never show a blank page
  if (loading) {
    return <div className="p-6 text-sm text-gray-500">Loading…</div>
  }
  if (error) {
    return (
      <div className="max-w-xl mx-auto mt-10 card">
        <h1 className="text-lg font-semibold mb-2">Couldn’t load data</h1>
        <p className="text-sm text-gray-600 mb-4">{error}</p>
        <button className="btn btn-primary" onClick={refresh}>Retry</button>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-4">
      <header className="hero p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {settings.logo && <img src={settings.logo} alt="logo" className="w-12 h-12 rounded-lg ring-2 ring-white shadow" />}
          <div>
            <div className="hero-title">{settings.clinicName}</div>
            <div className="text-xs text-gray-500">Modern dental management</div>
          </div>
        </div>
      </header>

      <nav className="bg-white rounded-xl shadow px-2 sticky top-3 z-10">
        <ul className="flex space-x-2 overflow-x-auto" role="tablist" aria-label="Main sections">
          {TABS.map(tab => (
            <li key={tab.key}>
              <button
                role="tab"
                aria-selected={isActive(tab.key)}
                className={`tab ${isActive(tab.key) ? 'tab-active' : 'tab-inactive'}`}
                onClick={()=>setActive(tab.key)}
              >
                {tab.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {active==='Dashboard'   && <Dashboard summary={summary || {}} goto={(t)=>setActive(t)} />}
      {active==='PATIENTS'    && <Patients />}
      {active==='APPOINTMENTS'&& <Appointments />}
      {active==='SERVICES'    && <Services />}
      {active==='STOCKS'      && <Stocks />}
      {active==='SUPPLIERS'   && <Suppliers />}
      {active==='STAFF'       && <Staff />}
      {active==='REPORTS'     && <Reports />}
      {active==='FINANCE'     && <Finance />}
      {active==='Settings'    && <Settings onUpdated={refresh} />}
    </div>
  )
}
