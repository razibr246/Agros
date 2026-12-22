// Production Marketplace, Orders, Escrow, Direct Chat & Reviews API (1M-10M scale):
//   GET  /api/market?health=1
//   GET  /api/market?op=lots&district=...&crop=...&cursor=...
//   GET  /api/market?op=orders
//   POST /api/market { op: 'publish_lot' | 'send_message' | 'place_order' | 'confirm_delivery' | 'submit_review' | 'log_call' }
import { randomInt } from 'node:crypto';
import { parseBody } from './_body.js';
import { consumeRateLimit } from './_rateLimit.js';
import {
  missingPlatformConfig,
  verifyPlatformToken,
  sqlClient,
  redisCacheGet,
  redisCacheSet,
  getCacheVersion,
  bumpCacheVersion,
  setSecurityHeaders,
  attachRequestId,
  encodeCursor,
  decodeCursor,
  verifyAuditChain,
  appendAuditLog,
  newEntityId,
  safeEqualHex,
  sha256Hex,
  sendErr,
  cleanText,
} from './_platform.js';
import { tierPrice } from '../src/engine/farmerMarket.js';

export function makeMarketHandler({
  env = process.env,
  sql: sqlIn,
  verify = verifyPlatformToken,
  rateLimit = consumeRateLimit,
  cacheGet = redisCacheGet,
  cacheSet = redisCacheSet,
  getVer = getCacheVersion,
  bumpVer = bumpCacheVersion,
} = {}) {
  return async function handler(req, res) {
    setSecurityHeaders(res);
    attachRequestId(req, res);
    const missing = missingPlatformConfig(env);
    if (req.method === 'GET' && req.query?.health) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ mode: missing.length ? 'demo' : 'live', missing });
    }
    if (missing.length) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 503, 'Marketplace API is not live on this server yet.', 'বাজার সার্ভিস এখনো লাইভ নয়।');
    }
    if (!['GET', 'POST'].includes(req.method)) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 405, 'Method not allowed.');
    }

    const limit = await rateLimit(
      req,
      req.method === 'GET'
        ? { scope: 'market_read', limit: 240, windowSeconds: 60 }
        : { scope: 'market_write', limit: 40, windowSeconds: 60 },
      env,
    );
    if (!limit.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, limit.status ?? 429, 'Too many requests; try again shortly.', 'অনেক বেশি অনুরোধ; একটু পরে চেষ্টা করুন।');
    }

    const sql = sqlIn ?? sqlClient(env.DATABASE_URL);

    try {
      // Public keyset-paginated active harvest lots
      if (req.method === 'GET' && (req.query?.op === 'lots' || !req.query?.op)) {
        const district = cleanText(req.query?.district || 'all', 40).toLowerCase();
        const upazila = cleanText(req.query?.upazila || 'all', 40).toLowerCase();
        const crop = cleanText(req.query?.crop || 'all', 40).toLowerCase();
        const maxPrice = Math.max(10, Math.min(5000, Number(req.query?.maxPrice) || 500));
        const cursor = cleanText(req.query?.cursor || '', 80);
        const limitN = Math.max(1, Math.min(50, Number(req.query?.limit) || 30));

        const ver = await getVer('lots', env);
        const cacheKey = `agros:lots:v${ver}:${district}:${upazila}:${crop}:${maxPrice}:${cursor}:${limitN}`;
        const cached = await cacheGet(cacheKey, env);
        if (cached) {
          res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
          return res.status(200).json(cached);
        }

        const params = [maxPrice];
        const where = ["quantity_kg > 0", "status IN ('available', 'pooled')", 'farm_gate_price_tk <= $1'];
        if (district !== 'all') {
          params.push(district);
          where.push(`district_id = $${params.length}`);
        }
        if (upazila !== 'all') {
          params.push(upazila);
          where.push(`upazila_id = $${params.length}`);
        }
        if (crop !== 'all') {
          params.push(crop);
          where.push(`crop_id = $${params.length}`);
        }
        const cur = decodeCursor(cursor);
        if (cur) {
          params.push(cur.ts, cur.id);
          where.push(`(updated_at, id) < ($${params.length - 1}::timestamptz, $${params.length})`);
        }
        params.push(limitN);

        const rows = await sql(
          `SELECT * FROM agros_harvest_lots WHERE ${where.join(' AND ')} ORDER BY updated_at DESC, id DESC LIMIT $${params.length}`,
          params,
        );
        const last = rows[rows.length - 1];
        const payload = { lots: rows, nextCursor: rows.length === limitN && last ? encodeCursor(last.updated_at, last.id) : null };
        await cacheSet(cacheKey, payload, 20, env);
        res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
        return res.status(200).json(payload);
      }

      // Authenticated endpoints
      res.setHeader('Cache-Control', 'no-store');
      const sub = await verify(req, env);
      if (!sub) return sendErr(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');

      if (req.method === 'GET' && req.query?.op === 'orders') {
        const rows = await sql(
          'SELECT id, lot_id, buyer_sub, farmer_sub, buyer_name, buyer_upazila, quantity_kg, unit_price_tk, delivery_tier, delivery_cost_tk, total_tk, farmer_share_pct, escrow_status, pipeline_step, origin_qr_scanned, destination_qr_scanned, buyer_rating, buyer_review, created_at FROM agros_orders WHERE buyer_sub = $1 OR farmer_sub = $1 ORDER BY created_at DESC LIMIT 100',
          [sub],
        );
        return res.status(200).json({ orders: rows });
      }

      if (req.method === 'GET' && req.query?.op === 'audit') {
        const [off] = await sql('SELECT upazila_id FROM agros_officers WHERE sub = $1 AND active = TRUE', [sub]);
        if (!off) return sendErr(res, 403, 'Only verified agriculture officers can inspect audit chains.');
        const entityType = cleanText(req.query.entityType, 40);
        const entityId = cleanText(req.query.entityId, 80);
        if (!entityType || !entityId) return sendErr(res, 400, 'entityType and entityId required.');
        const chainRows = await sql(
          'SELECT seq, entity_type, entity_id, actor_sub, actor_role, action, payload_sha256, prev_sha256, chain_sha256, created_at FROM agros_audit_log WHERE entity_type = $1 AND entity_id = $2 ORDER BY seq ASC',
          [entityType, entityId],
        );
        return res.status(200).json({ integrity: verifyAuditChain(chainRows), entries: chainRows });
      }

      const [me] = await sql('SELECT sub, role, name_en, name_bn, district_id, district_bn, district_en, upazila_id, upazila_bn, upazila_en, verified_officer FROM agros_users WHERE sub = $1', [sub]);
      if (!me) return sendErr(res, 403, 'Create your user account first.', 'আগে অ্যাকাউন্ট খুলুন।');

      const body = parseBody(req.body);
      if (!body.ok) return sendErr(res, 400, 'Malformed JSON.');
      const { op } = body.value;

      if (op === 'publish_lot') {
        if (me.role !== 'farmer') return sendErr(res, 403, 'Only farmers can publish harvest lots.', 'শুধু কৃষক ফসলের লট প্রকাশ করতে পারেন।');
        const cropId = cleanText(body.value.cropId, 40).toLowerCase();
        const cropEn = cleanText(body.value.cropEn, 80);
        const cropBn = cleanText(body.value.cropBn || cropEn, 80);
        const quantityKg = Math.round(Number(body.value.quantityKg) || 0);
        const priceTk = Math.round(Number(body.value.farmGatePriceTk) || 0);
        const grade = ['A', 'B', 'C'].includes(body.value.grade) ? body.value.grade : 'A';
        const storageType = ['farm-gate', 'union-hub', 'cold-storage'].includes(body.value.storageType) ? body.value.storageType : 'farm-gate';
        if (!cropId || !cropEn || quantityKg < 10 || priceTk < 5) {
          return sendErr(res, 400, 'Invalid lot details (crop, quantity >= 10 kg, price >= 5 Tk).');
        }
        const id = newEntityId(`LOT-${me.upazila_id.toUpperCase().slice(0, 3)}`);
        const provenanceHash = sha256Hex({ id, farmerSub: sub, cropId, quantityKg, priceTk, at: new Date().toISOString() });
        const shelfLifeHours = Math.max(12, Math.min(8760, Number(body.value.shelfLifeHours) || 720));

        const [lot] = await sql(
          `INSERT INTO agros_harvest_lots (
            id, farmer_sub, farmer_name_bn, farmer_name_en, district_id, district_bn, district_en,
            upazila_id, upazila_bn, upazila_en, crop_id, crop_bn, crop_en, quantity_kg, grade,
            harvest_date, shelf_life_hours, farm_gate_price_tk, traditional_retail_tk, pesticide_safe,
            verified_by_officer, storage_type, provenance_hash
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,CURRENT_DATE,$16,$17,$18,TRUE,$19,$20,$21)
          RETURNING *`,
          [id, sub, me.name_bn, me.name_en, me.district_id, me.district_bn, me.district_en, me.upazila_id, me.upazila_bn, me.upazila_en, cropId, cropBn, cropEn, quantityKg, grade, shelfLifeHours, priceTk, Math.round(priceTk * 1.65), Boolean(me.verified_officer), storageType, provenanceHash],
        );
        await appendAuditLog(sql, { entityType: 'lot', entityId: id, actorSub: sub, actorRole: me.role, action: 'publish_lot', payload: { cropId, quantityKg, priceTk } });
        await bumpVer('lots', env);
        return res.status(201).json({ lot });
      }

      if (op === 'send_message') {
        const lotId = cleanText(body.value.lotId, 60);
        const text = cleanText(body.value.text, 900);
        if (!lotId || !text) return sendErr(res, 400, 'lotId and text are required.');
        const [lot] = await sql('SELECT id FROM agros_harvest_lots WHERE id = $1', [lotId]);
        if (!lot) return sendErr(res, 404, 'Harvest lot not found.');
        const msgId = newEntityId('lm');
        const rawOfferPrice = body.value.offerPriceTk !== undefined && body.value.offerPriceTk !== null ? Number(body.value.offerPriceTk) : null;
        const rawOfferQty = body.value.offerQtyKg !== undefined && body.value.offerQtyKg !== null ? Number(body.value.offerQtyKg) : null;
        if (rawOfferPrice !== null && (!Number.isFinite(rawOfferPrice) || rawOfferPrice <= 0 || rawOfferPrice > 100000)) {
          return sendErr(res, 400, 'Invalid offerPriceTk.');
        }
        if (rawOfferQty !== null && (!Number.isFinite(rawOfferQty) || rawOfferQty <= 0 || rawOfferQty > 1000000)) {
          return sendErr(res, 400, 'Invalid offerQtyKg.');
        }
        const offerPriceTk = rawOfferPrice !== null ? Math.round(rawOfferPrice) : null;
        const offerQtyKg = rawOfferQty !== null ? Math.round(rawOfferQty) : null;
        const [msg] = await sql(
          `INSERT INTO agros_lot_messages (id, lot_id, sender_sub, sender_name, sender_role, body, offer_price_tk, offer_qty_kg)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
          [msgId, lotId, sub, me.name_en, me.role === 'farmer' ? 'farmer' : 'buyer', text, offerPriceTk, offerQtyKg],
        );
        await appendAuditLog(sql, { entityType: 'lot_message', entityId: msgId, actorSub: sub, actorRole: me.role, action: 'send_message', payload: { lotId, offerPriceTk } });
        return res.status(201).json({ message: msg });
      }

      if (op === 'place_order') {
        const idemKey = cleanText(req.headers?.['idempotency-key'] || body.value.idempotencyKey, 80);
        if (idemKey) {
          const [existing] = await sql('SELECT status_code, response FROM agros_idempotency WHERE key = $1 AND actor_sub = $2', [idemKey, sub]);
          if (existing) return res.status(existing.status_code).json(typeof existing.response === 'string' ? JSON.parse(existing.response) : existing.response);
        }

        const lotId = cleanText(body.value.lotId, 60);
        const quantityKg = Math.round(Number(body.value.quantityKg) || 0);
        const deliveryTier = ['local-hub', 'pooled-truck', 'bulk-exchange'].includes(body.value.deliveryTier) ? body.value.deliveryTier : 'pooled-truck';
        const escrowMethod = ['held-bkash', 'held-nagad'].includes(body.value.escrowMethod) ? body.value.escrowMethod : 'held-bkash';
        if (!lotId || quantityKg < 1) return sendErr(res, 400, 'Valid lotId and quantityKg required.');

        const [lot] = await sql('SELECT * FROM agros_harvest_lots WHERE id = $1', [lotId]);
        if (!lot) return sendErr(res, 404, 'Harvest lot not found.');
        if (lot.farmer_sub === sub) return sendErr(res, 403, 'You cannot place an order on your own harvest lot.', 'নিজের ফসলের লটে অর্ডার করা যাবে না।');
        if (lot.quantity_kg < quantityKg) return sendErr(res, 409, 'Insufficient stock remaining for this lot.', 'পর্যাপ্ত মজুদ নেই।');

        // Optimistic lock update prevents race conditions across 1M+ concurrent buyers
        const updated = await sql(
          'UPDATE agros_harvest_lots SET quantity_kg = quantity_kg - $2, version = version + 1, updated_at = now() WHERE id = $1 AND quantity_kg >= $2 AND version = $3 RETURNING *',
          [lotId, quantityKg, lot.version],
        );
        if (!updated.length) return sendErr(res, 409, 'Lot stock changed concurrently; please retry.', 'অন্য ক্রেতা একই সাথে অর্ডার করেছেন; আবার চেষ্টা করুন।');

        const pricing = tierPrice(lot.farm_gate_price_tk, quantityKg, lot.bulk_discount_pct ?? 5);
        const unitPriceTk = pricing.unitPriceTk;
        const goodsTk = Math.round(quantityKg * unitPriceTk);
        const perKgShip = deliveryTier === 'local-hub' ? 2.5 : deliveryTier === 'pooled-truck' ? 4.5 : 3.2;
        const deliveryCostTk = Math.round(quantityKg * perKgShip);
        const totalTk = goodsTk + deliveryCostTk;
        const farmerSharePct = totalTk > 0 ? Math.round((goodsTk / totalTk) * 100) : 82;
        const otpPlain = String(randomInt(1000, 10000));
        const otpHash = sha256Hex(otpPlain);
        const ordId = newEntityId('ORD-2026');

        let order;
        try {
          [order] = await sql(
            `INSERT INTO agros_orders (
              id, lot_id, buyer_sub, farmer_sub, buyer_name, buyer_upazila, quantity_kg, unit_price_tk,
              delivery_tier, delivery_cost_tk, total_tk, farmer_share_pct, escrow_status, pipeline_step, otp_hash, idempotency_key
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
            [ordId, lotId, sub, lot.farmer_sub, me.name_en, me.upazila_en, quantityKg, unitPriceTk, deliveryTier, deliveryCostTk, totalTk, farmerSharePct, escrowMethod, deliveryTier === 'pooled-truck' ? 2 : 1, otpHash, idemKey || null],
          );
        } catch (insertErr) {
          // Compensating rollback: restore deducted stock so inventory is never leaked on transient DB failures.
          await sql(
            'UPDATE agros_harvest_lots SET quantity_kg = quantity_kg + $2, version = version + 1, updated_at = now() WHERE id = $1',
            [lotId, quantityKg],
          ).catch(() => {});
          throw insertErr;
        }
        await appendAuditLog(sql, { entityType: 'order', entityId: ordId, actorSub: sub, actorRole: me.role, action: 'place_order', payload: { lotId, quantityKg, totalTk } });
        await bumpVer('lots', env);
        const respBody = { order: { ...order, otpCode: otpPlain } };
        if (idemKey) {
          await sql(
            'INSERT INTO agros_idempotency (key, actor_sub, op, status_code, response) VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT (key) DO NOTHING',
            [idemKey, sub, 'place_order', 201, JSON.stringify(respBody)],
          );
        }
        return res.status(201).json(respBody);
      }

      if (op === 'confirm_delivery') {
        const orderId = cleanText(body.value.orderId, 60);
        const otpCode = cleanText(body.value.otpCode, 12);
        const [ord] = await sql('SELECT * FROM agros_orders WHERE id = $1 AND buyer_sub = $2', [orderId, sub]);
        if (!ord) return sendErr(res, 404, 'Order not found.');
        if (ord.escrow_status === 'released') return res.status(200).json({ order: ord });
        if (ord.escrow_status === 'refunded' || ord.escrow_status === 'disputed') {
          return sendErr(res, 409, `Cannot release escrow while order is ${ord.escrow_status}.`);
        }
        if (ord.otp_locked_until && new Date(ord.otp_locked_until).getTime() > Date.now()) {
          return sendErr(res, 429, 'Too many wrong OTP attempts; wait 15 minutes before retrying.', 'অনেকবার ভুল OTP দেওয়া হয়েছে; ১৫ মিনিট পর আবার চেষ্টা করুন।');
        }
        if (!otpCode || !safeEqualHex(sha256Hex(otpCode), ord.otp_hash)) {
          const attempts = Number(ord.otp_attempts ?? 0) + 1;
          const lockClause = attempts >= 5 ? ", otp_locked_until = now() + interval '15 minutes'" : '';
          await sql(
            `UPDATE agros_orders SET otp_attempts = $2${lockClause}, updated_at = now() WHERE id = $1`,
            [orderId, attempts],
          ).catch(() => {});
          return sendErr(res, 403, 'Invalid delivery OTP code.', 'ডেলিভারি OTP কোড সঠিক নয়।');
        }
        const [updated] = await sql(
          "UPDATE agros_orders SET escrow_status = 'released', escrow_released_at = now(), pipeline_step = 4, destination_qr_scanned = TRUE, otp_attempts = 0, otp_locked_until = NULL, version = version + 1, updated_at = now() WHERE id = $1 AND version = $2 AND escrow_status NOT IN ('released', 'refunded') RETURNING *",
          [orderId, ord.version],
        );
        if (!updated) return sendErr(res, 409, 'Order was updated concurrently.');
        await appendAuditLog(sql, { entityType: 'order', entityId: orderId, actorSub: sub, actorRole: me.role, action: 'confirm_delivery', payload: { escrow: 'released' } });
        return res.status(200).json({ order: updated });
      }

      if (op === 'submit_review') {
        const orderId = cleanText(body.value.orderId, 60);
        const rating = Math.max(1, Math.min(5, Math.round(Number(body.value.rating) || 5)));
        const review = cleanText(body.value.review, 300);
        const [ord] = await sql("SELECT * FROM agros_orders WHERE id = $1 AND buyer_sub = $2 AND escrow_status = 'released'", [orderId, sub]);
        if (!ord) return sendErr(res, 404, 'Delivered order not found.');
        if (ord.buyer_rating !== null && ord.buyer_rating !== undefined) {
          return sendErr(res, 409, 'A review has already been submitted for this order.', 'এই অর্ডারে ইতিমধ্যে রিভিউ দেওয়া হয়েছে।');
        }
        const [updated] = await sql(
          'UPDATE agros_orders SET buyer_rating = $2, buyer_review = $3, updated_at = now() WHERE id = $1 AND buyer_rating IS NULL RETURNING *',
          [orderId, rating, review],
        );
        if (!updated) return sendErr(res, 409, 'Review already submitted.');
        await sql(
          'UPDATE agros_users SET rating = LEAST(5.00, GREATEST(1.00, ROUND(((rating * 4 + $2) / 5.0)::numeric, 2))), updated_at = now() WHERE sub = $1',
          [ord.farmer_sub, rating],
        );
        await appendAuditLog(sql, { entityType: 'order', entityId: orderId, actorSub: sub, actorRole: me.role, action: 'submit_review', payload: { rating } });
        return res.status(200).json({ order: updated });
      }

      if (op === 'log_call') {
        const farmerSub = cleanText(body.value.farmerSub, 80);
        const farmerName = cleanText(body.value.farmerName, 100);
        const outcome = cleanText(body.value.outcome, 160);
        if (!farmerSub || !farmerName) return sendErr(res, 400, 'farmerSub and farmerName required.');
        const id = newEntityId('call');
        const [log] = await sql(
          'INSERT INTO agros_call_logs (id, caller_sub, farmer_sub, farmer_name, outcome) VALUES ($1,$2,$3,$4,$5) RETURNING *',
          [id, sub, farmerSub, farmerName, outcome || null],
        );
        return res.status(201).json({ log });
      }

      return sendErr(res, 400, 'Unknown operation.');
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 500, 'Server error; try again.', 'সার্ভারে সমস্যা হয়েছে; আবার চেষ্টা করুন।');
    }
  };
}

export default makeMarketHandler();
