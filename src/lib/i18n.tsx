import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "my";

const dict = {
  en: {
    appName: "AgriScan AI",
    tagline: "AI-powered weed detection & herbicide recommendation",
    // Auth
    signIn: "Sign in",
    signUp: "Create account",
    fullName: "Full name",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm password",
    preferredLanguage: "Preferred language",
    rememberMe: "Remember me",
    forgotPassword: "Forgot password?",
    haveAccount: "Already have an account?",
    noAccount: "Don't have an account?",
    login: "Login",
    register: "Register",
    // Nav
    dashboard: "Dashboard",
    scan: "Scan Weeds",
    results: "Detection Results",
    recommendations: "Recommendations",
    history: "History",
    settings: "Settings",
    logout: "Logout",
    // Dashboard
    welcomeBack: "Welcome back",
    dashSubtitle: "Monitor your crops and detect weeds with AI-powered technology.",
    scanWeeds: "Scan Weeds",
    viewHistory: "View History",
    totalScans: "Total Scans",
    weedsDetected: "Weeds Detected",
    herbicideRecs: "Herbicide Recommendations",
    areasAnalyzed: "Areas Analyzed",
    recentActivity: "Recent Detection Activity",
    locations: "Recent Locations",
    quickAction: "Have weeds in your field?",
    quickActionCta: "Scan Weeds Now",
    viewDetails: "View Details",
    // Scan
    takePhoto: "Take Photo",
    openCamera: "Open Camera",
    uploadImage: "Upload from Gallery",
    dragDrop: "Drag & drop an image, or click to browse",
    scanTip:
      "Take a clear photo of the weeds from a suitable distance for better detection accuracy.",
    analyze: "Analyze Image",
    remove: "Remove",
    retake: "Retake",
    // Detection
    processing: "AI Processing",
    uploadingImage: "Uploading image",
    processingImage: "Processing image",
    detectingWeeds: "Detecting weeds",
    analyzingDensity: "Analyzing weed density",
    generatingRec: "Generating recommendation",
    weedType: "Weed Type",
    confidence: "Confidence",
    density: "Density",
    coverage: "Estimated Coverage",
    detectedObjects: "Detected Objects",
    viewRecommendation: "View Recommendation",
    view3D: "View 3D Simulation",
    saveRecord: "Save Record",
    // Density
    low: "Low",
    medium: "Medium",
    high: "High",
    // Recommendation
    detectedWeed: "Detected Weed",
    recommendedHerbicide: "Recommended Herbicide",
    activeIngredient: "Active Ingredient",
    usage: "Recommended Usage",
    suitableCrop: "Suitable Crop",
    targetWeed: "Target Weed",
    applicationMethod: "Application Method",
    safety: "Safety Information",
    dosageCalc: "Dosage Calculator",
    fieldArea: "Field Area",
    waterVolume: "Water Volume",
    herbicideRate: "Herbicide Rate",
    calculate: "Calculate Dosage",
    waterRequired: "Water Required",
    herbicideRequired: "Herbicide Required",
    mixingRatio: "Mixing Ratio",
    dosageDisclaimer:
      "For demonstration only. Verify actual rates against the product label and local agricultural guidance.",
    // 3D
    simulation: "3D Visualization",
    spraying: "Spraying Simulation",
    play: "Play",
    pause: "Pause",
    restart: "Restart",
    speed: "Speed",
    // History
    searchPlaceholder: "Search records...",
    filterDate: "Filter by date",
    filterWeed: "Filter by weed",
    filterDensity: "Filter by density",
    sortNewest: "Newest first",
    sortOldest: "Oldest first",
    noRecords: "No records yet",
    // Settings
    account: "Account",
    language: "Language",
    notifications: "Notifications",
    appearance: "Appearance",
    security: "Security",
    lightMode: "Light Mode",
    darkMode: "Dark Mode",
    changePassword: "Change Password",
    savedSuccess: "Detection record saved successfully.",
  },
  my: {
    appName: "AgriScan AI",
    tagline: "AI ဖြင့် ပေါင်းပင်ရှာဖွေခြင်း နှင့် ဆေးအကြံပြုချက်",
    signIn: "ဝင်ရောက်ရန်",
    signUp: "အကောင့်ဖွင့်ရန်",
    fullName: "အမည်အပြည့်အစုံ",
    email: "အီးမေးလ်",
    password: "လျှို့ဝှက်နံပါတ်",
    confirmPassword: "လျှို့ဝှက်နံပါတ် အတည်ပြု",
    preferredLanguage: "လိုချင်သောဘာသာ",
    rememberMe: "မှတ်ထားပါ",
    forgotPassword: "လျှို့ဝှက်နံပါတ်မေ့သွား?",
    haveAccount: "အကောင့်ရှိပြီးသားလား?",
    noAccount: "အကောင့်မရှိသေးဘူးလား?",
    login: "ဝင်မည်",
    register: "မှတ်ပုံတင်",
    dashboard: "ဒက်ရှ်ဘုတ်",
    scan: "ပေါင်းပင်စကင်",
    results: "ရှာဖွေမှုရလဒ်",
    recommendations: "အကြံပြုချက်",
    history: "မှတ်တမ်း",
    settings: "ဆက်တင်",
    logout: "ထွက်ရန်",
    welcomeBack: "ပြန်လာတာကိုကြိုဆိုပါတယ်",
    dashSubtitle: "AI နည်းပညာဖြင့် သင့်လယ်ကွင်းကို စောင့်ကြည့်ပါ",
    scanWeeds: "ပေါင်းပင်စကင်",
    viewHistory: "မှတ်တမ်းကြည့်",
    totalScans: "စကင်စုစုပေါင်း",
    weedsDetected: "တွေ့ရှိသောပေါင်းပင်",
    herbicideRecs: "ဆေးအကြံပြုချက်",
    areasAnalyzed: "ခွဲခြမ်းစိတ်ဖြာသောဧရိယာ",
    recentActivity: "လတ်တလောလုပ်ဆောင်ချက်",
    locations: "လတ်တလောတည်နေရာ",
    quickAction: "လယ်ကွင်းထဲမှာ ပေါင်းပင်ရှိသလား?",
    quickActionCta: "ယခုပင် စကင်ဖတ်ရန်",
    viewDetails: "အသေးစိတ်ကြည့်",
    takePhoto: "ဓာတ်ပုံရိုက်",
    openCamera: "ကင်မရာဖွင့်",
    uploadImage: "ဓာတ်ပုံတင်",
    dragDrop: "ဓာတ်ပုံဆွဲထည့်ပါ သို့မဟုတ် ရွေးရန်နှိပ်ပါ",
    scanTip: "ရှာဖွေမှုတိကျစေရန် သင့်တော်သောအကွာအဝေးမှ ဓာတ်ပုံရိုက်ပါ",
    analyze: "ခွဲခြမ်းစိတ်ဖြာ",
    remove: "ဖယ်ရှား",
    retake: "ပြန်ရိုက်",
    processing: "AI လုပ်ဆောင်နေသည်",
    uploadingImage: "ဓာတ်ပုံတင်နေသည်",
    processingImage: "ဓာတ်ပုံစီမံနေသည်",
    detectingWeeds: "ပေါင်းပင်ရှာဖွေနေသည်",
    analyzingDensity: "သိပ်သည်းမှုတွက်ချက်နေသည်",
    generatingRec: "အကြံပြုချက်ဖန်တီးနေသည်",
    weedType: "ပေါင်းပင်အမျိုးအစား",
    confidence: "တိကျမှု",
    density: "သိပ်သည်းမှု",
    coverage: "ခန့်မှန်းအကျုံးဝင်မှု",
    detectedObjects: "တွေ့ရှိအရေအတွက်",
    viewRecommendation: "အကြံပြုချက်ကြည့်",
    view3D: "3D ရုပ်ပုံကြည့်",
    saveRecord: "မှတ်တမ်းသိမ်း",
    low: "နည်း",
    medium: "အလယ်အလတ်",
    high: "မြင့်",
    detectedWeed: "တွေ့ရှိပေါင်းပင်",
    recommendedHerbicide: "အကြံပြုဆေး",
    activeIngredient: "အဓိကပါဝင်ပစ္စည်း",
    usage: "အသုံးပြုနည်း",
    suitableCrop: "သင့်တော်သောသီးနှံ",
    targetWeed: "ရည်ရွယ်ပေါင်းပင်",
    applicationMethod: "ဖျန်းနည်း",
    safety: "လုံခြုံရေးအချက်",
    dosageCalc: "ဆေးပမာဏတွက်စက်",
    fieldArea: "လယ်ဧရိယာ",
    waterVolume: "ရေပမာဏ",
    herbicideRate: "ဆေးနှုန်း",
    calculate: "တွက်ချက်",
    waterRequired: "လိုအပ်သောရေ",
    herbicideRequired: "လိုအပ်သောဆေး",
    mixingRatio: "ရောနှော အချိုး",
    dosageDisclaimer: "ဥပမာအတွက်သာ။ တကယ့်နှုန်းများကို ဆေးထုပ်တွင် စစ်ဆေးပါ။",
    simulation: "3D ရုပ်ပုံ",
    spraying: "ဆေးဖျန်း သရုပ်ဖော်",
    play: "စဖျန်း",
    pause: "ခဏရပ်",
    restart: "ပြန်စ",
    speed: "အမြန်နှုန်း",
    searchPlaceholder: "မှတ်တမ်းရှာ...",
    filterDate: "ရက်စွဲအလိုက်",
    filterWeed: "ပေါင်းပင်အလိုက်",
    filterDensity: "သိပ်သည်းမှုအလိုက်",
    sortNewest: "အသစ်ဆုံးအရင်",
    sortOldest: "အဟောင်းဆုံးအရင်",
    noRecords: "မှတ်တမ်းမရှိသေးပါ",
    account: "အကောင့်",
    language: "ဘာသာစကား",
    notifications: "အသိပေးချက်",
    appearance: "ပုံပန်း",
    security: "လုံခြုံရေး",
    lightMode: "အလင်းရောင်",
    darkMode: "အမှောင်",
    changePassword: "စကားဝှက်ပြောင်း",
    savedSuccess: "မှတ်တမ်းအောင်မြင်စွာသိမ်းပြီးပါပြီ။",
  },
} as const;

export type TranslationKey = keyof typeof dict.en;

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: TranslationKey) => string };
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("lang");
    if (saved === "en" || saved === "my") {
      setLangState(saved);
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    if (typeof window !== "undefined") localStorage.setItem("lang", l);
  }, []);

  const t = (k: TranslationKey) => dict[lang][k] || dict.en[k] || k;

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
};
