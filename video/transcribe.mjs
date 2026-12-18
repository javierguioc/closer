// D1 of RUBRIC.md: can a machine understand the narration over the music? Sends the final mix to
// Amazon Transcribe and compares what it heard with the script (word error rate). Numbers are left
// out on both sides, because the script spells them ("two hundred") and Transcribe writes digits.
// Usage: VIDEO_AWS_PROFILE=<profile> node video/transcribe.mjs   (about $0.07 per run)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'

import { SCENES } from './script.mjs'

const timing = JSON.parse(readFileSync(join(new URL('./.build/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'timing.json'), 'utf8'))

const DIR = new URL('./', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const BUILD = join(DIR, '.build')
const REGION = 'us-east-2'
const PROFILE = process.env.VIDEO_AWS_PROFILE ? ['--profile', process.env.VIDEO_AWS_PROFILE] : []
const aws = (...args) => execFileSync('aws', [...args, '--region', REGION, ...PROFILE, '--output', 'json'], { encoding: 'utf8' })

const account = JSON.parse(aws('sts', 'get-caller-identity')).Account
const bucket = `closer-video-asr-${account}`
try {
  aws('s3api', 'head-bucket', '--bucket', bucket)
} catch {
  aws('s3api', 'create-bucket', '--bucket', bucket, '--create-bucket-configuration', `LocationConstraint=${REGION}`)
  aws('s3api', 'put-bucket-tagging', '--bucket', bucket, '--tagging', 'TagSet=[{Key=Project,Value=hackathon}]')
  aws('s3api', 'put-public-access-block', '--bucket', bucket, '--public-access-block-configuration', 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true')
}

mkdirSync(BUILD, { recursive: true })
const mp3 = join(BUILD, 'mix.mp3')
execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', join(DIR, 'out', 'closer-demo.mp4'), '-vn', '-ac', '1', '-b:a', '96k', mp3])
const key = `mix-${Date.now()}.mp3`
aws('s3', 'cp', mp3, `s3://${bucket}/${key}`)
const job = `closer-video-${Date.now()}`
aws('transcribe', 'start-transcription-job', '--transcription-job-name', job, '--language-code', 'en-US', '--media', `MediaFileUri=s3://${bucket}/${key}`, '--output-bucket-name', bucket, '--tags', 'Key=Project,Value=hackathon')
let status = 'IN_PROGRESS'
while (status === 'IN_PROGRESS' || status === 'QUEUED') {
  await new Promise((r) => setTimeout(r, 10000))
  status = JSON.parse(aws('transcribe', 'get-transcription-job', '--transcription-job-name', job)).TranscriptionJob.TranscriptionJobStatus
  process.stdout.write('.')
}
if (status !== 'COMPLETED') throw new Error(`Transcribe ${status}`)
const local = join(BUILD, 'asr-transcript.json')
aws('s3', 'cp', `s3://${bucket}/${job}.json`, local)
const heard = JSON.parse(readFileSync(local, 'utf8')).results.transcripts[0].transcript
// Keep the bucket small: the audio and transcript are rebuilt each run.
aws('s3', 'rm', `s3://${bucket}/${key}`)
aws('s3', 'rm', `s3://${bucket}/${job}.json`)

const NUMBER = /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|point|percent|dollars?)$/
const words = (s, digitsOut) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9$.%\s-]/g, ' ').replace(/-/g, ' ')
    .split(/\s+/).map((w) => w.replace(/^\.+|\.+$/g, '')).filter(Boolean)
    .filter((w) => (digitsOut ? !/\d/.test(w) && !NUMBER.test(w) : true))
const ref = words(SCENES.flatMap((s) => timing[s.id].lines.map((l) => l.text)).join(' '), true)
const hyp = words(heard, true)
// Word-level edit distance.
let prev = Array.from({ length: hyp.length + 1 }, (_, j) => j)
for (let i = 1; i <= ref.length; i++) {
  const row = [i]
  for (let j = 1; j <= hyp.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1))
  prev = row
}
const wer = prev[hyp.length] / ref.length
writeFileSync(join(BUILD, 'asr.json'), JSON.stringify({ wer, words: ref.length, heard }, null, 2))
console.log(`\nword error rate ${(wer * 100).toFixed(1)} % over ${ref.length} words`)
