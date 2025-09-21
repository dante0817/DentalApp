
import React, { useEffect, useState } from 'react'
import { getSettings, saveSettings } from '../../services/api'

export default function Settings({ onUpdated }) {
  const [form, setForm] = useState({ clinicName:'flowbe7 dental', logo:'/logo.png', currency:'PHP', locale:'en-PH' })

  useEffect(()=>{ (async ()=> setForm(await getSettings()))() }, [])

  async function save(){ await saveSettings(form); onUpdated && onUpdated() }

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Clinic Settings</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div><label>Clinic name</label><input value={form.clinicName} onChange={e=>setForm({...form, clinicName:e.target.value})} /></div>
        <div><label>Logo URL</label><input value={form.logo} onChange={e=>setForm({...form, logo:e.target.value})} /><p className="text-xs text-gray-500 mt-1">Tip: keep it square (e.g. /logo.png)</p></div>
        <div><label>Currency</label><input value={form.currency} onChange={e=>setForm({...form, currency:e.target.value})} /></div>
        <div><label>Locale</label><input value={form.locale} onChange={e=>setForm({...form, locale:e.target.value})} /></div>
      </div>
      <div className="flex justify-end"><button className="btn btn-primary" onClick={save}>Save</button></div>
    </section>
  )
}
