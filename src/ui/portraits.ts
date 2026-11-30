import type { ClubDefinition } from '../sim/clubs-data';
import type { AthleteRegistration, FieldPosition } from '../sim/roster-pool';

const PORTRAIT_DIR = './assets/portraits';
// Real 35mm photography wins when it exists; .png is the slot for the Gemini batch output.
const PHOTO_EXTENSIONS = ['jpg', 'png'] as const;

const POSITION_NAME: Readonly<Record<FieldPosition, string>> = {
  P: 'pitcher',
  C: 'catcher',
  '1B': 'first baseman',
  '2B': 'second baseman',
  '3B': 'third baseman',
  SS: 'shortstop',
  LF: 'left fielder',
  CF: 'center fielder',
  RF: 'right fielder',
};

type UpgradeListener = (loadedUrl: string) => void;
type ImageFactory = () => HTMLImageElement;

// Best URL known per portraitKey: the SVG until a real photo loads, then the photo.
const resolvedCache = new Map<string, string>();
// Keys whose photo probe is still running, with everyone waiting to hear about it.
const probesInFlight = new Map<string, UpgradeListener[]>();

export function buildGeminiPortraitPrompt(athlete: AthleteRegistration, club: ClubDefinition): string {
  return [
    `35mm sports photography close-up scouting portrait of ${athlete.fullName},`,
    `an independent minor-league baseball ${POSITION_NAME[athlete.primaryPos]} for the ${club.city} ${club.nickname},`,
    `rendered with natural anatomical human head proportions and a natural skin tone near ${athlete.skinToneHex},`,
    `wearing a weathered baseball cap (${club.primaryHex}) and buttoned jersey (${club.jerseyBaseHex}),`,
    `subtle stadium dust, afternoon sun squint, shallow depth of field in front of a chain-link dugout backstop,`,
    `authentic photojournalism, zero cartoon exaggeration, 2K resolution.`,
  ].join(' ');
}

export function buildFallbackPortraitDataUri(athlete: AthleteRegistration, club: ClubDefinition): string {
  // Letters and digits only, so a name can never inject markup into the SVG
  const initials = athlete.fullName
    .split(/\s+/)
    .map((part) => part.replace(/[^\p{L}\p{N}]/gu, '')[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2a2522"/>
        <stop offset="100%" stop-color="#141210"/>
      </linearGradient>
    </defs>
    <rect width="128" height="128" fill="url(#bg)"/>
    <path d="M22 128 C26 94, 102 94, 106 128 Z" fill="${club.jerseyBaseHex}" stroke="${club.primaryHex}" stroke-width="4"/>
    <rect x="54" y="72" width="20" height="22" rx="6" fill="${athlete.skinToneHex}"/>
    <ellipse cx="64" cy="54" rx="20" ry="24" fill="${athlete.skinToneHex}"/>
    <path d="M43 47 C45 27, 83 27, 85 47 Z" fill="${club.primaryHex}"/>
    <path d="M40 47 Q64 41 90 49 L86 52 Q64 46 42 50 Z" fill="${club.secondaryHex}"/>
    <text x="10" y="22" fill="#d9a441" font-family="sans-serif" font-weight="700" font-size="14">#${athlete.jerseyNumber}</text>
    <text x="96" y="22" fill="#b7afa2" font-family="sans-serif" font-weight="600" font-size="12">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Forgets every cached portrait and any probe bookkeeping (used between tests and on roster reloads). */
export function resetPortraitCache(): void {
  resolvedCache.clear();
  probesInFlight.clear();
}

function probePhoto(key: string, attempt: number, createImage: ImageFactory): void {
  const ext = PHOTO_EXTENSIONS[attempt];
  if (ext === undefined) {
    // Neither .jpg nor .png exists: the SVG scouting card stays, and the settled cache entry stops re-probing
    probesInFlight.delete(key);
    return;
  }
  const url = `${PORTRAIT_DIR}/${encodeURIComponent(key)}.${ext}`;
  const img = createImage();
  img.onload = () => {
    resolvedCache.set(key, url);
    const listeners = probesInFlight.get(key) ?? [];
    probesInFlight.delete(key);
    for (const notify of listeners) notify(url);
  };
  img.onerror = () => probePhoto(key, attempt + 1, createImage);
  img.src = url;
}

/**
 * Returns a usable portrait URL immediately (the SVG scouting card) and, in the background, probes for a real
 * `<portraitKey>.jpg` then `<portraitKey>.png`. `onUpgrade` fires with the photo URL as soon as one loads.
 * Callers that arrive while a probe is running share it and are notified too, so a HUD that re-renders every
 * frame never starts duplicate downloads.
 */
export function resolvePortraitSrc(
  athlete: AthleteRegistration,
  club: ClubDefinition,
  onUpgrade?: UpgradeListener,
  createImage: ImageFactory | undefined = typeof Image === 'undefined' ? undefined : () => new Image(),
): string {
  const key = athlete.portraitKey;

  const waiting = probesInFlight.get(key);
  if (waiting) {
    if (onUpgrade) waiting.push(onUpgrade);
    return resolvedCache.get(key) ?? buildFallbackPortraitDataUri(athlete, club);
  }
  const cached = resolvedCache.get(key);
  if (cached) return cached;

  const fallback = buildFallbackPortraitDataUri(athlete, club);
  resolvedCache.set(key, fallback);
  if (createImage) {
    probesInFlight.set(key, onUpgrade ? [onUpgrade] : []);
    probePhoto(key, 0, createImage);
  }
  return fallback;
}
