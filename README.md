# olevs.bd — ডিপ্লয় গাইড

## ফোল্ডারের গঠন (GitHub repo-র একদম root-এ রাখুন)

```
olevs.bd/
├── index.html          ← পুরো সাইট (হোমপেজ, কার্ট, অ্যাডমিন, ইনভয়েস)
├── _worker.js          ← SEO, sitemap, প্রোডাক্ট/ক্যাটেগরি/তথ্যের পেজ, 404
├── 404.html            ← সুন্দর 404 পেজ
├── robots.txt
├── site.webmanifest
└── assets/
    ├── logo.png                 ← আপনার ক্রাউন লোগো (হেডার, ইনভয়েস, 404)
    ├── icon-512.png / icon-192.png
    ├── favicon.ico / favicon-32.png / favicon-48.png
    ├── apple-touch-icon.png     ← মোবাইলের হোমস্ক্রিন আইকন
    └── og-image.png (1200x630)  ← WhatsApp / Facebook শেয়ার প্রিভিউ
```

## ১) আপলোডের আগে
`index.html` ও `_worker.js`-এ Firebase (`olevs-bd`) বসানো আছে। শুধু `index.html`-এর এই দুটো মান বাকি:

| কী | কোথায় |
|---|---|
| `WORKER_URL` | ছবি আপলোডের Cloudflare Worker-এর লিংক |
| `R2_PUBLIC_URL` | R2 bucket-এর পাবলিক লিংক |

ফোন, ঠিকানা, ইমেইল, WhatsApp নম্বর, লোগো, SEO ট্যাগ সব বসানো আছে।

## ২) Cloudflare Pages
- GitHub repo connect করুন → Framework: **None**, Build command: **খালি**, Output directory: **/**
- Custom domain: `olevs.bd`

## ৩) Firebase
- Authentication → Email/Password চালু করে অ্যাডমিন ইউজার বানান
- Firestore Database তৈরি করুন; Rules ট্যাবে `firestore.rules` ফাইলের লেখা বসিয়ে Publish করুন
- `products`, `orders`, `banners` কালেকশন অ্যাপ নিজেই বানায়

## ৪) প্রোডাক্ট তোলা
অ্যাডমিন প্যানেল → Products → **CSV Import** দিয়ে CSV আপলোড করুন। কালার ও ছবি পরে Edit থেকে দেবেন।

## ৫) ডিপ্লয়ের পর যাচাই
- `https://olevs.bd/sitemap.xml` ও `https://olevs.bd/robots.txt` খুলে দেখুন
- Google Search Console-এ সাইটম্যাপ জমা দিন
- Facebook Sharing Debugger-এ হোমপেজের লিংক দিয়ে শেয়ার প্রিভিউ দেখুন
