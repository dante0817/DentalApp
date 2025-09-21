// src/components/patients/MedicalIntakeForm.jsx
import React, { useState } from 'react';
import { patchPatient } from '../../services/api';

const CONDITIONS = [
  'cardiovascularDisease','congestiveHeartFailure','angina','heartAttack','heartMurmur',
  'highBP','lowBP','arteriosclerosis','mitralValveProlapse','rheumaticHeartDisease',
  'stroke','epilepsy','fainting','seizures','neurologicalDisorders',
  'thyroidProblems','diabetesType1','diabetesType2','excessiveUrination',
  'asthma','emphysema','bronchitis','persistentCough','tbExposure',
  'gastroDisease','reflux','ulcers','anemia','hemophilia','abnormalBleeding',
  'glaucoma','malnutrition','lupus','rheumatoidArthritis','osteoporosis',
  'sleepDisorders','snoring','headachesMigraines','cancer','chemoOrRadiation',
  'hepatitis','aidsHiv','std','nightSweats','recurrentInfections','dialysis',
  'coldSores'
];

// Group related conditions for a compact, aligned UI
const CONDITION_GROUPS = {
  Cardiovascular: [
    'cardiovascularDisease','congestiveHeartFailure','angina','heartAttack','heartMurmur',
    'highBP','lowBP','arteriosclerosis','mitralValveProlapse','rheumaticHeartDisease','stroke'
  ],
  Neurologic: ['epilepsy','fainting','seizures','neurologicalDisorders'],
  Endocrine_Metabolic: ['thyroidProblems','diabetesType1','diabetesType2','excessiveUrination','malnutrition'],
  Respiratory_TB: ['asthma','emphysema','bronchitis','persistentCough','tbExposure'],
  GI: ['gastroDisease','reflux','ulcers'],
  Hematology: ['anemia','hemophilia','abnormalBleeding'],
  Eye: ['glaucoma'],
  Immune_Rheum: ['lupus','rheumatoidArthritis'],
  Musculoskeletal: ['osteoporosis'],
  Sleep: ['sleepDisorders','snoring','headachesMigraines'],
  Oncology: ['cancer','chemoOrRadiation'],
  Infectious: ['hepatitis','aidsHiv','std','nightSweats','recurrentInfections','coldSores'],
  Renal: ['dialysis'],
};

// Human-readable labels
const prettyLabel = (key) => {
  if (key === 'highBP') return 'High BP';
  if (key === 'lowBP') return 'Low BP';
  if (key === 'tbExposure') return 'TB Exposure';
  if (key === 'chemoOrRadiation') return 'Chemo / Radiation';
  if (key === 'headachesMigraines') return 'Headaches / Migraines';
  if (key === 'aidsHiv') return 'AIDS / HIV';
  if (key === 'gastroDisease') return 'Gastro Disease';
  // default prettifier
  return key.replace(/([A-Z])/g, ' $1').replace(/Type(\d)/, 'Type $1')
    .replace(/^./, s => s.toUpperCase());
};

const Stepper = ({ step, setStep }) => (
  <div className="flex gap-2 mb-4">
    {['General','Conditions','Allergies & Lifestyle','Medications','Dental/TB'].map((s, i) => (
      <button
        key={s}
        type="button"
        onClick={() => setStep(i)}
        className={`px-3 py-1 rounded-full text-sm border ${step===i ? 'bg-brand text-white border-brand' : 'bg-white'}`}
      >
        {i+1}. {s}
      </button>
    ))}
  </div>
);

export default function MedicalIntakeForm({ patient, onClose, onSaved }) {
  const seed = patient?.medical || {};
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    general: {
      goodHealth: seed.general?.goodHealth ?? null,
      changedHealthPastYear: seed.general?.changedHealthPastYear ?? null,
      lastPhysicalExam: seed.general?.lastPhysicalExam || '',
      hospitalizations5y: seed.general?.hospitalizations5y || '',
      physician: {
        name: seed.general?.physician?.name || '',
        address: seed.general?.physician?.address || '',
        phone: seed.general?.physician?.phone || '',
        reasonForCare: seed.general?.physician?.reasonForCare || ''
      }
    },
    conditions: { ...CONDITIONS.reduce((acc, k) => ({...acc, [k]: !!seed.conditions?.[k]}), {}), otherNotes: seed.conditions?.otherNotes || '' },
    allergies: {
      localAnesthetics: !!seed.allergies?.localAnesthetics,
      barbiturates: !!seed.allergies?.barbiturates,
      other: { has: !!seed.allergies?.other?.has, reaction: seed.allergies?.other?.reaction || '' }
    },
    lifestyle: {
      tobaccoUse: !!seed.lifestyle?.tobaccoUse,
      alcohol: {
        type: seed.lifestyle?.alcohol?.type || '',
        frequency: seed.lifestyle?.alcohol?.frequency || '',
        drinksPer: seed.lifestyle?.alcohol?.drinksPer || ''
      },
      controlledSubstances: !!seed.lifestyle?.controlledSubstances,
      birthControlOrHormones: !!seed.lifestyle?.birthControlOrHormones,
      nursing: !!seed.lifestyle?.nursing,
      pregnant: !!seed.lifestyle?.pregnant,
      pregnancyTrimester: seed.lifestyle?.pregnancyTrimester || ''
    },
    medications: (seed.medications || []).map(m => ({ id: m.id, name: m.name||'', dosage: m.dosage||'', purpose: m.purpose||'', timing: m.timing||'' })),
    tbScreening: {
      activeTB: !!seed.tbScreening?.activeTB,
      cough3w: !!seed.tbScreening?.cough3w,
      coughWithBlood: !!seed.tbScreening?.coughWithBlood,
      exposure: !!seed.tbScreening?.exposure
    },
    dental: {
      reasonForConsult: seed.dental?.reasonForConsult || '',
      previousDentist: seed.dental?.previousDentist || '',
      lastDentalVisit: seed.dental?.lastDentalVisit || ''
    }
  });

  const set = (path, value) => {
    setForm(prev => {
      const copy = structuredClone(prev);
      const parts = path.split('.');
      let ref = copy;
      for (let i = 0; i < parts.length - 1; i++) ref = ref[parts[i]];
      ref[parts[parts.length - 1]] = value;
      return copy;
    });
  };

  // robust id generator with crypto fallback
  const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  const addMed = () =>
    setForm(prev => ({...prev, medications: [...prev.medications, { id: newId(), name:'', dosage:'', purpose:'', timing:'' }]}));

  const rmMed = (id) => setForm(prev => ({...prev, medications: prev.medications.filter(m => m.id !== id)}));

  const submit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await patchPatient(patient.id, { medical: form });
      onSaved && onSaved();
      onClose && onClose();
    } catch (err) {
      console.error(err);
      alert('Failed to save medical info.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-xl w-[min(1200px,96vw)] max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="text-lg font-semibold">Medical Intake — {patient?.info?.firstName} {patient?.info?.lastName}</h3>
          <button className="text-gray-500 hover:text-black" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={submit} className="p-4 overflow-y-auto">
          <Stepper step={step} setStep={setStep} />

          {/* STEP 1: GENERAL */}
          {step===0 && (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="card">
                <div className="space-y-3">
                  <label className="flex items-center gap-3">
                    <span className="w-48 text-sm text-gray-600">In good health?</span>
                    <select className="input" value={form.general.goodHealth ?? ''} onChange={e=>set('general.goodHealth', e.target.value===''?null:e.target.value==='true')}>
                      <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-3">
                    <span className="w-48 text-sm text-gray-600">Changed in past year?</span>
                    <select className="input" value={form.general.changedHealthPastYear ?? ''} onChange={e=>set('general.changedHealthPastYear', e.target.value===''?null:e.target.value==='true')}>
                      <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-3">
                    <span className="w-48 text-sm text-gray-600">Last physical exam</span>
                    <input className="input" type="date" value={form.general.lastPhysicalExam} onChange={e=>set('general.lastPhysicalExam', e.target.value)} />
                  </label>
                  <label className="block">
                    <span className="text-sm text-gray-600">Hospitalizations (5y)</span>
                    <textarea className="input mt-1" value={form.general.hospitalizations5y} onChange={e=>set('general.hospitalizations5y', e.target.value)} />
                  </label>
                </div>
              </div>
              <div className="card">
                <h4 className="font-semibold mb-2">Physician</h4>
                <div className="grid gap-2">
                  <input className="input" placeholder="Name" value={form.general.physician.name} onChange={e=>set('general.physician.name', e.target.value)} />
                  <input className="input" placeholder="Address" value={form.general.physician.address} onChange={e=>set('general.physician.address', e.target.value)} />
                  <input className="input" placeholder="Phone" value={form.general.physician.phone} onChange={e=>set('general.physician.phone', e.target.value)} />
                  <input className="input" placeholder="Reason for care" value={form.general.physician.reasonForCare} onChange={e=>set('general.physician.reasonForCare', e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: CONDITIONS */}
          {step===1 && (
            <div className="card">
              <h4 className="font-semibold mb-3">Conditions</h4>

<div className="grid md:grid-cols-2 xl:grid-cols-4 gap-2 max-h-[60vh] overflow-y-auto pr-2">
  {Object.entries(CONDITION_GROUPS).map(([group, keys]) => (
    <div key={group} className="space-y-1">
      <div className="text-xs uppercase tracking-wide text-gray-500">{group.replace('_',' / ')}</div>
      <div className="space-y-1">
        {keys.map(k => (
          <label
            key={k}
            className="grid grid-cols-[18px,1fr] items-center gap-2 leading-tight text-sm"
          >
            <input
              type="checkbox"
              checked={!!form.conditions[k]}
              onChange={e=>set(`conditions.${k}`, e.target.checked)}
              className="h-4 w-4"
            />
            <span>{prettyLabel(k)}</span>
          </label>
        ))}
      </div>
    </div>
  ))}
</div>

              <div className="mt-3">
                <textarea
                  className="input w-full"
                  placeholder="Other notes"
                  value={form.conditions.otherNotes}
                  onChange={e=>set('conditions.otherNotes', e.target.value)}
                />
              </div>
            </div>
          )}

{/* STEP 3: ALLERGIES & LIFESTYLE */}
{step===2 && (
  <div className="grid md:grid-cols-2 gap-4">
    {/* Allergies */}
    <div className="card">
      <h4 className="font-semibold mb-2">Allergies</h4>
      <div className="grid gap-2">
        <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={form.allergies.localAnesthetics}
            onChange={e=>set('allergies.localAnesthetics', e.target.checked)}
          />
          <span>Local anesthetics</span>
        </label>

        <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={form.allergies.barbiturates}
            onChange={e=>set('allergies.barbiturates', e.target.checked)}
          />
          <span>Barbiturates</span>
        </label>

        <div className="mt-2 grid gap-2">
          <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={form.allergies.other.has}
              onChange={e=>set('allergies.other.has', e.target.checked)}
            />
            <span>Other allergy</span>
          </label>
          <input
            className="input"
            placeholder="Reaction / details"
            value={form.allergies.other.reaction}
            onChange={e=>set('allergies.other.reaction', e.target.value)}
            disabled={!form.allergies.other.has}
          />
        </div>
      </div>
    </div>

    {/* Lifestyle */}
    <div className="card">
      <h4 className="font-semibold mb-2">Lifestyle</h4>

      <div className="grid md:grid-cols-2 gap-3">
        {/* Left column: toggles */}
        <div className="space-y-2">
          <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={form.lifestyle.tobaccoUse}
              onChange={e=>set('lifestyle.tobaccoUse', e.target.checked)}
            />
            <span>Tobacco use</span>
          </label>

          <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={form.lifestyle.controlledSubstances}
              onChange={e=>set('lifestyle.controlledSubstances', e.target.checked)}
            />
            <span>Controlled substances</span>
          </label>

          <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={form.lifestyle.birthControlOrHormones}
              onChange={e=>set('lifestyle.birthControlOrHormones', e.target.checked)}
            />
            <span>Birth control / hormones</span>
          </label>
        </div>

        {/* Right column: alcohol + pregnancy */}
        <div className="grid gap-2">
          <div className="text-xs uppercase tracking-wide text-gray-500">Alcohol</div>
          <div className="grid grid-cols-3 gap-2">
            <input
              className="input"
              placeholder="Type"
              value={form.lifestyle.alcohol.type}
              onChange={e=>set('lifestyle.alcohol.type', e.target.value)}
            />
            <input
              className="input"
              placeholder="Frequency"
              value={form.lifestyle.alcohol.frequency}
              onChange={e=>set('lifestyle.alcohol.frequency', e.target.value)}
            />
            <input
              className="input"
              placeholder="Drinks/day"
              value={form.lifestyle.alcohol.drinksPer}
              onChange={e=>set('lifestyle.alcohol.drinksPer', e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2">
            <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={form.lifestyle.pregnant}
                onChange={e=>set('lifestyle.pregnant', e.target.checked)}
              />
              <span>Pregnant</span>
            </label>
            <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={form.lifestyle.nursing}
                onChange={e=>set('lifestyle.nursing', e.target.checked)}
              />
              <span>Nursing</span>
            </label>
            <input
              className="input col-span-2"
              placeholder="Trimester (if pregnant)"
              value={form.lifestyle.pregnancyTrimester}
              onChange={e=>set('lifestyle.pregnancyTrimester', e.target.value)}
              disabled={!form.lifestyle.pregnant}
            />
          </div>
        </div>
      </div>
    </div>
  </div>
)}

          {/* STEP 4: MEDICATIONS */}
          {step===3 && (
            <div className="card">
              <div className="flex justify-between items-center mb-2">
                <h4 className="font-semibold">Medications</h4>
                <button type="button" className="btn rounded-xl px-3 py-1 border" onClick={addMed}>+ Add</button>
              </div>
              <div className="space-y-3">
                {form.medications.map(m => (
                  <div key={m.id} className="grid md:grid-cols-4 gap-2">
                    <input className="input" placeholder="Name" value={m.name} onChange={e=>setForm(prev=>({...prev, medications: prev.medications.map(x => x.id===m.id ? {...x, name: e.target.value} : x)}))} />
                    <input className="input" placeholder="Dosage" value={m.dosage} onChange={e=>setForm(prev=>({...prev, medications: prev.medications.map(x => x.id===m.id ? {...x, dosage: e.target.value} : x)}))} />
                    <input className="input" placeholder="Purpose" value={m.purpose} onChange={e=>setForm(prev=>({...prev, medications: prev.medications.map(x => x.id===m.id ? {...x, purpose: e.target.value} : x)}))} />
                    <div className="flex gap-2">
                      <input className="input flex-1" placeholder="Timing" value={m.timing} onChange={e=>setForm(prev=>({...prev, medications: prev.medications.map(x => x.id===m.id ? {...x, timing: e.target.value} : x)}))} />
                      <button type="button" className="btn border rounded-xl px-3" onClick={()=>rmMed(m.id)}>🗑</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

{/* STEP 5: DENTAL / TB */}
{step===4 && (
  <div className="grid md:grid-cols-2 gap-4">
    {/* Dental */}
    <div className="card">
      <h4 className="font-semibold mb-2">Dental</h4>
      <div className="grid gap-2">
        <input
          className="input"
          placeholder="Reason for consult"
          value={form.dental.reasonForConsult}
          onChange={e=>set('dental.reasonForConsult', e.target.value)}
        />
        <input
          className="input"
          placeholder="Previous dentist"
          value={form.dental.previousDentist}
          onChange={e=>set('dental.previousDentist', e.target.value)}
        />
        <label className="grid gap-1">
          <span className="text-sm text-gray-600">Last dental visit</span>
          <input
            className="input"
            type="date"
            value={form.dental.lastDentalVisit}
            onChange={e=>set('dental.lastDentalVisit', e.target.value)}
          />
        </label>
      </div>
    </div>

    {/* TB Screening */}
    <div className="card">
      <h4 className="font-semibold mb-2">TB Screening</h4>
      <div className="grid gap-2">
        <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={form.tbScreening.activeTB}
            onChange={e=>set('tbScreening.activeTB', e.target.checked)}
          />
          <span>Active TB</span>
        </label>
        <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={form.tbScreening.cough3w}
            onChange={e=>set('tbScreening.cough3w', e.target.checked)}
          />
          <span>Cough ≥ 3 weeks</span>
        </label>
        <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={form.tbScreening.coughWithBlood}
            onChange={e=>set('tbScreening.coughWithBlood', e.target.checked)}
          />
          <span>Cough with blood</span>
        </label>
        <label className="grid grid-cols-[18px,1fr] items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={form.tbScreening.exposure}
            onChange={e=>set('tbScreening.exposure', e.target.checked)}
          />
          <span>Exposure</span>
        </label>
      </div>
    </div>
  </div>
)}

          <div className="mt-4 flex items-center justify-between">
            <div className="flex gap-2">
              <button type="button" className="btn border rounded-xl px-3 py-2" disabled={step===0} onClick={()=>setStep(s=>Math.max(0, s-1))}>Back</button>
              <button type="button" className="btn border rounded-xl px-3 py-2" disabled={step===4} onClick={()=>setStep(s=>Math.min(4, s+1))}>Next</button>
            </div>
            <button disabled={saving} className="btn bg-brand text-white rounded-xl px-4 py-2">
              {saving ? 'Saving…' : 'Save Medical Info'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
