import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, 'data.json');
const PORT = process.env.PORT || 5000;

const DEFAULT_DATA = {
  businessName: '',
  businessDescription: '',
  scheduleTime: '09:00',
  channels: ['instagram'],
  facebookPageId: '',
  instagramBusinessAccountId: '',
  webhookUrl: '',
  isActive: false,
  lastSync: null,
};

const app = express();
app.use(cors());
app.use(express.json());

let scheduledTask = null;

function normalizeChannels(channels, legacyChannel) {
  if (Array.isArray(channels)) {
    const valid = channels.filter((c) => c === 'facebook' || c === 'instagram');
    return Array.from(new Set(valid));
  }
  if (legacyChannel === 'facebook' || legacyChannel === 'instagram') {
    return [legacyChannel];
  }
  return ['instagram'];
}

function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_DATA, null, 2), 'utf-8');
      return { ...DEFAULT_DATA };
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);

    return {
      businessName: typeof parsed.businessName === 'string' ? parsed.businessName : '',
      businessDescription:
        typeof parsed.businessDescription === 'string'
          ? parsed.businessDescription
          : typeof parsed.businessContext === 'string'
            ? parsed.businessContext
            : '',
      scheduleTime: isValidTime(parsed.scheduleTime) ? parsed.scheduleTime : '09:00',
      channels: normalizeChannels(parsed.channels, parsed.channel),
      facebookPageId: typeof parsed.facebookPageId === 'string' ? parsed.facebookPageId : '',
      instagramBusinessAccountId:
        typeof parsed.instagramBusinessAccountId === 'string'
          ? parsed.instagramBusinessAccountId
          : '',
      webhookUrl: typeof parsed.webhookUrl === 'string' ? parsed.webhookUrl : '',
      isActive: Boolean(parsed.isActive),
      lastSync: parsed.lastSync || null,
    };
  } catch (err) {
    console.error('[PulseFlow] Failed to read data.json, using defaults:', err.message);
    return { ...DEFAULT_DATA };
  }
}

function writeData(data) {
  const payload = {
    businessName: typeof data.businessName === 'string' ? data.businessName : '',
    businessDescription:
      typeof data.businessDescription === 'string' ? data.businessDescription : '',
    scheduleTime: isValidTime(data.scheduleTime) ? data.scheduleTime : '09:00',
    channels: normalizeChannels(data.channels),
    facebookPageId:
      typeof data.facebookPageId === 'string' ? data.facebookPageId.trim() : '',
    instagramBusinessAccountId:
      typeof data.instagramBusinessAccountId === 'string'
        ? data.instagramBusinessAccountId.trim()
        : '',
    webhookUrl: typeof data.webhookUrl === 'string' ? data.webhookUrl.trim() : '',
    isActive: Boolean(data.isActive),
    lastSync: data.lastSync || null,
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  return payload;
}

function isValidTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(value);
}

function syncCronSchedule(config) {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }

  if (!config.isActive) {
    console.log('[PulseFlow] Scheduler paused.');
    return;
  }

  if (!isValidTime(config.scheduleTime)) {
    console.warn('[PulseFlow] Invalid scheduleTime, scheduler not started:', config.scheduleTime);
    return;
  }

  const [hour, minute] = config.scheduleTime.split(':').map(Number);
  const cronExpr = `${minute} ${hour} * * *`;

  scheduledTask = cron.schedule(cronExpr, () => {
    console.log(`[PulseFlow] Running scheduled workflow at ${config.scheduleTime}`);
    triggerWebhook();
  });

  console.log(`[PulseFlow] Scheduler active — daily at ${config.scheduleTime} (cron: "${cronExpr}")`);
}

function extractShortMessage(rawText, fallback) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return fallback;

  try {
    const parsed = JSON.parse(trimmed);
    const candidate =
      parsed?.message ??
      parsed?.status ??
      parsed?.detail ??
      parsed?.error ??
      (typeof parsed === 'string' ? parsed : null);
    if (candidate && typeof candidate === 'string') {
      return candidate.length > 90 ? `${candidate.slice(0, 87)}...` : candidate;
    }
  } catch {
    // Plain text response
  }

  const singleLine = trimmed.replace(/\s+/g, ' ');
  return singleLine.length > 90 ? `${singleLine.slice(0, 87)}...` : singleLine;
}

async function triggerWebhook() {
  const config = readData();
  const triggeredAt = new Date().toISOString();
  const trimmedUrl = (config.webhookUrl || '').trim();

  if (!trimmedUrl) {
    const message = "Webhook URL isn't set in Settings yet.";
    const lastSync = { timestamp: triggeredAt, status: 'Failed', message };
    writeData({ ...config, lastSync });
    return { ok: false, status: 400, message, lastSync };
  }

  try {
    new URL(trimmedUrl);
  } catch {
    const message = 'Invalid n8n Webhook URL format in Settings.';
    const lastSync = { timestamp: triggeredAt, status: 'Failed', message };
    writeData({ ...config, lastSync });
    return { ok: false, status: 400, message, lastSync };
  }

  const payload = {
    businessName: config.businessName || '',
    businessDescription: config.businessDescription || '',
    scheduleTime: config.scheduleTime,
    channels: config.channels,
    ...(config.channels.includes('facebook')
      ? { facebookPageId: config.facebookPageId || '' }
      : {}),
    ...(config.channels.includes('instagram')
      ? { instagramBusinessAccountId: config.instagramBusinessAccountId || '' }
      : {}),
    triggeredAt,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(trimmedUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const rawText = await response.text();

    if (!response.ok) {
      const message = extractShortMessage(
        rawText,
        `HTTP ${response.status} ${response.statusText}`.trim()
      );
      const lastSync = { timestamp: triggeredAt, status: 'Failed', message };
      writeData({ ...config, lastSync });
      return { ok: false, status: 502, message, lastSync };
    }

    const message = extractShortMessage(rawText, 'Workflow activated');
    const lastSync = { timestamp: triggeredAt, status: 'Success', message };
    writeData({ ...config, lastSync });
    return { ok: true, status: 200, message, lastSync };
  } catch (err) {
    clearTimeout(timeoutId);
    let message = 'Webhook unreachable';
    if (err.name === 'AbortError') {
      message = 'Webhook request timed out (15s)';
    } else if (err.cause?.code) {
      message = `Webhook unreachable (${err.cause.code})`;
    } else if (err.message) {
      message = err.message.length > 90 ? `${err.message.slice(0, 87)}...` : err.message;
    }

    const lastSync = { timestamp: triggeredAt, status: 'Failed', message };
    writeData({ ...config, lastSync });
    return { ok: false, status: 502, message, lastSync };
  }
}

app.get('/api/config', (_req, res) => {
  res.json(readData());
});

app.post('/api/settings', (req, res) => {
  const current = readData();
  const body = req.body || {};
  const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : current.webhookUrl;

  const updated = writeData({
    ...current,
    webhookUrl,
  });

  res.json({ success: true, config: updated });
});

app.post('/api/save-and-activate', async (req, res) => {
  const current = readData();
  const body = req.body || {};

  const channels = normalizeChannels(body.channels);
  if (channels.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Please select at least one posting channel.',
      config: current,
    });
  }

  const facebookPageId =
    typeof body.facebookPageId === 'string'
      ? body.facebookPageId.trim()
      : current.facebookPageId;
  const instagramBusinessAccountId =
    typeof body.instagramBusinessAccountId === 'string'
      ? body.instagramBusinessAccountId.trim()
      : current.instagramBusinessAccountId;

  if (channels.includes('facebook') && !facebookPageId) {
    return res.status(400).json({
      success: false,
      message: 'Facebook Page ID is required when Facebook is selected.',
      config: current,
    });
  }

  if (channels.includes('instagram') && !instagramBusinessAccountId) {
    return res.status(400).json({
      success: false,
      message: 'Instagram Business Account ID is required when Instagram is selected.',
      config: current,
    });
  }

  const scheduleTime = isValidTime(body.scheduleTime) ? body.scheduleTime : current.scheduleTime;
  const trimmedUrl = (current.webhookUrl || '').trim();

  // Save form fields first so user input is never lost
  const savedConfig = writeData({
    ...current,
    businessName: typeof body.businessName === 'string' ? body.businessName : current.businessName,
    businessDescription:
      typeof body.businessDescription === 'string'
        ? body.businessDescription
        : current.businessDescription,
    scheduleTime,
    channels,
    facebookPageId,
    instagramBusinessAccountId,
    isActive: Boolean(trimmedUrl),
  });

  if (!trimmedUrl) {
    syncCronSchedule(savedConfig);
    return res.status(400).json({
      success: false,
      message: "n8n Webhook URL isn't set in Settings yet.",
      config: savedConfig,
    });
  }

  // Enable and update daily node-cron job
  syncCronSchedule(savedConfig);

  // Immediately send POST to n8n Webhook URL
  const result = await triggerWebhook();
  const latestConfig = readData();

  return res.status(result.status).json({
    success: result.ok,
    message: result.ok ? 'Context saved & workflow activated!' : result.message,
    config: latestConfig,
    lastSync: result.lastSync,
  });
});

app.listen(PORT, () => {
  console.log(`[PulseFlow] Server running on http://localhost:${PORT}`);
  const initialConfig = readData();
  syncCronSchedule(initialConfig);
});
