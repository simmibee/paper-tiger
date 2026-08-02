// Re-run this anytime (node regenerate-victory-video.js) to regenerate victory.mp4
// with a livelier scene and a bossa nova soundtrack. Reads FAL_KEY from .env — never prints it.
// Overwrites the existing victory.mp4 next to index.html.
const fs = require('fs');
const path = require('path');

const PROJECT_DIR = __dirname;

function loadFalKey(envPath) {
  const content = fs.readFileSync(envPath, 'utf8');
  const match = content.match(/FAL_KEY\s*=\s*(.+)/);
  if (!match) throw new Error('FAL_KEY not found in .env');
  return match[1].trim();
}

const FAL_KEY = loadFalKey(path.join(PROJECT_DIR, '.env'));
const MODEL = 'bytedance/seedance-2.0/text-to-video';

const PROMPT = "A lively, joyful kawaii-style cafe celebration: the Puffkins, Gummiglows, Wooly " +
  "Whumps, Blossom Bunnies, and Snoot-Snoots -- round, adorable pastel storybook creatures -- " +
  "sitting together at cozy cafe tables, animatedly chatting with expressive hand gestures, " +
  "laughing, clinking forks, passing plates of French toast topped with macadamia nuts and " +
  "banana slices, some swaying happily to the music, camera slowly panning and gently zooming " +
  "across the celebration, soft pastel color palette, cute rounded shapes, warm cozy lighting, " +
  "visibly lively motion throughout the whole clip, no text, no watermark. " +
  "Audio: a cheerful bossa nova soundtrack playing throughout -- soft nylon guitar, brushed " +
  "drums, light percussion -- layered under warm ambient chatter and laughter.";

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function submitJob() {
  const res = await fetch(`https://queue.fal.run/${MODEL}`, {
    method: 'POST',
    headers: {
      'Authorization': `Key ${FAL_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      prompt: PROMPT,
      resolution: '720p',
      duration: '10',
      aspect_ratio: '16:9',
      generate_audio: true
    })
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Submit failed ${res.status}: ${text}`);
  return JSON.parse(text);
}

async function pollStatus(statusUrl) {
  while (true) {
    const res = await fetch(statusUrl, {
      headers: { 'Authorization': `Key ${FAL_KEY}` }
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Status check failed ${res.status}: ${text}`);
    const data = JSON.parse(text);
    console.log('  status:', data.status);
    if (data.status === 'COMPLETED') return;
    if (data.status === 'FAILED' || data.status === 'ERROR') {
      throw new Error('Generation failed: ' + text);
    }
    await sleep(8000);
  }
}

async function fetchResult(responseUrl) {
  const res = await fetch(responseUrl, {
    headers: { 'Authorization': `Key ${FAL_KEY}` }
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Result fetch failed ${res.status}: ${text}`);
  const data = JSON.parse(text);
  const videoUrl = data.video && data.video.url;
  if (!videoUrl) throw new Error('No video URL in response: ' + text);
  return videoUrl;
}

async function downloadVideo(url, outPath) {
  const res = await fetch(url);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function main() {
  console.log('Submitting victory cinematic job to Seedance 2.0...');
  const submitted = await submitJob();
  console.log('Job submitted, request_id:', submitted.request_id);
  console.log('Polling for completion (this can take a few minutes)...');
  await pollStatus(submitted.status_url);
  console.log('Fetching final result...');
  const videoUrl = await fetchResult(submitted.response_url);
  const outPath = path.join(PROJECT_DIR, 'victory.mp4');
  const bytes = await downloadVideo(videoUrl, outPath);
  console.log(`Saved victory.mp4 (${Math.round(bytes / 1024)} KB) to ${outPath}`);
}

main().catch(function (err) {
  console.error('Video generation failed:', err.message);
  process.exit(1);
});
