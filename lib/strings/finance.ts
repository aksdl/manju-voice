// "पैसों की मदद" (help with treatment costs): questions and scheme cards, Hindi + English.
// DRAFT Hindi written by Claude Code on 29 Nov 2026 — shown to the team for review; a native speaker
// should check it before real use. Other languages come from the same Sarvam translation as the rest.
//
// Facts checked on 29 Nov 2026 against official pages (linked on each card). Amounts are given only
// where the official source states them; everything says "may" — the hospital's Ayushman Mitra or
// social worker confirms. Nothing here names or suggests a medicine.

export type Line = { hi: string; en: string };

export const financeUi = {
  homeButton: { hi: "पैसों की मदद", en: "Help with costs" },
  offer: {
    hi: "इलाज के ख़र्च के लिए सरकारी मदद मिल सकती है। जानने के लिए नीचे का बटन दबाइए।",
    en: "There may be government help with treatment costs. Tap the button below to find out.",
  },
  later: { hi: "बाद में", en: "Later" },
  intro: {
    hi: "इलाज के ख़र्च में सरकार से मदद मिल सकती है। मैं चार छोटे सवाल पूछूँगी। बोलकर या बटन दबाकर जवाब दीजिए।",
    en: "The government may help with treatment costs. I will ask four short questions. Answer by speaking or by pressing a button.",
  },
  dontKnow: { hi: "पता नहीं", en: "Don't know" },
  results: {
    hi: "आपके लिए ये मदद हो सकती है। हर एक पर दबाकर सुनिए।",
    en: "This help may be available to you. Tap each one to listen.",
  },
  // Spoken (like a person would say it): "{n} तरह की मदद… जैसे — …। हर एक पर दबाकर पूरी बात सुनिए।" DRAFT.
  resultsSpokenIntro: { hi: "आपके लिए {n} तरह की मदद हो सकती है। जैसे —", en: "{n} kinds of help may be available to you. For example —" },
  resultsSpokenOutro: { hi: "हर एक पर दबाकर पूरी बात सुनिए।", en: "Tap each one to hear all about it." },
  disclaimer: {
    hi: "यह सिर्फ़ जानकारी है। पक्का पता अस्पताल के आयुष्मान मित्र या सोशल वर्कर से कीजिए।",
    en: "This is information only. Confirm with the hospital's Ayushman Mitra or social worker.",
  },
  bring: { hi: "साथ ले जाइए", en: "Bring" },
  where: { hi: "कहाँ जाएँ", en: "Where to go" },
  again: { hi: "फिर से पूछिए", en: "Ask again" },
  source: { hi: "स्रोत", en: "Source" },
} as const;

export type QuestionId = "card" | "ration" | "age70" | "govtJob";

/** {patient} = what she calls the patient. */
export const financeQuestions: { id: QuestionId; line: Line }[] = [
  { id: "card", line: { hi: "क्या आपके पास आयुष्मान कार्ड है?", en: "Do you have an Ayushman card?" } },
  { id: "ration", line: { hi: "क्या आपके घर में राशन कार्ड है?", en: "Does your family have a ration card?" } },
  { id: "age70", line: { hi: "क्या {patient} की उम्र 70 साल या उससे ज़्यादा है?", en: "Is {patient} 70 years old or more?" } },
  { id: "govtJob", line: { hi: "क्या घर में कोई सरकारी नौकरी करता है?", en: "Does anyone in the family have a government job?" } },
];

export type SchemeCard = {
  id: string;
  title: Line;
  gives: Line;
  bring: Line | null;
  where: Line;
  source: { name: string; url: string } | null;
  call?: string; // a helpline she can call with one tap (e.g. 14555)
  more?: { name: string; url: string }[]; // further sources (listed on the Sources page)
};

export const SCHEMES: Record<string, SchemeCard> = {
  ayushmanUse: {
    id: "ayushmanUse",
    title: { hi: "आयुष्मान कार्ड (PM-JAY)", en: "Ayushman card (PM-JAY)" },
    gives: {
      hi: "सूचीबद्ध अस्पताल में कीमो समेत कैंसर का इलाज बिना पैसे दिए, परिवार के लिए हर साल ₹5 लाख तक।",
      en: "Cashless cancer treatment, including chemotherapy, at listed hospitals: up to ₹5 lakh per family per year.",
    },
    bring: { hi: "आयुष्मान कार्ड, आधार कार्ड", en: "Ayushman card, Aadhaar card" },
    where: { hi: "अस्पताल में आयुष्मान मित्र की डेस्क पर कार्ड दिखाइए।", en: "Show the card at the hospital's Ayushman Mitra desk." },
    source: { name: "National Health Authority — PM-JAY", url: "https://pmjay.gov.in/" },
  },
  ayushmanCheck: {
    id: "ayushmanCheck",
    title: { hi: "आयुष्मान कार्ड (PM-JAY) — नाम जाँचिए", en: "Ayushman card (PM-JAY) — check your name" },
    gives: {
      hi: "हो सकता है आपके परिवार का नाम पहले से सूची में हो। तब कीमो समेत कैंसर का इलाज हर साल ₹5 लाख तक मुफ़्त।",
      en: "Your family may already be on the list. Then cancer treatment, including chemotherapy, is free up to ₹5 lakh a year.",
    },
    bring: { hi: "आधार कार्ड (मोबाइल नंबर जुड़ा हुआ), राशन कार्ड", en: "Aadhaar card (linked to a mobile number), ration card" },
    where: {
      hi: "हेल्पलाइन 14555 पर फ़ोन कीजिए, या पास के जन सेवा केंद्र (CSC) जाइए।",
      en: "Call the helpline 14555, or go to the nearest Common Service Centre (CSC).",
    },
    source: { name: "National Health Authority — PM-JAY", url: "https://pmjay.gov.in/" },
    call: "14555",
  },
  vayVandana: {
    id: "vayVandana",
    title: { hi: "आयुष्मान वय वंदना कार्ड (70+)", en: "Ayushman Vay Vandana card (70+)" },
    gives: {
      hi: "70 साल या उससे ज़्यादा उम्र वालों को, किसी भी आमदनी पर, हर साल ₹5 लाख तक मुफ़्त इलाज।",
      en: "Everyone aged 70 or more, whatever the income: free treatment up to ₹5 lakh a year.",
    },
    bring: { hi: "आधार कार्ड", en: "Aadhaar card" },
    where: { hi: "हेल्पलाइन 14555 पर फ़ोन कीजिए, या आयुष्मान ऐप से बनवाइए।", en: "Call the helpline 14555, or apply in the Ayushman app." },
    source: { name: "Press Information Bureau (Govt. of India)", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2082288" },
    call: "14555",
  },
  hmcpf: {
    id: "hmcpf",
    title: { hi: "स्वास्थ्य मंत्री कैंसर रोगी निधि", en: "Health Minister's Cancer Patient Fund" },
    gives: {
      hi: "ग़रीबी रेखा से नीचे के परिवारों को क्षेत्रीय कैंसर केंद्र (RCC) में इलाज के लिए आर्थिक मदद। पहले से किया ख़र्च वापस नहीं मिलता, इसलिए इलाज से पहले आवेदन कीजिए।",
      en: "Money for treatment at a Regional Cancer Centre (RCC), for families below the poverty line. Money already spent is not paid back, so apply before treatment.",
    },
    bring: {
      hi: "आवेदन फ़ॉर्म (डॉक्टर और मेडिकल सुपरिंटेंडेंट के हस्ताक्षर), आय प्रमाण पत्र, राशन कार्ड",
      en: "Application form (signed by the treating doctor and the Medical Superintendent), income certificate, ration card",
    },
    where: { hi: "क्षेत्रीय कैंसर केंद्र (RCC) या सरकारी अस्पताल में।", en: "At a Regional Cancer Centre (RCC) or the government hospital." },
    source: {
      name: "Ministry of Health & Family Welfare — Rashtriya Arogya Nidhi",
      url: "https://main.mohfw.gov.in/major-programmes/poor-patients-financial-assistance/ran-health-ministers-cancer-patient-fund",
    },
  },
  stateScheme: {
    id: "stateScheme",
    title: { hi: "राज्य सरकार की योजना", en: "Your state's scheme" },
    gives: {
      hi: "आयुष्मान सूची में नाम न हो, तब भी राज्य की अपनी योजना हो सकती है (जैसे उत्तर प्रदेश में मुख्यमंत्री जन आरोग्य अभियान)।",
      en: "Even if your name is not on the Ayushman list, your state may have its own scheme (e.g. Mukhyamantri Jan Arogya Abhiyan in Uttar Pradesh).",
    },
    bring: { hi: "राशन कार्ड, आधार कार्ड", en: "Ration card, Aadhaar card" },
    where: { hi: "अस्पताल के आयुष्मान मित्र से पूछिए।", en: "Ask the hospital's Ayushman Mitra." },
    source: null,
  },
  railway: {
    id: "railway",
    title: { hi: "ट्रेन किराए में छूट", en: "Train fare concession" },
    gives: {
      hi: "इलाज के लिए जाने पर मरीज़ का स्लीपर और थर्ड एसी का पूरा किराया माफ़, और एक साथी को 75% छूट।",
      en: "Travelling for treatment: the patient's sleeper and 3AC fare is fully waived, and one escort gets 75% off.",
    },
    bring: { hi: "कैंसर अस्पताल से रेलवे छूट का प्रमाण पत्र", en: "The railway concession certificate from the cancer hospital" },
    where: { hi: "स्टेशन के रिज़र्वेशन काउंटर पर।", en: "At the station's reservation counter." },
    source: {
      name: "Indian Railways — concession rules",
      url: "https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?StaticPage=conc_Rules.html",
    },
  },
  janAushadhi: {
    id: "janAushadhi",
    title: { hi: "जन औषधि केंद्र", en: "Jan Aushadhi store" },
    gives: {
      hi: "कई दवाइयाँ ब्रांड वाली दवाओं से 50 से 80 प्रतिशत सस्ती। दवा बदलने से पहले डॉक्टर से ज़रूर पूछिए।",
      en: "Many medicines are 50–80% cheaper than brands. Always ask the doctor before changing any medicine.",
    },
    bring: { hi: "डॉक्टर की पर्ची", en: "The doctor's prescription" },
    where: { hi: "पास का जन औषधि केंद्र।", en: "The nearest Jan Aushadhi Kendra." },
    source: {
      name: "Department of Pharmaceuticals — PMBJP",
      url: "https://pharma-dept.gov.in/sites/default/files/Website%20updation%202022%20PMBJP-1.pdf",
    },
  },
  // Checked on 30 Nov 2026 on the Indian Cancer Society's own page: "Maximum sanction Rs 5 lakhs",
  // "Family income should not exceed Rs 4 lakh per year", "treated at ICS empanelled hospital only"
  // (the list includes Tata Memorial, Mumbai and Homi Bhabha Cancer Hospital, Varanasi). Helpline from its site.
  // Hindi DRAFT (approved by the user as a draft, 30 Nov 2026).
  icsCureFund: {
    id: "icsCureFund",
    title: { hi: "इंडियन कैंसर सोसाइटी — कैंसर क्योर फ़ंड", en: "Indian Cancer Society — Cancer Cure Fund" },
    gives: {
      hi: "जिन परिवारों की सालाना आमदनी 4 लाख रुपये तक है, उन्हें कीमो, रेडिएशन और ऑपरेशन के लिए 5 लाख रुपये तक की मदद मिल सकती है।",
      en: "Families earning up to ₹4 lakh a year may get up to ₹5 lakh for chemotherapy, radiation and surgery.",
    },
    bring: null,
    where: {
      hi: "यह मदद सिर्फ़ उनसे जुड़े अस्पतालों में मिलती है, जैसे टाटा मेमोरियल, और वाराणसी का होमी भाभा कैंसर अस्पताल। अपने अस्पताल के सोशल वर्कर से पूछिए।",
      en: "Only at its partner hospitals, such as Tata Memorial and Homi Bhabha Cancer Hospital, Varanasi. Ask your hospital's social worker.",
    },
    source: { name: "Indian Cancer Society — Cancer Cure Fund", url: "https://www.indiancancersociety.org/what-do-we-do/cancer-cure" },
    call: "1800-22-1951",
  },
  socialWorker: {
    id: "socialWorker",
    title: { hi: "अस्पताल के सोशल वर्कर", en: "The hospital's social worker" },
    gives: { hi: "ये सब फ़ॉर्म भरने और कागज़ बनवाने में मदद करते हैं।", en: "They help with all these forms and papers." },
    bring: null,
    where: { hi: "अस्पताल में मेडिकल सोशल वर्कर या आयुष्मान मित्र से मिलिए।", en: "Meet the medical social worker or the Ayushman Mitra at the hospital." },
    source: null,
  },
  // Shown last: a family's own fundraising, after every scheme. Three well-known platforms, alphabetical,
  // no recommendation. Each says it charges no platform fee on medical fundraisers (payment charges still
  // apply; some sell paid plans) — checked 30 Nov 2026. Hindi DRAFT (approved by the user as a draft).
  fundraising: {
    id: "fundraising",
    title: { hi: "ऑनलाइन चंदा जुटाना", en: "Online fundraising" },
    gives: {
      hi: "इम्पैक्टगुरु, केटो और मिलाप जैसी वेबसाइट पर इलाज के लिए लोगों से पैसे जुटाए जा सकते हैं। इसमें मरीज़ की बीमारी और फ़ोटो सबके सामने आती है।",
      en: "Websites like ImpactGuru, Ketto and Milaap let you raise money from people for treatment. The patient's illness and photos become public.",
    },
    bring: { hi: "अस्पताल से इलाज के ख़र्च का अनुमान और मेडिकल रिपोर्ट", en: "The hospital's cost estimate and medical reports" },
    where: {
      hi: "अस्पताल के सोशल वर्कर से मदद लीजिए। शुरू करने के लिए किसी एजेंट को पैसे मत दीजिए, और पहले शुल्क की जानकारी ले लीजिए।",
      en: "Ask the hospital's social worker for help. Never pay an agent to start one, and check the fees first.",
    },
    source: { name: "ImpactGuru — medical fundraising", url: "https://www.impactguru.com/medical-fundraising" },
    more: [
      { name: "Ketto — zero platform fee model", url: "https://customerhappiness.ketto.org/portal/en/kb/articles/how-does-ketto-s-zero-platform-fee-model-work-7-8-2021" },
      { name: "Milaap — medical fundraiser", url: "https://crowdfunding.milaap.org/medical-fundraiser/" },
    ],
  },
};
