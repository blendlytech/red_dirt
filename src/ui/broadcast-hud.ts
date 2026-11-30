import type { DugoutDilemma } from '../events/dugout-events';
import type { CameraMode } from '../render/camera-director';
import type { QualityPresetName } from '../render/quality-manager';
import type { ClubDefinition } from '../sim/clubs-data';
import { STRIKE_ZONE } from '../sim/coordinates';
import type { PitchType, RosterPool } from '../sim/roster-pool';
import type { GameMode, MatchSimSnapshot, StadiumId } from '../sim/rules-engine';
import { resolvePortraitSrc } from './portraits';

export interface HudCallbacks {
  onSelectMode(mode: GameMode): void;
  onSelectStadium(id: StadiumId): void;
  onSelectCamera(mode: CameraMode): void;
  onSelectQuality(preset: QualityPresetName): void;
  onPitchAction(): void;
  onSwingAction(power: boolean): void;
  onDugoutChoice(choiceIndex: number): void;
}

export interface HudFrameExtras {
  aimXY: readonly [number, number];
  selectedPitch: PitchType;
  lastPitchMph: number;
  boothCaption: string;
  quality: QualityPresetName;
  cameraMode: CameraMode;
  activeDilemma?: DugoutDilemma | null;
  controllerWarning?: string | null;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Makes any string safe to drop into element text or a quoted attribute of the HUD markup. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

export class BroadcastHud {
  private lastHtml = '';

  constructor(
    private readonly root: HTMLElement,
    private readonly pool: RosterPool,
    private awayClub: ClubDefinition,
    private homeClub: ClubDefinition,
    private readonly cb: HudCallbacks,
  ) {}

  render(snap: MatchSimSnapshot, extras: HudFrameExtras): void {
    const batterMeta = this.pool.getMeta(snap.currentBatterIndex);
    const pitcherMeta = this.pool.getMeta(snap.currentPitcherIndex);
    const batClub = snap.isTopInning ? this.awayClub : this.homeClub;
    const portraitKey = batterMeta.portraitKey;
    const portraitSrc = resolvePortraitSrc(batterMeta, batClub, (upgradedUrl) =>
      this.applyPortraitUpgrade(portraitKey, upgradedUrl),
    );

    const ab = this.pool.atBats[snap.currentBatterIndex] ?? 0;
    const hits = this.pool.hits[snap.currentBatterIndex] ?? 0;
    // No at-bats yet means no average; broadcasts print .--- rather than inventing one
    const avg = ab > 0 ? (hits / ab).toFixed(3).replace(/^0/, '') : '.---';
    const staminaPct = Math.round((this.pool.stamina[snap.currentPitcherIndex] ?? 1) * 100);

    // The strike-zone box IS the zone: 0%/100% are its edges, so a missed aim draws outside the box
    const reticleLeft = ((extras.aimXY[0] + STRIKE_ZONE.halfWidthX) / (2 * STRIKE_ZONE.halfWidthX)) * 100;
    const reticleTop =
      (1 - (extras.aimXY[1] - STRIKE_ZONE.bottomY) / (STRIKE_ZONE.topY - STRIKE_ZONE.bottomY)) * 100;

    const basesLabel = [
      snap.bases.first !== null ? '1B' : '·',
      snap.bases.second !== null ? '2B' : '·',
      snap.bases.third !== null ? '3B' : '·',
    ].join(' ');

    const html = `
      <header class="rd-topbar">
        <div class="rd-brand">RED DIRT // INDEPENDENT BASEBALL</div>
        <div class="rd-controls-strip">
          <select class="rd-select" id="rd-mode-sel" aria-label="Game Mode">
            ${this.opt('exhibition_1p', '9-Inn Exhibition (1P)', snap.mode)}
            ${this.opt('exhibition_2p', '9-Inn Local 2P', snap.mode)}
            ${this.opt('batting_practice', 'Batting Practice', snap.mode)}
            ${this.opt('fielding_drill', 'Fielding Drill', snap.mode)}
            ${this.opt('home_run_derby', 'Home Run Derby', snap.mode)}
          </select>
          <select class="rd-select" id="rd-stadium-sel" aria-label="Ballpark">
            ${this.opt('washita_municipal', 'Washita Municipal (Day)', snap.stadiumId)}
            ${this.opt('ironworks_fairgrounds', 'Ironworks Park (Twilight)', snap.stadiumId)}
          </select>
          <select class="rd-select" id="rd-cam-sel" aria-label="Broadcast Camera">
            ${this.opt('batter', 'Batter View', extras.cameraMode)}
            ${this.opt('pitcher', 'Pitcher Broadcast', extras.cameraMode)}
            ${this.opt('broadcast_high', 'Press Box High', extras.cameraMode)}
            ${this.opt('fielding_follow', 'Fielding Pursuit', extras.cameraMode)}
          </select>
          <select class="rd-select" id="rd-qual-sel" aria-label="Graphics Preset">
            ${this.opt('integrated', 'GPU: Integrated (60 FPS)', extras.quality)}
            ${this.opt('balanced', 'GPU: Balanced', extras.quality)}
            ${this.opt('ultra', 'GPU: Ultra Showcase', extras.quality)}
          </select>
          <button class="rd-btn rd-btn-primary" id="rd-pitch-btn">Deliver Pitch [Space]</button>
          <button class="rd-btn" id="rd-swing-btn">Contact Swing</button>
          <button class="rd-btn" id="rd-power-btn">Power Swing [F]</button>
        </div>
      </header>

      <div class="rd-strikezone-wrap">
        <div class="rd-reticle" style="left:${reticleLeft.toFixed(1)}%; top:${reticleTop.toFixed(1)}%;"></div>
      </div>

      <div class="rd-booth-ticker" role="status">
        ${extras.controllerWarning ? `<strong>[Controller]</strong> ${escapeHtml(extras.controllerWarning)} — ` : ''}
        ${escapeHtml(extras.boothCaption)}
      </div>

      <footer class="rd-bottom-row">
        <section class="rd-scouting-card">
          <img id="rd-active-portrait" class="rd-portrait-img" data-portrait-key="${escapeHtml(portraitKey)}" src="${escapeHtml(portraitSrc)}" alt="${escapeHtml(batterMeta.fullName)} scouting portrait" />
          <div class="rd-player-meta">
            <h3>#${batterMeta.jerseyNumber} ${escapeHtml(batterMeta.fullName)} (${escapeHtml(batterMeta.primaryPos)})</h3>
            <p>Bats: ${escapeHtml(batterMeta.bats)} · AVG ${avg} · CON ${Math.round(this.pool.contact[snap.currentBatterIndex] ?? 60)} · POW ${Math.round(this.pool.power[snap.currentBatterIndex] ?? 60)}</p>
            <p>Pitching: ${escapeHtml(pitcherMeta.fullName)} (${staminaPct}% Stamina · [${escapeHtml(extras.selectedPitch.replace(/_/g, ' ').toUpperCase())}])</p>
          </div>
        </section>

        <section class="rd-scorebug" aria-label="Broadcast Scorebug">
          <div class="rd-club-lines">
            <div class="rd-club-row"><span>${escapeHtml(this.awayClub.abbreviation)}</span><span>${snap.awayScore} (H:${snap.awayHits} E:${snap.awayErrors})</span></div>
            <div class="rd-club-row"><span>${escapeHtml(this.homeClub.abbreviation)}</span><span>${snap.homeScore} (H:${snap.homeHits} E:${snap.homeErrors})</span></div>
          </div>
          <div class="rd-state-box">
            <div><strong>${snap.isTopInning ? 'TOP' : 'BOT'} ${snap.inning}</strong> · ${snap.outs} OUT</div>
            <div>COUNT <strong>${snap.balls}-${snap.strikes}</strong></div>
            <div>BASES: ${basesLabel}</div>
          </div>
          <div class="rd-gun-box">
            <div class="rd-mph">${extras.lastPitchMph.toFixed(1)} MPH</div>
            <div class="rd-gun-sub">${
              snap.mode === 'home_run_derby'
                ? `DERBY HR: ${snap.derbyHomeRuns} (${snap.derbyOutsRemaining} OUTS LEFT)`
                : 'RADAR GUN'
            }</div>
          </div>
        </section>
      </footer>

      ${extras.activeDilemma ? this.renderDilemmaModal(extras.activeDilemma) : ''}
    `;

    // Rebuilding on identical markup would collapse an open <select> and re-create the portrait for nothing
    if (html === this.lastHtml && this.root.childElementCount > 0) return;
    this.lastHtml = html;
    this.root.innerHTML = html;
    this.bindEvents();
  }

  private applyPortraitUpgrade(portraitKey: string, url: string): void {
    const el = this.root.querySelector<HTMLImageElement>('#rd-active-portrait');
    // A photo that finishes after the batter changed belongs to the previous card, not this one
    if (el && el.dataset.portraitKey === portraitKey) el.src = url;
  }

  // Risk tags and odds stay on the data model; the player only ever sees the wording of each option
  private renderDilemmaModal(d: DugoutDilemma): string {
    return `
      <div class="rd-modal-backdrop" id="rd-dugout-modal">
        <div class="rd-dugout-modal" role="dialog" aria-modal="true" aria-labelledby="rd-dugout-title">
          <h2 id="rd-dugout-title">CLUBHOUSE // ${escapeHtml(d.title)}</h2>
          <p class="rd-modal-copy">${escapeHtml(d.situation)}</p>
          <div class="rd-dugout-choices">
            ${d.choices
              .map(
                (c, idx) =>
                  `<button class="rd-choice-btn" data-choice-idx="${idx}"><strong>${idx + 1}.</strong> ${escapeHtml(c.label)}</button>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  private opt(val: string, label: string, active: string): string {
    return `<option value="${escapeHtml(val)}" ${val === active ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  }

  private bindEvents(): void {
    this.root.querySelector<HTMLSelectElement>('#rd-mode-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectMode((e.target as HTMLSelectElement).value as GameMode);
    });
    this.root.querySelector<HTMLSelectElement>('#rd-stadium-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectStadium((e.target as HTMLSelectElement).value as StadiumId);
    });
    this.root.querySelector<HTMLSelectElement>('#rd-cam-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectCamera((e.target as HTMLSelectElement).value as CameraMode);
    });
    this.root.querySelector<HTMLSelectElement>('#rd-qual-sel')?.addEventListener('change', (e) => {
      this.cb.onSelectQuality((e.target as HTMLSelectElement).value as QualityPresetName);
    });
    this.root.querySelector('#rd-pitch-btn')?.addEventListener('click', () => this.cb.onPitchAction());
    this.root.querySelector('#rd-swing-btn')?.addEventListener('click', () => this.cb.onSwingAction(false));
    this.root.querySelector('#rd-power-btn')?.addEventListener('click', () => this.cb.onSwingAction(true));
    this.root.querySelectorAll<HTMLButtonElement>('.rd-choice-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onDugoutChoice(Number(btn.dataset.choiceIdx ?? 0));
      });
    });
  }
}
