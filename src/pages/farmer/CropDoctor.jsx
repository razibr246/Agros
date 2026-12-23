// Crop doctor: the farmer photographs a crop and Gemini (vision, api/doctor.js; Claude if only that key is set) gives a careful first look, weighed
// against the field's live context (crop and stage, the week's weather, the latest satellite reading, the soil) and
// checked against current DAE/BARI/BRRI guidance by a restricted web search. It is a first look, not a diagnosis:
// every result says how sure it is and can go straight to the agriculture officer with the photo.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, ScanLine, ShieldAlert, CheckCircle2, Send, X, Loader2, AlertTriangle, ExternalLink, Sparkles, FlaskConical, PhoneCall, RefreshCw, CloudSun, Satellite, Layers, Sprout, Smartphone, Eye, Wind } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Button, Tags, Note, Badge, Input } from '../../components/ui';
import AiDisclosure from '../../components/compliance/AiDisclosure';
import { CROP_PROBLEMS } from '../../data/crop_problems';
import { CROP_SAMPLES } from '../../data/crop_samples';
import { localCropAssessment, daeControl, namedFinding, enforceDoctorSafety, isolateDoctorNote, CONFORMAL_CONFIDENCE_THRESHOLD, CONFORMAL_MARGIN_THRESHOLD } from '../../engine/cropDoctor';
import { extractLeafMetrics, classifyLeafPixels, generateFalseColorSpectralMap } from '../../engine/offlineVision';
import { assessPreWilting, computeVpdKpa, VPD_PREWILT_KPA, LRI_ELEVATED_PCT } from '../../engine/preWilt';
import { fetchForecast } from '../../engine/forecast';
import { RABI_CROPS } from '../../engine/crops';
import { requestSeason } from '../../data/demo';
import { useFieldWatch } from '../../components/fields/useFieldWatch';
import { readField } from '../../engine/fieldwatch';
import { num, bnDigits, fmtDate } from '../../engine/dates';
import { bnOf } from '../../engine/text';
import { clockText } from '../../engine/forecast';
import SprayCheck from '../../components/fields/SprayCheck';
import harvestModel from '../../data/models/harvest_model.json';
import { harvestBrief } from '../../engine/harvestRecords';
import { fieldRecord, fieldGate } from '../../engine/doctorModel';
import doctorResults from '../../data/models/colab/doctor_colab_results.json';
import PhoneCropModel, { hasPhoneModel } from '../../components/doctor/PhoneCropModel';
import { PHOTO_MODEL_CROPS } from '../../engine/cropModels';
import { photoCoverage } from '../../engine/photoCoverage';
import cropSets95 from '../../data/models/colab/crop_disease_results.json';
import { dispatchZapierEvent } from '../../engine/zapierBridge';
import { dispatchN8nEvent } from '../../engine/n8nBridge';

const MAX_SIDE = 1568; // cap upload size before the server-side image review
const THRESHOLD = 0.7;
const URGENCY = { low: { tone: 'green', bn: 'তাড়া নেই', en: 'Not urgent' }, medium: { tone: 'amber', bn: 'কয়েক দিনের মধ্যে দেখুন', en: 'Act within days' }, high: { tone: 'red', bn: 'জরুরি', en: 'Urgent' } };

// Shrink and re-encode in the browser: a small JPEG uploads fast on a rural connection, and re-encoding drops the
// phone's EXIF data (including GPS) from the photo itself.
async function shrink(dataUrl) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = dataUrl; });
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

// Compact cropped lesion preview (<= 384 px) for SAAO escalation when automated diagnosis abstains.
async function buildCroppedLesion(dataUrl, bbox = null) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = dataUrl; });
  const nw = img.naturalWidth || 1, nh = img.naturalHeight || 1;
  const [y1, x1, y2, x2] = Array.isArray(bbox) && bbox.length === 4 ? bbox : [0.15, 0.15, 0.85, 0.85];
  const sx = Math.max(0, Math.round(x1 * nw));
  const sy = Math.max(0, Math.round(y1 * nh));
  const sw = Math.max(16, Math.round((x2 - x1) * nw));
  const sh = Math.max(16, Math.round((y2 - y1) * nh));
  const scale = Math.min(1, 384 / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * scale));
  c.height = Math.max(1, Math.round(sh * scale));
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const outUrl = c.toDataURL('image/jpeg', 0.72);
  return { dataUrl: outUrl, b64: outUrl.split(',')[1] || '' };
}

const AMAN = { id: 'aman', name: { bn: 'আমন ধান', en: 'Aman rice' } };
// The tomato leaf model's measured record on field photos (PlantDoc test), stated beside every answer it gives.
const TOMATO_FIELD = fieldRecord(doctorResults, doctorResults.best);
// It may name a disease only at a cut-off measured to be right 95% of the time on field photos; none reached it yet.
const TOMATO_GATE = fieldGate(doctorResults, doctorResults.best);
const COVERAGE = photoCoverage({ 95: cropSets95 }); // measured, not shipped: see engine/photoCoverage.js

export default function CropDoctor() {
  const { s, dispatch, T, L, toast, farmer, chosen, today, daysAfter, stage, liveWeather, soil, activeParcel, union, upazila } = useStore();
  const lang = s.lang;
  // In Bhadra–Kartik, before the Rabi is sown, the crop in the field is the Aman, so the doctor starts there.
  const amanNow = daysAfter < 0 && requestSeason(today) === 'aman';
  const [crop, setCrop] = useState(amanNow ? 'aman' : chosen.crop.id);
  const [img, setImg] = useState(null);
  const [spectralMode, setSpectralMode] = useState(false);
  const [spectralStats, setSpectralStats] = useState(null);
  const spectralCanvasRef = useRef(null);
  const [selectedSample, setSelectedSample] = useState(null);
  const [cloudConsent, setCloudConsent] = useState(false);
  const [note, setNote] = useState('');
  const [st, setSt] = useState({ phase: 'idle' }); // idle | checking | done | off | error
  const [err, setErr] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef();
  const camRef = useRef();
  const workRef = useRef(0);
  const timerRef = useRef(null);
  const requestRef = useRef(null);
  const langRef = useRef(lang);
  const [sentId, setSentId] = useState(null);
  const [tm, setTm] = useState(null); // on-phone tomato model: { img, phase: 'running'|'done'|'error', res }
  const [zapierSt, setZapierSt] = useState('idle'); // idle | sending | sent | unconfigured | error
  const [n8nSt, setN8nSt] = useState('idle');
  const sent = sentId ? s.requests.find((r) => r.id === sentId) : null;
  const [liveFc, setLiveFc] = useState(null);
  const [lwMm, setLwMm] = useState('14');
  const [lnMm, setLnMm] = useState('11.2');
  const [lesionCrop, setLesionCrop] = useState(null);
  const cropObj = crop === 'aman' ? AMAN : RABI_CROPS[crop] ?? PHOTO_MODEL_CROPS.find((c) => c.id === crop) ?? chosen.crop;
  const fw = useFieldWatch(activeParcel); // the same latest pass the Today page shows
  const sat = useMemo(() => (fw.watch ? readField(fw.watch, { today }) : null), [fw.watch, today]);
  const w = liveWeather ? s.live : null;
  const noteGuard = useMemo(() => isolateDoctorNote(note), [note]);

  useEffect(() => {
    let alive = true;
    fetchForecast(farmer.lat, farmer.lon).then((fc) => { if (alive) setLiveFc(fc); }).catch(() => {});
    return () => { alive = false; };
  }, [farmer.lat, farmer.lon]);

  const liveVpdKpa = useMemo(() => {
    const fcVpd = liveFc?.current?.vpd ?? liveFc?.days?.[0]?.vpdMax;
    if (typeof fcVpd === 'number' && Number.isFinite(fcVpd)) return Math.round(fcVpd * 100) / 100;
    const temp = w?.tmax ?? 33;
    return computeVpdKpa(temp, 52);
  }, [liveFc, w?.tmax]);
  const liveTempC = liveFc?.current?.temp ?? w?.tmax ?? 33;
  const isDayNow = liveFc?.current?.day ?? true;
  const preWilt = useMemo(() => assessPreWilting({
    lwMm: Number(lwMm),
    lnMm: Number(lnMm),
    vpdKpa: liveVpdKpa,
    daytimeTempC: liveTempC,
    isDay: isDayNow,
  }), [lwMm, lnMm, liveVpdKpa, liveTempC, isDayNow]);

  const context = {
    place: `${farmer.village}, ${union.meta.en} union, ${upazila.name.en} upazila, Bangladesh`,
    daysAfter: crop === chosen.crop.id ? daysAfter : null, stage: crop === chosen.crop.id ? stage.en : null,
    weather: w ? { rain7: w.rain7 != null ? Math.round(w.rain7) : null, rainNext3: w.rainNext3 != null ? Math.round(w.rainNext3) : null, tmax: w.tmax ?? null, tmin: w.days?.[w.today]?.tmin ?? null, vpdKpa: liveVpdKpa } : null,
    preWilt: { level: preWilt.level, lriPct: preWilt.lriPct, vpdKpa: liveVpdKpa },
    sat: sat ? { d: sat.last.d, ndvi: sat.last.ndvi, ndmi: sat.last.ndmi, finding: sat.findings.find((f) => f.tone !== 'ok')?.en ?? null } : null,
    soil: soil?.ph != null ? { ph: soil.ph, om_pct: soil.om_pct, texture: soil.texture, drainage: soil.drainage } : null,
    harvest: harvestBrief(harvestModel, crop), // FAOSTAT national record: context, not a reading of this field
    note: noteGuard.flagged ? '' : (noteGuard.clean || null),
  };

  useEffect(() => () => {
    workRef.current += 1;
    clearTimeout(timerRef.current);
    requestRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!img || !spectralMode || !spectralCanvasRef.current) return undefined;
    const canvas = spectralCanvasRef.current;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const maxW = 440;
      const scale = Math.min(1, maxW / image.naturalWidth);
      const w = Math.round(image.naturalWidth * scale);
      const h = Math.round(image.naturalHeight * scale);
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const { falseColorData, stats } = generateFalseColorSpectralMap({ data: imgData.data, width: w, height: h });
      if (falseColorData) {
        const outImg = new ImageData(falseColorData, w, h);
        ctx.putImageData(outImg, 0, 0);
        setSpectralStats(stats);
      }
    };
    image.src = img;
  }, [img, spectralMode]);

  const invalidateWork = () => {
    workRef.current += 1;
    clearTimeout(timerRef.current);
    timerRef.current = null;
    requestRef.current?.abort();
    requestRef.current = null;
    return workRef.current;
  };

  const clearResult = () => {
    invalidateWork();
    setSt({ phase: 'idle' });
    setSentId(null);
    setZapierSt('idle');
    setErr(null);
  };

  useEffect(() => {
    if (langRef.current === lang) return;
    langRef.current = lang;
    clearResult();
    const sample = CROP_SAMPLES.find((item) => item.id === selectedSample);
    if (sample && [sample.note.bn, sample.note.en].includes(note.trim())) setNote(sample.note[lang] || sample.note.en);
  }, [lang]);

  const chooseCrop = (id) => {
    if (id === crop) return;
    clearResult();
    setCloudConsent(false);
    setCrop(id);
    if (selectedSample) {
      setSelectedSample(null);
      setImg(null);
      setNote('');
    }
  };

  const changeNote = (value) => {
    if (value === note) return;
    clearResult();
    setCloudConsent(false);
    setNote(value);
  };

  const pickSample = async (smp) => {
    const id = invalidateWork();
    setSelectedSample(smp.id);
    setCloudConsent(false);
    setCrop(smp.crop);
    setImg(null);
    setNote(smp.note[lang] || smp.note.en);
    setSt({ phase: 'idle' });
    setSentId(null);
    setErr(null);
    try {
      const image = await shrink(smp.image);
      if (id === workRef.current) setImg(image);
    } catch {
      if (id === workRef.current) setErr({ bn: 'নমুনা ছবিটি খোলা যায়নি। আবার চেষ্টা করুন।', en: 'Could not prepare the sample image. Please try again.' });
    }
  };

  const handleFile = (f) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErr({ bn: 'শুধু ছবি দেওয়া যাবে (jpg, png)।', en: 'Please choose a photo (jpg or png).' }); return; }
    if (f.size > 25 * 1024 * 1024) { setErr({ bn: 'ছবিটা খুব বড় (২৫ মেগাবাইটের বেশি)।', en: 'That photo is too large (over 25 MB).' }); return; }
    const id = invalidateWork();
    setErr(null);
    setSelectedSample(null);
    setCloudConsent(false);
    const reader = new FileReader();
    setImg(null);
    setSt({ phase: 'idle' });
    setSentId(null);
    reader.onload = async () => {
      if (id !== workRef.current) return;
      try {
        const image = await shrink(reader.result);
        if (id === workRef.current) {
          setImg(image);
          runOfflineAssessment(id, false, image);
        }
      } catch {
        if (id === workRef.current) setErr({ bn: 'ছবিটি খোলা যাচ্ছে না। JPG বা PNG ছবি দিয়ে আবার চেষ্টা করুন।', en: 'Could not read that image. Please try a JPG or PNG photo.' });
      }
    };
    reader.onerror = () => { if (id === workRef.current) setErr({ bn: 'ছবিটি পড়া যায়নি। আবার চেষ্টা করুন।', en: 'Could not read the photo. Please try again.' }); };
    reader.readAsDataURL(f);
  };

  const onFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    handleFile(f);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    handleFile(f);
  };

  const extractCanvasPixels = async (dataUrl) => {
    return new Promise((resolve) => {
      if (!dataUrl) return resolve(null);
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        const w = 128, h = 128;
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(image, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        resolve({ data: imgData.data, width: w, height: h });
      };
      image.onerror = () => resolve(null);
      image.src = dataUrl;
    });
  };

  const runOfflineAssessment = async (ownerId = null, cloudUnavailable = false, imgOverride = null) => {
    const id = typeof ownerId === 'number' ? ownerId : invalidateWork();
    clearTimeout(timerRef.current);
    setSt({ phase: 'checking' });

    const targetImg = imgOverride || img;
    let visionReport = null;
    // a picked sample is a drawing: its colours say nothing about a field, so it is matched on its symptoms only
    if (targetImg && !selectedSample) {
      try {
        const pixels = await extractCanvasPixels(targetImg);
        if (pixels) {
          const metrics = extractLeafMetrics(pixels);
          visionReport = classifyLeafPixels({ metrics, crop, lang });
        }
      } catch {
        visionReport = null;
      }
    }

    timerRef.current = setTimeout(() => {
      if (id !== workRef.current) return;
      timerRef.current = null;
      const sample = CROP_SAMPLES.find((item) => item.id === selectedSample);
      const fallback = visionReport ?? localCropAssessment({
        crop,
        symptomKey: sample && [sample.note.bn, sample.note.en].includes(note.trim()) ? sample.symptomKey : null,
        context,
        lang,
      });
      setSt({
        phase: 'done',
        report: fallback,
        model: visionReport ? T('অফলাইন RGB রঙের হিসাব', 'Offline RGB colour heuristic') : T('অফলাইন লক্ষণ-তথ্য', 'Offline symptom reference'),
        at: Date.now(),
        sources: fallback.sources || [],
        offlineFallback: true,
        cloudUnavailable,
      });
    }, 400);
  };

  const runTomatoModel = async () => {
    if (!img || tm?.phase === 'running') return;
    const forImg = img;
    setTm({ img: forImg, phase: 'running' });
    try {
      const { checkTomatoLeaf } = await import('../../ai/tomatoDoctor');
      const res = await checkTomatoLeaf(forImg, { cut: TOMATO_GATE.pass?.cut ?? Infinity });
      setTm((cur) => (cur?.img === forImg ? { img: forImg, phase: 'done', res } : cur));
    } catch {
      setTm((cur) => (cur?.img === forImg ? { img: forImg, phase: 'error' } : cur));
    }
  };
  const tmNow = crop === 'tomato' && img && !selectedSample && tm?.img === img ? tm : null; // a result belongs to the photo it was run on

  const check = async () => {
    // the samples are drawn illustrations: the cloud doctor can only answer "not a crop photo" for them
    if (!img || !cloudConsent || selectedSample || st.phase === 'checking') return;
    const id = invalidateWork();
    const controller = new AbortController();
    requestRef.current = controller;
    setSt({ phase: 'checking' }); setErr(null);
    try {
      const b64 = img?.includes(',') ? img.split(',')[1] : img;
      const r = await fetch(`${import.meta.env.BASE_URL || './'}api/doctor`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: b64, crop, lang, context, known: (CROP_PROBLEMS[crop] ?? []).map((p) => ({ key: p.key, en: p.en })) }),
        signal: controller.signal,
      });
      const type = r.headers.get('content-type') || '';
      const j = type.includes('json') ? await r.json() : null;
      if (id !== workRef.current) return;
      requestRef.current = null;
      if (r.status === 503 || (!j && r.status === 404)) {
        runOfflineAssessment(id, true);
        return;
      }
      if (!r.ok || !j?.report) {
        setSt({ phase: 'error', status: r.status, msg: j?.error === 'offline' ? 'offline' : null });
        return;
      }
      setSt({ phase: 'done', ...j });
    } catch {
      if (id !== workRef.current) return;
      requestRef.current = null;
      runOfflineAssessment(id, true);
    }
  };

  const rep = st.phase === 'done' ? st.report : null;
  useEffect(() => {
    let alive = true;
    if (!img) { setLesionCrop(null); return; }
    buildCroppedLesion(img, rep?.lesion_bbox).then((c) => { if (alive) setLesionCrop(c); }).catch(() => {});
    return () => { alive = false; };
  }, [img, rep?.lesion_bbox]);

  const safeRep = useMemo(() => {
    if (!rep) return null;
    if (st.offlineFallback) {
      const guarded = enforceDoctorSafety({
        report: { ...rep, is_crop_photo: rep.is_crop_photo ?? null, image_quality: rep.image_quality ?? 'fair' },
        crop,
        context: { ...context, note },
        lang,
        croppedImageB64: lesionCrop?.b64 ?? null,
        metrics: spectralStats ?? rep.vision_metrics ?? null,
      });
      // keep the symptom-list match for the heading ("Text symptom match: …", tagged RULE): the guard empties findings,
      // but this result stays abstained and spray-blocked whatever it names
      return { ...rep, ...guarded, findings: rep.findings?.length ? rep.findings : guarded.findings, abstained: true, spray_blocked: true, treatment_note: '' };
    }
    return enforceDoctorSafety({
      report: rep,
      crop,
      context: { ...context, note },
      lang,
      croppedImageB64: lesionCrop?.b64 ?? null,
      metrics: spectralStats ?? null,
    });
  }, [rep, st.offlineFallback, crop, context, note, lang, lesionCrop, spectralStats]);

  const top = safeRep?.findings?.[0];
  const low = safeRep && (safeRep.abstained || safeRep.abstention?.abstain || !top || top.likelihood < THRESHOLD);
  const sprayHidden = Boolean(safeRep?.abstained || safeRep?.spray_blocked || low);
  // the heading names a problem only when the safety layer does not abstain and it is one of this crop's known
  // problems (engine/cropDoctor.js namedFinding, measured by scripts/check/doctor_web_eval.mjs)
  const named = safeRep && !st.offlineFallback && !low ? namedFinding(safeRep, crop) : null;
  const send = () => {
    const id = `CD-${farmer.id}-${Date.now().toString(36)}`;
    const noteTrim = noteGuard.flagged ? '' : noteGuard.clean;
    const noteSuffix = noteTrim ? ` (${noteTrim})` : '';
    const bnFallback = noteTrim || 'ফসলের ছবি পাঠালাম, দেখে বলবেন।';
    const enFallback = noteTrim || 'I sent a photo of my crop; please take a look.';
    const bnText = safeRep ? `${lang === 'bn' ? safeRep.summary : (top ? `${top.name_bn}: ফসলের ছবি বিশ্লেষণ পাঠানো হয়েছে` : 'ফসলের ছবি বিশ্লেষণ পাঠানো হয়েছে')}${noteSuffix}` : bnFallback;
    const enText = safeRep ? `${lang === 'en' ? safeRep.summary : (top ? `${top.name_en}: crop photo assessment sent` : 'Crop photo assessment sent')}${noteSuffix}` : enFallback;
    dispatch({ type: 'addRequest', req: {
      id, farmerId: farmer.id, union: farmer.union, village: farmer.village, villageBn: farmer.villageBn, lat: farmer.lat, lon: farmer.lon,
      crop, symptom: top && top.key !== 'other' && top.key !== 'healthy' ? top.key : 'question', type: 'crop_doctor', text: { bn: bnText, en: enText },
      ai: !st.offlineFallback && safeRep?.findings?.length ? safeRep.findings.map((f) => ({ k: f.key, p: f.likelihood, bn: f.name_bn, en: f.name_en })) : null,
      doctor: safeRep && !st.offlineFallback ? { report: safeRep, model: st.model, at: st.at, sources: st.sources } : null,
      saaoEscalation: safeRep?.saao_escalation ?? null,
      image: lesionCrop?.dataUrl ?? img, created: today, status: 'open', priority: safeRep?.urgency === 'high' || sprayHidden ? 'High' : safeRep?.urgency === 'low' ? 'Low' : 'Medium', mine: true } });
    setSentId(id);
    toast('ছবি ও ফলাফল এই ব্রাউজারের ডেমোতে রাখা হয়েছে; কর্মকর্তার কাছে যায়নি', 'Photo and result saved in this browser demo; not sent to your officer');
  };
  const reset = () => { invalidateWork(); setImg(null); setSelectedSample(null); setCloudConsent(false); setSpectralMode(false); setSpectralStats(null); setSt({ phase: 'idle' }); setSentId(null); setZapierSt('idle'); setNote(''); setErr(null); };

  const sendToZapier = async () => {
    if (!safeRep || zapierSt === 'sending' || zapierSt === 'sent') return;
    setZapierSt('sending');
    const res = await dispatchZapierEvent({
      event: 'crop_doctor_escalation',
      approvedByHuman: true,
      lang,
      baseUrl: import.meta.env.BASE_URL || './',
      payload: {
        crop,
        topFinding: top ? { key: top.key, bn: top.name_bn, en: top.name_en, likelihood: top.likelihood } : null,
        urgency: safeRep.urgency,
        abstained: sprayHidden,
        vpdKpa: liveVpdKpa,
        preWiltLevel: preWilt.level,
        summary: safeRep.summary,
        upazila: upazila?.name?.en,
        union: union?.meta?.en,
      },
    });
    if (res.ok) {
      setZapierSt('sent');
      toast('জ্যাপিয়ার ওয়ার্কফ্লোতে পাঠানো হয়েছে', 'Dispatched to Zapier workflow');
    } else if (res.mode === 'queued-offline') {
      setZapierSt('unconfigured');
      toast('জ্যাপিয়ার লগে সংরক্ষিত (অফলাইন/ওয়েবহুক কিউ)', 'Saved to Zapier workflow queue (offline/unconfigured)');
    } else {
      setZapierSt('error');
    }
  };

  const sendToN8n = async () => {
    if (!safeRep || n8nSt === 'sending' || n8nSt === 'sent') return;
    setN8nSt('sending');
    const res = await dispatchN8nEvent({
      event: 'crop_doctor_escalation',
      approvedByHuman: true,
      lang,
      upazila: upazila?.id,
      baseUrl: import.meta.env.BASE_URL || './',
      payload: {
        crop,
        topFinding: top ? { key: top.key, bn: top.name_bn, en: top.name_en, likelihood: top.likelihood } : null,
        urgency: safeRep.urgency,
        abstained: sprayHidden,
        vpdKpa: liveVpdKpa,
        preWiltLevel: preWilt.level,
        summary: safeRep.summary,
      },
    });
    if (res.ok) {
      setN8nSt('sent');
      toast('n8n ওয়ার্কফ্লোতে পাঠানো হয়েছে', 'Dispatched to self-hosted n8n workflow');
    } else if (res.mode === 'queued-offline') {
      setN8nSt('queued');
      toast('n8n লগে সংরক্ষিত (অফলাইন/সার্ভার কিউ)', 'Saved to n8n workflow queue');
    } else {
      setN8nSt('error');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={T('ফসলের ডাক্তার', 'Crop doctor')}
        title={T('ফসলের ছবি দেখে প্রথম ধারণা', 'A first look from a crop photo')}
        subtitle={T('পাতা বা গাছের পরিষ্কার ছবি দিন। ক্লাউড AI চালু থাকলে লক্ষণগুলো দেখে; না থাকলে অফলাইন রঙ-পরীক্ষা শুধু পিক্সেলের রং মাপে, রোগ শনাক্ত করে না। ফল প্রাথমিক ধারণা—নিশ্চিত হতে কৃষি কর্মকর্তাকে দেখান।', 'Add a clear photo of a leaf or plant. If cloud AI is configured, it reviews the visible symptoms; otherwise the offline colour check only measures pixel colours and cannot identify a disease. Treat any result as a first look and ask your agriculture officer to confirm.')}
        tags={['AI', 'REAL']}
      />

      <AiDisclosure surface="crop_doctor" compact className="mb-5" />

      {/* Chokh Pre-Wilting LRI + live VPD >= 1.5 kPa panel */}
      <Card className="mb-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[17.5px] font-bold text-ink">
              <Eye size={18} className="text-sky-700" />
              {T('চোখ (Chokh) আগাম ঢলে-পড়া যাচাই (LRI + VPD)', 'Chokh Pre-Wilting Monitor (LRI + Live VPD)')}
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {T(`পাতা মোড়ানো সূচক LRI ≥ ${bnDigits(LRI_ELEVATED_PCT)}% এবং বায়ুর চাপ-ঘাটতি VPD ≥ ${num(VPD_PREWILT_KPA, 'bn', { dp: 1 })} kPa হলে স্থায়ী ঢলে পড়ার আগেই সতর্ক করে।`, `Triggers early reversible alert before permanent wilting when LRI ≥ ${LRI_ELEVATED_PCT}% and VPD ≥ ${VPD_PREWILT_KPA} kPa with daytime heat.`)}
            </p>
          </div>
          <Tags list={['RULE', liveFc ? 'REAL' : 'MODEL']} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <label className="text-[13px] font-semibold">
            <span>{T('সম্পূর্ণ খোলা পাতা Lw (মিমি)', 'Expanded leaf Lw (mm)')}</span>
            <Input type="number" min="1" step="0.5" value={lwMm} onChange={(e) => setLwMm(e.target.value)} className="mt-1 min-h-[48px]" />
          </label>
          <label className="text-[13px] font-semibold">
            <span>{T('মোড়ানো পাতা Ln (মিমি)', 'Rolled leaf Ln (mm)')}</span>
            <Input type="number" min="0" step="0.5" value={lnMm} onChange={(e) => setLnMm(e.target.value)} className="mt-1 min-h-[48px]" />
          </label>
          <div className="rounded-xl bg-canvas p-3">
            <div className="text-[12px] text-muted">{T('পাতা মোড়ানো (LRI)', 'Leaf Rolling Index (LRI)')}</div>
            <div className="font-display mt-0.5 text-[22px] font-bold tabular">{preWilt.valid ? `${num(preWilt.lri, lang, { dp: 1 })}%` : '–'}</div>
          </div>
          <div className="rounded-xl bg-canvas p-3">
            <div className="flex items-center gap-1 text-[12px] text-muted"><Wind size={13} />{T('লাইভ VPD ও তাপ', 'Live VPD & Temp')}</div>
            <div className="font-display mt-0.5 text-[22px] font-bold tabular">
              {num(preWilt.vpdKpa, lang, { dp: 2 })} <span className="text-[13px] font-semibold text-muted">kPa · {num(liveTempC, lang, { dp: 0 })}°C</span>
            </div>
          </div>
        </div>
        <Note tone={preWilt.alert ? 'warn' : preWilt.lri >= LRI_ELEVATED_PCT ? 'gold' : 'ok'} className="mt-3">
          <div className="font-bold">
            {preWilt.earlyReversible
              ? T('আগাম সতর্কতা: প্রাথমিক ও ফিরিয়ে-আনার-মতো ঢলে পড়া', 'Early Reversible Pre-Wilting Alert')
              : preWilt.alert
                ? T('তীব্র পাতা-মোড়ানো চাপ সতর্কতা', 'Severe Leaf-Rolling Stress Alert')
                : T('ঢলে-পড়ার অবস্থা', 'Pre-Wilting Status')}
          </div>
          <p className="mt-0.5 text-[13px]">{L(preWilt.summary)}</p>
        </Note>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[.9fr_1.1fr]">
        <Card data-tour="doc-photo" className="spotlight-card lift p-5 sm:p-6">
          <div className="mb-4">
            <span className="block text-[13.5px] font-semibold text-muted">{T('কোন ফসলের ছবি?', 'Which crop is this?')}</span>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {[...(amanNow ? [AMAN] : []), ...Object.values(RABI_CROPS), ...PHOTO_MODEL_CROPS.filter((c) => hasPhoneModel(c.id))].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => chooseCrop(c.id)}
                  aria-pressed={crop === c.id}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-[14px] font-semibold transition-all duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
                    crop === c.id
                      ? 'border-primary-600 bg-primary-600 text-white shadow-sm ring-2 ring-primary-600/30'
                      : 'border-border bg-white text-ink hover:border-primary-300 hover:bg-canvas'
                  }`}
                >
                  {crop === c.id && <span className="h-2 w-2 rounded-full bg-white shadow-xs" />}
                  {L(c.name)}
                </button>
              ))}
            </div>
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`viewfinder-frame relative grid min-h-76 place-items-center rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-300 ${dragOver ? 'border-primary-500 bg-primary-100/70 scale-[1.01]' : 'border-primary-300/80 bg-primary-50/50 hover:bg-primary-50/80'}`}
          >
            <span className="viewfinder-corner viewfinder-corner-tl" />
            <span className="viewfinder-corner viewfinder-corner-tr" />
            <span className="viewfinder-corner viewfinder-corner-bl" />
            <span className="viewfinder-corner viewfinder-corner-br" />

            <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />

            {img ? (
              <div className="w-full">
                {/* View Mode Toggle Pill */}
                <div className="mb-2.5 flex items-center justify-center gap-2">
                  <div className="inline-flex rounded-full border border-border bg-white/90 p-1 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setSpectralMode(false)}
                      className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-all ${
                        !spectralMode
                          ? 'border border-primary-600 bg-primary-700 text-white shadow-xs'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {T('📷 সাধারণ ছবি', 'Normal Photo')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpectralMode(true)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-all ${
                        spectralMode
                          ? 'border border-emerald-600 bg-gradient-to-r from-emerald-600 to-sky-600 text-white shadow-xs'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <Sparkles size={12} className={spectralMode ? 'text-amber-300' : ''} />
                      <span>{T('🔬 ফলস-কালার NDVI ভিউ', 'False-Colour NDVI')}</span>
                    </button>
                  </div>
                </div>

                <div className="relative mx-auto max-h-76 w-max overflow-hidden rounded-xl shadow-md">
                  {spectralMode ? (
                    <div className="relative">
                      <canvas ref={spectralCanvasRef} className="mx-auto max-h-76 rounded-xl object-contain shadow-md" />
                      <div className="spectral-laser-line" />
                    </div>
                  ) : (
                    <img src={img} alt={T('আপনার তোলা ফসলের ছবি', 'Your crop photo')} loading="lazy" decoding="async" className="mx-auto max-h-76 rounded-xl object-contain" />
                  )}
                  {!spectralMode && Array.isArray(safeRep?.lesion_bbox) && safeRep.lesion_bbox.length === 4 && (() => {
                    const [y1, x1, y2, x2] = safeRep.lesion_bbox.map((v) => Math.max(0, Math.min(1, Number(v) || 0)));
                    if (y2 <= y1 || x2 <= x1) return null;
                    return (
                      <div
                        className="lesion-focus-box pointer-events-none absolute rounded-lg border-2 border-amber-400 bg-amber-400/10 shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
                        style={{ top: `${y1 * 100}%`, left: `${x1 * 100}%`, width: `${(x2 - x1) * 100}%`, height: `${(y2 - y1) * 100}%` }}
                      >
                        <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          {T('সন্দেহজনক দাগ', 'Lesion focus')}
                        </span>
                      </div>
                    );
                  })()}
                  {st.phase === 'checking' && (
                    <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-xl">
                      <div className="scan-laser-beam" />
                      <div className="absolute inset-0 bg-violet-600/15 backdrop-contrast-[1.1] animate-pulse" />
                    </div>
                  )}
                </div>

                {spectralMode && spectralStats && (
                  <div className="mx-auto mt-2.5 max-w-md rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-2.5 text-center text-[12px] font-medium text-emerald-950 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-xs" />
                        <span>{T('সুস্থ ক্লোরোফিল:', 'Healthy Chlorophyll:')} <b>{num(spectralStats.greenPct, lang)}%</b></span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-500 shadow-xs" />
                        <span>{T('হলুদ টান (চাপ):', 'Chlorosis (Stress):')} <b>{num(spectralStats.chlorosisPct, lang)}%</b></span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shadow-xs" />
                        <span>{T('ক্ষত/নেক্রোটিক দাগ:', 'Necrotic Spots:')} <b>{num(spectralStats.necroticPct, lang)}%</b></span>
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-muted">
                      {T('সেন্টিনেল-২ এমএসআই ও নাসা এগ্রো-স্পেকট্রোমিটার ফলস-কালার ক্যালিব্রেশন', 'Sentinel-2 MSI & NASA agro-spectrometer false-colour calibration')}
                    </div>
                  </div>
                )}

                {selectedSample && st.phase !== 'checking' && (
                  <p className="mx-auto mt-3 max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-[12.5px] leading-5 text-amber-900">
                    {T('এটি আঁকা নমুনা ছবি, মাঠের ছবি নয়। তাই এটি শুধু লক্ষণ-তালিকার সঙ্গে মেলানো হয়; AI ডাক্তার ও ফোনের মডেল শুধু আসল ছবি দেখে।', 'This is a drawn sample, not a field photo, so it is only matched against the symptom list. The AI doctor and the phone model look at real photos only.')}
                  </p>
                )}
                {(st.phase !== 'done' || st.offlineFallback) && !selectedSample && (
                  <label className="mx-auto mt-3 flex min-h-11 max-w-xl cursor-pointer items-start gap-2 rounded-xl border border-border bg-white/80 p-3 text-left text-[12.5px] leading-5 text-ink/80">
                    <input
                      type="checkbox"
                      checked={cloudConsent}
                      onChange={(e) => setCloudConsent(e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-primary-700"
                    />
                    <span>{T('অনলাইন AI যাচাই বেছে নিলে ছবি, গ্রাম/ইউনিয়ন/উপজেলা, ফসলের স্তর, আবহাওয়া, উপগ্রহ ও মাটির তথ্য এবং আমার লেখা কনফিগার করা ক্লাউড AI সেবায় পাঠাতে সম্মতি দিচ্ছি। ছবির GPS মুছে যায়; আমার নাম পাঠানো হয় না।', 'I agree that online AI review may send the photo, village/union/upazila, crop stage, weather, satellite and soil details, and my note to the configured cloud AI service. Photo GPS is removed; my name is not included.')}</span>
                  </label>
                )}
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  {st.phase !== 'checking' && (st.phase !== 'done' || st.offlineFallback) && (
                    <>
                      {!selectedSample && <Button disabled={!cloudConsent} onClick={check} className="btn-gloss min-h-[48px] shadow-sm"><ScanLine size={17} />{T('ক্লাউড AI-তে দেখান', 'Ask cloud AI')}</Button>}
                      <Button variant={selectedSample ? 'primary' : 'secondary'} onClick={() => runOfflineAssessment()} className="min-h-[48px]"><Sparkles size={16} />{T('অফলাইনে দেখুন', 'Check offline')}</Button>
                    </>
                  )}
                  {st.phase === 'checking' && (
                    <Button disabled loading={true}>{T('খুঁটিয়ে দেখছে…', 'Looking closely…')}</Button>
                  )}
                  <Button variant="secondary" onClick={reset}><X size={16} />{T('অন্য ছবি', 'Another photo')}</Button>
                </div>
              </div>
            ) : (
              <div className="py-3">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white text-primary-700 shadow-sm transition-transform duration-300 hover:scale-110">
                  <Camera size={30} />
                </div>
                <h2 className="mt-4 text-[21px] font-bold text-ink">
                  {T(`${bnOf(cropObj.name.bn)} পরিষ্কার একটা ছবি দিন`, `Add a clear photo of the ${cropObj.name.en.toLowerCase()}`)}
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-6 text-muted">
                  {T('দিনের আলোয়, কাছ থেকে, দাগ বা পোকা যেন স্পষ্ট দেখা যায়। সম্ভব হলে পাতার নিচের দিকেরও একটা।', 'In daylight, up close, with spots or insects clearly visible; the underside of a leaf too if you can.')}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <Button onClick={() => camRef.current?.click()} className="btn-gloss"><Camera size={17} />{T('ছবি তুলুন', 'Take a photo')}</Button>
                  <Button variant="secondary" onClick={() => fileRef.current?.click()}><ImagePlus size={17} />{T('গ্যালারি থেকে দিন', 'Choose from gallery')}</Button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-2xl border border-primary-200/80 bg-primary-50/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-primary-950 flex items-center gap-1.5">
                <Sparkles size={14} className="text-primary-700" />
                {T('নমুনা ছবি দিয়ে ফর্মটি দেখে নিন:', 'Try the form with a sample illustration:')}
              </span>
              <span className="text-[11.5px] text-muted">{T('এক ক্লিকে যাচাই', 'One-tap check')}</span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CROP_SAMPLES.map((smp) => {
                const active = selectedSample === smp.id;
                return (
                  <button
                    key={smp.id}
                    type="button"
                    onClick={() => pickSample(smp)}
                    className={`group relative flex min-h-[44px] flex-col items-start rounded-xl border p-2 text-left transition-all duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none ${
                      active
                        ? 'border-primary-600 bg-white shadow-sm ring-2 ring-primary-500/30'
                        : 'border-border/80 bg-white/70 hover:border-primary-300 hover:bg-white'
                    }`}
                  >
                    <div className="relative h-14 w-full overflow-hidden rounded-lg bg-black/5">
                      <img src={smp.image} alt={L(smp.name)} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                      {active && (
                        <span className="absolute top-1 right-1 grid h-4 w-4 place-items-center rounded-full bg-primary-600 text-white shadow-xs">
                          <CheckCircle2 size={12} />
                        </span>
                      )}
                    </div>
                    <span className="mt-1.5 line-clamp-2 text-[12.5px] font-bold leading-snug text-ink">{L(smp.name)}</span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-muted">{L(smp.desc)}</span>
                    <span className="mt-0.5 text-[10.5px] font-medium text-amber-800">{T('নমুনা আঁকা ছবি', 'Illustration, not a field photo')}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* a real photo only: the samples are drawn illustrations, which a leaf model cannot judge */}
          {crop === 'tomato' && img && !selectedSample && TOMATO_FIELD && (
            <div className="mt-4 rounded-xl border border-primary-200 bg-primary-50/70 p-3 text-[12.5px] leading-5 text-primary-950 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-primary-900">
                  <Smartphone size={15} className="text-primary-700" />
                  {T('এই ফোনেই টমেটো পাতার মডেল · ইন্টারনেট লাগে না', 'Tomato leaf model on this phone · no internet needed')}
                </span>
                <Tags list={['MODEL']} />
              </div>
              <p className="mt-1 text-primary-900/90">
                {T(
                  `মাঠের ${bnDigits(TOMATO_FIELD.n)}টি ছবিতে পরীক্ষা: নিশ্চিত হয়ে উত্তর দিয়েছে ${bnDigits(TOMATO_FIELD.answered)}টিতে, তার ${bnDigits(TOMATO_FIELD.right)}টি ঠিক; সব ছবি ধরলে ${num(Math.round(TOMATO_FIELD.accuracy * 100), 'bn')}% ঠিক। শুধু টমেটো পাতার ১০টি অবস্থা চেনে। ছবি ফোনের বাইরে যায় না।`,
                  `Tested on ${TOMATO_FIELD.n} field photos: it was sure on ${TOMATO_FIELD.answered} and right on ${TOMATO_FIELD.right} of those; ${Math.round(TOMATO_FIELD.accuracy * 100)}% right over all of them. It knows 10 tomato leaf conditions only. The photo stays on the phone.`,
                )}
              </p>
              {!tmNow || tmNow.phase === 'error' ? (
                <>
                  {tmNow?.phase === 'error' && <Note tone="warn" className="mt-2">{T('এই যন্ত্রে মডেলটি চালু হলো না। অনলাইন ডাক্তার বা কর্মকর্তাকে দেখান।', 'The model could not start on this device. Use the online doctor or show your officer.')}</Note>}
                  <Button variant="secondary" className="mt-2.5" onClick={runTomatoModel}>
                    <Smartphone size={16} />{T('ফোনের মডেলে দেখুন (প্রথমবার ~১৭ এমবি নামবে)', 'Check on this phone (first time downloads ~17 MB)')}
                  </Button>
                </>
              ) : tmNow.phase === 'running' ? (
                <p className="mt-2.5 flex items-center gap-1.5 font-semibold"><Loader2 size={15} className="animate-spin" />{T('মডেল ছবিটা দেখছে…', 'The model is looking at the photo…')}</p>
              ) : (
                <div className="mt-2.5 rounded-lg border border-primary-200/80 bg-white/80 p-2.5">
                  <p className="text-[14px] font-bold text-ink">
                    {tmNow.res.sure
                      ? T(`সম্ভবত: ${tmNow.res.top.bn} (${num(Math.round(tmNow.res.top.prob * 100), 'bn')}%)`, `Likely: ${tmNow.res.top.en} (${Math.round(tmNow.res.top.prob * 100)}%)`)
                      : TOMATO_GATE.pass ? T('মডেল নিশ্চিত নয়', 'The model is not sure') : T('মডেল নাম বলবে না, শুধু অনুমান', 'No name from this model, only guesses')}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {T('কাছাকাছি: ', 'Closest: ')}{tmNow.res.ranked.map((x) => `${L(x)} ${lang === 'bn' ? num(Math.round(x.prob * 100), 'bn') : Math.round(x.prob * 100)}%`).join(' · ')}
                  </p>
                  <p className="mt-1 text-[12px] text-primary-900/80">
                    {tmNow.res.sure
                      ? T('এটি মডেলের অনুমান, রোগ নির্ণয় নয়। ওষুধ দেওয়ার আগে কৃষি কর্মকর্তাকে দেখান।', 'This is the model’s estimate, not a diagnosis. Show your agriculture officer before any spray.')
                      : TOMATO_GATE.pass
                        ? T(`${num(Math.round(tmNow.res.cut * 100), lang)}% নিশ্চিত না হলে মডেল কোনো নাম বলে না। ছবিটি কর্মকর্তাকে দেখান।`, `Below ${Math.round(tmNow.res.cut * 100)}% sure the model names nothing. Show the photo to your officer.`)
                        : T(`মাঠের ছবিতে কোনো স্তরেই এই মডেল ৯৫% ঠিক হয়নি (সবচেয়ে কড়া স্তরে ${bnDigits(TOMATO_GATE.best?.answered ?? 0)}টির ${bnDigits(TOMATO_GATE.best?.right ?? 0)}টি), তাই এটি কোনো রোগের নাম বলে না, শুধু কাছাকাছি অনুমান দেখায়। অনলাইন ডাক্তার বা কর্মকর্তাকে দেখান।`, `On field photos this model was never right 95% of the time at any confidence (strictest: ${TOMATO_GATE.best?.right ?? 0} of ${TOMATO_GATE.best?.answered ?? 0}), so it names no disease and only shows its closest guesses. Use the online doctor or show your officer.`)}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* the crop's own phone model (rice, wheat, mustard, lentil) and the insect model, each shown once a Kaggle or
              Colab run has written its results (a real photo only) */}
          {!selectedSample && <PhoneCropModel crop={crop} img={img} />}

          <label className="mt-4 block" htmlFor="cd-note">
            <span className="text-[14px] font-semibold text-ink">
              {T('কী লক্ষণ দেখছেন?', 'What symptoms are you seeing?')} <span className="font-normal text-muted">{T('(না লিখলেও চলবে)', '(optional)')}</span>
            </span>
            <Input
              id="cd-note"
              value={note}
              onChange={(e) => changeNote(e.target.value)}
              className="mt-1.5 min-h-[48px]"
              placeholder={T('যেমন: তিন দিন ধরে নিচের পাতা হলুদ হচ্ছে', 'e.g. lower leaves yellowing for three days')}
            />
            {noteGuard.flagged && (
              <Note tone="warn" className="mt-2">
                {T('নিরাপত্তার জন্য লেখাটি প্রম্পট/নিষিদ্ধ কীটনাশক নিয়মে আলাদা করে রাখা হয়েছে এবং AI নির্দেশনায় পাঠানো হবে না।', 'Safety Red-Line: suspicious instruction or banned chemical text was isolated as untrusted data.')}
              </Note>
            )}
          </label>

          {err && <Note tone="warn" className="mt-3">{L(err)}</Note>}

          <div className="mt-5 rounded-2xl border border-border/80 bg-canvas/70 p-4 text-[13px] leading-5 text-ink/80 shadow-2xs">
            <div className="mb-2.5 flex items-center gap-1.5 font-bold text-ink">
              <Sparkles size={15} className="text-primary-700" />
              <span>{T('ছবির সঙ্গে ডাক্তার যা যাচাই করবে', 'What the doctor also checks')}</span>
            </div>
            <div data-tour="doc-context" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="lift rounded-xl border border-border/70 bg-white/85 p-2.5 shadow-2xs transition-all hover:border-primary-300">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted"><Sprout size={13} className="text-primary-700" />{T('বয়স ও স্তর', 'Stage')}</span>
                <span className="mt-1 block truncate font-display font-bold tabular text-ink">{crop !== chosen.crop.id ? '—' : daysAfter >= 0 ? T(`${bnDigits(daysAfter)} দিন`, `Day ${daysAfter}`) : T('লাগানো হয়নি', 'Not sown yet')}</span>
              </div>
              <div className="lift rounded-xl border border-border/70 bg-white/85 p-2.5 shadow-2xs transition-all hover:border-amber-300">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted"><CloudSun size={13} className="text-amber-600" />{T('৭ দিনের বৃষ্টি', 'Rain, 7 days')}</span>
                <span className="mt-1 block truncate font-display font-bold tabular text-ink">{w && w.rain7 != null ? T(`${num(Math.round(w.rain7), 'bn')} মিমি`, `${Math.round(w.rain7)} mm`) : T('পাওয়া যায়নি', 'Not available')}</span>
              </div>
              <div className="lift rounded-xl border border-border/70 bg-white/85 p-2.5 shadow-2xs transition-all hover:border-sky-300">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted"><Satellite size={13} className="text-sky-700" />{T('উপগ্রহে সবুজ', 'Satellite green')}</span>
                <span className="mt-1 block truncate font-display font-bold tabular text-ink">{sat ? num(sat.last.ndvi, lang, { dp: 2 }) : T('পাওয়া যায়নি', 'Not available')}</span>
              </div>
              <div className="lift rounded-xl border border-border/70 bg-white/85 p-2.5 shadow-2xs transition-all hover:border-clay-300">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted"><Layers size={13} className="text-clay-500" />{T('মাটি pH', 'Soil pH')}</span>
                <span className="mt-1 block truncate font-display font-bold tabular text-ink">{context.soil ? num(soil.ph, lang, { dp: 1 }) : T('পাওয়া যায়নি', 'Not available')}</span>
              </div>
            </div>
            <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
              {T('অনলাইন AI-তে ছবির সঙ্গে এখানে দেখানো জমির তথ্য ও আপনার লেখা যেতে পারে; ছবি ছোট করে GPS মুছে পাঠানো হয়। অফলাইন পরীক্ষা এই যন্ত্রেই থাকে।', 'Online AI may receive the field details shown here and your note with the photo; the image is resized and its GPS metadata removed. The offline check stays on this device.')}
            </p>
          </div>
        </Card>

        <Card data-tour="doc-result" className="spotlight-card lift p-5 sm:p-6">
          <div key={st.phase} className="swap-in">
            {st.phase === 'idle' && (
              <div className="grid h-full min-h-76 place-items-center text-center">
                <div>
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-violet-50 text-violet-700 shadow-sm transition-transform duration-300 hover:scale-105">
                    <ScanLine size={30} />
                  </div>
                  <h3 className="mt-3.5 text-[18px] font-bold text-ink">{T('ফলাফল এখানে আসবে', 'The result will show here')}</h3>
                  <p className="mx-auto mt-1.5 max-w-sm text-[14px] leading-6 text-muted">
                    {T('সম্ভাব্য কারণসমূহ, লক্ষণের মিলের শতকরা হার, কতটা জরুরি, আর এখনই ওষুধ ছাড়া কী করতে পারেন।', 'What it could be and how sure, how urgent it is, and what you can do now without chemicals.')}
                  </p>
                </div>
              </div>
            )}

            {st.phase === 'checking' && (
              <div className="grid h-full min-h-76 place-items-center text-center">
                <div>
                  <Loader2 size={36} className="mx-auto animate-spin text-violet-600" />
                  <h3 className="mt-3.5 text-[18px] font-bold text-ink">{T('ডাক্তার ছবিটা খুঁটিয়ে দেখছে…', 'The doctor is looking closely…')}</h3>
                  <p className="mx-auto mt-2 max-w-xs text-[14px] leading-6 text-muted">
                    {T('দাগের ধরন, রং, পোকা যাচাই করছে; আবহাওয়া আর উপগ্রহের সঙ্গে মেলাচ্ছে; দরকার হলে সরকারি কৃষি সুপারিশ যাচাই করছে। এক-দুই মিনিট লাগতে পারে।', 'Looking at the spots, colours and insects, checking them against the weather and the satellite, and against official guidance where needed. This can take a minute or two.')}
                  </p>
                </div>
              </div>
            )}

            {(st.phase === 'off' || st.phase === 'error') && (
              <div className="space-y-4">
                <Note tone="gold">
                  {st.phase === 'off'
                    ? T('ক্লাউড AI ডাক্তার এই মুহূর্তে সংযুক্ত নয়। অফলাইন প্রাক-মূল্যায়ন দেখতে পারেন; কর্মকর্তার কাছে পাঠানোর কাজটি এই ডেমোতে শুধু এখানে সংরক্ষিত হয়।', 'The cloud AI doctor is not connected right now. You can view an offline assessment; the officer handoff is only saved in this browser demo.')
                    : st.status === 429 ? T('অনেকবার অনুরোধ করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।', 'The request limit was reached. Please try again later.')
                      : st.status === 422 ? T('এই ছবির উত্তর দেওয়া গেল না। কৃষি কর্মকর্তাকে পাঠান।', 'No answer could be given for this photo. Send it to your officer.')
                        : st.msg === 'offline' ? T('ইন্টারনেট পাওয়া যাচ্ছে না। সংযোগ দেখে আবার চেষ্টা করুন।', 'No internet connection. Check it and try again.')
                          : T('ডাক্তারের কাছ থেকে উত্তর আসেনি। আবার চেষ্টা করুন, বা কর্মকর্তাকে পাঠান।', 'No answer came back. Try again, or send it to your officer.')}
                </Note>
                <div className="flex flex-wrap gap-2.5">
                  <Button onClick={() => runOfflineAssessment()} className="btn-gloss min-h-[48px]"><Sparkles size={16} />{T('অফলাইন প্রাক-মূল্যায়ন দেখুন', 'See offline assessment')}</Button>
                  {st.phase === 'error' && (
                    <Button variant="secondary" onClick={check}><RefreshCw size={16} />{T('আবার চেষ্টা', 'Try again')}</Button>
                  )}
                  <Button disabled={!!sent || !img} onClick={send} variant="secondary"><Send size={16} />{sent ? T('ডেমোতে রাখা হয়েছে', 'Saved in demo') : T('ডেমোতে রাখুন', 'Save in demo')}</Button>
                </div>
              </div>
            )}

            {safeRep && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/80 pb-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-violet-700">
                      <Sparkles size={14} />{T(st.offlineFallback ? (safeRep.on_device_pixel_check ? 'অফলাইন রঙ বিশ্লেষণ (ডিভাইসে)' : 'অফলাইন লক্ষণ-তথ্য') : 'ডাক্তারের প্রথম ধারণা', st.offlineFallback ? (safeRep.on_device_pixel_check ? 'Offline RGB colour heuristic' : 'Offline symptom reference') : 'The doctor’s first look')}
                    </p>
                    <h2 className="mt-1 text-[23px] font-bold leading-tight text-ink">
                      {st.offlineFallback
                        ? safeRep.on_device_pixel_check
                          ? T('ছবির রঙের ইঙ্গিত, রোগ নির্ণয় নয়', 'Photo colour cues, not a diagnosis')
                          : top ? T(`লেখা লক্ষণের মিল: ${top.name_bn}`, `Text symptom match: ${top.name_en}`) : T('অফলাইনে ছবি বিশ্লেষণ করা যায়নি', 'Photo not analysed offline')
                        : !safeRep.is_crop_photo
                          ? T('ফসলের ছবি মনে হচ্ছে না', 'This does not look like a crop photo')
                          : named ? (lang === 'bn' ? named.name_bn : named.name_en) : T('নিশ্চিত নয়: কর্মকর্তাকে দেখান', 'Not sure: show your officer')}
                    </h2>
                    <p className="mt-0.5 text-[13px] text-muted">{st.offlineFallback && !safeRep.on_device_pixel_check
                      ? T('আপনি যে ফসল বেছেছেন: ', 'Crop selected: ')
                      : T('ছবিতে বাছা ফসল: ', 'Selected crop for this photo: ')}<b>{L(cropObj.name)}</b></p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <Tags list={st.offlineFallback ? ['RULE'] : ['AI']} />
                    {/* no urgency for a photo the doctor could not read: there is nothing to act on yet */}
                    {(st.offlineFallback || safeRep.is_crop_photo !== false) && (
                      <Badge tone={URGENCY[safeRep.urgency ?? 'low'].tone} dot={safeRep.urgency === 'high'}>
                        {safeRep.urgency === 'high' && <AlertTriangle size={12} />}
                        {L(URGENCY[safeRep.urgency ?? 'low'])}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Two-Stage Hierarchical Crop -> Disease Readout */}
                <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
                  <div className={`rounded-xl border p-3 text-[12.5px] ${safeRep.stage1?.passed ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/70'}`}>
                    <div className="font-bold text-ink">
                      {T('ধাপ ১: ফসল যাচাই', 'Stage 1: Crop Verification')}
                    </div>
                    <div className="mt-1 text-ink/85">
                      {safeRep.stage1?.passed
                        ? T(`নিশ্চিত (${L(cropObj.name)}${safeRep.stage1.cropConfidence != null ? `, ${num(Math.round(safeRep.stage1.cropConfidence * 100), 'bn')}%` : ''})`, `Verified (${L(cropObj.name)}${safeRep.stage1.cropConfidence != null ? `, ${Math.round(safeRep.stage1.cropConfidence * 100)}%` : ''})`)
                        : safeRep.on_device_pixel_check ? T('যাচাই হয়নি: রঙ-পরীক্ষা ফসল চেনে না; সেটা মেলায় উপরের ফোনের মডেল।', 'Not checked: the colour test cannot recognise a crop; the phone model above does that.')
                        : T(`যাচাই সম্পূর্ণ হয়নি (${safeRep.stage1?.reason || 'unverified'})`, `Unverified (${safeRep.stage1?.reason || 'unverified'})`)}
                    </div>
                  </div>
                  <div className={`rounded-xl border p-3 text-[12.5px] ${!sprayHidden ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/70'}`}>
                    <div className="font-bold text-ink">
                      {T('ধাপ ২: রোগ ও স্প্রে গেট', 'Stage 2: Disease & Spray Gate')}
                    </div>
                    <div className="mt-1 text-ink/85">
                      {!sprayHidden
                        ? T(`নিশ্চিত সীমার উপরে (≥${bnDigits(Math.round(CONFORMAL_CONFIDENCE_THRESHOLD * 100))}%, ব্যবধান ≥${bnDigits(Math.round(CONFORMAL_MARGIN_THRESHOLD * 100))}%)`, `Passed conformal gate (≥${Math.round(CONFORMAL_CONFIDENCE_THRESHOLD * 100)}%, margin ≥${Math.round(CONFORMAL_MARGIN_THRESHOLD * 100)}%)`)
                        : T('কনফর্মাল বিরতি (Abstention): বালাইনাশক পরামর্শ লুকানো', 'Conformal abstention: pesticide advice hidden')}
                    </div>
                  </div>
                </div>

                {st.offlineFallback && !safeRep.on_device_pixel_check && (
                  <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-primary-200 bg-primary-50/70 p-3 text-[12.5px] leading-5 text-primary-950 shadow-2xs">
                    <Sparkles size={16} className="shrink-0 text-primary-700" />
                    <span>{T('অফলাইনে ছবির ভেতর দেখা যায় না। এই ফল শুধু আপনার বাছাই করা নমুনা বা লেখা লক্ষণের সঙ্গে ফসলের সমস্যা-তালিকা মিলিয়ে দেখায়; রোগ নির্ণয় বা সম্ভাবনার শতাংশ নয়।', 'Offline mode cannot inspect image pixels. This only matches your selected sample or written symptom against a crop reference list; it is not a diagnosis or a probability score.')}</span>
                  </div>
                )}

                {safeRep.on_device_pixel_check && safeRep.vision_metrics && (
                  <div className="mt-3.5 rounded-xl border border-primary-200 bg-primary-50/70 p-3 text-[12.5px] leading-5 text-primary-950 shadow-2xs">
                    <div className="flex items-center gap-1.5 font-bold text-primary-900">
                      <Sparkles size={15} className="text-primary-700" />
                      <span>{T('অফলাইন পিক্সেল রঙ-পরীক্ষা · রোগ নির্ণয় নয়', 'Offline pixel-colour check · not a diagnosis')}</span>
                    </div>
                    <p className="mt-1 text-primary-900/90">
                      {T(
                        `ছবির রঙের মান থেকে সবুজ সূচক (GLI) ${num(safeRep.vision_metrics.gli, lang, { dp: 2 })}, হলুদ-লাল অনুপাত ${num(safeRep.vision_metrics.chlorosis, lang, { dp: 2 })}, আর গাঢ় বাদামি পিক্সেলের ভাগ ${num(safeRep.vision_metrics.necroticPct, lang, { dp: 1 })}% হিসাব করা হয়েছে। আলো ও পেছনের রং ফল বদলাতে পারে।`,
                        `RGB pixel values only: green index (GLI) ${num(safeRep.vision_metrics.gli, lang, { dp: 2 })}, yellow-red ratio ${num(safeRep.vision_metrics.chlorosis, lang, { dp: 2 })}, and dark-brown pixel share ${num(safeRep.vision_metrics.necroticPct, lang, { dp: 1 })}%. Lighting and background can change these values.`
                      )}
                    </p>
                  </div>
                )}

                {st.cloudUnavailable && (
                  <Note tone="gold" className="mb-3">
                    {T(
                      'ক্লাউড ভিশন AI সার্ভার এই প্রিভিউতে সংযুক্ত নয় — তাই স্থানীয় অফলাইন RGB ও লক্ষণ যাচাইয়ের ফলাফল দেখানো হচ্ছে।',
                      'Cloud Vision AI is unreachable in this preview — showing local offline RGB & symptom check instead.'
                    )}
                  </Note>
                )}

                {!st.offlineFallback && safeRep.image_quality !== 'good' && (
                  <Note tone="gold" className="mt-4">
                    <b>{safeRep.image_quality === 'unusable' ? T('ছবি থেকে বোঝা যাচ্ছে না। ', 'The photo cannot be read. ') : T('ছবি আরও পরিষ্কার হলে ভালো হতো। ', 'A clearer photo would help. ')}</b>
                    {safeRep.retake_tip}
                  </Note>
                )}

                <p className="mt-3.5 text-[15px] leading-7 text-ink/90">{safeRep.summary}</p>
                {safeRep.differential_note && (
                  <p className="mt-2 rounded-xl border border-border/70 bg-canvas/70 px-3 py-2 text-[13px] leading-6 text-ink/85">
                    <b>{T('তুলনামূলক যাচাই:', 'Differential check:')} </b>{safeRep.differential_note}
                  </p>
                )}

                {safeRep.findings.length > 0 && (
                  <div className="stagger-grid mt-5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[14px] font-bold tracking-tight text-ink">
                        {T(st.offlineFallback ? 'লেখা লক্ষণের সঙ্গে কোন নাম মেলে' : 'কী হতে পারে, আর কতটা নিশ্চিত', st.offlineFallback ? 'Which label matches the text' : 'Likely issues & confidence')}
                      </h3>
                      <span className="text-[12px] font-semibold text-muted">
                        {T(`${num(safeRep.findings.length, lang)}টি সম্ভাব্য কারণ`, `${safeRep.findings.length} findings`)}
                      </span>
                    </div>
                    {safeRep.findings.map((f, i) => {
                      const pct = f.likelihood == null ? null : Math.round(f.likelihood * 100);
                      const barGrad = pct >= 80 ? 'bg-gradient-to-r from-emerald-500 to-primary-600' : pct >= 50 ? 'bg-gradient-to-r from-violet-500 to-purple-600' : 'bg-gradient-to-r from-amber-400 to-orange-500';
                      const badgeBg = pct >= 80 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : pct >= 50 ? 'bg-violet-50 text-violet-800 border-violet-200' : 'bg-amber-50 text-amber-800 border-amber-200';
                      return (
                        <div key={`${f.key}-${i}`} className="surface-card group relative overflow-hidden rounded-2xl border border-border/80 bg-white/90 p-4 shadow-2xs transition-all duration-300 hover:-translate-y-0.5 hover:border-primary-400 hover:shadow-md">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${badgeBg}`}>
                                  {i === 0 ? T('শীর্ষ মিল', 'Top Match') : `#${num(i + 1, lang)}`}
                                </span>
                                <h4 className={`text-[15.5px] leading-snug ${i === 0 ? 'font-bold text-ink' : 'font-semibold text-ink/90'}`}>
                                  {lang === 'bn' ? f.name_bn : f.name_en}
                                </h4>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              {pct == null ? (
                                <span className="rounded-md bg-canvas px-2 py-0.5 text-[11.5px] font-semibold text-muted">
                                  {T('শুধু লেখা মেলেছে', 'Text match only')}
                                </span>
                              ) : (
                                <span className="font-display tabular text-[17px] font-bold text-primary-950">
                                  {num(pct, lang)}%
                                </span>
                              )}
                            </div>
                          </div>
                          {pct != null && (
                            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-black/[.06] shadow-inner">
                              <div className={`progress-sheen h-full rounded-full transition-all duration-700 ease-[var(--ease-spring)] ${barGrad}`} style={{ width: `${pct}%` }} />
                            </div>
                          )}
                          <p className="mt-2.5 text-[13.5px] leading-relaxed text-muted">{f.evidence}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Conformal Abstention Banner: hides pesticide/spray advice & escalates cropped lesion photo to SAAO */}
                {sprayHidden ? (
                  <div className="mt-5 rounded-2xl border-2 border-amber-300 bg-amber-50/95 p-4 text-amber-950">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-bold text-amber-900">
                        <ShieldAlert size={18} />
                        {T('কনফর্মাল অ্যাবস্টেনশন: কীটনাশক/স্প্রে পরামর্শ লুকানো হয়েছে', 'Conformal Abstention: Pesticide/Spray Advice Withheld')}
                      </span>
                      <Tags list={['RULE']} />
                    </div>
                    <p className="mt-1.5 text-[14px] leading-6 text-amber-900/90">
                      {safeRep.saao_escalation?.escalationSummary
                        || T('নিশ্চয়তা ৭০%-এর কম, শীর্ষ দুই কারণের ব্যবধান ১৫%-এর কম, অথবা ফসল যাচাই সম্পূর্ণ নয়। নিরাপদ থাকার জন্য স্প্রে/বালাইনাশকের পরামর্শ দেখানো হয়নি; আক্রান্ত পাতার কাটা ছবিটি উপসহকারী কৃষি কর্মকর্তার (SAAO) কাছে পাঠান।', 'Confidence or class margin is below the conformal threshold (or crop verification did not pass). Pesticide/spray prescriptions are hidden; escalate the cropped lesion photo to your union SAAO.')}
                    </p>
                    {lesionCrop?.dataUrl && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-white/85 p-2.5">
                        <img src={lesionCrop.dataUrl} alt={T('SAAO-তে পাঠানোর জন্য আক্রান্ত অংশের কাটা ছবি', 'Cropped lesion photo for SAAO escalation')} className="h-16 w-16 rounded-lg object-cover border border-border" />
                        <div className="min-w-0 flex-1 text-[12.5px] leading-5 text-ink/85">
                          <div className="font-bold">{T('SAAO এস্কেলেশন পেলোড প্রস্তুত', 'SAAO Cropped Lesion Escalation Ready')}</div>
                          <div className="text-muted">
                            {T(`আক্রান্ত অংশ ≤৩৮৪ পিক্সেল (${num(Math.round((safeRep.saao_escalation?.lesionCrop?.byteLength ?? 0) / 1024), 'bn')} KB)`, `Cropped lesion ≤384 px (${Math.round((safeRep.saao_escalation?.lesionCrop?.byteLength ?? 0) / 1024)} KB)`)}
                          </div>
                        </div>
                        <Button disabled={!!sent} onClick={send} className="min-h-[48px]">
                          <Send size={16} />
                          {sent ? T('SAAO ডেমোতে পাঠানো হয়েছে', 'Escalated in demo') : T('SAAO-তে পাঠান', 'Escalate to SAAO')}
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <Note tone="ok" className="mt-5">{T('লক্ষণগুলো বেশ স্পষ্ট, তবুও কোনো ওষুধের আগে কৃষি কর্মকর্তার পরামর্শ নিন।', 'The signs are fairly clear, but ask your officer before using any chemical.')}</Note>
                )}

                {safeRep.actions_now.length > 0 && (
                  <div className="mt-5">
                    <h3 className="text-[15.5px] font-bold text-ink">{T('এখনই যা করতে পারেন (ওষুধ ছাড়া)', 'What you can do right now (without chemicals)')}</h3>
                    <ul className="mt-2.5 space-y-2 text-[14px] leading-6">
                      {safeRep.actions_now.map((x, i) => (
                        <li key={i} className="flex gap-2.5 rounded-lg bg-primary-50/50 p-2 text-ink/90">
                          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary-700" />
                          <span>{x}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {!sprayHidden && safeRep.treatment_note && (
                  <div className="mt-4 flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-[14px] leading-6 text-amber-950">
                    <FlaskConical size={18} className="mt-0.5 shrink-0 text-amber-700" />
                    <div><b>{T('ওষুধ লাগলে', 'If a chemical is needed')}: </b>{safeRep.treatment_note}</div>
                  </div>
                )}
                {!sprayHidden && safeRep.treatment_note && <div className="mt-3"><SprayCheck lat={farmer.lat} lon={farmer.lon} compact /></div>}

                {safeRep.call_officer_if && (
                  <p className="mt-3.5 flex items-center gap-2 text-[14px] leading-6 text-ink/80">
                    <PhoneCall size={16} className="shrink-0 text-primary-600" />
                    <span>{safeRep.call_officer_if}</span>
                  </p>
                )}

                <div className="mt-6 flex flex-col gap-2.5 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const topLabel = top ? (lang === 'bn' ? top.name_bn : top.name_en) : null;
                      const question = topLabel
                        ? (lang === 'bn'
                          ? `ফসলের ডাক্তার আমার ${L(cropObj.name)} ফসলে "${topLabel}" দেখিয়েছে${sprayHidden ? ' (কনফর্মাল অ্যাবস্টেনশন সক্রিয়)' : ''}। এখন আমার মাঠের আবহাওয়া ও পানি অনুযায়ী কী করা উচিত?`
                          : `Crop Doctor flagged "${topLabel}" on my ${L(cropObj.name)}${sprayHidden ? ' (with conformal abstention active)' : ''}. Based on my field weather and water, what should I do next?`)
                        : (lang === 'bn'
                          ? `ফসলের ডাক্তার আমার ${L(cropObj.name)} ফসলের ছবি দেখেছে (কনফর্মাল অ্যাবস্টেনশন সক্রিয়)। মাঠের আবহাওয়া ও পানি অনুযায়ী এখন কী করা উচিত?`
                          : `Crop Doctor checked my ${L(cropObj.name)} photo (with conformal abstention active). Based on my field weather and water, what should I do next?`);
                      window.dispatchEvent(new CustomEvent('chakra-ask', {
                        detail: {
                          text: question,
                          doctorContext: {
                            crop,
                            topFinding: top ? { key: top.key, bn: top.name_bn, en: top.name_en, likelihood: top.likelihood } : null,
                            urgency: safeRep.urgency,
                            abstained: sprayHidden,
                            vpdKpa: liveVpdKpa,
                            preWiltLevel: preWilt.level,
                            summary: safeRep.summary,
                          },
                        },
                      }));
                    }}
                    className="min-h-[46px] w-full"
                  >
                    <Sparkles size={16} />
                    {T('চক্র এজেন্টকে এটি নিয়ে প্রশ্ন করুন', 'Ask Chakra Agent about this result')}
                  </Button>
                  <Button disabled={!!sent} onClick={send} className="min-h-[48px] w-full py-3 text-[16px]">
                    <Send size={17} />
                    {sent ? T('ডেমোতে রাখা হয়েছে; কর্মকর্তার কাছে যায়নি', 'Saved in demo; not delivered to your officer') : T('ছবি ও ফলাফল ডেমোতে রাখুন', 'Save photo and result in demo')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={zapierSt === 'sending' || zapierSt === 'sent'}
                    onClick={sendToZapier}
                    className="min-h-[44px] w-full"
                  >
                    <ExternalLink size={15} />
                    {zapierSt === 'sent'
                      ? T('জ্যাপিয়ার ওয়ার্কফ্লোতে পাঠানো হয়েছে', 'Sent to Zapier workflow')
                      : zapierSt === 'unconfigured'
                        ? T('জ্যাপিয়ার কিউতে সংরক্ষিত ✓', 'Logged in Zapier queue ✓')
                        : zapierSt === 'sending'
                          ? T('জ্যাপিয়ারে পাঠানো হচ্ছে…', 'Sending to Zapier…')
                          : T('জ্যাপিয়ার ওয়ার্কফ্লোতে পাঠান (অনুমোদিত)', 'Dispatch to Zapier workflow (approved)')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={n8nSt === 'sending' || n8nSt === 'sent'}
                    onClick={sendToN8n}
                    className="min-h-[42px] w-full border-emerald-300 bg-emerald-50/70 text-emerald-950 hover:bg-emerald-100"
                  >
                    <Layers size={15} />
                    {n8nSt === 'sent'
                      ? T('n8n ওয়ার্কফ্লোতে পাঠানো হয়েছে ✓', 'Sent to self-hosted n8n ✓')
                      : n8nSt === 'queued'
                        ? T('n8n ওয়ার্কফ্লো কিউতে সংরক্ষিত ✓', 'Logged in n8n workflow queue ✓')
                        : n8nSt === 'sending'
                          ? T('n8n-এ পাঠানো হচ্ছে…', 'Sending to n8n…')
                          : T('n8n ওয়ার্কফ্লোতে পাঠান (সেলফ-হোস্টেড)', 'Dispatch to n8n workflow (self-hosted)')}
                  </Button>
                  {sent && (
                    <div className="mt-2.5 text-center">
                      <Badge tone={sent.status === 'open' ? 'amber' : 'green'} dot={true}>
                        {sent.status === 'open' ? T('ডেমো অনুরোধ · অফিসের উত্তরের নিশ্চয়তা নেই', 'Demo request · no officer reply expected') : T('ডেমোতে উত্তর এসেছে, সাহায্য পাতায় দেখুন', 'Demo reply: see Help page')}
                      </Badge>
                    </div>
                  )}
                </div>
                <p className="mt-2 text-center text-[12.5px] leading-5 text-amber-800">{T('ডেমো রেকর্ডটি এই ব্রাউজারে থাকে; কর্মকর্তার ফোন বা অন্য ডিভাইসে পৌঁছায় না।', 'This demo record stays in this browser; it does not reach an officer’s phone or another device.')}</p>

                {st.sources?.length > 0 && (
                  <div className="mt-5 border-t border-border pt-3">
                    <div className="text-[12.5px] font-semibold text-muted">{T('যে সূত্র দেখে মিলিয়েছে', 'Sources it checked')}</div>
                    <ul className="mt-1.5 space-y-1 text-[13px]">
                      {st.sources.map((x) => (
                        <li key={x.url}>
                          <a href={x.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary-700 hover:underline">
                            <ExternalLink size={12} />{x.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="mt-3 text-[11.5px] text-muted">
                  {st.offlineFallback
                    ? T(`অফলাইন ${rep.on_device_pixel_check ? 'রঙের হিসাব' : 'লক্ষণ-তথ্য'}, ${clockText(st.at, 'bn')}। এটি রোগ নির্ণয় নয়।`, `Offline ${rep.on_device_pixel_check ? 'colour check' : 'symptom reference'}, ${clockText(st.at, 'en')}. This is not a diagnosis.`)
                    : T(`AI ডাক্তারের উত্তর, ${clockText(st.at, 'bn')}। AI ভুল করতে পারে, তাই জমিতে গিয়ে মিলিয়ে দেখুন।`, `The AI doctor’s answer, ${clockText(st.at, 'en')}. AI can be wrong, so check it in the field.`)}
                </p>
              </>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-6 p-5 sm:p-6">
        <details>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
            <span className="text-[17px] font-bold text-ink">{T('কোন ফসলের ছবি-মডেল মেপে দেখা হয়েছে', 'Which crops have a measured photo model')}</span>
            <Tags list={['MODEL']} />
          </summary>
          <p className="mt-2 text-[13px] leading-5 text-muted">
            {T(
              `${bnDigits(COVERAGE.sets)}টি প্রকাশিত ছবির সেটে (${bnDigits(COVERAGE.photos.toLocaleString('en-US'))}টি ছবি) মডেল মাপা হয়েছে; ${bnDigits(COVERAGE.pass[95])}টি সেটে নিশ্চিত হলে অন্তত ৯৫% ঠিক বলেছে (✓)। ঐ ৭৩টি সেটের শুধু মাপ রাখা আছে (ওজন নয়); তবে আলাদাভাবে অ্যাপে এখন ১৩টি অন-ডিভাইস ONNX মডেল (১১টি ফসল, পোকা ও ফসল-যাচাই গেট) চালু আছে, যেগুলো কেবল স্বাধীন মাঠ-যাচাইয়ে উত্তীর্ণ হলেই নিশ্চিত রোগের নাম বলে।`,
              `Models were measured on ${COVERAGE.sets} published photo sets (${COVERAGE.photos.toLocaleString('en-US')} photos); on ${COVERAGE.pass[95]} sets they were right at least 95% of the time when sure (✓). Those benchmark sets keep scores only (not weights); separately, this app ships 13 on-device ONNX models (11 crops, pest, and crop-check gate), naming a disease on their own only when independent field checks pass.`,
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {COVERAGE.groups.map((g) => {
              const ok = g.sets.some((x) => x.pass95);
              return (
                <Badge key={g.bn} tone={ok ? 'green' : 'slate'}>
                  {ok && <CheckCircle2 size={12} />}{lang === 'bn' ? g.bn : g.crop}{g.sets.length > 1 ? ` ×${lang === 'bn' ? bnDigits(g.sets.length) : g.sets.length}` : ''}
                </Badge>
              );
            })}
          </div>
        </details>
      </Card>
    </div>
  );
}
