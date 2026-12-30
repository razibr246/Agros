<div align="center">

<a href="https://agroscongress.vercel.app/#/"><img src="public/icon.svg" width="96" alt="Agros logo: a red sun over a green field and golden paddy" /></a>

# Agros

**From what to plant to who will buy it: eight connected panels for farming in Bangladesh. In Bangla.**

Farmer · Buyer · Seller · Cold store · Truck driver · Bank · Agriculture officer · Admin

[Live app](https://agroscongress.vercel.app/#/) · [Eight panels](#eight-panels-one-connected-platform) · [Every page](#every-page) · [Screenshots](#every-screen) · [Five-minute tour](#a-five-minute-tour)

[How it works](#how-it-works) · [Calculations](#how-agros-calculates) · [Evidence](docs/EVIDENCE.md) · [Folder structure](#folder-structure) · [Run it](#run-it-yourself) · [Limits](#limits-and-what-is-still-missing)

[![Checks](https://github.com/razibr246/Agros/actions/workflows/check.yml/badge.svg)](https://github.com/razibr246/Agros/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-6b7280?style=flat-square)](LICENSE)
[![বাংলা · English](https://img.shields.io/badge/language-বাংলা%20%C2%B7%20English-b45309?style=flat-square)](https://agroscongress.vercel.app/#/)
[![CloudCamp Congress](https://img.shields.io/badge/CloudCamp%20Congress-Climate%20Smart%20Farming-15803d?style=flat-square)](docs/CLOUDCAMP_CONGRESS.md)

[![Agros home page](docs/screenshots/app/home.jpg)](https://agroscongress.vercel.app/#/)

</div>

Farmers in Bangladesh still pick the winter crop and the sowing day by habit, while the cold, the heat and the rain have
moved. Agros replays one field through 25 seasons of weather and answers with a crop, a date and the rule that decided it.
Then it connects the farmer to the people who buy, supply, store, carry, lend and advise.

- **Fixed formulas work out the answer; AI only explains it.** Every amount and date an AI answer states is checked
  against the calculation before the farmer sees it.
- **It says "not sure".** An unclear crop photo goes to the agriculture officer, not to a guess.
- **An officer approves** whatever goes out in the office's name.
- **It works on a weak connection.** The plan is worked out on the phone and opens offline after the first visit.

Built by **Team Doom** for the **CloudCamp Congress AI Builder competition** (AgriSphere AI, Climate Smart Farming:
[entry sheet](docs/CLOUDCAMP_CONGRESS.md)). It began at NASA Space Apps 2026.

## Eight panels, one connected platform

Choosing the crop is the start. Agros follows it to the sale: the farmer plans and grows, and the buyer, shop, cold
store, truck, bank, agriculture office and national admin each have a panel of their own, all connected.

| Panel | Open | What it does |
| --- | --- | --- |
| 🌾 **Farmer** | [`/farmer`](https://agroscongress.vercel.app/#/farmer) | Season plan and crop rotation, daily water and weather, crop doctor, voice, government support, then selling, storing, booking a truck and asking for a loan |
| 🛒 **Buyer** | [`/buyer`](https://agroscongress.vercel.app/#/buyer), [`/bazar`](https://agroscongress.vercel.app/#/bazar) | Finds farmers' crops, makes an offer, sees district prices, books a truck |
| 🏪 **Seller** | [`/seller`](https://agroscongress.vercel.app/#/seller) | Opens a shop for seed, fertiliser, tools, machine hire and groceries; takes farmers' orders |
| ❄️ **Cold store** | [`/coldstore`](https://agroscongress.vercel.app/#/coldstore) | Weighs crops in, gives receipts, shows each farmer's stock and free space |
| 🚚 **Truck driver** | [`/driver`](https://agroscongress.vercel.app/#/driver) | Gets nearby requests, offers a fare, shares the live trip, sees earnings |
| 🏦 **Bank** | [`/bank`](https://agroscongress.vercel.app/#/bank) | Truck fares held until delivery, loans on a cold-store receipt, money by upazila and month |
| 🏛️ **Agriculture officer** | [`/officer`](https://agroscongress.vercel.app/#/officer) | Farms by risk, alerts, land applications, account approval, bazar, cold stores and money in the upazila |
| 🇧🇩 **Admin** | [`/admin`](https://agroscongress.vercel.app/#/admin) | The country on one page: weather, yields, problems, and appointing officers |

<table>
<tr><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer"><img src="docs/screenshots/app/farmer-home.jpg" alt="🌾 Farmer" /></a><p align="center"><b>🌾 Farmer</b><br /><sub>This season's crop, the day to plant and the next step</sub></p></td><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/officer"><img src="docs/screenshots/app/off-home.jpg" alt="🏛️ Agriculture officer" /></a><p align="center"><b>🏛️ Agriculture officer</b><br /><sub>The union today: farmers, requests, alerts</sub></p></td></tr>
<tr><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/buyer/lots"><img src="docs/screenshots/app/buyer-lots.jpg" alt="🛒 Buyer" /></a><p align="center"><b>🛒 Buyer</b><br /><sub>Crop lots by division, district and upazila</sub></p></td><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/seller/products"><img src="docs/screenshots/app/seller-products.jpg" alt="🏪 Seller" /></a><p align="center"><b>🏪 Seller</b><br /><sub>The shop's own products and prices</sub></p></td></tr>
<tr><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/coldstore/lots"><img src="docs/screenshots/app/cold-lots.jpg" alt="❄️ Cold store" /></a><p align="center"><b>❄️ Cold store</b><br /><sub>Each lot with its receipt, rent and hash</sub></p></td><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/driver/trips"><img src="docs/screenshots/app/driver-trips-chat.jpg" alt="🚚 Truck driver" /></a><p align="center"><b>🚚 Truck driver</b><br /><sub>The trip, its live map and messages</sub></p></td></tr>
<tr><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/bank/ledger"><img src="docs/screenshots/app/bank-ledger.jpg" alt="🏦 Bank" /></a><p align="center"><b>🏦 Bank</b><br /><sub>Fares held, rent due and loans, by month and union</sub></p></td><td width="50%" valign="top"><a href="https://agroscongress.vercel.app/#/admin"><img src="docs/screenshots/app/admin.jpg" alt="🇧🇩 Admin" /></a><p align="center"><b>🇧🇩 Admin</b><br /><sub>507 places on one page</sub></p></td></tr>
</table>

The trade panels are pictured inside sample accounts, which the app marks **DEMO**.

### How they connect

Every arrow goes both ways: a request goes out, and an answer, a price or a message comes back.

```mermaid
flowchart TB
  AD["🇧🇩 Admin"]
  OF["🏛️ Agriculture officer"]
  FA["🌾 Farmer"]
  BU["🛒 Buyer"]
  SE["🏪 Seller"]
  CO["❄️ Cold store"]
  DR["🚚 Truck driver"]
  BA["🏦 Bank"]

  AD <-->|"appoints · upazila counts"| OF
  OF <-->|"advice · help"| FA
  OF <-->|"approval, notice · help"| MARKET
  FA <-->|"crop · offer"| BU
  FA <-->|"order · goods"| SE
  FA <-->|"crop to store · receipt"| CO
  FA <-->|"truck · fare, live trip"| DR
  FA <-->|"loan · answer"| BA

  subgraph MARKET["Market, storage, transport and money"]
    BU <-->|"order · goods"| SE
    BU <-->|"space, stored crop · price"| CO
    SE <-->|"space · rent"| CO
    BU <-->|"truck · fare"| DR
    SE <-->|"truck · fare"| DR
    CO <-->|"truck · fare"| DR
    BU <-->|"loan · answer"| BA
    SE <-->|"loan · answer"| BA
    CO <-->|"loan · answer"| BA
    DR <-->|"loan · answer"| BA
  end
```

<details open>
<summary><b>All 22 connections, there and back</b></summary>

| # | Between | Goes out | Comes back |
| --- | --- | --- | --- |
| 1 | Farmer ↔ Buyer | A crop for sale, on the bazar board or sent to one buyer | An offer with a price; the farmer says yes or no on the board |
| 2 | Farmer ↔ Seller | An order for seed, fertiliser, tools or groceries | A price, then the goods |
| 3 | Farmer ↔ Cold store | A crop to store: weight, day, how long | The rent, and a receipt for the lot |
| 4 | Farmer ↔ Truck driver | Goods, weight, pickup, drop and day | The fare, then the truck on a live map |
| 5 | Farmer ↔ Bank | A question about a loan | Yes or no, and messages |
| 6 | Farmer ↔ Officer | A request for help, a sick crop, a land application | Advice, a visit, a decision |
| 7 | Buyer ↔ Seller | An order | A price, then the goods |
| 8 | Buyer ↔ Cold store | A request for space | The rent; the store can also offer the buyer a stored crop |
| 9 | Buyer ↔ Truck driver | A truck for what was bought | The fare and the live trip |
| 10 | Buyer ↔ Bank | A question about a loan | Yes or no, and messages |
| 11 | Buyer ↔ Officer | A request for help, papers for approval | Approval, or a notice |
| 12 | Seller ↔ Cold store | A request for space | The rent; the store can also order from the shop |
| 13 | Seller ↔ Truck driver | A truck for a delivery | The fare and the live trip |
| 14 | Seller ↔ Bank | A question about a loan | Yes or no, and messages |
| 15 | Seller ↔ Officer | A request for help, licence for approval | Approval, or a notice |
| 16 | Cold store ↔ Truck driver | A truck for stored crops | The fare and the live trip |
| 17 | Cold store ↔ Bank | A question about a loan, or a receipt to lend on | Yes or no, and messages |
| 18 | Cold store ↔ Officer | A request for help, licence for approval | Approval, or a notice |
| 19 | Truck driver ↔ Bank | A question about a loan | Yes or no, and messages |
| 20 | Truck driver ↔ Officer | A request for help, licence for approval | Approval, or a notice |
| 21 | Bank ↔ Officer | A request for help, branch letter for approval | Approval, or a notice |
| 22 | Officer ↔ Admin | Accounts and waiting work, counted by upazila, with no names | Appointment as an officer |

One step leads to the next: once a sale, an order or a storage request is agreed, Agros offers a truck request already
filled in. A phone number opens only after both sides say yes. The rules are in
[src/engine/connect.js](src/engine/connect.js) and [src/engine/bazar.js](src/engine/bazar.js).

</details>

**What is live and what is a demo.** Accounts, requests and messages between people, the bazar board and live trips run on
the server for signed-in accounts. The shop's orders, cold-store receipts, loans on a receipt and held truck fares are a
demo kept in one browser. Agros moves no real money, and no bank has joined yet.

## A five-minute tour

No sign-in, no key, nothing to install. The farmers are sample people; the weather, satellite, soil, price and yield
data are real.

| Min | Open | What to look for |
| --- | --- | --- |
| 0–1 | [Home](https://agroscongress.vercel.app/#/) | Today's forecast for three places and 25 seasons of change. Switch **বাংলা / English** in the header. |
| 1–2 | [Season plan](https://agroscongress.vercel.app/#/farmer/plan) | **KEEP, ADJUST or SHIFT**, tested against 25 seasons, with the crop rule that decided it. |
| 2–3 | [Make the AI wrong](https://agroscongress.vercel.app/#/docs) | Spoil an answer with a wrong date or a spray dose and watch the check stop it. |
| 3–4 | [Crop doctor](https://agroscongress.vercel.app/#/farmer/doctor) | Try a sample photo: crop, problem, how sure, and what to do without a spray. |
| 4–5 | [Officer triage](https://agroscongress.vercel.app/#/officer/triage) | Every planned farm, worst risk first, and an SMS draft the officer must approve. |

Hover any number's label (`SAT`, `STATION`, `MODEL`, `RECORD`, `RULE`, `AI`, `DEMO`) to see what produced it. The stage
version is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## Where it works

The full engine covers seven upazilas, one in each of seven divisions: Godagari, Dhamrai, Sitakunda, Dacope, Bakerganj,
Gangachara and Gowainghat. The admin panel and the national crop exchange cover the whole country.

There are two games as well: [Harvest Horizon](https://agroscongress.vercel.app/#/farm), a 3D farm that also runs in VR, and
[Tara and the Dream Fields](https://agroscongress.vercel.app/#/kids) for children.

## Every page

The address is `https://agroscongress.vercel.app/#` followed by the path. You can look at every page without an account of your
own (`/me` and new posts need one): the trade panels, the officer and the admin open with one-tap samples from [Login](https://agroscongress.vercel.app/#/login).

### Public pages

| Path | What it is for |
| --- | --- |
| [`/`](https://agroscongress.vercel.app/#/) | Home: today's forecast, 25 seasons of change, the way into every panel |
| [`/bazar`](https://agroscongress.vercel.app/#/bazar) | The public board where farmers' crops meet buyers |
| [`/docs`](https://agroscongress.vercel.app/#/docs) | Pitch, how it works, and the answer check that visitors can try to fool |
| [`/whitepaper`](https://agroscongress.vercel.app/#/whitepaper) · [`/business`](https://agroscongress.vercel.app/#/business) | The system on one page; what it costs and who pays |
| [`/team`](https://agroscongress.vercel.app/#/team) | The team, and the officers, teachers and farmers who tried Agros |
| [`/verify`](https://agroscongress.vercel.app/#/verify) | Checks that an advice message was signed by the office and not changed |
| [`/login`](https://agroscongress.vercel.app/#/login) · [`/join`](https://agroscongress.vercel.app/#/join) · [`/me`](https://agroscongress.vercel.app/#/me) | Sign in, open an account, your own profile |
| [`/games`](https://agroscongress.vercel.app/#/games) · [`/farm`](https://agroscongress.vercel.app/#/farm) · [`/kids`](https://agroscongress.vercel.app/#/kids) | The two games |
| [`/testkit`](https://agroscongress.vercel.app/#/testkit) · [`/credits`](https://agroscongress.vercel.app/#/credits) | Records a user test with consent; every photo's author and licence |

### Pages inside each panel

| Panel | Pages |
| --- | --- |
| 🌾 Farmer | **Every day:** `/farmer` `/farmer/today` `/farmer/farm` `/farmer/shop` · **Before sowing:** `/farmer/plan` `/farmer/yieldmax` `/farmer/future` `/farmer/support` `/farmer/land` · **While it grows:** `/farmer/doctor` `/farmer/guardian` `/farmer/signals` `/farmer/update` `/farmer/field3d` · **Harvest and sale:** `/farmer/harvest` `/farmer/machines` `/farmer/sell` `/farmer/hatbazar` `/farmer/truck` · **Help:** `/farmer/help` `/farmer/voice` `/farmer/sms` `/farmer/community` `/farmer/agents` `/farmer/impact` `/farmer/credit` `/farmer/profile` |
| 🏛️ Officer | `/officer` `/officer/triage` `/officer/alerts` `/officer/requests` `/officer/farmers` `/officer/map` `/officer/calls` `/officer/brief` `/officer/land` `/officer/accounts` `/officer/bazar` `/officer/himagar` `/officer/finance` `/officer/exchange` `/officer/radar` `/officer/planting` `/officer/supply` `/officer/receipts` `/officer/devices` `/officer/iot` `/officer/analytics` `/officer/voice` |
| 🛒 Buyer | `/buyer` `/buyer/lots` `/buyer/orders` `/buyer/profile` `/buyer/truck` |
| 🏪 Seller | `/seller` `/seller/orders` `/seller/products` `/seller/fertiliser` `/seller/shop` `/seller/sales` |
| ❄️ Cold store | `/coldstore` `/coldstore/stock-in` `/coldstore/lots` `/coldstore/farmers` `/coldstore/loans` `/coldstore/papers` |
| 🚚 Truck driver | `/driver` `/driver/requests` `/driver/trips` `/driver/earnings` `/driver/papers` |
| 🏦 Bank | `/bank` `/bank/escrow` `/bank/loans` `/bank/ledger` |
| 🇧🇩 Admin | `/admin` `/admin/appoint` |

**Chakra**, the assistant, opens from the green glass ball on every farmer and officer page. It answers in Bangla or
English from the field's own numbers, and asks before it does anything.

## Every screen

Pictures of the live site taken on 30 December 2026 (`npm run photos:readme` takes them again). Click one to open its page.
Farmers, stores, drivers and branches in them are samples.

<details>
<summary><b>🌾 Farmer · 22 screens</b></summary>

<table>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer"><img src="docs/screenshots/app/farmer-home.jpg" alt="Home" /></a><p align="center"><b>Home</b><br /><sub>The season's answer and the next step</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/today"><img src="docs/screenshots/app/today.jpg" alt="Today" /></a><p align="center"><b>Today</b><br /><sub>Water or not, weather and the 14-day plan</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/farm"><img src="docs/screenshots/app/farm.jpg" alt="My field" /></a><p align="center"><b>My field</b><br /><sub>Boundary, soil and the latest satellite pass</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/plan"><img src="docs/screenshots/app/plan.jpg" alt="Season plan" /></a><p align="center"><b>Season plan</b><br /><sub>Eight steps from field to next crop</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/future"><img src="docs/screenshots/app/future.jpg" alt="Field future" /></a><p align="center"><b>Field future</b><br /><sub>Ten years of each rotation</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/support"><img src="docs/screenshots/app/support.jpg" alt="Government support" /></a><p align="center"><b>Government support</b><br /><sub>Programmes matched to the land and crops</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/land"><img src="docs/screenshots/app/land.jpg" alt="Land application" /></a><p align="center"><b>Land application</b><br /><sub>The field's details sent to the upazila office</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/doctor"><img src="docs/screenshots/app/doctor.jpg" alt="Crop doctor" /></a><p align="center"><b>Crop doctor</b><br /><sub>Photo to crop, problem and what to do</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/signals"><img src="docs/screenshots/app/signals.jpg" alt="Field signals" /></a><p align="center"><b>Field signals</b><br /><sub>Rotations compared, with the uncertainty</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/field3d"><img src="docs/screenshots/app/field3d.jpg" alt="Field in 3D" /></a><p align="center"><b>Field in 3D</b><br /><sub>The real boundary, plant spacing and the real sun</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/harvest"><img src="docs/screenshots/app/harvest.jpg" alt="Harvest" /></a><p align="center"><b>Harvest</b><br /><sub>The harvest window and grain drying</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/machines"><img src="docs/screenshots/app/machines.jpg" alt="Hire a machine" /></a><p align="center"><b>Hire a machine</b><br /><sub>By hand, reaper or combine: the cost of each</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/sell"><img src="docs/screenshots/app/sell.jpg" alt="Sell my crop" /></a><p align="center"><b>Sell my crop</b><br /><sub>A fair price against the cost of growing</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/hatbazar"><img src="docs/screenshots/app/hatbazar.jpg" alt="Hat-bazar" /></a><p align="center"><b>Hat-bazar</b><br /><sub>Markets and district prices with their date</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/truck"><img src="docs/screenshots/app/truck-book.jpg" alt="Book a truck" /></a><p align="center"><b>Book a truck</b><br /><sub>Route, vehicle size and fare</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/truck"><img src="docs/screenshots/app/truck-live.jpg" alt="Live trip" /></a><p align="center"><b>Live trip</b><br /><sub>The truck on the map and its arrival time</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/shop"><img src="docs/screenshots/app/krishidokan.jpg" alt="Krishi Dokan" /></a><p align="center"><b>Krishi Dokan</b><br /><sub>Seed, fertiliser and tools from local shops</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/credit"><img src="docs/screenshots/app/credit.jpg" alt="Credit passport" /></a><p align="center"><b>Credit passport</b><br /><sub>A record a bank can read, with every point explained</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/help"><img src="docs/screenshots/app/help.jpg" alt="Help" /></a><p align="center"><b>Help</b><br /><sub>Ask the officer; the nearest office</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/voice"><img src="docs/screenshots/app/voice.jpg" alt="Ask by voice" /></a><p align="center"><b>Ask by voice</b><br /><sub>Bangla voice answers from the field's numbers</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/community"><img src="docs/screenshots/app/community.jpg" alt="Krishi Chatal" /></a><p align="center"><b>Krishi Chatal</b><br /><sub>The farmers' board (sample posts)</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/impact"><img src="docs/screenshots/app/impact.jpg" alt="Your impact" /></a><p align="center"><b>Your impact</b><br /><sub>Water and methane, each marked as an estimate</sub></p></td></tr>
</table>

</details>

<details>
<summary><b>🏛️ Agriculture officer · 16 screens</b></summary>

<table>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer"><img src="docs/screenshots/app/off-home.jpg" alt="Overview" /></a><p align="center"><b>Overview</b><br /><sub>The union at a glance</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/triage"><img src="docs/screenshots/app/off-triage.jpg" alt="Which farms first" /></a><p align="center"><b>Which farms first</b><br /><sub>Every planned farm, worst risk first</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/alerts"><img src="docs/screenshots/app/off-alerts.jpg" alt="Area alerts" /></a><p align="center"><b>Area alerts</b><br /><sub>Weather, disease and price warnings, with a draft SMS</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/requests"><img src="docs/screenshots/app/off-requests.jpg" alt="Farmer requests" /></a><p align="center"><b>Farmer requests</b><br /><sub>Urgent first</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/farmers"><img src="docs/screenshots/app/off-farmers.jpg" alt="Farmers" /></a><p align="center"><b>Farmers</b><br /><sub>Crops, land and water by farmer</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/map"><img src="docs/screenshots/app/off-map.jpg" alt="Area map" /></a><p align="center"><b>Area map</b><br /><sub>Planted crops and requests on the map</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/brief"><img src="docs/screenshots/app/off-brief.jpg" alt="Weekly brief" /></a><p align="center"><b>Weekly brief</b><br /><sub>An AI draft with numbered facts; the officer approves</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/radar"><img src="docs/screenshots/app/off-radar.jpg" alt="Ropon Radar" /></a><p align="center"><b>Ropon Radar</b><br /><sub>Rain onset against transplanting dates</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/exchange"><img src="docs/screenshots/app/off-exchange.jpg" alt="National exchange" /></a><p align="center"><b>National exchange</b><br /><sub>Surplus to shortage by road (simulated)</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/bazar"><img src="docs/screenshots/app/off-bazar.jpg" alt="Hats and bazars" /></a><p align="center"><b>Hats and bazars</b><br /><sub>Markets union by union, with prices</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/himagar"><img src="docs/screenshots/app/off-himagar.jpg" alt="Cold stores" /></a><p align="center"><b>Cold stores</b><br /><sub>Stock, space and licences</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/finance"><img src="docs/screenshots/app/off-finance.jpg" alt="Money and banks" /></a><p align="center"><b>Money and banks</b><br /><sub>Fares, rent and loans in the upazila</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/land"><img src="docs/screenshots/app/off-land.jpg" alt="Land desk" /></a><p align="center"><b>Land desk</b><br /><sub>Applications with their checks</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/accounts"><img src="docs/screenshots/app/off-accounts.jpg" alt="Account checks" /></a><p align="center"><b>Account checks</b><br /><sub>Papers seen before an account opens</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/devices"><img src="docs/screenshots/app/off-devices.jpg" alt="Field devices" /></a><p align="center"><b>Field devices</b><br /><sub>Eight designs, none built yet</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/analytics"><img src="docs/screenshots/app/off-analytics.jpg" alt="Analytics" /></a><p align="center"><b>Analytics</b><br /><sub>Users, orders and the audit log</sub></p></td></tr>
</table>

</details>

<details>
<summary><b>🛒 Buyer · 🏪 Seller · ❄️ Cold store · 🚚 Driver · 🏦 Bank · 🇧🇩 Admin · 20 screens</b></summary>

<table>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/buyer"><img src="docs/screenshots/app/buyer.jpg" alt="Buyer: overview" /></a><p align="center"><b>Buyer: overview</b><br /><sub>Sign in or open a sample</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/buyer/lots"><img src="docs/screenshots/app/buyer-lots.jpg" alt="Buyer: crop lots" /></a><p align="center"><b>Buyer: crop lots</b><br /><sub>Filter by place, crop and price</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/buyer/orders"><img src="docs/screenshots/app/buyer-orders.jpg" alt="Buyer: orders" /></a><p align="center"><b>Buyer: orders</b><br /><sub>Payment held until the delivery code (demo)</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/buyer/truck"><img src="docs/screenshots/app/buyer-truck.jpg" alt="Buyer: truck" /></a><p align="center"><b>Buyer: truck</b><br /><sub>Bring the crop home</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/seller"><img src="docs/screenshots/app/seller.jpg" alt="Seller: overview" /></a><p align="center"><b>Seller: overview</b><br /><sub>Sign in or open a sample</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/seller/products"><img src="docs/screenshots/app/seller-products.jpg" alt="Seller: products" /></a><p align="center"><b>Seller: products</b><br /><sub>Own prices and stock</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/seller/fertiliser"><img src="docs/screenshots/app/seller-fertiliser.jpg" alt="Seller: fertiliser" /></a><p align="center"><b>Seller: fertiliser</b><br /><sub>Never above the government price</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/coldstore"><img src="docs/screenshots/app/cold.jpg" alt="Cold store: overview" /></a><p align="center"><b>Cold store: overview</b><br /><sub>Capacity and stock</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/coldstore/stock-in"><img src="docs/screenshots/app/cold-stockin.jpg" alt="Cold store: crop in" /></a><p align="center"><b>Cold store: crop in</b><br /><sub>Weigh at the gate, print a receipt</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/coldstore/lots"><img src="docs/screenshots/app/cold-lots.jpg" alt="Cold store: lots" /></a><p align="center"><b>Cold store: lots</b><br /><sub>Weight, rent and hash of each lot</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/coldstore/farmers"><img src="docs/screenshots/app/cold-farmers.jpg" alt="Cold store: farmers" /></a><p align="center"><b>Cold store: farmers</b><br /><sub>Who has what in store</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/driver"><img src="docs/screenshots/app/driver.jpg" alt="Driver: overview" /></a><p align="center"><b>Driver: overview</b><br /><sub>How a driver joins</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/driver/requests"><img src="docs/screenshots/app/driver-requests.jpg" alt="Driver: requests" /></a><p align="center"><b>Driver: requests</b><br /><sub>Loads within 80 km</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/driver/trips"><img src="docs/screenshots/app/driver-trips-chat.jpg" alt="Driver: trip" /></a><p align="center"><b>Driver: trip</b><br /><sub>Map and messages, never the delivery code</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/driver/earnings"><img src="docs/screenshots/app/driver-earnings.jpg" alt="Driver: earnings" /></a><p align="center"><b>Driver: earnings</b><br /><sub>Released and held</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/bank"><img src="docs/screenshots/app/bank.jpg" alt="Bank: overview" /></a><p align="center"><b>Bank: overview</b><br /><sub>What a branch sees</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/bank/escrow"><img src="docs/screenshots/app/bank-escrow.jpg" alt="Bank: held fares" /></a><p align="center"><b>Bank: held fares</b><br /><sub>Released on the delivery code</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/bank/loans"><img src="docs/screenshots/app/bank-loans.jpg" alt="Bank: loans" /></a><p align="center"><b>Bank: loans</b><br /><sub>On a hash-checked store receipt</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/bank/ledger"><img src="docs/screenshots/app/bank-ledger.jpg" alt="Bank: money flow" /></a><p align="center"><b>Bank: money flow</b><br /><sub>By kind, month and union</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/admin"><img src="docs/screenshots/app/admin.jpg" alt="Admin" /></a><p align="center"><b>Admin</b><br /><sub>The country on one page</sub></p></td></tr>
</table>

</details>

<details>
<summary><b>🌐 Public pages and games · 11 screens</b></summary>

<table>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/"><img src="docs/screenshots/app/home.jpg" alt="Home" /></a><p align="center"><b>Home</b><br /><sub>Live weather and 25 seasons of change</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/bazar"><img src="docs/screenshots/app/bazar.jpg" alt="Bazar" /></a><p align="center"><b>Bazar</b><br /><sub>Farmers' crops, straight to buyers</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/docs"><img src="docs/screenshots/app/docs.jpg" alt="Docs" /></a><p align="center"><b>Docs</b><br /><sub>The pitch, and the answer check to try yourself</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/business"><img src="docs/screenshots/app/business.jpg" alt="Business" /></a><p align="center"><b>Business</b><br /><sub>Cost per farmer; change the inputs</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/whitepaper"><img src="docs/screenshots/app/whitepaper.jpg" alt="Whitepaper" /></a><p align="center"><b>Whitepaper</b><br /><sub>The system on one page</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/team"><img src="docs/screenshots/app/team.jpg" alt="Team and proof" /></a><p align="center"><b>Team and proof</b><br /><sub>Who built it and who tried it</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/verify"><img src="docs/screenshots/app/verify.jpg" alt="Verify" /></a><p align="center"><b>Verify</b><br /><sub>Is this message really from the office?</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/login"><img src="docs/screenshots/app/login.jpg" alt="Login" /></a><p align="center"><b>Login</b><br /><sub>Eight kinds of account, with samples</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/join"><img src="docs/screenshots/app/join.jpg" alt="Join" /></a><p align="center"><b>Join</b><br /><sub>Open an account, step by step</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farm"><img src="docs/screenshots/app/game-farm.jpg" alt="Harvest Horizon" /></a><p align="center"><b>Harvest Horizon</b><br /><sub>A 3D farm game with seven farmers; also in VR</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/kids"><img src="docs/screenshots/app/game-kids.jpg" alt="Tara and the Dream Fields" /></a><p align="center"><b>Tara and the Dream Fields</b><br /><sub>Learning games for children</sub></p></td></tr>
</table>

</details>

## Measured, not promised

| What | Result |
| --- | --- |
| Automated tests | 1,910 of 1,910 pass (30 Dec 2026) |
| Live AI answers through the number check | 24 of 24 questions, 12 in Bangla and 12 in English (23 Dec 2026) |
| Right passage found first, 65 farmer questions | 60 of 65; in the top three 63 of 65 |
| Crop doctor's first guess on web photos it never saw | mustard 33/34, potato 10/11, mango 33/39, maize 23/33, eggplant 8/12, tomato 25/47, wheat 26/53, banana 12/25, **rice 5/11** |
| Phone model and a second AI name the same problem, 9 crops | right on 28 of 31 photos (26 Dec 2026) |
| Online AI alone on the other crops, held-back government guide photos | sure answers right on 66 of 85; the real problem in the short list on 137 of 169, 27 crops (26 Dec 2026) |
| Phone-size pages without an error; pages that open offline | 11 of 11; 3 of 3 (24 Dec 2026) |
| Cost of one AI answer | Tk 0.33 to 1.57 |

The weak rows are why the crop doctor does not name most diseases on its own. Every number, its command and its date:
[docs/EVIDENCE.md](docs/EVIDENCE.md). **Not measured yet:** any harvest from a field that followed the app.

## How it works

```mermaid
flowchart LR
  A["Open data<br/>NASA, Copernicus, SoilGrids,<br/>BMD, SRDI, FAOSTAT, DAM"] --> B["Engine on the phone<br/>climate, water, soil, money"]
  B --> C["Answer<br/>crop, date, reason"]
  B --> D["AI words it<br/>Gemini and open models"]
  D --> E{"Does every number<br/>and date match?"}
  E -- yes --> F["Farmer reads or hears it"]
  E -- "no: ask once more, then repair" --> D
  C --> F
  D -. "draft in the office's name" .-> G["Officer approves"] --> F
```

- **Engine** ([src/engine/](src/engine/)): pure JavaScript with tests, no AI. FAO-56 water, ICBM soil carbon, 25 seasons of
  NASA POWER weather corrected to station normals, and eight climate models for the 2040s.
- **Answer check** ([src/engine/replyCheck.js](src/engine/replyCheck.js)): refuses invented numbers and dates, spray doses,
  steps with no source and a diagnosis surer than the photo.
- **Crop doctor**: Agros's own models run on the phone for 37 crops; with the farmer's tick a second AI looks at the photo
  without being told the first answer. The case still goes to the officer.
- **Server** ([api/](api/)): AI endpoints, accounts, requests between people, live trips and land applications, on Vercel and
  Postgres, with a hash-chained audit log.

Built with React 19, Vite 6, Tailwind 4, MapLibre, three.js, ONNX Runtime Web and LangGraph.

<details>
<summary><b>Agents, MCP servers, retrieval and data platform in detail</b></summary>

Around that one decision, Agros has working screens from sowing to sale for the Farmer (`#/farmer`), Upazila Officer (`#/officer/exchange`, `#/officer/brief`, `#/officer/sensors`), and Customer/Buyer (`#/buyer`) workflows, plus a live `/docs` module (`#/docs`):

- **Live `/docs` Module (`src/pages/public/Docs.jsx`, `src/engine/liveDocs.js`):** 12-part pitch, the live answer check, what works and what is a demo, measured numbers, inline SVG end-to-end data-flow diagram, API/MCP documentation, team showcase with auto-resized (`160×160`) avatars, Markdown & PDF 1.4 export, and admin visibility controls (`ON` / `OFF (403)` / `Scheduled` date-time windows).
- **Multi-Agent Orchestration (`api/`):**
  - **LangGraph (`api/_answerGraph.js`):** Stateful answer → deterministic `replyCheck` (`R1`–`R3`, `C1`–`C2`) → 1× targeted retry → repair loop.
  - **LangChain Deep Agents (`api/_briefAgent.js`):** Officer Weekly Brief with isolated `StateBackend`, `[f:<id>]` fact citations (`WB1_`–`WB5_`), and mandatory `needsApproval: true` gate.
  - **Google ADK (`api/_adkAgent.js`) & Mastra (`api/_mastraAgent.js`):** `SequentialAgent` and `Mastra` tool-calling pipelines backed by Zod schemas and Q10 cold-chain, spot-vs-storage circuit breaker (`coldChain.js`), and upazila geo engines.
  - **Multi-Model Council & Local ML (`src/engine/chakraCouncil.js`):** Evaluates Gemini, Claude, Hugging Face, Meta, and 4-bit QLoRA fine-tuned Gemma 4 E4B (`notebooks/chakra_llm/make_chakra_llm.py`, served via Ollama as `agros-chakra`), alongside the on-device ONNX Crop Doctor models and WebLLM (`src/engine/chakraNeural.js`).
- **5 Custom MCP Servers (`MCP 2025-06-18`):**
  1. `agros-mcp` (`api/mcp.js` Streamable HTTP & `scripts/mcp/agros-stdio.mjs` stdio — 11 read-only agronomy, DAE BAMIS, DAM price & Q10 tools).
  2. `agros-field-ops-mcp` (`scripts/mcp/agros-ops-mcp.mjs` — 6 post-harvest/credit tools, 3 resources, 2 prompts).
  3. `agros-climate-rag-mcp` (`scripts/mcp/agros-climate-rag-mcp.mjs` — 6 RAG, SRDI OCR, Iceberg, Neo4j Cypher, Vega-Lite & PDF tools).
  4. `agros-weather-flood-mcp` (`scripts/mcp/agros-weather-flood-mcp.mjs` — 3 solar & Bangladesh division/upazila tools).
  5. `agros-escrow-exchange-mcp` (`scripts/mcp/agros-escrow-exchange-mcp.mjs` — 3 Bangla SMS split, hub bid & `/docs` access tools).
  - External servers (`faostat-mcp-server`, NASA `earthdata-mcp`, approval-gated `Kindwise`) route through `api/mcp-gateway.js` and `src/engine/mcpRegistry.js`.
- **Hybrid, Contextual & Semantic RAG:** `buildContextualChunk` + `semanticSplitDocument` (`src/engine/contextualRag.js`), bigram Jaccard deduplication (`src/engine/tokenOptimizer.js`), `int8` `Xenova/multilingual-e5-small` + BM25 (`RRF_K = 60` in `src/engine/semanticSearch.js`), Neon Postgres `pgvector` (`vector(384)` HNSW + GIN `tsvector` in `db/postgres/agros_vector_rag.sql`), and CRAG grading (`src/engine/ragRetrieve.js`).
- **Full Data Lifecycle & AI-DLC:** SRDI Soil Card Bangla/English OCR (`src/engine/soilCardOcr.js`), offline PDF 1.4 generator (`src/engine/pdfReport.js`), Apache Iceberg v2 partitioned lakehouse (`db/lakehouse/agros_iceberg_tables.sql`, `src/engine/lakehouseManifest.js`), Knowledge Graph & Neo4j Cypher (`src/engine/agriGraph.js`, `db/neo4j/agros_graph.cypher`), S3/R2 SHA-256 object storage (`api/_objectStorage.js`), DuckDB/BigQuery analytical views (`db/warehouse/agros_analytics.sql`), declarative Vega-Lite v5 specs (`src/engine/vizSpecs.js`), n8n/Zapier human-approved webhooks, GitHub Spec-Kit (`specs/seed-to-sale-os/`), `docs/MEMORY_BANK.md`, and local tunneling (`scripts/tunnel.sh`).

</details>

<details>
<summary><b>Models and training data</b></summary>

Agros's own models were trained and evaluated on Kaggle and Colab from **78 public datasets, about 216 GB** (measured
15 Dec 2026): 75 crop photo sets and 3 speech sets, each listed in [docs/TRAINING_DATA.md](docs/TRAINING_DATA.md). Size is
not accuracy: the mango model scored 100% on held-back photos and 71% on another farm's.

- **Crop doctor:** eleven crops have a model of their own and 26 more share one network. A model changes only through
  `scripts/ml/promote_doctor.mjs`, and names a disease alone only after 95% on held-back photos *and* on every
  independent field set.
- **Chakra agent:** Gemini and open models answer at the same time and the best checked answer is sent. Agros's own
  fine-tuned models are recorded in [docs/AGROS_LLM.md](docs/AGROS_LLM.md); the Llama version is **not switched on**, because
  it invented a dose in testing.

</details>

## How Agros calculates

No AI does any of this arithmetic: these are fixed formulas in tested JavaScript. Every limit they use, with its source or
the word "assumption", is in [docs/THRESHOLDS.md](docs/THRESHOLDS.md).

### Which crop, and when to plant

Five winter crops, each at three dates (the usual day, two weeks before, two weeks after), are replayed through 25
seasons of weather, and each gets a score out of 100 in which the seasons since 2013 count ([decision.js](src/engine/decision.js)):

$$\text{Score} = 0.30 C + 0.20 W + 0.15 S + 0.15 P + 0.10 R + 0.10 G$$

| Part | How it is worked out |
| --- | --- |
| **C** climate | seasons since 2013 in which no crop limit was broken ÷ all of them × 100. For example, Boro breaks its limit with 3 or more days at 36 °C or hotter on days 75–95 |
| **W** water | 0.6 × how little water the crop needs + 0.4 × how well the farm's water source suits it |
| **S** soil | how well the soil's pH, organic matter and drainage suit the crop |
| **P** profit | 20 + 80 × (net − lowest net) ÷ (highest net − lowest net) |
| **R** rotation | 80 when it is from another crop family than the last crop, 30 when the same, + 20 for a pulse |
| **G** glut | risk that prices drop because everyone harvests together: low 90, medium 55, high 20 |

The farmer's priorities change the weights, which are then rescaled to add up to 1. The answer is **SHIFT** when another crop
scores 15 or more points higher, **ADJUST** when another date scores 10 or more higher, and otherwise **KEEP**.

### Water

| What | Formula | Code |
| --- | --- | --- |
| Water missing from the root zone today (FAO-56) | Dr = Dr(yesterday) − rain + Ks × Kc × ET₀, kept between 0 and TAW | [fieldwater.js](src/engine/fieldwater.js) |
| Water the soil can hold | TAW = (field capacity − wilting point) × root depth × 1000 mm | same |
| When to irrigate | when Dr passes RAW = p × TAW; from there Ks = (TAW − Dr) ÷ (TAW − RAW) | same |
| Boro rice (BRRI's wetting and drying) | irrigate when water is 15 cm below the surface, refill to 5 cm above | same |
| Need for a whole season | Σ Kc × ET₀ − 80% of the rain on days over 5 mm, + about 200 mm puddling for rice; the middle value of 13 seasons | [cropwater.js](src/engine/cropwater.js) |
| Which days to water in the next 14 | stochastic dynamic programming over the forecast: the cheapest plan once rain is allowed to be uncertain | [irrigationPlan.js](src/engine/irrigationPlan.js) |

### Soil and climate

| What | Formula | Code |
| --- | --- | --- |
| Soil carbon over ten years (ICBM) | young carbon decays at 0.8 a year and old at 0.006; 12.5% of straw and 29% of roots become old carbon | [soilfuture.js](src/engine/soilfuture.js) |
| Methane from paddy (IPCC) | 0.85 × water factor × (1 + 0.19 × straw t/ha)^0.59 kg/ha a day; water factor 1 flooded, 0.55 with wetting and drying, 0.54 rainfed; × 27 for CO₂e | same |
| Weather of the 2040s | 2013–2025 days shifted by the change in each of 8 CMIP6 models, run separately | same |
| River flood | the GloFAS forecast against that river cell's own floods since 1997; the 2-year flow is the median of yearly peaks | [riverFlood.js](src/engine/riverFlood.js) |
| Rain onset | first 5-day spell from 15 May as wet as a normal monsoon spell, with no 10-day dry gap in the next 30 days | [scripts/onset/](scripts/onset/) |

### Money, land and transport

| What | Formula | Code |
| --- | --- | --- |
| Profit | yield × (price − full cost of growing) | [economics.js](src/engine/economics.js) |
| Fertiliser | BARC 2024 nutrient guide × soil fertility factor × area, at the government's price | [barcFrg2024.js](src/engine/barcFrg2024.js) |
| Field area | equal-area projection of the boundary, then the shoelace formula; sides by Vincenty on WGS84 | [landgeom.js](src/engine/landgeom.js) |
| Truck fare | road km × 7 t × USD 0.095 a tonne-km × Tk 122.032; range USD 0.06 to 0.12 | [truckBooking.js](src/engine/truckBooking.js) |
| Arrival time | the truck's own speed blended with a cited 19 km/h, shown with a ±25% range | [truckTracking.js](src/engine/truckTracking.js) |
| Credit passport, out of 100 | records 20, plan 10, delivered trade 20, repaid loans 25, mobile-money months 15, soil test 10. Agros's own rule of thumb, not a validated credit model | [creditPassport.js](src/engine/creditPassport.js) |
| Surplus to shortage | minimum-cost maximum flow over the national road graph | [exchange.js](src/engine/exchange.js) |
| Whom to visit this week | a QUBO solved by simulated annealing on the phone | [visitQubo.js](src/engine/visitQubo.js) |

### Checking the AI

| What | Rule | Code |
| --- | --- | --- |
| Finding the right passage | keyword (BM25) and meaning (embedding) ranks joined: Σ 1 ÷ (60 + rank) | [semanticSearch.js](src/engine/semanticSearch.js) |
| Every AI answer | each number, date and medicine must be in the data it was given: one retry, then the wrong sentence is dropped | [replyCheck.js](src/engine/replyCheck.js) |
| Photo of a sick crop | named without an officer only after 95% on held-back photos **and** 95% of sure answers on every independent field set | [cropModels.js](src/engine/cropModels.js) |

## Data

Fourteen satellite, weather, soil and market sources, all public.

<details>
<summary><b>Every dataset, with its scale and its limit</b></summary>

From [docs/EVIDENCE.md](docs/EVIDENCE.md), which also lists the model assumptions and validation results. *Kind*: **SAT** observed by satellite · **STATION** weather station · **MODEL** model estimate · **RECORD** published record.

| Dataset | Kind | Used for | Years | Scale | Limit |
| --- | --- | --- | --- | --- | --- |
| NASA POWER daily (Tmax, Tmin, rain, humidity) | MODEL (MERRA-2 + satellites) | all season and rotation calculations | 2001–2026 | ~50 × 60 km | the upazila's weather, not the field's; corrected to BMD normals |
| GPM IMERG daily rain | SAT | monsoon onset; check on POWER rain | 2001–2026 | ~11 km | small storms missed or overstated |
| NASA NEX-GDDP-CMIP6 (8 models, SSP2-4.5 / SSP5-8.5) | MODEL | the climate change applied on `/farmer/signals` (SSP2-4.5) | 2041–2050 | ~25 km | models disagree; each is run separately |
| MODIS MOD13Q1 NDVI per field | SAT | stressed and bare seasons | 2001–2026 | 250 m | the field and its neighbours |
| Landsat WELD NDVI | SAT | Rabi greenness a generation ago | 1988–2001 | 30 m | a different sensor; only clear changes are read |
| MODIS monthly NDVI and LST, MERRA-2 evaporation | SAT / MODEL | regional trends | 2001–2026 | ~5–50 km | area averages |
| GRACE / GRACE-FO mascons | SAT | water stored under the region | 2002–2022 | hundreds of km | **a regional average, not a well or a field** |
| SMAP L4 root-zone soil moisture | MODEL (satellite assimilated) | this month's soil water | 2015–2026 | 9 km | cell average |
| SRTM + ASTER GDEM terrain | SAT | water standing, erosion | 2000–2013 | 30 m | sees crop and tree tops |
| NASA SEDAC population and elevation | RECORD | upazila context | 2020 | ~1 km | summary |
| Copernicus Sentinel-2 L2A | SAT | the field's green curve and starting rotation | 2025–2026 | 10 m | cloud gaps; crop name inferred |
| Copernicus Sentinel-1 RTC radar | SAT | Aman transplanting date | 2017–2026 | ~40 m | upazila median |
| ISRIC SoilGrids 2.0 (0–30 cm) | MODEL | soil carbon, pH, texture | 2020 map | 250 m | **a model estimate, not a soil test** |
| BMD station normals, SRDI fertiliser guides, FAOSTAT yields, DAM prices, BBS census | STATION / RECORD | correction, doses, yields, prices | varies | station / union / national | the nearest station, the union's typical soil, national averages |

Every number in the app carries one of these kinds as a label, and the register behind them is [src/engine/provenance.js](src/engine/provenance.js). The full source list, with fetch dates, is [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

</details>

<details>
<summary><b>The challenge statement, line by line</b></summary>

| The challenge asks for | Where Agros answers it |
| --- | --- |
| A decision tool for crop rotation | `/farmer/signals` compares the best rotations for the field; `/farmer/plan` turns it into this season's step |
| NASA Earth observations | the 14 datasets above; listed with scale and limit in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) and [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Local soil information | SoilGrids per union and per field, SRDI doses, the farmer's own soil test (`/farmer/farm`) |
| Crop characteristics | the regional crops' duration, sowing windows, FAO-56 Kc, heat / cold / rain thresholds and residue in [src/engine/crops.js](src/engine/crops.js); the rules are in [docs/THRESHOLDS.md](docs/THRESHOLDS.md) |
| Farmer priorities and constraints | priority re-weighting; crops that need a power tiller, labour, a vegetable market or retting water leave the plan with the reason |
| Why, evidence, benefits, gaps and risks | the **why** card of every strategy ([src/engine/briefs.js](src/engine/briefs.js)) |
| Soil health over time | ICBM soil carbon and the NRCS principles for ten years; the months the field is under crop, straw or bare |
| Shifting temperatures and rainfall | 25 seasons of change on `/` and `/farmer/plan`; rain onset on `/officer/radar` |
| Water | FAO-56 irrigation per rotation, AWD for Boro, POWER root-zone wetness since 2002, GRACE and SMAP |
| Explaining the science and combining scales | the source label on every number, the glossary, and [docs/EVIDENCE.md](docs/EVIDENCE.md) (sources checked against each other) |
| Long-term resilience | the 40-run NEX-GDDP-CMIP6 × FAOSTAT ensemble |
| Reaching farmers | Bangla first, voice ([docs/VOICE.md](docs/VOICE.md)), 70-character SMS mode, works offline after the first visit |

</details>

## What is real and what is a sample

| | Real | Sample |
| --- | --- | --- |
| Weather, rain, climate projections | NASA POWER, IMERG, BMD normals, CMIP6 | — |
| Satellite views | Sentinel-1/2, MODIS, Landsat, GRACE, SMAP | — |
| Soil | SoilGrids (a model estimate, labelled so), SRDI guides | the farmer's soil-test entries in the demo |
| Prices, yields, census | DAM, FAOSTAT, BBS | — |
| Places and boundaries | real upazilas, unions and field coordinates | the demo's field outlines (labelled "sample boundary") |
| People | the named officer in `docs/REVIEW_LOG.md`, who agreed to be named | every farmer, request, plan and message |

Nothing is invented to look better: [docs/USER_TESTING.md](docs/USER_TESTING.md) and [docs/REVIEW_LOG.md](docs/REVIEW_LOG.md) record only real sessions, and every claim in [docs/SUBMISSION.md](docs/SUBMISSION.md) and [docs/EVIDENCE.md](docs/EVIDENCE.md) points to a file or a script.

## For judges

<details open>
<summary><b>The six criteria, with evidence and with what is missing</b></summary>

Every row points to something you can open or run. The last column says what is not there yet, because a judge will
ask.

| Criterion (weight) | What Agros shows | Open or run | Not there yet |
| --- | --- | --- | --- |
| **Innovation** (20%) | One field's crop and sowing date replayed through 25 seasons of NASA weather; every AI number checked against the calculation before it is shown; Sentinel-1 radar transplanting dates against GPM rain onset; a crop doctor that says "not sure" below its measured cut-off; officer advice signed as W3C Verifiable Credentials | `/farmer/plan`, Chakra (header), `/officer/radar`, `/farmer/doctor`, `/verify` | Known methods combined in a new way, not new science |
| **Technical Execution** (20%) | 1,910 automated tests, all passing on 30 December 2026; own models trained and evaluated on 78 public datasets (about 216 GB, [docs/TRAINING_DATA.md](docs/TRAINING_DATA.md)); measured evaluations (retrieval 60/65 first, 63/65 top three; live AI answers 24/24 pass the number check; red-line block 17/17); offline PWA (3/3 pages offline) and Android build; LangGraph answer graph, Deep Agents brief, MCP servers | `npm test`, `npm run evidence`, [docs/EVIDENCE.md](docs/EVIDENCE.md) | Field photo models are modest (tomato: 58% overall on field photos, 84% on the photos it answers); the harvest model does not beat its crop-only floor (reported as measured) |
| **Business Model + Global Readiness** (20%) | Free for farmers; upazila offices, programmes and consent-gated API customers to test; one AI answer measured at Tk 0.33–1.57, about Tk 11–35 a farmer a season with SMS; the engine runs in the browser on free, global public data | `/business` (change the inputs yourself), [docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md) | No paying customer; the Dhamrai pilot letter is a draft until signed ([docs/pilot/PILOT_LOI_DHAMRAI_DRAFT.md](docs/pilot/PILOT_LOI_DHAMRAI_DRAFT.md)); how many answers a farmer needs in a season is still an assumption |
| **Real-World Impact + Ethical AI** (20%) | Officer rule review (Boro heat limit moved to 36 °C on his advice); Dhamrai office received stamp (13 Dec 2026); four agronomy faculty and farmers using the app in the field (photos on `/team`); every number labelled with its source; officer approval before anything is sent; red-team suite and threat model; no AI doses; bias measured by language, crop and place, and published where it is weak (`/business`) | `/team`, [docs/REVIEW_LOG.md](docs/REVIEW_LOG.md), [docs/USER_TESTING.md](docs/USER_TESTING.md), [docs/ETHICAL_AI.md](docs/ETHICAL_AI.md), [docs/AGENTIC_THREAT_MODEL.md](docs/AGENTIC_THREAT_MODEL.md) | No season-long field trial yet; sessions are team-reported |
| **Scalability + NRB Collaboration** (10%) | A new upazila is a data run, a new language a column; every one of 495 upazilas on the national road graph; NRB member (London) on research, development and architecture | `/officer/exchange`, `/team`, [docs/CLOUDCAMP_CONGRESS.md](docs/CLOUDCAMP_CONGRESS.md) | Accounts, requests between people and live trips run on the server; the shared message and plan boards are still switched off there; the NRB member's own write-up ([docs/pilot/NRB_CONTRIBUTION_FORM.md](docs/pilot/NRB_CONTRIBUTION_FORM.md)) |
| **Presentation** (10%) | One farmer, one field, one decision, three minutes, online and offline | [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), [docs/JUDGE_QA.md](docs/JUDGE_QA.md) | — |

</details>

<details>
<summary><b>Judging Agros with an AI agent</b></summary>

The app is a single-page React app with hash routes, so a fetcher that does not run JavaScript sees an empty shell.
Everything an agent needs is also available as plain text, JSON or a live endpoint:

| What | Where | Kind |
| --- | --- | --- |
| Index for language models | [/llms.txt](https://agroscongress.vercel.app/llms.txt) | text |
| README, entry sheet, evidence, judge Q&A, ethics in one file | [/llms-full.txt](https://agroscongress.vercel.app/llms-full.txt) | text |
| Summary with every role's screenshot | [/judges.html](https://agroscongress.vercel.app/judges.html) | HTML, no JavaScript |
| Agent card: endpoints, MCP tools, agents, links | [/.well-known/agent-card.json](https://agroscongress.vercel.app/.well-known/agent-card.json) | JSON |
| Agros as an MCP server (eleven read-only tools) | `POST https://agroscongress.vercel.app/api/mcp` | JSON-RPC 2.0, MCP 2025-06-18 |
| What is live: AI keys, rate-limit store, database | [/api/health](https://agroscongress.vercel.app/api/health) | JSON, booleans only |
| Every measured number and the command behind it | [docs/EVIDENCE.md](docs/EVIDENCE.md), raw [docs/evidence/measured.json](docs/evidence/measured.json) | Markdown, JSON |
| The training datasets and their sizes | [docs/TRAINING_DATA.md](docs/TRAINING_DATA.md), raw [docs/evidence/training_data.json](docs/evidence/training_data.json) | Markdown, JSON |
| How every coding agent should work in this repo | [AGENTS.md](AGENTS.md) | Markdown |

Three checks an agent can run itself:

```bash
# 1. Ask the live MCP server what it can do, then call a tool
curl -s https://agroscongress.vercel.app/api/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
curl -s https://agroscongress.vercel.app/api/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_dhaka_market_prices","arguments":{}}}'

# 2. See what is switched on in production
curl -s https://agroscongress.vercel.app/api/health

# 3. From a clone: run every test and rebuild the measured numbers
npm install && npm test && npm run evidence
```

What to weigh, in one line each: numbers come from tested engine code, never from a language model; every AI answer
is checked against the data it was sent ([src/engine/replyCheck.js](src/engine/replyCheck.js)) and repaired before it
is shown; anything sent in an office's name needs an officer's approval; sample people and businesses are marked DEMO;
field outcomes have not been measured yet.

</details>

More: [submission kit](docs/SUBMISSION.md) · [judge Q&A](docs/JUDGE_QA.md) · [business model](docs/BUSINESS_MODEL.md) ·
[ethics](docs/ETHICAL_AI.md) · [threat model](docs/AGENTIC_THREAT_MODEL.md) · [design in Figma](https://www.figma.com/design/tALeKIsKPsBhH6BHzcRgVL)

## What people said

Team-reported sessions, written up in [docs/USER_TESTING.md](docs/USER_TESTING.md):

- **4 November 2026, Dhamrai**: five farmers used the app; the Upazila Agriculture Officer went through it and rated it 100 out of 100; three people played the farm game and two children the kids' game. Tasks and timings were not recorded, so that session is reported as what it is.
- **12 November 2026, Dhamrai**: three farmers and a Sub-Assistant Agriculture Officer used the app; their answers are recorded in their own words. The same day the Upazila Agriculture Officer reviewed the crop rules by phone.

- **12 November 2026, Kulla block SAAO**: asked for colour icons for each threat and voice guidance for older
  farmers; both are now on the farmer's risk card.
- **13 December 2026, Dhamrai Upazila Agriculture Office**: received the team's review letter and stamped it; four
  agronomy faculty reviewed the app on a phone, and farmers and a cold-store owner used it (photos on
  [the team page](https://agroscongress.vercel.app/#/team)).

The in-app test kit (`/testkit`) records the next sessions with consent first, timings and an export, so later claims can be traced.

## Run it yourself

The app builds on Node 18; the full tests and the server parts need Node 20 or newer.

```bash
git clone https://github.com/razibr246/Agros.git
cd Agros
npm install
npm run dev        # http://localhost:5173, no key needed
npm test           # every test suite
npm run build      # dist/, works on any static host
npm run evidence   # measures the numbers in docs/EVIDENCE.md again
```

AI answers, voice and accounts need keys in `.env.local`; [.env.example](.env.example) lists them, and none is ever
committed. Deployment: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). MCP servers: [docs/MCP.md](docs/MCP.md). Generated data is never edited by
hand: change its script and run it again ([scripts/README.md](scripts/README.md)).

## Folder structure

```text
Agros/
├── src/                    the app (React 19)
│   ├── App.jsx             every route
│   ├── store.jsx           the chosen farmer, field and season
│   ├── engine/             all calculations: pure functions, each with tests, no AI
│   ├── pages/              farmer/ · officer/ · buyer/ · admin/ · public/
│   ├── layouts/            the frame of each panel
│   ├── components/         shared parts: chakra/ · doctor/ · fields/ · map/ · truck/ ...
│   ├── data/               committed data: climate/ water/ soil/ radar/ market/ knowledge/ models/ ...
│   ├── accounts/ auth/     sign-in, inbox between people
│   ├── supply/ shop/ land/ cold stores and trucks, Krishi Dokan, land applications
│   ├── ai/ voice/ radar/   phone models, Bangla voice and SMS, rain onset
│   └── game/               Harvest Horizon and Tara and the Dream Fields
├── api/                    the server: AI answers, accounts, requests, live trips (Vercel functions)
├── public/                 files served as they are: phone models, photos, icons, offline worker
├── db/                     postgres/ · postgis/ · neo4j/ · warehouse/ · lakehouse/
├── scripts/                fetch/ · build/ · eval/ · check/ · learn/ · bot/ · photos/ · db/
├── notebooks/              model training on Kaggle, Colab or an own GPU
├── docs/                   documents; index in docs/README.md
│   ├── pilot/ events/      letters and forms · papers of earlier events
│   ├── evidence/           raw measured numbers
│   └── screenshots/        the pictures on this page
├── tests/e2e/              whole-app tests (unit tests sit beside their code)
├── deploy/                 Docker and Kubernetes
├── firmware/ native/       field devices (ESP32) · Rust compiled to WebAssembly
├── services/voice-agent/   the phone voice agent, a project of its own
├── workflows/n8n/ tools/   automations · maintenance agents
├── specs/ video/           written specification · the pitch video
└── AGENTS.md               the guide for every developer and coding agent
```

<details>
<summary><b>What each folder does, in detail</b></summary>

| Path | What is there |
| --- | --- |
| [src/engine/](src/engine/) | the pure engine: climate, decision, rotation, `soilfuture.js` (ten-year rotation futures), water, support, provenance, AI reply checks, call notes, field geometry |
| [src/pages/](src/pages/) | farmer, officer and public pages; routes in [src/App.jsx](src/App.jsx) |
| [src/components/](src/components/) | shared UI, charts, maps, the Chakra Agent, the guided tours |
| [src/data/](src/data/) | committed datasets by kind (`climate/`, `water/`, `soil/`, `radar/`, `fields/`, `market/`, `support/`, `models/`); [src/data/README.md](src/data/README.md) |
| [src/game/](src/game/) | Harvest Horizon and Tara and the Dream Fields (pure simulations plus three.js scenes) |
| [src/voice/](src/voice/) | the voice and SMS brain, answering from the same engine numbers |
| [scripts/](scripts/) | fetch, build, onset, photo and training scripts; [scripts/README.md](scripts/README.md) |
| [api/](api/) | Vercel functions (AI endpoints with key pool and rate limits, LangGraph, Deep Agents, Google ADK, Mastra, R2/S3 object storage, MCP Streamable HTTP) |
| [db/](db/) | SQL & graph schemas: `postgres/` (`agros_platform.sql`, `agros_vector_rag.sql` pgvector HNSW + GIN), `postgis/`, `neo4j/`, `warehouse/` (DuckDB/BigQuery views), `lakehouse/` (Apache Iceberg v2) |
| [specs/](specs/) | GitHub Spec-Kit artifacts (`specs/seed-to-sale-os/spec.md`, `plan.md`, `tasks.md`) |
| [docs/](docs/) | [EVIDENCE](docs/EVIDENCE.md) · [DATA_SOURCES](docs/DATA_SOURCES.md) · [THRESHOLDS](docs/THRESHOLDS.md) · [RADAR](docs/RADAR.md) · [VOICE](docs/VOICE.md) · [SECURITY](docs/SECURITY.md) · [MEMORY_BANK](docs/MEMORY_BANK.md) · [REVIEW_LOG](docs/REVIEW_LOG.md) · [USER_TESTING](docs/USER_TESTING.md) · [SUBMISSION](docs/SUBMISSION.md) · [pilot/](docs/pilot/) · [events/](docs/events/) · [DEMO_SCRIPT](docs/DEMO_SCRIPT.md) · [CHANGELOG](docs/CHANGELOG.md) |
| [public/radar/](public/radar/) | the original Ropon Radar prototype (Apache-2.0) |
| [public/](public/) | static files: phone models (`models/doctor/`), `llms.txt`, `llms-full.txt`, `judges.html`, `.well-known/agent-card.json` |
| [notebooks/](notebooks/) | Colab and Kaggle training: crop doctor, harvest models, Chakra LLM fine-tune, speech; map in [notebooks/README.md](notebooks/README.md) ([docs/TRAINING_DATA.md](docs/TRAINING_DATA.md)) |
| [services/voice-agent/](services/voice-agent/) | the separate voice agent project, with its own [AGENTS.md](services/voice-agent/AGENTS.md) |
| [tests/e2e/](tests/e2e/) | end-to-end tiers (features, boundaries, combinations, scenarios) |
| [firmware/](firmware/) | six ESP32 sketches: field node, field station, gateway, grain guard, handheld and water valve. Compiled in a simulator; **none has been tested on hardware** ([docs/FIELD_DEVICES.md](docs/FIELD_DEVICES.md)) |
| [native/](native/) | `visit-anneal`: the officer visit planner's annealing in Rust |
| [tools/](tools/), [workflows/](workflows/) | maintenance agents and data refresh; n8n workflow |
| [video/presentation/](video/presentation/) | the pitch video project (Remotion); every claim traced to the repo |

</details>

## Limits and what is still missing

- **No field trial.** Nobody has yet harvested a field that followed the app. The Dhamrai sessions are team-reported.
- **Weather and soil are estimates.** NASA POWER is about 50 km wide and SoilGrids 250 m; neither measures the farmer's field.
- **Photos are hard.** The crop doctor is right first time on fewer than half of the web photos of rice, wheat and banana.
- **Few rules are reviewed.** An officer reviewed the rules of three crops; the rest are published starting values
  ([docs/REVIEW_LOG.md](docs/REVIEW_LOG.md)).
- **SMS needs a gateway.** Without one connected, a mobile number is confirmed on Telegram or by the office's call, and an
  unconfirmed number says so. The shared message and plan boards are off on the live site.
- **Supply desks are partly a demo.** Sample stores, drivers and branches are marked DEMO and stay in the browser.
- **Automatic updates are paused** since 30 December 2026. Live forecasts and satellite passes still load by themselves;
  saved prices and climate files stay as they were that day until someone runs `bash scripts/refresh-data.sh`.
- **No paying customer and no signed pilot.** The Dhamrai letter is a draft until the office signs it.

## Contributors

Team Doom ([team page](https://agroscongress.vercel.app/#/team)):

| | Name | Role |
| --- | --- | --- |
| <img src="public/team/lead.webp" width="64" /> | **Razib Miah** ([@razibr246](https://github.com/razibr246)) | Team leader · developer · AI/ML engineer |
| <img src="public/team/rakibul.webp" width="64" /> | **Md. Rakibul Islam** ([@Rakibul-Rakib1](https://github.com/Rakibul-Rakib1)) | Researcher & IoT · project lead |
| <img src="public/team/lamia.webp" width="64" /> | **Lamia Akter Sharifa** | Product / UX designer |
| <img src="public/team/anika.webp" width="64" /> | **Anika Anzum Autoshie** | Presenter · video editor |
| <img src="public/team/toufiq.webp" width="64" /> | **Mir Toufiq Ahmed** | Agriculture student · domain expert · field research |
| <img src="public/team/nrb-london.webp" width="64" /> | **Md Muddaser Fayaz Minhaj** | Researcher & developer · NRB, London |

Want to help? Start with [CONTRIBUTING](.github/CONTRIBUTING.md). Found a security problem? See [SECURITY](.github/SECURITY.md).

## Licence and attribution

- Application code: [MIT](LICENSE). Ropon Radar prototype in `public/radar/`: [Apache-2.0](public/radar/LICENSE). Rigged people in `public/models/people/`: CC0 ([LICENSE.md](public/models/people/LICENSE.md)); the MakeHuman-built farmers in `public/models/folk/` carry their own [LICENSE.md](public/models/folk/LICENSE.md).
- NASA data courtesy of NASA Earth Science, NASA POWER, NASA GIBS and Earthdata; contains modified Copernicus Sentinel data (2017–2026); soil from ISRIC – World Soil Information (SoilGrids 2.0); yields from FAOSTAT; Bangladesh records from BMD, SRDI, DAM and BBS. Each dataset keeps its own terms; see [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

<div align="center"><sub>Started at NASA Space Apps 2026, built for the CloudCamp Congress AI Builder competition by Team Doom, for the farmers who feed Bangladesh.</sub></div>
