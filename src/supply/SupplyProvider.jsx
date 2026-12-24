// The supply network in the browser: cold stores (himagar), truck drivers, bank branches, truck bookings and loans on
// store receipts, kept in this browser's storage and run by the pure engines (engine/himagar.js, truckBooking.js,
// verification.js, bankLedger.js). Nothing here goes to a server yet; every screen that reads it says so.
//
// Two kinds of record live here:
//   sample  the invented stores, drivers and branches of data/support/sample_supply.js (DEMO); rebuilt with "reset"
//   own     what a signed-in cold store or driver account registered on its desk, and the papers it gave; shown to the
//           office only once the account is active and every paper is checked (engine/verification.js canOperate)
// Sample drivers answer a booking by themselves after a few seconds and drive the trip on, so a farmer or buyer can
// see a whole trip in the demo; that answer is simulated and the page says so.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { STORAGE_PREFIX } from '../config/brand';
import { UNIONS } from '../data/demo';
import { UPAZILA_IDS } from '../data/upazilas';
import { demo } from '../store';
import { buildSampleSupply } from '../data/support/sample_supply';
import { walkIn, takeOut, confirmToday } from '../engine/himagar';
import { submitPaper, reviewPaper, canOperate } from '../engine/verification';
import { createBooking, driverAccept, driverCounter, customerAccept, customerCounter, cancelBooking, payBooking, driverAdvance, deliver, disputeBooking, rateTrip, matchDrivers, bookingCode, pickupPin } from '../engine/truckBooking';
import { APPROACH_S } from '../engine/truckTracking';
import { rankForTrip } from '../engine/tripPlus';
import { tellOffice } from '../engine/n8nBridge';
import { requestLoan, moveLoan, ledgerEvents } from '../engine/bankLedger';

const KEY = `${STORAGE_PREFIX}:supply:v1`;
const nowIso = () => new Date().toISOString();
const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
const rid = (p) => `${p}-${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 4).toString(36)}`;

function fresh() {
  const s = buildSampleSupply({ unions: UNIONS, farmers: demo.farmers, now: nowIso(), upazilas: UPAZILA_IDS });
  return {
    v: 1, sampleVer: SAMPLE_VER, builtAt: nowIso(),
    stores: byId(s.stores), drivers: byId(s.drivers), branches: byId(s.branches), bookings: byId(s.bookings), loans: byId(s.loans),
    papers: {}, secrets: Object.fromEntries(s.bookings.map((b, i) => [b.id, `sample-${i}`])), demand: {}, minStock: {},
  };
}
// SAMPLE_VER: bump when data/support/sample_supply.js changes; samples are rebuilt, the person's own records kept.
const SAMPLE_VER = 3;
function load() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (j?.stores && j.sampleVer === SAMPLE_VER) return j;
    if (j?.stores) {
      const f = fresh();
      const own = (c) => Object.fromEntries(Object.entries(j[c] ?? {}).filter(([, x]) => !x.sample));
      return { ...f, stores: { ...f.stores, ...own('stores') }, drivers: { ...f.drivers, ...own('drivers') }, bookings: { ...f.bookings, ...own('bookings') }, loans: { ...f.loans, ...own('loans') }, papers: j.papers ?? {}, secrets: { ...f.secrets, ...j.secrets }, demand: j.demand ?? {}, minStock: j.minStock ?? {} };
    }
  } catch { /* fresh */ }
  return fresh();
}

const Ctx = createContext(null);

export function SupplyProvider({ children }) {
  const [st, setSt] = useState(load);
  const [error, setError] = useState(null);
  const ref = useRef(st);
  ref.current = st;
  const raw = useRef('');
  useEffect(() => { try { const j = JSON.stringify(st); if (j !== raw.current) { raw.current = j; localStorage.setItem(KEY, j); } } catch { /* storage full: this tab only */ } }, [st]);
  // Real time between tabs: a farmer's or buyer's booking reaches the driver app (and a driver's offer, payment step or
  // delivery reaches the customer) the moment the other tab saves it. Phone to phone still needs a server route.
  useEffect(() => {
    const on = (e) => {
      if (e.key !== KEY || !e.newValue || e.newValue === raw.current) return;
      try { const j = JSON.parse(e.newValue); if (j?.stores) { raw.current = e.newValue; ref.current = j; setSt(j); } } catch { /* ignore a bad write */ }
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);

  // Run a change through an engine; an engine error becomes a message, never a crash.
  const act = useCallback((fn) => {
    try { const next = fn(ref.current); if (next) { ref.current = next; setSt(next); } setError(null); return { ok: true }; } catch (e) { setError(e.message); return { ok: false, message: e.message }; }
  }, []);
  // the office hears of it through n8n when one is connected; the action is done either way
  const told = (r, kind, pick) => { if (r.ok) tellOffice(kind, pick(ref.current)); return r; };
  const put = (s, coll, rec) => ({ ...s, [coll]: { ...s[coll], [rec.id]: rec } });

  // ---- cold stores ----
  const registerStore = useCallback((input) => told(act((s) => {
    const id = input.id ?? `HS-own-${input.accountId}`;
    return put(s, 'stores', { bookings: [], updatedAt: nowIso(), ...s.stores[id], ...input, id, sample: false });
  }), 'store', () => input), [act]);
  const storeWalkIn = useCallback((storeId, lot) => act((s) => put(s, 'stores', walkIn(s.stores[storeId], { id: rid('L'), at: nowIso(), ...lot }))), [act]);
  const storeTakeOut = useCallback((storeId, bookingId, kg) => act((s) => put(s, 'stores', takeOut(s.stores[storeId], bookingId, { kg, at: nowIso() }))), [act]);
  const storeConfirm = useCallback((storeId) => act((s) => put(s, 'stores', confirmToday(s.stores[storeId], nowIso()))), [act]);

  // ---- papers ----
  const givePaper = useCallback((accountId, role, docId, input) => told(act((s) => {
    const cur = s.papers[accountId] ?? { role, papers: {} };
    return { ...s, papers: { ...s.papers, [accountId]: { role, papers: submitPaper(cur.papers, role, docId, input, nowIso()) } } };
  }), 'paper', () => ({ role })), [act]);
  const checkPaper = useCallback((accountId, docId, decision, by, note) => told(act((s) => {
    const cur = s.papers[accountId];
    if (!cur) throw new Error('no papers');
    return { ...s, papers: { ...s.papers, [accountId]: { ...cur, papers: reviewPaper(cur.papers, docId, decision, { by, at: nowIso(), note }) } } };
  }), 'paper', (s) => ({ role: s.papers[accountId].role, decision })), [act]);

  // ---- drivers ----
  const registerDriver = useCallback((input) => act((s) => {
    const id = input.id ?? `DRV-own-${input.accountId}`;
    return put(s, 'drivers', { online: false, rating: null, ...s.drivers[id], ...input, id, sample: false });
  }), [act]);
  const setOnline = useCallback((driverId, online) => act((s) => put(s, 'drivers', { ...s.drivers[driverId], online })), [act]);
  // An empty return trip: the driver says which upazila they are heading back to (null clears it).
  const setReturnTo = useCallback((driverId, returnTo) => act((s) => put(s, 'drivers', { ...s.drivers[driverId], returnTo: returnTo || null })), [act]);
  const driverPapers = useCallback((d, s = ref.current) => (d.sample ? d.papers : s.papers[d.accountId]?.papers ?? {}), []);
  const driverOk = useCallback((d, s = ref.current) => canOperate('driver', driverPapers(d, s)).ok, [driverPapers]);

  // ---- bookings ----
  const book = useCallback((input) => {
    const id = rid('BK');
    const seed = `${id}-${Math.random().toString(36).slice(2)}`;
    const r = act((s) => ({ ...put(s, 'bookings', createBooking({ id, at: nowIso(), codeSeed: seed, ...input })), secrets: { ...s.secrets, [id]: seed } }));
    told(r, 'booking', (s) => s.bookings[id]);
    return r.ok ? { ...r, id } : r;
  }, [act]);
  const onBooking = useCallback((id, fn) => act((s) => put(s, 'bookings', fn(s.bookings[id], s))), [act]);
  const trip = (id, r) => told(r, 'trip', (s) => s.bookings[id]);
  const ops = useMemo(() => ({
    accept: (id, driver) => onBooking(id, (b) => driverAccept(b, { driver, at: nowIso() })),
    counter: (id, driver, bdt) => onBooking(id, (b) => driverCounter(b, { driver, bdt, at: nowIso() })),
    customerAccept: (id) => onBooking(id, (b) => customerAccept(b, { at: nowIso() })),
    customerCounter: (id, bdt) => onBooking(id, (b) => customerCounter(b, { bdt, at: nowIso() })),
    cancel: (id, by) => trip(id, onBooking(id, (b) => cancelBooking(b, { by, at: nowIso() }))),
    pay: (id, rail) => trip(id, onBooking(id, (b) => payBooking(b, { rail, at: nowIso() }))),
    advance: (id, driverId, pin) => onBooking(id, (b) => driverAdvance(b, { driverId, pin, at: nowIso() })),
    deliver: (id, driverId, code) => trip(id, onBooking(id, (b) => deliver(b, { driverId, code, at: nowIso() }))),
    dispute: (id, by, note) => trip(id, onBooking(id, (b) => disputeBooking(b, { by, at: nowIso(), note }))),
    rate: (id, stars) => onBooking(id, (b) => rateTrip(b, { stars, at: nowIso() })),
  }), [onBooking]);
  const codeFor = useCallback((id) => (ref.current.secrets[id] ? bookingCode(ref.current.secrets[id]) : null), []);
  // The pickup PIN, shown only to the customer who booked (the booking keeps its hash).
  const pinFor = useCallback((id) => (ref.current.secrets[id] && ref.current.bookings[id]?.pinHash ? pickupPin(ref.current.secrets[id]) : null), []);

  // ---- loans ----
  const askLoan = useCallback((input) => {
    const id = rid('LN');
    return told(act((s) => put(s, 'loans', requestLoan({ id, at: nowIso(), ...input, store: s.stores[input.storeId] }))), 'loan', (s) => s.loans[id]);
  }, [act]);
  const decideLoan = useCallback((id, action, extra) => told(act((s) => put(s, 'loans', moveLoan(s.loans[id], action, { at: nowIso(), ...extra, store: s.stores[s.loans[id].storeId] }))), 'loan', (s) => s.loans[id]), [act]);

  // ---- office settings ----
  const setDemand = useCallback((upazila, union, kg) => act((s) => ({ ...s, demand: { ...s.demand, [upazila]: { ...s.demand[upazila], [union]: Math.max(0, Number(kg) || 0) } } })), [act]);
  const setMinStock = useCallback((upazila, crop, kg) => act((s) => ({ ...s, minStock: { ...s.minStock, [upazila]: { ...s.minStock[upazila], [crop]: Math.max(0, Number(kg) || 0) } } })), [act]);
  const reset = useCallback(() => { const f = fresh(); const own = ref.current; const keep = (c) => Object.fromEntries(Object.entries(own[c]).filter(([, x]) => !x.sample)); setSt({ ...f, stores: { ...f.stores, ...keep('stores') }, drivers: { ...f.drivers, ...keep('drivers') }, papers: own.papers }); }, []);

  // Sample drivers answer a new request and drive a paid trip on by themselves (simulated, every 4 s).
  useEffect(() => {
    const t = setInterval(() => {
      // Only the tab in front runs the sample drivers, so two open tabs never answer the same request twice.
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const s = ref.current;
      const now = nowIso();
      let next = s, changed = false;
      for (const b of Object.values(s.bookings)) {
        if (b.state === 'requested' && Date.now() - Date.parse(b.log.at(-1).at) > 4000) {
          const cand = rankForTrip(matchDrivers(Object.values(s.drivers).filter((d) => d.sample).map((d) => ({ ...d, canOperate: driverOk(d, s) })), { pickup: b.from.loc, kg: b.kg, near: 80, vehicle: b.vehicle ?? 'truck' }), b.to?.upazila)[0];
          if (!cand) continue;
          const drv = { id: cand.id, name: cand.name.bn, vehicleReg: cand.vehicleReg };
          const low = !!b.estimate?.rangeBdt && b.fareBdt < b.estimate.rangeBdt[0];
          const offered = b.offers.filter((o) => o.by === 'driver').length;
          try {
            next = put(next, 'bookings', low && offered < 2 ? driverCounter(b, { driver: drv, bdt: Math.round(((b.fareBdt + b.estimate.fareBdt) / 2) / 10) * 10, at: now }) : driverAccept(b, { driver: drv, at: now }));
            changed = true;
          } catch { /* the booking moved on meanwhile */ }
        }
        const d = b.driverId && s.drivers[b.driverId];
        // a booked-ahead trip waits for its pickup time; with a PIN the sample driver waits for the customer to give it
        const waiting = (b.state === 'paid' && b.pickupAt && Date.parse(b.pickupAt) - Date.now() > 3600e3) || (b.state === 'at_pickup' && b.pinHash);
        if (d?.sample && !waiting && ['paid', 'at_pickup', 'loaded'].includes(b.state) && Date.now() - Date.parse(b.log.at(-1).at) > (b.state === 'paid' ? (APPROACH_S + 6) * 1000 : 6000)) // the truck is seen coming first
          {
          try { next = put(next, 'bookings', driverAdvance(next.bookings[b.id], { driverId: d.id, at: now })); changed = true; } catch { /* */ }
        }
      }
      if (changed) { ref.current = next; setSt(next); }
    }, 2000);
    return () => clearInterval(t);
  }, [driverOk]);

  const value = useMemo(() => {
    const stores = Object.values(st.stores), drivers = Object.values(st.drivers), bookings = Object.values(st.bookings), loans = Object.values(st.loans);
    return {
      st, error, clearError: () => setError(null), stores, drivers, branches: Object.values(st.branches), bookings, loans,
      events: ledgerEvents({ bookings, stores, loans }),
      registerStore, storeWalkIn, storeTakeOut, storeConfirm, givePaper, checkPaper, registerDriver, setOnline, setReturnTo, driverPapers, driverOk,
      book, ops, codeFor, pinFor, askLoan, decideLoan, setDemand, setMinStock, reset,
    };
  }, [st, error, registerStore, storeWalkIn, storeTakeOut, storeConfirm, givePaper, checkPaper, registerDriver, setOnline, setReturnTo, driverPapers, driverOk, book, ops, codeFor, pinFor, askLoan, decideLoan, setDemand, setMinStock, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSupply() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSupply needs <SupplyProvider>');
  return v;
}
