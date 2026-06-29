import { PLAYER_CONFIG, UI_CONFIG } from '../config/gameConfig'

export function renderGameLayout() {
  return `
    <div class="hud">
      <div class="hud__title">
        <h1>${UI_CONFIG.title}</h1>
      </div>
      <div class="panel gold-panel">
        <span>Gold</span>
        <strong class="gold-value">${PLAYER_CONFIG.startingGold}</strong>
      </div>
    </div>
    <div class="vessel-hud is-hidden" aria-live="polite">
      <div class="vessel-hud__panel">
        <div>
          <p class="eyebrow">Vessel View</p>
          <h2 class="vessel-name-value">${PLAYER_CONFIG.defaultName}</h2>
        </div>
        <button class="vessel-hud__close" type="button" aria-label="Close vessel view">Close</button>
      </div>
      <div class="vessel-hud__stats">
        <div class="vessel-hud__stat">
          <span>Movement points</span>
          <strong class="movement-points-value">${PLAYER_CONFIG.startingMovementPoints} (awaiting course)</strong>
        </div>
        <div class="vessel-hud__stat">
          <span>Cannon power</span>
          <strong class="player-cannon-value">${PLAYER_CONFIG.stats.cannonPower}</strong>
        </div>
        <div class="vessel-hud__stat">
          <span>Boarding power</span>
          <strong class="player-boarding-value">${PLAYER_CONFIG.stats.boardingPower}</strong>
        </div>
        <div class="vessel-hud__stat">
          <span>Hull strength</span>
          <strong class="player-hull-value">${PLAYER_CONFIG.stats.hullStrength}/${PLAYER_CONFIG.stats.hullStrength}</strong>
        </div>
        <div class="vessel-hud__stat">
          <span>Courage</span>
          <strong class="player-courage-value">${Math.round(PLAYER_CONFIG.stats.courage * 100)}%</strong>
        </div>
        <div class="vessel-hud__stat">
          <span>Fire accuracy</span>
          <strong class="player-accuracy-value">${Math.round(PLAYER_CONFIG.stats.fireAccuracy * 100)}%</strong>
        </div>
      </div>
      <div class="cargo-strip">
        <div class="cargo-strip__header">
          <span>Cargo Hold</span>
          <strong class="cargo-strip__summary">0 filled</strong>
        </div>
        <div class="cargo-slots" aria-label="Cargo slots"></div>
        <p class="cargo-strip__hint">${UI_CONFIG.cargoHint}</p>
      </div>
    </div>
    <div class="path-tooltip is-hidden">
      <span class="path-tooltip__label">0 MP</span>
    </div>
    <div class="pirate-hud is-hidden" aria-live="polite">
      <div class="pirate-hud__header">
        <div>
          <p class="eyebrow">Pirate Sighted</p>
          <h2 class="pirate-hud__title">Marauder</h2>
        </div>
        <button class="pirate-hud__close" type="button" aria-label="Close pirate view">Close</button>
      </div>
      <div class="pirate-hud__stats">
        <div class="pirate-hud__stat"><span>Heading</span><strong class="pirate-destination-value">Unknown</strong></div>
        <div class="pirate-hud__stat"><span>Moves In</span><strong class="pirate-turns-value">0 turns</strong></div>
        <div class="pirate-hud__stat"><span>Loot</span><strong class="pirate-loot-value">0 gold</strong></div>
        <div class="pirate-hud__stat"><span>Cannon power</span><strong class="pirate-cannon-value">0</strong></div>
        <div class="pirate-hud__stat"><span>Boarding power</span><strong class="pirate-boarding-value">0</strong></div>
        <div class="pirate-hud__stat"><span>Hull strength</span><strong class="pirate-hull-value">0/0</strong></div>
        <div class="pirate-hud__stat"><span>Courage</span><strong class="pirate-courage-value">0%</strong></div>
        <div class="pirate-hud__stat"><span>Fire accuracy</span><strong class="pirate-accuracy-value">0%</strong></div>
      </div>
      <p class="pirate-hud__manifest">Cargo: none</p>
    </div>
    <div class="cargo-tooltip is-hidden" role="tooltip">
      <span class="cargo-tooltip__label">Cargo</span>
    </div>
    <div class="port-dialog is-hidden" aria-hidden="true">
      <div class="port-dialog__scrim"></div>
      <div class="port-dialog__panel" role="dialog" aria-modal="true" aria-labelledby="port-dialog-title">
        <div class="port-dialog__header">
          <div>
            <p class="eyebrow">Harbour Market</p>
            <h3 id="port-dialog-title">Take On Cargo</h3>
            <p class="port-dialog__subtitle"></p>
          </div>
          <button class="port-dialog__close" type="button" aria-label="Close cargo dialog">Close</button>
        </div>
        <div class="port-dialog__content">
          <section class="port-dialog__section"><div class="port-dialog__section-title">Port Offer</div><div class="port-offer"></div></section>
          <section class="port-dialog__section"><div class="port-dialog__section-title">Vessel</div><div class="port-vessel"></div></section>
          <section class="port-dialog__section"><div class="port-dialog__section-title">Sell Back To Port</div><div class="port-sellback"></div></section>
        </div>
        <div class="port-dialog__footer">
          <p class="port-dialog__message">${UI_CONFIG.portTradeHint}</p>
          <button class="port-dialog__accept" type="button">Trade</button>
        </div>
      </div>
    </div>
    <div class="canvas-wrap">
      <canvas class="game-canvas" aria-label="Pirate world"></canvas>
    </div>
    <div class="battle-overlay is-hidden" aria-hidden="true">
      <div class="battle-overlay__panel" role="dialog" aria-modal="true" aria-labelledby="battle-overlay-title">
        <div class="battle-overlay__header">
          <div>
            <p class="eyebrow">Sea Battle</p>
            <h2 id="battle-overlay-title">${UI_CONFIG.battleTitle}</h2>
          </div>
          <button class="battle-overlay__close" type="button">Close</button>
        </div>
        <div class="battle-overlay__ships">
          <section class="battle-ship-card">
            <p class="battle-ship-card__eyebrow">Player Ship</p>
            <h3 class="battle-player-name">${PLAYER_CONFIG.defaultName}</h3>
            <p class="battle-ship-card__stats battle-player-stats"></p>
          </section>
          <section class="battle-ship-card">
            <p class="battle-ship-card__eyebrow">Pirate Ship</p>
            <h3 class="battle-pirate-name">Corsair</h3>
            <p class="battle-ship-card__stats battle-pirate-stats"></p>
          </section>
        </div>
        <p class="battle-overlay__message">Choose how to engage.</p>
        <div class="battle-overlay__actions">
          <button class="battle-action-button" data-action="flee" type="button">Flee</button>
          <button class="battle-action-button" data-action="fire" type="button">Fire cannons</button>
          <button class="battle-action-button" data-action="board" type="button">Board ship</button>
        </div>
      </div>
    </div>
  `
}
