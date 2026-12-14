# olevs.bd — ডিপ্লয় গাইড

## ফোল্ডারের গঠন (GitHub repo-র root-এ)

```
olevs (repo)
├── _worker.js          ← সার্ভারের কোড (সাইটে সরাসরি খোলা যায় না)
├── wrangler.jsonc      ← Cloudflare Workers কনফিগ
├── README.md
└── public/             ← শুধু এই ফোল্ডারের ফাইল সাইটে খোলা যায়
    ├── index.html, 404.html, robots.txt, site.webmanifest
    └── assets/ (logo.png, og-image-v2.png, favicon, আইকন)
```

## ১) কনফিগ
Firebase (`olevs-bd`), ছবির Worker ও R2 bucket (`my-images`, ফোল্ডার `olevs-products/`) সব `index.html` ও `_worker.js`-এ বসানো আছে।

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
