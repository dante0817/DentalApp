import React, { useEffect, useMemo, useState } from 'react'
import { getServices, createService, updateService, deleteService } from '../../services/api'
import { currency } from '../../utils/format'

const empty = { code:'', name:'', category:'', cost:'', duration:'', description:'' }

export default function Services() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError]   = useState('')

  async function refresh(){
    try {
      setLoading(true); setError('')
      const list = await getServices()
      // normalize numeric types coming from backend (just in case)
      setRows(Array.isArray(list) ? list.map(s => ({
        ...s,
        cost: Number(s.cost ?? 0),
        duration: Number(s.duration ?? 0),
      })) : [])
    } catch (e) {
      setError(e?.message || 'Failed to load services')
    } finally { setLoading(false) }
  }
  useEffect(()=>{ refresh() }, [])

  function startNew(){ setEditingId(null); setForm(empty) }
  function startEdit(s){
    setEditingId(s.id)
    setForm({
      ...s,
      // keep inputs controlled as strings to avoid React number quirks
      cost: String(s.cost ?? ''),
      duration: String(s.duration ?? '')
    })
  }

  const isValid = useMemo(() => {
    const cost = Number(form.cost)
    const duration = Number(form.duration)
    return Boolean(form.code && form.name) && !Number.isNaN(cost) && cost >= 0 && !Number.isNaN(duration) && duration >= 0
  }, [form])

  async function save(){
    if(!isValid) return
    // prevent duplicate code (except the one we’re editing)
    const dup = rows.find(r => r.code.trim().toLowerCase() === form.code.trim().toLowerCase() && r.id !== editingId)
    if (dup) {
      setError(`Code "${form.code}" is already used by "${dup.name}".`)
      return
    }
    const payload = {
      ...form,
      cost: Number(form.cost || 0),
      duration: Number(form.duration || 0)
    }
    try {
      setLoading(true); setError('')
      if (editingId) await updateService(editingId, payload)
      else await createService(payload)
      startNew(); refresh()
    } catch (e) {
      setError(e?.message || 'Failed to save service')
    } finally { setLoading(false) }
  }

  async function remove(id){
    if(!confirm('Delete service?')) return
    try {
      setLoading(true); setError('')
      await deleteService(id)
      if (editingId === id) startNew()
      refresh()
    } catch (e) {
      setError(e?.message || 'Failed to delete service')
    } finally { setLoading(false) }
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const items = rows.filter(s => {
      if (!needle) return true
      const text = `${s.code} ${s.name} ${s.category}`.toLowerCase()
      return text.includes(needle)
    })
    // sort by name then code
    return items.sort((a,b)=> (a.name||'').localeCompare(b.name||'') || (a.code||'').localeCompare(b.code||''))
  }, [rows, q])

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Services</h2>
        <div className="flex gap-2">
          <input placeholder="Search code/name/category…" value={q} onChange={e=>setQ(e.target.value)} />
          <button className="btn btn-secondary" onClick={startNew}>New</button>
          <button className="btn btn-primary" onClick={save} disabled={!isValid || loading}>
            {editingId? 'Save Changes' : 'Add Service'}
          </button>
        </div>
      </div>

      {error && <div className="card text-rose-700 text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2 overflow-x-auto">
          <table className="table">
            <thead className="text-left text-gray-500">
              <tr>
                <th className="py-2">Code</th>
                <th>Name</th>
                <th>Category</th>
                <th className="text-right">Cost</th>
                <th>Duration (min)</th>
                <th>Description</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(s => (
                <tr key={s.id} className={editingId===s.id? 'bg-rose-50' : ''}>
                  <td className="py-2">{s.code}</td>
                  <td>{s.name}</td>
                  <td>{s.category}</td>
                  <td className="text-right">{currency(s.cost)}</td>
                  <td>{s.duration}</td>
                  <td className="max-w-[260px] truncate" title={s.description}>{s.description}</td>
                  <td className="text-right space-x-2">
                    <button className="btn btn-info" onClick={()=>startEdit(s)}>Edit</button>
                    <button className="btn btn-danger" onClick={()=>remove(s.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {filtered.length===0 && (
                <tr><td colSpan="7" className="py-2 text-sm text-gray-500">
                  {loading ? 'Loading…' : 'No services found.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-3">
          <fieldset>
            <legend>Service Details</legend>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label>Code</label>
                <input value={form.code} onChange={e=>setForm({...form, code:e.target.value})} />
              </div>
              <div>
                <label>Name</label>
                <input value={form.name} onChange={e=>setForm({...form, name:e.target.value})} />
              </div>
              <div>
                <label>Category</label>
                <input value={form.category} onChange={e=>setForm({...form, category:e.target.value})} />
              </div>
              <div>
                <label>Cost (PHP)</label>
                <input
                  type="number" min="0" step="0.01"
                  value={form.cost}
                  onChange={e=>setForm({...form, cost:e.target.value})}
                />
              </div>
              <div>
                <label>Duration (minutes)</label>
                <input
                  type="number" min="0" step="5"
                  value={form.duration}
                  onChange={e=>setForm({...form, duration:e.target.value})}
                />
              </div>
              <div className="col-span-2">
                <label>Description</label>
                <textarea rows="3" value={form.description} onChange={e=>setForm({...form, description:e.target.value})} />
              </div>
            </div>
          </fieldset>
        </div>
      </div>
    </section>
  )
}
