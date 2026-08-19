import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseTrip, projectDays, totalCostMinor, type TripDocument } from '@vacation/domain';
import { validateArtifact } from './validate.js';

export interface ArtifactManifest {
  schemaVersion: '1.0';
  tripId: string;
  tripVersion: number;
  hash: string;
  files: string[];
  createdAt: string;
}

export function renderTripHtml(input: TripDocument): string {
  const trip = parseTrip(input);
  const days = projectDays(trip);
  const money = new Intl.NumberFormat(trip.locale, {style: 'currency', currency: trip.currency});
  const date = new Intl.DateTimeFormat(trip.locale, {weekday: 'long', month: 'long', day: 'numeric'});
  const renderedDays = days.map((day, index) => `
    <section class="day" id="day-${escape(day.date)}">
      <header><span class="day-number">${String(index + 1).padStart(2, '0')}</span><div><p>${escape(date.format(new Date(`${day.date}T12:00:00Z`)))}</p><h2>${escape(day.visits[0]?.spot.location?.label ?? 'Open day')}</h2></div></header>
      <ol class="route">${day.visits.map(({visit, spot}) => `<li><span class="time">${escape(visit.start.time ?? 'flexible')}</span><article><span class="kind">${escape(spot.kind)}</span><h3>${escape(visit.titleOverride ?? spot.name)}</h3><p>${escape(spot.summary)}</p>${spot.practical.length ? `<ul>${spot.practical.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>` : ''}${spot.location?.mapsUrl ? `<a href="${escapeAttribute(spot.location.mapsUrl)}" rel="noreferrer">Open map ↗</a>` : ''}</article></li>`).join('')}</ol>
    </section>`).join('');

  return `<!doctype html>
<html lang="${escapeAttribute(trip.locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="description" content="${escapeAttribute(trip.subtitle ?? trip.title)}"><title>${escape(trip.title)}</title><style>${styles}</style></head>
<body><header class="hero"><nav><strong>Field Notes</strong><span>${escape(trip.startDate)} — ${escape(trip.endDate)}</span></nav><div class="hero-grid"><div><p class="eyebrow">A trip made for ${trip.travelers}</p><h1>${escape(trip.title)}</h1><p class="dek">${escape(trip.subtitle ?? '')}</p></div><div class="route-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div><div class="facts"><span>${days.length} days</span><span>${trip.spots.length} spots</span><span>${money.format(totalCostMinor(trip) / 100)} planned</span></div></header>
<main>${renderedDays}</main><footer><strong>${escape(trip.title)}</strong><span>Artifact v${trip.version} · Exported from Vacation Product</span></footer></body></html>`;
}

export function renderItineraryMarkdown(input: TripDocument): string {
  const trip = parseTrip(input);
  const days = projectDays(trip);
  return [`# ${trip.title}`, trip.subtitle ? `\n${trip.subtitle}` : '', `\n${trip.startDate}–${trip.endDate} · ${trip.travelers} travelers`, ...days.flatMap((day) => [`\n## ${day.date}`, ...day.visits.map(({visit, spot}) => `- **${visit.start.time ?? 'Flexible'} — ${visit.titleOverride ?? spot.name}**\n  ${spot.summary}${spot.location ? `\n  ${spot.location.label}` : ''}`)])].join('\n');
}

export async function buildTripArtifact(input: TripDocument, root: string, createdAt = new Date().toISOString()): Promise<ArtifactManifest> {
  const trip = parseTrip(input);
  const html = renderTripHtml(trip);
  const markdown = renderItineraryMarkdown(trip);
  const hash = createHash('sha256').update(html).update(markdown).digest('hex');
  const directory = path.join(root, trip.id, hash);
  await mkdir(directory, {recursive: true});
  await writeFile(path.join(directory, 'index.html'), html, {flag: 'wx'}).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'EEXIST') throw error; });
  await writeFile(path.join(directory, 'itinerary.md'), markdown, {flag: 'wx'}).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'EEXIST') throw error; });
  const manifest: ArtifactManifest = {schemaVersion: '1.0', tripId: trip.id, tripVersion: trip.version, hash, files: ['index.html', 'itinerary.md'], createdAt};
  await writeFile(path.join(directory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, {flag: 'wx'}).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'EEXIST') throw error; });
  await validateArtifact(directory);
  return manifest;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]!));
const escapeAttribute = escape;

const styles = `
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=IBM+Plex+Mono:wght@500&family=Manrope:wght@400;600;700&display=swap');
:root{--atlantic:#123b45;--coral:#ff6846;--glacier:#d9f0ec;--chart:#7ac7c4;--night:#10282f;--white:#fbfefd}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--white);color:var(--night);font-family:Manrope,sans-serif}.hero{min-height:72vh;padding:1.25rem clamp(1.25rem,5vw,5rem) 3rem;background:var(--atlantic);color:white;overflow:hidden}.hero nav{display:flex;justify-content:space-between;font:500 .72rem 'IBM Plex Mono';letter-spacing:.1em;text-transform:uppercase}.hero-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(18rem,.6fr);gap:4rem;align-items:center;max-width:82rem;margin:10vh auto 5rem}.eyebrow,.kind,.day header p{font:500 .72rem 'IBM Plex Mono';letter-spacing:.12em;text-transform:uppercase}.eyebrow{color:var(--chart)}h1,h2,h3{font-family:'Bricolage Grotesque',sans-serif}h1{max-width:12ch;margin:.5rem 0;font-size:clamp(3.5rem,8vw,7.8rem);line-height:.82;letter-spacing:-.065em}.dek{max-width:42rem;font-size:clamp(1.1rem,2vw,1.45rem);line-height:1.6;color:#d9eeeb}.route-mark{position:relative;height:20rem}.route-mark:before{content:'';position:absolute;inset:10% 38%;border-left:4px dashed var(--chart);transform:rotate(18deg)}.route-mark i{position:absolute;width:2rem;height:2rem;border:5px solid var(--coral);border-radius:50%;background:var(--atlantic);box-shadow:0 0 0 .65rem #123b45}.route-mark i:nth-child(1){left:32%;top:4%}.route-mark i:nth-child(2){left:48%;top:34%}.route-mark i:nth-child(3){left:34%;top:65%}.route-mark i:nth-child(4){left:55%;top:90%}.facts{display:flex;flex-wrap:wrap;gap:.5rem;max-width:82rem;margin:auto}.facts span{border:1px solid #ffffff38;border-radius:999px;padding:.65rem 1rem;font:500 .72rem 'IBM Plex Mono';text-transform:uppercase}main{max-width:76rem;margin:auto;padding:clamp(3rem,8vw,7rem) clamp(1rem,4vw,3rem)}.day{display:grid;grid-template-columns:minmax(12rem,.34fr) 1fr;gap:clamp(2rem,6vw,6rem);padding:4rem 0;border-top:1px solid #b8d7d1}.day header{display:flex;gap:1.25rem;align-items:flex-start;position:sticky;top:2rem;align-self:start}.day-number{font:500 1rem 'IBM Plex Mono';color:var(--coral)}.day h2{margin:.25rem 0;font-size:clamp(2rem,4vw,3.6rem);line-height:.95}.day header p{margin:0;color:#4f7475}.route{list-style:none;margin:0;padding:0}.route>li{display:grid;grid-template-columns:5rem 1fr;gap:1rem;padding-bottom:1.5rem;position:relative}.route>li:before{content:'';position:absolute;left:5.55rem;top:2rem;bottom:-.5rem;border-left:2px dotted #8fbab5}.route>li:last-child:before{display:none}.time{padding-top:1.2rem;font:500 .75rem 'IBM Plex Mono'}.route article{position:relative;border:1px solid #bdd8d4;border-radius:1rem 1rem 1rem .2rem;padding:1.25rem 1.4rem;background:#f3fbf9;box-shadow:5px 5px 0 var(--glacier)}.route article:before{content:'';position:absolute;left:-1.67rem;top:1.2rem;width:.8rem;height:.8rem;background:var(--coral);border:4px solid white;border-radius:50%;box-shadow:0 0 0 1px var(--coral)}.route h3{margin:.2rem 0;font-size:1.55rem}.route p{line-height:1.6;color:#37595e}.route ul{padding-left:1.2rem;color:#466a6d}.route a{display:inline-block;margin-top:.5rem;color:var(--atlantic);font-weight:700}footer{display:flex;justify-content:space-between;gap:2rem;padding:2rem clamp(1.25rem,5vw,5rem);background:var(--night);color:white;font:500 .75rem 'IBM Plex Mono'}@media(max-width:760px){.hero-grid,.day{grid-template-columns:1fr}.route-mark{height:10rem}.day header{position:static}.route>li{grid-template-columns:3.5rem 1fr}.route>li:before{left:4.05rem}footer{flex-direction:column}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;
