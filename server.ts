import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '64kb' }));

// Dedicated v1beta client for Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const TTS_LANGUAGES: Record<string, { bcp47: string; speechName: string }> = {
  en: { bcp47: 'en-US', speechName: 'English' },
  ru: { bcp47: 'ru-RU', speechName: 'Russian' },
  uz: { bcp47: 'uz-UZ', speechName: 'Uzbek' },
  zh: { bcp47: 'zh-CN', speechName: 'Mandarin Chinese' },
  es: { bcp47: 'es-ES', speechName: 'Spanish' },
  fr: { bcp47: 'fr-FR', speechName: 'French' },
  de: { bcp47: 'de-DE', speechName: 'German' },
  tr: { bcp47: 'tr-TR', speechName: 'Turkish' },
  ja: { bcp47: 'ja-JP', speechName: 'Japanese' },
  ko: { bcp47: 'ko-KR', speechName: 'Korean' },
};

const RACE_VOICE_PROFILES: Record<
  string,
  { voice: string; style: string }
> = {
  human: {
    voice: 'Kore',
    style: 'Warm, confident, natural female voice, clear studio delivery',
  },
  vampire: {
    voice: 'Aoede',
    style: 'Velvety, alluring, aristocratic dark female voice, calm and mysterious',
  },
  zombie: {
    voice: 'Despina',
    style: 'Raspy, eerie, slightly slow female voice, quiet haunting whisper',
  },
  orc: {
    voice: 'Leda',
    style: 'Strong, commanding, bold female warrior voice, resonant and fierce',
  },
  elf: {
    voice: 'Zephyr',
    style: 'Airy, serene, graceful female voice, melodic and refined',
  },
  demon: {
    voice: 'Callirrhoe',
    style: 'Dramatic, intense, smoky female voice, regal and powerful',
  },
  cyber: {
    voice: 'Autonoe',
    style: 'Crisp, sleek, composed futuristic female voice, subtle precision',
  },
};

const VALID_RACES = new Set(Object.keys(RACE_VOICE_PROFILES));

app.post('/api/tts', async (req: Request, res: Response) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Browser speech is available.',
      code: 'KEY_MISSING',
    });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const rawRace = typeof req.body?.race === 'string' ? req.body.race : 'human';
  const rawLang = typeof req.body?.lang === 'string' ? req.body.lang : 'en';
  const race = VALID_RACES.has(rawRace) ? rawRace : 'human';
  const langMeta = TTS_LANGUAGES[rawLang] ?? TTS_LANGUAGES.en;

  if (!rawText) {
    res.status(400).json({ error: 'Text for speech is empty.' });
    return;
  }

  const text = rawText.slice(0, 260);
  const profile = RACE_VOICE_PROFILES[race];

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style: `${profile.style}, spoken in natural ${langMeta.speechName}`,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langMeta.bcp47,
            voice: profile.voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Voice server did not return audio.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice: profile.voice,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
      ? 429
      : message.includes('403') || message.includes('PERMISSION_DENIED')
        ? 403
        : 500;
    res.status(status).json({
      error: `Speech generation error: ${message.slice(0, 200)}`,
    });
  }
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Silhouette studio server listening on http://0.0.0.0:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
