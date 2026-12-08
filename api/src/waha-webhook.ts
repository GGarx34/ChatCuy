import crypto, { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { systemQuery } from "./db.js";
import { mapStatus, sendText, sendImage } from "./whatsapp-gateway.js";
import { askLlmWithContext } from "./llm.js";
import { getAiGlobalConfig } from "./platform-suite.js";

/**
 * Webhook masuk dari WAHA (WhatsApp Gateway).
 * Menjalankan Pure Chatbot WA Checkout:
 * 1. Katalog & Varian Produk
 * 2. Checkout & Pembuatan Pesanan Langsung di DB
 * 3. Penerimaan Bukti Transfer / Media QRIS
 * 4. Pengecekan Status Pesanan Realtime
 * 5. Pembatalan Pesanan Mandiri
 * 6. Fallback Cerdas ke Asisten AI
 */

type WahaMessagePayload = {
  id?: string;
  from?: string;
  fromMe?: boolean;
  body?: string;
  hasMedia?: boolean;
  media?: { url?: string; mimetype?: string };
};

type WahaWebhookBody = {
  event?: string;
  session?: string;
  payload?: WahaMessagePayload & { status?: string; name?: string };
};

const ORDER_STATUS_MAP: Record<string, string> = {
  draft: "Draft",
  pending: "Menunggu Diproses",
  confirmed: "Dikonfirmasi",
  processing: "Sedang Diproses",
  completed: "Selesai",
  cancelled: "Dibatalkan"
};

const PAYMENT_STATUS_MAP: Record<string, string> = {
  unpaid: "Belum Dibayar",
  reported: "Menunggu Verifikasi Admin",
  verified: "Lunas / Terverifikasi",
  rejected: "Ditolak",
  not_required: "Tidak Perlu Bayar"
};

function phoneToCustomerPhone(from: string | undefined): string | null {
  if (!from) return null;
  if (from.endsWith("@g.us") || from.endsWith("@broadcast") || from === "status@broadcast") return null;
  if (from.endsWith("@lid")) return from;
  const raw = from.replace(/@.*$/, "");
  return raw || null;
}

function requireSecret(request: { headers: Record<string, string | string[] | undefined> }): boolean {
  const expected = process.env.WAHA_WEBHOOK_SECRET;
  if (!expected) return false;
  const got = request.headers["x-webhook-secret"];
  const value = Array.isArray(got) ? got[0] : got;
  if (!value || typeof value !== "string") return false;
  const bufGot = Buffer.from(value);
  const bufExp = Buffer.from(expected);
  if (bufGot.length !== bufExp.length) return false;
  return crypto.timingSafeEqual(bufGot, bufExp);
}

function formatRupiah(value: number | string | null | undefined): string {
  const num = Math.round(Number(value ?? 0));
  return `Rp ${num.toLocaleString("id-ID")}`;
}

function getProductVariants(p: any): Array<{ label: string; price: number; stock: number }> {
  const raw = p.variants;
  const list = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw); } catch { return []; } })()
    : Array.isArray(raw) ? raw : [];
  return list.map((v: any) => ({
    label: String(v.label),
    price: Number(v.price),
    stock: Number(v.stock ?? 0)
  }));
}

function getPaymentGuide(
  businessName: string,
  paymentMethods: Array<{ method_type: string; label: string; instructions: string | null; qris_image_path: string | null }>,
  totalAmount?: number
): { text: string; imageUrl: string | null } {
  if (paymentMethods.length === 0) {
    return {
      text: `Untuk pembayaran di *${businessName}*, silakan konfirmasi langsung ke admin ya! 🙏`,
      imageUrl: null
    };
  }

  const items = paymentMethods.map(m => {
    const icon = m.method_type === "qris" ? "📱" :
                 m.method_type === "bank_transfer" ? "🏦" :
                 m.method_type === "cod" ? "🚚" :
                 m.method_type === "cash" ? "💵" : "💳";
    return `${icon} *${m.label}*\n${m.instructions || "Konfirmasi ke admin"}`;
  }).join("\n\n");

  const qrisMethod = paymentMethods.find(m => m.method_type === "qris" && m.qris_image_path);
  const qrisImageUrl = (() => {
    if (!qrisMethod?.qris_image_path) return null;
    const filename = qrisMethod.qris_image_path.replace(/^.*\//, "");
    const base = (process.env.API_PUBLIC_URL || "http://api:3000").replace(/\/+$/, "");
    return `${base}/qris-img/${filename}`;
  })();

  const nominalStr = totalAmount ? ` sebesar *${formatRupiah(totalAmount)}*` : "";
  const guide =
    `💳 *Instruksi Pembayaran:*\n\n` +
    items +
    `\n\n━━━━━━━━━━━━\n` +
    `📋 *Langkah setelah bayar:*\n` +
    `1️⃣ Transfer pembayaran${nominalStr}\n` +
    `2️⃣ Kirim screenshot/foto bukti bayar ke chat ini\n` +
    `3️⃣ Sistem otomatis mencatat konfirmasi kakak ✅`;

  return { text: guide, imageUrl: qrisImageUrl };
}

async function createChatOrder(
  businessId: string,
  customerId: string,
  conversationId: string | null,
  product: { id: string; name: string; price: number | string },
  variant: { label: string; price: number } | null,
  quantity: number,
  preferredMethodId: string | null
): Promise<{ orderNumber: string; totalAmount: number; variantLabel: string | null }> {
  const unitPrice = variant ? Number(variant.price) : Number(product.price);
  const totalAmount = unitPrice * quantity;
  const orderNumber = `CC-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 6).toUpperCase()}`;

  const orderRes = await systemQuery(
    `INSERT INTO public.orders
       (business_id, customer_id, conversation_id, order_number, status, total_amount, payment_method_id, payment_status, notes)
     VALUES ($1, $2, $3, $4, 'pending', $5, $6, 'unpaid', 'Dibuat otomatis via WhatsApp Chatbot')
     RETURNING id`,
    [businessId, customerId, conversationId, orderNumber, totalAmount, preferredMethodId]
  );
  const orderId = orderRes.rows[0].id;

  await systemQuery(
    `INSERT INTO public.order_items
       (business_id, order_id, product_id, product_name, variant_label, quantity, unit_price)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [businessId, orderId, product.id, product.name, variant?.label ?? null, quantity, unitPrice]
  );

  return { orderNumber, totalAmount, variantLabel: variant?.label ?? null };
}

function makeOrderSuccessReply(
  businessName: string,
  paymentMethods: Array<{ method_type: string; label: string; instructions: string | null; qris_image_path: string | null }>,
  productName: string,
  variantLabel: string | null,
  quantity: number,
  orderNumber: string,
  totalAmount: number
): { text: string; imageUrl?: string | null } {
  const { text: payGuide, imageUrl: qrisImg } = getPaymentGuide(businessName, paymentMethods, totalAmount);
  return {
    text:
      `🎉 *Pesanan Berhasil Dibuat!*\n\n` +
      `📋 No. Pesanan: *#${orderNumber}*\n` +
      `📦 Produk: *${productName}*\n` +
      (variantLabel ? `📐 Varian: *${variantLabel}*\n` : "") +
      `🔢 Jumlah: *${quantity} pcs*\n` +
      `💰 *Total Tagihan: ${formatRupiah(totalAmount)}*\n\n` +
      payGuide,
    imageUrl: qrisImg
  };
}

/**
 * Logika balasan bot otomatis Pure Chatbot WA Checkout.
 */
async function generateBotReply(
  businessId: string,
  businessName: string,
  businessDescription: string | null | undefined,
  userText: string | undefined,
  extraCtx?: {
    customerId?: string;
    conversationId?: string;
    customerName?: string | null;
    customerPhone?: string | null;
    recentMessages?: Array<{ direction: string; content: string }>;
    customInstructions?: string | null;
    maxTokens?: number;
    economyTier?: boolean;
    forceUltraEconomy?: boolean;
    aiPaused?: boolean;
    modelOverride?: string;
    lowestOutputTokens?: number;
    hasMedia?: boolean;
    mediaUrl?: string | null;
    operatingHours?: { open: string; close: string } | null;
    operatingDays?: number[] | null;
  }
): Promise<{ text: string; imageUrl?: string | null } | null> {
  const incoming = (userText ?? "").trim();
  const hasMedia = Boolean(extraCtx?.hasMedia);
  if (!incoming && !hasMedia) return null;

  // Buang pembungkus yang sering ikut terkirim: tanda kutip, format WhatsApp
  // (*status*, _status_, ~status~), dan tanda baca di akhir ("status?").
  const raw =
    incoming.replace(/^[\s"'“”‘’*_~`]+|[\s"'“”‘’*_~`]+$/g, "").trim() || incoming;
  const lower = raw.toLowerCase().replace(/[.!?,;:]+$/, "").trim();

  // Ambil produk aktif bisnis (harga & stok nyata + varian)
  const prodResult = await systemQuery(
    `SELECT p.id, p.name, p.sku, p.price, p.stock, p.description,
            COALESCE(
              json_agg(
                json_build_object('label', v.label, 'price', v.price, 'stock', v.stock)
                ORDER BY v.sort_order, v.created_at
              ) FILTER (WHERE v.id IS NOT NULL AND v.is_active = true),
              '[]'
            ) AS variants
     FROM public.products p
     LEFT JOIN public.product_variants v ON v.product_id = p.id AND v.is_active = true
     WHERE p.business_id = $1 AND p.is_active = true
     GROUP BY p.id, p.name, p.sku, p.price, p.stock, p.description
     ORDER BY p.name ASC
     LIMIT 50`,
    [businessId]
  );
  const products = (prodResult.rows ?? []) as Array<{
    id: string;
    name: string;
    sku: string;
    price: number | string;
    stock: number;
    description: string | null;
    variants: any;
  }>;

  const payResult = await systemQuery(
    `SELECT id, method_type, label, instructions, qris_image_path
     FROM public.business_payment_methods
     WHERE business_id = $1 AND is_active = true
     ORDER BY created_at ASC`,
    [businessId]
  );
  const paymentMethods = (payResult.rows ?? []) as Array<{
    id: string;
    method_type: string;
    label: string;
    instructions: string | null;
    qris_image_path: string | null;
  }>;

  const preferredMethodId = paymentMethods[0]?.id ?? null;

  // ==========================================================
  // 1. INTENT: BUKTI PEMBAYARAN (FOTO / TEKS KONFIRMASI TRANSFER)
  // ==========================================================
  const isTextProof =
    lower.includes("sudah bayar") ||
    lower.includes("sudah transfer") ||
    lower.includes("bukti bayar") ||
    lower.includes("bukti transfer") ||
    lower.includes("sudah tf") ||
    lower.includes("lunas") ||
    lower.includes("kirim bukti") ||
    lower.includes("lampirkan bukti");

  if ((hasMedia || isTextProof) && extraCtx?.customerId) {
    const pendingOrders = await systemQuery(
      `SELECT id, order_number, total_amount, payment_status, status
       FROM public.orders
       WHERE business_id = $1 AND customer_id = $2
         AND status NOT IN ('cancelled', 'completed')
       ORDER BY created_at DESC
       LIMIT 1`,
      [businessId, extraCtx.customerId]
    );

    if (pendingOrders.rows.length > 0) {
      const o = pendingOrders.rows[0];
      await systemQuery(
        `UPDATE public.orders
         SET payment_status = 'reported',
             payment_reference = COALESCE(payment_reference, 'Bukti dikirim via WhatsApp'),
             updated_at = NOW()
         WHERE id = $1`,
        [o.id]
      );

      return {
        text:
          `✅ *Bukti Pembayaran Diterima!*\n\n` +
          `Terima kasih kak! Bukti pembayaran untuk pesanan *#${o.order_number}* sebesar *${formatRupiah(o.total_amount)}* telah kami catat.\n\n` +
          `⏳ Status: *Menunggu Verifikasi Admin*\n` +
          `Admin kami akan segera mengecek dan memproses pesanan kakak.\n\n` +
          `Ketik *status* kapan saja untuk mengecek perkembangan pesanan. 🙏`
      };
    }

    if (isTextProof) {
      return {
        text:
          `Terima kasih atas konfirmasinya kak. Saat ini belum ditemukan pesanan aktif atas nomor kakak. 🙏\n\n` +
          `Ketik *katalog* untuk melihat produk dan membuat pesanan baru, atau chat dengan admin kami ya!`
      };
    }
  }

  // ==========================================================
  // 2. INTENT: CEK STATUS PESANAN (STATUS / LACAK)
  // ==========================================================
  const isCheckStatus = /^(status|cek status|cek pesanan|status pesanan|pesanan saya|lacak|cek order|tracking)\b/.test(lower);

  if (isCheckStatus && extraCtx?.customerId) {
    const lastOrderRes = await systemQuery(
      `SELECT o.order_number, o.status, o.payment_status, o.total_amount, o.created_at,
              COALESCE(
                json_agg(
                  json_build_object('name', oi.product_name, 'variant', oi.variant_label, 'qty', oi.quantity)
                ) FILTER (WHERE oi.id IS NOT NULL),
                '[]'
              ) AS items
       FROM public.orders o
       LEFT JOIN public.order_items oi ON oi.order_id = o.id
       WHERE o.business_id = $1 AND o.customer_id = $2
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT 1`,
      [businessId, extraCtx.customerId]
    );

    if (lastOrderRes.rows.length > 0) {
      const o = lastOrderRes.rows[0];
      const rawItems = o.items;
      const itemsList: Array<{ name: string; variant?: string | null; qty: number }> =
        typeof rawItems === "string" ? (() => { try { return JSON.parse(rawItems); } catch { return []; } })() : (rawItems ?? []);

      const itemDesc = itemsList.map(it => `• ${it.name}${it.variant ? ` (${it.variant})` : ""} x${it.qty}`).join("\n");
      const statusLabel = ORDER_STATUS_MAP[o.status] ?? o.status;
      const payLabel = PAYMENT_STATUS_MAP[o.payment_status] ?? o.payment_status;

      const payNote = o.payment_status === "unpaid"
        ? "\n\n⚠️ *Belum dibayar*. Ketik *bayar* untuk instruksi transfer/QRIS."
        : o.payment_status === "reported"
        ? "\n\n⏳ *Bukti bayar sedang diverifikasi oleh admin*."
        : o.payment_status === "verified"
        ? "\n\n✅ *Pembayaran telah lunas*."
        : "";

      return {
        text:
          `📋 *Status Pesanan Terakhir — ${businessName}*\n\n` +
          `No. Pesanan: *#${o.order_number}*\n` +
          (itemDesc ? `${itemDesc}\n` : "") +
          `💰 Total: *${formatRupiah(o.total_amount)}*\n` +
          `📊 Status Pesanan: *${statusLabel}*\n` +
          `💳 Pembayaran: *${payLabel}*` +
          payNote
      };
    }

    return {
      text: `Kakak belum memiliki riwayat pesanan di *${businessName}*. Ketik *katalog* untuk mulai memilih produk ya! 😊`
    };
  }

  // ==========================================================
  // 3. INTENT: BATALKAN PESANAN
  // ==========================================================
  const isCancel = /^(batal|batalkan)(\s+pesanan)?$/.test(lower);

  if (isCancel && extraCtx?.customerId) {
    const cancellable = await systemQuery(
      `SELECT id, order_number FROM public.orders
       WHERE business_id = $1 AND customer_id = $2 AND status = 'pending' AND payment_status = 'unpaid'
       ORDER BY created_at DESC LIMIT 1`,
      [businessId, extraCtx.customerId]
    );
    if (cancellable.rows.length > 0) {
      const o = cancellable.rows[0];
      await systemQuery(`UPDATE public.orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1`, [o.id]);
      return {
        text: `Pesanan *#${o.order_number}* berhasil dibatalkan. Ketik *katalog* jika ingin memilih produk lain ya kak. 🙏`
      };
    }
  }

  // ==========================================================
  // 4. INTENT: KATALOG / DAFTAR PRODUK
  // ==========================================================
  const isCatalog =
    lower.includes("katalog") ||
    lower.includes("daftar produk") ||
    lower.includes("list produk") ||
    lower.includes("menu") ||
    lower.includes("pricelist") ||
    lower.includes("price list") ||
    lower.includes("jual apa") ||
    lower.includes("ada apa") ||
    lower.includes("produk apa") ||
    lower.includes("ada produk");

  if (isCatalog) {
    if (products.length === 0) {
      return { text: `Halo! Terima kasih sudah menghubungi *${businessName}* 🙏\nKatalog kami sedang diperbarui. Admin akan segera membantu ya!` };
    }
    const items = products
      .map((p, i) => {
        const stok = p.stock > 0 ? `✅ Stok ${p.stock}` : `❌ Habis`;
        const vList = getProductVariants(p);
        if (vList.length > 0) {
          const varLines = vList
            .map(v => `   • ${v.label}: ${formatRupiah(v.price)}${v.stock <= 0 ? " (habis)" : ""}`)
            .join("\n");
          return `${i + 1}. *${p.name}*\n${varLines}`;
        }
        return `${i + 1}. *${p.name}*\n   💰 ${formatRupiah(p.price)} | ${stok}`;
      })
      .join("\n\n");
    return {
      text:
        `🛍️ *Katalog ${businessName}*\n\n` +
        items +
        `\n\n━━━━━━━━━━━━\n` +
        `💡 *Cara Pesan Langsung:*\n` +
        `Ketik: *pesan <nomor atau nama produk>*\n` +
        `(Contoh: *pesan 1* atau *pesan ${products[0]?.name || "nama produk"}*)`
    };
  }

  // ==========================================================
  // 5. INTENT: INFO PEMBAYARAN / REKENING / QRIS
  // ==========================================================
  const isPayment =
    lower.includes("bayar") ||
    lower.includes("pembayaran") ||
    lower.includes("rekening") ||
    lower.includes("transfer") ||
    lower.includes("norek") ||
    lower.includes("no rek") ||
    lower.includes("nomor rekening") ||
    lower.includes("qris") ||
    lower.includes("ovo") ||
    lower.includes("gopay") ||
    lower.includes("dana");

  if (isPayment && !lower.startsWith("pesan") && !lower.startsWith("beli") && !lower.startsWith("order")) {
    const guide = getPaymentGuide(businessName, paymentMethods);
    return {
      text: `💳 *Metode Pembayaran — ${businessName}*\n\n` + guide.text,
      imageUrl: guide.imageUrl
    };
  }

  // ==========================================================
  // 6. CONVERSATIONAL CHECKOUT: JAWAB NOMOR VARIAN (MULTI-TURN)
  // ==========================================================
  const recentMsgs = extraCtx?.recentMessages ?? [];
  const lastBotMsg = recentMsgs.find(m => m.direction === "outbound")?.content ?? "";
  const isReplyingToVariantPrompt = lastBotMsg.includes("Pilih Varian");

  let promptProduct: typeof products[0] | undefined;
  if (isReplyingToVariantPrompt) {
    const m = lastBotMsg.match(/Pilih Varian(?::|\s|untuk|\*)+([^*\n\r:]+)/i);
    if (m) {
      const pName = m[1].toLowerCase().trim();
      promptProduct = products.find(p => p.name.toLowerCase() === pName);
    }
  }

  if (promptProduct && /^\d+(\s+\d+)?$/.test(raw) && extraCtx?.customerId) {
    const parts = raw.split(/\s+/).map(Number);
    const variantIndex = (parts[0] || 1) - 1;
    const quantity = parts[1] || 1;
    const vList = getProductVariants(promptProduct);

    if (variantIndex >= 0 && variantIndex < vList.length) {
      const chosenVariant = vList[variantIndex];
      const order = await createChatOrder(
        businessId,
        extraCtx.customerId,
        extraCtx.conversationId ?? null,
        promptProduct,
        chosenVariant,
        quantity,
        preferredMethodId
      );
      return makeOrderSuccessReply(
        businessName,
        paymentMethods,
        promptProduct.name,
        order.variantLabel,
        quantity,
        order.orderNumber,
        order.totalAmount
      );
    }
  }

  // ==========================================================
  // 7. INTENT: PESAN / ORDER (PURE CHATBOT WA CHECKOUT)
  // ==========================================================
  const isOrder =
    lower.startsWith("pesan") ||
    lower.startsWith("beli") ||
    lower.startsWith("order") ||
    lower.includes("mau beli") ||
    lower.includes("mau pesan");

  if (isOrder && products.length > 0 && extraCtx?.customerId) {
    const cleanCmd = raw.replace(/^(pesan|order|beli|mau beli|mau pesan)\s*/i, "").trim();

    let targetProduct: typeof products[0] | undefined;
    let remainingArgs = cleanCmd;

    // A. Cek nomor urut katalog (misal "pesan 1" atau "pesan 1 1 2")
    const catalogNumMatch = cleanCmd.match(/^(\d+)(\s+.*)?$/);
    if (catalogNumMatch) {
      const catIdx = Number(catalogNumMatch[1]) - 1;
      if (catIdx >= 0 && catIdx < products.length) {
        targetProduct = products[catIdx];
        remainingArgs = (catalogNumMatch[2] ?? "").trim();
      }
    }

    // B. Cek berdasarkan nama produk
    if (!targetProduct && cleanCmd) {
      targetProduct = products.find(p => {
        const pName = p.name.toLowerCase();
        return cleanCmd.toLowerCase().includes(pName) || pName.split(/\s+/).some(t => t.length >= 3 && cleanCmd.toLowerCase().includes(t));
      });
      if (targetProduct) {
        remainingArgs = cleanCmd.toLowerCase().replace(targetProduct.name.toLowerCase(), "").trim();
      }
    }

    if (targetProduct) {
      const vList = getProductVariants(targetProduct);
      const hasVariants = vList.length > 0;
      const numsInArgs = remainingArgs.split(/\s+/).map(Number).filter(n => Number.isInteger(n) && n > 0);

      if (hasVariants) {
        // Jika pembeli sudah menyertakan nomor varian langsung: misal "pesan 1 2" atau "pesan Chatcuy 1 2"
        if (numsInArgs.length > 0) {
          const vIdx = numsInArgs[0] - 1;
          const qty = numsInArgs[1] || 1;
          if (vIdx >= 0 && vIdx < vList.length) {
            const chosenVariant = vList[vIdx];
            const order = await createChatOrder(
              businessId,
              extraCtx.customerId,
              extraCtx.conversationId ?? null,
              targetProduct,
              chosenVariant,
              qty,
              preferredMethodId
            );
            return makeOrderSuccessReply(
              businessName,
              paymentMethods,
              targetProduct.name,
              order.variantLabel,
              qty,
              order.orderNumber,
              order.totalAmount
            );
          }
        }

        // Tampilkan daftar varian dengan nomor untuk dipilih
        const lines = vList
          .map((v, i) => `${i + 1}. *${v.label}* — ${formatRupiah(v.price)}${v.stock <= 0 ? " (habis)" : ""}`)
          .join("\n");
        return {
          text:
            `📦 *Pilih Varian: ${targetProduct.name}*\n\n` +
            lines +
            `\n\n━━━━━━━━━━━━\n` +
            `Balas dengan nomor varian & jumlah:\n` +
            `Ketik: *<nomor varian> <jumlah>*\n` +
            `(Contoh: *1 2* untuk varian nomor 1 sebanyak 2 pcs)`
        };
      } else {
        // Produk tunggal tanpa varian
        const qty = numsInArgs[0] || 1;
        const order = await createChatOrder(
          businessId,
          extraCtx.customerId,
          extraCtx.conversationId ?? null,
          targetProduct,
          null,
          qty,
          preferredMethodId
        );
        return makeOrderSuccessReply(
          businessName,
          paymentMethods,
          targetProduct.name,
          null,
          qty,
          order.orderNumber,
          order.totalAmount
        );
      }
    }

    // Belum jelas produknya
    const list = products.filter(p => p.stock > 0).slice(0, 5)
      .map((p, i) => `${i + 1}. *${p.name}* — ${formatRupiah(p.price)}`)
      .join("\n");
    return {
      text:
        `Halo! Produk mana yang ingin dipesan? 😊\n\n` +
        list +
        `\n\nBalas dengan: *pesan <nomor atau nama produk>*\n(Contoh: *pesan 1*)`
    };
  }

  // ==========================================================
  // 8. INTENT: TANYA PRODUK / STOK TERTENTU
  // ==========================================================
  const matched = products.filter(p => {
    const pName = p.name.toLowerCase();
    if (lower.includes(pName)) return true;
    return pName.split(/\s+/).filter(t => t.length >= 3).some(t => lower.includes(t));
  });

  if (matched.length > 0) {
    if (matched.length === 1) {
      const p = matched[0];
      const stokInfo = p.stock > 0 ? `✅ Tersedia (${p.stock} pcs)` : `❌ Stok Habis`;
      const desc = p.description ? `\n📝 ${p.description}` : "";
      const vList = getProductVariants(p);
      const hasVariants = vList.length > 0;
      const variantLines = hasVariants
        ? `\n\n📐 *Pilihan varian / ukuran:*\n` + vList
            .map(v => `  • *${v.label}* — ${formatRupiah(v.price)}${Number(v.stock) <= 0 ? " *(habis)*" : ""}`)
            .join("\n")
        : "";
      const cta = p.stock > 0
        ? `\n\nMau pesan? Ketik *pesan ${p.name}* ya! 😊`
        : `\n\nStok habis. Ketik *katalog* untuk lihat produk lain.`;
      return {
        text:
          `📦 *${p.name}*\n` +
          (hasVariants ? `` : `💰 Harga: ${formatRupiah(p.price)}\n`) +
          `📦 Stok: ${stokInfo}` +
          desc + variantLines + cta
      };
    }
    const list = matched.slice(0, 5)
      .map((p, i) => `${i + 1}. *${p.name}* — ${formatRupiah(p.price)} (${p.stock > 0 ? `Stok: ${p.stock}` : "Habis"})`)
      .join("\n");
    return {
      text:
        `Ketemu beberapa produk:\n\n` + list +
        `\n\nKetik *pesan <nama produk>* untuk memesan.`
    };
  }

  // ==========================================================
  // 9. COBA ASISTEN AI (HYBRID DENGAN KONTEKS LENGKAP)
  // ==========================================================
  const llmReply = extraCtx?.aiPaused
    ? null
    : await askLlmWithContext(raw, {
        businessName,
        description: businessDescription,
        products,
        paymentMethods,
        customerName: extraCtx?.customerName,
        customerPhone: extraCtx?.customerPhone,
        recentMessages: extraCtx?.recentMessages,
        customInstructions: extraCtx?.customInstructions,
        maxTokens: extraCtx?.maxTokens,
        economyTier: extraCtx?.economyTier,
        forceUltraEconomy: extraCtx?.forceUltraEconomy,
        modelOverride: extraCtx?.modelOverride,
        lowestOutputTokens: extraCtx?.lowestOutputTokens,
        operatingHours: extraCtx?.operatingHours,
        operatingDays: extraCtx?.operatingDays
      });
  if (llmReply) return { text: llmReply };

  // ==========================================================
  // 10. FALLBACK: ASISTEN AI TIDAK TERSEDIA -> SERAHKAN KE ADMIN
  // ==========================================================
  // Jangan biarkan pelanggan menggantung atau mengira bot "tidak paham".
  // Tetap beri jawaban sopan + jalan pintas ke admin toko.
  const nama = extraCtx?.customerName ? `, ${extraCtx.customerName.split(" ")[0]}` : "";
  const isQuestion =
    raw.includes("?") ||
    /^(apa|apakah|bagaimana|gimana|kapan|jam|berapa|dimana|di\s*mana|bisa|bisakah|ada\s*(nggak|tidak|gak)?|boleh|siapa|kenapa|mengapa)\b/i.test(raw);

  if (isQuestion) {
    return {
      text:
        `Halo${nama}! 🙏 Terima kasih sudah bertanya.\n\n` +
        `Pertanyaan kakak sudah kami catat dan akan segera dijawab oleh admin *${businessName}*.\n\n` +
        `Sambil menunggu, kakak bisa langsung:\n` +
        `📋 *katalog* — lihat produk, varian & harga\n` +
        `📦 *pesan [nama produk]* — buat pesanan otomatis\n` +
        `🔍 *status* — cek pesanan terakhir\n\n` +
        `Mohon ditunggu sebentar ya kak 😊`
    };
  }

  return {
    text:
      `Halo${nama}! 👋 Selamat datang di *${businessName}*\n\n` +
      `Balas dengan salah satu perintah:\n` +
      `📋 *katalog* — Daftar lengkap produk & varian\n` +
      `📦 *pesan [nama produk]* — Buat pesanan langsung\n` +
      `💳 *bayar* — Info rekening & cara transfer\n` +
      `🔍 *status* — Cek pesanan terakhir kamu\n\n` +
      `Ada yang bisa kami bantu? 😊`
  };
}

export async function registerWahaWebhookRoutes(app: FastifyInstance) {
  app.post<{ Body: WahaWebhookBody }>(
    "/waha/webhook",
    async (request, reply) => {
      if (!requireSecret(request)) {
        return reply.code(401).send({ status: "error", message: "Webhook secret tidak cocok" });
      }

      const body = request.body ?? {};
      const { event, session, payload } = body;
      if (!event || !payload) {
        return reply.code(400).send({ status: "error", message: "Payload tidak lengkap" });
      }

      if (event === "session.status") {
        const rawStatus = (payload as any)?.status;
        const mapped = mapStatus(rawStatus);
        if (mapped && session) {
          await systemQuery(
            `UPDATE public.whatsapp_accounts
             SET status = $1
             WHERE session_name = $2`,
            [mapped, session]
          );
        }
        return reply.send({ status: "ok" });
      }

      if (event !== "message") {
        return reply.send({ status: "ignored", event });
      }

      const phone = phoneToCustomerPhone(payload.from);
      if (!phone) {
        return reply.send({ status: "ignored", reason: "bukan pesan individu" });
      }

      const accRes = await systemQuery(
        `SELECT
           wa.id,
           wa.business_id,
           b.name AS business_name,
           b.description AS business_description,
           b.ai_custom_instructions,
           b.operating_hours,
           b.operating_days,
           b.status AS business_status,
           b.automation_enabled,
           b.ai_paused,
           b.ai_daily_limit_override,
           pl.ai_custom_prompt_allowed,
           pl.ai_max_tokens
         FROM public.whatsapp_accounts wa
         JOIN public.businesses b ON b.id = wa.business_id
         LEFT JOIN public.business_subscriptions sub ON sub.business_id = b.id
         LEFT JOIN public.subscription_plans pl ON pl.code = sub.plan_code
         WHERE wa.session_name = $1
         LIMIT 1`,
        [session]
      );
      const acc = accRes.rows[0];
      if (!acc) {
        return reply.code(404).send({ status: "error", message: "Sesi WhatsApp tidak terdaftar" });
      }

      const direction = payload.fromMe ? "outbound" : "inbound";
      const rawNotify =
        (payload as any)?.notifyName ||
        (payload as any)?._data?.notifyName ||
        (payload as any)?._data?.formattedName ||
        null;
      const isLidNumber = rawNotify && /^(17|43)\d{12,16}/.test(String(rawNotify).trim());
      const notifyName = isLidNumber ? null : (rawNotify ? String(rawNotify).trim() : null);

      // Simpan customer
      const customer = await systemQuery(
        `INSERT INTO public.customers (business_id, phone_number, name)
         VALUES ($1, $2, $3)
         ON CONFLICT (business_id, phone_number)
         DO UPDATE SET
           phone_number = EXCLUDED.phone_number,
           name = CASE
             WHEN EXCLUDED.name IS NOT NULL AND EXCLUDED.name != '' THEN EXCLUDED.name
             WHEN customers.name IS NOT NULL AND customers.name ~ '^(17|43)[0-9]{12,16}' THEN NULL
             ELSE customers.name
           END
         RETURNING id, name, phone_number`,
        [acc.business_id, phone, notifyName]
      );
      const cust = customer.rows[0];
      const customerId = cust.id;

      // Ambil percakapan terbuka
      const existingConv = await systemQuery(
        `SELECT id FROM public.conversations
         WHERE business_id = $1 AND customer_id = $2 AND status = 'open'
         ORDER BY updated_at DESC LIMIT 1`,
        [acc.business_id, customerId]
      );

      let conversationId: string;
      if (existingConv.rows[0]) {
        conversationId = existingConv.rows[0].id;
        await systemQuery(
          `UPDATE public.conversations SET updated_at = NOW() WHERE id = $1`,
          [conversationId]
        );
      } else {
        const newConv = await systemQuery(
          `INSERT INTO public.conversations (business_id, customer_id, whatsapp_account_id)
           VALUES ($1, $2, $3)
           RETURNING id`,
          [acc.business_id, customerId, acc.id]
        );
        conversationId = newConv.rows[0].id;
      }

      // Simpan pesan masuk
      await systemQuery(
        `INSERT INTO public.messages (business_id, conversation_id, direction, message_type, content, media_url)
         VALUES ($1, $2, $3, 'text', $4, $5)`,
        [
          acc.business_id,
          conversationId,
          direction,
          payload.body ?? null,
          payload.hasMedia ? (payload.media?.url ?? null) : null
        ]
      );

      // Balasan bot otomatis
      let botReply: { text: string; imageUrl?: string | null } | null = null;
      if (
        direction === "inbound" &&
        acc.automation_enabled === true &&
        acc.business_status === "active"
      ) {
        const [recentRes, usageRes, aiGlobal] = await Promise.all([
          systemQuery(
            `SELECT direction, content
             FROM public.messages
             WHERE conversation_id = $1 AND content IS NOT NULL
             ORDER BY created_at DESC
             LIMIT 5`,
            [conversationId]
          ),
          systemQuery(
            `SELECT COUNT(*)::int AS cnt
             FROM public.messages
             WHERE business_id = $1
               AND direction = 'outbound'
               AND created_at >= NOW() - INTERVAL '24 hours'`,
            [acc.business_id]
          ),
          getAiGlobalConfig()
        ]);
        const recentMessages = recentRes.rows ?? [];
        const outbound24h = Number(usageRes.rows?.[0]?.cnt ?? 0);
        const economyTier = acc.ai_custom_prompt_allowed !== true;
        // Batas harian per bisnis (override platform -> default tier global)
        const dailySoftCap =
          acc.ai_daily_limit_override != null
            ? Number(acc.ai_daily_limit_override)
            : economyTier
              ? aiGlobal.starter_daily_cap
              : aiGlobal.growth_daily_cap;
        const forceUltraEconomy = outbound24h >= dailySoftCap || (acc.ai_max_tokens != null && acc.ai_max_tokens <= 80);

        botReply = await generateBotReply(
          acc.business_id,
          acc.business_name,
          acc.business_description,
          payload.body,
          {
            customerId,
            conversationId,
            customerName: cust.name,
            customerPhone: cust.phone_number,
            recentMessages,
            customInstructions: acc.ai_custom_instructions,
            maxTokens: acc.ai_max_tokens ?? (economyTier ? 80 : 120),
            economyTier,
            forceUltraEconomy,
            aiPaused: acc.ai_paused === true,
            modelOverride: aiGlobal.model,
            lowestOutputTokens: aiGlobal.lowest_output_tokens,
            hasMedia: payload.hasMedia,
            mediaUrl: payload.media?.url ?? null,
            operatingHours: acc.operating_hours,
            operatingDays: acc.operating_days
          }
        );
      }

      // Kirim balasan via WAHA secara asinkron
      if (botReply && session && payload.from) {
        const _session = session;
        const _from = payload.from;
        const _reply = botReply;

        // Simpan pesan bot ke DB percakapan agar multi-turn & dashboard sync instan
        try {
          await systemQuery(
            `INSERT INTO public.messages (business_id, conversation_id, direction, message_type, content)
             VALUES ($1, $2, 'outbound', 'text', $3)`,
            [acc.business_id, conversationId, _reply.text]
          );
        } catch (err) {
          console.error("bot-db error:", (err as Error).message);
        }

        // Kirim via gateway WhatsApp di background
        setImmediate(async () => {
          try {
            await sendText(_session, _from, _reply.text);
            if (_reply.imageUrl) {
              await sendImage(_session, _from, _reply.imageUrl, undefined, { simulateTyping: false });
            }
          } catch (err) {
            console.error("bot-send error:", (err as Error).message);
          }
        });
      }

      return reply.send({ status: "ok", reply: botReply?.text ?? null });
    }
  );

  app.post<{ Body: { session: string; chatId: string; text: string } }>(
    "/n8n/send",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["session", "chatId", "text"],
          properties: {
            session: { type: "string", minLength: 1 },
            chatId: { type: "string", minLength: 1 },
            text: { type: "string", minLength: 1, maxLength: 4096 }
          }
        }
      }
    },
    async (request, reply) => {
      const { session, chatId, text } = request.body;
      const ok = await sendText(session, chatId, text);
      if (!ok) {
        return reply.code(502).send({ status: "error", message: "Gagal mengirim pesan lewat gateway" });
      }
      return reply.send({ status: "ok" });
    }
  );
}
