import { useSyncExternalStore } from "react";
import { isPlannerState, localToday, upToDate, type PlannerState } from "./model";
import { merge } from "./merge";
import type { Photos, Sample } from "./scan";
import { samplePlan } from "./sample";

// The plan is edited as one document. Every change applies on screen at once,
// is copied to this browser, and is then saved to the artifact's database.
// Unsent changes survive a reload.
//
// The owner and anyone they make an Editor use one plan, in `shared/plan`,
// which the artifact's rules close to everybody else. It starts as a copy of
// the owner's private plan, which is left as it was. Anyone else gets a
// private plan of their own, which nobody else can read.

export type Sync = "saved" | "saving" | "offline" | "conflict" | "full" | "readonly" | "local";
export interface Snapshot {
  status: "loading" | "setup" | "ready" | "unreachable" | "waiting" | "gone";
  plan: PlannerState | null;
  /** Looking around with made-up data; nothing is stored. */
  sample: boolean;
  sync: Sync;
  /** The plan on screen is the one the owner and Editors share. */
  shared: boolean;
  /** Neither the owner nor an Editor. */
  guest: boolean;
  toast: { text: string; key: number; undo: boolean } | null;
}

interface Snap { exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
interface Doc {
  get(): Promise<Snap>;
  set(d: Record<string, unknown>): Promise<void>;
  acquire(o: { holder: string; ttlMs: number }): Promise<{ acquired: boolean }>;
  onSnapshot(next: (s: Snap) => void, error: (e: { code?: string }) => void): () => void;
}
interface User { id(): Promise<string | null>; isOwner?(): Promise<boolean | null>; canEdit?(): Promise<boolean | null> }
interface Claude { use(name: "db"): Promise<{ doc(path: string): Doc } | null>; use(name: "user"): Promise<User | null>;
  use(name: "sample"): Promise<Sample | null>; use(name: "assets"): Promise<Photos | null> }
declare global { interface Window { claude?: Claude } }

/** What's stored: `rev` counts saves, `save` names the save that wrote it. */
interface Remote { rev: number; save: string; state: PlannerState | null }
interface Local { rev: number; dirty: boolean; state: PlannerState;
  /** With unsent changes: the saved plan they were made to. */
  base?: PlannerState | null }

let snap: Snapshot = { status: "loading", plan: null, sample: false, sync: "saved", shared: false, guest: false, toast: null };
const listeners = new Set<() => void>();
let doc: Doc | null = null;
let key = "money-planner:local";
let rev = 0;
let dirty = false;
let sending = false;
let answered = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let before: PlannerState | null = null;
let theirs: Remote | null = null;
/** The last saved plan both sides agree on. */
let base: PlannerState | null = null;
/** What the database answered while the example was open. */
let held: Remote | null = null;
const mySaves = new Set<string>();

function set(next: Partial<Snapshot>) {
  snap = { ...snap, ...next };
  listeners.forEach((l) => l());
}

function readLocal(from = key): Local | null {
  try {
    const x = JSON.parse(localStorage.getItem(from) ?? "null");
    return x && Number.isSafeInteger(x.rev) && isPlannerState(x.state) ? { ...x, base: isPlannerState(x.base) ? x.base : null } : null;
  } catch {
    return null;
  }
}
function writeLocal() {
  if (!snap.plan || snap.sample) return;
  try {
    localStorage.setItem(key, JSON.stringify({ rev, dirty, state: snap.plan, ...(dirty && base && { base }) } satisfies Local));
  } catch {
    // Blocked or full: the saved copy in the database still works.
  }
}

// A stored document can hold 256 KB, about three years of entries. Past
// that the plan is compressed, which makes room for decades.
const through = async (data: BlobPart, stream: GenericTransformStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
async function pack(state: PlannerState): Promise<Record<string, unknown>> {
  const json = JSON.stringify(state);
  if (json.length < 100_000) return { json };
  const bytes = await through(json, new CompressionStream("gzip"));
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { gz: btoa(text) };
}
async function unpack(s: Snap): Promise<Remote> {
  const d = s.exists ? s.data() : undefined;
  if (!d) return { rev: 0, save: "", state: null };
  const json = typeof d.gz === "string"
    ? new TextDecoder().decode(await through(Uint8Array.from(atob(d.gz), (c) => c.charCodeAt(0)), new DecompressionStream("gzip")))
    : String(d.json);
  const state: unknown = JSON.parse(json);
  if (!isPlannerState(state) || !Number.isSafeInteger(d.rev)) throw new Error("unreadable plan");
  return { rev: d.rev as number, save: String(d.save), state };
}

function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void send(), ms);
}

async function send() {
  if (!doc || !answered || !dirty || sending || sharing || snap.sample || !snap.plan || theirs) return;
  sending = true;
  const to = doc;
  let plan = snap.plan;
  set({ sync: "saving" });
  let retry = 0;
  try {
    // Look before writing, so a change made on another device is never overwritten unseen.
    // The lock makes two people saving at once take turns.
    if (lock && !(await lock.acquire({ holder: me, ttlMs: 3000 })).acquired) {
      retry = 500 + Math.random() * 500;
      return;
    }
    const now = await to.get();
    if (now.metadata.fromCache) throw { code: "unavailable" };
    const remote = await unpack(now);
    if (remote.rev !== rev && remote.state) {
      if (!mySaves.has(remote.save) && !combine(remote)) {
        theirs = remote;
        set({ sync: "conflict" });
        return;
      }
      base = remote.state;
    }
    plan = snap.plan ?? plan;
    const next = Math.max(rev, remote.rev) + 1;
    const save = Math.random().toString(36).slice(2) + Date.now().toString(36);
    mySaves.add(save);
    await to.set({ rev: next, save, ...(await pack(plan)) });
    rev = next;
    base = plan;
    dirty = snap.plan !== plan;
    writeLocal();
    set({ sync: dirty ? "saving" : "saved" });
    if (dirty) retry = 50;
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === "invalid_argument" || code === "revoked" || code === "not_granted") set({ sync: "readonly" });
    else if (code === "quota_exceeded") set({ sync: "full" });
    else {
      set({ sync: "offline" });
      retry = 10_000;
    }
  } finally {
    sending = false;
    if (retry) schedule(retry);
  }
  void share();
}

/** Puts someone else's saved changes together with the unsent ones here. */
function combine(remote: Remote): boolean {
  const both = base && snap.plan && remote.state && merge(base, snap.plan, remote.state);
  if (!both) return false;
  before = null;
  rev = remote.rev;
  base = remote.state;
  set({ plan: both, toast: snap.toast?.undo ? null : snap.toast });
  return true;
}

/** The first definite answer from the database, then every later change to it. */
async function receive(s: Snap) {
  if (s.metadata.fromCache) return;
  let remote: Remote;
  try {
    remote = await unpack(s);
  } catch {
    // Never offer a blank start over a plan that exists but can't be read.
    if (!answered) set({ status: "unreachable" });
    return;
  }
  if (snap.sample) {
    held = remote;
    return;
  }
  settle(remote);
}

function settle(remote: Remote) {
  if (!answered) {
    answered = true;
    // Changes made to the private plan just before it was shared still count.
    const local = readLocal() ?? (mode === "shared" ? unsent() : null);
    if (local?.dirty && (local.rev === remote.rev || !remote.state)) {
      rev = remote.rev;
      base = remote.state;
      dirty = true;
      set({ status: "ready", plan: snap.plan ?? local.state, sync: "saving" });
      schedule(0);
    } else if (local?.dirty) {
      rev = local.rev;
      base = local.base ?? null;
      dirty = true;
      set({ plan: snap.plan ?? local.state });
      if (combine(remote)) {
        set({ status: "ready", sync: "saving" });
        writeLocal();
        return schedule(0);
      }
      theirs = remote;
      set({ status: "ready", plan: snap.plan ?? local.state, sync: "conflict" });
    } else {
      adopt(remote);
    }
    return;
  }
  if (remote.rev <= rev || mySaves.has(remote.save) || dirty || sending) return;
  adopt(remote);
}

function adopt(remote: Remote) {
  rev = remote.rev;
  base = remote.state;
  dirty = false;
  before = null;
  set({ status: remote.state ? "ready" : "setup", plan: remote.state, sync: "saved", toast: snap.toast?.undo ? null : snap.toast });
  writeLocal();
  void share();
}

/** Without an answer from the database, use what this browser remembers. */
function fallBack(sync: Sync) {
  if (answered || snap.sample) return;
  const local = readLocal();
  if (local) {
    rev = local.rev;
    base = local.base ?? (local.dirty ? null : local.state);
    dirty = local.dirty;
    set({ status: "ready", plan: local.state, sync });
  } else {
    set({ status: sync === "local" ? "setup" : "unreachable", sync });
  }
}

// ---------- whose plan ----------

let mode: "private" | "shared" | null = null;
let lock: Doc | null = null;
let owner = false;
let viewer = "";
/** The owner has no shared plan yet, so theirs is about to become it. */
let toShare: { plan: Doc; lock: Doc } | null = null;
let sharing = false;
let leavePrivate: (() => void) | null = null;
const me = Math.random().toString(36).slice(2);
const privateKey = () => `money-planner:${viewer}`;
const sharedKey = () => `money-planner:shared:${viewer}`;

const unsent = () => {
  const local = readLocal(privateKey());
  return local?.dirty ? local : null;
};

function useShared(plan: Doc, lease: Doc) {
  clearTimeout(timer);
  leavePrivate?.();
  toShare = null;
  mode = "shared";
  doc = plan;
  lock = lease;
  key = sharedKey();
}

/** Copies the owner's plan to the shared one, once, when everything here is saved. */
async function share() {
  if (mode !== "private" || !toShare || !answered || dirty || sending || sharing || theirs || snap.sample || !snap.plan) return;
  sharing = true;
  const to = toShare;
  const plan = snap.plan;
  let again = false;
  try {
    if (!(await to.lock.acquire({ holder: me, ttlMs: 5000 })).acquired) throw { code: "unavailable" };
    const now = await to.plan.get();
    if (now.metadata.fromCache) throw { code: "unavailable" };
    if (now.exists) return join(to.plan, to.lock, now);
    const save = me + Date.now().toString(36);
    mySaves.add(save);
    await to.plan.set({ rev: rev + 1, save, ...(await pack(plan)) });
    useShared(to.plan, to.lock);
    rev += 1;
    base = plan;
    dirty = snap.plan !== plan;
    set({ shared: true });
    writeLocal();
    showToast("This is now your shared plan. Anyone you make an Editor can use it.", false);
  } catch (e) {
    again = (e as { code?: string })?.code !== "invalid_argument";
  } finally {
    sharing = false;
    if (dirty) schedule(0);
    else if (again) setTimeout(() => void share(), 5_000);
  }
}

/** A shared plan exists: use it from here on. */
function join(plan: Doc, lease: Doc, s: Snap) {
  useShared(plan, lease);
  answered = false;
  dirty = false;
  theirs = null;
  base = null;
  rev = 0;
  set(snap.sample ? { shared: true } : { shared: true, plan: null, status: "loading" });
  void receive(s);
}

async function start() {
  const slow = setTimeout(() => fallBack("offline"), 10_000);
  const [db, user] = window.claude ? await Promise.all([window.claude.use("db"), window.claude.use("user")]).catch(() => [null, null] as const) : [null, null];
  const id = await user?.id().catch(() => null);
  if (!db || !id) {
    clearTimeout(slow);
    return fallBack("local");
  }
  viewer = id;
  const [isOwner, canEdit] = await Promise.all([user?.isOwner?.(), user?.canEdit?.()]).catch(() => [false, false]);
  owner = Boolean(isOwner);
  const editor = owner || Boolean(canEdit);
  const plan = db.doc("shared/plan");
  const lease = db.doc("shared/lock");
  // Someone who has used the shared plan is never quietly given another one.
  const joined = Boolean(readLocal(sharedKey()));
  key = joined ? sharedKey() : privateKey();
  set({ guest: !editor, shared: joined });
  const failed = () => {
    clearTimeout(slow);
    fallBack("offline");
  };

  const openPrivate = () => {
    mode = "private";
    doc = db.doc(`data/users/${id}/plan`);
    if (owner) toShare = { plan, lock: lease };
    leavePrivate = doc.onSnapshot((s) => {
      if (mode !== "private") return;
      if (!s.metadata.fromCache) clearTimeout(slow);
      void receive(s);
    }, failed);
  };

  plan.onSnapshot((s) => {
    if (s.metadata.fromCache || sharing) return;
    if (mode === "shared") return void (s.exists && receive(s));
    if (s.exists) {
      clearTimeout(slow);
      return join(plan, lease, s);
    }
    if (mode) return;
    if (!joined && (owner || !editor)) return openPrivate();
    clearTimeout(slow);
    if (!snap.sample) set({ status: joined ? "gone" : "waiting", plan: null });
  }, failed);
}

function showToast(text: string, undoable: boolean) {
  clearTimeout(toastTimer);
  set({ toast: { text, undo: undoable, key: Date.now() } });
  toastTimer = setTimeout(() => set({ toast: null }), 7000);
}

/** Applies a change now and saves it in the background. */
export function update(change: (s: PlannerState) => PlannerState, message?: string) {
  if (!snap.plan) return;
  const now = upToDate(snap.plan, localToday());
  const next = change(now);
  if (next === now) return;
  before = snap.plan;
  commit(next);
  if (message) showToast(message, true);
  else if (snap.toast) set({ toast: null });
}

function commit(plan: PlannerState) {
  if (snap.sample) return set({ plan });
  dirty = true;
  set({ plan, status: "ready" });
  writeLocal();
  schedule(700);
}

export function undo() {
  if (!before) return;
  const prev = before;
  before = null;
  clearTimeout(toastTimer);
  set({ toast: null });
  commit(prev);
}

export function say(text: string) {
  showToast(text, false);
}

export function create(plan: PlannerState) {
  before = null;
  set({ sample: false, toast: null });
  commit(plan);
}

export function openSample() {
  before = null;
  set({ status: "ready", sample: true, plan: samplePlan(localToday()), toast: null });
}

export function closeSample() {
  before = null;
  // Back to where things stood: a real plan if there is one, else the first form.
  const local = doc && !answered && !held;
  set({ status: local ? "loading" : "setup", sample: false, plan: null, toast: null });
  const remote = held;
  held = null;
  if (remote) settle(remote);
  else if (local) fallBack("offline");
}

export function resolveConflict(keep: "mine" | "theirs") {
  const other = theirs;
  if (!other) return;
  theirs = null;
  if (keep === "theirs") return adopt(other);
  rev = other.rev;
  base = other.state;
  before = null;
  set({ sync: "saving" });
  writeLocal();
  schedule(0);
}

let started = false;
function subscribe(l: () => void) {
  listeners.add(l);
  if (!started) {
    started = true;
    void start();
    window.addEventListener("online", () => schedule(0));
  }
  return () => void listeners.delete(l);
}
export const usePlanner = () => useSyncExternalStore(subscribe, () => snap);

// ---------- small browser hooks ----------

function useBrowser(events: string[], read: () => string) {
  return useSyncExternalStore((l) => {
    events.forEach((e) => window.addEventListener(e, l));
    const tick = setInterval(l, 5_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, l));
      clearInterval(tick);
    };
  }, read);
}

/** Rolls over at midnight even if the page is left open. */
export const useToday = () => useBrowser(["focus"], () => localToday());
export const useHash = () => useBrowser(["hashchange"], () => window.location.hash.slice(1));

const THEME = "money-planner:theme";
let chosen: string | null = null;
try {
  chosen = localStorage.getItem(THEME);
} catch {
  // Not remembered between visits, then.
}
/** The button's choice first, then the app showing this page, then the device. */
const readTheme = () =>
  chosen ?? document.documentElement.dataset.theme ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
export const useTheme = () => useBrowser(["planner-theme"], readTheme);
export function toggleTheme() {
  chosen = readTheme() === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(THEME, chosen);
  } catch {
    // Still applies for this visit.
  }
  window.dispatchEvent(new Event("planner-theme"));
}
