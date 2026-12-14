// =====================================================================
// olevs.bd — Cloudflare Pages _worker.js (SEO-fixed version)
//
// কী ঠিক করে:
//  1. প্রতিটা /product/<slug> পেজে সার্ভার-সাইডে নিজস্ব canonical, title,
//     description, og/twitter ট্যাগ, Product schema ও টেক্সট কনটেন্ট বসায়
//  2. অজানা URL-এ সত্যিকারের 404 দেয় (আগে index.html-কে 200 দিত)
//  3. যে প্রোডাক্ট নেই তার লিংকে 404 (আগে সবকিছু হোমপেজে 301 হতো)
//  4. /product/slug/ (শেষে স্ল্যাশ) -> /product/slug এ 301
//  5. সঠিক sitemap.xml বানায় (URL-encoded ডকুমেন্ট আইডি ডিকোড করে)
// =====================================================================

const SITE = 'https://olevs.bd';
const PROJECT_ID = 'olevs-bd';
const COLLECTION = 'products'; // ওয়েবসাইটের কোডে এই কালেকশনই ব্যবহার হয়
const API_KEY = 'AIzaSyAXqUo5fXxbRDTUa9ZZoq6oNMAZGXQix9o';
const BRAND = 'OLEVS';
const SITE_NAME = 'OLEVS.BD';
const TITLE_SUFFIX = 'OLEVS.BD'; // index.html-এর JS-এর সাথে মিল রাখতে
const LOGO = SITE + '/assets/icon-512.png'; // Google-এর জন্য স্কয়ার লোগো
const OG_IMAGE = SITE + '/assets/og-image-v2.png'; // প্রোডাক্টে ছবি না থাকলে শেয়ার প্রিভিউ
const CACHE_MS = 5 * 60 * 1000; // প্রোডাক্ট লিস্ট ৫ মিনিট ক্যাশ

// প্রোডাক্ট কনটেন্ট হিরো সেকশনের ঠিক আগে বসবে (index.html-এর হিরোর ক্লাস)
const HERO_SELECTOR = '.hero';

// true: পুরনো/অজানা লিংকে আসা ভিজিটর হোমপেজে যাবে (অর্ডার না হারাতে)।
// false: অজানা লিংকে সত্যিকারের 404 পেজ দেখাবে। নতুন সাইট, তাই false (SEO-র জন্য ভালো)।
const LEGACY_TO_HOME = false;

let cache = { t: 0, list: null };

// ---------- helpers ----------
const slugify = (id) =>
  String(id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fv(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fv);
  if ('mapValue' in v) {
    const o = {};
    const f = v.mapValue.fields || {};
    for (const k in f) o[k] = fv(f[k]);
    return o;
  }
  return null;
}

function finalPrice(p) {
  const price = parseInt(p.price) || 0;
  const dv = parseFloat(p.discountValue) || 0;
  if (!p.discountType || dv <= 0) return price;
  if (p.discountType === 'percent') return Math.max(0, price - Math.round((price * dv) / 100));
  if (p.discountType === 'fixed') return Math.max(0, price - dv);
  return price;
}

function normalize(id, f) {
  const model = String(f.model || '');
  const name = model.toUpperCase().replace(/OLEVS/g, '').replace(/\s+/g, ' ').trim() || id;
  const colors = (Array.isArray(f.colors) ? f.colors : []).map((c) =>
    typeof c === 'string' ? { name: c, imgs: [] } : { name: (c && c.name) || '', imgs: (c && c.imgs) || [] }
  );
  const p = {
    id,
    slug: slugify(id),
    name,
    price: f.price,
    discountType: f.discountType || '',
    discountValue: f.discountValue || '',
    desc: f.desc || '',
    cat: f.cat || '',
    colors,
  };
  p.final = finalPrice(p);
  p.img = (colors[0] && colors[0].imgs && colors[0].imgs[0]) || OG_IMAGE;
  return p;
}

async function loadProducts() {
  const now = Date.now();
  if (cache.list && now - cache.t < CACHE_MS) return cache.list;
  try {
    const out = [];
    let token = '';
    for (let i = 0; i < 10; i++) {
      const u =
        `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${COLLECTION}?pageSize=300&key=${API_KEY}` +
        (token ? `&pageToken=${encodeURIComponent(token)}` : '');
      const r = await fetch(u);
      if (!r.ok) throw new Error('firestore ' + r.status);
      const d = await r.json();
      for (const doc of d.documents || []) {
        let id = doc.name.split('/').pop();
        try { id = decodeURIComponent(id); } catch (e) {}
        const f = {};
        for (const k in doc.fields || {}) f[k] = fv(doc.fields[k]);
        out.push(normalize(id, f));
      }
      token = d.nextPageToken;
      if (!token) break;
    }
    cache = { t: now, list: out };
    return out;
  } catch (e) {
    return cache.list; // পুরনো ক্যাশ (না থাকলে null)
  }
}

function redirect(to) {
  return new Response(null, { status: 301, headers: { Location: to, 'Cache-Control': 'public, max-age=3600' } });
}

function notFound() {
  const html = `<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<link rel="icon" href="/assets/favicon.ico" sizes="any">
<title>পেজটি পাওয়া যায়নি | ${SITE_NAME}</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;background:#F5F8FC;color:#1A2332;font-family:Inter,system-ui,-apple-system,"Noto Sans Bengali",sans-serif}
.c{max-width:420px}img{height:120px;max-width:100%;margin-bottom:22px}h1{font-size:64px;margin:0;color:#0F3D7A;letter-spacing:-2px}p{color:#5E6B7D;line-height:1.7;margin:10px 0 0}
a{display:inline-block;margin:22px 6px 0;background:#0F3D7A;color:#fff;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:600}a.o{background:#fff;color:#0F3D7A;border:1px solid #D9E2EC}</style>
</head><body><div class="c"><img src="/assets/logo.png" alt="${SITE_NAME}"><h1>404</h1><p>দুঃখিত, এই পেজটি খুঁজে পাওয়া যায়নি। লিংকটি ভুল হতে পারে বা পেজটি সরানো হয়েছে।</p><a href="/">সব ${BRAND} ঘড়ি দেখুন</a><a class="o" href="https://wa.me/${CONTACT.wa}" rel="noopener">WhatsApp করুন</a></div></body></html>`;
  return new Response(html, {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'public, max-age=300' },
  });
}

// অজানা/পুরনো লিংক: ফাইল (.jpg, .php ইত্যাদি) ছাড়া বাকি সব হোমপেজে (302), না হলে 404
function miss(path) {
  if (LEGACY_TO_HOME && !/\.[a-z0-9]{2,5}$/i.test(path)) {
    return new Response(null, { status: 302, headers: { Location: SITE + '/', 'Cache-Control': 'no-store' } });
  }
  return notFound();
}

async function getShell(env, origin) {
  let r = await env.ASSETS.fetch(new Request(origin + '/'));
  if (r.status !== 200) r = await env.ASSETS.fetch(new Request(origin + '/index.html'));
  return r;
}

function htmlHeaders(extra) {
  return Object.assign(
    { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
    extra || {}
  );
}

// description লম্বা হলে শব্দ/বাক্যের শেষে কেটে দেয় (আধা-কাটা শব্দ এড়াতে)
function trimDesc(s, max = 300) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const dot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('। '));
  if (dot > max * 0.6) return cut.slice(0, dot + 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > 0 ? cut.slice(0, sp) : cut) + '…';
}

// ডেলিভারি, ফেরত/রিপ্লেসমেন্ট ও ওয়ারেন্টির তথ্য (চারটা সাইটে একই)
const DELIVERY_DHAKA = 80;
const DELIVERY_OUTSIDE = 130;

function shippingSchema() {
  const mk = (rate, minD, maxD, region) => {
    const dest = { '@type': 'DefinedRegion', addressCountry: 'BD' };
    if (region) dest.addressRegion = region;
    return {
      '@type': 'OfferShippingDetails',
      shippingRate: { '@type': 'MonetaryAmount', value: rate, currency: 'BDT' },
      shippingDestination: dest,
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        transitTime: { '@type': 'QuantitativeValue', minValue: minD, maxValue: maxD, unitCode: 'DAY' },
      },
    };
  };
  return [mk(DELIVERY_DHAKA, 1, 2, 'Dhaka'), mk(DELIVERY_OUTSIDE, 3, 4, null)];
}

function returnPolicySchema() {
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'BD',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 7,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/FreeReturn',
    refundType: 'https://schema.org/ExchangeRefund',
  };
}

// ---------- প্রোডাক্ট পেজ রেন্ডার ----------
async function renderProduct(env, origin, p) {
  const shell = await getShell(env, origin);
  if (shell.status !== 200) return shell;

  const url = `${SITE}/product/${p.slug}`;
  const title = `${BRAND} ${p.name} Watch Price in Bangladesh ৳${p.final} | ${TITLE_SUFFIX}`;
  const desc =
    (p.desc && trimDesc(p.desc)) ||
    `Buy original ${BRAND} ${p.name} watch in Bangladesh at ৳${p.final}. Cash on delivery, 2-4 days. WhatsApp 01917080000.`;
  const img = p.img;

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `${BRAND} ${p.name}`,
    image: p.colors.flatMap((c) => c.imgs).slice(0, 6).concat(p.colors.length ? [] : [img]),
    description: desc,
    sku: p.slug,
    brand: { '@type': 'Brand', name: BRAND },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'BDT',
      price: String(p.final),
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      shippingDetails: shippingSchema(),
      hasMerchantReturnPolicy: returnPolicySchema(),
    },
    warranty: {
      '@type': 'WarrantyPromise',
      durationOfWarranty: { '@type': 'QuantitativeValue', value: 1, unitCode: 'ANN' },
    },
  };
  if (!schema.image.length) schema.image = [img];
  const ld = JSON.stringify(schema).replace(/</g, '\\u003c');

  const colorList = p.colors.map((c) => c.name).filter(Boolean).join(', ');
  const waText = encodeURIComponent(`${BRAND} ${p.name} অর্ডার করতে চাই`);
  // ভিজিটরের কাছে মোডালের পেছনে ও Google-এর কাছে দৃশ্যমান আলাদা প্রোডাক্ট কনটেন্ট
  // (index.html-এ body.ssr-product CSS না থাকলে এটা লুকানোই থাকে)
  const seoBlock =
    `<article class="ssr-article" id="seo-content" style="display:none">` +
    `<a href="/" class="ssr-back">← সব ${esc(BRAND)} ঘড়ি</a>` +
    `<h1>${esc(BRAND + ' ' + p.name)} Watch Price in Bangladesh</h1>` +
    `<img src="${esc(img)}" alt="${esc(BRAND + ' ' + p.name)}" width="480" height="480" style="max-width:100%;height:auto;border-radius:16px">` +
    `<p class="ssr-price">মূল্য: ৳${esc(p.final)}</p>` +
    `<p>${esc(desc)}</p>` +
    (colorList ? `<p>রঙ: ${esc(colorList)}</p>` : '') +
    `<p>ডেলিভারি চার্জ: ঢাকার ভেতরে ${DELIVERY_DHAKA} টাকা (১-২ দিন), ঢাকার বাইরে ${DELIVERY_OUTSIDE} টাকা (৩-৪ দিন)। অর্ডার নিশ্চিত হলে ১ দিনের মধ্যে কুরিয়ারে পাঠানো হয়। ১ বছরের অফিসিয়াল ওয়ারেন্টি। ত্রুটি থাকলে ৭ দিনের মধ্যে রিপ্লেসমেন্ট, ডেলিভারি খরচ আমরা বহন করি।</p>` +
    `<p><a href="https://wa.me/8801917080000?text=${waText}" target="_blank" rel="noopener">WhatsApp-এ অর্ডার করুন</a></p>` +
    `<p>Cash on delivery all over Bangladesh. <a href="/">All ${esc(BRAND)} watches</a></p>` +
    `</article>`;

  const setContent = (v) => ({ element(el) { el.setAttribute('content', v); } });

  const rewritten = new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', setContent(desc))
    .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', url); } })
    .on('meta[property="og:title"]', setContent(title))
    .on('meta[property="og:description"]', setContent(desc))
    .on('meta[property="og:url"]', setContent(url))
    .on('meta[property="og:image"]', setContent(img))
    .on('meta[name="twitter:title"]', setContent(title))
    .on('meta[name="twitter:description"]', setContent(desc))
    .on('meta[name="twitter:image"]', setContent(img))
    .on('head', {
      element(el) {
        el.append(`<script type="application/ld+json" id="product-jsonld-ssr">${ld}</script>`, { html: true });
      },
    })
    .on('body', { element(el) { el.setAttribute('class', ((el.getAttribute('class') || '') + ' ssr-product').trim()); } })
    .on(HERO_SELECTOR, { element(el) { el.before(seoBlock, { html: true }); } })
    .on(HERO_SELECTOR + ' h1', { element(el) { el.tagName = 'div'; } })
    .transform(new Response(shell.body, { status: 200, headers: htmlHeaders() }));

  return rewritten;
}

// ---------- sitemap ----------
async function sitemap(env, origin) {
  const list = await loadProducts();
  if (!list) {
    const fb = await env.ASSETS.fetch(new Request(origin + '/sitemap.xml'));
    if (fb.status === 200) return fb;
    return new Response('Sitemap temporarily unavailable', { status: 503 });
  }
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  xml += `  <url><loc>${SITE}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n`;
  for (const pg of Object.keys(STATIC_PAGES)) {
    xml += `  <url><loc>${SITE}${pg}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>\n`;
  }
  for (const c of catList(list)) {
    xml += `  <url><loc>${SITE}/category/${c.slug}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>\n`;
  }
  for (const p of list) {
    xml += `  <url><loc>${SITE}/product/${p.slug}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>\n`;
  }
  xml += '</urlset>';
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, no-transform' },
  });
}

// =====================================================================
// তথ্যের পেজ ও ক্যাটেগরি পেজ
// আসল সাইটের (index.html) হেডার, ফুটার ও ডিজাইনের ভেতরেই দেখায়; Google-এর জন্য সার্ভার থেকেই কনটেন্ট বসে
// =====================================================================

const CONTACT = {
  phone: '01917080000',
  wa: '8801917080000',
  email: 'sales@olevs.bd',
  hours: 'শনি–বৃহস্পতি: সকাল ১০টা – রাত ৮টা (শুক্রবার বন্ধ)',
  address: 'S.R. Ghari Bhavan, 60 Patuatuly Road, Dhaka 1100, Bangladesh',
};

// ক্যাটেগরি তালিকা (প্রোডাক্ট থেকে): sitemap ও ক্যাটেগরি পেজের জন্য
function catList(list) {
  const seen = new Map();
  for (const p of list || []) {
    const c = String(p.cat || '').trim();
    const s = slugify(c);
    if (s && !seen.has(s)) seen.set(s, c);
  }
  return [...seen].map(([slug, name]) => ({ slug, name }));
}


// index.html-এর শেল নিয়ে SEO ট্যাগ বদলায় ও নিজস্ব কনটেন্ট বসায়। body.ssr-page / body.ssr-cat দিয়ে index.html ঠিক করে কী লুকাবে
async function pageResponse(env, origin, { title, desc, path, ld, article, mode }) {
  const shell = await getShell(env, origin);
  if (shell.status !== 200) return shell;
  const url = SITE + path;
  const setContent = (v) => ({ element(el) { el.setAttribute('content', v); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', setContent(desc))
    .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', url); } })
    .on('meta[property="og:title"]', setContent(title))
    .on('meta[property="og:description"]', setContent(desc))
    .on('meta[property="og:url"]', setContent(url))
    .on('meta[name="twitter:title"]', setContent(title))
    .on('meta[name="twitter:description"]', setContent(desc))
    .on('head', {
      element(el) {
        if (ld) el.append(`<script type="application/ld+json" id="page-jsonld-ssr">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`, { html: true });
      },
    })

    .on('body', { element(el) { el.setAttribute('class', ((el.getAttribute('class') || '') + ' ' + (mode === 'cat' ? 'ssr-cat' : 'ssr-page')).trim()); } })
    .on(HERO_SELECTOR, { element(el) { el.before(article, { html: true }); } })
    .on(HERO_SELECTOR + ' h1', { element(el) { el.tagName = 'div'; } })
    .transform(new Response(shell.body, { status: 200, headers: htmlHeaders() }));
}

const orgLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'Store',
  name: SITE_NAME,
  url: SITE + '/',
  logo: LOGO,
  image: OG_IMAGE,
  telephone: '+88' + CONTACT.phone,
  email: CONTACT.email,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'S.R. Ghari Bhavan, 60 Patuatuly Road',
    addressLocality: 'Dhaka',
    postalCode: '1100',
    addressCountry: 'BD',
  },
});

const wa = (txt) => `https://wa.me/${CONTACT.wa}?text=${encodeURIComponent(txt)}`;

const STATIC_PAGES = {
  '/about': () => ({
    title: `আমাদের সম্পর্কে | ${SITE_NAME}`,
    desc: `${SITE_NAME} — বাংলাদেশে অরিজিনাল ${BRAND} ঘড়ির বিশ্বস্ত অনলাইন স্টোর। ক্যাশ অন ডেলিভারি, ১ বছরের অফিসিয়াল ওয়ারেন্টি ও ৭ দিনে রিপ্লেসমেন্ট।`,
    h1: `${SITE_NAME} সম্পর্কে`,
    ld: orgLd(),
    body: `<p>${esc(SITE_NAME)}-এ আমরা বাংলাদেশের ঘড়িপ্রেমীদের হাতে পৌঁছে দিই অরিজিনাল ${esc(BRAND)} ঘড়ি। পুরুষ, নারী ও দৈনন্দিন ব্যবহারের নানা ডিজাইনের ঘড়ি আছে আমাদের সংগ্রহে, আর অর্ডার করলে সারা দেশে ক্যাশ অন ডেলিভারিতে ঘড়ি পৌঁছে যায় আপনার দোরগোড়ায়।</p>
<h2>কেন আমাদের ওপর ভরসা করবেন</h2>
<ul><li>প্রতিটি ঘড়ি ১০০% অরিজিনাল ${esc(BRAND)}, অফিসিয়াল স্টোর থেকে সংগ্রহ করা</li>
<li>১ বছরের অফিসিয়াল ওয়ারেন্টি</li>
<li>ঘড়িতে ত্রুটি থাকলে ডেলিভারির ৭ দিনের মধ্যে রিপ্লেসমেন্ট</li>
<li>ঘড়ি হাতে পেয়ে টাকা দেওয়ার সুবিধা: ঢাকায় ${DELIVERY_DHAKA} টাকা, ঢাকার বাইরে ${DELIVERY_OUTSIDE} টাকা ডেলিভারি চার্জ</li></ul>
<h2>অর্ডার করা কত সহজ</h2>
<p>পছন্দের ঘড়ির পেজে গিয়ে "Order Now" চাপুন, অথবা সরাসরি WhatsApp-এ মেসেজ করুন। আপনার নাম, মোবাইল নম্বর ও ঠিকানা পেলে আমরা অর্ডার নিশ্চিত করে ১ দিনের মধ্যে কুরিয়ারে পাঠিয়ে দিই।</p>
<h2>আমাদের ঠিকানা</h2>
<div class="box"><b>ঠিকানা:</b> ${esc(CONTACT.address)}<br><b>ফোন ও WhatsApp:</b> ${esc(CONTACT.phone)}<br><b>ইমেইল:</b> ${esc(CONTACT.email)}<br><b>সময়:</b> ${esc(CONTACT.hours)}</div>
<a class="btn" href="/">সব ঘড়ি দেখুন</a><a class="btn" href="${esc(wa('আমি ঘড়ি সম্পর্কে জানতে চাই'))}" target="_blank" rel="noopener">WhatsApp করুন</a>`,
  }),
  '/delivery-and-return': () => ({
    title: `ডেলিভারি ও রিপ্লেসমেন্ট নীতি | ${SITE_NAME}`,
    desc: `ঢাকায় ${DELIVERY_DHAKA} টাকা (১-২ দিন), ঢাকার বাইরে ${DELIVERY_OUTSIDE} টাকা (৩-৪ দিন)। ক্যাশ অন ডেলিভারি, ঘড়িতে ত্রুটি থাকলে ৭ দিনে রিপ্লেসমেন্ট।`,
    h1: 'ডেলিভারি ও রিপ্লেসমেন্ট নীতি',
    body: `<h2>ডেলিভারি</h2>
<ul><li>অর্ডার নিশ্চিত হলে ১ দিনের মধ্যে কুরিয়ারে পাঠানো হয়।</li>
<li><b>ঢাকার ভেতরে:</b> ${DELIVERY_DHAKA} টাকা, ১-২ দিন।</li>
<li><b>ঢাকার বাইরে:</b> ${DELIVERY_OUTSIDE} টাকা, ৩-৪ দিন।</li>
<li>দামের ওপর ভিত্তি করে ফ্রি ডেলিভারি নেই।</li>
<li>পেমেন্ট ক্যাশ অন ডেলিভারি, ঘড়ি হাতে পেয়ে টাকা দেবেন।</li></ul>
<h2>৭ দিনের রিপ্লেসমেন্ট</h2>
<ul><li>ঘড়িতে ত্রুটি থাকলে ডেলিভারির ৭ দিনের মধ্যে রিপ্লেসমেন্ট পাবেন।</li>
<li>অর্ডারের মোবাইল নম্বর জানালে আমরা চেক করে নিই।</li>
<li>রিপ্লেসমেন্টের ডেলিভারি খরচ আমরা বহন করি।</li></ul>
<p>বিস্তারিত জানতে বা রিপ্লেসমেন্টের অনুরোধ করতে WhatsApp বা ফোনে যোগাযোগ করুন: ${esc(CONTACT.phone)}।</p>
<a class="btn" href="${esc(wa('রিপ্লেসমেন্ট সম্পর্কে জানতে চাই'))}" target="_blank" rel="noopener">WhatsApp করুন</a>`,
  }),
  '/warranty': () => ({
    title: `১ বছরের অফিসিয়াল ওয়ারেন্টি | ${SITE_NAME}`,
    desc: `${SITE_NAME}-এর প্রতিটি ${BRAND} ঘড়িতে ১ বছরের অফিসিয়াল ওয়ারেন্টি। মোবাইল নম্বর দিলে আমরা চেক করে নিই।`,
    h1: '১ বছরের অফিসিয়াল ওয়ারেন্টি',
    body: `<p>${esc(SITE_NAME)} থেকে কেনা প্রতিটি ${esc(BRAND)} ঘড়িতে ১ বছরের অফিসিয়াল ওয়ারেন্টি আছে।</p>
<h2>ওয়ারেন্টি পেতে</h2>
<ul><li>অর্ডারের সময় দেওয়া মোবাইল নম্বরটি আমাদের জানান, আমরা অর্ডার চেক করে নিই।</li>
<li>ঘড়িতে ত্রুটি থাকলে ডেলিভারির ৭ দিনের মধ্যে রিপ্লেসমেন্ট পাবেন, ডেলিভারি খরচ আমাদের।</li>
<li>ওয়ারেন্টির বিস্তারিত শর্ত জানতে আমাদের সাথে যোগাযোগ করুন।</li></ul>
<a class="btn" href="${esc(wa('ওয়ারেন্টি সম্পর্কে জানতে চাই'))}" target="_blank" rel="noopener">WhatsApp করুন</a>`,
  }),
  '/contact': () => ({
    title: `যোগাযোগ | ${SITE_NAME}`,
    desc: `${SITE_NAME}-এর ফোন, WhatsApp, ইমেইল ও ঠিকানা। ${CONTACT.hours}।`,
    h1: 'যোগাযোগ',
    ld: orgLd(),
    body: `<div class="box"><b>ফোন ও WhatsApp:</b> <a href="tel:${esc(CONTACT.phone)}">${esc(CONTACT.phone)}</a><br>
<b>ইমেইল:</b> <a href="mailto:${esc(CONTACT.email)}">${esc(CONTACT.email)}</a><br>
<b>সময়:</b> ${esc(CONTACT.hours)}<br>
<b>ঠিকানা:</b> ${esc(CONTACT.address)}</div>
<a class="btn" href="${esc(wa('আমি অর্ডার করতে চাই'))}" target="_blank" rel="noopener">WhatsApp-এ অর্ডার করুন</a>
<a class="btn" href="tel:${esc(CONTACT.phone)}">কল করুন</a>`,
  }),
  '/privacy': () => ({
    title: `প্রাইভেসি পলিসি | ${SITE_NAME}`,
    desc: `${SITE_NAME} আপনার নাম, ফোন ও ঠিকানা শুধু অর্ডার ও ডেলিভারির জন্য ব্যবহার করে।`,
    h1: 'প্রাইভেসি পলিসি',
    body: `<h2>আমরা কী তথ্য নিই</h2>
<p>অর্ডারের সময় আমরা আপনার নাম, মোবাইল নম্বর ও ডেলিভারির ঠিকানা নিই। এই তথ্য শুধু অর্ডার নিশ্চিত করা, ডেলিভারি দেওয়া এবং ওয়ারেন্টি বা রিপ্লেসমেন্টের জন্য ব্যবহার করা হয়।</p>
<h2>তথ্য কার সাথে ভাগ হয়</h2>
<p>আমরা আপনার তথ্য বিক্রি করি না। ডেলিভারির জন্য প্রয়োজনে কুরিয়ার সেবাকে ঠিকানা ও ফোন নম্বর জানানো হয়।</p>
<h2>প্রশ্ন বা তথ্য মুছে দেওয়া</h2>
<p>আপনার তথ্য সম্পর্কে প্রশ্ন থাকলে বা মুছে দিতে চাইলে যোগাযোগ করুন: ${esc(CONTACT.email)}, ${esc(CONTACT.phone)}।</p>`,
  }),
  '/terms': () => ({
    title: `শর্তাবলি | ${SITE_NAME}`,
    desc: `${SITE_NAME}-এ অর্ডার, ডেলিভারি, ওয়ারেন্টি ও রিপ্লেসমেন্টের শর্তাবলি।`,
    h1: 'শর্তাবলি',
    body: `<ul><li>সাইটে দেওয়া দাম ও প্রোডাক্টের তথ্য বদলাতে পারে। অর্ডার নিশ্চিতের সময়ের দামই চূড়ান্ত।</li>
<li>অর্ডার ফোন বা WhatsApp-এ নিশ্চিত হওয়ার পর কুরিয়ারে পাঠানো হয়।</li>
<li>ডেলিভারি: ঢাকায় ${DELIVERY_DHAKA} টাকা (১-২ দিন), ঢাকার বাইরে ${DELIVERY_OUTSIDE} টাকা (৩-৪ দিন)। পেমেন্ট ক্যাশ অন ডেলিভারি।</li>
<li>ওয়ারেন্টি ১ বছর। ঘড়িতে ত্রুটি থাকলে ডেলিভারির ৭ দিনের মধ্যে রিপ্লেসমেন্ট, ডেলিভারি খরচ আমাদের।</li>
<li>বিস্তারিত বা সমস্যার জন্য যোগাযোগ করুন: ${esc(CONTACT.phone)}।</li></ul>
<p>আরও দেখুন: <a href="/delivery-and-return">ডেলিভারি ও রিপ্লেসমেন্ট</a>, <a href="/warranty">ওয়ারেন্টি</a>।</p>`,
  }),
};

const PAGE_ICON = { '/about': '⌚', '/delivery-and-return': '🚚', '/warranty': '🛡️', '/contact': '📞', '/privacy': '🔒', '/terms': '📋' };
const PAGE_LABEL = {
  '/about': 'আমাদের সম্পর্কে', '/delivery-and-return': 'ডেলিভারি ও রিপ্লেসমেন্ট', '/warranty': 'ওয়ারেন্টি',
  '/contact': 'যোগাযোগ', '/privacy': 'প্রাইভেসি পলিসি', '/terms': 'শর্তাবলি',
};

// <div class="box">...<br>...</div> -> সারি (লেবেল + মান)
function convertBox(html) {
  return html.replace(/<div class="box">([\s\S]*?)<\/div>/g, (m, inner) => {
    const rows = inner
      .split(/<br\s*\/?>/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const mm = s.match(/^<b>([\s\S]*?)<\/b>\s*([\s\S]*)$/);
        return mm
          ? `<div class="pg-row"><span>${mm[1].replace(/\s*:\s*$/, '')}</span><div>${mm[2]}</div></div>`
          : `<div class="pg-row"><div>${s}</div></div>`;
      })
      .join('');
    return `<div class="pg-rows">${rows}</div>`;
  });
}

// পেজের body-কে কার্ডে ভাগ করে (প্রতিটা h2 = একটা কার্ড) ও বাটনগুলো আলাদা সারিতে রাখে
function cardify(body) {
  const btns = [];
  const rest = body.replace(/<a class="btn"([^>]*)>([\s\S]*?)<\/a>/g, (m, attrs, label) => { btns.push({ attrs, label }); return ''; });
  const parts = rest.split('<h2>');
  let html = '';
  const intro = parts[0].trim();
  if (intro) html += `<section class="pg-card">${convertBox(intro)}</section>`;
  for (const part of parts.slice(1)) {
    const k = part.indexOf('</h2>');
    html += `<section class="pg-card"><h2>${part.slice(0, k)}</h2>${convertBox(part.slice(k + 5).trim())}</section>`;
  }
  if (btns.length) {
    html += `<div class="pg-cta">${btns
      .map((b) => {
        const cls = /wa\.me/.test(b.attrs) ? 'pg-btn wa' : /tel:/.test(b.attrs) ? 'pg-btn' : 'pg-btn alt';
        return `<a class="${cls}"${b.attrs}>${b.label}</a>`;
      })
      .join('')}</div>`;
  }
  return html;
}

async function renderStaticPage(env, origin, path) {
  const def = STATIC_PAGES[path]();
  const rates =
    path === '/delivery-and-return'
      ? `<div class="pg-rates"><div class="pg-rate"><small>ঢাকার ভেতরে</small><b>৳${DELIVERY_DHAKA}</b><span>১-২ দিনে ডেলিভারি</span></div>` +
        `<div class="pg-rate"><small>ঢাকার বাইরে</small><b>৳${DELIVERY_OUTSIDE}</b><span>৩-৪ দিনে ডেলিভারি</span></div></div>`
      : '';
  const more = Object.keys(STATIC_PAGES).filter((p) => p !== path).map((p) => `<a href="${p}">${esc(PAGE_LABEL[p])}</a>`).join('');
  const article =
    `<main class="pg-main" id="seo-content" style="display:none">` +
    `<nav class="pg-crumb" aria-label="Breadcrumb"><a href="/">হোম</a> › <span>${esc(def.h1)}</span></nav>` +
    `<div class="pg-head"><div class="pg-ico">${PAGE_ICON[path] || ''}</div><h1>${esc(def.h1)}</h1><p class="pg-lead">${esc(def.desc)}</p></div>` +
    rates + cardify(def.body) +
    `<div class="pg-more"><h3>আরও দেখুন</h3>${more}</div></main>`;
  const bc = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: def.h1, item: SITE + path },
    ],
  };
  let ld = { '@context': 'https://schema.org', '@graph': [bc] };
  if (def.ld) { const { '@context': _c, ...rest } = def.ld; ld = { '@context': 'https://schema.org', '@graph': [rest, bc] }; }
  return pageResponse(env, origin, { title: def.title, desc: def.desc, path, ld, article, mode: 'page' });
}

async function renderCategory(env, origin, slug, list) {
  const items = list.filter((p) => slugify(p.cat) === slug);
  if (!items.length) return null;
  const name = items[0].cat;
  const path = `/category/${slug}`;
  const title = `${name} ${BRAND} Watch Price in Bangladesh | ${SITE_NAME}`;
  const desc = `${name} ক্যাটেগরির অরিজিনাল ${BRAND} ঘড়ি, ${items.length}টি মডেল। ক্যাশ অন ডেলিভারি, ১ বছরের ওয়ারেন্টি। দাম ৳${Math.min(...items.map((p) => p.final))} থেকে।`;
  const lead =
    `${SITE_NAME}-এ ${name} ক্যাটেগরির ${items.length}টি অরিজিনাল ${BRAND} ঘড়ি আছে। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি, ঢাকায় ${DELIVERY_DHAKA} টাকা আর ঢাকার বাইরে ${DELIVERY_OUTSIDE} টাকা। প্রতিটি ঘড়িতে ১ বছরের অফিসিয়াল ওয়ারেন্টি।`;
  // JS চালু হয়ে প্রোডাক্ট গ্রিড লোড হলে index.html এই তালিকা লুকিয়ে দেয় (body.cat-ready)
  const ssrList = items.map((p) => `<li><a href="/product/${esc(p.slug)}">${esc(BRAND + ' ' + p.name)}</a> — ৳${esc(p.final)}</li>`).join('');
  const article =
    `<section class="cat-intro" id="seo-content" data-cat="${esc(name)}" style="display:none">` +
    `<nav class="pg-crumb" aria-label="Breadcrumb"><a href="/">হোম</a> › <span>${esc(name)}</span></nav>` +
    `<h1>${esc(name)} ${esc(BRAND)} ঘড়ি</h1><p class="pg-lead">${esc(lead)}</p>` +
    `<ul class="cat-ssr-list">${ssrList}</ul></section>`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
          { '@type': 'ListItem', position: 2, name, item: SITE + path },
        ],
      },
      {
        '@type': 'ItemList',
        itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/product/${p.slug}` })),
      },
    ],
  };
  return pageResponse(env, origin, { title, desc, path, ld, article, mode: 'cat' });
}


// ---------- main ----------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    let path = url.pathname;

    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

    if (path === '/sitemap.xml') return sitemap(env, origin);

    // তথ্যের পেজ (about, delivery-and-return ইত্যাদি)
    const lp = path.replace(/\/+$/, '');
    if (STATIC_PAGES[lp]) {
      if (path !== lp) return redirect(SITE + lp);
      return renderStaticPage(env, origin, lp);
    }

    // ক্যাটেগরি পেজ
    const cm = path.match(/^\/category\/([^/]+)\/?$/);
    if (cm) {
      let cslug = cm[1];
      try { cslug = decodeURIComponent(cslug); } catch (e) {}
      cslug = slugify(cslug);
      const clist = await loadProducts();
      if (clist) {
        const resp = await renderCategory(env, origin, cslug, clist);
        if (resp) {
          if (path !== `/category/${cslug}`) return redirect(`${SITE}/category/${cslug}`);
          return resp;
        }
      }
      return redirect(SITE + '/');
    }

    // /product বা /product/ (স্লাগ ছাড়া) -> হোমপেজ
    if (path === '/product' || path === '/product/') return redirect(SITE + '/');

    // প্রোডাক্ট পেজ
    const pm = path.match(/^\/product\/(.+)$/);
    if (pm) {
      let rawSlug = pm[1].replace(/\/+$/, '');
      try { rawSlug = decodeURIComponent(rawSlug); } catch (e) {}
      rawSlug = rawSlug.split('/').pop();

      const list = await loadProducts();

      if (!list) {
        // Firestore সাময়িক বন্ধ: ভুল 404 না দিয়ে পেজ চালু রাখি (নিজের canonical সহ)
        const shell = await getShell(env, origin);
        const selfUrl = `${SITE}/product/${slugify(rawSlug)}`;
        return new HTMLRewriter()
          .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', selfUrl); } })
          .transform(new Response(shell.body, { status: 200, headers: htmlHeaders() }));
      }

      const exact = list.find((p) => p.slug === rawSlug);
      if (exact) {
        if (path !== `/product/${exact.slug}`) return redirect(`${SITE}/product/${exact.slug}`);
        return renderProduct(env, origin, exact);
      }
      return miss(path);
    }

    // SPA রুট: /admin /cart /order (সার্চ ইঞ্জিনে আসবে না)
    if (/^\/(admin|cart|order)\/?$/.test(path)) {
      const shell = await getShell(env, origin);
      return new Response(shell.body, { status: shell.status, headers: htmlHeaders({ 'X-Robots-Tag': 'noindex, nofollow' }) });
    }

    // হোমপেজ ও স্ট্যাটিক ফাইল (ছবি, css, js, robots.txt ইত্যাদি)
    const res = await env.ASSETS.fetch(request);
    if (res.status >= 300 && res.status < 400) return res;
    if (res.status === 200) {
      // হোমপেজ ছাড়া অন্য কোনো পথে HTML ফিরলে সেটা Pages-এর SPA fallback; সত্যিকারের 404 দিই
      const ct = res.headers.get('Content-Type') || '';
      if (path !== '/' && ct.includes('text/html')) return miss(path);
      return res;
    }
    return miss(path);
  },
};