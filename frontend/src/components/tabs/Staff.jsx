import React, { useEffect, useMemo, useState } from 'react'
import {
  getStaff, createStaff, updateStaff, deleteStaff,
  addWage, deleteWage, addHistory, deleteHistory, addProcedure, deleteProcedure
} from '../../services/api'

const empty = {
  info:{ firstName:'', middleName:'', lastName:'', positionName:'', gender:'M', hireDate:'', terminationDate:'' },
  contact:{ phoneNumber:'', mobilePhone:'', email:'', streetAddress:'', city:'', province:'', zipCode:'' },
  wages:[], history:[], procedures:[]
}
const emptyW = { date:'', basicWage:'', overtime:'', commission:'', allowance:'', bonus:'', netWage:'' }
const emptyH = { date:'', performanceEvaluation:'', nextEvaluationDate:'', notes:'' }
const emptyP = { date:'', time:'', patientName:'', mobilePhone:'', procedureName:'', notes:'', employeeId:'' }

export default function Staff() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(structuredClone ? structuredClone(empty) : JSON.parse(JSON.stringify(empty)))
  const [editingId, setEditingId] = useState(null)
  const [q, setQ] = useState('')
  const [w, setW] = useState({...emptyW})
  const [h, setH] = useState({...emptyH})
  const [p, setP] = useState({...emptyP})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // utils
  const clone = (x) => (structuredClone ? structuredClone(x) : JSON.parse(JSON.stringify(x)))
  const fullName = (info={}) => [info.lastName, info.firstName].filter(Boolean).join(', ')
  const isValidStaff = !!(form.info.firstName && form.info.lastName)

  async function refresh(){
    try {
      setLoading(true); setError('')
      const list = await getStaff()
      // stable sort by last, first
      list.sort((A,B)=> fullName(A.info).localeCompare(fullName(B.info)))
      setRows(list)
    } catch (e) {
      setError(e?.message || 'Failed to load staff')
    } finally {
      setLoading(false)
    }
  }
  useEffect(()=>{ refresh() }, [])

  function startNew(){
    setEditingId(null)
    setForm(clone(empty))
    setW(clone(emptyW)); setH(clone(emptyH)); setP(clone(emptyP))
  }
  function startEdit(s){
    setEditingId(s.id)
    setForm(clone(s))
    setW(clone(emptyW)); setH(clone(emptyH)); setP(clone(emptyP))
  }

  async function save(){
    if(!isValidStaff) return
    try {
      setLoading(true); setError('')
      if (editingId) await updateStaff(editingId, form)
      else {
        const saved = await createStaff(form)
        setEditingId(saved.id) // keep editing the new entry
        setForm(saved)
      }
      refresh()
    } catch (e) {
      setError(e?.message || 'Failed to save staff')
    } finally {
      setLoading(false)
    }
  }
  async function remove(id){
    if(!confirm('Delete staff?')) return
    try {
      setLoading(true); setError('')
      await deleteStaff(id)
      if (editingId === id) startNew()
      refresh()
    } catch (e) {
      setError(e?.message || 'Failed to delete staff')
    } finally {
      setLoading(false)
    }
  }

  // --- sub-rows: wages/history/procedures ---
  async function addWRow(){
    if(!editingId) return alert('Save staff first')
    if(!w.date)    return alert('Please select a date')
    const payload = Object.fromEntries(Object.entries(w).map(([k,v])=>[k, k==='date'? v : Number(v||0)]))
    try {
      const row = await addWage(editingId, payload)
      setForm(f=>({...f, wages:[...(f.wages||[]), row]}))
      setW(clone(emptyW))
    } catch (e) {
      alert(e?.message || 'Failed to add wage')
    }
  }
  async function removeWRow(rowId){
    if(!editingId) return
    await deleteWage(editingId, rowId)
    setForm(f=>({...f, wages:(f.wages||[]).filter(r=>r.id!==rowId)}))
  }

  async function addHRow(){
    if(!editingId) return alert('Save staff first')
    if(!h.date)    return alert('Please select a date')
    try {
      const row = await addHistory(editingId, h)
      setForm(f=>({...f, history:[...(f.history||[]), row]}))
      setH(clone(emptyH))
    } catch (e) {
      alert(e?.message || 'Failed to add history')
    }
  }
  async function removeHRow(rowId){
    if(!editingId) return
    await deleteHistory(editingId, rowId)
    setForm(f=>({...f, history:(f.history||[]).filter(r=>r.id!==rowId)}))
  }

  async function addPRow(){
    if(!editingId) return alert('Save staff first')
    if(!p.date || !p.time) return alert('Please select date & time')
    try {
      const payload = { ...p, employeeId: editingId }
      const row = await addProcedure(editingId, payload)
      setForm(f=>({...f, procedures:[...(f.procedures||[]), row]}))
      setP(clone(emptyP))
    } catch (e) {
      alert(e?.message || 'Failed to add procedure')
    }
  }
  async function removePRow(rowId){
    if(!editingId) return
    await deleteProcedure(editingId, rowId)
    setForm(f=>({...f, procedures:(f.procedures||[]).filter(r=>r.id!==rowId)}))
  }

  const filtered = useMemo(()=> rows.filter(s => {
    const text = `${s.info?.lastName||''} ${s.info?.firstName||''} ${s.info?.positionName||''}`.toLowerCase()
    return !q || text.includes(q.toLowerCase())
  }), [rows, q])

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Staff</h2>
        <div className="flex gap-2">
          <input placeholder="Search name/position…" value={q} onChange={e=>setQ(e.target.value)} />
          <button className="btn btn-secondary" onClick={startNew}>New</button>
          <button className="btn btn-primary" onClick={save} disabled={!isValidStaff || loading}>
            {editingId? 'Save Changes' : 'Add Staff'}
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
                <th className="py-2">Name</th><th>Position</th><th>Gender</th><th>Hire Date</th><th>Termination Date</th><th></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(s => (
                <tr key={s.id} className={editingId===s.id? 'bg-rose-50' : ''}>
                  <td className="py-2">{fullName(s.info)}</td>
                  <td>{s.info?.positionName}</td>
                  <td>{s.info?.gender}</td>
                  <td>{s.info?.hireDate}</td>
                  <td>{s.info?.terminationDate}</td>
                  <td className="text-right space-x-2">
                    <button className="btn btn-info" onClick={()=>startEdit(s)}>Edit</button>
                    <button className="btn btn-danger" onClick={()=>remove(s.id)}>Delete</button>
                  </td>
                </tr>
              ))}
              {filtered.length===0 && (
                <tr><td colSpan="6" className="py-2 text-sm text-gray-500">
                  {loading ? 'Loading…' : 'No staff found.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Editor */}
        <div className="space-y-3">
          <fieldset>
            <legend>Staff Information</legend>
            <div className="grid grid-cols-2 gap-2">
              <div><label>First Name</label><input value={form.info.firstName} onChange={e=>setForm({...form, info:{...form.info, firstName:e.target.value}})} /></div>
              <div><label>Middle Name</label><input value={form.info.middleName} onChange={e=>setForm({...form, info:{...form.info, middleName:e.target.value}})} /></div>
              <div><label>Last Name</label><input value={form.info.lastName} onChange={e=>setForm({...form, info:{...form.info, lastName:e.target.value}})} /></div>
              <div><label>Position</label><input value={form.info.positionName} onChange={e=>setForm({...form, info:{...form.info, positionName:e.target.value}})} /></div>
              <div>
                <label>Gender</label>
                <select value={form.info.gender} onChange={e=>setForm({...form, info:{...form.info, gender:e.target.value}})}>
                  <option value="M">M</option><option value="F">F</option>
                </select>
              </div>
              <div><label>Hire Date</label><input type="date" value={form.info.hireDate} onChange={e=>setForm({...form, info:{...form.info, hireDate:e.target.value}})} /></div>
              <div><label>Termination Date</label><input type="date" value={form.info.terminationDate} onChange={e=>setForm({...form, info:{...form.info, terminationDate:e.target.value}})} /></div>
            </div>
          </fieldset>

          <fieldset>
            <legend>Staff Contact</legend>
            <div className="grid grid-cols-2 gap-2">
              <div><label>Phone Number</label><input value={form.contact.phoneNumber} onChange={e=>setForm({...form, contact:{...form.contact, phoneNumber:e.target.value}})} /></div>
              <div><label>Mobile Phone</label><input value={form.contact.mobilePhone} onChange={e=>setForm({...form, contact:{...form.contact, mobilePhone:e.target.value}})} /></div>
              <div className="col-span-2"><label>Email</label><input value={form.contact.email} onChange={e=>setForm({...form, contact:{...form.contact, email:e.target.value}})} /></div>
              <div className="col-span-2"><label>Street Address</label><input value={form.contact.streetAddress} onChange={e=>setForm({...form, contact:{...form.contact, streetAddress:e.target.value}})} /></div>
              <div><label>City</label><input value={form.contact.city} onChange={e=>setForm({...form, contact:{...form.contact, city:e.target.value}})} /></div>
              <div><label>Province</label><input value={form.contact.province} onChange={e=>setForm({...form, contact:{...form.contact, province:e.target.value}})} /></div>
              <div><label>Zip Code</label><input value={form.contact.zipCode} onChange={e=>setForm({...form, contact:{...form.contact, zipCode:e.target.value}})} /></div>
            </div>
          </fieldset>

          <fieldset>
            <legend>Staff Wages</legend>
            <div className="grid grid-cols-3 gap-2 items-end">
              <input type="date" value={w.date} onChange={e=>setW({...w, date:e.target.value})} />
              <input placeholder="BasicWage" type="number" value={w.basicWage} onChange={e=>setW({...w, basicWage:e.target.value})} />
              <input placeholder="Overtime" type="number" value={w.overtime} onChange={e=>setW({...w, overtime:e.target.value})} />
              <input placeholder="Commission" type="number" value={w.commission} onChange={e=>setW({...w, commission:e.target.value})} />
              <input placeholder="Allowance" type="number" value={w.allowance} onChange={e=>setW({...w, allowance:e.target.value})} />
              <input placeholder="Bonus" type="number" value={w.bonus} onChange={e=>setW({...w, bonus:e.target.value})} />
              <input placeholder="Net Wage" type="number" value={w.netWage} onChange={e=>setW({...w, netWage:e.target.value})} />
              <button className="btn btn-success" onClick={addWRow}>Add Wage</button>
            </div>

            <div className="card overflow-x-auto mt-2">
              <table className="table">
                <thead className="text-left text-gray-500">
                  <tr><th className="py-2">Date</th><th>Basic</th><th>OT</th><th>Comm</th><th>Allowance</th><th>Bonus</th><th>Net</th><th></th></tr>
                </thead>
                <tbody className="divide-y">
                  {(form.wages||[]).map(r => (
                    <tr key={r.id}>
                      <td className="py-2">{r.date}</td>
                      <td>{r.basicWage}</td>
                      <td>{r.overtime}</td>
                      <td>{r.commission}</td>
                      <td>{r.allowance}</td>
                      <td>{r.bonus}</td>
                      <td>{r.netWage}</td>
                      <td className="text-right"><button className="btn btn-outline-danger" onClick={()=>removeWRow(r.id)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>

          <fieldset>
            <legend>Staff History</legend>
            <div className="grid grid-cols-3 gap-2 items-end">
              <input type="date" value={h.date} onChange={e=>setH({...h, date:e.target.value})} />
              <input placeholder="Performance Evaluation" value={h.performanceEvaluation} onChange={e=>setH({...h, performanceEvaluation:e.target.value})} />
              <input type="date" placeholder="Next Eval" value={h.nextEvaluationDate} onChange={e=>setH({...h, nextEvaluationDate:e.target.value})} />
              <input className="col-span-3" placeholder="Notes" value={h.notes} onChange={e=>setH({...h, notes:e.target.value})} />
              <button className="btn btn-success" onClick={addHRow}>Add History</button>
            </div>

            <div className="card overflow-x-auto mt-2">
              <table className="table">
                <thead className="text-left text-gray-500">
                  <tr><th className="py-2">Date</th><th>Evaluation</th><th>Next</th><th>Notes</th><th></th></tr>
                </thead>
                <tbody className="divide-y">
                  {(form.history||[]).map(r => (
                    <tr key={r.id}>
                      <td className="py-2">{r.date}</td>
                      <td>{r.performanceEvaluation}</td>
                      <td>{r.nextEvaluationDate}</td>
                      <td className="max-w-[220px] truncate" title={r.notes}>{r.notes}</td>
                      <td className="text-right"><button className="btn btn-outline-danger" onClick={()=>removeHRow(r.id)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>

          <fieldset>
            <legend>Procedures (Appointments/Work Log)</legend>
            <div className="grid grid-cols-3 gap-2 items-end">
              <input type="date" value={p.date} onChange={e=>setP({...p, date:e.target.value})} />
              <input type="time" value={p.time} onChange={e=>setP({...p, time:e.target.value})} />
              <input placeholder="Patient Name" value={p.patientName} onChange={e=>setP({...p, patientName:e.target.value})} />
              <input placeholder="Mobile Phone" value={p.mobilePhone} onChange={e=>setP({...p, mobilePhone:e.target.value})} />
              <input placeholder="Procedure Name" value={p.procedureName} onChange={e=>setP({...p, procedureName:e.target.value})} />
              <input className="col-span-3" placeholder="Notes" value={p.notes} onChange={e=>setP({...p, notes:e.target.value})} />
              <button className="btn btn-success" onClick={addPRow}>Add Procedure</button>
            </div>

            <div className="card overflow-x-auto mt-2">
              <table className="table">
                <thead className="text-left text-gray-500">
                  <tr><th className="py-2">Date</th><th>Time</th><th>Patient</th><th>Mobile</th><th>Procedure</th><th>Notes</th><th></th></tr>
                </thead>
                <tbody className="divide-y">
                  {(form.procedures||[]).map(r => (
                    <tr key={r.id}>
                      <td className="py-2">{r.date}</td>
                      <td>{r.time}</td>
                      <td>{r.patientName}</td>
                      <td>{r.mobilePhone}</td>
                      <td>{r.procedureName}</td>
                      <td className="max-w-[220px] truncate" title={r.notes}>{r.notes}</td>
                      <td className="text-right"><button className="btn btn-outline-danger" onClick={()=>removePRow(r.id)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
        </div>
      </div>
    </section>
  )
}
