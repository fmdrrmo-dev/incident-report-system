import { useEffect, useMemo, useRef, useState } from 'react'
import { Building2, ClipboardList, Map, Plus, Search, Pencil, Trash2, X, Save, Tags } from 'lucide-react'
import './InventoryTab.css'
import { supabase } from './supabaseClient'

const inventorySections = [
  { id: 'hospitals', label: 'Hospitals', icon: Building2, accent: '#0284c7', accentSoft: '#e0f2fe', description: 'Manage facilities available in patient records.' },
  { id: 'injuries', label: 'Injuries & complaints', icon: ClipboardList, accent: '#e11d48', accentSoft: '#ffe4e6', description: 'Maintain the standard injury and complaint list.' },
  { id: 'incidentTypes', label: 'Incident classifications', icon: Tags, accent: '#2563eb', accentSoft: '#dbeafe', description: 'Manage incident categories and their classifications.' },
  { id: 'barangays', label: 'Barangays & others', icon: Map, accent: '#0d9488', accentSoft: '#ccfbf1', description: 'Manage barangays and other local reference data.' },
]

const fieldDefinitions = {
  hospitals: [
    { name: 'name', label: 'Hospital name', required: true },
    { name: 'address', label: 'Address' },
    { name: 'phone', label: 'Contact number', type: 'tel' },
  ],
  injuries: [
    { name: 'name', label: 'Injury or complaint', required: true },
    { name: 'description', label: 'Notes' },
  ],
  incidentTypes: [
    { name: 'name', label: 'Incident category', required: true },
    { name: 'color', label: 'Map / category color', type: 'color', required: true },
    { name: 'description', label: 'Short description' },
    { name: 'classifications', label: 'Classifications (one per line)', type: 'textarea', required: true },
  ],
  barangays: [
    { name: 'name', label: 'Barangay / reference name', required: true },
    { name: 'municipality', label: 'Municipality / notes' },
  ],
}

const emptyDraft = (section) => Object.fromEntries(fieldDefinitions[section].map(({ name, type }) => [name, type === 'color' ? '#64748b' : '']))
const normalizeValue = (field, value) => field === 'classifications'
  ? [...new Set(value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean))]
  : value.trim()

const normalizeClassifications = (value) => {
  if (Array.isArray(value)) return value.map(String).filter(Boolean)
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean)
    } catch {
      return value.split(',').map((item) => item.trim()).filter(Boolean)
    }
  }
  return []
}

async function syncInventorySectionUpsert(section, record) {
  if (!supabase || !record?.id) return
  if (section === 'hospitals') {
    const { error } = await supabase.from('hospitals').upsert({
      id: record.id,
      name: record.name || '',
      address: record.address || '',
      contact_number: record.phone || '',
    })
    if (error) throw error
  } else if (section === 'injuries') {
    const payload = { id: record.id, name: record.name || '' }
    if (record.description) payload.description = record.description
    const { error } = await supabase.from('injuries_complaints').upsert(payload)
    if (error) throw error
  } else if (section === 'incidentTypes') {
    const { error } = await supabase.from('incident_classifications').upsert({
      id: record.id,
      name: record.name || '',
      color: record.color || '#64748b',
      description: record.description || '',
      classifications: Array.isArray(record.classifications) ? record.classifications : [],
    })
    if (error) throw error
  }
}

async function syncInventorySectionDelete(section, id) {
  if (!supabase || !id) return
  const tableMap = {
    hospitals: 'hospitals',
    injuries: 'injuries_complaints',
    incidentTypes: 'incident_classifications',
  }
  const table = tableMap[section]
  if (!table) return
  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) throw error
}

export default function InventoryTab({ inventory, onInventoryChange }) {
  const [activeSection, setActiveSection] = useState('hospitals')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [syncStatus, setSyncStatus] = useState('Browser storage')
  const latestInventoryRef = useRef(inventory)
  latestInventoryRef.current = inventory

  const section = inventorySections.find((item) => item.id === activeSection)
  const entries = inventory[activeSection] || []
  const visibleEntries = useMemo(() => (inventory[activeSection] || []).filter((entry) => JSON.stringify(entry).toLowerCase().includes(search.toLowerCase())), [inventory, activeSection, search])
  const fields = fieldDefinitions[activeSection]

  useEffect(() => {
    let active = true
    if (!supabase) return () => { active = false }

    Promise.all([
      supabase.from('hospitals').select('*').order('name', { ascending: true }),
      supabase.from('injuries_complaints').select('*').order('name', { ascending: true }),
      supabase.from('incident_classifications').select('*').order('name', { ascending: true }),
    ])
      .then(([hospitalsRes, injuriesRes, classificationsRes]) => {
        if (!active) return
        if (hospitalsRes.error) console.warn('Supabase hospitals fetch failed:', hospitalsRes.error)
        if (injuriesRes.error) console.warn('Supabase injuries_complaints fetch failed:', injuriesRes.error)
        if (classificationsRes.error) console.warn('Supabase incident_classifications fetch failed:', classificationsRes.error)

        const currentInventory = latestInventoryRef.current
        const nextInventory = { ...currentInventory }
        let syncedAny = false

        if (!hospitalsRes.error && (hospitalsRes.data?.length || 0) > 0) {
          nextInventory.hospitals = hospitalsRes.data.map((row) => ({
            id: row.id,
            name: row.name || '',
            address: row.address || '',
            phone: row.contact_number ?? row.phone ?? '',
          }))
          syncedAny = true
        }

        if (!injuriesRes.error && (injuriesRes.data?.length || 0) > 0) {
          nextInventory.injuries = injuriesRes.data.map((row) => ({
            id: row.id,
            name: row.name || '',
            description: row.description ?? row.category ?? '',
          }))
          syncedAny = true
        }

        if (!classificationsRes.error && (classificationsRes.data?.length || 0) > 0) {
          nextInventory.incidentTypes = classificationsRes.data.map((row) => ({
            id: row.id,
            name: row.name || '',
            color: row.color || '#64748b',
            description: row.description || '',
            classifications: normalizeClassifications(row.classifications),
          }))
          syncedAny = true
        }

        if (syncedAny) {
          onInventoryChange(nextInventory)
          setSyncStatus('Supabase synced')
        } else if (!hospitalsRes.error && !injuriesRes.error && !classificationsRes.error) {
          setSyncStatus('Supabase connected')
        } else {
          setSyncStatus('Browser storage')
        }
      })
      .catch(() => {
        if (active) setSyncStatus('Browser storage')
      })

    return () => { active = false }
  }, [onInventoryChange])

  const beginAdd = () => {
    setEditingId(null)
    setDraft(emptyDraft(activeSection))
    setFormError('')
  }

  const beginEdit = (entry) => {
    setEditingId(entry.id)
    setDraft({ ...emptyDraft(activeSection), ...entry, classifications: (entry.classifications || []).join('\n') })
    setFormError('')
  }

  const cancelEdit = () => {
    setDraft(null)
    setEditingId(null)
    setFormError('')
  }

  const saveEntry = async (event) => {
    event.preventDefault()
    const requiredFields = fields.filter((field) => field.required)
    if (requiredFields.some(({ name }) => !String(draft[name] || '').trim())) {
      setFormError('Complete all required fields before saving.')
      return
    }

    const value = Object.fromEntries(fields.map(({ name }) => [name, normalizeValue(name, String(draft[name] || ''))]))
    if (activeSection === 'incidentTypes' && value.classifications.length === 0) {
      setFormError('Add at least one classification for this incident category.')
      return
    }

    const record = editingId
      ? { ...entries.find((entry) => entry.id === editingId), ...value, id: editingId }
      : { id: globalThis.crypto?.randomUUID?.() || `inventory-${Date.now()}`, ...value }

    const nextEntries = editingId
      ? entries.map((entry) => entry.id === editingId ? record : entry)
      : [...entries, record]
    onInventoryChange({ ...inventory, [activeSection]: nextEntries })
    cancelEdit()

    try {
      await syncInventorySectionUpsert(activeSection, record)
      setSyncStatus('Supabase synced')
    } catch (error) {
      console.warn('Supabase inventory upsert failed, kept locally:', error)
      setSyncStatus('Browser storage')
    }
  }

  const removeEntry = async (entry) => {
    const label = entry.name || 'this item'
    if (!window.confirm(`Remove ${label} from ${section.label}?`)) return
    onInventoryChange({ ...inventory, [activeSection]: entries.filter((item) => item.id !== entry.id) })
    if (editingId === entry.id) cancelEdit()

    try {
      await syncInventorySectionDelete(activeSection, entry.id)
      setSyncStatus('Supabase synced')
    } catch (error) {
      console.warn('Supabase inventory delete failed, removed locally:', error)
      setSyncStatus('Browser storage')
    }
  }

  const renderEntryDetails = (entry) => {
    if (activeSection === 'hospitals') return <><span>{entry.address || 'Address not set'}</span><small>{entry.phone || 'No contact number'}</small></>
    if (activeSection === 'incidentTypes') return <><span className="inventory-color-name"><i style={{ background: entry.color }} />{entry.color}</span><small>{(entry.classifications || []).length} classifications · {(entry.classifications || []).slice(0, 3).join(', ')}{(entry.classifications || []).length > 3 ? '…' : ''}</small></>
    if (activeSection === 'injuries') return <><span>{entry.description || 'Standard injury / complaint'}</span></>
    return <><span>{entry.municipality || 'Local reference'}</span></>
  }

  return (
    <section className="inventory-page" aria-label="Inventory management">
      <div className="inventory-intro">
        <div><h2>Reference data</h2><p>Manage the lists used by incident reports. Changes are saved in this browser.</p></div>
        <span className="inventory-storage-badge"><i /> {syncStatus}</span>
      </div>

      <div className="inventory-summary-grid">
        {inventorySections.map(({ id, label, icon: Icon, accent, accentSoft }) => (
          <article
            className={`inventory-summary-card ${activeSection === id ? 'selected' : ''}`}
            style={{ '--tab-accent': accent, '--tab-soft': accentSoft }}
            key={id}
            onClick={() => { setActiveSection(id); setDraft(null); setEditingId(null); setSearch('') }}
          >
            <span className="inventory-summary-icon"><Icon size={18} /></span>
            <div><small>{label}</small><strong>{(inventory[id] || []).length}</strong></div>
          </article>
        ))}
      </div>

      <section className="panel inventory-panel" style={{ '--active-accent': section.accent, '--active-soft': section.accentSoft }}>
        <div className="inventory-panel-heading">
          <div><h2>Inventory lists</h2><p>{section.description}</p></div>
          <button type="button" className="primary-button inventory-add-button" onClick={beginAdd}><Plus size={16} /> Add {activeSection === 'incidentTypes' ? 'category' : activeSection === 'injuries' ? 'injury' : activeSection === 'barangays' ? 'reference' : 'hospital'}</button>
        </div>
        <div className="inventory-toolbar">
          <div className="inventory-tabs" role="tablist" aria-label="Inventory type">
            {inventorySections.map(({ id, label, icon: Icon, accent, accentSoft }) => (
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === id}
                className={activeSection === id ? 'active' : ''}
                style={{ '--tab-accent': accent, '--tab-soft': accentSoft }}
                key={id}
                onClick={() => { setActiveSection(id); setDraft(null); setEditingId(null); setSearch('') }}
              >
                <Icon size={15} /><span>{label}</span><b>{(inventory[id] || []).length}</b>
              </button>
            ))}
          </div>
          <label className="inventory-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${section.label.toLowerCase()}…`} aria-label={`Search ${section.label}`} /></label>
        </div>

        {draft && (
          <form className="inventory-editor" onSubmit={saveEntry}>
            <div className="inventory-editor-heading"><div><strong>{editingId ? 'Edit entry' : 'Add entry'}</strong><small>Required fields are marked with an asterisk.</small></div><button type="button" className="inventory-close" aria-label="Close editor" onClick={cancelEdit}><X size={17} /></button></div>
            <div className="inventory-fields">
              {fields.map((field) => (
                <label key={field.name} className={field.type === 'textarea' ? 'wide' : ''}>
                  <span>{field.label}{field.required && <b> *</b>}</span>
                  {field.type === 'textarea' ? <textarea rows="4" value={draft[field.name] || ''} onChange={(event) => setDraft({ ...draft, [field.name]: event.target.value })} placeholder="One classification per line" /> : <input type={field.type || 'text'} required={field.required} value={draft[field.name] || ''} onChange={(event) => setDraft({ ...draft, [field.name]: event.target.value })} />}
                </label>
              ))}
            </div>
            {formError && <p className="inventory-form-error" role="alert">{formError}</p>}
            <div className="inventory-editor-actions"><button type="button" className="secondary-button" onClick={cancelEdit}>Cancel</button><button type="submit" className="primary-button"><Save size={15} /> Save entry</button></div>
          </form>
        )}

        <div className="inventory-list" role="tabpanel" key={activeSection}>
          <div className="inventory-list-heading"><strong>{section.label}</strong><span>{visibleEntries.length} item{visibleEntries.length === 1 ? '' : 's'}</span></div>
          {visibleEntries.length ? visibleEntries.map((entry, idx) => (
            <article className="inventory-row" style={{ '--row-delay': `${Math.min(idx, 8) * 28}ms` }} key={entry.id}>
              <div className="inventory-entry-main">
                {activeSection === 'incidentTypes' && <span className="inventory-category-dot" style={{ background: entry.color }} />}
                <div><strong>{entry.name}</strong><div className="inventory-entry-details">{renderEntryDetails(entry)}</div></div>
              </div>
              <div className="inventory-row-actions"><button type="button" aria-label={`Edit ${entry.name}`} title="Edit" onClick={() => beginEdit(entry)}><Pencil size={15} /></button><button type="button" className="remove" aria-label={`Remove ${entry.name}`} title={activeSection === 'incidentTypes' && entries.length === 1 ? 'At least one incident category is required' : 'Remove'} disabled={activeSection === 'incidentTypes' && entries.length === 1} onClick={() => removeEntry(entry)}><Trash2 size={15} /></button></div>
            </article>
          )) : <div className="inventory-empty"><section><Search size={20} /><strong>{entries.length ? 'No matching entries' : 'No entries yet'}</strong><span>{entries.length ? 'Try another search.' : 'Add an entry to make it available in incident reports.'}</span></section></div>}
        </div>
      </section>
    </section>
  )
}
