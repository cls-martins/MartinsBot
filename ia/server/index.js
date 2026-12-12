import express from 'express';
import cors from 'cors';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import os from 'os';
import { createServer } from 'http';
import { fileURLToPath } from 'url';
import net from 'net';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);

app.use(cors({ origin: ['http://localhost:3001','http://127.0.0.1:3001'] }));
app.use(express.json({ limit: '50mb' }));

app.post('/api/chat', async (req, res) => {
  const { messages, model, temperature, stream, provider, apiKey, apiUrl } = req.body;
  try {
    if (provider === 'openrouter' || provider === 'openai' || provider === 'deepseek') {
      const base = apiUrl || (provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : 'https://api.openai.com/v1');
      const resp = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://freewormgpt.netlify.app',
          'X-Title': 'Free WormGPT v3'
        },
        body: JSON.stringify({
          model: model || 'openai/gpt-3.5-turbo',
          messages: messages.map(m => ({ role: m.role, content: m.content })),
          temperature: temperature ?? 0.7,
          stream: stream !== false
        }),
      });
      if (!resp.ok) { res.status(resp.status).json({ error: await resp.text() }); return; }
      if (stream !== false) {
        res.setHeader('Content-Type', 'text/event-stream');
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) { res.write('data: [DONE]\n\n'); res.end(); break; }
          const chunk = decoder.decode(value);
          const lines = chunk.split('\n').filter(l => l.trim().startsWith('data: '));
          for (const line of lines) {
            const data = line.replace('data: ', '');
            if (data === '[DONE]') { res.write('data: [DONE]\n\n'); res.end(); return; }
            try {
              const json = JSON.parse(data);
              const content = json.choices[0]?.delta?.content || '';
              if (content) res.write(`data: ${JSON.stringify({ message: { content }, done: false })}\n\n`);
            } catch {}
          }
        }
      } else {
        const json = await resp.json();
        res.json({ message: { content: json.choices[0].message.content }, done: true });
      }
    } else {
      const base = apiUrl || 'http://localhost:11434';
      const resp = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model || 'llama3.1',
          messages,
          temperature: temperature ?? 0.7,
          stream: stream !== false
        }),
      });
      if (!resp.ok) { res.status(resp.status).json({ error: await resp.text() }); return; }
      if (stream !== false) {
        res.setHeader('Content-Type', 'text/event-stream');
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) { res.write('data: [DONE]\n\n'); res.end(); break; }
          const text = decoder.decode(value);
          for (const line of text.split('\n').filter(l => l.trim())) {
            try {
              const json = JSON.parse(line);
              res.write(`data: ${JSON.stringify(json)}\n\n`);
              if (json.done) { res.end(); return; }
            } catch {}
          }
        }
      } else {
        res.json(await resp.json());
      }
    }
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/ollama/status', async (req, res) => {
  const base = req.query.url || 'http://localhost:11434';
  try { const r = await fetch(`${base}/api/tags`); res.json({ connected: r.ok }); } catch { res.json({ connected: false }); }
});

app.get('/api/ollama/models', async (req, res) => {
  const base = req.query.url || 'http://localhost:11434';
  try { const r = await fetch(`${base}/api/tags`); if (!r.ok) throw new Error('Not reachable'); res.json(await r.json()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

const distPath = path.join(__dirname, '..', 'app', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (_, res) => res.sendFile(path.join(distPath, 'index.html')));
}

// DYNAMIC PORT DETECTION
function findAvailablePort(startPort) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(startPort, () => {
      server.once('close', () => resolve(startPort));
      server.close();
    });
    server.on('error', () => {
      resolve(findAvailablePort(startPort + 1));
    });
  });
}

findAvailablePort(3001).then(port => {
  httpServer.listen(port, '127.0.0.1', () => {
    console.log(`\n Free WormGPT v3 Server running at http://localhost:${port}`);
    
    
    // Create a port file for start.bat to read
    fs.writeFileSync(path.join(__dirname, '..', 'port.txt'), port.toString());
  });
});
