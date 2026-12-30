import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { DB_MODE, UPLOADS_DIR, db } from './db.js'
import { generateId } from './auth.js'

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || ''
const BUCKET_NAME = process.env.SUPABASE_STORAGE_BUCKET || 'swastik-docs'

const supabase =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
    : null

export const STORAGE_MODE = supabase
  ? 'supabase-storage'
  : DB_MODE === 'postgres'
    ? 'postgres-bytea'
    : 'local-disk'

let bucketEnsured = false

export async function ensurePrivateBucket() {
  if (!supabase || bucketEnsured) return
  const { data: buckets, error } = await supabase.storage.listBuckets()
  if (!error && Array.isArray(buckets) && !buckets.some((b) => b.name === BUCKET_NAME)) {
    await supabase.storage.createBucket(BUCKET_NAME, {
      public: false,
      fileSizeLimit: 4 * 1024 * 1024,
      allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
    })
  }
  bucketEnsured = true
}

function buildStorageKey(file) {
  const ext = path.extname(file.originalname || '').toLowerCase() || '.bin'
  const safeExt = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.bin'
  return `${generateId('file')}${safeExt}`
}

function assertValidFileSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    const err = new Error('Uploaded file is empty or corrupted')
    err.status = 400
    throw err
  }
  const isPdf = buffer.slice(0, 5).toString('ascii') === '%PDF-'
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  const isWebp =
    buffer.length >= 12 &&
    buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
    buffer.slice(8, 12).toString('ascii') === 'WEBP'

  if (!isPdf && !isPng && !isJpg && !isWebp) {
    const err = new Error('File contents do not match a valid PDF, PNG, JPG, or WEBP file')
    err.status = 400
    throw err
  }
}

export async function saveUploadedFile(file) {
  if (!file || !file.buffer) return null
  assertValidFileSignature(file.buffer)
  const storagePath = buildStorageKey(file)
  const mimeType = file.mimetype || 'application/octet-stream'

  if (supabase) {
    await ensurePrivateBucket()
    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(storagePath, file.buffer, { contentType: mimeType, upsert: true })
    if (error) {
      console.error('[Storage Upload Error]', error.message)
      const err = new Error('Storage upload failed')
      err.status = 500
      throw err
    }
    return storagePath
  }

  if (DB_MODE === 'postgres') {
    await db
      .prepare(`
        INSERT INTO file_blobs (storage_path, mime_type, data, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT (storage_path) DO UPDATE SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data
      `)
      .run(storagePath, mimeType, file.buffer, new Date().toISOString())
    return storagePath
  }

  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  fs.writeFileSync(path.join(UPLOADS_DIR, storagePath), file.buffer)
  return storagePath
}

export async function readStoredFile(storagePath) {
  if (!storagePath) return null
  const key = path.basename(storagePath)

  if (supabase) {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(key)
    if (!error && data) {
      const arrayBuf = await data.arrayBuffer()
      return Buffer.from(arrayBuf)
    }
  }

  if (DB_MODE === 'postgres') {
    const row = await db.prepare('SELECT data FROM file_blobs WHERE storage_path = ?').get(key)
    if (row?.data) {
      return Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data)
    }
    return null
  }

  const absPath = path.join(UPLOADS_DIR, key)
  if (!fs.existsSync(absPath)) return null
  return fs.readFileSync(absPath)
}

export async function deleteStoredFile(storagePath) {
  if (!storagePath) return
  const key = path.basename(storagePath)

  if (supabase) {
    await supabase.storage.from(BUCKET_NAME).remove([key]).catch(() => {})
    return
  }

  if (DB_MODE === 'postgres') {
    await db.prepare('DELETE FROM file_blobs WHERE storage_path = ?').run(key)
    return
  }

  const absPath = path.join(UPLOADS_DIR, key)
  if (fs.existsSync(absPath)) fs.unlinkSync(absPath)
}
