import i18n from "i18next";
export const langs: any = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
  gu: "ગુજરાતી",
  ta: "தமிழ்",
  te: "తెలుగు",
  kn: "ಕನ್ನಡ",
  bn: "বাংলা",
  pa: "ਪੰਜਾਬੀ",
  mix: "Hinglish",
};
const lines = [
  "Home|Khata|Profile|Hello|Sales today|Settlements|Bills|Savings|Tickets|Credit|Weekly summary|Ask Saathi|Received|Pending|Payments|Save|Confirm|Continue|Add|Paid|Check your details|Done|Source|What would you like to check?",
  "होम|खाता|प्रोफ़ाइल|नमस्ते|आज की बिक्री|सेटलमेंट|बिल|बचत|शिकायतें|लोन|साप्ताहिक सारांश|साथी से पूछें|प्राप्त|बाकी|भुगतान|सहेजें|पुष्टि करें|आगे बढ़ें|जोड़ें|चुकाया|जानकारी जाँचें|हो गया|स्रोत|आप क्या देखना चाहेंगे?",
  "होम|खाते|प्रोफाइल|नमस्कार|आजची विक्री|सेटलमेंट|बिले|बचत|तक्रारी|कर्ज|आठवड्याचा आढावा|साथीला विचारा|मिळाले|प्रलंबित|पेमेंट|जतन करा|पुष्टी करा|पुढे चला|जोडा|भरले|माहिती तपासा|झाले|स्रोत|आपण काय पाहू इच्छिता?",
  "હોમ|ખાતું|પ્રોફાઇલ|નમસ્તે|આજનું વેચાણ|પતાવટ|બિલ|બચત|ફરિયાદ|લોન|સાપ્તાહિક સારાંશ|સાથીને પૂછો|મળ્યા|બાકી|ચુકવણી|સાચવો|પુષ્ટિ|આગળ|ઉમેરો|ચૂકવ્યું|વિગત તપાસો|થઈ ગયું|સ્રોત|શું જોવું છે?",
  "முகப்பு|கணக்கு|சுயவிவரம்|வணக்கம்|இன்றைய விற்பனை|தீர்வு|பில்கள்|சேமிப்பு|புகார்கள்|கடன்|வார சுருக்கம்|சாத்தியிடம் கேள்|பெற்றது|நிலுவை|பணம்|சேமி|உறுதி|தொடர்க|சேர்|செலுத்தியது|சரிபார்க்கவும்|முடிந்தது|ஆதாரம்|எதைப் பார்க்க வேண்டும்?",
  "హోమ్|ఖాతా|ప్రొఫైల్|నమస్కారం|నేటి అమ్మకాలు|సెటిల్మెంట్|బిల్లులు|పొదుపు|ఫిర్యాదులు|రుణం|వారపు సారాంశం|సాథిని అడగండి|వచ్చింది|పెండింగ్|చెల్లింపులు|సేవ్|నిర్ధారణ|కొనసాగించు|జోడించు|చెల్లించారు|తనిఖీ చేయండి|పూర్తి|మూలం|ఏమి చూడాలి?",
  "ಮುಖಪುಟ|ಖಾತೆ|ಪ್ರೊಫೈಲ್|ನಮಸ್ಕಾರ|ಇಂದಿನ ಮಾರಾಟ|ಇತ್ಯರ್ಥ|ಬಿಲ್|ಉಳಿತಾಯ|ದೂರು|ಸಾಲ|ವಾರದ ಸಾರಾಂಶ|ಸಾಥಿಯನ್ನು ಕೇಳಿ|ಸ್ವೀಕೃತ|ಬಾಕಿ|ಪಾವತಿ|ಉಳಿಸಿ|ಖಚಿತ|ಮುಂದೆ|ಸೇರಿಸಿ|ಪಾವತಿಸಿದೆ|ಪರಿಶೀಲಿಸಿ|ಆಯಿತು|ಮೂಲ|ಏನು ನೋಡಬೇಕು?",
  "হোম|খাতা|প্রোফাইল|নমস্কার|আজকের বিক্রি|নিষ্পত্তি|বিল|সঞ্চয়|অভিযোগ|ঋণ|সাপ্তাহিক সারাংশ|সাথীকে জিজ্ঞাসা করুন|প্রাপ্ত|বাকি|পেমেন্ট|সংরক্ষণ|নিশ্চিত|এগিয়ে যান|যোগ করুন|দিয়েছেন|যাচাই করুন|সম্পন্ন|উৎস|কি দেখতে চান?",
  "ਹੋਮ|ਖਾਤਾ|ਪ੍ਰੋਫਾਈਲ|ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ|ਅੱਜ ਦੀ ਵਿਕਰੀ|ਨਿਪਟਾਰਾ|ਬਿੱਲ|ਬੱਚਤ|ਸ਼ਿਕਾਇਤ|ਕਰਜ਼ਾ|ਹਫ਼ਤੇ ਦਾ ਸਾਰ|ਸਾਥੀ ਨੂੰ ਪੁੱਛੋ|ਮਿਲੇ|ਬਾਕੀ|ਭੁਗਤਾਨ|ਸੰਭਾਲੋ|ਪੁਸ਼ਟੀ|ਅੱਗੇ|ਜੋੜੋ|ਦਿੱਤਾ|ਜਾਂਚ ਕਰੋ|ਹੋ ਗਿਆ|ਸਰੋਤ|ਕੀ ਦੇਖਣਾ ਹੈ?",
  "Home|Khata|Profile|Namaste|Aaj kitna bika?|Settlement|Bill bharo|Bachat|Tickets|Loan|Hafte ka hisaab|Saathi se poocho|Mile|Baaki|Payments|Save|Pakka|Aage|Jodo|Paid|Details check karein|Ho gaya|Source|Aap kya dekhna chahte hain?",
];
const extra = `My data|मेरा डेटा|माझी माहिती
Customer|ग्राहक|ग्राहक
Outstanding|कुल बकाया|एकूण थकबाकी
Status|स्थिति|स्थिती
Fees on deposits|जमा पर शुल्क|जमेवरील शुल्क
Deposit dates|जमा की तारीखें|जमा तारखा
Collect after a service|काम के बाद पैसे लें|काम झाल्यावर पैसे घ्या
Collect at your counter|काउंटर पर पैसे लें|काउंटरवर पैसे घ्या
Send the customer a payment link after the job.|काम पूरा होने पर ग्राहक को भुगतान लिंक भेजें।|काम पूर्ण झाल्यावर ग्राहकाला पेमेंट लिंक पाठवा.
Show your QR at checkout. Check the deposit after the sale.|बिक्री के समय QR दिखाएँ। फिर बैंक में जमा रकम देखें।|विक्रीच्या वेळी QR दाखवा. नंतर बँकेत जमा झालेली रक्कम पाहा.
Choose your language|अपनी भाषा चुनें|तुमची भाषा निवडा
Demo OTP • 1234|डेमो OTP • 1234|डेमो OTP • 1234
Demo PIN • 4 digits|डेमो पिन • कोई भी 4 अंक|डेमो पिन • कोणतेही ४ अंक
Mark reviewed|हिसाब देख लिया|हिशोब पाहिला
Reviewed|देख लिया|पाहिले
AI settings|साथी की सेटिंग|साथी सेटिंग्ज
Answer mode|जवाब कैसे दें|उत्तर कसे द्यावे
Local AI|इस डिवाइस का एआई|या उपकरणावरील एआय
Instant|तुरंत जवाब|त्वरित उत्तर
No cloud|डेटा यहीं रहता है|माहिती इथेच राहते
On-device AI|इस डिवाइस पर एआई|या उपकरणावर एआय
Demo data|डेमो डेटा|डेमो माहिती
Ask about the demo in English, Hindi or Marathi.|डेमो के बारे में अंग्रेज़ी, हिंदी या मराठी में पूछें।|डेमोबद्दल इंग्रजी, हिंदी किंवा मराठीत विचारा.
Ask about your demo data|डेमो डेटा के बारे में पूछें|डेमो माहितीबद्दल विचारा
Reply length|जवाब की लंबाई|उत्तराची लांबी
Short|छोटा|थोडक्यात
Detailed|विस्तार से|सविस्तर
Voice|आवाज़|आवाज
Speed|गति|वेग
Slow|धीमी|हळू
Normal|सामान्य|सामान्य
Fast|तेज़|जलद
On|चालू|सुरू
Off|बंद|बंद
Notifications|सूचनाएँ|सूचना
No new alerts|कोई नई सूचना नहीं|नवीन सूचना नाहीत
Before deductions|कटौती से पहले|कपात करण्यापूर्वी
Fee for accepting digital payments|डिजिटल भुगतान लेने का शुल्क|डिजिटल पेमेंट घेण्याचे शुल्क
Tax on the fee|शुल्क पर टैक्स|शुल्कावरील कर
Returned to customers|ग्राहकों को लौटाए|ग्राहकांना परत केले
Reversed by the bank|बैंक ने वापस किए|बँकेने परत केले
Temporarily held|कुछ समय के लिए रोके गए|तात्पुरते रोखले
Holds|रोकी गई रकम|रोखलेली रक्कम
Chargebacks|बैंक ने लौटाए|बँकेने परत केले
Offered|आपके लिए|तुमच्यासाठी
Sunday|रविवार|रविवार
Over 3 days|तीन दिन से अधिक|तीन दिवसांपेक्षा जास्त
QR Code|क्यूआर कोड|क्यूआर कोड
Request Money|पैसे माँगें|पैसे मागवा
Merchant Cashback|कैशबैक|कॅशबॅक
Business Khata|व्यापार खाता|व्यवसाय खाते
Reports|रिपोर्ट|अहवाल
Reseller|विक्रेता|विक्रेता
Help & Support|सहायता|मदत
Soundbox|साउंडबॉक्स|साउंडबॉक्स
Bank Settlements|बैंक सेटलमेंट|बँक सेटलमेंट
Payment mix|भुगतान के तरीके|पेमेंटचे प्रकार
Late customers|देर से देने वाले ग्राहक|उशिरा पैसे देणारे ग्राहक
Store|दुकान का नाम|दुकानाचे नाव
Business|व्यवसाय|व्यवसाय
Reason|कारण|कारण
Electricity|बिजली|वीज
Gas|गैस|गॅस
Credit|लोन|कर्ज
Success|सफल|यशस्वी
Turn off?|बंद करें?|बंद करायचे?
Start|शुरू करें|सुरू करा
Phone|फ़ोन|फोन
Name|नाम|नाव
City|शहर|शहर
Shop|दुकान|दुकान
Service|सेवा|सेवा
Just paying bills|सिर्फ बिल|फक्त बिले
Your details|आपकी जानकारी|तुमची माहिती
Consent|अनुमति|परवानगी
Let Saathi read my sales|साथी मेरी बिक्री पढ़ सकता है|साथीला विक्री पाहू द्या
Show payment insights|भुगतान का सार देखें|पेमेंटचा आढावा पहा
Use my khata for summaries|खाते का सार दिखाएँ|खात्याचा आढावा द्या
Include unpaid balances|बकाया राशि दिखाएँ|थकबाकी दाखवा
Suggest offers|ऑफ़र सुझाएँ|ऑफर सुचवा
Show credit options|लोन के विकल्प दिखाएँ|कर्जाचे पर्याय दाखवा
Settlement kam aaya|सेटलमेंट कम आया|सेटलमेंट कमी आले
Recent payments|हाल के भुगतान|अलीकडील पेमेंट
Expected|अपेक्षित|अपेक्षित
Difference|अंतर|फरक
Gross sales|कुल बिक्री|एकूण विक्री
Refunds|वापसी|परतावा
Looks right|सही है|बरोबर आहे
This is wrong|गलत है, शिकायत करें|चूक आहे, तक्रार करा
Amount short|कम राशि|कमी रक्कम
Missing payment|भुगतान गायब|पेमेंट दिसत नाही
Deduction unclear|कटौती समझ नहीं आई|कपात समजली नाही
Other|अन्य|इतर
Note|नोट|नोंद
Raise ticket|शिकायत करें|तक्रार करा
Demo timing|डेमो की समय सीमा|डेमोची वेळमर्यादा
Use a 1-minute demo deadline|डेमो के लिए 1 मिनट की समय सीमा रखें|डेमोसाठी 1 मिनिटाची वेळमर्यादा ठेवा
The usual response deadline is 24 hours.|आम तौर पर जवाब देने की समय सीमा 24 घंटे है।|सहसा उत्तर देण्याची वेळमर्यादा 24 तास असते.
Shared demo tickets|साझा डेमो शिकायतें|सामायिक डेमो तक्रारी
Answered automatically|अपने आप जवाब दिया गया|आपोआप उत्तर दिले
Checking records|रिकॉर्ड की जाँच हो रही है|नोंदी तपासत आहे
Support review|सहायता टीम की जाँच|मदत पथकाकडून तपासणी
Still need help|अभी भी सहायता चाहिए|अजून मदत हवी आहे
Ticket reopened for support|शिकायत फिर से सहायता टीम को भेजी गई|तक्रार पुन्हा मदत पथकाकडे पाठवली
Transaction ID|ट्रांजैक्शन ID|व्यवहार ID
Based on the shared demo settlement|साझा नमूना सेटलमेंट के आधार पर|सामायिक नमुना सेटलमेंटवर आधारित
Based on verified gateway and bank records|सत्यापित गेटवे और बैंक रिकॉर्ड के आधार पर|पडताळलेल्या गेटवे आणि बँक नोंदींवर आधारित
Saathi help guide|साथी सहायता मार्गदर्शिका|साथी मदत मार्गदर्शक
An agent will review evidence that Saathi cannot verify|जिन रिकॉर्ड की पुष्टि साथी नहीं कर सकता उनकी जाँच सहायता टीम करेगी|साथी पडताळू शकत नसलेल्या पुराव्यांची तपासणी मदत पथक करेल
Saathi checks new tickets automatically and shares an answer here. Cases needing verified records or a refund decision go to support.|साथी नई शिकायतें अपने आप जाँचकर यहाँ जवाब देता है। सत्यापित रिकॉर्ड या रिफंड निर्णय वाली शिकायतें सहायता टीम को जाती हैं।|साथी नवीन तक्रारी आपोआप तपासून येथे उत्तर देतो. पडताळलेल्या नोंदी किंवा परताव्याचा निर्णय लागणाऱ्या तक्रारी मदत पथकाकडे जातात.
Refresh|फिर से देखें|पुन्हा पाहा
Loading shared tickets…|साझा शिकायतें लोड हो रही हैं…|सामायिक तक्रारी लोड होत आहेत…
Live updates paused|लाइव अपडेट रुके हैं|लाइव्ह अपडेट थांबले आहेत
Share with the live Operations demo|लाइव ऑपरेशंस डेमो में दिखाएँ|लाइव्ह ऑपरेशन्स डेमोमध्ये दाखवा
Anyone in the demo can see and reply to shared tickets. Use sample details only. Uncheck for private support.|डेमो में सभी लोग साझा शिकायतें देख सकते हैं और जवाब दे सकते हैं। केवल उदाहरण की जानकारी लिखें। निजी सहायता के लिए टिक हटाएँ।|डेमोमधील सर्वजण सामायिक तक्रारी पाहू शकतात आणि उत्तर देऊ शकतात. फक्त नमुन्याची माहिती लिहा. खाजगी मदतीसाठी टिक काढा.
Live · Operations|लाइव · ऑपरेशंस|लाइव्ह · ऑपरेशन्स
Shared with the public Operations demo|सार्वजनिक ऑपरेशंस डेमो में साझा किया गया|सार्वजनिक ऑपरेशन्स डेमोमध्ये सामायिक केले
Private support ticket|निजी सहायता शिकायत|खाजगी मदत तक्रार
Credited to demo settlement|डेमो सेटलमेंट में जमा|डेमो सेटलमेंटमध्ये जमा
Refund approved|रिफंड मंज़ूर|परतावा मंजूर
Reset this device|इस डिवाइस को रीसेट करें|हे डिव्हाइस रीसेट करा
Shared demo tickets remain in Operations.|साझा डेमो शिकायतें ऑपरेशंस में रहेंगी।|सामायिक डेमो तक्रारी ऑपरेशन्समध्ये राहतील.
Checking|जाँच जारी|तपास सुरू
Resolved|हल हुआ|निकाली
Closed|बंद|बंद
Withdraw|वापस लें|मागे घ्या
Reply|जवाब|उत्तर
Amount|राशि|रक्कम
Item|वस्तु|वस्तू
Due|बाकी|देय
Mark paid|पैसे मिले|पैसे मिळाले
Edit|बदलें|बदला
Delete|हटाएँ|हटवा
Pay|भुगतान करें|बिल भरा
Target|लक्ष्य|ध्येय
Deadline|अंतिम तारीख|अंतिम तारीख
Add money|पैसे जोड़ें|पैसे जोडा
Goal complete|लक्ष्य पूरा|ध्येय पूर्ण
See details|जानकारी देखें|तपशील पहा
Accept|स्वीकारें|स्वीकारा
Play|सुनें|ऐका
Share|साझा करें|शेअर करा
Send reminder|याद दिलाएँ|आठवण पाठवा
Send|भेजें|पाठवा
Talk to a person|प्रतिनिधि से बात करें|प्रतिनिधीशी बोला
Tap to type|लिखें|लिहा
Language|भाषा|भाषा
Search|खोजें|शोधा
Today|आज|आज
Yesterday|कल|काल
Transactions|लेनदेन|व्यवहार
Back|वापस|मागे
Log out|लॉग आउट|लॉग आउट
Saathi says|साथी कहता है|साथी म्हणतो
added back. It will reach your account in 1 working day.|वापस किए गए। एक कार्य दिवस में आपके खाते में पहुँचेंगे।|परत केले. एका कामकाजाच्या दिवसात तुमच्या खात्यात जमा होतील.`;
const resources: any = {};
Object.keys(langs).forEach((l, i) => {
  const translation: any = {};
  lines[0]
    .split("|")
    .forEach((k, j) => (translation[k] = lines[i].split("|")[j]));
  extra.split("\n").forEach((row) => {
    let a = row.split("|");
    translation[a[0]] = a[i === 1 || i === 2 ? i : 0];
  });
  const local = [
    "More|QR Code|Request Money|Reports|Settlement kam aaya|See why|Save a little every week|Card|Payment mix|Late customers|Talk to a person|Help & Support|Merchant Cashback|Soundbox|Reseller|New fridge|School fees|Electricity|Gas|Phone|Saathi|Start",
    "और|क्यूआर कोड|पैसे माँगें|हिसाब|बैंक में कम आए|वजह जानें|हर हफ़्ते थोड़ी बचत करें|कार्ड|पैसे कैसे मिले|बकाया उधार|किसी से बात करें|मदद|कैशबैक|साउंडबॉक्स|विक्रेता|नया फ्रिज|स्कूल की फ़ीस|बिजली|गैस|फ़ोन|साथी|शुरू करें",
    "आणखी|क्यूआर कोड|पैसे मागवा|हिशोब|बँकेत कमी आले|कारण पाहा|दर आठवड्याला थोडी बचत करा|कार्ड|पैसे कसे मिळाले|थकीत उधारी|प्रतिनिधीशी बोला|मदत|कॅशबॅक|साउंडबॉक्स|विक्रेता|नवीन फ्रिज|शाळेची फी|वीज|गॅस|फोन|साथी|सुरू करा",
    "વધુ|ક્યૂઆર કોડ|પૈસા માગો|હિસાબ|બેંકમાં ઓછા આવ્યા|કારણ જુઓ|દર અઠવાડિયે થોડી બચત કરો|કાર્ડ|પૈસા કેવી રીતે મળ્યા|બાકી ઉધાર|વાત કરો|મદદ|કેશબેક|સાઉન્ડબોક્સ|વિક્રેતા|નવું ફ્રિજ|શાળા ફી|વીજળી|ગેસ|ફોન|સાથી|શરૂ કરો",
    "மேலும்|QR குறியீடு|பணம் கேள்|கணக்கு|வங்கியில் குறைவு|காரணம் பார்|வாரந்தோறும் சேமியுங்கள்|அட்டை|பணம் வந்த வழி|நிலுவை கடன்|பேசுங்கள்|உதவி|கேஷ்பேக்|ஒலிப்பெட்டி|விற்பனையாளர்|புதிய ஃபிரிட்ஜ்|பள்ளிக் கட்டணம்|மின்சாரம்|எரிவாயு|தொலைபேசி|சாத்தி|தொடங்கு",
    "మరిన్ని|క్యూఆర్ కోడ్|డబ్బు అడగండి|లెక్కలు|బ్యాంకులో తక్కువ వచ్చింది|కారణం చూడండి|ప్రతి వారం కొంత దాచండి|కార్డు|డబ్బు వచ్చిన విధానం|బకాయిలు|మాట్లాడండి|సహాయం|క్యాష్‌బ్యాక్|సౌండ్‌బాక్స్|విక్రేత|కొత్త ఫ్రిజ్|స్కూల్ ఫీజు|విద్యుత్|గ్యాస్|ఫోన్|సాథి|మొదలు",
    "ಇನ್ನಷ್ಟು|ಕ್ಯೂಆರ್ ಕೋಡ್|ಹಣ ಕೇಳಿ|ಲೆಕ್ಕ|ಬ್ಯಾಂಕಿಗೆ ಕಡಿಮೆ ಬಂದಿದೆ|ಕಾರಣ ನೋಡಿ|ಪ್ರತಿ ವಾರ ಸ್ವಲ್ಪ ಉಳಿಸಿ|ಕಾರ್ಡ್|ಹಣ ಬಂದ ಬಗೆ|ಬಾಕಿ ಸಾಲ|ಮಾತನಾಡಿ|ಸಹಾಯ|ಕ್ಯಾಶ್‌ಬ್ಯಾಕ್|ಸೌಂಡ್‌ಬಾಕ್ಸ್|ಮಾರಾಟಗಾರ|ಹೊಸ ಫ್ರಿಜ್|ಶಾಲಾ ಶುಲ್ಕ|ವಿದ್ಯುತ್|ಅನಿಲ|ಫೋನ್|ಸಾಥಿ|ಆರಂಭಿಸಿ",
    "আরও|কিউআর কোড|টাকা চান|হিসাব|ব্যাঙ্কে কম এসেছে|কারণ দেখুন|প্রতি সপ্তাহে একটু জমান|কার্ড|টাকা এল কীভাবে|বকেয়া ধার|কথা বলুন|সাহায্য|ক্যাশব্যাক|সাউন্ডবক্স|বিক্রেতা|নতুন ফ্রিজ|স্কুলের ফি|বিদ্যুৎ|গ্যাস|ফোন|সাথী|শুরু",
    "ਹੋਰ|ਕਿਊਆਰ ਕੋਡ|ਪੈਸੇ ਮੰਗੋ|ਹਿਸਾਬ|ਬੈਂਕ ਵਿੱਚ ਘੱਟ ਆਏ|ਕਾਰਨ ਦੇਖੋ|ਹਰ ਹਫ਼ਤੇ ਥੋੜ੍ਹੀ ਬੱਚਤ ਕਰੋ|ਕਾਰਡ|ਪੈਸੇ ਕਿਵੇਂ ਮਿਲੇ|ਬਕਾਇਆ ਉਧਾਰ|ਗੱਲ ਕਰੋ|ਮਦਦ|ਕੈਸ਼ਬੈਕ|ਸਾਊਂਡਬਾਕਸ|ਵਿਕਰੇਤਾ|ਨਵਾਂ ਫਰਿੱਜ|ਸਕੂਲ ਫੀਸ|ਬਿਜਲੀ|ਗੈਸ|ਫੋਨ|ਸਾਥੀ|ਸ਼ੁਰੂ ਕਰੋ",
    "Aur|QR Code|Paise maango|Hisaab|Bank mein kam aaye|Wajah dekho|Har hafte thoda bachao|Card|Payment mix|Baaki udhaar|Kisi se baat karo|Madad|Cashback|Soundbox|Reseller|Naya fridge|School fees|Bijli|Gas|Phone|Saathi|Shuru karo",
  ];
  local[0]
    .split("|")
    .forEach((key, j) => (translation[key] = local[i].split("|")[j]));
  if (i === 0) translation["Settlement kam aaya"] = "less in your bank";
  if (i === 1) translation.Settlements = "बैंक में जमा";
  if (i === 2) translation.Settlements = "बँकेत जमा";

  translation["View all"] = [
    "View all",
    "सभी देखें",
    "सर्व पहा",
    "બધા જુઓ",
    "அனைத்தும்",
    "అన్నీ",
    "ಎಲ್ಲವೂ",
    "সব দেখুন",
    "ਸਾਰੇ",
    "Sab dekho",
  ][i];
  translation["Recent payments"] = [
    "Recent payments",
    "हाल के भुगतान",
    "अलीकडील पेमेंट",
    "છેલ્લી ચુકવણી",
    "சமீபத்திய வரவு",
    "ఇటీవలి చెల్లింపులు",
    "ಇತ್ತೀಚಿನ ಪಾವತಿ",
    "সাম্প্রতিক পেমেন্ট",
    "ਤਾਜ਼ਾ ਭੁਗਤਾਨ",
    "Haal ke payments",
  ][i];
  if (i === 0) translation["Request Money"] = "Request";

  translation["Payment received"] = [
    "Payment received",
    "पैसे मिले",
    "पैसे मिळाले",
    "પૈસા મળ્યા",
    "பணம் வந்தது",
    "డబ్బు వచ్చింది",
    "ಹಣ ಬಂದಿದೆ",
    "টাকা এসেছে",
    "ਪੈਸੇ ਮਿਲੇ",
    "Paise mile",
  ][i];
  translation["Show more"] = [
    "Show more",
    "और देखें",
    "आणखी पहा",
    "વધુ જુઓ",
    "மேலும்",
    "మరిన్ని",
    "ಇನ್ನಷ್ಟು",
    "আরও",
    "ਹੋਰ",
    "Aur dekho",
  ][i];
  translation["Show less"] = [
    "Show less",
    "कम देखें",
    "कमी पहा",
    "ઓછું",
    "குறைவு",
    "తక్కువ",
    "ಕಡಿಮೆ",
    "কম",
    "ਘੱਟ",
    "Kam dekho",
  ][i];
  translation["Stock up for your shop"] = [
    "Stock up for your shop",
    "दुकान का सामान खरीदें",
    "दुकानासाठी माल घ्या",
    "દુકાનનો માલ ખરીદો",
    "கடைக்கான பொருட்கள்",
    "దుకాణం సరుకులు",
    "ಅಂಗಡಿಗೆ ಸರಕು",
    "দোকানের মাল কিনুন",
    "ਦੁਕਾਨ ਦਾ ਮਾਲ ਲਓ",
    "Dukaan ka samaan",
  ][i];
  const actions = [
    ["Show QR", "Check deposit", "Send link", "View report"],
    ["QR दिखाएँ", "जमा जाँचें", "लिंक भेजें", "हिसाब देखें"],
    ["QR दाखवा", "जमा तपासा", "लिंक पाठवा", "हिशोब पहा"],
    ["QR બતાવો", "જમા તપાસો", "લિંક મોકલો", "હિસાબ જુઓ"],
    ["QR காட்டு", "வரவைப் பார்", "இணைப்பு அனுப்பு", "அறிக்கை பார்"],
    ["QR చూపించు", "జమ చూడండి", "లింక్ పంపు", "నివేదిక చూడు"],
    ["QR ತೋರಿಸಿ", "ಜಮೆ ನೋಡಿ", "ಲಿಂಕ್ ಕಳಿಸಿ", "ವರದಿ ನೋಡಿ"],
    ["QR দেখান", "জমা দেখুন", "লিঙ্ক পাঠান", "হিসাব দেখুন"],
    ["QR ਦਿਖਾਓ", "ਜਮ੍ਹਾਂ ਵੇਖੋ", "ਲਿੰਕ ਭੇਜੋ", "ਹਿਸਾਬ ਵੇਖੋ"],
    ["QR dikhao", "Jama dekho", "Link bhejo", "Hisaab dekho"],
  ];
  actions[0].forEach((key, index) => (translation[key] = actions[i][index]));
  const guide = [
    "Your next bill|All bills paid|Demo money only|Listen|Review bill|Cancel",
    "अगला बिल|सभी बिल चुकाए गए|सिर्फ अभ्यास के पैसे|सुनें|बिल जाँचें|रद्द करें",
    "पुढील बिल|सर्व बिले भरली|हे सरावाचे पैसे आहेत|ऐका|बिल तपासा|रद्द करा",
    "આગળનું બિલ|બધાં બિલ ભર્યાં|માત્ર અભ્યાસ માટે|સાંભળો|બિલ તપાસો|રદ કરો",
    "அடுத்த பில்|அனைத்தும் செலுத்தப்பட்டது|பயிற்சிப் பணம் மட்டும்|கேளுங்கள்|பில்லைப் பாருங்கள்|ரத்து",
    "తదుపరి బిల్లు|అన్ని బిల్లులు చెల్లించారు|సాధన కోసం మాత్రమే|వినండి|బిల్లు చూడండి|రద్దు",
    "ಮುಂದಿನ ಬಿಲ್|ಎಲ್ಲ ಬಿಲ್ ಪಾವತಿಯಾಗಿದೆ|ಅಭ್ಯಾಸಕ್ಕೆ ಮಾತ್ರ|ಕೇಳಿ|ಬಿಲ್ ಪರಿಶೀಲಿಸಿ|ರದ್ದು",
    "পরের বিল|সব বিল দেওয়া হয়েছে|শুধু অনুশীলনের টাকা|শুনুন|বিল দেখুন|বাতিল",
    "ਅਗਲਾ ਬਿੱਲ|ਸਾਰੇ ਬਿੱਲ ਭਰੇ ਗਏ|ਸਿਰਫ਼ ਅਭਿਆਸ ਲਈ|ਸੁਣੋ|ਬਿੱਲ ਵੇਖੋ|ਰੱਦ ਕਰੋ",
    "Agla bill|Saare bill paid|Sirf practice ke paise|Suno|Bill dekho|Cancel",
  ];
  guide[0]
    .split("|")
    .forEach((k, j) => (translation[k] = guide[i].split("|")[j]));
  translation["Dark mode"] = [
    "Dark mode","डार्क मोड","डार्क मोड","ડાર્ક મોડ","இருண்ட பயன்முறை","డార్క్ మోడ్","ಡಾರ್ಕ್ ಮೋಡ್","ডার্ক মোড","ਡਾਰਕ ਮੋਡ","Dark mode"
  ][i];
  const paymentLabels = [
    "Change|Change bank account|Choose a demo account for future deposits.|Current|Save changes|Payment date|Previous day|Next day|No payments this day|All transactions",
    "बदलें|बैंक खाता बदलें|आगे की जमा के लिए डेमो खाता चुनें।|मौजूदा|बदलाव सहेजें|भुगतान की तारीख|पिछला दिन|अगला दिन|इस दिन कोई भुगतान नहीं मिला|सभी लेनदेन",
    "बदला|बँक खाते बदला|पुढील रक्कम जमा करण्यासाठी डेमो खाते निवडा.|सध्याचे|बदल जतन करा|पेमेंटची तारीख|मागील दिवस|पुढील दिवस|या दिवशी पेमेंट मिळाले नाही|सर्व व्यवहार",
    "બદલો|બેંક ખાતું બદલો|આગામી જમા માટે ડેમો ખાતું પસંદ કરો.|વર્તમાન|ફેરફારો સાચવો|ચુકવણીની તારીખ|અગાઉનો દિવસ|આગલો દિવસ|આ દિવસે કોઈ ચુકવણી મળી નથી|બધા વ્યવહારો",
    "மாற்று|வங்கிக் கணக்கை மாற்று|அடுத்த வரவுகளுக்கு ஒரு மாதிரிக் கணக்கைத் தேர்ந்தெடுக்கவும்.|தற்போதையது|மாற்றங்களைச் சேமி|பணம் பெற்ற தேதி|முந்தைய நாள்|அடுத்த நாள்|இந்த நாளில் பணம் வரவில்லை|அனைத்துப் பரிவர்த்தனைகளும்",
    "మార్చు|బ్యాంకు ఖాతా మార్చు|తదుపరి జమల కోసం డెమో ఖాతాను ఎంచుకోండి.|ప్రస్తుత ఖాతా|మార్పులు సేవ్ చేయి|చెల్లింపు తేదీ|మునుపటి రోజు|తదుపరి రోజు|ఈ రోజు చెల్లింపులు రాలేదు|అన్ని లావాదేవీలు",
    "ಬದಲಿಸಿ|ಬ್ಯಾಂಕ್ ಖಾತೆ ಬದಲಿಸಿ|ಮುಂದಿನ ಜಮೆಗಳಿಗೆ ಡೆಮೊ ಖಾತೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.|ಪ್ರಸ್ತುತ|ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ|ಪಾವತಿ ದಿನಾಂಕ|ಹಿಂದಿನ ದಿನ|ಮುಂದಿನ ದಿನ|ಈ ದಿನ ಪಾವತಿಗಳು ಬಂದಿಲ್ಲ|ಎಲ್ಲಾ ವಹಿವಾಟುಗಳು",
    "বদলান|ব্যাঙ্ক অ্যাকাউন্ট বদলান|পরবর্তী জমার জন্য একটি ডেমো অ্যাকাউন্ট বেছে নিন।|বর্তমান|পরিবর্তন সংরক্ষণ করুন|পেমেন্টের তারিখ|আগের দিন|পরের দিন|এই দিনে কোনও পেমেন্ট আসেনি|সব লেনদেন",
    "ਬਦਲੋ|ਬੈਂਕ ਖਾਤਾ ਬਦਲੋ|ਅਗਲੀ ਜਮ੍ਹਾਂ ਰਕਮ ਲਈ ਡੈਮੋ ਖਾਤਾ ਚੁਣੋ।|ਮੌਜੂਦਾ|ਬਦਲਾਅ ਸੇਵ ਕਰੋ|ਭੁਗਤਾਨ ਦੀ ਤਾਰੀਖ|ਪਿਛਲਾ ਦਿਨ|ਅਗਲਾ ਦਿਨ|ਇਸ ਦਿਨ ਕੋਈ ਭੁਗਤਾਨ ਨਹੀਂ ਮਿਲਿਆ|ਸਾਰੇ ਲੈਣ-ਦੇਣ",
    "Badlein|Bank account badlein|Aage ke deposits ke liye demo account chunein.|Abhi|Changes save karein|Payment ki date|Pichhla din|Agla din|Is din koi payment nahi aaya|Saare transactions",
  ];
  const labels = paymentLabels[i].split("|");
  paymentLabels[0].split("|").forEach((k, j) => (translation[k] = labels[j]));
  const depositLabels: Record<string, string> = {
    hi: "जमा जाँचें|जमा का विवरण|कटौतियों के बाद अपेक्षित|अस्पष्ट अंतर|हाल की जमा|दर्ज कटौतियाँ|जमा छाँटें|सभी जमा|जाँच बाकी|सहायता में|रिकॉर्ड से मेल|जमा की अगली कार्रवाइयाँ|भुगतान उपकरण|लंबित भुगतान|कोई लंबित भुगतान नहीं|भुगतान छाँटें|डेमो भुगतान लिंक बनाएँ",
    mr: "जमा तपासा|जमेचा तपशील|कपातीनंतर अपेक्षित|न समजलेला फरक|अलीकडील जमा|नोंदवलेल्या कपाती|जमा गाळा|सर्व जमा|तपासणी बाकी|मदत सुरू|नोंदींशी जुळते|जमेसाठी पुढील कृती|पेमेंट उपकरणे|प्रलंबित पेमेंट|प्रलंबित पेमेंट नाहीत|पेमेंट गाळा|डेमो पेमेंट लिंक तयार करा",
    mix: "Deposit check karein|Deposit ka hisaab|Katauti ke baad expected|Samajh na aaya farq|Sabse naya deposit|Record ki gayi katauti|Deposits filter karein|Sabhi deposits|Review baaki|Support mein|Records se match|Deposit ke agle steps|Payment equipment|Pending payments|Koi pending payment nahi|Payments filter karein|Demo payment link banayein",
  };
  const depositCopy = depositLabels[l]?.split("|");
  if (depositCopy) {
    "Review deposit|Deposit breakdown|Expected after deductions|Unexplained difference|Latest deposit|Recorded deductions|Filter deposits|All deposits|Needs review|In support|Matches records|Deposit follow-ups|Payment equipment|Pending payments|No pending payments|Filter payments|Create demo payment link"
      .split("|").forEach((k, j) => (translation[k] = depositCopy[j]));
  }
  const ticketLabels: Record<string, string> = {
    hi: "मेरे टिकट|दर्ज किए गए टिकट|सभी टिकट|टिकट छाँटें|कोई टिकट नहीं मिला|खुले",
    mr: "माझी तिकिटे|नोंदवलेली तिकिटे|सर्व तिकिटे|तिकिटे गाळा|एकही तिकीट आढळले नाही|खुली",
    mix: "Mere tickets|Raise kiye gaye tickets|Saare tickets|Tickets filter karein|Koi ticket nahi mila|Open",
  };
  const ticketCopy = ticketLabels[l]?.split("|");
  if (ticketCopy) {
    "My tickets|Tickets raised|All tickets|Filter tickets|No tickets match this view|Open tickets"
      .split("|").forEach((key, index) => (translation[key] ||= ticketCopy[index]));
  }
  resources[l] = { translation };
});
i18n.init({
  resources,
  lng: "en",
  fallbackLng: "en",
  keySeparator: false,
  initAsync: false,
});
export const tr = (lng: string, k: string) => String(i18n.t(k, { lng }));
