export type Lang = 'hi' | 'en';

export const categories = {
  schemes: { hi: 'योजनाएँ', en: 'Schemes' },
  'jobs-exams': { hi: 'नौकरी-परीक्षा', en: 'Jobs & Exams' },
  farming: { hi: 'खेती', en: 'Farming' },
  money: { hi: 'पैसा', en: 'Money' },
  weather: { hi: 'मौसम', en: 'Weather' },
  health: { hi: 'सेहत', en: 'Health' },
  sports: { hi: 'खेल', en: 'Sports' },
  entertainment: { hi: 'मनोरंजन', en: 'Entertainment' },
  tech: { hi: 'टेक', en: 'Tech' },
  nation: { hi: 'देश', en: 'Nation' },
} as const;

// One line on what each section covers, used as the section page's description in search results.
export const sectionAbout = {
  schemes: { hi: 'सरकारी योजनाओं की ताज़ा ख़बरें: कौन पात्र है, कितना पैसा मिलेगा, आवेदन कैसे और कब तक करें। आधिकारिक सूचना से, आसान हिंदी में।', en: 'Latest on government schemes: who is eligible, how much you get, how and by when to apply. From official notices, in plain language.' },
  'jobs-exams': { hi: 'सरकारी नौकरी और परीक्षा की ताज़ा ख़बरें: भर्ती, फ़ॉर्म की last date, admit card, answer key और रिज़ल्ट। SSC, NTA, UPPSC, BPSC, UP Board की आधिकारिक सूचना से।', en: 'Latest government jobs and exams: vacancies, last dates, admit cards, answer keys and results, from official SSC, NTA, UPPSC, BPSC and UP Board notices.' },
  farming: { hi: 'किसानों के काम की ख़बरें: MSP, खाद और बीज पर सब्सिडी, PM Kisan, फसल बीमा और मौसम की सलाह। आधिकारिक सूचना से, आसान हिंदी में।', en: 'News farmers can use: MSP, fertiliser and seed subsidy, PM Kisan, crop insurance and weather advice, from official notices.' },
  money: { hi: 'आपके पैसे की ख़बरें: RBI और SEBI के नियम, बैंक, लोन, बचत, महंगाई और ठगी से बचाव। आधिकारिक सूचना से, आसान हिंदी में।', en: 'News about your money: RBI and SEBI rules, banks, loans, savings, inflation and fraud alerts, from official notices.' },
  weather: { hi: 'मौसम और आपदा की चेतावनी: बारिश, लू, ठंड, चक्रवात और प्रदूषण पर आधिकारिक अलर्ट और बचाव के उपाय।', en: 'Weather and disaster alerts: rain, heat, cold, cyclones and pollution, with official advice on staying safe.' },
  health: { hi: 'सेहत की ख़बरें: सरकारी अस्पताल, मुफ़्त इलाज की योजनाएँ, दवाओं के दाम और टीकाकरण। आधिकारिक सूचना से, आसान हिंदी में।', en: 'Health news: government hospitals, free treatment schemes, medicine prices and vaccination, from official notices.' },
  sports: { hi: 'खेल की ख़बरें: क्रिकेट (टीम इंडिया, BCCI, ICC), ट्रायल, चयन, खेलो इंडिया, छात्रवृत्ति और भारतीय खिलाड़ियों के नतीजे। आधिकारिक सूचना से।', en: 'Sports news: cricket (Team India, BCCI, ICC), trials, selections, Khelo India, scholarships and results of Indian players, from official notices.' },
  entertainment: { hi: 'फ़िल्में, वेब सीरीज़ और OTT: box office collection, रिलीज़ की तारीख़ें, समीक्षकों की राय और सितारों से जुड़ी ख़बरें।', en: 'Movies, web series and OTT: box office collections, release dates, what critics say and celebrity news.' },
  tech: { hi: 'फ़ोन, ऐप और गैजेट की ख़बरें: नए फ़ोन, software update, दाम और काम की टेक जानकारी।', en: 'Phones, apps and gadgets: launches, software updates, prices and useful tech news.' },
  nation: { hi: 'देश की वे ख़बरें जो आपकी रोज़ की ज़िंदगी पर असर डालती हैं: रेल, दस्तावेज़, नए नियम और सरकारी फ़ैसले, आसान हिंदी में।', en: 'National news that touches daily life: railways, documents, new rules and government decisions, in plain language.' },
} as const;

export const t = {
  hi: {
    tagline: 'छोटे शहरों की बड़ी ख़बरें',
    meaning: 'आपके लिए इसका मतलब',
    keyFacts: 'मुख्य बातें',
    faq: 'सवाल-जवाब',
    source: 'स्रोत',
    viewSource: 'मूल सूचना देखें',
    basedOnReports: 'इन ख़बरों के आधार पर',
    aiNoteReport: 'यह ख़बर ऊपर दी गई मीडिया रिपोर्टों के आधार पर AI की मदद से लिखी गई और अपने-आप छपी; हर आँकड़ा उसी रिपोर्ट का है जिसका नाम लिखा है। संपादक इसे छपने के बाद जाँचते हैं।',
    latest: 'ताज़ा',
    latestNews: 'ताज़ा ख़बरें',
    homeDescription: 'सरकारी योजनाएँ, भर्ती और परीक्षा की तारीख़ें, रिज़ल्ट, किसान और पैसे की ख़बरें: सीधे आधिकारिक स्रोत से, आसान हिंदी में, "आपके लिए इसका मतलब" के साथ। उत्तर प्रदेश, बिहार, मध्य प्रदेश और दिल्ली पर ख़ास नज़र।',
    minRead: 'मिनट',
    published: 'प्रकाशित',
    updated: 'अपडेट',
    correction: 'सुधार',
    home: 'होम',
    aiNote: 'यह ख़बर आधिकारिक सूचना से AI की मदद से लिखी गई और प्रकाशन से पहले संपादक ने जाँची।',
    aiNoteAuto: 'यह रोज़मर्रा की सूचना आधिकारिक स्रोत से AI की मदद से लिखी गई और अपने-आप छपी; संपादक इसे छपने के बाद जाँचते हैं।',
    reportError: 'गलती बताएँ',
    siteNote: 'हर ख़बर आधिकारिक स्रोत से, AI की मदद से लिखी जाती है। संपादक हर ख़बर मंज़ूर करते हैं; केवल रोज़मर्रा की सूचनाएँ अपने-आप छपती हैं और बाद में जाँची जाती हैं।',
    yourTown: 'आपका कस्बा',
    weather: 'आज का मौसम',
    mandi: 'मंडी भाव',
    switchLang: 'EN',
    topStories: 'मुख्य ख़बरें',
    samjhiye: 'समझिए',
    more: 'और',
    moreIn: 'और ख़बरें',
    soon: 'इस विषय पर जल्द ख़बरें आएँगी।',
    sections: 'विषय',
    aboutKasba: 'कस्बा',
    policies: 'नीतियाँ',
    share: 'WhatsApp पर भेजें',
    shareAsk: 'काम की ख़बर लगी? WhatsApp पर अपनों को भेजें',
    alsoRead: 'यह भी पढ़ें',
    addCalendar: 'कैलेंडर में जोड़ें',
    deadlines: 'आख़िरी तारीख़ें',
    deadlinesNote: 'फ़ॉर्म, फ़ीस, परीक्षा और योजनाओं की आने वाली अंतिम तिथियाँ, आधिकारिक सूचनाओं से।',
    noDeadlines: 'अभी कोई आने वाली आख़िरी तारीख़ नहीं है।',
    today: 'आज',
    daysLeft: (n: number) => (n === 1 ? 'कल' : `${n} दिन बाक़ी`),
    allDeadlines: 'सभी तारीख़ें',
    glossary: 'शब्दकोश',
    glossaryNote: 'सरकारी सूचनाओं में आने वाले शब्द, आसान हिंदी में।',
    checked: 'आधिकारिक सूचना से मिलाया',
    fromRecord: 'रिकॉर्ड से',
    fromRecordNote: 'यह ख़बर अदालत के फ़ैसले या आधिकारिक रिकॉर्ड पर आधारित है। इसमें केवल वही है जो रिकॉर्ड में लिखा है।',
    allDistricts: 'सभी ज़िले',
    chooseDistrict: 'अपना ज़िला चुनें',
    go: 'देखें',
    districtNews: (n: string) => `${n} की ख़बरें`,
    districtSoon: (st: string) => `इस ज़िले की अपनी ख़बरें जल्द आएँगी। तब तक ${st} और देश की ज़रूरी ख़बरें:`,
    stateNews: 'पूरे प्रदेश की ख़बरें',
    nationNews: 'देश की ज़रूरी ख़बरें',
    stateSoon: (st: string) => `${st} की ख़बरें जल्द आएँगी।`,
    districtsLabel: 'ज़िले',
    localPapers: 'स्थानीय अख़बारों से',
    localPapersNote: 'ये सुर्खियाँ स्थानीय अख़बारों की हैं, कस्बा की नहीं। कस्बा ने इन्हें न लिखा है, न जाँचा है; पूरी ख़बर अख़बार की साइट पर पढ़ें।',
  },
  en: {
    tagline: 'Big news for small towns',
    meaning: 'What this means for you',
    keyFacts: 'Key facts',
    faq: 'Questions and answers',
    source: 'Source',
    viewSource: 'Read the original notice',
    basedOnReports: 'Based on reports from',
    aiNoteReport: 'This story was written with AI from the news reports listed above and published automatically; each figure is credited to the outlet that reported it. An editor reviews it after publishing.',
    latest: 'Latest',
    latestNews: 'Latest news',
    homeDescription: 'Government schemes, job and exam dates, results, farming and money news from official sources, in plain language, with what each one means for you. Focused on Uttar Pradesh, Bihar, Madhya Pradesh and Delhi.',
    minRead: 'min read',
    published: 'Published',
    updated: 'Updated',
    correction: 'Correction',
    home: 'Home',
    aiNote: 'This story was drafted with AI from an official notice and checked by an editor before publishing.',
    aiNoteAuto: 'This routine notice was drafted with AI from an official source and published automatically; an editor reviews it after publishing.',
    reportError: 'Report an error',
    siteNote: 'Every story is drafted with AI from an official source. An editor approves each one, except routine notices, which publish automatically and are reviewed after.',
    yourTown: 'Your town',
    weather: "Today's weather",
    mandi: 'Mandi price',
    switchLang: 'हिंदी',
    topStories: 'Top stories',
    samjhiye: 'Samjhiye: explainers',
    more: 'More',
    moreIn: 'More stories',
    soon: 'Stories in this section are coming soon.',
    sections: 'Sections',
    aboutKasba: 'Kasba',
    policies: 'Policies',
    share: 'Share on WhatsApp',
    shareAsk: 'Found this useful? Send it on WhatsApp',
    alsoRead: 'Also read',
    addCalendar: 'Add to calendar',
    deadlines: 'Last dates',
    deadlinesNote: 'Upcoming last dates for forms, fees, exams and schemes, from official notices.',
    noDeadlines: 'No upcoming last dates right now.',
    today: 'Today',
    daysLeft: (n: number) => (n === 1 ? 'Tomorrow' : `${n} days left`),
    allDeadlines: 'All last dates',
    glossary: 'Glossary',
    glossaryNote: 'Words from official notices, in plain language.',
    checked: 'Checked against the official notice',
    fromRecord: 'From the record',
    fromRecordNote: 'This story is based on a court judgment or official record and reports only what the record says.',
    allDistricts: 'All districts',
    chooseDistrict: 'Choose your district',
    go: 'Go',
    districtNews: (n: string) => `News for ${n}`,
    districtSoon: (st: string) => `Stories for this district are coming soon. Meanwhile, the key news for ${st} and India:`,
    stateNews: 'Across the state',
    nationNews: 'Key national news',
    stateSoon: (st: string) => `${st} stories are coming soon.`,
    districtsLabel: 'Districts',
    localPapers: 'From local papers (in Hindi)',
    localPapersNote: "These headlines are from local newspapers, not Kasba. Kasba did not write or check them; read the full story on the paper's site.",
  },
} as const;

// Order of sections in the navigation and on the homepage.
export const sectionOrder = ['schemes', 'jobs-exams', 'farming', 'money', 'weather', 'health', 'sports', 'entertainment', 'tech', 'nation'] as const;
export type Section = (typeof sectionOrder)[number];
export const secColor = (c: string) => `--sec: var(--c-${c})`;
// English is the main language since Dec 2026: its home is /, the Hindi home is /hi.
export const homePath = (lang: Lang) => (lang === 'hi' ? '/hi' : '/');
export const sectionPath = (lang: Lang, c: string) => (lang === 'hi' ? `/section/${c}` : `/en/section/${c}`);

export const storyPath = (lang: Lang, slug: string) =>
  lang === 'hi' ? `/story/${slug}` : `/en/story/${slug}`;

export const dateFmt = (lang: Lang, d: Date) =>
  new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata',
  }).format(d);

// Devanagari reads slower than English, so Hindi uses a lower words-per-minute.
export const readMinutes = (text: string, lang: Lang) =>
  Math.max(1, Math.round(text.trim().split(/\s+/).length / (lang === 'hi' ? 160 : 220)));

// Whole days from today (India time) to a date; 0 means today.
export const daysUntil = (d: Date, now = new Date()) => {
  const day = (x: Date) => Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(x));
  return Math.round((day(d) - day(now)) / 86400000);
};

// Google Calendar link for an all-day reminder on a last date.
export const calendarLink = (title: string, d: Date, details: string) => {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d).replace(/-/g, '');
  const next = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(d.getTime() + 86400000)).replace(/-/g, '');
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${ymd}/${next}`, details });
  return `https://calendar.google.com/calendar/render?${q}`;
};
