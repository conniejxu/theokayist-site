/* The Okayist on the web. Same account, same data, same plans as the iPhone app.
   Talks to the shared Supabase project; Row Level Security decides what each person can see. */
'use strict';

const SUPABASE_URL = 'https://bkrhwgffmqufqlpgsssj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-LWGYK6tH8J8PkJgu-_YEw_-Fl0L4aG';
const APP_STORE = 'https://apps.apple.com/app/id6843539868';
const PHOTO_BUCKET = 'okayist-pets';
const LIMITS = { free: { contacts: 1, pets: 1 }, plus: { contacts: 5, pets: 50 } };
const PRICES = {
  plus_yearly: { label: 'Plus yearly', price: '$34.99', per: 'a year', was: '$59.88', save: 'Save 42%', trial: '14-day free trial' },
  plus_monthly: { label: 'Plus monthly', price: '$4.99', per: 'a month' },
  circle_yearly: { label: 'Family Circle', price: '$59.99', per: 'a year', note: 'Plus for up to 6 family members' },
};

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'okayist.web.session' },
});

const S = { session: null, profile: null, contacts: [], pets: [], checkins: [], view: 'today', busy: false };
// Anonymous usage (../usage.js): screen names, named taps, and flow steps only. Never typed text, names, or emails.
const U = window.usage || { screen() {}, tap() {}, step() {}, log() {}, setSharing() {}, sharing: false };
const SCREEN = { today: 'Today', circle: 'Circle', pets: 'Pets', you: 'You' };
const $ = (sel, el = document) => el.querySelector(sel);
const root = $('#root');
const dlg = $('#dlg');

/* ---------- small helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// No word left alone on a last line: join the last two words.
const kept = (s) => esc(s).replace(/ (\S+)$/, '&nbsp;$1');
const uid = () => S.session?.user?.id;
const plan = () => (S.profile?.plan === 'plus' ? 'plus' : 'free');
const isPlus = () => plan() === 'plus';
const tz = () => S.profile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
const fmtTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDay = (d) => d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
const minutesToHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const hhmmToMinutes = (s) => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const minutesLabel = (m) => { const d = new Date(); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return fmtTime(d); };
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const initials = (n) => (String(n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('') || '?').toUpperCase();

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.innerHTML = kept(msg);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

dlg.addEventListener('close', () => { if (S.session && SCREEN[S.view]) U.screen(SCREEN[S.view]); });
function openDialog(html, wire) {
  dlg.innerHTML = html;
  dlg.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => dlg.close()));
  if (wire) wire(dlg);
  if (!dlg.open) dlg.showModal();
}

const ICON = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.6 2.5L16 9.5"/></svg>',
  circle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="9" cy="9" r="3.2"/><circle cx="17" cy="10" r="2.5"/><path d="M3.5 19c.8-3 3-4.6 5.5-4.6s4.7 1.6 5.5 4.6M15 15c2.6-.4 4.6.9 5.4 3.6"/></svg>',
  pets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15.5" cy="7" r="1.8"/><circle cx="18" cy="11" r="1.8"/><path d="M8 16.5c0-2.4 2-4.5 4.4-4.5s4.1 2 4.1 4c0 1.8-1.2 3-2.9 3-1 0-1.4-.5-2.3-.5s-1.5.6-2.5.6C7.6 19.1 8 17.5 8 16.5Z"/></svg>',
  you: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c1-3.6 3.8-5.6 7-5.6s6 2 7 5.6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 12.5 4 4L18 8"/></svg>',
};
const TABS = [['today', 'Today'], ['circle', 'Circle'], ['pets', 'Pets'], ['you', 'You']];

/* ---------- Get the app ---------- */
function appQR() {
  openDialog(`
    <div class="dhead"><h2>Get The Okayist</h2><button class="close" data-close aria-label="Close">×</button></div>
    <div class="dbody tc">
      <img class="pixel" src="qr-app-store.png" alt="QR code for The Okayist on the App Store" width="190" height="190">
      <p class="sub mt14a">${kept('Point your iPhone camera here. Sign in with the same email, and everything you set up here is already there.')}</p>
      <p class="meta mt12">${kept('On your phone you can check in from the Lock Screen, a widget, Siri, or your Apple Watch, and reminders arrive even when this tab is closed.')}</p>
    </div>
    <div class="dfoot"><a class="b dark" href="${APP_STORE}" target="_blank" rel="noopener">Open the App Store</a></div>`);
}
function wireAppBar() {
  const bar = $('#appbar');
  if (localStorage.getItem('okayist.web.appbar') === 'hidden') return;
  bar.hidden = false;
  $('#appbar-qr').onclick = appQR;
  $('#appbar-x').onclick = () => { bar.hidden = true; localStorage.setItem('okayist.web.appbar', 'hidden'); };
}

/* ---------- Sign in ---------- */
function renderSignIn(mode = 'password', note = '') {
  U.screen('Sign in');
  U.step('signup', mode === 'verify' ? 'code_sent' : 'shown', { method: mode === 'password' ? 'password' : 'code' });
  root.innerHTML = `
  <div class="signin">
    <a class="brand" href="../"><img src="../icon.png" alt="">The Okayist</a>
    <div class="card">
      <h2 class="tc">${kept('Sign in to check in')}</h2>
      <p class="meta tc lead-tight">${kept('Use the same email as the app. New here? We set up your free account as you sign in.')}</p>
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected="${mode === 'password'}" data-mode="password" data-track="signin_password">Password</button>
        <button role="tab" aria-selected="${mode !== 'password'}" data-mode="code" data-track="signin_code">Email a code</button>
      </div>
      <form class="form" id="f">
        <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="email" required value="${esc(localStorage.getItem('okayist.web.email') || '')}"></div>
        ${mode === 'password' ? `<div class="field"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required></div>` : ''}
        ${mode === 'verify' ? `<div class="field"><label for="code">Code from your email</label><input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" required></div>` : ''}
        <p class="err" id="err">${esc(note)}</p>
        <button class="b dark" type="submit">${mode === 'password' ? 'Sign in' : mode === 'verify' ? 'Sign in' : 'Send a code'}</button>
      </form>
      ${mode === 'password' ? `<p class="meta tc mt14">${kept('No password yet, or forgot it?')} <button class="linkish" data-mode="code">Email a code</button></p>` : ''}
    </div>
    <p class="meta tc">${kept('You stay signed in on this browser until you sign out.')}</p>
    <p class="meta tc"><a href="${APP_STORE}">Get the iPhone app</a> · <a href="../privacy.html">Privacy</a> · <a href="../terms.html">Terms</a></p>
  </div>`;
  root.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = (e) => { e.preventDefault(); renderSignIn(b.dataset.mode); }));
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#em').value.trim().toLowerCase();
    localStorage.setItem('okayist.web.email', email);
    const err = $('#err'); err.textContent = '';
    const btn = e.submitter; btn.disabled = true;
    try {
      if (mode === 'password') {
        U.step('signup', 'password_entered');
        const { error } = await sb.auth.signInWithPassword({ email, password: $('#pw').value });
        if (error) throw error;
        U.step('signup', 'signed_in', { method: 'password' });
      } else if (mode === 'code') {
        const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
        if (error) throw error;
        return renderSignIn('verify', '');
      } else {
        U.step('signup', 'code_entered');
        const { error } = await sb.auth.verifyOtp({ email, token: $('#code').value.trim(), type: 'email' });
        if (error) throw error;
        U.step('signup', 'signed_in', { method: 'code' });
      }
    } catch (x) {
      err.textContent = friendly(x);
    } finally { btn.disabled = false; }
  };
}
function friendly(x) {
  const m = String(x?.message || x || '');
  if (/invalid login/i.test(m)) return 'That email and password don\u2019t match. Try again, or email yourself a code.';
  if (/expired|invalid.*token|otp/i.test(m)) return 'That code didn\u2019t work. It may have expired, so ask for a new one.';
  if (/rate|too many/i.test(m)) return 'Too many tries. Please wait a minute and try again.';
  if (/fetch|network/i.test(m)) return 'We couldn\u2019t reach The Okayist. Check your connection, then try again.';
  return m || 'Something went wrong. Please try again.';
}

/* ---------- Data ---------- */
async function load() {
  const me = uid();
  const [p, c, pe, ch] = await Promise.all([
    sb.from('okayist_profiles').select('*').eq('user_id', me).maybeSingle(),
    sb.from('okayist_contacts').select('*').eq('owner', me).order('position'),
    sb.from('okayist_pets').select('*').eq('owner', me).order('created_at'),
    sb.from('okayist_checkins').select('at,source').eq('owner', me).order('at', { ascending: false }).limit(400),
  ]);
  for (const r of [p, c, pe, ch]) if (r.error) throw r.error;
  S.profile = p.data;
  S.contacts = c.data || [];
  S.pets = pe.data || [];
  S.checkins = ch.data || [];
  if (!S.profile) await saveProfile({});
}

async function saveProfile(changes) {
  const base = S.profile || {};
  const row = {
    user_id: uid(),
    display_name: base.display_name ?? '',
    phone: base.phone ?? '',
    timezone: base.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    window_minutes: base.window_minutes ?? 600,
    cadence_days: base.cadence_days ?? 1,
    weekend_minutes: base.weekend_minutes ?? null,
    paused_until: base.paused_until ?? null,
    share_location: base.share_location ?? false,
    ...changes,
  };
  const { data, error } = await sb.from('okayist_profiles').upsert(row, { onConflict: 'user_id' }).select().single();
  if (error) throw error;
  S.profile = data;
}

/* ---------- Shell ---------- */
function renderShell() {
  const nav = TABS.map(([k, t]) => `<button data-tab="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${ICON[k]}${t}</button>`).join('');
  root.innerHTML = `
  <div class="shell">
    <aside class="side">
      <a class="brand" href="../"><img src="../icon.png" alt="">The Okayist</a>
      <nav class="nav">${nav}</nav>
      <div class="qr">
        <img src="qr-app-store.png" alt="QR code for the iPhone app" width="150" height="150">
        ${kept('Scan to get the app. Same account, and check-ins from your Lock Screen.')}
      </div>
    </aside>
    <main class="view" id="view"></main>
  </div>
  <nav class="tabbar">${nav}</nav>`;
  root.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => go(b.dataset.tab)));
  U.screen(SCREEN[S.view] || 'Today');
  renderView();
}
function go(view) {
  S.view = view;
  U.screen(SCREEN[view] || 'Today');
  history.replaceState(null, '', `#${view}`);
  root.querySelectorAll('[data-tab]').forEach((b) => { if (b.dataset.tab !== view) b.removeAttribute('aria-current'); else b.setAttribute('aria-current', 'page'); });
  renderView();
  window.scrollTo(0, 0);
}
function renderView() {
  const v = $('#view');
  if (!v) return;
  ({ today: viewToday, circle: viewCircle, pets: viewPets, you: viewYou }[S.view] || viewToday)(v);
}
const footer = () => `<p class="foot">${kept('The Okayist is not an emergency service. If you or someone else is in danger, call 911.')}</p>`;

/* ---------- Today ---------- */
function todayState() {
  const now = new Date();
  const p = S.profile || {};
  const last = p.last_checkin ? new Date(p.last_checkin) : null;
  const due = p.next_due ? new Date(p.next_due) : null;
  const paused = p.paused_until && new Date(p.paused_until) > now ? new Date(p.paused_until) : null;
  if (paused) return { kind: 'away', last, due, paused };
  if (due && now >= due) return { kind: 'late', last, due };
  if (last && sameDay(last, now)) return { kind: 'done', last, due };
  return { kind: 'open', last, due };
}
function streak() {
  const days = new Set(S.checkins.map((c) => new Date(c.at).toDateString()));
  let n = 0; const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function viewToday(v) {
  const st = todayState();
  const first = (S.profile?.display_name || '').split(' ')[0];
  const dueText = st.due ? `${sameDay(st.due, new Date()) ? 'today' : fmtDay(st.due)} at ${fmtTime(st.due)}` : `by ${minutesLabel(S.profile?.window_minutes ?? 600)}`;
  const status = {
    open: ['Tap when you\u2019re up and okay.', `Check in ${st.due ? dueText : `each day ${dueText}`}.`],
    done: [`Checked in at ${st.last ? fmtTime(st.last) : ''}.`, st.due ? `Next check-in ${dueText}.` : 'You\u2019re all set for today.'],
    late: [`Your check-in was due ${dueText}.`, 'Tap now and we stop the reminders and tell anyone we alerted that you\u2019re okay.'],
    away: [`Away until ${st.paused ? fmtDay(st.paused) : ''}.`, 'Reminders and alerts are paused while you\u2019re away.'],
  }[st.kind];
  const n = streak();
  const recent = S.checkins.slice(0, 6).map((c) => {
    const d = new Date(c.at);
    return `<div class="item"><div class="grow">${fmtDay(d)}</div><span class="meta">${fmtTime(d)} · ${esc(sourceName(c.source))}</span></div>`;
  }).join('');
  v.innerHTML = `
    <h1>${first ? `${greeting()}, ${esc(first)}` : 'Today'}</h1>
    <p class="sub">${kept('One tap a day, so your people know you\u2019re okay.')}</p>
    <div class="card hero">
      <button class="okay ${st.kind === 'done' ? 'done' : st.kind === 'late' ? 'late' : ''}" id="okay" data-track="check_in" ${st.kind === 'away' ? 'disabled' : ''}>
        <span>${st.kind === 'done' ? ICON.check + 'Okay' : 'I\u2019m okay'}</span>
      </button>
      <p class="status">${kept(status[0])}</p>
      <p class="meta">${kept(status[1])}</p>
    </div>
    <div class="grid2">
      <div class="card">
        <h3>If you miss it</h3>
        <dl class="ladder">
          <dt>On time</dt><dd>A reminder</dd>
          <dt>30 min</dt><dd>A second reminder</dd>
          <dt>1 hour</dt><dd>${kept('A text to you. Texts are coming soon.')}</dd>
          <dt>75 min</dt><dd class="${isPlus() ? '' : 'plus'}">A phone call, press 1${isPlus() ? '' : ' (Plus)'}</dd>
          <dt>90 min</dt><dd>${kept(`We tell your circle${S.pets.length ? ', and your pet caregivers get the pet cards' : ''}.`)}</dd>
        </dl>
      </div>
      <div class="card">
        <h3>Your streak</h3>
        <p class="streak">${n}</p>
        <p class="meta">${n === 1 ? 'check-in in a row' : 'check-ins in a row'}</p>
        <div class="row mt16 gap10 wrap">
          ${st.kind === 'away' ? '<button class="b small ghost" id="back" data-track="resume_checkins">I\u2019m back</button>' : '<button class="b small ghost" id="away" data-track="pause_checkins">Skip a day or go away</button>'}
        </div>
      </div>
    </div>
    ${S.contacts.length ? '' : `<div class="card butter"><div class="row"><div class="grow"><h3>Add someone to your circle</h3><p class="meta m0">${kept('If you miss a check-in, they\u2019re the ones we tell. Free includes one person.')}</p></div><button class="b small dark" data-go="circle" data-track="add_contact_prompt">Add someone</button></div></div>`}
    <div class="card sage"><div class="row"><div class="grow"><h3>Check in without opening anything</h3><p class="meta m0">${kept('The app puts the button on your Lock Screen, a Home Screen widget, Siri, and your Apple Watch.')}</p></div><button class="b small" id="get" data-track="get_app">Get the app</button></div></div>
    ${recent ? `<div class="card"><h3>Recent check-ins</h3><div class="list">${recent}</div></div>` : ''}
    ${footer()}`;
  $('#okay').onclick = checkIn;
  $('#get').onclick = appQR;
  v.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  const away = $('#away'); if (away) away.onclick = awayDialog;
  const back = $('#back'); if (back) back.onclick = async () => { await saveProfile({ paused_until: null }); toast('Welcome back. Reminders and alerts are on again.'); await refresh(); };
}
function greeting() { const h = new Date().getHours(); return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'; }
function sourceName(s) {
  return { app: 'iPhone', widget: 'Widget', watch: 'Apple Watch', siri: 'Siri', web: 'Web', sms: 'Text reply', call: 'Phone call', lock: 'Lock Screen' }[s] || (s || 'iPhone');
}
async function checkIn() {
  const btn = $('#okay'); btn.disabled = true;
  try {
    const params = { p_source: 'web', p_at: new Date().toISOString() };
    if (S.profile?.share_location && navigator.geolocation) {
      const pos = await new Promise((res) => navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 4000, maximumAge: 600000 }));
      if (pos) { params.p_lat = pos.coords.latitude; params.p_lon = pos.coords.longitude; }
    }
    const firstEver = !S.checkins.length && !S.profile?.last_checkin;
    const late = todayState().kind === 'late';
    const { error } = await sb.rpc('okayist_check_in', params);
    if (error) throw error;
    U.step('checkin', late ? 'done_late' : 'done');
    if (firstEver) U.step('first_value', 'first_checkin');
    const firstWeb = !localStorage.getItem('okayist.web.checkedin');
    localStorage.setItem('okayist.web.checkedin', '1');
    await refresh();
    toast(firstWeb ? 'You\u2019re checked in. Tomorrow, try it from your Lock Screen.' : 'You\u2019re checked in. Have a good day.');
  } catch (x) {
    btn.disabled = false;
    toast(`We couldn\u2019t save that check-in. ${friendly(x)}`);
  }
}
function awayDialog() {
  U.screen('Pause');
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(0, 0, 0, 0);
  const min = new Date(tomorrow); min.setDate(min.getDate() + 1);
  openDialog(`
    <div class="dhead"><h2>Skip or go away</h2><button class="close" data-close aria-label="Close">×</button></div>
    <div class="dbody form">
      <button class="choice" id="skip" data-track="skip_today"><strong>Skip today\u2019s check-in</strong><span>${kept('Reminders and alerts start again tomorrow.')}</span></button>
      <div class="field">
        <label for="until">Away until ${isPlus() ? '' : '<span class="tag">Plus</span>'}</label>
        <input type="date" id="until" min="${min.toISOString().slice(0, 10)}" ${isPlus() ? '' : 'disabled'}>
        <p class="hint">${kept(isPlus() ? 'We hold reminders and alerts until the morning you pick.' : 'Free accounts can skip one day. With Plus, pick any return date and we\u2019ll hold reminders and alerts until then.')}</p>
      </div>
      <p class="err" id="err"></p>
    </div>
    <div class="dfoot">${isPlus() ? '<button class="b dark" id="save" data-track="travel_mode_on">Go away</button>' : '<button class="b" id="up" data-track="travel_mode_locked">See Plus</button>'}</div>`, (d) => {
    $('#skip', d).onclick = async () => { await saveProfile({ paused_until: tomorrow.toISOString() }); dlg.close(); toast('Today\u2019s check-in is skipped.'); await refresh(); };
    const up = $('#up', d); if (up) up.onclick = () => plansDialog('travel');
    const save = $('#save', d); if (save) save.onclick = async () => {
      const v = $('#until', d).value; if (!v) { $('#err', d).textContent = 'Pick the day you\u2019re back.'; return; }
      const [y, m, day] = v.split('-').map(Number);
      await saveProfile({ paused_until: new Date(y, m - 1, day).toISOString() });
      dlg.close(); toast('Have a good trip. We\u2019re holding reminders and alerts.'); await refresh();
    };
  });
}

/* ---------- Circle ---------- */
function viewCircle(v) {
  const lim = LIMITS[plan()].contacts;
  const rows = S.contacts.map((c) => `
    <div class="item">
      <div class="avatar">${esc(initials(c.name))}</div>
      <div class="grow">
        <h3>${esc(c.name || 'No name')} ${c.relation ? `<span class="meta">· ${esc(c.relation)}</span>` : ''}</h3>
        <div class="meta">${esc([c.phone, c.email].filter(Boolean).join(' · '))}${c.is_pet_caregiver ? ' · Pet caregiver' : ''}${c.has_key ? ' · Has a key' : ''}</div>
      </div>
      ${statusTag(c.status)}
      <button class="b small ghost" data-invite="${c.id}" data-track="share_invite_link">Invite link</button>
      <button class="b small ghost" data-edit="${c.id}" data-track="edit_contact">Edit</button>
    </div>`).join('');
  v.innerHTML = `
    <h1>Your circle</h1>
    <p class="sub">${kept('The people we tell if you miss a check-in. Each one opens an invite link and agrees to hear from us first.')}</p>
    <div class="card">
      ${rows ? `<div class="list">${rows}</div>` : `<p class="meta mb4">${kept('Nobody yet. Add the person you\u2019d want to know first.')}</p>`}
      <div class="row mt16">
        <div class="grow meta">${S.contacts.length} of ${lim} ${lim === 1 ? 'contact' : 'contacts'} on ${isPlus() ? 'Plus' : 'Free'}</div>
        <button class="b dark small" id="add" data-track="add_contact">Add someone</button>
      </div>
    </div>
    <div class="card butter">
      <h3>How joining works</h3>
      <p class="meta m0">${kept('We never text anyone out of the blue. Send each person their invite link. They add their own number and say yes, and their status here turns to In your circle.')}</p>
    </div>
    ${footer()}`;
  $('#add').onclick = () => {
    U.step('add_contact', S.contacts.length >= lim ? 'limit_hit' : 'started');
    return S.contacts.length >= lim ? plansDialog('contacts') : contactDialog();
  };
  v.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => contactDialog(S.contacts.find((c) => c.id === b.dataset.edit))));
  v.querySelectorAll('[data-invite]').forEach((b) => (b.onclick = () => invite(S.contacts.find((c) => c.id === b.dataset.invite))));
}
function statusTag(s) {
  if (s === 'accepted') return '<span class="tag ok">In your circle</span>';
  if (s === 'declined') return '<span class="tag no">Said no</span>';
  return '<span class="tag">Waiting to join</span>';
}
function contactDialog(c) {
  const isNew = !c;
  U.screen(isNew ? 'Add to circle' : 'Circle contact');
  c = c || { id: crypto.randomUUID(), name: '', phone: '', email: '', relation: '', is_pet_caregiver: false, has_key: false, position: S.contacts.length };
  openDialog(`
    <div class="dhead"><h2>${isNew ? 'Add someone' : 'Edit'}</h2><button class="close" data-close aria-label="Close">×</button></div>
    <form class="dbody form" id="cf">
      <div class="field"><label for="n">Name</label><input id="n" type="text" required value="${esc(c.name)}" autocomplete="off"></div>
      <div class="field"><label for="r">Who they are to you</label><input id="r" type="text" placeholder="Sister, neighbor, best friend" value="${esc(c.relation)}"></div>
      <div class="field"><label for="ph">Phone</label><input id="ph" type="tel" value="${esc(c.phone)}"><p class="hint">${kept('They confirm their own number when they open the invite link.')}</p></div>
      <div class="field"><label for="e">Email</label><input id="e" type="email" value="${esc(c.email || '')}"></div>
      <label class="check"><input type="checkbox" id="pc" ${c.is_pet_caregiver ? 'checked' : ''}> <span>${kept('Pet caregiver: they get your pet cards if we alert them')}</span></label>
      <label class="check"><input type="checkbox" id="k" ${c.has_key ? 'checked' : ''}> <span>Has a key to your place</span></label>
      <p class="err" id="err"></p>
    </form>
    <div class="dfoot">
      ${isNew ? '' : '<button class="b danger" id="del" type="button">Remove</button><span class="f1"></span>'}
      <button class="b dark" id="save" type="button" data-track="${isNew ? 'save_contact' : 'update_contact'}">${isNew ? 'Add' : 'Save'}</button>
    </div>`, (d) => {
    $('#save', d).onclick = async () => {
      const name = $('#n', d).value.trim();
      if (!name) { $('#err', d).textContent = 'Add their name.'; return; }
      const row = { id: c.id, owner: uid(), name, relation: $('#r', d).value.trim(), phone: $('#ph', d).value.trim(), email: $('#e', d).value.trim() || null,
        is_pet_caregiver: $('#pc', d).checked, has_key: $('#k', d).checked, position: c.position ?? S.contacts.length };
      const wasEmpty = !S.contacts.length;
      const { error } = await sb.from('okayist_contacts').upsert(row);
      if (error) { $('#err', d).textContent = friendly(error); return; }
      if (isNew) { U.step('add_contact', 'saved'); if (wasEmpty) U.step('first_value', 'first_contact'); }
      dlg.close(); await refresh();
      if (isNew) invite(S.contacts.find((x) => x.id === c.id) || row);
    };
    const del = $('#del', d);
    if (del) del.onclick = () => confirmDialog(`Remove ${c.name || 'this person'}?`, 'We won\u2019t contact them anymore. You can add them again later.', 'Remove', async () => {
      const { error } = await sb.from('okayist_contacts').delete().eq('id', c.id).eq('owner', uid());
      if (error) throw error;
      await refresh();
    });
  });
}
async function invite(c) {
  const { data, error } = await sb.rpc('okayist_circle_invite', { p_contact: c.id });
  if (error) { toast(friendly(error)); return; }
  const link = `https://theokayist.app/circle?i=${encodeURIComponent(data)}`;
  U.screen('Invite');
  const text = `I added you to my circle on The Okayist. If I ever miss my daily check-in, you'd hear from them. Can you say yes here? ${link}`;
  openDialog(`
    <div class="dhead"><h2>Invite ${esc(c.name.split(' ')[0] || 'them')}</h2><button class="close" data-close aria-label="Close">×</button></div>
    <div class="dbody form">
      <p class="meta m0">${kept('Send this link any way you like. They add their own number and agree to hear from us.')}</p>
      <div class="field"><textarea id="t" readonly>${esc(text)}</textarea></div>
    </div>
    <div class="dfoot">
      ${navigator.share ? '<button class="b ghost" id="sh">Share</button>' : ''}
      ${c.email ? `<a class="b ghost" href="mailto:${esc(c.email)}?subject=${encodeURIComponent('Join my circle on The Okayist')}&body=${encodeURIComponent(text)}">Email it</a>` : ''}
      <button class="b dark" id="cp">Copy</button>
    </div>`, (d) => {
    $('#cp', d).onclick = async () => { U.tap('copy_invite'); U.step('add_contact', 'invite_shared'); await navigator.clipboard.writeText(text); toast('Copied. Paste it in a text or email.'); };
    const sh = $('#sh', d); if (sh) sh.onclick = () => { U.tap('share_invite'); U.step('add_contact', 'invite_shared'); navigator.share({ text }).catch(() => {}); };
  });
}

/* ---------- Pets ---------- */
const PET_FIELDS = [
  ['feeding', 'Feeding', 'What, how much, and when'], ['meds', 'Medicine', 'Name, dose, and time'], ['walks', 'Walks and potty', ''],
  ['quirks', 'Good to know', 'Fears, habits, who they don\u2019t get along with'], ['vet_name', 'Vet', ''], ['vet_phone', 'Vet phone', ''],
  ['microchip', 'Microchip number', ''], ['home_access', 'Getting in', 'Where the spare key is, door codes'],
  ['guardian_name', 'Long-term guardian', 'Who takes them if you can\u2019t'], ['guardian_phone', 'Guardian phone', ''], ['guardian_notes', 'Notes for the guardian', ''],
];
function viewPets(v) {
  const lim = LIMITS[plan()].pets;
  const cards = S.pets.map((p) => `
    <div class="item">
      <div class="avatar">${p.photo_url ? `<img src="${esc(p.photo_url)}" alt="">` : esc(initials(p.name))}</div>
      <div class="grow"><h3>${esc(p.name || 'No name')}</h3><div class="meta">${esc([p.species, p.breed].filter(Boolean).join(' · '))}</div></div>
      <button class="b small ghost" data-print="${p.id}" data-track="share_care_card">Care card</button>
      <button class="b small ghost" data-edit="${p.id}" data-track="edit_pet">Edit</button>
    </div>`).join('');
  v.innerHTML = `
    <h1>Pets</h1>
    <p class="sub">${kept('A care card for each pet, so whoever steps in knows feeding, medicine, the vet, and how to get in.')}</p>
    <div class="card">
      ${cards ? `<div class="list">${cards}</div>` : `<p class="meta m0">${kept('No pets yet. Free includes one care card.')}</p>`}
      <div class="row mt16"><div class="grow meta">${isPlus() ? 'Every pet on Plus' : `${S.pets.length} of 1 pet card on Free`}</div><button class="b dark small" id="add" data-track="add_pet">Add a pet</button></div>
    </div>
    ${footer()}`;
  $('#add').onclick = () => (S.pets.length >= lim ? plansDialog('pets') : petDialog());
  v.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => petDialog(S.pets.find((p) => p.id === b.dataset.edit))));
  v.querySelectorAll('[data-print]').forEach((b) => (b.onclick = () => printCard(S.pets.find((p) => p.id === b.dataset.print))));
}
function petDialog(p) {
  const isNew = !p;
  U.screen(isNew ? 'Add pet' : 'Edit pet');
  p = p || { id: crypto.randomUUID(), name: '', species: 'Dog', breed: '', tag_shows_backup_phone: true };
  const extra = PET_FIELDS.map(([k, label, hint]) => `<div class="field"><label for="f_${k}">${label}</label>${/notes|feeding|meds|quirks|walks|home/.test(k)
    ? `<textarea id="f_${k}" placeholder="${esc(hint)}">${esc(p[k] || '')}</textarea>` : `<input id="f_${k}" type="${/phone/.test(k) ? 'tel' : 'text'}" placeholder="${esc(hint)}" value="${esc(p[k] || '')}">`}</div>`).join('');
  openDialog(`
    <div class="dhead"><h2>${isNew ? 'Add a pet' : esc(p.name)}</h2><button class="close" data-close aria-label="Close">×</button></div>
    <form class="dbody form scroll62" id="pf">
      <div class="field"><label for="f_name">Name</label><input id="f_name" type="text" required value="${esc(p.name)}"></div>
      <div class="field"><label for="f_species">Kind</label><select id="f_species">${['Dog', 'Cat', 'Bird', 'Rabbit', 'Other'].map((s) => `<option ${p.species === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="field"><label for="f_breed">Breed</label><input id="f_breed" type="text" value="${esc(p.breed)}"></div>
      <div class="field"><label for="f_photo">Photo</label><input id="f_photo" type="file" accept="image/*"></div>
      ${extra}
      ${p.tag_code ? `<label class="check"><input type="checkbox" id="f_tag" ${p.tag_shows_backup_phone ? 'checked' : ''}> <span>${kept('Show your backup person\u2019s phone when someone scans the tag')}</span></label>` : ''}
      <p class="err" id="err"></p>
    </form>
    <div class="dfoot">${isNew ? '' : '<button class="b danger" id="del" type="button">Remove</button><span class="f1"></span>'}<button class="b dark" id="save" type="button" data-track="${isNew ? 'save_pet' : 'update_pet'}">${isNew ? 'Add' : 'Save'}</button></div>`, (d) => {
    $('#save', d).onclick = async () => {
      const name = $('#f_name', d).value.trim();
      if (!name) { $('#err', d).textContent = 'Add their name.'; return; }
      const row = { id: p.id, owner: uid(), name, species: $('#f_species', d).value, breed: $('#f_breed', d).value.trim(), photo_url: p.photo_url || null, tag_shows_backup_phone: $('#f_tag', d) ? $('#f_tag', d).checked : p.tag_shows_backup_phone !== false };
      for (const [k] of PET_FIELDS) row[k] = $(`#f_${k}`, d).value.trim();
      const file = $('#f_photo', d).files[0];
      try {
        if (file) row.photo_url = await uploadPhoto(file, p.id);
        const { error } = await sb.from('okayist_pets').upsert(row);
        if (error) throw error;
        dlg.close(); await refresh();
      } catch (x) { $('#err', d).textContent = friendly(x); }
    };
    const del = $('#del', d);
    if (del) del.onclick = () => confirmDialog(`Remove ${p.name}?`, 'Their care card goes away here and in the app.', 'Remove', async () => {
      const { error } = await sb.from('okayist_pets').delete().eq('id', p.id).eq('owner', uid());
      if (error) throw error;
      await refresh();
    });
  });
}
async function uploadPhoto(file, id) {
  const jpeg = await toJpeg(file, 1200);
  const path = `${uid()}/${String(id).toLowerCase()}.jpg`;
  const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return `${SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${path}?v=${Date.now()}`;
}
function toJpeg(file, max) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? res(b) : rej(new Error('We couldn\u2019t read that photo.'))), 'image/jpeg', 0.85);
    };
    img.onerror = () => rej(new Error('We couldn\u2019t read that photo.'));
    img.src = URL.createObjectURL(file);
  });
}
function printCard(p) {
  // Printed from this page (no pop-up), so the Content-Security-Policy needs no inline script or style.
  let area = document.getElementById('printarea');
  if (!area) { area = document.createElement('div'); area.id = 'printarea'; document.body.appendChild(area); }
  const rows = PET_FIELDS.filter(([k]) => p[k]).map(([k, label]) => `<h3>${label}</h3><p>${esc(p[k]).replace(/\n/g, '<br>')}</p>`).join('');
  area.innerHTML = `${p.photo_url ? `<img src="${esc(p.photo_url)}" alt="">` : ''}<h1>${esc(p.name)}</h1><p>${esc([p.species, p.breed].filter(Boolean).join(' · '))}</p>${rows}
    <p class="pfoot">From The Okayist · theokayist.app</p>`;
  const title = document.title;
  document.title = `${p.name} care card`;
  window.addEventListener('afterprint', () => { document.title = title; area.innerHTML = ''; }, { once: true });
  window.print();
}

/* ---------- You ---------- */
function viewYou(v) {
  const p = S.profile || {};
  v.innerHTML = `
    <h1>You</h1>
    <p class="sub">${kept('Your check-in time, your details, and your plan. Changes here show up in the app too.')}</p>
    <div class="card">
      <h2>Check-in time</h2>
      <form class="form" id="sched">
        <div class="field"><label for="t">Check in by</label><input type="time" id="t" value="${minutesToHHMM(p.window_minutes ?? 600)}"><p class="hint">${kept(`Your time zone: ${tz().replace(/_/g, ' ')}.`)}</p></div>
        <div class="field"><label>How often ${isPlus() ? '' : '<span class="tag">Plus</span>'}</label>
          <div class="choices">
            <button type="button" class="choice" data-cad="1" aria-pressed="${(p.cadence_days ?? 1) === 1}"><strong>Every day</strong><span>One tap each day</span></button>
            <button type="button" class="choice" data-cad="2" aria-pressed="${p.cadence_days === 2}" ${isPlus() ? '' : 'disabled'}><strong>Every other day</strong><span>For a lighter routine</span></button>
          </div></div>
        <div class="field"><label for="wk">Weekend check-in by ${isPlus() ? '' : '<span class="tag">Plus</span>'}</label><input type="time" id="wk" value="${p.weekend_minutes != null ? minutesToHHMM(p.weekend_minutes) : ''}" ${isPlus() ? '' : 'disabled'}><p class="hint">Leave empty to use the same time.</p></div>
        <div><button class="b dark" type="submit">Save</button></div>
      </form>
    </div>
    <div class="card">
      <h2>About you</h2>
      <form class="form" id="me">
        <div class="field"><label for="dn">Name</label><input id="dn" type="text" value="${esc(p.display_name || '')}"><p class="hint">${kept('Your circle sees this name in our messages.')}</p></div>
        <div class="field"><label for="pn">Your phone</label><input id="pn" type="tel" value="${esc(p.phone || '')}"><p class="hint">${kept('Texts are coming soon. Once they start, we text this number an hour after a missed check-in.')}</p></div>
        <label class="check"><input type="checkbox" id="loc" ${p.share_location ? 'checked' : ''}> <span>${kept('Share where you last checked in with your circle if we alert them')}</span></label>
        <div><button class="b dark" type="submit">Save</button></div>
      </form>
    </div>
    <div class="card ${isPlus() ? 'sage' : 'butter'}">
      <div class="row"><div class="grow"><h2 class="m0">${isPlus() ? 'You have Plus' : 'Free plan'}</h2>
      <p class="meta mt4">${kept(isPlus() ? 'A phone call before we alert your circle, up to 5 contacts, every pet, and travel mode.' : 'Your daily check-in, one contact, and one pet card, free for good.')}</p></div>
      <button class="b small ${isPlus() ? 'ghost' : 'dark'}" id="plans" data-track="see_plus">${isPlus() ? 'Manage' : 'See Plus'}</button></div>
    </div>
    <div class="card">
      <h2>Privacy</h2>
      <label class="check"><input type="checkbox" id="usage" ${U.sharing ? 'checked' : ''}> <span>${kept('Share anonymous usage: which screens and buttons get used, never what you type. Helps us make the app better.')}</span></label>
    </div>
    <div class="card">
      <h2>Account</h2>
      <p class="meta mb14">Signed in as <strong>${esc(S.session.user.email || '')}</strong></p>
      <div class="row gap10 wrap">
        <button class="b small ghost" id="pw" data-track="set_password">Set a password</button>
        <button class="b small ghost" id="so">Sign out</button>
        <button class="b small danger" id="del">Delete your data</button>
      </div>
    </div>
    ${footer()}`;
  let cadence = p.cadence_days ?? 1;
  v.querySelectorAll('[data-cad]').forEach((b) => (b.onclick = () => { cadence = Number(b.dataset.cad); v.querySelectorAll('[data-cad]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }));
  $('#sched').onsubmit = async (e) => {
    e.preventDefault();
    U.tap('save_schedule');
    const wk = $('#wk').value;
    try {
      await saveProfile({ window_minutes: hhmmToMinutes($('#t').value), cadence_days: isPlus() ? cadence : 1, weekend_minutes: isPlus() && wk ? hhmmToMinutes(wk) : null, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      toast('Saved. Your next check-in uses the new time.');
    } catch (x) { toast(friendly(x)); }
  };
  $('#me').onsubmit = async (e) => {
    e.preventDefault();
    try { await saveProfile({ display_name: $('#dn').value.trim(), phone: $('#pn').value.trim(), share_location: $('#loc').checked }); toast('Saved.'); } catch (x) { toast(friendly(x)); }
  };
  $('#plans').onclick = () => plansDialog();
  $('#usage').onchange = (e) => U.setSharing(e.target.checked);
  $('#so').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); };
  $('#pw').onclick = passwordDialog;
  $('#del').onclick = () => confirmDialog('Delete your Okayist data?', 'This removes your check-ins, circle, and pets from our server and stops all alerts. It can\u2019t be undone.', 'Delete everything', async () => {
    const { error } = await sb.rpc('okayist_delete_my_data');
    if (error) throw error;
    await sb.auth.signOut({ scope: 'local' });
  });
}
function passwordDialog() {
  U.screen('Password');
  openDialog(`
    <div class="dhead"><h2>Set a password</h2><button class="close" data-close aria-label="Close">×</button></div>
    <form class="dbody form" id="pf">
      <div class="field"><label for="np">New password</label><input id="np" type="password" autocomplete="new-password" minlength="8" required><p class="hint">${kept('At least 8 characters. Works in the app and here.')}</p></div>
      <p class="err" id="err"></p>
    </form>
    <div class="dfoot"><button class="b dark" id="save" data-track="save_password">Save password</button></div>`, (d) => {
    $('#save', d).onclick = async () => {
      const { error } = await sb.auth.updateUser({ password: $('#np', d).value });
      if (error) { $('#err', d).textContent = friendly(error); return; }
      dlg.close(); toast('Password saved.');
    };
  });
}
function confirmDialog(title, body, action, run) {
  openDialog(`
    <div class="dhead"><h2>${esc(title)}</h2><button class="close" data-close aria-label="Close">×</button></div>
    <div class="dbody"><p class="meta m0">${kept(body)}</p><p class="err" id="err"></p></div>
    <div class="dfoot"><button class="b ghost" data-close>Cancel</button><button class="b danger" id="go">${esc(action)}</button></div>`, (d) => {
    $('#go', d).onclick = async () => { try { await run(); if (dlg.open) dlg.close(); } catch (x) { $('#err', d).textContent = friendly(x); } };
  });
}

/* ---------- Plans (same tiers, prices, and chart as the app) ---------- */
const CHART = [
  ['Daily check-in and reminders', '✓', '✓', '✓'],
  ['Contacts in your circle', '1', '5', '5 each'],
  ['People covered', '1', '1', 'Up to 10 on the board'],
  ['People who get Plus', '–', '1', 'Up to 6'],
  ['Phone call before your circle is alerted', '–', '✓', '✓'],
  ['Flexible schedules and travel mode', '–', '✓', '✓'],
  ['Pets', '1 pet card', 'Every pet and a guardian letter', 'Same as Plus'],
  ['Family board (see each other\u2019s check-in)', '–', '–', '✓'],
  ['Family alerted if one of you misses', '–', '–', '✓'],
  ['Price', 'Free', '$34.99 a year or $4.99 a month', '$59.99 a year'],
];
const WHY = {
  contacts: 'Free includes one contact. Plus lets up to 5 people know if you miss a check-in.',
  pets: 'Free includes one pet card. Plus covers every pet, with a guardian letter.',
  travel: 'Plus lets you pick any return date and holds reminders and alerts until then.',
};
function plansDialog(reason) {
  let pick = 'plus_yearly';
  U.screen('Paywall', { reason: reason || 'general' });
  U.step('paywall', 'shown', { reason: reason || 'general' });
  const cell = (s, hi) => (s === '✓' ? `<span class="yes" aria-label="Included">✓</span>` : s === '–' ? `<span class="no" aria-label="Not included">–</span>` : `<span class="${hi ? 'hi' : ''}">${esc(s)}</span>`);
  const planBtn = (k) => {
    const x = PRICES[k];
    return `<button class="plan" data-plan="${k}" aria-pressed="${k === pick}"><strong>${x.label}</strong>
      <div class="price">${x.price} <span class="meta">${x.per}</span></div>
      ${x.was ? `<div class="was"><s>${x.was}</s> 12 months at $4.99<span class="save">${x.save}</span></div>` : ''}
      ${x.trial ? `<div class="meta">${x.trial}</div>` : ''}${x.note ? `<div class="meta">${x.note}</div>` : ''}</button>`;
  };
  openDialog(`
    <div class="dhead"><h2>${isPlus() ? 'Your plan' : 'Add Plus, or keep the free plan'}</h2><button class="close" data-close aria-label="Close">×</button></div>
    <div class="dbody scroll66">
      ${reason ? `<p class="card butter mb14 pad12">${kept(WHY[reason])}</p>` : ''}
      ${isPlus() ? `<p class="meta">${kept('You have Plus. To change or cancel, use the place you subscribed: the App Store on your iPhone, or the link in your receipt email if you subscribed here.')}</p>` : `
      <div class="plans">${['plus_yearly', 'plus_monthly', 'circle_yearly'].map(planBtn).join('')}</div>`}
      <table class="chart"><thead><tr><th></th><th>Free</th><th>Plus</th><th class="hi">Family Circle</th></tr></thead>
      <tbody>${CHART.map((r) => `<tr><td>${esc(r[0])}</td><td>${cell(r[1])}</td><td>${cell(r[2])}</td><td>${cell(r[3], true)}</td></tr>`).join('')}</tbody></table>
      <p class="meta">${kept('Free always keeps your daily check-in and one contact in your circle. A plan bought here or in the app works in both. Cancel any time.')}</p>
      <p class="err" id="err"></p>
    </div>
    <div class="dfoot">${isPlus() ? '<button class="b dark" data-close>Done</button>' : '<button class="b ghost" data-close data-track="keep_free">Keep using it free</button><button class="b dark" id="buy" data-track="start_plus">Start free trial</button>'}</div>`, (d) => {
    const buy = $('#buy', d);
    d.querySelectorAll('[data-plan]').forEach((b) => (b.onclick = () => {
      pick = b.dataset.plan;
      U.step('paywall', 'plan_picked', { plan: pick });
      d.querySelectorAll('[data-plan]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      if (buy) buy.textContent = PRICES[pick].trial ? 'Start free trial' : `Subscribe for ${PRICES[pick].price} ${PRICES[pick].per}`;
    }));
    if (buy) buy.onclick = () => checkout(pick, d);
  });
}
async function checkout(price, d) {
  const err = $('#err', d); err.textContent = '';
  U.step('paywall', 'purchase_started', { plan: price });
  if (price === 'circle_yearly') {
    err.innerHTML = `${kept('Family Circle shares Plus through Apple Family Sharing, so it starts in the app. Everyone in it gets Plus here too.')} <button class="linkish" id="qr">Get the app</button>`;
    $('#qr', d).onclick = appQR;
    return;
  }
  const btn = $('#buy', d); btn.disabled = true;
  try {
    const { data, error } = await sb.functions.invoke('web-checkout', {
      body: { app: 'okayist', price, return_url: `${location.origin}${location.pathname}#you` },
    });
    if (error || !data?.url) throw error || new Error('no url');
    U.step('paywall', 'checkout_opened', { plan: price });
    location.href = data.url;
  } catch {
    btn.disabled = false;
    err.innerHTML = `${kept('Paying on the web isn\u2019t open yet. You can start the same free trial in the app now, and it works here too.')} <button class="linkish" id="qr">Get the app</button>`;
    $('#qr', d).onclick = appQR;
  }
}

/* ---------- Start ---------- */
async function refresh() {
  try { await load(); } catch (x) { toast(friendly(x)); }
  renderView();
}
async function start(session) {
  S.session = session;
  if (!session) { renderSignIn(); return; }
  root.innerHTML = '<p class="meta tc mt20vh">Loading your check-in\u2026</p>';
  try { await load(); } catch (x) {
    root.innerHTML = `<div class="signin"><div class="card"><h2>We couldn\u2019t load your account</h2><p class="meta">${esc(friendly(x))}</p><button class="b dark" id="reload">Try again</button></div></div>`;
    $('#reload').onclick = () => location.reload();
    return;
  }
  const h = location.hash.replace('#', '');
  if (TABS.some(([k]) => k === h)) S.view = h;
  if (new URLSearchParams(location.search).get('checkout') === 'done') { U.step('paywall', 'purchased', { channel: 'web' }); toast('Thanks. Plus is on for this account, here and in the app.'); history.replaceState(null, '', location.pathname + location.hash); }
  renderShell();
}

wireAppBar();
let lastUser;
sb.auth.onAuthStateChange((event, session) => {
  const id = session?.user?.id || null;
  if (event === 'TOKEN_REFRESHED') { S.session = session; return; }
  if (id === lastUser && event !== 'INITIAL_SESSION') return;
  lastUser = id;
  start(session);
});
// Keep Today current when the tab comes back.
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.session && S.view === 'today') refresh(); });
