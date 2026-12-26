import { Component, lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout';
import Home from './pages/public/Home';
import { WhyDrawer, DataInfo, Toast } from './components/Overlays';
import { MotionManager } from './components/Motion';
import DemoTour from './components/tour/DemoTour';
import CommandPalette from './components/CommandPalette';
import CongressDemoRunner from './components/demo/CongressDemoRunner';
import { useStore } from './store';
import { LogoGlyph } from './components/brand/BrandMark';
import { isFetchError, isStaleCodeError, shouldAutoReload, AUTO_RELOAD_KEY } from './engine/staleCode';

// Every page except Home loads on first visit, so the landing page does not download the whole app. The service
// worker caches each route's assets when that route is first opened instead of downloading every page up front.
import { FEATURES as SUPPLY_FEATURES } from './supply/features';
const load = (f, pick) => lazy(() => f().then((m) => (pick ? { default: m[pick] } : m)));
// the farmer and officer shells too: the landing page needs none of them (or their charts)
const FarmerLayout = load(() => import('./layouts/FarmerLayout'));
const OfficerLayout = load(() => import('./layouts/OfficerLayout'));
const Login = load(() => import('./pages/public/Login'));
const Join = load(() => import('./pages/public/Join'));
const Desk = load(() => import('./pages/desk/Desk'));
const Me = load(() => import('./pages/public/Me'));
const Bazar = load(() => import('./pages/public/Bazar'));
const KidsDream = load(() => import('./pages/public/KidsDream'));
const Games = load(() => import('./pages/public/Games'));
const Play = load(() => import('./pages/public/Play'));
const TestKit = load(() => import('./pages/public/TestKit'));
const Whitepaper = load(() => import('./pages/public/Whitepaper'));
const Docs = load(() => import('./pages/public/Docs'));
const Business = load(() => import('./pages/public/Business'));
const TeamProof = load(() => import('./pages/public/TeamProof'));
const Credits = load(() => import('./pages/public/Credits'));
const Marketplace = load(() => import('./pages/public/Marketplace'));
const BuyerLayout = load(() => import('./layouts/BuyerLayout'));
const BuyerOverview = load(() => import('./pages/buyer/BuyerPortal'), 'BuyerOverview');
const BuyerSamples = load(() => import('./pages/buyer/BuyerPortal'), 'BuyerSamples');
const BuyerSampleOpen = load(() => import('./pages/buyer/BuyerPortal'), 'BuyerSampleOpen');
const BuyerSection = load(() => import('./pages/buyer/BuyerPortal'), 'BuyerSection');
const SellerLayout = load(() => import('./layouts/SellerLayout'));
const SellerOverview = load(() => import('./pages/seller/SellerPortal'), 'SellerOverview');
const SellerSamples = load(() => import('./pages/seller/SellerPortal'), 'SellerSamples');
const SellerSampleOpen = load(() => import('./pages/seller/SellerPortal'), 'SellerSampleOpen');
const SellerSection = load(() => import('./pages/seller/SellerPortal'), 'SellerSection');
const FarmGame = load(() => import('./pages/public/FarmGame'));
const FarmerDashboard = load(() => import('./pages/farmer/Dashboard'));
const Plan = load(() => import('./pages/farmer/Plan'));
const Today = load(() => import('./pages/farmer/Today'));
const CropDoctor = load(() => import('./pages/farmer/CropDoctor'));
const Help = load(() => import('./pages/farmer/Help'));
const Support = load(() => import('./pages/farmer/Support'));
const Profile = load(() => import('./pages/farmer/Profile'));
const Harvest = load(() => import('./pages/farmer/Harvest'));
const SellCrop = load(() => import('./pages/farmer/SellCrop'));
const Impact = load(() => import('./pages/farmer/Impact'));
const RolePortal = load(() => import('./pages/public/RolePortal'));
const RolePapers = load(() => import('./pages/public/RolePortal'), 'RolePapers');
const RoleSamples = load(() => import('./pages/public/RolePortal'), 'RoleSamples');
const RoleSample = load(() => import('./pages/public/RolePortal'), 'RoleSample');
const RoleFeature = load(() => import('./pages/public/RolePortal'), 'RoleFeature');
const SupplyLayout = load(() => import('./layouts/SupplyLayout'));
const FarmerTruck = load(() => import('./pages/farmer/Truck'));
const FarmerMachines = load(() => import('./pages/farmer/Machines'));
const OfficerHimagar = load(() => import('./pages/officer/Himagar'));
const OfficerFinance = load(() => import('./pages/officer/Finance'));
const FieldUpdate = load(() => import('./pages/farmer/FieldUpdate'));
const Field3D = load(() => import('./pages/farmer/Field3D'));
const YieldMax = load(() => import('./pages/farmer/YieldMax'));
const FarmerHatBazar = load(() => import('./pages/farmer/HatBazar'));
const CropGuardian = load(() => import('./pages/farmer/CropGuardian'));
const AgentTeam = load(() => import('./pages/farmer/AgentTeam'));
const LandApply = load(() => import('./pages/farmer/LandApply'));
const LandDesk = load(() => import('./pages/officer/LandDesk'));
const AccountsDesk = load(() => import('./pages/officer/AccountsDesk'));
const FieldFuture = load(() => import('./pages/farmer/FieldFuture'));
const Signals = load(() => import('./pages/farmer/Signals'));
const MyFarm = load(() => import('./pages/farmer/MyFarm'));
const FarmerVoice = load(() => import('./pages/farmer/Voice'));
const SmsMode = load(() => import('./pages/farmer/SmsMode'));
const OfficerVoice = load(() => import('./pages/officer/Voice'));
const CallNotes = load(() => import('./pages/officer/CallNotes'));
const OfficerBrief = load(() => import('./pages/officer/Brief'));
const OfficerBazar = load(() => import('./pages/officer/Bazar'));
const Radar = load(() => import('./pages/officer/Radar'));
const RadarOriginal = load(() => import('./pages/officer/RadarOriginal'));
const OfficerDashboard = load(() => import('./pages/officer/Dashboard'));
const Requests = load(() => import('./pages/officer/Requests'));
const RequestDetail = load(() => import('./pages/officer/RequestDetail'));
const Farmers = load(() => import('./pages/officer/Farmers'));
const FarmDetail = load(() => import('./pages/officer/Farmers'), 'FarmDetail');
const AreaMap = load(() => import('./pages/officer/AreaMap'));
const IotSensors = load(() => import('./pages/officer/IotSensors'));
const FieldDevices = load(() => import('./pages/officer/FieldDevices'));
const Alerts = load(() => import('./pages/officer/Alerts'));
const OfficerReceipts = load(() => import('./pages/officer/Receipts'));
const Verify = load(() => import('./pages/public/Verify'));
import { useLook } from './components/nakshi/useLook';
import RoleLookSwitch from './components/nakshi/RoleLookSwitch';
const NakshiDesign = load(() => import('./pages/public/NakshiDesign'));
const NakshiHome = load(() => import('./pages/public/NakshiHome'));
// The home page follows the chosen look: the original Home by default, the Nakshi Field home when it is switched on.
function HomeByLook() { const [look] = useLook(); return look === 'nakshi' ? page(<NakshiHome />) : <Home />; }
const FarmerCredit = load(() => import('./pages/farmer/CreditPassport'));
const KrishiDokan = load(() => import('./pages/farmer/KrishiDokan'));
const Triage = load(() => import('./pages/officer/Triage'));
const Planting = load(() => import('./pages/officer/Planting'));
const Upazila = load(() => import('./pages/officer/UpazilaSupply'), 'Upazila');
const Supply = load(() => import('./pages/officer/UpazilaSupply'), 'Supply');
const Institutional = load(() => import('./pages/officer/Institutional'));
const NationalExchange = load(() => import('./pages/officer/NationalExchange'));
const AdminPortal = load(() => import('./pages/admin/AdminPortal'));
const OfficerAnalytics = load(() => import('./pages/officer/Analytics'));
const KrishiChatal = load(() => import('./pages/farmer/KrishiChatal'));

// A quiet placeholder while a page's code arrives (usually a fraction of a second).
function PageLoading() {
  const store = useStore();
  const lang = store?.s?.lang ?? (typeof document !== 'undefined' && document.documentElement.lang === 'bn' ? 'bn' : 'en');
  const bn = lang === 'bn';
  return (
    <div className="page-shell page-loading-shell py-10" role="status" aria-live="polite" aria-busy="true">
      {/* A harvest-coloured bar along the top and the mark growing; both wait a moment, so a fast page never flashes them. */}
      <div className="page-loading-bar" aria-hidden="true" />
      <div className="page-loading-head mb-6 flex items-center gap-3">
        <LogoGlyph size={34} animate />
        <span className="text-[14px] font-semibold text-muted">{bn ? 'পাতা খোলা হচ্ছে…' : 'Opening the page…'}</span>
      </div>
      <div className="skeleton h-7 w-56" style={{ animationDelay: '0ms' }} />
      <div className="skeleton mt-3 h-4 w-80 max-w-full" style={{ animationDelay: '80ms' }} />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="skeleton h-28" style={{ animationDelay: `${160 + i * 60}ms` }} />)}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => <div key={i} className="skeleton h-20" style={{ animationDelay: `${340 + i * 60}ms` }} />)}
      </div>
    </div>
  );
}
// If a page's code cannot be fetched (offline before it was ever opened, or a new version was deployed), say so
// plainly and offer a retry instead of a blank screen. Any other error is a fault in the page itself: say that, not
// "check the internet", and log it so it can be found.
class PageError extends Component {
  constructor(p) { super(p); this.state = { failed: false }; }
  static getDerivedStateFromError(error) {
    return { failed: true, network: isFetchError(error) };
  }
  componentDidCatch(error, info) {
    console.error('Page error:', error, info?.componentStack);
    // Out-of-date files after an update: a fresh load cures it. Once a minute at most, so a real fault never loops.
    if (!isStaleCodeError(error) || !navigator.onLine) return;
    let last = null;
    try { last = sessionStorage.getItem(AUTO_RELOAD_KEY); } catch { /* storage unavailable */ }
    if (!shouldAutoReload(last)) return;
    try { sessionStorage.setItem(AUTO_RELOAD_KEY, String(Date.now())); } catch { /* storage unavailable */ }
    window.location.reload();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const bn = document.documentElement.lang === 'bn';
    return (
      <div className="page-shell py-16 text-center" role="alert">
        <p className="text-[20px] font-bold">{bn ? 'এই পাতাটি খোলা গেল না' : 'This page could not be opened'}</p>
        <p className="mt-2 text-[15px] text-muted">{this.state.network
          ? (bn ? 'প্রথমবার খুলতে ইন্টারনেট লাগে। সংযোগ দেখে আবার চেষ্টা করুন।' : 'It needs the internet the first time. Check the connection and try again.')
          : (bn ? 'পাতাটিতে একটি ত্রুটি হয়েছে। আবার চেষ্টা করুন, না হলে অন্য পাতা থেকে ঘুরে আসুন।' : 'Something went wrong on this page. Try again, or come back from another page.')}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-gloss mt-5 inline-flex h-11 items-center rounded-full px-6 text-[15px] font-semibold text-white">{bn ? 'আবার চেষ্টা করুন' : 'Try again'}</button>
      </div>
    );
  }
}
function RouteErrorBoundary({ children }) {
  const { pathname } = useLocation();
  return <PageError key={pathname}>{children}</PageError>;
}
const page = (el) => <RouteErrorBoundary><Suspense fallback={<PageLoading />}>{el}</Suspense></RouteErrorBoundary>;

export default function App() {
  const store = useStore();
  const lang = store?.s?.lang ?? 'en';
  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement.lang !== lang) {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  return (
    <>
      <Routes>
        <Route element={<PublicLayout />}><Route path="/" element={<HomeByLook />} /><Route path="/games" element={page(<Games />)} /><Route path="/play" element={page(<Play />)} /><Route path="/farm" element={page(<FarmGame />)} /><Route path="/kids" element={page(<KidsDream />)} /><Route path="/testkit" element={page(<TestKit />)} /><Route path="/whitepaper" element={page(<Whitepaper />)} /><Route path="/docs" element={page(<Docs />)} /><Route path="/business" element={page(<Business />)} /><Route path="/market" element={page(<Marketplace />)} /><Route path="/desk" element={<Navigate to="/desk/coop" replace />} /><Route path="/desk/:role" element={page(<Desk />)} /><Route path="/me" element={page(<Me />)} /><Route path="/bazar" element={page(<Bazar />)} /><Route path="/verify" element={page(<Verify />)} /><Route path="/design" element={page(<NakshiDesign />)} /><Route path="/credits" element={page(<Credits />)} /><Route path="/team" element={page(<TeamProof />)} /></Route>
        <Route path="/buyer" element={page(<BuyerLayout />)}>
          <Route index element={page(<BuyerOverview />)} />
          <Route path="lots" element={page(<BuyerSection section="lots" />)} />
          <Route path="orders" element={page(<BuyerSection section="orders" />)} />
          <Route path="profile" element={page(<BuyerSection section="profile" />)} />
          <Route path="truck" element={page(<BuyerSection section="truck" />)} />
          <Route path="samples" element={page(<BuyerSamples />)} />
          <Route path="sample/:id" element={page(<BuyerSampleOpen />)} />
        </Route>
        <Route path="/seller" element={page(<SellerLayout />)}>
          <Route index element={page(<SellerOverview />)} />
          <Route path="orders" element={page(<SellerSection section="orders" />)} />
          <Route path="products" element={page(<SellerSection section="products" />)} />
          <Route path="fertiliser" element={page(<SellerSection section="fertiliser" />)} />
          <Route path="shop" element={page(<SellerSection section="shop" />)} />
          <Route path="sales" element={page(<SellerSection section="sales" />)} />
          <Route path="samples" element={page(<SellerSamples />)} />
          <Route path="sample/:id" element={page(<SellerSampleOpen />)} />
        </Route>
        {['coldstore', 'driver', 'bank'].map((r) => (
          <Route key={r} path={`/${r}`} element={page(<SupplyLayout role={r} />)}>
            <Route index element={page(<RolePortal role={r} />)} />
            {SUPPLY_FEATURES[r].map((x) => <Route key={x.path} path={x.path} element={page(<RoleFeature role={r} section={x.section} />)} />)}
            <Route path="papers" element={page(<RolePapers role={r} />)} />
            <Route path="samples" element={page(<RoleSamples role={r} />)} />
            <Route path="sample/:id" element={page(<RoleSample role={r} />)} />
          </Route>
        ))}
        <Route path="/login" element={page(<Login />)} />
        <Route path="/join" element={page(<Join />)} />
        <Route path="/farmer" element={page(<FarmerLayout />)}>
          <Route index element={page(<FarmerDashboard />)} />
          <Route path="plan" element={page(<Plan />)} />
          <Route path="today" element={page(<Today />)} />
          <Route path="doctor" element={page(<CropDoctor />)} />
          <Route path="help" element={page(<Help />)} />
          <Route path="support" element={page(<Support />)} />
          <Route path="profile" element={page(<Profile />)} />
          <Route path="harvest" element={page(<Harvest />)} />
          <Route path="sell" element={page(<SellCrop />)} />
          <Route path="impact" element={page(<Impact />)} />
          <Route path="truck" element={page(<FarmerTruck />)} />
          <Route path="credit" element={page(<FarmerCredit />)} />
          <Route path="shop" element={page(<KrishiDokan />)} />
          <Route path="machines" element={page(<FarmerMachines />)} />
          <Route path="update" element={page(<FieldUpdate />)} />
          <Route path="field3d" element={page(<Field3D />)} />
          <Route path="yieldmax" element={page(<YieldMax />)} />
          <Route path="hatbazar" element={page(<FarmerHatBazar />)} />
          <Route path="guardian" element={page(<CropGuardian />)} />
          <Route path="agents" element={page(<AgentTeam />)} />
          <Route path="land" element={page(<LandApply />)} />
          <Route path="future" element={page(<FieldFuture />)} />
          <Route path="signals" element={page(<Signals />)} />
          <Route path="farm" element={page(<MyFarm />)} />
          <Route path="voice" element={page(<FarmerVoice />)} />
          <Route path="sms" element={page(<SmsMode />)} />
          <Route path="community" element={page(<KrishiChatal />)} />
        </Route>
        <Route path="/admin/*" element={page(<AdminPortal />)} />
        <Route path="/officer" element={page(<OfficerLayout />)}>
          <Route index element={page(<OfficerDashboard />)} />
          <Route path="requests" element={page(<Requests />)} />
          <Route path="requests/:id" element={page(<RequestDetail />)} />
          <Route path="farmers" element={page(<Farmers />)} />
          <Route path="farmers/:id" element={page(<FarmDetail />)} />
          <Route path="map" element={page(<AreaMap />)} />
          <Route path="iot" element={page(<IotSensors />)} />
          <Route path="devices" element={page(<FieldDevices />)} />
          <Route path="alerts" element={page(<Alerts />)} />
          <Route path="receipts" element={page(<OfficerReceipts />)} />
          <Route path="triage" element={page(<Triage />)} />
          <Route path="himagar" element={page(<OfficerHimagar />)} />
          <Route path="finance" element={page(<OfficerFinance />)} />
          <Route path="planting" element={page(<Planting />)} />
          <Route path="supply" element={page(<Supply />)} />
          <Route path="upazila" element={page(<Upazila />)} />
          <Route path="exchange" element={page(<NationalExchange />)} />
          <Route path="ministry" element={<Navigate to="/admin/appoint" replace />} />
          <Route path="analytics" element={page(<OfficerAnalytics />)} />
          <Route path="institutional" element={page(<Institutional />)} />
          <Route path="voice" element={page(<OfficerVoice />)} />
          <Route path="calls" element={page(<CallNotes />)} />
          <Route path="brief" element={page(<OfficerBrief />)} />
          <Route path="bazar" element={page(<OfficerBazar />)} />
          <Route path="land" element={page(<LandDesk />)} />
          <Route path="accounts" element={page(<AccountsDesk />)} />
          <Route path="radar" element={page(<Radar />)} />
          <Route path="radar-original" element={page(<RadarOriginal />)} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <MotionManager />
      <WhyDrawer />
      <DataInfo />
      <Toast />
      <DemoTour />
      <CommandPalette />
      <CongressDemoRunner />
      <RoleLookSwitch />
    </>
  );
}
