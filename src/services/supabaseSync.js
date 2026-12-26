import imageCompression from 'browser-image-compression'
import { supabase } from '../supabaseClient'

const BUCKET = 'incident-photos'
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const isUuid = (value) => UUID_REGEX.test(String(value || ''))

function buildIncidentTitle(report) {
  if (report.title && String(report.title).trim()) {
    return String(report.title).trim()
  }
  const parts = [report.type, report.classification, report.location].filter(Boolean)
  return parts.join(' - ') || report.id || 'Incident Report'
}

export async function uploadIncidentPhotos(files = []) {
  if (!supabase || !files.length) return []

  const uploaded = []
  for (const file of files) {
    const isImage = file.type?.startsWith('image/')
    let payload = file
    let ext = file.name.split('.').pop() || 'bin'

    if (isImage) {
      payload = await imageCompression(file, {
        maxSizeMB: 0.35,
        maxWidthOrHeight: 1600,
        useWebWorker: true,
        fileType: 'image/jpeg',
      })
      ext = 'jpg'
    }

    const path = `reports/${Date.now()}-${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, payload, {
        contentType: isImage ? 'image/jpeg' : file.type || 'application/octet-stream',
        cacheControl: '31536000',
        upsert: false,
      })

    if (error) throw error
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
    uploaded.push({ name: file.name, path, url: data.publicUrl })
  }
  return uploaded
}

export async function fetchIncidentsFromSupabase() {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('incident_reports')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []).map((row) => ({
    id: row.incident_code || row.id,
    supabaseId: row.id,
    title: row.title || '',
    type: row.type || 'Others',
    classification: row.classification || '',
    severity: row.severity || 'Medium',
    date: row.date || '',
    time: row.time || '',
    status: row.status || 'Active',
    location: row.location || '',
    landmark: row.landmark || '',
    barangay: row.barangay || '',
    latitude: row.latitude ?? '',
    longitude: row.longitude ?? '',
    reporter: row.reporter || '',
    reporterPhone: row.reporter_phone || '',
    patients: row.patients || [],
    responders: row.responders || [],
    commandCenterOperators: row.command_center_operators || [],
    attachments: row.attachments || [],
    photoUrls: row.photo_urls || [],
    color: row.color || '#64748b',
  }))
}

export async function upsertIncidentToSupabase(report) {
  if (!supabase) return
  const payload = {
    title: buildIncidentTitle(report),
    type: report.type,
    classification: report.classification,
    severity: report.severity,
    date: report.date,
    time: report.time,
    status: report.status,
    location: report.location,
    landmark: report.landmark,
    barangay: report.barangay,
    latitude: report.latitude,
    longitude: report.longitude,
    reporter: report.reporter,
    reporter_phone: report.reporterPhone,
    patients: report.patients || [],
    responders: report.responders || [],
    command_center_operators: report.commandCenterOperators || [],
    attachments: report.attachments || [],
    photo_urls: report.photoUrls || [],
    color: report.color,
  }

  const existingUuid = isUuid(report.supabaseId)
    ? report.supabaseId
    : isUuid(report.uuid)
      ? report.uuid
      : isUuid(report.id)
        ? report.id
        : null

  if (existingUuid) {
    payload.id = existingUuid
  }

  const query = existingUuid
    ? supabase.from('incident_reports').upsert(payload, { onConflict: 'id' }).select().single()
    : supabase.from('incident_reports').insert(payload).select().single()

  const { data, error } = await query
  if (error) throw error
  return data
}

export async function deleteIncidentFromSupabase(record) {
  if (!supabase) return
  const paths = (record.photoUrls || []).map((item) => item.path).filter(Boolean)
  if (paths.length) {
    await supabase.storage.from(BUCKET).remove(paths)
  }

  const targetId = isUuid(record.supabaseId)
    ? record.supabaseId
    : isUuid(record.id)
      ? record.id
      : null

  if (!targetId) return

  const { error } = await supabase.from('incident_reports').delete().eq('id', targetId)
  if (error) throw error
}
