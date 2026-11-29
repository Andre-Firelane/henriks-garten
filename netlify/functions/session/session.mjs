// Netlify Function unter /api/session: zählt Spielrunden samt Spieldauer und zeigt die Liste (siehe handle.mjs).
// Gespeichert wird in Netlify Blobs (Speicher "sessions"), ohne Cookies und ohne IP-Adressen.
// Bei Netlify einzutragen: Umgebungsvariable SESSIONS_KEY (der geheime Schlüssel zum Anschauen der Liste).
import { getStore } from '@netlify/blobs';
import { handle } from './handle.mjs';
import { unreadCount } from '../mail/handle.mjs';

// (der Reiter „Nachrichten“ zeigt, wie viele im Postfach ungelesen sind, siehe ../mail)
export default async (req) => handle(req, getStore({ name: 'sessions', consistency: 'strong' }), process.env.SESSIONS_KEY, () => unreadCount(getStore({ name: 'mail', consistency: 'strong' })));

export const config = { path: '/api/session' };
