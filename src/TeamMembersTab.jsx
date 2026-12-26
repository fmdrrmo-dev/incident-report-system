import { useEffect, useMemo, useState } from 'react'
import { Mail, Phone, Plus, Search, Pencil, Trash2, Users, X, Save, ShieldCheck, Clock3, UserRoundCheck, Crown } from 'lucide-react'
import './TeamMembersTab.css'
import { supabase } from './supabaseClient'

const STORAGE_KEY = 'incident-team-members'
const initialMembers = [
  { id: 'member-001', name: 'Maria Santos', role: 'Paramedic', phone: '', email: '', status: 'On Duty', certifications: 'Emergency medical care', accessLevel: 'Team Member' },
  { id: 'member-002', name: 'John Reyes', role: 'Firefighter', phone: '', email: '', status: 'Available', certifications: 'Fire suppression', accessLevel: 'Team Member' },
  { id: 'member-003', name: 'Ana Cruz', role: 'Rescue Swimmer', phone: '', email: '', status: 'On Duty', certifications: 'Water rescue', accessLevel: 'Team Member' },
  { id: 'member-004', name: 'Leo Garcia', role: 'Emergency Medical Technician', phone: '', email: '', status: 'Off Duty', certifications: 'First aid · Patient transport', accessLevel: 'System Admin' },
]

const emptyMember = { name: '', role: '', phone: '', email: '', status: 'Available', certifications: '', accessLevel: 'Team Member' }

const loadMembers = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (Array.isArray(stored)) {
      return stored.map((member) => ({ accessLevel: 'Team Member', ...member }))
    }
    return initialMembers
  } catch {
    return initialMembers
  }
}

const createId = () => globalThis.crypto?.randomUUID?.() || `member-${Date.now()}`

const mapRowToMember = (row) => ({
  id: row.id,
  name: row.full_name ?? row.name ?? '',
  role: row.role || '',
  phone: row.contact_number ?? row.phone ?? '',
  email: row.email || '',
  status: row.status || 'Available',
  certifications: Array.isArray(row.certifications)
    ? row.certifications.join(' · ')
    : (row.certifications || ''),
  accessLevel: typeof row.is_admin === 'boolean'
    ? (row.is_admin ? 'System Admin' : 'Team Member')
    : (row.access_level || row.accessLevel || 'Team Member'),
})

const mapMemberToRow = (member) => ({
  id: member.id,
  full_name: member.name || '',
  role: member.role || '',
  contact_number: member.phone || '',
  email: member.email || '',
  status: member.status || 'Available',
  is_admin: member.accessLevel === 'System Admin',
})

export default function TeamMembersTab() {
  const [members, setMembers] = useState(loadMembers)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [draft, setDraft] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [syncStatus, setSyncStatus] = useState('Saved in this browser')

  useEffect(() => {
    let active = true
    if (!supabase) return () => { active = false }

    supabase
      .from('team_members')
      .select('*')
      .order('full_name', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          console.warn('Supabase team_members fetch failed:', error)
          setSyncStatus('Saved in this browser')
          return
        }
        if (Array.isArray(data) && data.length) {
          const mapped = data.map(mapRowToMember)
          setMembers(mapped)
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(mapped))
          } catch {}
        }
        setSyncStatus('Supabase synced')
      })
      .catch(() => {
        if (active) setSyncStatus('Saved in this browser')
      })

    return () => { active = false }
  }, [])

  const persistMembers = (nextMembers) => {
    setMembers(nextMembers)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextMembers))
    } catch (error) {
      console.error('Unable to save team members locally', error)
    }
  }

  const syncMemberUpsert = async (member) => {
    if (!supabase || !member?.id) return
    try {
      const { error } = await supabase.from('team_members').upsert(mapMemberToRow(member))
      if (error) throw error
      setSyncStatus('Supabase synced')
    } catch (error) {
      console.warn('Supabase team_members upsert failed, kept locally:', error)
      setSyncStatus('Saved in this browser')
    }
  }

  const syncMemberDelete = async (id) => {
    if (!supabase || !id) return
    try {
      const { error } = await supabase.from('team_members').delete().eq('id', id)
      if (error) throw error
      setSyncStatus('Supabase synced')
    } catch (error) {
      console.warn('Supabase team_members delete failed, removed locally:', error)
      setSyncStatus('Saved in this browser')
    }
  }

  const visibleMembers = useMemo(() => members.filter((member) => {
    const matchesStatus = statusFilter === 'All' || member.status === statusFilter
    const query = search.trim().toLowerCase()
    const matchesSearch = !query || [member.name, member.role, member.phone, member.email, member.certifications].some((value) => String(value || '').toLowerCase().includes(query))
    return matchesStatus && matchesSearch
  }), [members, search, statusFilter])

  const onDutyCount = members.filter((member) => member.status === 'On Duty').length
  const availableCount = members.filter((member) => member.status === 'Available').length

  const beginAdd = () => {
    setEditingId(null)
    setDraft({ ...emptyMember })
    setFormError('')
  }

  const beginEdit = (member) => {
    setEditingId(member.id)
    setDraft({ ...emptyMember, ...member })
    setFormError('')
  }

  const closeEditor = () => {
    setDraft(null)
    setEditingId(null)
    setFormError('')
  }

  const saveMember = async (event) => {
    event.preventDefault()
    const name = draft.name.trim()
    const role = draft.role.trim()
    if (!name || !role) {
      setFormError('Enter the team member’s name and role before saving.')
      return
    }
    const updatedMember = { ...draft, name, role, phone: draft.phone.trim(), email: draft.email.trim(), certifications: draft.certifications.trim() }
    const record = editingId
      ? { ...members.find((member) => member.id === editingId), ...updatedMember, id: editingId }
      : { id: createId(), ...updatedMember }
    const nextMembers = editingId
      ? members.map((member) => member.id === editingId ? record : member)
      : [...members, record]
    persistMembers(nextMembers)
    closeEditor()
    await syncMemberUpsert(record)
  }

  const removeMember = async (member) => {
    if (!window.confirm(`Remove ${member.name} from Team Members?`)) return
    persistMembers(members.filter((item) => item.id !== member.id))
    if (editingId === member.id) closeEditor()
    await syncMemberDelete(member.id)
  }

  const updateMemberStatus = async (memberId, status) => {
    const target = members.find((member) => member.id === memberId)
    const nextMembers = members.map((member) => member.id === memberId ? { ...member, status } : member)
    persistMembers(nextMembers)
    if (target) await syncMemberUpsert({ ...target, status })
  }


  return (
    <section className="team-page" aria-label="Team member management">
      <div className="team-intro">
        <div><h2>Team Members</h2><p>Manage personnel profiles, contact details, qualifications, and duty status.</p></div>
        <span className="team-storage-badge"><i /> {syncStatus}</span>
      </div>

      <div className="team-summary-grid" aria-label="Team member summary">
        <article className="team-summary-card"><span className="team-summary-icon"><Users size={18} /></span><div><small>Total personnel</small><strong>{members.length}</strong></div></article>
        <article className="team-summary-card"><span className="team-summary-icon on-duty"><UserRoundCheck size={18} /></span><div><small>On duty</small><strong>{onDutyCount}</strong></div></article>
        <article className="team-summary-card"><span className="team-summary-icon available"><ShieldCheck size={18} /></span><div><small>Available</small><strong>{availableCount}</strong></div></article>
      </div>

      <section className="panel team-panel" aria-labelledby="team-roster-heading">
        <div className="team-panel-heading">
          <div><h2 id="team-roster-heading">Personnel directory</h2><p>Keep team records current for incident response coordination.</p></div>
          <button type="button" className="primary-button team-add-button" onClick={beginAdd}><Plus size={16} /> Add team member</button>
        </div>

        <div className="team-toolbar">
          <label className="team-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search people, roles, or skills…" aria-label="Search team members" /></label>
          <label className="team-status-filter"><span>Status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All</option><option>Available</option><option>On Duty</option><option>Off Duty</option></select></label>
        </div>

        {draft && (
          <form className="team-editor" onSubmit={saveMember}>
            <div className="team-editor-heading"><div><strong>{editingId ? 'Edit team member' : 'Add team member'}</strong><small>Required fields are marked with an asterisk.</small></div><button type="button" className="team-close-button" aria-label="Close editor" onClick={closeEditor}><X size={17} /></button></div>
            <div className="team-fields">
              <label><span>Full name <b>*</b></span><input autoFocus required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="e.g. Alex Rivera" /></label>
              <label><span>Role / position <b>*</b></span><input required value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })} placeholder="e.g. Paramedic" /></label>
              <label><span>Access level</span><select value={draft.accessLevel || 'Team Member'} onChange={(event) => setDraft({ ...draft, accessLevel: event.target.value })}><option>Team Member</option><option>System Admin</option></select></label>
              <label><span>Phone number</span><input type="tel" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} placeholder="Contact number" /></label>
              <label><span>Email address</span><input type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} placeholder="name@example.org" /></label>
              <label className="team-field-wide"><span>Certifications / notes</span><textarea rows="3" value={draft.certifications} onChange={(event) => setDraft({ ...draft, certifications: event.target.value })} placeholder="Qualifications, training, or other relevant notes" /></label>
            </div>
            {formError && <p className="team-form-error" role="alert">{formError}</p>}
            <div className="team-editor-actions"><button type="button" className="secondary-button" onClick={closeEditor}>Cancel</button><button type="submit" className="primary-button"><Save size={15} /> Save member</button></div>
          </form>
        )}

        <div className="team-list-heading"><strong>Team roster</strong><span>{visibleMembers.length} of {members.length} member{members.length === 1 ? '' : 's'}</span></div>
        {visibleMembers.length ? (
          <div className="team-member-list">
            {visibleMembers.map((member) => (
              <article className="team-member-row" key={member.id}>
                <div className="team-member-avatar" aria-hidden="true">{member.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div>
                <div className="team-member-main"><div className="team-member-name"><strong>{member.name}</strong>{member.accessLevel === 'System Admin' && <span className="team-admin-badge"><Crown size={11} /> System Admin</span>}<label className={`team-status-control ${member.status.toLowerCase().replaceAll(' ', '-')}`}><span className="team-status-label">Duty status</span><select value={member.status} onChange={(event) => updateMemberStatus(member.id, event.target.value)} aria-label={`Duty status for ${member.name}`}><option>Available</option><option>On Duty</option><option>Off Duty</option></select></label></div><span className="team-member-role">{member.role}</span><div className="team-member-contact">{member.phone && <span><Phone size={13} />{member.phone}</span>}{member.email && <span><Mail size={13} />{member.email}</span>}{!member.phone && !member.email && <span className="team-no-contact">No contact details added</span>}</div>{member.certifications && <small className="team-certifications"><ShieldCheck size={13} />{member.certifications}</small>}</div>
                <div className="team-member-actions"><button type="button" aria-label={`Edit ${member.name}`} title="Edit member" onClick={() => beginEdit(member)}><Pencil size={15} /></button><button type="button" className="remove" aria-label={`Remove ${member.name}`} title="Remove member" onClick={() => removeMember(member)}><Trash2 size={15} /></button></div>
              </article>
            ))}
          </div>
        ) : (
          <div className="team-empty"><Users size={22} /><strong>{members.length ? 'No matching team members' : 'No team members yet'}</strong><span>{members.length ? 'Try another search or status filter.' : 'Add a personnel profile to start building your directory.'}</span></div>
        )}
        <div className="team-update-note"><Clock3 size={14} /><span>Duty status and personnel details are cached locally and synced to Supabase when available.</span></div>
      </section>
    </section>
  )
}
