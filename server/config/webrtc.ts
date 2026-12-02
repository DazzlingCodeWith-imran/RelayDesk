import { env } from './env.ts';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export function getWebRtcIceServers(): {
  iceServers: IceServerEntry[];
  hasTurnConfigured: boolean;
} {
  const iceServers: IceServerEntry[] = [];

  if (env.stunUrls.length > 0) {
    iceServers.push({
      urls: env.stunUrls,
    });
  }

  const hasTurnConfigured = Boolean(env.turnUrl && env.turnUsername && env.turnCredential);
  if (hasTurnConfigured) {
    iceServers.push({
      urls: env.turnUrl,
      username: env.turnUsername,
      credential: env.turnCredential,
    });
  }

  return { iceServers, hasTurnConfigured };
}
