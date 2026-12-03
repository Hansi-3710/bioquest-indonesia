import { get, post, patch, del, api, setCsrf, ApiError } from './api.js';
import { esc, $, $$, hydrate, toast, fmtDate, fmtDateTime, pct } from './ui.js';
import { NAV, BACK, BADGE, LOGO, ILL, speciesIcon } from './icons.js';
import { buildHeatPoints } from './map-heat.js';

const S = {
  user: null, view: 'boot', arg: null, summary: null, species: [], mapPins: [], mapHeat: null, lb: null,
  lbScope: 'community', mapMode: 'observations', mapTileError: false,
  mapFilters: {
    speciesMode: 'all', categories: [], species: [], range: 'all', from: '', to: ''
  },
  mapLoading: false, mapError: '',
  authTab: 'login', err: '', ob: 0, busy: false,
  cap: { files: [], urls: [], lat: null, lon: null, notes: '', place: '', share: false },
  result: null, saved: null, mine: []
};
const bySlug = (slug) => S.species.find((s) => s.slug === slug);
const screen = $('#screen');
const MAP_CATEGORIES = [
  ['animals', 'Animals'], ['plants', 'Plants'], ['mammals', 'Mammals'], ['birds', 'Birds'],
  ['reptiles', 'Reptiles'], ['amphibians', 'Amphibians'], ['insects', 'Insects'], ['other', 'Other']
];

// ---------------------------------------------------------------- small views
const art = (sp, wide) => sp
  ? `<div class="ph ${wide ? 'w' : ''}" data-bg="${esc(sp.colors[0])},${esc(sp.colors[1])}">${speciesIcon(sp.kind)}</div>` : '';
const speciesTile = (s) => `<button class="sp" data-go="sp" data-arg="${esc(s.slug)}" aria-label="${s.found ? esc(s.name) : 'Undiscovered species'}">
  <div class="ph ${s.found ? '' : 'lock'}" ${s.found ? `data-bg="${esc(s.colors[0])},${esc(s.colors[1])}"` : ''}>${s.found ? speciesIcon(s.kind) : '<span>?</span>'}</div>
  <b>${s.found ? esc(s.name) : '???'}</b><span class="mute sm">${s.found ? fmtDate(s.firstAt, { month: 'short', day: 'numeric' }) : 'Not found yet'}</span></button>`;
const backBtn = (to = 'home') => `<div class="top"><button class="iconbtn" data-go="${to}" aria-label="Back">${BACK}</button></div>`;
const statusTag = (s) => `<span class="tag ${esc(s.iucn)}">${esc(s.status)}</span>`;
const errBox = () => (S.err ? `<p class="error" role="alert">${esc(S.err)}</p>` : '');

// ---------------------------------------------------------------- views
const V = {
  boot: () => '<div style="padding-top:120px"><div class="spinner" role="status" aria-label="Loading"></div></div>',

  auth() {
    const reg = S.authTab === 'register';
    return `<div class="auth"><div class="brand">${LOGO}<b>BioQuest Indonesia</b></div>
      <p class="mute">Photograph the plants and animals around you and help researchers protect Indonesia's biodiversity.</p>
      <div class="seg" role="tablist"><button role="tab" class="${reg ? '' : 'on'}" data-act="tab" data-arg="login">Sign in</button><button role="tab" class="${reg ? 'on' : ''}" data-act="tab" data-arg="register">Create account</button></div>
      ${errBox()}
      <form data-form="${reg ? 'register' : 'login'}" novalidate>
        ${reg ? `<label class="field"><span>Display name</span><input class="input" name="displayName" required minlength="2" maxlength="30" autocomplete="nickname"><span class="hint">Shown on leaderboards. Please don't use your full real name.</span></label>
        <label class="field"><span>School or community <small>(optional)</small></span><input class="input" name="community" maxlength="60" placeholder="e.g. SMA 3 Bandung"></label>` : ''}
        <label class="field"><span>Email</span><input class="input" type="email" name="email" required autocomplete="email" inputmode="email" maxlength="254"></label>
        <label class="field"><span>Password</span><input class="input" type="password" name="password" required autocomplete="${reg ? 'new-password' : 'current-password'}" ${reg ? 'minlength="12"' : ''} maxlength="200">
          ${reg ? '<span class="hint">At least 12 characters. A short sentence works well.</span>' : ''}</label>
        ${reg ? `<label class="check"><input type="checkbox" name="consentResearch"><span><b>Share my verified photos with researchers.</b> They may be used to train species-identification models. You can change this any time in Profile.</span></label>
        <label class="check"><input type="checkbox" name="acceptTerms" required><span>I understand how BioQuest handles my data: photos are encrypted, locations are shown only as approximate areas, and I can delete everything whenever I like.</span></label>` : ''}
        <button class="btn" type="submit" ${S.busy ? 'disabled' : ''}>${reg ? 'Create account' : 'Sign in'}</button>
      </form>
      <p class="mute sm" style="margin-top:16px;text-align:center">Are you a researcher? <a href="/research">Go to the research dashboard</a></p></div>`;
  },

  ob() {
    const slides = [
      ['Discover nature', 'Take a photo of any plant or animal around you and let AI suggest what it is.', ILL.p],
      ['Build your collection', 'Confirm your finds, earn points and badges, and collect species across Indonesia.', ILL.t],
      ['Protect biodiversity', "Your verified sightings help researchers understand and protect Indonesia's wildlife.", ILL.g]
    ];
    const [t, d, a] = slides[S.ob];
    return `<div style="text-align:center;padding-top:14px"><div style="text-align:right"><button class="chip" data-act="onboarded">Skip</button></div>
      <div style="margin:10px 0">${a}</div><h2 style="font-size:24px;color:var(--forest)">${t}</h2><p class="mute" style="margin:10px 8px 22px;font-size:15px">${d}</p>
      <button class="btn" data-act="${S.ob < 2 ? 'next-ob' : 'onboarded'}">${S.ob < 2 ? 'Next' : 'Get started'}</button>
      <div class="dots" style="margin-top:14px">${[0, 1, 2].map((k) => `<span class="${k === S.ob ? 'on' : ''}"></span>`).join('')}</div></div>`;
  },

  home() {
    const m = S.summary; const c = m.challenges[0];
    const recent = S.species.filter((s) => s.found).sort((a, b) => new Date(b.firstAt) - new Date(a.firstAt)).slice(0, 3);
    return `<div class="row"><div style="flex:1"><h1 style="font-size:22px">Hi, ${esc(m.displayName)}!</h1><div class="mute">Level ${m.level} · ${m.speciesFound} of ${m.speciesTotal} species found</div></div>
      <div class="card" style="margin:0;padding:8px 14px;text-align:center"><div class="num">${m.points}</div><div class="mute sm">points</div></div></div>
      <div class="card" style="margin-top:14px"><div class="row between"><b>Progress to level ${m.level + 1}</b><span class="mute">${m.xp} / 1,000</span></div>
        <div class="bar" style="margin:8px 0 0"><i data-w="${m.xp / 10}"></i></div></div>
      ${ILL.t}
      <button class="btn" data-go="cap" style="min-height:64px;font-size:18px">Take a photo</button>
      <button class="btn alt" data-act="upload" style="margin-top:10px">Upload from gallery</button>
      <div class="grid g2" style="margin:12px 0"><button class="btn alt" data-go="disc">My discoveries</button><button class="btn alt" data-go="map">Explore map</button>
        <button class="btn alt" data-go="chal">Challenges</button><button class="btn alt" data-go="lead">Leaderboard</button></div>
      <button class="card sp" data-go="chal" style="display:block"><b>This week's challenge</b><div class="mute" style="margin:4px 0 8px">${esc(c.title)}</div><div class="bar"><i data-w="${c.value / c.goal * 100}"></i></div></button>
      <h3 style="margin:8px 0">Recent discoveries</h3>
      ${recent.length ? `<div class="grid g3">${recent.map(speciesTile).join('')}</div>` : '<p class="mute">Nothing yet. Take your first photo to start your collection.</p>'}`;
  },

  cap() {
    return `${backBtn()}<h2>Capture biodiversity</h2><p class="mute" style="margin:4px 0 16px">Take a clear photo of a plant or animal. Videos are welcome too.</p>
      ${errBox()}<button class="btn" data-act="cam" style="min-height:64px;font-size:18px">Take photo</button>
      <button class="btn alt" data-act="upload" style="margin-top:10px">Upload from gallery</button>
      <p class="mute sm" style="margin-top:14px">JPG, PNG or WebP photos up to 12 MB, MP4 or WebM videos up to 40 MB. Hidden location data inside photos is always removed.</p>`;
  },

  prev() {
    const c = S.cap;
    const media = c.files.map((f, i) => f.type.startsWith('video/')
      ? `<div class="photo"><video src="${c.urls[i]}" controls muted playsinline></video></div>`
      : `<div class="photo"><img src="${c.urls[i]}" alt="Your photo ${i + 1}"></div>`).join('');
    return `${backBtn('cap')}<h2>Your photo</h2><div style="margin:10px 0">${media}</div>${errBox()}
      <form data-form="upload" novalidate>
        <div class="card"><div class="row between"><div><b>Location</b><div class="mute sm" id="locState">${c.lat != null ? 'Added. Others only ever see an approximate area.' : 'Optional. GPS is needed for maps; others only see an approximate area.'}</div></div>
          <button type="button" class="btn sm alt" data-act="locate">${c.lat != null ? 'Update' : 'Add'}</button></div></div>
        <label class="field"><span>Place name <small>(optional)</small></span><input class="input" name="place" maxlength="80" value="${esc(c.place)}" placeholder="e.g. Pond Loop, Taman Hijau"></label>
        <label class="field"><span>Notes <small>(optional)</small></span><textarea class="input" name="notes" maxlength="500" rows="3" placeholder="What was it doing?">${esc(c.notes)}</textarea></label>
        <label class="check"><input type="checkbox" name="share" ${c.share ? 'checked' : ''}><span>Let researchers use this sighting to improve species identification.</span></label>
        <button class="btn" type="submit">Analyze with AI</button></form>`;
  },

  ana: () => `<div style="text-align:center;padding-top:90px"><div class="spinner" role="status"></div><h2 style="margin-top:20px">Uploading and analyzing…</h2>
    <p class="mute" style="margin:8px 0">Your photo is encrypted before it is stored.</p></div>`,

  id() {
    const r = S.result; const sug = r.suggestions; const top = sug[0];
    const pickGrid = `<div class="pick">${S.species.map((s) => `<button class="sp" data-act="manual" data-arg="${esc(s.slug)}"><div class="ph" data-bg="${esc(s.colors[0])},${esc(s.colors[1])}">${speciesIcon(s.kind)}</div><b>${esc(s.name)}</b></button>`).join('')}</div>`;
    const photo = r.observation.media[0]?.thumbUrl ? `<div class="photo"><img src="${esc(r.observation.media[0].thumbUrl)}" alt="Your photo"></div>` : '';
    if (!top || S.arg === 'pick') {
      return `${S.arg === 'pick' ? backBtn('id') : ''}<h2>${top ? "Let's fix it" : 'What did you find?'}</h2>${photo}
        ${top ? '<p class="mute" style="margin:4px 0 12px">Your correction helps researchers train better models.</p>'
          : '<p class="mute" style="margin:4px 0 12px">No identification model is live yet, so choose the species yourself. Researchers will double-check it.</p>'}
        ${errBox()}${pickGrid}<button class="btn alt" data-act="unsure" style="margin-top:14px">I'm not sure — send to researchers</button>`;
    }
    return `<div class="tag NT" style="margin-bottom:8px">AI suggestion</div><h2>Possible match</h2>${photo}
      <div class="card"><h2 style="font-size:20px">${esc(top.species.name)}</h2><i class="mute">${esc(top.species.scientific)}</i>
        <div class="row" style="margin:8px 0">${statusTag(top.species)}<b style="margin-left:auto">${pct(top.confidence)} confident</b></div>
        <div class="bar"><i data-w="${top.confidence * 100}"></i></div>
        <p style="margin-top:10px">${esc(top.species.description)}</p><p class="mute" style="margin-top:6px"><b>Why it matters:</b> ${esc(top.species.why)}</p></div>
      ${sug.length > 1 ? `<div class="card"><b>Other possibilities</b><table>${sug.slice(1).map((s) => `<tr><td>${esc(s.species.name)}</td><td><b>${pct(s.confidence)}</b></td></tr>`).join('')}</table></div>` : ''}
      ${errBox()}<button class="btn" data-act="accept">This looks correct</button>
      <button class="btn alt" data-go-arg="id|pick" style="margin-top:10px">This is incorrect</button>`;
  },

  saved() {
    const x = S.saved; const sp = x.observation.species;
    return `<div class="celebrate"><div style="width:64px;margin:0 auto">${BADGE}</div><h1>Sighting saved</h1><div class="pts">+${x.pointsAwarded} points</div>
      ${x.isFirst ? '<p class="mute">First time you found this species!</p>' : ''}</div>
      ${sp ? `<div class="card"><div class="row"><div style="width:76px;flex:none">${art(sp)}</div><div><b>${esc(sp.name)}</b><div class="mute sm">${x.observation.placeLabel ? esc(x.observation.placeLabel) + '<br>' : ''}Just now</div></div></div>
        <table><tr><td>Verification</td><td><span class="tag pending">${x.observation.shareForResearch ? 'Waiting for researcher review' : 'Private (not shared)'}</span></td></tr></table></div>` : '<div class="card"><b>Saved for review</b><p class="mute sm">Researchers will help identify this one.</p></div>'}
      ${x.unlocked.map((n) => `<div class="card" style="background:var(--warn-bg);text-align:center"><div style="width:44px;margin:0 auto">${BADGE}</div><b>Badge unlocked: ${esc(n)}</b></div>`).join('')}
      <div class="bar"><i data-w="${x.totals.xp / 10}"></i></div><p class="mute sm" style="margin:4px 0 14px">${x.totals.xp} / 1,000 · Level ${x.totals.level}</p>
      ${sp ? `<button class="btn" data-go="sp" data-arg="${esc(sp.slug)}">See in my collection</button>` : ''}
      <button class="btn alt" data-go="home" style="margin-top:10px">Back to home</button>`;
  },

  disc() {
    const n = S.species.filter((s) => s.found).length;
    return `${backBtn()}<h2>My discoveries</h2><div class="card" style="margin:10px 0"><span class="num">${n} / ${S.species.length}</span> species discovered<div class="bar" style="margin-top:8px"><i data-w="${n / S.species.length * 100}"></i></div></div>
      <div class="grid g3">${S.species.map(speciesTile).join('')}</div>`;
  },

  sp() {
    const x = bySlug(S.arg); if (!x) return backBtn('disc') + '<p>Species not found.</p>';
    const mine = S.mine.filter((o) => o.species?.slug === x.slug);
    return `${backBtn('disc')}${art(x, true)}<h1 style="margin-top:10px">${esc(x.name)}</h1><i class="mute">${esc(x.scientific)}</i> ${statusTag(x)}
      <div class="card" style="margin-top:12px"><b>About</b><p>${esc(x.description)}</p><b>Habitat</b><p>${esc(x.habitat)}</p><b>Why it matters</b><p>${esc(x.why)}</p></div>
      <div class="card"><b>Your sightings</b>${x.found ? `<div class="mute" style="margin:4px 0 8px">First found ${fmtDate(x.firstAt)}${x.firstPlace ? ' · ' + esc(x.firstPlace) : ''}<br>Seen <b>${x.count}</b> time${x.count > 1 ? 's' : ''}</div>
        <div class="thumbs">${mine.flatMap((o) => o.media.filter((m) => m.thumbUrl).map((m) => `<img src="${esc(m.thumbUrl)}" alt="Your photo of ${esc(x.name)}" loading="lazy">`)).join('')}</div>`
        : '<div class="mute" style="margin-top:4px">Not discovered yet. Go find one!</div>'}</div>`;
  },

  chal() {
    return `${backBtn()}<h2>Weekly challenges</h2><p class="mute" style="margin:4px 0 12px">Finish challenges to earn bonus points. They reset every Monday.</p>
      ${S.summary.challenges.map((c) => `<div class="card"><div class="row"><b style="flex:1">${esc(c.title)}</b><span class="tag NT">+${c.reward}</span></div>
        <div class="bar" style="margin:8px 0"><i data-w="${c.value / c.goal * 100}"></i></div>
        <div class="row"><span class="mute">${c.value} / ${c.goal}</span>${c.claimed ? '<span class="tag LC" style="margin-left:auto">Reward claimed</span>'
          : `<button class="btn sm" style="margin-left:auto" data-act="claim" data-arg="${c.id}" ${c.ready ? '' : 'disabled'}>Claim reward</button>`}</div></div>`).join('')}`;
  },

  lead() {
    const l = S.lb;
    return `${backBtn()}<h2>Leaderboard</h2><div class="row" style="margin:10px 0"><button class="chip ${S.lbScope === 'community' ? 'on' : ''}" data-act="lb" data-arg="community">${esc(l?.community || 'My community')}</button>
      <button class="chip ${S.lbScope === 'all' ? 'on' : ''}" data-act="lb" data-arg="all">Everyone</button></div>
      <div class="card">${l?.rows.length ? `<table><tr class="mute sm"><td>Rank</td><td>Explorer</td><td>Points</td><td>Species</td></tr>${l.rows.map((r) =>
        `<tr class="${r.me ? 'me' : ''}"><td>${r.rank}</td><td>${esc(r.name)}${r.me ? ' (you)' : ''}</td><td>${r.points}</td><td>${r.species}</td></tr>`).join('')}</table>`
        : '<p class="mute">No one is on the board yet. Save a sighting to be first.</p>'}</div>
      <p class="mute sm">Only display names are shown.</p>`;
  },

  map() {
    const customRange = S.mapFilters.range === 'custom';
    return `<h2>Explore map</h2>
      <div class="map-toolbar">
        <div class="map-modes" role="group" aria-label="Map display">
          ${[['observations', 'Observations'], ['heat', 'Species Heat Map']].map(([k, n]) =>
            `<button class="chip ${S.mapMode === k ? 'on' : ''}" data-act="mapmode" data-arg="${k}" aria-pressed="${S.mapMode === k}">${n}</button>`).join('')}
        </div>
      </div>
      <section class="map-filter-card" aria-label="Map filters">
        <div class="map-filter-heading"><div><h3>Filter sightings</h3><p class="mute sm">Changes apply as you make them.</p></div>
          <button class="map-reset" data-act="resetmapfilters">Reset filters</button></div>
        <div class="map-filter-grid">
          <div class="map-filter-section">
            <span class="map-filter-label">Species selection</span>
            <div class="map-filter-modes" role="group" aria-label="Species selection type">
              ${[['all', 'All species'], ['category', 'Categories'], ['species', 'Species']].map(([k, n]) =>
                `<button class="chip ${S.mapFilters.speciesMode === k ? 'on' : ''}" data-act="mapspeciesmode" data-arg="${k}" aria-pressed="${S.mapFilters.speciesMode === k}">${n}</button>`).join('')}
            </div>
            <div id="mapCategoryPanel" class="map-choice-panel" ${S.mapFilters.speciesMode !== 'category' ? 'hidden' : ''}>
              <p class="mute sm">Include sightings matching any selected category.</p>
              <div class="map-choice-list">
                ${MAP_CATEGORIES.map(([key, name]) => `<label class="map-choice">
                  <input type="checkbox" data-map-category="${key}" ${S.mapFilters.categories.includes(key) ? 'checked' : ''}>
                  <span>${name}</span></label>`).join('')}
              </div>
            </div>
            <div id="mapSpeciesPanel" class="map-choice-panel" ${S.mapFilters.speciesMode !== 'species' ? 'hidden' : ''}>
              <label class="sr" for="mapSpeciesSearch">Search species</label>
              <input id="mapSpeciesSearch" class="input map-species-search" type="search" placeholder="Search species">
              <div class="map-choice-list map-species-list">
                ${S.species.map((species) => `<label class="map-choice" data-map-name="${esc(species.name.toLowerCase())}">
                  <input type="checkbox" data-map-species="${esc(species.slug)}" ${S.mapFilters.species.includes(species.slug) ? 'checked' : ''}>
                  <span>${esc(species.name)}</span></label>`).join('')}
              </div>
            </div>
          </div>
          <div class="map-filter-section">
            <label class="map-filter-label" for="mapTimeRange">Time range</label>
            <select id="mapTimeRange" class="input">
              ${[['all', 'All time'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months'], ['custom', 'Custom range']]
                .map(([value, name]) => `<option value="${value}" ${S.mapFilters.range === value ? 'selected' : ''}>${name}</option>`).join('')}
            </select>
            <div id="mapCustomDates" class="map-custom-dates ${customRange ? 'enabled' : ''}" aria-disabled="${!customRange}">
              <label class="map-date-label">From<input id="mapDateFrom" class="input" type="date" value="${esc(S.mapFilters.from)}" ${customRange ? '' : 'disabled'}></label>
              <label class="map-date-label">To<input id="mapDateTo" class="input" type="date" value="${esc(S.mapFilters.to)}" ${customRange ? '' : 'disabled'}></label>
            </div>
            <div class="map-timeline-panel">
              <div class="map-timeline-heading"><b>Time window</b><span id="mapTimelineStatus">Drag to adjust the range</span></div>
              <div class="map-timeline">
                <div class="map-timeline-track"></div><div id="mapTimelineFill" class="map-timeline-fill"></div>
                <input id="mapRangeStart" type="range" min="0" max="1" value="0" aria-label="Start date of range">
                <input id="mapRangeEnd" type="range" min="0" max="1" value="1" aria-label="End date of range">
              </div>
              <div class="map-timeline-labels"><span id="mapTimelineFrom">—</span><span id="mapTimelineTo">—</span></div>
            </div>
          </div>
        </div>
      </section>
      <section class="map-result-card" aria-label="Filtered sighting map and breakdown">
        <div class="map-result-heading">
          <div><h3 id="mapTitle">Observations</h3><p id="mapDescription" class="mute sm"></p></div>
          <p class="map-count" aria-live="polite"><strong id="mapSightingsCount">—</strong><span> sightings included</span><small id="mapSpeciesCount"></small></p>
        </div>
        <div id="exploreMap" class="explore-map" role="application" aria-label="Interactive satellite map"></div>
        <div class="map-result-footer">
          <div id="mapLegend" class="map-legend" hidden aria-label="Relative sighting count per area, from fewer to more">
            <span>Fewer per area</span><i class="map-legend-gradient" aria-hidden="true"></i><span>More per area</span>
          </div>
          <span id="mapContext" class="map-context"></span>
        </div>
        <p id="mapStatus" class="mute sm map-status" role="status"></p>
        <div id="mapEmptyState" class="map-empty-state" hidden></div>
      </section>
      <section class="map-breakdown-card">
        <div class="map-breakdown-heading"><div><h3>Species breakdown</h3><p class="mute sm">Sightings and latest observation for the selected filters.</p></div></div>
        <div id="mapBreakdown" class="map-breakdown" tabindex="0" aria-label="Scrollable species breakdown"></div>
      </section>
      <p id="mapPrivacy" class="map-privacy mute sm"></p>`;
  },

  prof() {
    const m = S.summary; const u = S.user;
    return `<div class="row"><div class="ph" style="width:72px;flex:none;background:var(--forest);color:#fff;font-size:30px;font-weight:600;aspect-ratio:1">${esc(m.displayName.slice(0, 1).toUpperCase())}</div>
      <div><h2>${esc(m.displayName)}</h2><div class="mute">Level ${m.level} · ${esc(m.community)}</div></div></div>
      <div class="grid g2" style="margin:14px 0">${[[m.points, 'Points'], [m.speciesFound, 'Species'], [m.challengesDone, 'Challenges done'], [m.observations, 'Observations']].map(([n, l]) =>
        `<div class="card" style="margin:0;text-align:center"><div class="num">${n}</div><div class="mute sm">${l}</div></div>`).join('')}</div>
      <h3>Badges</h3><div class="grid g3" style="margin:8px 0 16px">${m.badges.map((b) => `<div class="card badge ${b.earned ? '' : 'off'}" style="margin:0" title="${esc(b.hint)}">${BADGE}<div>${esc(b.name)}</div></div>`).join('')}</div>
      <h3>Privacy & account</h3>
      <div class="card"><label class="check" style="margin:0"><input type="checkbox" data-act="consent" ${u.consentResearch ? 'checked' : ''}><span><b>Share verified sightings with researchers</b><br><span class="mute sm">Used to train species-identification models. Applies to future uploads.</span></span></label></div>
      <div class="card"><label class="check" style="margin:0"><input type="checkbox" data-act="community-map-consent" ${u.consentCommunityMap ? 'checked' : ''}><span><b>Include my sightings in the Species Heat Map</b><br><span class="mute sm">Your species, approximate cell and observation date contribute to community totals. Your name, photos and exact GPS are never included. Applies to eligible existing and future sightings; you can turn it off any time.</span></span></label></div>
      <form class="card" data-form="profile"><label class="field"><span>Display name</span><input class="input" name="displayName" value="${esc(m.displayName)}" maxlength="30" required></label>
        <label class="field"><span>School or community</span><input class="input" name="community" value="${esc(m.community)}" maxlength="60"></label><button class="btn alt" type="submit">Save changes</button></form>
      <div class="grid" style="margin-top:6px"><button class="btn alt" data-act="export">Download my data</button><button class="btn alt" data-act="pw-dialog">Change password</button>
        <button class="btn alt" data-act="logout">Sign out</button><button class="btn danger" data-act="del-dialog">Delete my account</button></div>
      <p class="mute sm" style="margin-top:14px;text-align:center">Deleting removes your account, photos, videos and locations permanently.</p>`;
  }
};

// ---------------------------------------------------------------- navigation & data
const NAV_ITEMS = [['home', 'Home'], ['disc', 'Discover'], ['cap', 'Camera'], ['map', 'Map'], ['prof', 'Profile']];
const NAV_GROUP = { home: 'home', disc: 'disc', sp: 'disc', map: 'map', prof: 'prof', cap: 'cap', prev: 'cap', id: 'cap', saved: 'cap', chal: 'home', lead: 'home' };

const loadSummary = async () => { S.summary = await get('/api/play/summary'); };
const loadSpecies = async () => { S.species = (await get('/api/play/species')).species; };
const localDateValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const localDate = (value) => new Date(`${value}T00:00:00`);
const dayNumber = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
const MAP_TIMELINE_DAYS = 400;

const LOADERS = {
  home: () => Promise.all([loadSummary(), loadSpecies()]),
  disc: loadSpecies, chal: loadSummary, prof: loadSummary,
  sp: async () => { await loadSpecies(); S.mine = (await get('/api/observations')).observations; },
  lead: async () => { S.lb = await get('/api/play/leaderboard?scope=' + S.lbScope); },
  map: async () => {
    const [map, species] = await Promise.all([get('/api/play/map?scope=all'), get('/api/play/species')]);
    S.mapPins = map.pins;
    S.species = species.species;
    S.mapHeat = null;
    S.mapError = '';
    if (S.mapMode === 'heat') {
      try {
        S.mapHeat = await get(heatMapUrl());
      } catch (e) {
        S.mapError = e.message;
        throw e;
      }
    }
  }
};

const SATELLITE_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_ATTRIBUTION = 'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community';
let exploreMap = null;
let mapMarkerLayer = null;
let mapHeatLayer = null;
let mapAutoFitModes = new Set();
let mapTimelineActiveHandle = 'end';
let heatRequestSequence = 0;
let heatRequestTimer = null;

function selectedDateRange() {
  const range = S.mapFilters.range;
  if (range === 'all') return null;
  if (range === 'custom') {
    if (!S.mapFilters.from || !S.mapFilters.to || S.mapFilters.from > S.mapFilters.to) return null;
    return { from: S.mapFilters.from, to: S.mapFilters.to };
  }
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - Number(range));
  return { from: localDateValue(start), to: localDateValue(end) };
}

function currentDateDomain() {
  const end = localDate(localDateValue(new Date()));
  const start = new Date(end);
  start.setDate(start.getDate() - MAP_TIMELINE_DAYS);
  return { start, end, span: MAP_TIMELINE_DAYS };
}

function dateAtMapOffset(offset, domain) {
  const date = new Date(domain.start);
  date.setDate(date.getDate() + offset);
  return date;
}

function getFilteredMapPins() {
  const dates = selectedDateRange();
  const invalidCustom = S.mapFilters.range === 'custom'
    && (!S.mapFilters.from || !S.mapFilters.to || S.mapFilters.from > S.mapFilters.to);
  if (invalidCustom) return [];
  const start = dates ? localDate(dates.from).getTime() : -Infinity;
  const endDate = dates ? localDate(dates.to) : null;
  if (endDate) endDate.setDate(endDate.getDate() + 1);
  const end = endDate ? endDate.getTime() : Infinity;
  return S.mapPins.filter((pin) => {
    if (S.mapFilters.speciesMode === 'species' && !S.mapFilters.species.includes(pin.slug)) return false;
    if (S.mapFilters.speciesMode === 'category' && !S.mapFilters.categories.some((category) => {
      if (category === 'animals') return !['tree', 'flower'].includes(pin.kind);
      if (category === 'plants') return ['tree', 'flower'].includes(pin.kind);
      if (category === 'other') return pin.kind === 'other';
      return `${category.slice(0, -1)}` === pin.kind;
    })) return false;
    const observedAt = new Date(pin.observedAt).getTime();
    return !Number.isFinite(observedAt) || (observedAt >= start && observedAt < end);
  });
}

function breakdownForPins(pins) {
  const species = new Map();
  for (const pin of pins) {
    const record = species.get(pin.slug) ?? { slug: pin.slug, name: pin.name, kind: pin.kind, count: 0, latestAt: pin.observedAt };
    record.count += 1;
    if (new Date(pin.observedAt) > new Date(record.latestAt)) record.latestAt = pin.observedAt;
    species.set(pin.slug, record);
  }
  return [...species.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function syncMapFilterControls() {
  if (!$('#mapTimeRange')) return;
  $$('[data-act="mapmode"]').forEach((button) => {
    const selected = button.dataset.arg === S.mapMode;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  $$('[data-act="mapspeciesmode"]').forEach((button) => {
    const selected = button.dataset.arg === S.mapFilters.speciesMode;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  $('#mapCategoryPanel').hidden = S.mapFilters.speciesMode !== 'category';
  $('#mapSpeciesPanel').hidden = S.mapFilters.speciesMode !== 'species';
  $$('[data-map-category]').forEach((input) => { input.checked = S.mapFilters.categories.includes(input.dataset.mapCategory); });
  $$('[data-map-species]').forEach((input) => { input.checked = S.mapFilters.species.includes(input.dataset.mapSpecies); });

  const custom = S.mapFilters.range === 'custom';
  const select = $('#mapTimeRange');
  if (select.value !== S.mapFilters.range) select.value = S.mapFilters.range;
  const domain = currentDateDomain();
  const minDate = localDateValue(domain.start);
  const maxDate = localDateValue(domain.end);
  const customDates = $('#mapCustomDates');
  customDates.classList.toggle('enabled', custom);
  customDates.setAttribute('aria-disabled', String(!custom));
  $('#mapDateFrom').disabled = !custom;
  $('#mapDateTo').disabled = !custom;
  $('#mapDateFrom').min = minDate;
  $('#mapDateTo').min = minDate;
  $('#mapDateFrom').max = maxDate;
  $('#mapDateTo').max = maxDate;
  $('#mapDateFrom').value = S.mapFilters.from;
  $('#mapDateTo').value = S.mapFilters.to;

  const startInput = $('#mapRangeStart');
  const endInput = $('#mapRangeEnd');
  const max = domain.span;
  startInput.max = String(max);
  endInput.max = String(max);
  startInput.disabled = false;
  endInput.disabled = false;
  let startOffset = 0;
  let endOffset = max;
  const dates = selectedDateRange();
  if (dates) {
    startOffset = Math.max(0, Math.min(max, dayNumber(localDate(dates.from)) - dayNumber(domain.start)));
    endOffset = Math.max(startOffset, Math.min(max, dayNumber(localDate(dates.to)) - dayNumber(domain.start)));
  }
  startInput.value = String(startOffset);
  endInput.value = String(endOffset);
  const handlesOverlap = startOffset === endOffset;
  startInput.style.zIndex = handlesOverlap && mapTimelineActiveHandle === 'start' ? '2' : '';
  endInput.style.zIndex = handlesOverlap && mapTimelineActiveHandle === 'end' ? '2' : '';
  const fill = $('#mapTimelineFill');
  fill.style.left = `${startOffset / max * 100}%`;
  fill.style.width = `${(endOffset - startOffset) / max * 100}%`;
  $('#mapTimelineStatus').textContent = custom ? 'Custom range updates live' : 'Drag to switch to Custom range';
  $('#mapTimelineFrom').textContent = dateAtMapOffset(startOffset, domain)
    .toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  $('#mapTimelineTo').textContent = dateAtMapOffset(endOffset, domain)
    .toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function heatMapUrl() {
  const params = new URLSearchParams({ speciesMode: S.mapFilters.speciesMode });
  if (S.mapFilters.speciesMode === 'category' && S.mapFilters.categories.length) {
    params.set('categories', S.mapFilters.categories.join(','));
  }
  if (S.mapFilters.speciesMode === 'species' && S.mapFilters.species.length) {
    params.set('species', S.mapFilters.species.join(','));
  }
  const dates = selectedDateRange();
  if (dates) {
    const from = localDate(dates.from);
    const to = localDate(dates.to);
    to.setDate(to.getDate() + 1);
    params.set('from', from.toISOString());
    params.set('to', to.toISOString());
  }
  return `/api/play/heat-map?${params}`;
}

function applyMapFilters({ debounce = false } = {}) {
  syncMapFilterControls();
  if (S.mapMode !== 'heat') {
    refreshMapLayers();
    return;
  }
  const invalidCustom = S.mapFilters.range === 'custom'
    && (!S.mapFilters.from || !S.mapFilters.to || S.mapFilters.from > S.mapFilters.to);
  const sequence = ++heatRequestSequence;
  if (heatRequestTimer) clearTimeout(heatRequestTimer);
  S.mapError = '';
  if (invalidCustom) {
    S.mapHeat = null;
    S.mapLoading = false;
    refreshMapLayers();
    return;
  }
  S.mapLoading = true;
  S.mapHeat = null;
  refreshMapLayers();
  const load = async () => {
    try {
      const result = await get(heatMapUrl());
      if (sequence !== heatRequestSequence) return;
      S.mapHeat = result;
    } catch (e) {
      if (sequence !== heatRequestSequence) return;
      S.mapError = e.message;
    } finally {
      if (sequence === heatRequestSequence) {
        S.mapLoading = false;
        refreshMapLayers();
      }
    }
  };
  if (debounce) heatRequestTimer = setTimeout(load, 140);
  else load();
}

function refreshMapLayers() {
  syncMapFilterControls();
  const pins = S.mapMode === 'observations' ? getFilteredMapPins() : [];
  const breakdown = S.mapMode === 'heat' ? S.mapHeat?.species ?? [] : breakdownForPins(pins);
  const count = S.mapMode === 'heat' ? S.mapHeat?.totalSightings ?? 0 : pins.length;
  const invalidCustom = S.mapFilters.range === 'custom'
    && (!S.mapFilters.from || !S.mapFilters.to || S.mapFilters.from > S.mapFilters.to);
  $('#mapTitle').textContent = S.mapMode === 'heat' ? 'Species Heat Map' : 'Observations';
  $('#mapDescription').textContent = S.mapMode === 'heat'
    ? 'Brighter areas show more eligible sightings in the same approximate cell.'
    : 'Your own eligible sightings, shown at their approximate cells.';
  $('#mapSightingsCount').textContent = S.mapLoading ? 'Updating…' : String(count);
  $('#mapSpeciesCount').textContent = S.mapLoading ? '' : `${breakdown.length} species`;
  $('#mapLegend').hidden = S.mapMode !== 'heat';
  $('#mapContext').textContent = `${S.mapFilters.range === 'all' ? 'All time' : S.mapFilters.range === 'custom' ? 'Custom dates' : `Last ${S.mapFilters.range} days`} · approximate locations · dates shown in local time`;
  $('#mapPrivacy').textContent = S.mapMode === 'heat'
    ? 'Community heat includes eligible, located sightings from explorers who opted in. It shows aggregate counts on pre-coarsened cells, never names, photos, exact GPS or individual pins.'
    : 'Only your eligible, located sightings are shown. Cells are approximate, and sensitive species use coarser cells even when identified manually.';

  const empty = $('#mapEmptyState');
  const isEmpty = !S.mapLoading && !S.mapError && (invalidCustom || count === 0);
  empty.hidden = !isEmpty;
  if (isEmpty && invalidCustom) {
    empty.textContent = 'Choose a valid start and end date to apply the custom range.';
  } else if (isEmpty && S.mapMode === 'heat' && !S.user?.consentCommunityMap) {
    empty.innerHTML = `No community sightings match these filters yet. Only opted-in explorers are included. <button class="map-reset" data-go="prof">Manage map-sharing preference</button>`;
  } else if (isEmpty) {
    empty.textContent = S.mapMode === 'heat'
      ? 'No community sightings match these filters. Try another species or time range.'
      : 'No eligible, located sightings match these filters. Try another species or time range.';
  }

  $('#mapStatus').textContent = S.mapError
    ? 'Map results could not be loaded. Try changing a filter again.'
    : S.mapTileError
      ? 'Satellite imagery could not be loaded. Check your connection and try again.'
      : S.mapLoading
        ? 'Updating map results…'
        : invalidCustom
          ? 'Choose both dates and make sure the start date is not after the end date.'
          : S.mapMode === 'heat'
            ? 'Heat values compare sighting counts within the current filters.'
            : 'Select a marker to open that species.';
  $('#mapBreakdown').innerHTML = S.mapLoading
    ? '<p class="map-breakdown-empty">Updating species totals…</p>'
    : breakdown.length
      ? `<table><thead><tr><th>Species</th><th>Sightings</th><th>Most recent</th></tr></thead><tbody>${breakdown.map((species) =>
        `<tr><td>${esc(species.name)}</td><td>${species.count}</td><td>${fmtDateTime(species.latestAt)}</td></tr>`).join('')}</tbody></table>`
      : '<p class="map-breakdown-empty">No species to show for these filters.</p>';

  if (!exploreMap) return;
  const L = window.L;
  mapMarkerLayer.clearLayers();
  for (const pin of pins) {
    const marker = L.marker([Number(pin.lat), Number(pin.lon)], { title: pin.name, alt: pin.name })
      .bindTooltip(pin.name);
    marker.on('click', () => go('sp', pin.slug));
    mapMarkerLayer.addLayer(marker);
  }
  mapHeatLayer.setLatLngs(buildHeatPoints(S.mapHeat?.cells ?? []));

  const activeLayer = S.mapMode === 'heat' ? mapHeatLayer : mapMarkerLayer;
  const inactiveLayer = S.mapMode === 'heat' ? mapMarkerLayer : mapHeatLayer;
  if (exploreMap.hasLayer(inactiveLayer)) exploreMap.removeLayer(inactiveLayer);
  if (!exploreMap.hasLayer(activeLayer)) exploreMap.addLayer(activeLayer);

  const coordinates = S.mapMode === 'heat'
    ? (S.mapHeat?.cells ?? []).map(({ lat, lon }) => [Number(lat), Number(lon)])
    : pins.map(({ lat, lon }) => [Number(lat), Number(lon)]);
  const uniqueCoordinates = [...new Map(coordinates.map((point) => [point.join(','), point])).values()];
  if (uniqueCoordinates.length && !mapAutoFitModes.has(S.mapMode)) {
    mapAutoFitModes.add(S.mapMode);
    if (uniqueCoordinates.length === 1) exploreMap.setView(uniqueCoordinates[0], 8);
    else exploreMap.fitBounds(uniqueCoordinates, { padding: [28, 28], maxZoom: 8 });
  }
}

function initializeExploreMap() {
  if (exploreMap) return;
  const L = window.L;
  if (!L?.heatLayer) {
    $('#mapStatus').textContent = 'Map resources could not be loaded. Reload the page to try again.';
    return;
  }

  S.mapTileError = false;
  mapAutoFitModes = new Set();
  exploreMap = L.map('exploreMap', { zoomControl: true, scrollWheelZoom: true })
    .setView([-2.2, 118], 4);
  const tiles = L.tileLayer(SATELLITE_TILES, {
    maxZoom: 19,
    attribution: SATELLITE_ATTRIBUTION
  }).addTo(exploreMap);
  tiles.on('tileerror', () => {
    S.mapTileError = true;
    refreshMapLayers();
  });
  mapMarkerLayer = L.layerGroup();
  mapHeatLayer = L.heatLayer([], {
    radius: 30,
    blur: 14,
    maxZoom: 12,
    minOpacity: 0.46,
    max: 0.85,
    gradient: { 0.15: '#000004', 0.35: '#57106e', 0.57: '#bc3754', 0.78: '#f98e09', 1: '#fcffa4' }
  });
  refreshMapLayers();
  requestAnimationFrame(() => exploreMap?.invalidateSize());
}

function destroyExploreMap() {
  if (exploreMap) exploreMap.remove();
  exploreMap = null;
  mapMarkerLayer = null;
  mapHeatLayer = null;
  mapAutoFitModes = new Set();
}

function changeMapMode(mode) {
  if (S.mapMode === mode) return;
  S.mapMode = mode;
  if (mode === 'heat') applyMapFilters();
  else {
    heatRequestSequence += 1;
    if (heatRequestTimer) clearTimeout(heatRequestTimer);
    S.mapLoading = false;
    S.mapError = '';
    refreshMapLayers();
  }
}

function changeMapSpeciesMode(mode) {
  S.mapFilters.speciesMode = mode;
  applyMapFilters({ debounce: S.mapMode === 'heat' });
}

function changeMapTimeRange(range) {
  S.mapFilters.range = range;
  if (range === 'all') {
    S.mapFilters.from = '';
    S.mapFilters.to = '';
  } else if (range === 'custom') {
    const domain = currentDateDomain();
    if (!S.mapFilters.from || !S.mapFilters.to) {
      S.mapFilters.from = localDateValue(domain.start);
      S.mapFilters.to = localDateValue(domain.end);
    }
  } else {
    const dates = selectedDateRange();
    S.mapFilters.from = dates.from;
    S.mapFilters.to = dates.to;
  }
  applyMapFilters({ debounce: S.mapMode === 'heat' });
}

function changeMapTimeline(handle) {
  mapTimelineActiveHandle = handle;
  const domain = currentDateDomain();
  const start = $('#mapRangeStart');
  const end = $('#mapRangeEnd');
  let startOffset = Number(start.value);
  let endOffset = Number(end.value);
  if (startOffset > endOffset) {
    if (handle === 'start') startOffset = endOffset;
    else endOffset = startOffset;
  }
  S.mapFilters.range = 'custom';
  S.mapFilters.from = localDateValue(dateAtMapOffset(startOffset, domain));
  S.mapFilters.to = localDateValue(dateAtMapOffset(endOffset, domain));
  applyMapFilters({ debounce: S.mapMode === 'heat' });
}

function changeMapDate(changed) {
  mapTimelineActiveHandle = changed === 'from' ? 'start' : 'end';
  const domain = currentDateDomain();
  const minDate = localDateValue(domain.start);
  const maxDate = localDateValue(domain.end);
  const clamp = (value) => value ? (value < minDate ? minDate : value > maxDate ? maxDate : value) : '';
  let from = clamp($('#mapDateFrom').value);
  let to = clamp($('#mapDateTo').value);
  if (from && to && from > to) {
    if (changed === 'from') to = from;
    else from = to;
  }
  S.mapFilters.from = from;
  S.mapFilters.to = to;
  S.mapFilters.range = 'custom';
  applyMapFilters({ debounce: S.mapMode === 'heat' });
}

function resetMapFilters() {
  S.mapFilters = { speciesMode: 'all', categories: [], species: [], range: 'all', from: '', to: '' };
  applyMapFilters({ debounce: S.mapMode === 'heat' });
}

function render() {
  destroyExploreMap();
  screen.innerHTML = V[S.view]();
  hydrate(screen);
  const nav = $('#nav');
  const showNav = !['boot', 'auth', 'ob', 'ana'].includes(S.view);
  nav.hidden = !showNav;
  if (showNav) {
    nav.innerHTML = NAV_ITEMS.map(([k, n]) => `<button class="${k === 'cap' ? 'cam' : ''} ${NAV_GROUP[S.view] === k ? 'on' : ''}" data-go="${k}" ${NAV_GROUP[S.view] === k ? 'aria-current="page"' : ''}><span>${NAV[k]}</span>${n}</button>`).join('');
  }
  if (S.view === 'map') initializeExploreMap();
}

async function go(view, arg = null) {
  if (S.view === 'prev' && view !== 'prev' && view !== 'ana') clearCapture(false);
  S.view = view; S.arg = arg; S.err = '';
  try { await LOADERS[view]?.(); } catch (e) { if (e.status === 401) return showAuth(); toast(e.message); }
  render(); window.scrollTo(0, 0); screen.focus({ preventScroll: true });
}

function showAuth(msg = '') { S.user = null; S.err = msg; S.view = 'auth'; render(); }

function clearCapture(keepPrefs = true) {
  S.cap.urls.forEach((u) => URL.revokeObjectURL(u));
  S.cap = { files: [], urls: [], lat: null, lon: null, notes: '', place: '', share: keepPrefs ? S.user.consentResearch : false };
}

// ---------------------------------------------------------------- file picking
function onFiles(input) {
  const files = [...input.files]; input.value = '';
  if (!files.length) return;
  if (files.length > 3) return toast('You can add up to 3 files at once.');
  for (const f of files) {
    const video = f.type.startsWith('video/');
    if (!(video ? ['video/mp4', 'video/webm'] : ['image/jpeg', 'image/png', 'image/webp']).includes(f.type)) return toast('Use a JPG, PNG or WebP photo, or an MP4 or WebM video.');
    if (f.size > (video ? 40 : 12) * 1048576) return toast(video ? 'Videos can be up to 40 MB.' : 'Photos can be up to 12 MB.');
  }
  if (!files.some((f) => f.type.startsWith('image/'))) return toast('Please include at least one photo.');
  clearCapture();
  S.cap.files = files; S.cap.urls = files.map((f) => URL.createObjectURL(f)); S.cap.share = S.user.consentResearch;
  go('prev');
}
$('#fileCam').addEventListener('change', (e) => onFiles(e.target));
$('#fileGal').addEventListener('change', (e) => onFiles(e.target));

// ---------------------------------------------------------------- actions
const ACTIONS = {
  tab: (a) => { S.authTab = a; S.err = ''; render(); },
  'next-ob': () => { S.ob++; render(); },
  onboarded: async () => { post('/api/me/onboarded').catch(() => {}); S.user.onboarded = true; await go('home'); },
  cam: () => $('#fileCam').click(),
  upload: () => $('#fileGal').click(),
  locate: () => {
    if (!navigator.geolocation) return toast('Location is not available on this device.');
    const btn = $('[data-act="locate"]'); btn.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (p) => { S.cap.lat = p.coords.latitude; S.cap.lon = p.coords.longitude; keepFormValues(); render(); toast('Location added.'); },
      () => { btn.disabled = false; toast('Could not get your location. You can still upload without it.'); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  },
  accept: () => confirmId({ choice: 'accept_ai' }),
  manual: (slug) => confirmId({ choice: 'manual', speciesSlug: slug }),
  unsure: () => confirmId({ choice: 'unsure' }),
  claim: async (id) => {
    try { await post(`/api/play/challenges/${id}/claim`); toast('Reward claimed!'); await go('chal'); } catch (e) { toast(e.message); }
  },
  lb: async (scope) => { S.lbScope = scope; await go('lead'); },
  mapmode: changeMapMode,
  mapspeciesmode: changeMapSpeciesMode,
  resetmapfilters: resetMapFilters,
  consent: async (_, el) => {
    const on = el.checked; let applyToExisting = false;
    if (!on) applyToExisting = confirm('Also remove your existing sightings from the research dataset?\n\nModels that were already trained cannot be undone.');
    try { await patch('/api/me/consent', { research: on, applyToExisting }); S.user.consentResearch = on; toast(on ? 'Thanks for helping researchers.' : 'Sharing turned off.'); }
    catch (e) { el.checked = !on; toast(e.message); }
  },
  'community-map-consent': async (_, el) => {
    const share = el.checked;
    try {
      await patch('/api/me/community-map-consent', { share });
      S.user.consentCommunityMap = share;
      toast(share ? 'Your approximate sightings will be included in community totals.' : 'Your sightings were removed from community totals.');
      if (S.view === 'map' && S.mapMode === 'heat') applyMapFilters();
    } catch (e) { el.checked = !share; toast(e.message); }
  },
  export: async () => {
    try {
      const res = await fetch('/api/me/export', { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Could not export your data.');
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: 'bioquest-my-data.json' }); a.click(); URL.revokeObjectURL(url);
    } catch (e) { toast(e.message); }
  },
  logout: async () => { await post('/api/auth/logout').catch(() => {}); S.user = null; S.authTab = 'login'; showAuth(); },
  'pw-dialog': () => openDialog(`<h3>Change password</h3><form data-form="password" novalidate style="margin-top:12px"><p class="error" hidden role="alert"></p>
    <label class="field"><span>Current password</span><input class="input" type="password" name="current" autocomplete="current-password" required></label>
    <label class="field"><span>New password</span><input class="input" type="password" name="next" autocomplete="new-password" minlength="12" required><span class="hint">At least 12 characters. You will be signed out on other devices.</span></label>
    <div class="grid g2"><button class="btn alt" type="button" data-act="close">Cancel</button><button class="btn" type="submit">Save</button></div></form>`),
  'del-dialog': () => openDialog(`<h3>Delete your account?</h3><p class="mute" style="margin:8px 0 12px">This permanently deletes your account, photos, videos and locations. It cannot be undone.</p>
    <form data-form="delete" novalidate><p class="error" hidden role="alert"></p><label class="field"><span>Confirm with your password</span><input class="input" type="password" name="password" autocomplete="current-password" required></label>
    <div class="grid g2"><button class="btn alt" type="button" data-act="close">Keep account</button><button class="btn danger" type="submit">Delete forever</button></div></form>`),
  close: () => $('#dlg').close()
};

function openDialog(html) { const d = $('#dlg'); d.innerHTML = html; d.showModal(); }
function keepFormValues() {
  const f = $('form[data-form="upload"]'); if (!f) return;
  S.cap.notes = f.notes.value; S.cap.place = f.place.value; S.cap.share = f.share.checked;
}

async function confirmId(body) {
  if (S.busy) return; S.busy = true;
  try {
    S.saved = await post(`/api/observations/${S.result.observation.id}/identify`, body);
    S.summary = null; await loadSpecies().catch(() => {});
    S.busy = false; await go('saved');
  } catch (e) { S.busy = false; S.err = e.message; render(); }
}

// ---------------------------------------------------------------- forms
const FORMS = {
  async login(f) {
    const r = await post('/api/auth/login', { email: f.email.value, password: f.password.value });
    if (r.user.role === 'researcher') { location.href = '/research'; return; }
    await afterAuth(r.user);
  },
  async register(f) {
    const r = await post('/api/auth/register', {
      email: f.email.value, password: f.password.value, displayName: f.displayName.value, community: f.community.value || undefined,
      consentResearch: f.consentResearch.checked, acceptTerms: f.acceptTerms.checked
    });
    S.ob = 0; await afterAuth(r.user);
  },
  async upload(f) {
    keepFormValues();
    const fd = new FormData();
    S.cap.files.forEach((file) => fd.append('files', file));
    if (S.cap.lat != null) { fd.append('lat', S.cap.lat); fd.append('lon', S.cap.lon); }
    if (S.cap.notes) fd.append('notes', S.cap.notes);
    if (S.cap.place) fd.append('placeLabel', S.cap.place);
    fd.append('consentResearch', String(S.cap.share));
    S.view = 'ana'; render();
    try { S.result = await api('POST', '/api/observations', fd); clearCapture(); await go('id'); }
    catch (e) { S.view = 'prev'; S.err = e.message; render(); }
  },
  async profile(f) {
    await patch('/api/me/profile', { displayName: f.displayName.value, community: f.community.value });
    S.user.community = f.community.value; toast('Profile saved.'); await go('prof');
  },
  async password(f) {
    await post('/api/auth/password', { current: f.current.value, next: f.next.value });
    $('#dlg').close(); toast('Password changed.');
  },
  async delete(f) {
    await del('/api/me', { password: f.password.value });
    $('#dlg').close(); S.user = null; showAuth('Your account was deleted.');
  }
};

async function afterAuth(user) {
  S.user = user; S.err = '';
  S.cap.share = user.consentResearch;
  await Promise.all([loadSummary(), loadSpecies()]);
  await go(user.onboarded ? 'home' : 'ob');
}

// ---------------------------------------------------------------- events
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-go],[data-act],[data-go-arg]'); if (!t) return;
  if (t.matches('input[type=checkbox]')) return;
  if (t.dataset.go) { go(t.dataset.go, t.dataset.arg ?? null); return; }
  if (t.dataset.goArg) { const [v, a] = t.dataset.goArg.split('|'); go(v, a); return; }
  if (t.dataset.act === 'consent') return;
  ACTIONS[t.dataset.act]?.(t.dataset.arg, t);
});
document.addEventListener('change', (e) => { if (e.target.dataset.act === 'consent') ACTIONS.consent(null, e.target); });
document.addEventListener('change', (e) => {
  const target = e.target;
  if (target.dataset.act === 'community-map-consent') {
    ACTIONS['community-map-consent'](null, target);
  } else if (target.matches('[data-map-category]')) {
    const category = target.dataset.mapCategory;
    S.mapFilters.categories = target.checked
      ? [...new Set([...S.mapFilters.categories, category])]
      : S.mapFilters.categories.filter((value) => value !== category);
    applyMapFilters({ debounce: S.mapMode === 'heat' });
  } else if (target.matches('[data-map-species]')) {
    const species = target.dataset.mapSpecies;
    S.mapFilters.species = target.checked
      ? [...new Set([...S.mapFilters.species, species])]
      : S.mapFilters.species.filter((value) => value !== species);
    applyMapFilters({ debounce: S.mapMode === 'heat' });
  } else if (target.id === 'mapTimeRange') {
    changeMapTimeRange(target.value);
  } else if (target.id === 'mapDateFrom') {
    changeMapDate('from');
  } else if (target.id === 'mapDateTo') {
    changeMapDate('to');
  }
});
document.addEventListener('input', (e) => {
  const target = e.target;
  if (target.id === 'mapRangeStart') changeMapTimeline('start');
  else if (target.id === 'mapRangeEnd') changeMapTimeline('end');
  else if (target.id === 'mapSpeciesSearch') {
    const search = target.value.trim().toLowerCase();
    $$('.map-species-list .map-choice').forEach((choice) => {
      choice.hidden = !choice.dataset.mapName.includes(search);
    });
  }
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('circle[data-go]')) { e.preventDefault(); go(e.target.dataset.go, e.target.dataset.arg); }
});
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]'); if (!form) return;
  e.preventDefault();
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const kind = form.dataset.form;
  const btn = $('button[type=submit]', form); if (btn) btn.disabled = true;
  try { await FORMS[kind](form); }
  catch (err) {
    if (btn) btn.disabled = false;
    const msg = err instanceof ApiError ? err.message : 'Something went wrong. Please try again.';
    inlineError(form, msg);
  }
});
function inlineError(form, msg) {
  let p = $('.error', form);
  if (!p) { p = document.createElement('p'); p.className = 'error'; p.setAttribute('role', 'alert'); form.prepend(p); }
  p.textContent = msg; p.hidden = false; // typed values (and passwords) stay in the fields
}

// ---------------------------------------------------------------- boot
(async function boot() {
  render();
  try {
    const me = await get('/api/auth/me');
    if (!me.user) return showAuth();
    if (me.user.role === 'researcher') { location.replace('/research'); return; }
    setCsrf(me.csrfToken);
    await afterAuth(me.user);
  } catch { showAuth('We could not reach the server. Check your connection and refresh.'); }
})();
