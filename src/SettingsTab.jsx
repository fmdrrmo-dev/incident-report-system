import { useEffect, useMemo, useState } from 'react'
import { Bell, Building2, Crown, Mail, MapPin, Phone, Save, ShieldCheck, SlidersHorizontal, Users, Check } from 'lucide-react'
import './SettingsTab.css'
import { supabase } from './supabaseClient'

const TEAM_KEY = 'incident-team-members'
const SETTINGS_KEY = 'incident-system-settings'

const defaultSettings = {
  organization: 'Incident Operations Center',
  jurisdiction: 'Central District',
  contactPhone: '',
  contactEmail: '',
  address: '',
  emergencyAlerts: true,
  incidentNotifications: true,
  dutyNotifications: true,
  compactTables: false,
}

const defaultTeamMembers = [
  { id: 'member-001', name: 'Maria Santos', role: 'Paramedic', phone: '', email: '', status: 'On Duty', certifications: 'Emergency medical care', accessLevel: 'Team Member' },
  { id: 'member-002', name: 'John Reyes', role: 'Firefighter', phone: '', email: '', status: 'Available', certifications: 'Fire suppression', accessLevel: 'Team Member' },
  { id: 'member-003', name: 'Ana Cruz', role: 'Rescue Swimmer', phone: '', email: '', status: 'On Duty', certifications: 'Water rescue', accessLevel: 'Team Member' },
  { id: 'member-004', name: 'Leo Garcia', role: 'Emergency Medical Technician', phone: '', email: '', status: 'Off Duty', certifications: 'First aid · Patient transport', accessLevel: 'System Admin' },
]

const loadTeamMembers = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(TEAM_KEY))
    if (Array.isArray(stored)) return stored.map((member) => ({ accessLevel: 'Team Member', ...member }))
  } catch {}
  return defaultTeamMembers
}

const loadSettings = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY))
    return stored ? { ...defaultSettings, ...stored } : defaultSettings
  } catch {
    return defaultSettings
  }
}

export default function SettingsTab({ onAdminChange }) {
  const [members, setMembers] = useState(loadTeamMembers)
  const [settings, setSettings] = useState(loadSettings)
  const [activeSection, setActiveSection] = useState('General')
  const [saved, setSaved] = useState(false)
  const [syncStatus, setSyncStatus] = useState('Stored in this browser')

  const administrators = useMemo(() => members.filter((member) => member.accessLevel === 'System Admin'), [members])
  const [selectedAdminId, setSelectedAdminId] = useState(() => administrators[0]?.id || '')
  const selectedAdmin = members.find((member) => member.id === selectedAdminId) || administrators[0] || null

  useEffect(() => {
    let active = true
    if (!supabase) return () => { active = false }

    supabase
      .from('team_members')
      .select('*')
      .order('full_name', { ascending: true })
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data) || !data.length) return
        const mapped = data.map((row) => ({
          id: row.id,
          name: row.full_name ?? row.name ?? '',
          role: row.role || '',
          phone: row.contact_number ?? row.phone ?? '',
          email: row.email || '',
          status: row.status || 'Available',
          certifications: Array.isArray(row.certifications) ? row.certifications.join(' · ') : (row.certifications || ''),
          accessLevel: typeof row.is_admin === 'boolean'
            ? (row.is_admin ? 'System Admin' : 'Team Member')
            : (row.access_level || row.accessLevel || 'Team Member'),
        }))
        setMembers(mapped)
        try {
          localStorage.setItem(TEAM_KEY, JSON.stringify(mapped))
        } catch {}
        setSyncStatus('Supabase synced')
      })
      .catch(() => {})

    return () => { active = false }
  }, [])

  const persistMembers = (nextMembers) => {
    setMembers(nextMembers)
    localStorage.setItem(TEAM_KEY, JSON.stringify(nextMembers))
    onAdminChange?.()
  }

  const syncMembersToSupabase = async (nextMembers) => {
    if (!supabase || !nextMembers.length) return
    try {
      const rows = nextMembers.map((member) => ({
        id: member.id,
        full_name: member.name || '',
        role: member.role || '',
        contact_number: member.phone || '',
        email: member.email || '',
        status: member.status || 'Available',
        is_admin: member.accessLevel === 'System Admin',
      }))
      const { error } = await supabase.from('team_members').upsert(rows)
      if (error) throw error
      setSyncStatus('Supabase synced')
    } catch (error) {
      console.warn('Supabase team_members sync failed, kept locally:', error)
    }
  }

  const assignAdmin = async (memberId) => {
    const nextMembers = members.map((member) => ({
      ...member,
      accessLevel: member.id === memberId ? 'System Admin' : 'Team Member',
    }))
    persistMembers(nextMembers)
    setSelectedAdminId(memberId)
    await syncMembersToSupabase(nextMembers)
  }

  const updateSelectedAdmin = (field, value) => {
    if (!selectedAdmin) return
    const nextMembers = members.map((member) => member.id === selectedAdmin.id ? { ...member, [field]: value } : member)
    persistMembers(nextMembers)
  }

  const saveSettings = async (event) => {
    event.preventDefault()
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    if (selectedAdmin) {
      await syncMembersToSupabase(members)
    }
    if (supabase) {
      try {
        const { error } = await supabase
          .from('system_settings')
          .upsert({ id: 'default', payload: settings })
        if (!error) setSyncStatus('Supabase synced')
      } catch {}
    }
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2200)
  }

  const sections = [
    { name: 'General', icon: SlidersHorizontal },
    { name: 'Organization', icon: Building2 },
    { name: 'Notifications', icon: Bell },
    { name: 'System Admin', icon: Crown },
  ]

  return (
    <section className="settings-page">
      <div className="settings-intro"><div><h2>Settings</h2><p>Configure system preferences and administration access.</p></div><span className="settings-local"><i /> {syncStatus}</span></div>

      <div className="settings-layout">
        <aside className="settings-nav" aria-label="Settings sections">
          {sections.map(({ name, icon: Icon }) => (
            <button type="button" key={name} className={activeSection === name ? 'active' : ''} onClick={() => setActiveSection(name)}><Icon size={16} /><span>{name}</span></button>
          ))}
        </aside>

        <form className="settings-content panel" onSubmit={saveSettings}>
          {activeSection === 'General' && (
            <>
              <div className="settings-section-heading"><div><h2>General preferences</h2><p>Choose how information is displayed and reported.</p></div></div>
              <div className="settings-card"><div className="settings-card-title"><ShieldCheck size={18} /><div><strong>Display preferences</strong><small>Customize the operations workspace.</small></div></div><label className="settings-toggle-row"><span><strong>Compact incident tables</strong><small>Reduce table row height for more records on screen.</small></span><input type="checkbox" checked={settings.compactTables} onChange={(event) => setSettings({ ...settings, compactTables: event.target.checked })} /></label></div>
              <div className="settings-card"><div className="settings-card-title"><ShieldCheck size={18} /><div><strong>Emergency operations</strong><small>Operational safeguards for reporting.</small></div></div><label className="settings-toggle-row"><span><strong>Require complete incident location</strong><small>Encourage address and map coordinate verification.</small></span><input type="checkbox" checked={true} readOnly /></label></div>
            </>
          )}

          {activeSection === 'Organization' && (
            <>
              <div className="settings-section-heading"><div><h2>Organization profile</h2><p>System details used across incident operations.</p></div></div>
              <div className="settings-card"><div className="settings-fields">
                <label><span>Organization name</span><div className="settings-input"><Building2 size={15} /><input value={settings.organization} onChange={(event) => setSettings({ ...settings, organization: event.target.value })} /></div></label>
                <label><span>Primary jurisdiction</span><div className="settings-input"><MapPin size={15} /><input value={settings.jurisdiction} onChange={(event) => setSettings({ ...settings, jurisdiction: event.target.value })} /></div></label>
                <label><span>Contact phone</span><div className="settings-input"><Phone size={15} /><input type="tel" value={settings.contactPhone} onChange={(event) => setSettings({ ...settings, contactPhone: event.target.value })} placeholder="Emergency office number" /></div></label>
                <label><span>Contact email</span><div className="settings-input"><Mail size={15} /><input type="email" value={settings.contactEmail} onChange={(event) => setSettings({ ...settings, contactEmail: event.target.value })} placeholder="operations@example.org" /></div></label>
                <label className="settings-field-wide"><span>Office address</span><textarea rows="3" value={settings.address} onChange={(event) => setSettings({ ...settings, address: event.target.value })} placeholder="Operations center address" /></label>
              </div></div>
            </>
          )}

          {activeSection === 'Notifications' && (
            <>
              <div className="settings-section-heading"><div><h2>Notifications</h2><p>Control local operational alerts.</p></div></div>
              <div className="settings-card">
                <label className="settings-toggle-row"><span><strong>Emergency incident alerts</strong><small>Highlight new critical and active incidents.</small></span><input type="checkbox" checked={settings.emergencyAlerts} onChange={(event) => setSettings({ ...settings, emergencyAlerts: event.target.checked })} /></label>
                <label className="settings-toggle-row"><span><strong>Incident status notifications</strong><small>Notify when incident status or assignments change.</small></span><input type="checkbox" checked={settings.incidentNotifications} onChange={(event) => setSettings({ ...settings, incidentNotifications: event.target.checked })} /></label>
                <label className="settings-toggle-row"><span><strong>Team duty updates</strong><small>Show changes to personnel availability and duty status.</small></span><input type="checkbox" checked={settings.dutyNotifications} onChange={(event) => setSettings({ ...settings, dutyNotifications: event.target.checked })} /></label>
              </div>
            </>
          )}

          {activeSection === 'System Admin' && (
            <>
              <div className="settings-section-heading"><div><h2>System administrator</h2><p>Administration access is assigned from Team Member Records.</p></div><button type="button" className="settings-roster-link" onClick={() => onAdminChange?.('Team Members')}><Users size={15} /> Manage roster</button></div>
              <div className="settings-card">
                {members.length ? (
                  <>
                    <label className="settings-admin-select"><span>Select system administrator</span><select value={selectedAdmin?.id || ''} onChange={(event) => assignAdmin(event.target.value)}><option value="">Select a team member</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name} — {member.role}</option>)}</select></label>
                    {selectedAdmin ? (
                      <div className="settings-admin-profile">
                        <div className="settings-admin-avatar">{selectedAdmin.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div>
                        <div className="settings-admin-details"><span className="settings-admin-role"><Crown size={12} /> System Admin</span><strong>{selectedAdmin.name}</strong><small>{selectedAdmin.role}</small><div><span><Phone size={13} /> {selectedAdmin.phone || 'No phone'}</span><span><Mail size={13} /> {selectedAdmin.email || 'No email'}</span></div></div>
                      </div>
                    ) : <div className="settings-empty-admin">No system administrator is assigned.</div>}
                    {selectedAdmin && <div className="settings-fields settings-admin-fields">
                      <label><span>Phone number</span><input type="tel" value={selectedAdmin.phone || ''} onChange={(event) => updateSelectedAdmin('phone', event.target.value)} /></label>
                      <label><span>Email address</span><input type="email" value={selectedAdmin.email || ''} onChange={(event) => updateSelectedAdmin('email', event.target.value)} /></label>
                    </div>}
                  </>
                ) : <div className="settings-empty-admin"><Users size={22} /><strong>No Team Member Records found</strong><span>Add personnel in Team Members before assigning an administrator.</span></div>}
              </div>
            </>
          )}

          <div className="settings-actions"><span className={saved ? 'settings-saved visible' : 'settings-saved'}><Check size={14} /> Settings saved</span><button type="submit" className="primary-button"><Save size={15} /> Save settings</button></div>
        </form>
      </div>
    </section>
  )
}
