import fs from 'fs';
import path from 'path';
import { Request, Response, Router } from 'express';
import { env } from '../config/env.ts';
import { createZipArchive, ZipEntryInput } from '../utilities/zipBuilder.ts';

const router = Router();

const ALLOWED_RELATIVE_FILES = [
  'package.json',
  'main.js',
  'preload.js',
  'README.md',
  'renderer/index.html',
  'renderer/styles.css',
  'renderer/renderer.js',
];

router.get('/download', (req: Request, res: Response) => {
  const agentRoot = path.resolve(process.cwd(), 'desktop-agent');
  if (!fs.existsSync(agentRoot)) {
    res.status(404).json({ error: 'Desktop agent package not available.' });
    return;
  }

  const forwardedProto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim();
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host');
  const originFromReq = host ? `${forwardedProto || req.protocol}://${host}` : '';
  const defaultServerUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/$/, '')
      : originFromReq || `http://localhost:${env.port}`;

  const entries: ZipEntryInput[] = [];

  for (const rel of ALLOWED_RELATIVE_FILES) {
    const resolved = path.resolve(agentRoot, rel);
    if (!resolved.startsWith(agentRoot + path.sep) || !fs.existsSync(resolved)) {
      continue;
    }
    entries.push({
      name: `relaydesk-desktop-agent/${rel}`,
      content: fs.readFileSync(resolved),
    });
  }

  entries.push({
    name: 'relaydesk-desktop-agent/config.json',
    content: Buffer.from(JSON.stringify({ serverUrl: defaultServerUrl }, null, 2), 'utf8'),
  });

  const zipBuffer = createZipArchive(entries);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="relaydesk-desktop-agent.zip"');
  res.setHeader('Content-Length', String(zipBuffer.length));
  res.send(zipBuffer);
});

export default router;
