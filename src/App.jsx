import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  Bell, ChevronDown, LayoutDashboard, ClipboardPlus, ClipboardList,
  Package, Users, Settings, Search, Plus, Flame, HeartPulse,
  Waves, Car, Clock3, CheckCircle2, AlertTriangle, MoreHorizontal,
  MapPin, CalendarDays, Crosshair, Navigation, UploadCloud, ArrowLeft,
  ArrowRight, ShieldAlert, X, UserRound, Phone, Send, Check, Printer, Download,
  Eye, Pencil, Trash2, FileSpreadsheet, Layers
} from 'lucide-react'
import InventoryTab from './InventoryTab'
import TeamMembersTab from './TeamMembersTab'
import SettingsTab from './SettingsTab'
import './App.css'

import {
  uploadIncidentPhotos,
  fetchIncidentsFromSupabase,
  upsertIncidentToSupabase,
  deleteIncidentFromSupabase,
  fetchInjuriesComplaintsFromSupabase,
  fetchIncidentClassificationsFromSupabase,
} from './services/supabaseSync'

const DEFAULT_LATITUDE = '14.436561'
const DEFAULT_LONGITUDE = '121.447919'
const DEFAULT_POSITION = { lat: Number(DEFAULT_LATITUDE), lng: Number(DEFAULT_LONGITUDE) }
const SEEDED_INCIDENT_IDS = new Set(['INC-2045', 'INC-2046', 'INC-2047', 'INC-2048'])

const incidentClassifications = {
  'Vehicular Incident': ['Motorcycle-Motorcycle', 'Person on Foot-Motorcycle', 'Motorcycle-Vehicle', 'Vehicle-Vehicle', 'Vehicle Fixed Object', 'Hit and Run', 'Other Vehicular'],
  'Fire Incident': ['Structural Fire', 'Brush/Grass Fire', 'Electrical Fire', 'Vehicle Fire', 'Hazardous Material Fire', 'Other Fire'],
  'Medical Assistance': ['Cardiac Emergency', 'Trauma Injury', 'Difficulty Breathing', 'Unconscious Person', 'Pregnancy Related', 'Other Medical'],
  'Drowning Incident': ['Active Drowning', 'Near Drowning', 'Water Rescue', 'Ice/Cold Water Rescue', 'Swimmer in Distress'],
  'Others': ['Public Hazard', 'Suspicious Activity', 'Utility Emergency', 'Natural Disaster', 'Public Disturbance', 'Other'],
}

const initialIncidents = [
  { id: 'INC-2048', type: 'Fire Incident', location: 'Oak Street', reporter: 'Maria Santos', time: '10:42 AM', date: '2026-12-15', status: 'Active', color: '#ef4444', classification: 'Structural Fire', severity: 'High', landmark: 'Oak Street market', barangay: 'Central District', latitude: DEFAULT_LATITUDE, longitude: DEFAULT_LONGITUDE, reporterPhone: '', patients: [], responders: [], commandCenterOperators: [] },
  { id: 'INC-2047', type: 'Medical Assistance', location: 'Cedar Avenue', reporter: 'John Reyes', time: '10:18 AM', date: '2026-12-15', status: 'Responding', color: '#22c55e', classification: 'Trauma Injury', severity: 'Medium', landmark: 'Cedar Avenue', barangay: 'Barangay 2', latitude: DEFAULT_LATITUDE, longitude: DEFAULT_LONGITUDE, reporterPhone: '', patients: [], responders: [], commandCenterOperators: [] },
  { id: 'INC-2046', type: 'Drowning Incident', location: 'Riverside Park', reporter: 'Ana Cruz', time: '09:55 AM', date: '2026-12-15', status: 'Resolved', color: '#3b82f6', classification: 'Water Rescue', severity: 'High', landmark: 'Riverside Park', barangay: 'Barangay 1', latitude: DEFAULT_LATITUDE, longitude: DEFAULT_LONGITUDE, reporterPhone: '', patients: [], responders: [], commandCenterOperators: [] },
  { id: 'INC-2045', type: 'Vehicular Incident', location: 'Main & 5th', reporter: 'Leo Garcia', time: '09:31 AM', date: '2026-12-15', status: 'Responding', color: '#eab308', classification: 'Vehicle-Vehicle', severity: 'Medium', landmark: 'Main & 5th intersection', barangay: 'Barangay 3', latitude: DEFAULT_LATITUDE, longitude: DEFAULT_LONGITUDE, reporterPhone: '', patients: [], responders: [], commandCenterOperators: [] },
]

const getNextSequentialIncidentId = (records = []) => {
  const allRecords = [...initialIncidents, ...(Array.isArray(records) ? records : [])]
  let maxNumber = 2048

  for (const record of allRecords) {
    const match = String(record?.id || '').trim().match(/^INC-(\d+)$/i)
    if (!match) continue
    const num = Number(match[1])
    if (Number.isSafeInteger(num) && num > maxNumber) {
      maxNumber = num
    }
  }

  const nextNumber = maxNumber + 1
  return `INC-${String(nextNumber).padStart(4, '0')}`
}

const loadIncidentRecords = () => {
  try {
    const savedRecords = JSON.parse(localStorage.getItem('incident-records'))
    if (!Array.isArray(savedRecords)) return initialIncidents
    return savedRecords.map((record) => SEEDED_INCIDENT_IDS.has(record.id)
      && record.latitude === '14.5995'
      && record.longitude === '120.9842'
      ? { ...record, latitude: DEFAULT_LATITUDE, longitude: DEFAULT_LONGITUDE }
      : record)
  } catch {
    return initialIncidents
  }
}

const incidentColor = (type, incidentTypes = []) => incidentTypes.find((item) => item.name === type)?.color || ({ 'Fire Incident': '#ef4444', 'Medical Assistance': '#22c55e', 'Drowning Incident': '#3b82f6', 'Vehicular Incident': '#eab308' }[type] || '#64748b')
const currentDate = new Date()
const excelColumns = ['Incident ID', 'Category', 'Classification', 'Severity', 'Date', 'Time', 'Status', 'Location', 'Landmark', 'Barangay', 'Latitude', 'Longitude', 'Reporter', 'Reporter Phone', 'Patients', 'Responders', 'Command Center Operators', 'Attachments']
const xmlEscape = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
const exportIncidentsToExcel = (rows, filename) => {
  const values = rows.map((row) => [row.id, row.type, row.classification, row.severity, row.date, row.time, row.status, row.location, row.landmark, row.barangay, row.latitude, row.longitude, row.reporter, row.reporterPhone, JSON.stringify(row.patients || []), (row.responders || []).join(', '), (row.commandCenterOperators || []).join(', '), (row.attachments || []).join(', ')])
  const worksheetRows = [excelColumns, ...values].map((cells) => `<Row>${cells.map((cell) => `<Cell><Data ss:Type="String">${xmlEscape(cell)}</Data></Cell>`).join('')}</Row>`).join('')
  const workbook = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Incidents"><Table>${worksheetRows}</Table></Worksheet></Workbook>`
  const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

const categoryDetails = [
  { name: 'Fire Incident', icon: Flame, color: '#ef4444', description: 'Structure, brush, vehicle fire' },
  { name: 'Medical Assistance', icon: HeartPulse, color: '#22c55e', description: 'Injury or medical emergency' },
  { name: 'Drowning Incident', icon: Waves, color: '#3b82f6', description: 'Water rescue or drowning' },
  { name: 'Vehicular Incident', icon: Car, color: '#eab308', description: 'Crash or roadway incident' },
  { name: 'Others', icon: ShieldAlert, color: '#64748b', description: 'Other public emergencies' },
]

const initialInventory = {
  hospitals: [
    { id: 'hospital-city-general', name: 'City General Hospital', address: '', phone: '' },
    { id: 'hospital-st-lukes', name: "St. Luke's Medical Center", address: '', phone: '' },
    { id: 'hospital-metro-emergency', name: 'Metro Emergency Hospital', address: '', phone: '' },
    { id: 'hospital-community-medical', name: 'Community Medical Center', address: '', phone: '' },
    { id: 'hospital-provincial', name: 'Provincial Hospital', address: '', phone: '' },
  ],
  injuries: [
    { id: 'injury-trauma', name: 'Trauma injury', description: 'Physical injury requiring assessment' },
    { id: 'injury-burn', name: 'Burn', description: 'Thermal, chemical, or electrical burn' },
    { id: 'injury-fracture', name: 'Suspected fracture', description: 'Possible broken bone' },
    { id: 'injury-wound', name: 'Open wound / bleeding', description: 'Wound or active bleeding' },
    { id: 'injury-breathing', name: 'Difficulty breathing', description: 'Breathing complaint' },
    { id: 'injury-chest-pain', name: 'Chest pain', description: 'Chest pain or discomfort' },
    { id: 'injury-unconscious', name: 'Unconscious / altered state', description: 'Reduced or altered consciousness' },
    { id: 'injury-other', name: 'Other complaint', description: 'Other patient complaint' },
  ],
  incidentTypes: categoryDetails.map(({ name, color, description }) => ({ id: `category-${name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`, name, color, description, classifications: incidentClassifications[name] || [] })),
}

const loadInventory = () => {
  try {
    const savedInventory = JSON.parse(localStorage.getItem('incident-inventory'))
    if (!savedInventory || typeof savedInventory !== 'object') return initialInventory
    return Object.fromEntries(Object.keys(initialInventory).map((key) => [key, Array.isArray(savedInventory[key]) ? savedInventory[key] : initialInventory[key]]))
  } catch {
    return initialInventory
  }
}

function FamyMdrrmoLogo() {
  return (
    <svg
      viewBox="0 0 36 36"
      width="28"
      height="28"
      role="img"
      aria-label="Famy MDRRMO logo"
      className="mdrrmo-logo-svg"
    >
      <circle cx="18" cy="18" r="16.5" fill="#0f294a" stroke="#facc15" strokeWidth="2" />
      <path
        d="M18 7.5L26.5 11v6.2c0 5.4-3.6 9.9-8.5 11.8-4.9-1.9-8.5-6.4-8.5-11.8V11L18 7.5Z"
        fill="#1d4ed8"
        stroke="#e2e8f0"
        strokeWidth="1.2"
      />
      <path d="M16.6 13.2h2.8v3.4h3.4v2.8h-3.4v3.4h-2.8v-3.4h-3.4v-2.8h3.4v-3.4Z" fill="#ffffff" />
      <circle cx="18" cy="18" r="15" fill="none" stroke="#38bdf8" strokeWidth="0.7" strokeDasharray="2 2" />
    </svg>
  )
}

function IncidentPinBadge({ color = '#ef4444' }) {
  return (
    <div className="incident-leaflet-marker">
      <span style={{ '--pin-color': color }}>
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      </span>
    </div>
  )
}

function createIncidentMapPinIcon(color, { dashboard = false, count = 0 } = {}) {
  const pin = document.createElement('div')
  pin.className = dashboard ? 'dashboard-map-pin' : 'incident-map-pin'
  pin.style.setProperty('--pin-color', color || '#64748b')
  pin.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>'
  if (count > 1) {
    const badge = document.createElement('b')
    badge.textContent = String(count)
    pin.append(badge)
  }

  return L.divIcon({
    className: dashboard ? 'dashboard-leaflet-icon' : 'incident-leaflet-marker',
    html: pin,
    iconSize: [38, 38],
    iconAnchor: [19, 36],
  })
}

function DashboardGoogleViewport({ locationsKey }) {
  const map = useMap()

  useEffect(() => {
    if (!map || !window.google?.maps) return
    if (!locationsKey) {
      map.setCenter(DEFAULT_POSITION)
      map.setZoom(13)
    } else if (!locationsKey.includes('|')) {
      const [lat, lng] = locationsKey.split(',').map(Number)
      map.setCenter({ lat, lng })
      map.setZoom(14)
    } else {
      const bounds = new window.google.maps.LatLngBounds()
      locationsKey.split('|').forEach((location) => {
        const [lat, lng] = location.split(',').map(Number)
        bounds.extend({ lat, lng })
      })
      map.fitBounds(bounds, { top: 28, right: 28, bottom: 28, left: 28 })
    }
  }, [locationsKey, map])

  return null
}

function DashboardIncidentMap({ incidents, onSelectIncident, incidentTypes = [] }) {
  const [openPopupKey, setOpenPopupKey] = useState(null)

  const groupedLocations = incidents.reduce((groups, incident) => {
    if (incident.latitude == null || incident.longitude == null || String(incident.latitude).trim() === '' || String(incident.longitude).trim() === '') return groups
    const latitude = Number(incident.latitude)
    const longitude = Number(incident.longitude)
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return groups
    const key = `${latitude},${longitude}`
    const group = groups.get(key) || { position: { lat: latitude, lng: longitude }, incidents: [] }
    group.incidents.push(incident)
    groups.set(key, group)
    return groups
  }, new Map())

  const locations = [...groupedLocations.values()].map(({ position }) => position)
  const locationsKey = locations.map(({ lat, lng }) => `${lat},${lng}`).join('|')
  const activeGroup = openPopupKey ? groupedLocations.get(openPopupKey) : null

  return (
    <div className="dashboard-map" aria-label="Interactive map of recorded incidents">
      <MapContainer
        center={DEFAULT_POSITION}
        zoom={13}
        scrollWheelZoom={true}
        style={{ width: '100%', height: '100%' }}
        className="leaflet-container"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <DashboardGoogleViewport locationsKey={locationsKey} />
        {[...groupedLocations.entries()].map(([key, group]) => (
          <Marker
            key={key}
            position={group.position}
            eventHandlers={{
              click: () => setOpenPopupKey((prev) => (prev === key ? null : key)),
            }}
            icon={createIncidentMapPinIcon(incidentColor(group.incidents[0].type, incidentTypes), { dashboard: true, count: group.incidents.length })}
          >
            <Popup>
              <div className="dashboard-popup-list">
                {group.incidents.map((incident) => (
                  <article className="dashboard-popup-item" key={incident.id}>
                    <div className="dashboard-popup-heading">
                      <i style={{ background: incidentColor(incident.type, incidentTypes) }} />
                      <strong>{incident.id}</strong>
                      <span className={`status ${(incident.status || 'active').toLowerCase()}`}>{incident.status || 'Active'}</span>
                    </div>
                    <p>{incident.type} · {incident.location || incident.landmark || 'Location not provided'}</p>
                    {incident.barangay && <small>{incident.barangay}</small>}
                    <button type="button" onClick={() => onSelectIncident(incident)}>View incident details</button>
                  </article>
                ))}
              </div>
            </Popup>
          </Marker>
        ))}

        {activeGroup && (
          <Marker position={activeGroup.position} icon={L.divIcon({ className: 'active-group-marker' })}>
            <Popup>
              <div className="dashboard-popup-list">
                {activeGroup.incidents.map((incident) => (
                  <article className="dashboard-popup-item" key={incident.id}>
                    <div className="dashboard-popup-heading">
                      <i style={{ background: incidentColor(incident.type, incidentTypes) }} />
                      <strong>{incident.id}</strong>
                      <span className={`status ${(incident.status || 'active').toLowerCase()}`}>{incident.status || 'Active'}</span>
                    </div>
                    <p>{incident.type} · {incident.location || incident.landmark || 'Location not provided'}</p>
                    {incident.barangay && <small>{incident.barangay}</small>}
                    <button type="button" onClick={() => onSelectIncident(incident)}>View incident details</button>
                  </article>
                ))}
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {!locations.length && <div className="dashboard-map-empty">No recorded incidents have valid map coordinates.</div>}
      <div className="map-legend" aria-label="Incident category legend">
        {categoryDetails.slice(0, 4).map(({ name }) => (
          <span key={name}><i style={{ background: incidentColor(name, incidentTypes) }} />{name.replace(' Incident', '').replace(' Assistance', '')}</span>
        ))}
      </div>
    </div>
  )
}

function PinLocationMarker({ position, onSelect, color }) {
  const map = useMap()
  useMapEvents({
    click: ({ latlng }) => onSelect(latlng.lat, latlng.lng),
  })

  useEffect(() => {
    map.panTo(position)
  }, [map, position])

  return (
    <Marker
      position={position}
      draggable={true}
      eventHandlers={{
        dragend: (event) => {
          const pos = event.target.getLatLng()
          if (pos) onSelect(pos.lat, pos.lng)
        },
      }}
      icon={createIncidentMapPinIcon(color)}
    >
      <Popup>
        <IncidentPinBadge color={color} />
      </Popup>
    </Marker>
  )
}

function PinLocationGoogleMap({ latitude, longitude, onSelect, color }) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  const validPosition = Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat, lng }
    : DEFAULT_POSITION

  return (
    <MapContainer
      center={validPosition}
      zoom={16}
      scrollWheelZoom={true}
      style={{ width: '100%', height: '100%' }}
      className="leaflet-container"
      whenCreated={(mapInstance) => {
        mapInstance.setView(validPosition, 16)
      }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <PinLocationMarker position={validPosition} onSelect={onSelect} color={color} />
    </MapContainer>
  )
}

function ReviewLocationMap({ latitude, longitude, color }) {
  const position = {
    lat: Number(latitude) || Number(DEFAULT_LATITUDE),
    lng: Number(longitude) || Number(DEFAULT_LONGITUDE),
  }

  return (
    <div className="review-location-map" aria-label="Pinned incident location map">
      <MapContainer
        center={position}
        zoom={15}
        scrollWheelZoom={true}
        style={{ width: '100%', height: '100%' }}
        className="leaflet-container"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <Marker position={position} icon={createIncidentMapPinIcon(color)}>
          <Popup><IncidentPinBadge color={color} /></Popup>
        </Marker>
      </MapContainer>
    </div>
  )
}

function ReviewBodyPins({ patient }) {
  const sides = ['front', 'back']
  const isFemale = patient.gender === 'Female'
  const baseUrl = import.meta.env.BASE_URL || '/'

  return (
    <div className="review-body-pins">
      {sides.map((side) => {
        const modelSrc = isFemale
          ? (side === 'front' ? `${baseUrl}models/femal-front.jpeg` : `${baseUrl}models/female-back.jpeg`)
          : (side === 'front' ? `${baseUrl}models/male-front.jpeg` : `${baseUrl}models/male-back.jpeg`)
        const pins = patient.injuryPins.filter((pin) => pin.side === side)

        return (
          <div className="review-body-side" key={side}>
            <strong>{side === 'front' ? 'Front' : 'Back'} view</strong>
            <div className="review-body-image">
              <img src={modelSrc} alt={`${patient.gender} anatomy ${side} view`} />
              {pins.map((pin, index) => (
                <span key={`${side}-${pin.x}-${pin.y}-${index}`} className="review-body-pin" style={{ left: `${pin.x}%`, top: `${pin.y}%` }} title={`Injury pin ${index + 1}`}>
                  {index + 1}
                </span>
              ))}
            </div>
            <small>{pins.length} injury pin{pins.length === 1 ? '' : 's'}</small>
          </div>
        )
      })}
    </div>
  )
}

function WholeBodyModel({ pins, onAddPin, activeSide, onSideChange, gender = 'Male' }) {
  const isFemale = gender === 'Female'
  const baseUrl = import.meta.env.BASE_URL || '/'

  const modelSrc = isFemale
    ? (activeSide === 'front' ? `${baseUrl}models/femal-front.jpeg` : `${baseUrl}models/female-back.jpeg`)
    : (activeSide === 'front' ? `${baseUrl}models/male-front.jpeg` : `${baseUrl}models/male-back.jpeg`)

  const handleClick = (event = {}) => {
    const rect = event.currentTarget?.getBoundingClientRect()

    if (event.detail === 0) {
      onAddPin({ x: 50, y: 50, side: activeSide })
      return
    }

    const x = Math.max(1, Math.min(99, ((event.clientX - rect.left) / rect.width) * 100))
    const y = Math.max(1, Math.min(99, ((event.clientY - rect.top) / rect.height) * 100))
    onAddPin({
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      side: activeSide,
    })
  }

  return (
    <div className="body-pin-wrap">
      <div className="body-side-tabs" role="group" aria-label="Body view">
        <button type="button" className={activeSide === 'front' ? 'active' : ''} onClick={() => onSideChange('front')}>Front</button>
        <button type="button" className={activeSide === 'back' ? 'active' : ''} onClick={() => onSideChange('back')}>Back</button>
      </div>

      <div
        className="body-model"
        role="button"
        tabIndex={0}
        aria-label={`Click the ${activeSide} view to pin an injury`}
        onClick={handleClick}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            handleClick({ ...event, detail: 0, currentTarget: event.currentTarget })
          }
        }}
        style={{
          position: 'relative',
          backgroundColor: '#222222',
          borderRadius: '12px',
          overflow: 'hidden',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          aspectRatio: '3/4',
          maxHeight: '380px',
          border: '1px solid #334155',
          cursor: 'crosshair',
        }}
      >
        <img
          src={modelSrc}
          alt={`${isFemale ? 'Female' : 'Male'} anatomy ${activeSide} view`}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            pointerEvents: 'none',
          }}
        />

        {pins.filter((pin) => pin.side === activeSide).map((pin, index) => (
          <button
            type="button"
            key={`${pin.x}-${pin.y}-${index}`}
            className="body-injury-pin"
            style={{
              position: 'absolute',
              left: `${pin.x}%`,
              top: `${pin.y}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: 10,
            }}
            title={`Injury ${index + 1}`}
            aria-label={`Injury pin ${index + 1}`}
            onClick={(event) => event.stopPropagation()}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <div className="body-parts">
        <span>{isFemale ? 'Female anatomy' : 'Male anatomy'}</span>
        <span>{activeSide} view</span>
      </div>
    </div>
  )
}

const createPatient = () => ({
  name: '', address: '', age: '', gender: 'Male', injuryType: '', injuries: '', hospitalized: 'No', hospital: '',
  injuryEntries: [{ injuryType: '', injuries: '' }],
  assessment: '', bloodPressure: '', pulseRate: '', spo2: '', respiratoryRate: '', temperature: '',
  injuryPins: [], activeBodySide: 'front',
})

function App() {
  const [activeNav, setActiveNav] = useState('Dashboard')
  const [activeFilter, setActiveFilter] = useState('All')
  const [incidentRecords, setIncidentRecords] = useState(loadIncidentRecords)
  const [inventory, setInventory] = useState(loadInventory)
  const [mapBarangayFilter, setMapBarangayFilter] = useState('All')
  const [googleMapTypeId, setGoogleMapTypeId] = useState('roadmap')
  const [selectedIncident, setSelectedIncident] = useState(null)
  const [editingIncidentId, setEditingIncidentId] = useState(null)
  const [irNumber, setIrNumber] = useState(() => getNextSequentialIncidentId(loadIncidentRecords()))
  const [incidentSearch, setIncidentSearch] = useState('')
  const [dashboardPeriod, setDashboardPeriod] = useState('month')
  const [reportMonth, setReportMonth] = useState(currentDate.toISOString().slice(0, 7))
  const [reportYear, setReportYear] = useState(String(currentDate.getFullYear()))
  const [reportSubmitted, setReportSubmitted] = useState(false)
  const [reportSuccessText, setReportSuccessText] = useState('Incident saved')
  const [reportStep, setReportStep] = useState(1)
  const [category, setCategory] = useState('Fire Incident')
  const [classification, setClassification] = useState(incidentClassifications['Fire Incident'][0])
  const [severity, setSeverity] = useState('High')
  const [location, setLocation] = useState('')
  const [landmark, setLandmark] = useState('')
  const [barangay, setBarangay] = useState('')
  const [latitude, setLatitude] = useState(DEFAULT_LATITUDE)
  const [longitude, setLongitude] = useState(DEFAULT_LONGITUDE)
  const [date, setDate] = useState(currentDate.toISOString().slice(0, 10))
  const [time, setTime] = useState('10:42')
  const [reporterName, setReporterName] = useState('')
  const [reporterPhone, setReporterPhone] = useState('')
  const [files, setFiles] = useState([])
  const [filePreviews, setFilePreviews] = useState([])
  const [isExporting, setIsExporting] = useState(false)
  const [patients, setPatients] = useState([createPatient()])
  const [responders, setResponders] = useState([''])
  const [commandCenterOperators, setCommandCenterOperators] = useState([''])
  const [adminRecordVersion, setAdminRecordVersion] = useState(0)

  useEffect(() => {
    let active = true

    fetchIncidentsFromSupabase()
      .then((rows) => {
        if (active && Array.isArray(rows) && rows.length) {
          setIncidentRecords(rows)
        }
      })
      .catch((err) => console.warn('Using local incidents cache:', err.message))

    Promise.allSettled([
      fetchInjuriesComplaintsFromSupabase(),
      fetchIncidentClassificationsFromSupabase(),
    ]).then(([injuriesRes, classificationsRes]) => {
      if (!active) return
      setInventory((prev) => ({
        ...prev,
        injuries:
          injuriesRes.status === 'fulfilled' && Array.isArray(injuriesRes.value) && injuriesRes.value.length
            ? injuriesRes.value
            : prev.injuries,
        incidentTypes:
          classificationsRes.status === 'fulfilled' && Array.isArray(classificationsRes.value) && classificationsRes.value.length
            ? classificationsRes.value
            : prev.incidentTypes,
      }))
    })

    return () => { active = false }
  }, [])

  useEffect(() => {
    if (activeNav === 'Incident Report' && !editingIncidentId) {
      setIrNumber((current) => current || getNextSequentialIncidentId(incidentRecords))
    }
  }, [activeNav, editingIncidentId, incidentRecords])

  const teamMembersForAdmin = (() => {
    try {
      const stored = JSON.parse(localStorage.getItem('incident-team-members'))
      if (Array.isArray(stored)) return stored
    } catch {}
    return [
      { id: 'member-001', name: 'Maria Santos', role: 'Paramedic', accessLevel: 'Team Member' },
      { id: 'member-002', name: 'John Reyes', role: 'Firefighter', accessLevel: 'Team Member' },
      { id: 'member-003', name: 'Ana Cruz', role: 'Rescue Swimmer', accessLevel: 'Team Member' },
      { id: 'member-004', name: 'Leo Garcia', role: 'Emergency Medical Technician', accessLevel: 'System Admin' },
    ]
  })()
  const systemAdmin = teamMembersForAdmin.find((member) => member.accessLevel === 'System Admin') || teamMembersForAdmin[0] || null
  const systemAdminInitials = systemAdmin?.name
    ? systemAdmin.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
    : 'TM'

  useEffect(() => () => filePreviews.forEach(({ url }) => URL.revokeObjectURL(url)), [filePreviews])
  useEffect(() => {
    try { localStorage.setItem('incident-records', JSON.stringify(incidentRecords)) } catch (error) { console.error('Unable to save incidents locally', error) }
  }, [incidentRecords])
  useEffect(() => {
    try { localStorage.setItem('incident-inventory', JSON.stringify(inventory)) } catch (error) { console.error('Unable to save inventory locally', error) }
  }, [inventory])

  const updatePatient = (patientIndex, field, value) => {
    setPatients((current) => current.map((patient, index) => index === patientIndex ? { ...patient, [field]: value } : patient))
  }

  const addPatient = () => setPatients((current) => [...current, createPatient()])

  const removePatient = (patientIndex) => {
    setPatients((current) => current.length === 1 ? current : current.filter((_, index) => index !== patientIndex))
  }

  const updateRosterEntry = (setRoster, entryIndex, value) => {
    setRoster((current) => current.map((entry, index) => index === entryIndex ? value : entry))
  }

  const addRosterEntry = (setRoster) => setRoster((current) => [...current, ''])

  const removeRosterEntry = (setRoster, entryIndex) => {
    setRoster((current) => current.length === 1 ? current : current.filter((_, index) => index !== entryIndex))
  }

  const addInjuryPin = (patientIndex, pin) => {
    setPatients((current) => current.map((patient, index) => index === patientIndex
      ? { ...patient, injuryPins: [...patient.injuryPins, pin] }
      : patient))
  }

  const clearInjuryPins = (patientIndex) => {
    setPatients((current) => current.map((patient, index) => index === patientIndex ? { ...patient, injuryPins: [] } : patient))
  }

  const syncPatientInjuryEntries = (patient, entries) => {
    const injuryTypes = [...new Set(entries.map((entry) => entry.injuryType).filter(Boolean))]
    const injuryDescriptions = entries.map((entry) => entry.injuries).filter(Boolean)
    return {
      ...patient,
      injuryEntries: entries,
      injuryType: injuryTypes.join(' · '),
      injuries: injuryDescriptions.join(' · '),
    }
  }

  const addInjuryEntry = (patientIndex) => {
    setPatients((current) => current.map((patient, index) => {
      if (index !== patientIndex) return patient
      const entries = patient.injuryEntries?.length
        ? patient.injuryEntries
        : [{ injuryType: patient.injuryType || '', injuries: patient.injuries || '' }]
      return syncPatientInjuryEntries(patient, [...entries, { injuryType: '', injuries: '' }])
    }))
  }

  const updateInjuryEntry = (patientIndex, entryIndex, field, value) => {
    setPatients((current) => current.map((patient, index) => {
      if (index !== patientIndex) return patient
      const entries = patient.injuryEntries?.length
        ? patient.injuryEntries.map((entry, entryPosition) => entryPosition === entryIndex ? { ...entry, [field]: value } : entry)
        : [{ injuryType: patient.injuryType || '', injuries: patient.injuries || '' }]
      return syncPatientInjuryEntries(patient, entries)
    }))
  }

  const removeInjuryEntry = (patientIndex, entryIndex) => {
    setPatients((current) => current.map((patient, index) => {
      if (index !== patientIndex) return patient
      const entries = patient.injuryEntries?.length
        ? patient.injuryEntries
        : [{ injuryType: patient.injuryType || '', injuries: patient.injuries || '' }]
      if (entries.length === 1) return syncPatientInjuryEntries(patient, [{ injuryType: '', injuries: '' }])
      return syncPatientInjuryEntries(patient, entries.filter((_, entryPosition) => entryPosition !== entryIndex))
    }))
  }

  const handleFilesChange = (event) => {
    const selectedFiles = Array.from(event.target.files || [])
    setFiles(selectedFiles)
    setFilePreviews(selectedFiles.map((file) => ({ file, url: URL.createObjectURL(file) })))
  }

  const updateInventory = (nextInventory) => {
    setInventory(nextInventory)
    const activeCategory = nextInventory.incidentTypes.find((item) => item.name === category) || nextInventory.incidentTypes[0]
    if (activeCategory) {
      setCategory(activeCategory.name)
      if (!activeCategory.classifications.includes(classification)) setClassification(activeCategory.classifications[0] || '')
    }
  }

  const selectCategory = (name) => {
    setCategory(name)
    setClassification(inventory.incidentTypes.find((item) => item.name === name)?.classifications[0] || '')
  }

  const navItems = [
    { label: 'Dashboard', icon: LayoutDashboard },
    { label: 'Incident Report', icon: ClipboardPlus },
    { label: 'Incidents', icon: ClipboardList },
    { label: 'Inventory', icon: Package },
    { label: 'Team Members', icon: Users },
  ]

  const nextStep = () => setReportStep((current) => Math.min(current + 1, 4))
  const previousStep = () => setReportStep((current) => Math.max(current - 1, 1))
  const cancelReport = () => {
    setReportStep(1)
    setEditingIncidentId(null)
    setIrNumber(getNextSequentialIncidentId(incidentRecords))
    setActiveNav('Dashboard')
  }

  const submitReport = async () => {
    const wasEditing = Boolean(editingIncidentId)
    const existingRecord = wasEditing ? incidentRecords.find((row) => row.id === editingIncidentId) : null
    const finalIrNumber = irNumber.trim() || (wasEditing ? editingIncidentId : getNextSequentialIncidentId(incidentRecords))
    const nowTime = time ? new Date(`1970-01-01T${time}:00`).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''

    let uploadedPhotos = existingRecord?.photoUrls || []
    if (files.length) {
      try {
        const newlyUploaded = await uploadIncidentPhotos(files)
        uploadedPhotos = [...uploadedPhotos, ...newlyUploaded]
      } catch (error) {
        console.warn('Photo upload to Supabase failed, keeping local attachments:', error)
      }
    }

    const report = {
      id: finalIrNumber,
      type: category,
      classification,
      severity,
      date,
      time: nowTime,
      status: existingRecord?.status || 'Active',
      location,
      landmark,
      barangay,
      latitude,
      longitude,
      reporter: reporterName,
      reporterPhone,
      patients: structuredClone(patients),
      responders: responders.filter(Boolean),
      commandCenterOperators: commandCenterOperators.filter(Boolean),
      attachments: files.length ? files.map((file) => file.name) : existingRecord?.attachments || [],
      photoUrls: uploadedPhotos,
      color: incidentColor(category, inventory.incidentTypes),
    }

    const nextRecords = wasEditing
      ? incidentRecords.map((row) => row.id === editingIncidentId ? { ...row, ...report } : row)
      : [report, ...incidentRecords.filter((row) => row.id !== report.id)]

    setIncidentRecords(nextRecords)

    try {
      await upsertIncidentToSupabase(report)
      if (wasEditing && editingIncidentId !== report.id && isUuid(editingIncidentId)) {
        await deleteIncidentFromSupabase(existingRecord)
      }
    } catch (error) {
      console.warn('Supabase upsert failed, kept in local cache:', error)
    }

    setReportSuccessText(`Incident ${report.id} ${wasEditing ? 'updated' : 'created'}`)
    setReportSubmitted(true)
    setEditingIncidentId(null)
    setIrNumber(getNextSequentialIncidentId(nextRecords))
    setReportStep(1)
    setActiveNav('Incidents')
  }

  const editIncident = (record) => {
    setEditingIncidentId(record.id)
    setIrNumber(record.id)
    setCategory(record.type)
    setClassification(record.classification || inventory.incidentTypes.find((item) => item.name === record.type)?.classifications[0] || 'Other')
    setSeverity(record.severity || 'Medium')
    setDate(record.date || new Date().toISOString().slice(0, 10))
    setTime(record.time && record.time.includes('M') ? new Date(`1970-01-01 ${record.time}`).toTimeString().slice(0, 5) : record.time || '10:00')
    setLocation(record.location || '')
    setLandmark(record.landmark || '')
    setBarangay(record.barangay || '')
    setLatitude(record.latitude || DEFAULT_LATITUDE)
    setLongitude(record.longitude || DEFAULT_LONGITUDE)
    setReporterName(record.reporter || '')
    setReporterPhone(record.reporterPhone || '')
    setPatients(record.patients?.length ? structuredClone(record.patients) : [createPatient()])
    setResponders(record.responders?.length ? [...record.responders] : [''])
    setCommandCenterOperators(record.commandCenterOperators?.length ? [...record.commandCenterOperators] : [''])
    setFiles([])
    setFilePreviews([])
    setSelectedIncident(null)
    setReportStep(1)
    setActiveNav('Incident Report')
  }

  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  const isUuid = (value) => UUID_REGEX.test(String(value || ''))

  const deleteIncident = async (record) => {
    if (!window.confirm(`Delete incident ${record.id}? This cannot be undone.`)) return
    setIncidentRecords((current) => current.filter((item) => item.id !== record.id))
    if (selectedIncident?.id === record.id) setSelectedIncident(null)

    if (!isUuid(record.id)) return

    try {
      await deleteIncidentFromSupabase(record)
    } catch (error) {
      console.warn('Supabase delete failed, removed locally:', error)
    }
  }

  const exportMonthly = () => {
    const rows = incidentRecords.filter((row) => row.date?.startsWith(reportMonth))
    if (!rows.length) { window.alert('No incidents were recorded for the selected month.'); return }
    exportIncidentsToExcel(rows, `incident-report-${reportMonth}.xls`)
  }

  const exportYearly = () => {
    const rows = incidentRecords.filter((row) => row.date?.startsWith(`${reportYear}-`))
    if (!rows.length) { window.alert('No incidents were recorded for the selected year.'); return }
    exportIncidentsToExcel(rows, `incident-report-${reportYear}.xls`)
  }

  const exportReport = async () => {
    setIsExporting(true)
    try {
      const attachments = await Promise.all(files.map((file) => new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve({ name: file.name, type: file.type, size: file.size, dataUrl: reader.result })
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })))
      const report = {
        exportedAt: new Date().toISOString(),
        irNumber: irNumber.trim() || getNextSequentialIncidentId(incidentRecords),
        incident: { category, classification, severity, date, time },
        location: { address: location, landmark, barangay, latitude, longitude },
        reporter: { name: reporterName, phone: reporterPhone },
        patients,
        responders: responders.filter(Boolean),
        commandCenterOperators: commandCenterOperators.filter(Boolean),
        attachments,
      }
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `incident-report-${report.irNumber || date || 'export'}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Unable to export incident report', error)
    } finally {
      setIsExporting(false)
    }
  }

  const updateLatitude = (value) => {
    setLatitude(value)
  }

  const updateLongitude = (value) => {
    setLongitude(value)
  }

  const getCurrentLocation = () => {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition((position) => {
      setLatitude(position.coords.latitude.toFixed(6))
      setLongitude(position.coords.longitude.toFixed(6))
    })
  }

  const currentMonthKey = currentDate.toISOString().slice(0, 7)
  const previousMonthDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1)
  const previousMonthKey = `${previousMonthDate.getFullYear()}-${String(previousMonthDate.getMonth() + 1).padStart(2, '0')}`
  const todayKey = currentDate.toISOString().slice(0, 10)
  const periodRecords = dashboardPeriod === 'month'
    ? incidentRecords.filter((record) => record.date?.startsWith(currentMonthKey))
    : incidentRecords
  const previousMonthRecords = incidentRecords.filter((record) => record.date?.startsWith(previousMonthKey))
  const summaryCategoryData = inventory.incidentTypes.map((type) => {
    const labelMap = { 'Fire Incident': 'Fire', 'Medical Assistance': 'Medical', 'Drowning Incident': 'Drowning', 'Vehicular Incident': 'Vehicular', 'Others': 'Others' }
    return {
      label: labelMap[type.name] || type.name,
      value: periodRecords.filter((record) => record.type === type.name).length,
      color: type.color,
    }
  })
  const summaryMax = Math.max(5, ...summaryCategoryData.map((item) => item.value))
  const summaryScaleMax = Math.ceil(summaryMax / 5) * 5
  const summaryTotal = periodRecords.length
  const currentMonthCount = incidentRecords.filter((record) => record.date?.startsWith(currentMonthKey)).length
  const monthChange = previousMonthRecords.length
    ? ((currentMonthCount - previousMonthRecords.length) / previousMonthRecords.length) * 100
    : (currentMonthCount ? 100 : 0)
  const activeIncidentCount = incidentRecords.filter((record) => record.status && record.status !== 'Resolved').length
  const resolvedTodayCount = incidentRecords.filter((record) => record.status === 'Resolved' && record.date === todayKey).length
  const responseTimes = incidentRecords
    .map((record) => Number(record.responseMinutes ?? record.responseTimeMinutes))
    .filter((value) => Number.isFinite(value) && value >= 0)
  const averageResponse = responseTimes.length
    ? (responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length).toFixed(1)
    : null

  const barangayFilterOptions = [...new Set(
    incidentRecords.map((record) => record.barangay).filter(Boolean)
  )]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><FamyMdrrmoLogo /></div>
          <div>
            <strong>Famy<span>MDRRMO</span></strong>
            <small>Command Center</small>
          </div>
        </div>

        <nav>
          {navItems.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={activeNav === label ? 'nav-item active' : 'nav-item'}
              onClick={() => setActiveNav(label)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setActiveNav('Settings')}>
            <Settings size={18} /><span>Settings</span>
          </button>
          <div className="operator" key={adminRecordVersion}>
            <div className="avatar">{systemAdminInitials}</div>
            <div><strong>{systemAdmin?.name || 'No administrator'}</strong><small>{systemAdmin ? 'System Admin' : 'Assign in Settings'}</small></div>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">{currentDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</p>
            <h1>{activeNav === 'Incident Report' ? (editingIncidentId ? 'Edit Incident' : 'Incident Report') : activeNav === 'Incidents' ? 'Incident Records' : activeNav === 'Inventory' ? 'Inventory Management' : activeNav === 'Team Members' ? 'Team Members' : activeNav === 'Settings' ? 'Settings' : 'Incident Dashboard'}</h1>
          </div>
          <div className="topbar-actions">
            <button className="icon-button" aria-label="Notifications"><Bell size={19} /><i /></button>
            {activeNav !== 'Incident Report' && (
              <button
                className="report-button"
                onClick={() => {
                  setEditingIncidentId(null)
                  setIrNumber(getNextSequentialIncidentId(incidentRecords))
                  setReportStep(1)
                  setActiveNav('Incident Report')
                }}
              >
                <Plus size={18} /> Report Incident
              </button>
            )}
          </div>
        </header>

        {/* Remaining JSX unchanged from App_4.jsx */}
        {activeNav === 'Incident Report' ? (
          <section className="report-layout">
            <div className="report-main">
              <div className="report-progress" aria-label="Report progress">
                {[['Incident Details', '1'], ['Location, Reporter & Patients', '2'], ['Photo Documentation, Responder and Command Center Operators', '3'], ['Review, Print and Submit', '4']].map(([label, number], index) => (
                  <div className={`progress-step ${reportStep >= index + 1 ? 'active' : ''} ${reportStep === index + 1 ? 'current' : ''}`} key={number}>
                    <span>{reportStep > index + 1 ? <Check size={14} /> : number}</span>
                    <strong>{label}</strong>
                    {index < 3 && <i />}
                  </div>
                ))}
              </div>

              {reportStep === 1 && (
                <div className="report-card">
                  <div className="report-card-header"><div><h2>Incident Information</h2><p>Select the incident type and provide essential details</p></div><span className="required-note">* Required fields</span></div>
                  <div className="report-card-body">
                    <div className="form-grid incident-date-grid">
                      <label>
                        <span>IR Number <b>*</b></span>
                        <div className="input-with-icon">
                          <input
                            value={irNumber}
                            onChange={(event) => setIrNumber(event.target.value.toUpperCase())}
                            placeholder="INC-2049"
                            aria-label="IR Number"
                          />
                        </div>
                      </label>
                    </div>

                    <label className="field-label">Incident Category <b>*</b></label>
                    <div className="category-grid">
                      {inventory.incidentTypes.map(({ name, color, description: categoryDescription }) => {
                        const Icon = categoryDetails.find((item) => item.name === name)?.icon || ShieldAlert
                        return (
                          <button type="button" key={name} className={`category-option ${category === name ? 'selected' : ''}`} style={{ '--category': color }} onClick={() => selectCategory(name)}>
                            <span className="category-icon"><Icon size={20} /></span>
                            <span><strong>{name}</strong><small>{categoryDescription || 'Incident classification'}</small></span>
                            {category === name && <i className="category-check"><Check size={12} /></i>}
                          </button>
                        )
                      })}
                    </div>

                    <div className="form-grid incident-date-grid">
                      <label><span>Date <b>*</b></span><div className="input-with-icon"><CalendarDays size={16} /><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div></label>
                      <label><span>Time <b>*</b></span><div className="input-with-icon"><Clock3 size={16} /><input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></div></label>
                    </div>

                    <div className="incident-map-section">
                      <div className="incident-map-heading">
                        <div><span>Pin Incident Location <b>*</b></span><small>Click or drag the marker to set the exact position</small></div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setGoogleMapTypeId((prev) => (prev === 'roadmap' ? 'hybrid' : 'roadmap'))}
                          >
                            <Layers size={14} /> {googleMapTypeId === 'roadmap' ? 'Satellite / Hybrid' : 'Map view'}
                          </button>
                          <button type="button" onClick={getCurrentLocation}><Crosshair size={14} /> Use current location</button>
                        </div>
                      </div>
                      <div className="leaflet-map-wrap">
                        <PinLocationGoogleMap
                          latitude={latitude}
                          longitude={longitude}
                          color={incidentColor(category, inventory.incidentTypes)}
                          onSelect={(lat, lng) => {
                            setLatitude(lat.toFixed(6))
                            setLongitude(lng.toFixed(6))
                          }}
                        />
                      </div>
                    </div>

                    <div className="coordinate-grid">
                      <label><span>Latitude</span><input type="number" step="0.000001" value={latitude} onChange={(event) => updateLatitude(event.target.value)} /></label>
                      <label><span>Longitude</span><input type="number" step="0.000001" value={longitude} onChange={(event) => updateLongitude(event.target.value)} /></label>
                    </div>

                    <div className="form-grid location-grid-step-one">
                      <label><span>Location <b>*</b></span><div className="input-with-icon"><MapPin size={16} /><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Street address or nearest building" /></div></label>
                      <label><span>Landmark <b>*</b></span><div className="input-with-icon"><Navigation size={16} /><input value={landmark} onChange={(event) => setLandmark(event.target.value)} placeholder="Nearby landmark" /></div></label>
                    </div>

                    <div className="form-grid">
                      <label><span>Classification <b>*</b></span><select value={classification} onChange={(event) => setClassification(event.target.value)}>{(inventory.incidentTypes.find((item) => item.name === category)?.classifications || []).map((item) => <option key={item}>{item}</option>)}</select></label>
                      <label><span>Severity Level <b>*</b></span><select value={severity} onChange={(event) => setSeverity(event.target.value)}><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></label>
                    </div>
                  </div>
                </div>
              )}

              {reportStep === 2 && (
                <div className="report-card">
                  <div className="report-card-header"><div><h2>Reporter & Patient Information</h2><p>Add all patients and record their medical assessment</p></div><span className="required-note">* Required fields</span></div>
                  <div className="report-card-body">
                    <div className="section-divider"><UserRound size={16} /><strong>Reporter Information</strong></div>
                    <div className="form-grid">
                      <label><span>Reporter Name <b>*</b></span><div className="input-with-icon"><UserRound size={16} /><input value={reporterName} onChange={(event) => setReporterName(event.target.value)} placeholder="Full name" /></div></label>
                      <label><span>Contact Number</span><div className="input-with-icon"><Phone size={16} /><input value={reporterPhone} onChange={(event) => setReporterPhone(event.target.value)} placeholder="09XX XXX XXXX" /></div></label>
                    </div>

                    <div className="patient-heading">
                      <div><UserRound size={16} /><strong>Patient Information</strong><span>{patients.length} patient{patients.length === 1 ? '' : 's'}</span></div>
                      <button type="button" className="add-patient-button" onClick={addPatient}><Plus size={15} /> Add Patient</button>
                    </div>

                    {patients.map((patient, patientIndex) => (
                      <section className="patient-card" key={patientIndex}>
                        <div className="patient-card-header">
                          <div><span>Patient {patientIndex + 1}</span><strong>{patient.name || 'Unnamed patient'}</strong></div>
                          {patients.length > 1 && <button type="button" className="remove-patient-button" onClick={() => removePatient(patientIndex)}><X size={14} /> Remove</button>}
                        </div>

                        <div className="patient-content">
                          <div className="patient-fields">
                            <div className="form-grid">
                              <label><span>Patient Name <b>*</b></span><input value={patient.name} onChange={(event) => updatePatient(patientIndex, 'name', event.target.value)} placeholder="Full name" /></label>
                              <label><span>Age <b>*</b></span><input type="number" min="0" max="120" value={patient.age} onChange={(event) => updatePatient(patientIndex, 'age', event.target.value)} placeholder="Age" /></label>
                              <label><span>Gender <b>*</b></span><select value={patient.gender} onChange={(event) => updatePatient(patientIndex, 'gender', event.target.value)}><option>Male</option><option>Female</option></select></label>
                            </div>
                            <label className="single-field"><span>Address <b>*</b></span><div className="input-with-icon"><MapPin size={16} /><input value={patient.address} onChange={(event) => updatePatient(patientIndex, 'address', event.target.value)} placeholder="Patient home address" /></div></label>
                            <div className="injury-entries-heading">
                              <span>Injuries / Complaints</span>
                              <button type="button" className="add-injury-button" onClick={() => addInjuryEntry(patientIndex)}><Plus size={14} /> Add Injury</button>
                            </div>
                            <div className="injury-entries-list">
                              {(patient.injuryEntries?.length ? patient.injuryEntries : [{ injuryType: patient.injuryType || '', injuries: patient.injuries || '' }]).map((entry, entryIndex) => (
                                <div className="injury-entry-row" key={entryIndex}>
                                  <label>
                                    <span>Standard injury / complaint</span>
                                    <select value={entry.injuryType || ''} onChange={(event) => updateInjuryEntry(patientIndex, entryIndex, 'injuryType', event.target.value)}>
                                      <option value="">Select from inventory</option>
                                      {entry.injuryType && !inventory.injuries.some((item) => item.name === entry.injuryType) && <option>{entry.injuryType}</option>}
                                      {inventory.injuries.map((item) => <option key={item.id}>{item.name}</option>)}
                                    </select>
                                  </label>
                                  <label className="injury-description">
                                    <span>Injury details</span>
                                    <textarea value={entry.injuries || ''} onChange={(event) => updateInjuryEntry(patientIndex, entryIndex, 'injuries', event.target.value)} placeholder="Describe visible injuries, pain, symptoms, or complaints" />
                                  </label>
                                  <button
                                    type="button"
                                    className="remove-injury-button"
                                    onClick={() => removeInjuryEntry(patientIndex, entryIndex)}
                                    disabled={(patient.injuryEntries?.length || 1) === 1}
                                    aria-label={`Remove injury ${entryIndex + 1}`}
                                  ><X size={14} /> Remove</button>
                                </div>
                              ))}
                            </div>

                            <div className="hospitalization-row">
                              <label><span>Hospitalized <b>*</b></span><select value={patient.hospitalized} onChange={(event) => updatePatient(patientIndex, 'hospitalized', event.target.value)}><option>No</option><option>Yes</option></select></label>
                              {patient.hospitalized === 'Yes' && <label><span>Hospital <b>*</b></span><select value={patient.hospital} onChange={(event) => updatePatient(patientIndex, 'hospital', event.target.value)}><option value="">Select hospital</option>{patient.hospital && !inventory.hospitals.some((item) => item.name === patient.hospital) && <option>{patient.hospital}</option>}{inventory.hospitals.map((item) => <option key={item.id}>{item.name}</option>)}</select></label>}
                            </div>

                            <div className="assessment-divider"><HeartPulse size={15} /><strong>Medical Assessment</strong></div>
                            <label className="text-area-label"><span>Assessment / Notes</span><textarea value={patient.assessment} onChange={(event) => updatePatient(patientIndex, 'assessment', event.target.value)} placeholder="Level of consciousness, symptoms, interventions, and observations" /></label>
                            <div className="vitals-grid">
                              <label><span>BP (mmHg)</span><input value={patient.bloodPressure} onChange={(event) => updatePatient(patientIndex, 'bloodPressure', event.target.value)} placeholder="120/80" /></label>
                              <label><span>PR (bpm)</span><input type="number" value={patient.pulseRate} onChange={(event) => updatePatient(patientIndex, 'pulseRate', event.target.value)} placeholder="72" /></label>
                              <label><span>SpO₂ (%)</span><input type="number" min="0" max="100" value={patient.spo2} onChange={(event) => updatePatient(patientIndex, 'spo2', event.target.value)} placeholder="98" /></label>
                              <label><span>Respiratory Rate</span><input type="number" value={patient.respiratoryRate} onChange={(event) => updatePatient(patientIndex, 'respiratoryRate', event.target.value)} placeholder="16" /></label>
                              <label><span>Temperature (°C)</span><input type="number" step="0.1" value={patient.temperature} onChange={(event) => updatePatient(patientIndex, 'temperature', event.target.value)} placeholder="36.5" /></label>
                            </div>
                          </div>

                          <div className="body-column">
                            <div className="body-column-heading"><strong>Pin Injuries</strong><button type="button" onClick={() => clearInjuryPins(patientIndex)}>Clear pins</button></div>
                            <WholeBodyModel
                              pins={patient.injuryPins}
                              activeSide={patient.activeBodySide}
                              onSideChange={(side) => updatePatient(patientIndex, 'activeBodySide', side)}
                              onAddPin={(pin) => addInjuryPin(patientIndex, pin)}
                              gender={patient.gender}
                            />
                          </div>
                        </div>
                      </section>
                    ))}
                  </div>
                </div>
              )}

              {reportStep === 3 && (
                <div className="report-card">
                  <div className="report-card-header"><div><h2>Photo Documentation & Personnel</h2><p>Attach evidence, then list responders and command center operators</p></div><span className="required-note">* Required fields</span></div>
                  <div className="report-card-body">
                    <section className="documentation-section" aria-labelledby="photo-documentation-title">
                      <div className="documentation-section-heading"><div><h3 id="photo-documentation-title">Photo Documentation</h3><p>Attach incident evidence photos or documents</p></div></div>
                      <label className="upload-zone"><input type="file" multiple accept="image/*,.pdf" onChange={handleFilesChange} /><UploadCloud size={24} /><strong>{files.length ? `${files.length} file(s) selected` : 'Add photos or documents'}</strong><small>PNG, JPG or PDF · Max 10 MB each</small></label>
                    </section>

                    <section className="documentation-section" aria-labelledby="responders-title">
                      <div className="documentation-section-heading"><div><h3 id="responders-title">Responders</h3><p>List each responder assigned to this incident</p></div><button type="button" className="add-roster-button" onClick={() => addRosterEntry(setResponders)}><Plus size={15} /> Add Responder</button></div>
                      <div className="roster-list">
                        {responders.map((responder, index) => (
                          <div className="roster-row" key={`responder-${index}`}>
                            <label><span>Responder {index + 1} <b>*</b></span><div className="input-with-icon roster-select"><UserRound size={16} /><select value={responder} onChange={(event) => updateRosterEntry(setResponders, index, event.target.value)} aria-label={`Responder ${index + 1}`}><option value="">Select a team member</option>{teamMembersForAdmin.map((member) => <option key={member.id || member.name} value={member.name}>{member.name}{member.role ? ` — ${member.role}` : ''}</option>)}</select></div></label>
                            <button type="button" className="remove-roster-button" onClick={() => removeRosterEntry(setResponders, index)} disabled={responders.length === 1} aria-label={`Remove responder ${index + 1}`}><X size={15} /> Remove</button>
                          </div>
                        ))}
                      </div>
                    </section>

                    <section className="documentation-section operator-section" aria-labelledby="operators-title">
                      <div className="documentation-section-heading"><div><h3 id="operators-title">Command Center Operators</h3><p>List each operator coordinating this incident</p></div><button type="button" className="add-roster-button" onClick={() => addRosterEntry(setCommandCenterOperators)}><Plus size={15} /> Add Operator</button></div>
                      <div className="roster-list">
                        {commandCenterOperators.map((operator, index) => (
                          <div className="roster-row" key={`operator-${index}`}>
                            <label><span>Operator {index + 1} <b>*</b></span><div className="input-with-icon roster-select"><UserRound size={16} /><select value={operator} onChange={(event) => updateRosterEntry(setCommandCenterOperators, index, event.target.value)} aria-label={`Operator ${index + 1}`}><option value="">Select a team member</option>{teamMembersForAdmin.map((member) => <option key={member.id || member.name} value={member.name}>{member.name}{member.role ? ` — ${member.role}` : ''}</option>)}</select></div></label>
                            <button type="button" className="remove-roster-button" onClick={() => removeRosterEntry(setCommandCenterOperators, index)} disabled={commandCenterOperators.length === 1} aria-label={`Remove operator ${index + 1}`}><X size={15} /> Remove</button>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              )}

              {reportStep === 4 && (
                <div className="report-card">
                  <div className="report-card-header"><div><h2>Review Incident Report</h2><p>Confirm the details before submitting</p></div><div className="review-actions"><button type="button" className="secondary-button" onClick={() => window.print()}><Printer size={15} /> Print / Save PDF</button><button type="button" className="secondary-button" onClick={exportReport} disabled={isExporting}><Download size={15} /> {isExporting ? 'Exporting…' : 'Export JSON'}</button></div></div>
                  <div className="report-card-body review-body">
                    <div className="review-section"><div className="review-title"><strong>Incident Details</strong><button type="button" onClick={() => setReportStep(1)}>Edit</button></div><dl><div><dt>IR Number</dt><dd>{irNumber || getNextSequentialIncidentId(incidentRecords)}</dd></div><div><dt>Category</dt><dd>{category}</dd></div><div><dt>Classification</dt><dd>{classification}</dd></div><div><dt>Severity</dt><dd><span className={`severity ${severity.toLowerCase()}`}>{severity}</span></dd></div></dl></div>
                    <div className="review-section"><div className="review-title"><strong>Location & Reporter</strong><button type="button" onClick={() => setReportStep(1)}>Edit</button></div><dl><div><dt>Location</dt><dd>{location || 'Not provided'}</dd></div><div><dt>Landmark</dt><dd>{landmark || 'Not provided'}</dd></div><div><dt>Barangay</dt><dd>{barangay || 'Not provided'}</dd></div><div><dt>Date & Time</dt><dd>{date} at {time}</dd></div><div><dt>Coordinates</dt><dd>{latitude}, {longitude}</dd></div><div><dt>Reporter</dt><dd>{reporterName || 'Not provided'}{reporterPhone ? ` · ${reporterPhone}` : ''}</dd></div></dl><ReviewLocationMap latitude={latitude} longitude={longitude} color={incidentColor(category, inventory.incidentTypes)} /></div>
                    <div className="review-section"><div className="review-title"><strong>Patients ({patients.length})</strong><button type="button" onClick={() => setReportStep(2)}>Edit</button></div>{patients.map((patient, index) => (
                      <dl className="patient-review" key={index}>
                        <div><dt>Patient {index + 1}</dt><dd>{patient.name || 'Not provided'} · Age {patient.age || '—'} · {patient.gender || '—'}</dd></div>
                        <div><dt>Address</dt><dd>{patient.address || 'Not provided'}</dd></div>
                        <div><dt>Hospitalized</dt><dd>{patient.hospitalized === 'Yes' ? `Yes · ${patient.hospital || 'Hospital not selected'}` : 'No'}</dd></div>
                        <div><dt>Injuries</dt><dd>{[patient.injuryType, patient.injuries].filter(Boolean).join(' · ') || 'Not provided'}{patient.injuryPins.length ? ` · ${patient.injuryPins.length} body pin(s)` : ''}</dd></div>
                        <div><dt>Vitals</dt><dd>BP {patient.bloodPressure || '—'} · PR {patient.pulseRate || '—'} bpm · SpO₂ {patient.spo2 || '—'}% · RR {patient.respiratoryRate || '—'} · Temp {patient.temperature || '—'}°C</dd></div>
                        <div><dt>Assessment</dt><dd>{patient.assessment || 'Not provided'}</dd></div>
                        <div className="wide"><dt>Pinned injury locations</dt><dd>{patient.injuryPins.length ? patient.injuryPins.map((pin, pinIndex) => `${pinIndex + 1}. ${pin.side} (${pin.x}%, ${pin.y}%)`).join(' · ') : 'No body pins added'}</dd></div>
                        <div className="wide"><ReviewBodyPins patient={patient} /></div>
                      </dl>
                    ))}</div>
                    <div className="review-section"><div className="review-title"><strong>Responders & Command Center Operators</strong><button type="button" onClick={() => setReportStep(3)}>Edit</button></div><dl><div className="wide"><dt>Responders</dt><dd>{responders.filter(Boolean).join(', ') || 'Not provided'}</dd></div><div className="wide"><dt>Command Center Operators</dt><dd>{commandCenterOperators.filter(Boolean).join(', ') || 'Not provided'}</dd></div><div className="wide"><dt>Uploaded documentation ({files.length})</dt><dd>{files.length ? <div className="review-attachments">{filePreviews.map(({ file, url }) => file.type.startsWith('image/') ? <a className="review-attachment image-attachment" href={url} target="_blank" rel="noreferrer" key={`${file.name}-${file.lastModified}`}><img src={url} alt={`Uploaded evidence: ${file.name}`} /><span>{file.name}</span></a> : <a className="review-attachment document-attachment" href={url} target="_blank" rel="noreferrer" key={`${file.name}-${file.lastModified}`}><span className="document-preview">PDF</span><span>{file.name}<small>{(file.size / 1024 / 1024).toFixed(2)} MB</small></span></a>)}</div> : 'No files attached'}</dd></div></dl></div>
                  </div>
                </div>
              )}

              <div className="report-footer"><button type="button" className="secondary-button" onClick={reportStep === 1 ? cancelReport : previousStep}><ArrowLeft size={16} />{reportStep === 1 ? 'Cancel' : 'Previous'}</button>{reportStep < 4 ? <button type="button" className="primary-button" onClick={nextStep}>Continue <ArrowRight size={16} /></button> : <button type="button" className="primary-button" onClick={submitReport}><Send size={16} /> {editingIncidentId ? 'Save Changes' : 'Submit Report'}</button>}</div>
            </div>

            <aside className="report-aside">
              <div className="guideline-card"><div className="guideline-title"><ShieldAlert size={18} /><strong>Reporting Guidelines</strong></div><ul><li><Check size={13} /> Use precise location details</li><li><Check size={13} /> Report immediate safety risks</li><li><Check size={13} /> Include accurate contact information</li><li><Check size={13} /> Do not add unverified information</li></ul></div>
              <div className="quick-card"><span>Emergency?</span><strong>Call 911</strong><small>For life-threatening situations</small></div>
            </aside>
          </section>
        ) : activeNav === 'Inventory' ? (
          <InventoryTab inventory={inventory} onInventoryChange={updateInventory} />
        ) : activeNav === 'Team Members' ? (
          <TeamMembersTab />
        ) : activeNav === 'Settings' ? (
          <SettingsTab onAdminChange={(destination) => {
            setAdminRecordVersion((current) => current + 1)
            if (destination === 'Team Members') setActiveNav('Team Members')
          }} />
        ) : activeNav === 'Incidents' ? (
          <section className="incident-records-page">
            <div className="incident-page-intro"><div><h2>All recorded incidents</h2><p>Search, review, update, and export your incident records.</p></div><span className="record-count">{incidentRecords.length} record{incidentRecords.length === 1 ? '' : 's'}</span></div>

            <section className="panel export-panel" aria-labelledby="export-heading">
              <div className="export-panel-title"><FileSpreadsheet size={19} /><div><h2 id="export-heading">Export Excel reports</h2><p>Download Excel-compatible .xls reports for an individual incident or a reporting period.</p></div></div>
              <div className="export-options">
                <div className="export-option"><strong>Monthly report</strong><label><span>Month</span><input type="month" value={reportMonth} onChange={(event) => setReportMonth(event.target.value)} /></label><button type="button" className="secondary-button" onClick={exportMonthly}><Download size={15} /> Export month</button></div>
                <div className="export-option"><strong>Yearly report</strong><label><span>Year</span><input type="number" min="2000" max="2100" value={reportYear} onChange={(event) => setReportYear(event.target.value)} /></label><button type="button" className="secondary-button" onClick={exportYearly}><Download size={15} /> Export year</button></div>
              </div>
            </section>
            <section className="panel incidents-panel records-panel">
              <div className="panel-header table-header"><div><h2>Incident register</h2><p>Individual Excel export is available in each row's actions.</p></div><div className="table-actions"><label className="search-box"><Search size={16} /><input aria-label="Search all incidents" placeholder="Search ID, type, location…" value={incidentSearch} onChange={(event) => setIncidentSearch(event.target.value)} /></label></div></div>
              <div className="filters">{['All', 'Active', 'Responding', 'Resolved'].map((filter) => <button key={filter} className={activeFilter === filter ? 'filter active' : 'filter'} onClick={() => setActiveFilter(filter)}>{filter}</button>)}</div>
              <div className="table-wrap"><table className="records-table"><thead><tr><th>INCIDENT</th><th>TYPE / CLASSIFICATION</th><th>LOCATION</th><th>REPORTED BY</th><th>DATE & TIME</th><th>SEVERITY</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
                {incidentRecords.filter((row) => (activeFilter === 'All' || row.status === activeFilter) && `${row.id} ${row.type} ${row.classification || ''} ${row.location} ${row.reporter}`.toLowerCase().includes(incidentSearch.toLowerCase())).map((row) => (
                  <tr key={row.id}><td><strong>{row.id}</strong></td><td><span className="type-cell"><i style={{ background: incidentColor(row.type, inventory.incidentTypes) }} /><span>{row.type}<small className="record-subtext">{row.classification || 'No classification'}</small></span></span></td><td>{row.location || '—'}<small className="record-subtext">{row.barangay || ''}</small></td><td>{row.reporter || '—'}</td><td>{row.date || '—'}<small className="record-subtext">{row.time || ''}</small></td><td><span className={`severity ${(row.severity || 'medium').toLowerCase()}`}>{row.severity || '—'}</span></td><td><span className={`status ${(row.status || 'active').toLowerCase()}`}>{row.status || 'Active'}</span></td><td><div className="record-actions"><button type="button" aria-label={`View ${row.id}`} title="View details" onClick={() => setSelectedIncident(row)}><Eye size={16} /></button><button type="button" aria-label={`Edit ${row.id}`} title="Edit incident" onClick={() => editIncident(row)}><Pencil size={15} /></button><button type="button" aria-label={`Export ${row.id} to Excel`} title="Export Excel" onClick={() => exportIncidentsToExcel([row], `${row.id}-report.xls`)}><FileSpreadsheet size={15} /></button><button type="button" className="delete-action" aria-label={`Delete ${row.id}`} title="Delete incident" onClick={() => deleteIncident(row)}><Trash2 size={15} /></button></div></td></tr>
                ))}
                {!incidentRecords.some((row) => (activeFilter === 'All' || row.status === activeFilter) && `${row.id} ${row.type} ${row.classification || ''} ${row.location} ${row.reporter}`.toLowerCase().includes(incidentSearch.toLowerCase())) && <tr><td className="empty-records" colSpan="8">No matching incident records.</td></tr>}
              </tbody></table></div>
            </section>
          </section>
        ) : (
          <>
            <section className="stats-grid">
              <article className="stat-card"><div className="stat-icon blue"><AlertTriangle size={20} /></div><div><p>Total Incidents</p><strong>{incidentRecords.length}</strong><small><b>{monthChange >= 0 ? '+' : ''}{monthChange.toFixed(1)}%</b> from last month</small></div></article>
              <article className="stat-card"><div className="stat-icon red"><Flame size={20} /></div><div><p>Active Incidents</p><strong>{activeIncidentCount}</strong><small><b className="red-text">{incidentRecords.filter((record) => record.status !== 'Resolved' && record.severity === 'Critical').length} critical</b> need attention</small></div></article>
              <article className="stat-card"><div className="stat-icon green"><CheckCircle2 size={20} /></div><div><p>Resolved Today</p><strong>{resolvedTodayCount}</strong><small><b>{incidentRecords.length ? `${Math.round((incidentRecords.filter((record) => record.status === 'Resolved').length / incidentRecords.length) * 100)}%` : '0%'}</b> resolution rate</small></div></article>
              <article className="stat-card"><div className="stat-icon amber"><Clock3 size={20} /></div><div><p>Avg. Response</p><strong>{averageResponse ?? '—'}{averageResponse ? <span> min</span> : null}</strong><small>{averageResponse ? 'Based on latest data' : 'No data yet'}</small></div></article>
            </section>

            <section className="dashboard-grid">
              <article className="panel map-panel">
                <div className="panel-header">
                  <div><h2>Incident Map</h2><p>Live incident locations</p></div>
                  <label className="map-filter"><span className="sr-only">Filter by barangay</span>
                    <select value={mapBarangayFilter} onChange={(event) => setMapBarangayFilter(event.target.value)}>
                      <option value="All">All barangays</option>
                      {barangayFilterOptions.map((barangayName) => (
                        <option key={barangayName} value={barangayName}>{barangayName}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <DashboardIncidentMap incidents={incidentRecords.filter((incident) => mapBarangayFilter === 'All' || incident.barangay === mapBarangayFilter)} onSelectIncident={(incident) => { setSelectedIncident(incident); setActiveNav('Incidents') }} incidentTypes={inventory.incidentTypes} />
              </article>

              <article className="panel summary-panel">
                <div className="panel-header"><div><h2>Incident Summary</h2><p>Incidents by category</p></div><label className="map-filter"><span className="sr-only">Summary period</span><select value={dashboardPeriod} onChange={(event) => setDashboardPeriod(event.target.value)}><option value="month">This Month</option><option value="all">All Time</option></select><ChevronDown size={15} aria-hidden="true" /></label></div>
                <div className="chart-wrap">
                  <div className="y-axis"><span>{summaryScaleMax}</span><span>{summaryScaleMax * 0.75}</span><span>{summaryScaleMax * 0.5}</span><span>{summaryScaleMax * 0.25}</span><span>0</span></div>
                  <div className="bar-chart">
                    {[0, 1, 2, 3, 4].map((n) => <i key={n} className="grid-line" />)}
                    {summaryCategoryData.map((item) => (
                      <div className="bar-column" key={item.label}>
                        <div className="bar-value" style={{ height: `${item.value ? Math.max(8, (item.value / summaryScaleMax) * 100) : 0}%`, background: item.color }}><span>{item.value}</span></div>
                        <small>{item.label}</small>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="summary-total"><div><span>Total incidents</span><strong>{summaryTotal}</strong></div><div className="trend">{monthChange >= 0 ? '↗' : '↘'} {monthChange >= 0 ? '+' : ''}{monthChange.toFixed(1)}%</div></div>
              </article>
            </section>

            <section className="panel incidents-panel">
              <div className="panel-header table-header">
                <div><h2>Recent Incidents</h2><p>Latest reported incidents</p></div>
                <div className="table-actions">
                  <div className="search-box"><Search size={16} /><input aria-label="Search incidents" placeholder="Search incidents" value={incidentSearch} onChange={(event) => setIncidentSearch(event.target.value)} /></div>
                  <button className="select-button" onClick={() => setActiveNav('Incidents')}>View all <ChevronDown size={15} /></button>
                </div>
              </div>
              <div className="filters">
                {['All', 'Active', 'Responding', 'Resolved'].map((filter) => <button key={filter} className={activeFilter === filter ? 'filter active' : 'filter'} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>INCIDENT</th><th>TYPE</th><th>LOCATION</th><th>REPORTED BY</th><th>TIME</th><th>STATUS</th><th /></tr></thead>
                  <tbody>
                    {incidentRecords.filter((row) => (activeFilter === 'All' || row.status === activeFilter) && `${row.id} ${row.type} ${row.location} ${row.reporter}`.toLowerCase().includes(incidentSearch.toLowerCase())).slice(0, 5).map((row) => (
                      <tr key={row.id}>
                        <td><strong>{row.id}</strong></td>
                        <td><span className="type-cell"><i style={{ background: incidentColor(row.type, inventory.incidentTypes) }} />{row.type}</span></td>
                        <td>{row.location}</td><td>{row.reporter}</td><td>{row.time}</td>
                        <td><span className={`status ${row.status.toLowerCase()}`}>{row.status}</span></td>
                        <td><button className="row-action" aria-label={`View ${row.id}`} onClick={() => { setSelectedIncident(row); setActiveNav('Incidents') }}><MoreHorizontal size={18} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {selectedIncident && <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setSelectedIncident(null) }}><section className="incident-detail-modal" role="dialog" aria-modal="true" aria-labelledby="incident-detail-title"><header><div><span className="detail-kicker">INCIDENT DETAILS</span><h2 id="incident-detail-title">{selectedIncident.id}</h2></div><button type="button" className="modal-close" aria-label="Close incident details" onClick={() => setSelectedIncident(null)}><X size={19} /></button></header><div className="detail-category"><i style={{ background: selectedIncident.color || incidentColor(selectedIncident.type) }} /><strong>{selectedIncident.type}</strong><span className={`status ${(selectedIncident.status || 'active').toLowerCase()}`}>{selectedIncident.status || 'Active'}</span></div><dl className="incident-detail-grid"><div><dt>Classification</dt><dd>{selectedIncident.classification || '—'}</dd></div><div><dt>Severity</dt><dd>{selectedIncident.severity || '—'}</dd></div><div><dt>Date & time</dt><dd>{selectedIncident.date || '—'} {selectedIncident.time ? `· ${selectedIncident.time}` : ''}</dd></div><div><dt>Location</dt><dd>{selectedIncident.location || '—'}</dd></div><div><dt>Landmark / Barangay</dt><dd>{[selectedIncident.landmark, selectedIncident.barangay].filter(Boolean).join(' · ') || '—'}</dd></div><div><dt>Coordinates</dt><dd>{selectedIncident.latitude || '—'}, {selectedIncident.longitude || '—'}</dd></div><div><dt>Reporter</dt><dd>{selectedIncident.reporter || '—'} {selectedIncident.reporterPhone ? `· ${selectedIncident.reporterPhone}` : ''}</dd></div></dl><div className="detail-lists"><div><strong>Patients ({selectedIncident.patients?.length || 0})</strong>{selectedIncident.patients?.length ? selectedIncident.patients.map((patient, index) => <article className="detail-patient" key={`${patient.name}-${index}`}><strong>{patient.name || `Patient ${index + 1}`} · {patient.age || 'Age not recorded'} · {patient.gender || '—'}</strong><p>Address: {patient.address || '—'}</p><p>Hospitalized: {patient.hospitalized === 'Yes' ? `Yes · ${patient.hospital || 'Hospital not selected'}` : 'No'}</p><p>Injuries / complaints: {patient.injuries || '—'}</p><p>Assessment: {patient.assessment || '—'}</p><p>Vitals: BP {patient.bloodPressure || '—'} · PR {patient.pulseRate || '—'} · SpO₂ {patient.spo2 || '—'} · RR {patient.respiratoryRate || '—'} · Temp {patient.temperature || '—'}°C</p><p>Injury pins: {patient.injuryPins?.length ? patient.injuryPins.map((pin) => `${pin.side} (${pin.x}%, ${pin.y}%)`).join(', ') : 'None'}</p></article>) : <p>No patient details recorded.</p>}</div><div><strong>Responders</strong><p>{selectedIncident.responders?.join(', ') || 'None recorded'}</p></div><div><strong>Command center operators</strong><p>{selectedIncident.commandCenterOperators?.join(', ') || 'None recorded'}</p></div><div><strong>Attachments</strong><p>{selectedIncident.attachments?.join(', ') || 'None recorded'}</p></div></div><footer><button type="button" className="secondary-button" onClick={() => exportIncidentsToExcel([selectedIncident], `${selectedIncident.id}-report.xls`)}><FileSpreadsheet size={15} /> Export Excel</button><button type="button" className="primary-button" onClick={() => editIncident(selectedIncident)}><Pencil size={15} /> Edit incident</button></footer></section></div>}
        {reportSubmitted && <div className="success-toast" role="status"><CheckCircle2 size={18} /><span><strong>{reportSuccessText}</strong><small>The incident record was saved locally.</small></span><button type="button" aria-label="Dismiss" onClick={() => setReportSubmitted(false)}><X size={15} /></button></div>}
      </main>
    </div>
  )
}

export default App
