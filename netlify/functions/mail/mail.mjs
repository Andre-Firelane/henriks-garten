// Netlify Function unter /api/mail: Postfach der Spieler (siehe handle.mjs).
// Gespeichert wird in Netlify Blobs (Speicher "mail"). Die Seite zum Lesen und Antworten öffnet derselbe geheime
// Schlüssel wie die Spielstatistik (Umgebungsvariable SESSIONS_KEY).
import { getStore } from '@netlify/blobs';
import { handle } from './handle.mjs';

export default async (req) => handle(req, getStore({ name: 'mail', consistency: 'strong' }), process.env.SESSIONS_KEY);

export const config = { path: '/api/mail' };
