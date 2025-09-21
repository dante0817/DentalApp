// src/components/tabs/Appointments.jsx
import React, { useEffect, useMemo, useState } from 'react'
import {
  getAppointments, createAppointment, updateAppointment, deleteAppointment,
  getPatients, getServices, getStaff
} from '../../services/api'

const emptyAppointment = {
  patientId: '',
  serviceId: '',
  staffId: '',
  date: '',
  time: '',
  confirmationStatus: 'pending',
  reminderSent: false,
  notes: ''
}

export default function Appointments() {
  // Data
  const [rows, setRows] = useState([])
  const [patients, setPatients] = useState([])
  const [services, setServices] = useState([])
  const [staff, setStaff] = useState([])

  // UI
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Editing
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyAppointment)

  // Filters
  const [dateFilter, setDateFilter] = useState('')   // YYYY-MM-DD
  const [textFilter, setTextFilter] = useState('')

  // -------- Load --------
  async function refresh() {
    try {
      setLoading(true); setError('')
      const [appts, pats, svcs, stf] = await Promise.all([
        getAppointments(),
        getPatients(),
        getServices(),
        getStaff()
      ])
      const sorted = [...(appts || [])].sort((A, B) => {
        const a = `${A.date || ''} ${A.time || ''}`.trim()
        const b = `${B.date || ''} ${B.time || ''}`.trim()
        return a.localeCompare(b)
      })
      setRows(sorted); setPatients(pats || []); setServices(svcs || []); setStaff(stf || [])
    } catch (e) {
      setError(e?.message || 'Failed to load appointments')
    } finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])

  // -------- Helpers --------
  const clone = (x) => (structuredClone ? structuredClone(x) : JSON.parse(JSON.stringify(x)))
  const byId = (arr, id) => arr.find(x => String(x.id) === String(id))
  const fullName = (rec) => {
    const fn = rec?.info?.firstName || rec?.firstName || ''
    const ln = rec?.info?.lastName || rec?.lastName || ''
    return `${fn} ${ln}`.trim()
  }
  const namePatient = (id) => {
    const p = byId(patients, id)
    return p ? fullName(p) : '—'
  }
  const nameStaff = (id) => {
    const s = byId(staff, id)
    return s ? fullName(s) : '—'
  }
  const serviceName = (id) => byId(services, id)?.name || '—'
  const serviceDurationMinutes = (serviceId) => {
    const s = byId(services, serviceId)
    if (!s) return null
    const d = s.durationMinutes ?? s.duration ?? s.durationMin ?? s.minutes
    const num = Number(d)
    return Number.isFinite(num) ? num : null
  }
  const fmtDuration = (mins) => {
    if (mins == null) return '—'
    if (mins < 60) return `${mins} min`
    const h = Math.floor(mins / 60), m = mins % 60
    return m ? `${h}h ${m}m` : `${h}h`
  }

  // Dentist-only list (fallback to all staff if none tagged “dentist”)
  const dentists = useMemo(() => {
    const d = (staff || []).filter(s => {
      const t = (s.info?.positionName || s.info?.title || s.position || '').toLowerCase()
      return t.includes('dentist') || t.includes('orthodontist') || t.includes('doctor') || t.includes('dmd')
    })
    return d.length ? d : staff
  }, [staff])

  // Filters
  const filtered = useMemo(() => {
    const q = textFilter.trim().toLowerCase()
    return rows.filter(a => {
      if (dateFilter && a.date !== dateFilter) return false
      if (!q) return true
      const hay = [
        namePatient(a.patientId),
        serviceName(a.serviceId),
        nameStaff(a.staffId),
        a.confirmationStatus,
        a.notes
      ].join(' ').toLowerCase()
      return hay.includes(q)
    })
  }, [rows, dateFilter, textFilter, patients, services, staff])

  // -------- CRUD --------
  function startNew() {
    setEditingId(null)
    setForm(clone(emptyAppointment))
  }
  function startEdit(a) {
    setEditingId(a.id)
    setForm(clone(a))
  }
  async function save() {
    if (!form.patientId || !form.serviceId || !form.staffId || !form.date || !form.time) {
      alert('Please complete patient, service, staff, date and time.'); return
    }
    try {
      setLoading(true); setError('')
      if (editingId) await updateAppointment(editingId, form)
      else {
        const created = await createAppointment(form)
        setEditingId(created.id); setForm(created)
      }
      await refresh()
    } catch (e) {
      setError(e?.message || 'Failed to save appointment')
    } finally { setLoading(false) }
  }
  async function remove(id) {
    if (!id) return
    if (!confirm('Delete this appointment?')) return
    try {
      setLoading(true); setError('')
      await deleteAppointment(id)
      if (editingId === id) startNew()
      await refresh()
    } catch (e) {
      setError(e?.message || 'Failed to delete appointment')
    } finally { setLoading(false) }
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Appointments</h2>
        <div className="flex gap-2">
          <input type="date" className="input" value={dateFilter} onChange={e=>setDateFilter(e.target.value)} />
          <input className="input" placeholder="Search patient/service/staff…" value={textFilter} onChange={e=>setTextFilter(e.target.value)} />
          <button className="btn btn-secondary" onClick={startNew}>New</button>
          <button className="btn btn-primary" onClick={save} disabled={loading}>
            {editingId ? 'Save Changes' : 'Add Appointment'}
          </button>
        </div>
      </div>

      {error && <div className="card text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* List */}
        <div className="card lg:col-span-2 overflow-x-auto">
          <table className="table">
            <thead className="text-left text-gray-500">
              <tr>
                <th className="py-2">Date</th>
                <th>Time</th>
                <th>Patient</th>
                <th>Service</th>
                <th>Duration</th>
                <th>Dentist</th>
                <th>Status</th>
                <th>Reminder</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(a => (
                <tr key={a.id} className={editingId===a.id ? 'bg-rose-50' : ''}>
                  <td className="py-2">{a.date || '—'}</td>
                  <td>{a.time || '—'}</td>
                  <td>{namePatient(a.patientId)}</td>
                  <td>{serviceName(a.serviceId)}</td>
                  <td>{fmtDuration(serviceDurationMinutes(a.serviceId))}</td>
                  <td>{nameStaff(a.staffId)}</td>
                  <td className="capitalize">{a.confirmationStatus || 'pending'}</td>
                  <td>{a.reminderSent ? 'Yes' : 'No'}</td>
                  <td className="text-right space-x-2">
                    <button className="btn btn-info" onClick={()=>startEdit(a)}>Edit</button>
                    <button className="btn btn-danger" onClick={()=>remove(a.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {filtered.length===0 && (
                <tr><td colSpan="9" className="py-2 text-sm text-gray-500">{loading ? 'Loading…' : 'No appointments found.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Editor */}
        <div className="card space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2">
              <div>Patient</div>
              <select className="input w-full" value={form.patientId} onChange={e=>setForm({...form, patientId:e.target.value})}>
                <option value="">— Select patient —</option>
                {patients.map(p=>(
                  <option key={p.id} value={p.id}>{fullName(p)}</option>
                ))}
              </select>
            </label>
            <label className="col-span-2">
              <div>Service</div>
              <select className="input w-full" value={form.serviceId} onChange={e=>setForm({...form, serviceId:e.target.value})}>
                <option value="">— Select service —</option>
                {services.map(s=>(
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
            <label>
              <div>Date</div>
              <input type="date" className="input w-full" value={form.date} onChange={e=>setForm({...form, date:e.target.value})} />
            </label>
            <label>
              <div>Time</div>
              <input type="time" className="input w-full" value={form.time} onChange={e=>setForm({...form, time:e.target.value})} />
            </label>
            <label className="col-span-2">
              <div>Dentist / Staff</div>
              <select className="input w-full" value={form.staffId} onChange={e=>setForm({...form, staffId:e.target.value})}>
                <option value="">— Select dentist —</option>
                {dentists.map(s=>(
                  <option key={s.id} value={s.id}>{fullName(s)}</option>
                ))}
              </select>
            </label>
            <label>
              <div>Status</div>
              <select className="input w-full" value={form.confirmationStatus} onChange={e=>setForm({...form, confirmationStatus:e.target.value})}>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="cancelled">Cancelled</option>
                <option value="no-show">No-show</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.reminderSent} onChange={e=>setForm({...form, reminderSent:e.target.checked})} />
              <span>Reminder sent</span>
            </label>
            <label className="col-span-2">
              <div>Notes</div>
              <textarea rows={3} className="input w-full" value={form.notes} onChange={e=>setForm({...form, notes:e.target.value})} />
            </label>
          </div>
        </div>
      </div>
    </section>
  )
}
