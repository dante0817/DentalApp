// src/components/patients/MedicalSummary.jsx
import React from 'react';

const KV = ({ label, value }) => (
  <div className="grid grid-cols-3 gap-2 text-sm">
    <div className="text-gray-500">{label}</div>
    <div className="col-span-2">{value || '—'}</div>
  </div>
);

const Pill = ({ children }) => (
  <span className="inline-flex items-center px-2 py-1 rounded-full text-xs border bg-emerald-50 border-emerald-200 mr-2 mb-2">
    {children}
  </span>
);

export default function MedicalSummary({ patient, onEdit }) {
  const med = patient?.medical || {};
  const general = med.general || {};
  const cond = med.conditions || {};
  const allergies = med.allergies || {};
  const lifestyle = med.lifestyle || {};
  const meds = med.medications || [];
  const tb = med.tbScreening || {};
  const dental = med.dental || {};

  // Show only “true” conditions
  const positiveConditions = Object.entries(cond)
    .filter(([k, v]) => typeof v === 'boolean' && v)
    .map(([k]) => k);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Medical Information</h3>
        <button onClick={onEdit} className="btn bg-brand text-white rounded-xl px-3 py-2">
          Edit
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <h4 className="font-semibold mb-3">General Health</h4>
          <div className="space-y-2">
            <KV label="Good health" value={general.goodHealth ? 'Yes' : general.goodHealth === false ? 'No' : '—'} />
            <KV label="Changed past year" value={general.changedHealthPastYear ? 'Yes' : general.changedHealthPastYear === false ? 'No' : '—'} />
            <KV label="Last physical exam" value={general.lastPhysicalExam} />
            <KV label="Hospitalizations (5y)" value={general.hospitalizations5y || '—'} />
            <KV label="Physician" value={[
              general.physician?.name,
              general.physician?.address,
              general.physician?.phone && `☎ ${general.physician.phone}`,
              general.physician?.reasonForCare && `(${general.physician.reasonForCare})`,
            ].filter(Boolean).join(' · ')} />
          </div>
        </div>

        <div className="card">
          <h4 className="font-semibold mb-3">Conditions</h4>
          {positiveConditions.length === 0 ? (
            <div className="text-sm text-gray-500">No flagged conditions.</div>
          ) : (
            <div className="flex flex-wrap">
              {positiveConditions.map((c) => <Pill key={c}>{c}</Pill>)}
            </div>
          )}
        </div>

        <div className="card">
          <h4 className="font-semibold mb-3">Allergies</h4>
          <div className="space-y-2">
            <KV label="Local anesthetics" value={allergies.localAnesthetics ? 'Yes' : 'No'} />
            <KV label="Barbiturates" value={allergies.barbiturates ? 'Yes' : 'No'} />
            <KV label="Other" value={allergies.other?.has ? allergies.other.reaction || 'Yes' : 'No'} />
          </div>
        </div>

        <div className="card">
          <h4 className="font-semibold mb-3">Lifestyle</h4>
          <div className="space-y-2">
            <KV label="Tobacco use" value={lifestyle.tobaccoUse ? 'Yes' : 'No'} />
            <KV label="Alcohol" value={
              lifestyle.alcohol?.type
                ? `${lifestyle.alcohol.type} · ${lifestyle.alcohol.frequency || ''} ${lifestyle.alcohol.drinksPer ? `· ${lifestyle.alcohol.drinksPer}/day` : ''}`
                : '—'
            }/>
            <KV label="Controlled substances" value={lifestyle.controlledSubstances ? 'Yes' : 'No'} />
            <KV label="Pregnant / Nursing" value={[
              lifestyle.pregnant ? 'Pregnant' : null,
              lifestyle.nursing ? 'Nursing' : null,
              lifestyle.pregnancyTrimester ? `Trimester ${lifestyle.pregnancyTrimester}` : null,
            ].filter(Boolean).join(' · ') || '—'} />
          </div>
        </div>

        <div className="card">
          <h4 className="font-semibold mb-3">Medications</h4>
          {meds.length === 0 ? (
            <div className="text-sm text-gray-500">No current medications listed.</div>
          ) : (
            <ul className="list-disc pl-5 text-sm space-y-1">
              {meds.map(m => (
                <li key={m.id}>
                  <span className="font-medium">{m.name}</span>
                  {['dosage','purpose','timing'].map(k => m[k] ? ` · ${m[k]}` : '').join('')}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h4 className="font-semibold mb-3">Dental & TB</h4>
          <div className="space-y-2">
            <KV label="Reason for consult" value={dental.reasonForConsult} />
            <KV label="Prev. dentist" value={dental.previousDentist} />
            <KV label="Last dental visit" value={dental.lastDentalVisit} />
            <KV label="Active TB" value={tb.activeTB ? 'Yes' : 'No'} />
            <KV label="Cough ≥3w / with blood" value={[
              tb.cough3w ? '≥3w' : null,
              tb.coughWithBlood ? 'With blood' : null,
            ].filter(Boolean).join(' · ') || '—'} />
            <KV label="Exposure" value={tb.exposure ? 'Yes' : 'No'} />
          </div>
        </div>
      </div>
    </div>
  );
}
