"""
Global Agricultural Weed Knowledge Base
Covers widespread agricultural weeds (FAO & Global Invasive Species Database)
with botanical nomenclature, multilingual common names, and accurate rate units.
"""

from typing import Dict, Any, Optional

GLOBAL_WEEDS: list[Dict[str, Any]] = [
    {
        "id": "cyperus-rotundus",
        "scientific": "Cyperus rotundus",
        "family": "Cyperaceae",
        "name_en": "Purple Nutsedge (Nutgrass)",
        "name_my": "မြက်မုန်ညင်း (နတ်မြက်)",
        "description_en": "Perennial sedge with extensive underground tubers, infesting over 50 crops in tropical and subtropical regions.",
        "description_my": "မြေအောက်ဥများဖြင့် အလွန်ပြန့်ပွားလွယ်သော ပေါင်းပင်ဖြစ်ပြီး အပူပိုင်းနှင့် အပူလျော့ပိုင်း သီးနှံမျိုးစုံတွင် အဓိက ကျရောက်သည်။",
        "herbicide": {
            "name": "Halosulfuron-methyl 75% WG",
            "activeIngredient": "Halosulfuron-methyl",
            "ratePerAcre": 0.09,
            "rateUnit": "kg/Acre",
            "formulationType": "granular",
            "suitableCrop": "Rice, Corn, Sugarcane, Vegetables / စပါး၊ ပြောင်း၊ ကြံ",
            "targetWeed": "Nutgrass and sedges / မြက်မုန်ညင်းနှင့် မုန်ညင်းနွယ်ဝင်များ",
            "applicationMethod": "Post-emergence foliar spray with non-ionic surfactant / ပေါင်းပင် ပေါက်ပြီး အရွက်ဖျန်းဆေး",
            "usage": "Apply at 3-5 leaf stage of nutgrass. Ensure uniform soil moisture for best uptake.",
            "safety": "Wear protective gloves, eye goggles, and mask. Avoid application before impending rain."
        }
    },
    {
        "id": "echinochloa-crus-galli",
        "scientific": "Echinochloa crus-galli",
        "family": "Poaceae",
        "name_en": "Barnyard Grass (Water Grass)",
        "name_my": "မြက်သီး (ရေမြက်သီး)",
        "description_en": "Destructive annual grass weed in rice, maize, and vegetable cultivation. Mimics rice seedlings in early stages.",
        "description_my": "စပါးနှင့် ပြောင်းစိုက်ခင်းများတွင် အဓိက အန္တရာယ်ပေးသော ပေါင်းမြက်ဖြစ်ပြီး အပင်ငယ်စဉ် စပါးပင်နှင့် ခွဲရခက်ခဲသည်။",
        "herbicide": {
            "name": "Pretilachlor 50% EC / Penoxsulam",
            "activeIngredient": "Pretilachlor (or Penoxsulam)",
            "ratePerAcre": 0.5,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Paddy Rice (Transplanted & Wet-seeded) / စပါး",
            "targetWeed": "Barnyard grass and annual grasses / မြက်သီးနှင့် နှစ်စဉ်ခံ မြက်မျိုးများ",
            "applicationMethod": "Pre-emergence to early post-emergence foliar spray / စပါးစိုက်ပြီး ၃-၅ ရက်အတွင်း ဖျန်းပေးခြင်း",
            "usage": "Apply 3-5 days after transplanting with thin water layer maintained for 2-3 days.",
            "safety": "Keep water retained in field to avoid runoff to aquatic environments. Wear full PPE."
        }
    },
    {
        "id": "eleusine-indica",
        "scientific": "Eleusine indica",
        "family": "Poaceae",
        "name_en": "Goosegrass (Wiregrass)",
        "name_my": "မြက်သီးငှက်မွှေး (ဆင်ခြေရာမြက်)",
        "description_en": "Tough, tufted annual grass with strong fibrous roots that tolerate heavy compaction, mowing, and drought.",
        "description_my": "အမြစ်တွယ်အားကောင်းပြီး မြေကျစ်လစ်မှုနှင့် ခြောက်သွေ့မှုဒဏ်ကို ခံနိုင်ရည်မြင့်မားသော နှစ်စဉ်ပေါင်းမြက်ဖြစ်သည်။",
        "herbicide": {
            "name": "Glufosinate-ammonium 15% SL / Clethodim",
            "activeIngredient": "Glufosinate-ammonium (or Clethodim)",
            "ratePerAcre": 0.8,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Fruit Orchards, Cotton, Soybean, Fallow land / သစ်သီးခြံ၊ ဝါ၊ ပဲပုပ်",
            "targetWeed": "Goosegrass and glyphosate-resistant grasses / မြက်သီးငှက်မွှေးနှင့် ခံနိုင်ရည်ရှိမြက်များ",
            "applicationMethod": "Directed post-emergence foliar spray / ပေါင်းပင်ရှိရာသို့ ဦးတည်ဖျန်းခြင်း",
            "usage": "Spray during active vegetative growth before seed head emergence for maximum control.",
            "safety": "Avoid contact with crop foliage or green bark. Use drift-reduction nozzles."
        }
    },
    {
        "id": "amaranthus-sp",
        "scientific": "Amaranthus viridis",
        "family": "Amaranthaceae",
        "name_en": "Slender Amaranth (Pigweed)",
        "name_my": "ဟင်းနုနယ်ရိုင်း (ဝက်မြေတိုး)",
        "description_en": "Fast-growing broadleaf weed producing tens of thousands of seeds per plant, infesting vegetables and row crops.",
        "description_my": "အစေ့အမြောက်အမြား ထုတ်လုပ်နိုင်ပြီး လျင်မြန်စွာ ကြီးထွားနိုင်သည့် ရွက်ပြန့်ပေါင်းပင်ဖြစ်သည်။",
        "herbicide": {
            "name": "2,4-D Amine 58% SL / Metribuzin",
            "activeIngredient": "2,4-Dichlorophenoxyacetic acid",
            "ratePerAcre": 0.5,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Corn, Wheat, Sugarcane, Rice / ပြောင်း၊ ဂျုံ၊ ကြံ၊ စပါး",
            "targetWeed": "Broadleaf weeds including Pigweed / ရွက်ပြန့်ပေါင်းပင်မျိုးစုံ",
            "applicationMethod": "Post-emergence broadcast spray / ပေါင်းပင် ပေါက်ပြီး ဖြန့်ကြက်ဖျန်းခြင်း",
            "usage": "Apply 20-25 days after crop emergence when weeds are 2-4 inches tall.",
            "safety": "Do not spray during high temperatures or wind to avoid drift to sensitive broadleaf crops (cotton/beans)."
        }
    },
    {
        "id": "digitaria-sanguinalis",
        "scientific": "Digitaria sanguinalis",
        "family": "Poaceae",
        "name_en": "Large Crabgrass (Hairy Crabgrass)",
        "name_my": "ဂဏန်းခြေမြက် (ကြက်မောက်မြက်)",
        "description_en": "Prostrate annual grass that roots at the nodes, forming dense mats that outcompete crops for light and nutrients.",
        "description_my": "အဆစ်များမှ အမြစ်ထွက်ပြီး မြေပြင်ပေါ် အုပ်မိုးပေါက်ရောက်ကာ သီးနှံပင်များကို လွှမ်းမိုးဖျက်ဆီးသည်။",
        "herbicide": {
            "name": "Quizalofop-p-ethyl 5% EC",
            "activeIngredient": "Quizalofop-p-ethyl",
            "ratePerAcre": 0.4,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Soybean, Groundnut, Cotton, Pulses / ပဲပုပ်၊ မြေပဲ၊ ဝါ၊ ပဲမျိုးစုံ",
            "targetWeed": "Annual and perennial grass weeds / နှစ်ရှည်နှင့် နှစ်စဉ် မြက်မျိုးစုံ",
            "applicationMethod": "Selective post-emergence foliar spray / ရွက်ဖျန်းဆေး",
            "usage": "Apply at 3-5 leaf stage of crabgrass. Safe on broadleaf crops.",
            "safety": "Flammable liquid; keep away from heat. Wash thoroughly with soap and water after handling."
        }
    },
    {
        "id": "parthenium-hysterophorus",
        "scientific": "Parthenium hysterophorus",
        "family": "Asteraceae",
        "name_en": "Parthenium (Congress Grass / Santa Maria)",
        "name_my": "ဘိန်းစာမြက် (ဇာမဏီပင်)",
        "description_en": "Aggressive invasive weed causing major yield losses and allergic dermatitis/respiratory issues in humans and livestock.",
        "description_my": "အလွန်ပြန့်ပွားလွယ်ပြီး လူနှင့် တိရစ္ဆာန်များကို ဓာတ်မတည့် ယားယံမှုဖြစ်စေကာ သီးနှံအထွက်နှုန်းကို လျှော့ချသည့် ကျူးကျော်ပေါင်းပင်။",
        "herbicide": {
            "name": "Glyphosate 41% SL / 2,4-D Ethyl Ester",
            "activeIngredient": "Glyphosate (or 2,4-D)",
            "ratePerAcre": 1.0,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Non-crop areas, Field borders, Fallow land / သီးနှံပြင်ပ မြေလွတ်နှင့် လယ်ကန်သင်း",
            "targetWeed": "Parthenium and aggressive perennials / ဘိန်းစာမြက်နှင့် နှစ်ရှည်ပေါင်းပင်များ",
            "applicationMethod": "Directed foliar spray before flowering / ပန်းမပွင့်မီ အပင်ဖျန်းပေးခြင်း",
            "usage": "Apply before flowering to prevent viable seed dissemination.",
            "safety": "CRITICAL: Wear full face mask and protective overalls to prevent airborne allergic pollen and sap contact."
        }
    },
    {
        "id": "cynodon-dactylon",
        "scientific": "Cynodon dactylon",
        "family": "Poaceae",
        "name_en": "Bermuda Grass (Couch Grass)",
        "name_my": "မြက်ခင်းမြက် (ဒူဗာမြက်)",
        "description_en": "Drought-tolerant perennial grass forming deep rhizomes and stolons, choking orchards, sugarcane, and cotton.",
        "description_my": "မြေအောက်ပင်စည်နှင့် အမြစ်ကွန်ရက်ဖြင့် ရှင်သန်နိုင်စွမ်း မြင့်မားသော နှစ်ရှည်မြက်ဆိုးဖြစ်သည်။",
        "herbicide": {
            "name": "Fluazifop-P-butyl / Glyphosate",
            "activeIngredient": "Fluazifop-P-butyl",
            "ratePerAcre": 0.6,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Broadleaf Crops, Orchards, Sugarcane / သစ်သီးခြံ၊ ကြံ၊ ရွက်ပြန့်သီးနှံ",
            "targetWeed": "Perennial grasses with rhizomes / မြေအောက်အမြစ်ရှိ နှစ်ရှည်မြက်ဆိုးများ",
            "applicationMethod": "Foliar systemic spray / အပင်တွင်းစိမ့်ဝင် ရွက်ဖျန်းဆေး",
            "usage": "Apply when grass has 4-8 inches of fresh vigorous green growth.",
            "safety": "Systemic herbicide; do not cultivate soil for 7 days after spraying to allow translocation."
        }
    },
    {
        "id": "eichhornia-crassipes",
        "scientific": "Pontederia crassipes (Eichhornia)",
        "family": "Pontederiaceae",
        "name_en": "Water Hyacinth",
        "name_my": "ဗေဒါပင် (ရေဗေဒါ)",
        "description_en": "Free-floating aquatic weed clogging irrigation canals, paddy drainage, and waterways in tropical regions.",
        "description_my": "ဆည်မြောင်း၊ ရေစီးမြောင်းနှင့် ရေသွင်းစပါးခင်းများကို ပိတ်ဆို့ဖျက်ဆီးသည့် ရေပေါ်ကျူးကျော် ပေါင်းပင်။",
        "herbicide": {
            "name": "Diquat dibromide / 2,4-D Amine",
            "activeIngredient": "2,4-D Amine (or Diquat)",
            "ratePerAcre": 1.2,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Aquatic canals, Agricultural drainage / ဆည်မြောင်း၊ ရေနုတ်မြောင်း",
            "targetWeed": "Water hyacinth and floating weeds / ဗေဒါနှင့် ရေပေါ်ပေါင်းပင်များ",
            "applicationMethod": "High-volume surface foliar spray / ရွက်ဖျန်းဆေး",
            "usage": "Spray actively growing green rosettes. Treat in sections to prevent sudden oxygen depletion.",
            "safety": "Observe local water withdrawal restrictions for irrigation following treatment."
        }
    }
]


def get_weed_by_scientific(scientific: str, lang: str = "en") -> Optional[Dict[str, Any]]:
    """Find weed by scientific name with language localization."""
    s_clean = scientific.strip().lower()
    if not s_clean:
        return None
    for w in GLOBAL_WEEDS:
        if w["scientific"].lower() in s_clean or s_clean in w["scientific"].lower():
            return format_weed_output(w, lang)
    return None


def get_fallback_weed(lang: str = "en", index: int = 0) -> Dict[str, Any]:
    """Return a specific entry from the global knowledge base."""
    idx = index % len(GLOBAL_WEEDS)
    return format_weed_output(GLOBAL_WEEDS[idx], lang)


def get_unidentified_weed_fallback(lang: str = "en") -> Dict[str, Any]:
    """Return an honest generic response when weeds are detected but exact species is unknown."""
    is_my = lang == "my"
    return {
        "id": "unidentified-weed",
        "name": "အမျိုးအစားအတည်ပြုရန်လိုသော ပေါင်းပင်" if is_my else "Unidentified Weed (Verify Species)",
        "scientific": "Species unconfirmed",
        "family": "Unknown",
        "description": (
            "ပေါင်းပင်ရှိကြောင်း တွေ့ရှိသော်လည်း မျိုးစိတ်အတိအကျကို AI ဖြင့် အတည်မပြုနိုင်ပါ။ ဆေးမဖျန်းမီ ဒေသခံစိုက်ပျိုးရေးပညာရှင်နှင့် စစ်ဆေးပါ။"
            if is_my
            else "Weeds were detected, but exact species identification was unavailable. Verify the weed species and crop compatibility before applying any herbicide."
        ),
        "herbicide": {
            "name": "ဒေသခံစိုက်ပျိုးရေးလမ်းညွှန် စစ်ဆေးပါ" if is_my else "Consult Local Agronomist / Label",
            "activeIngredient": "Species verification required",
            "ratePerAcre": 0,
            "rateUnit": "L/Acre",
            "formulationType": "liquid",
            "suitableCrop": "Verify crop tolerance before spraying" if not is_my else "ဆေးမဖျန်းမီ သီးနှံခံနိုင်ရည်ကို စစ်ဆေးပါ",
            "targetWeed": "Detected weed(s) — confirm grass vs. broadleaf" if not is_my else "မြက်မျိုး သို့မဟုတ် ရွက်ပြန့်ပေါင်း ဟုတ်/မဟုတ် အတည်ပြုပါ",
            "applicationMethod": "Manual weeding or spot-directed spray after ID" if not is_my else "မျိုးစိတ်အတည်ပြုပြီးမှ လက်ဖြင့်နုတ်ခြင်း သို့မဟုတ် ပစ်မှတ်ထားဖျန်းခြင်း",
            "usage": "Do not apply non-selective herbicides over growing crops. Confirm species first." if not is_my else "သီးနှံပင်ပေါ်သို့ ရွေးချယ်မှုမရှိသော ပေါင်းသတ်ဆေး မဖျန်းပါနှင့်။ မျိုးစိတ်အရင်အတည်ပြုပါ။",
            "safety": "Always wear full PPE (gloves, mask, goggles) and follow product label instructions." if not is_my else "လက်အိတ်၊ နှာခေါင်းစည်းနှင့် မျက်မှန်အပြည့်အစုံ ဝတ်ဆင်ပြီး ဆေးဘူးညွှန်ကြားချက်အတိုင်း အသုံးပြုပါ။",
        },
        "is_global_standard": False,
        "species_verified": False,
    }


def format_weed_output(weed: Dict[str, Any], lang: str = "en") -> Dict[str, Any]:
    """Localize weed data to the requested language (en or my)."""
    is_my = lang == "my"
    name = weed["name_my"] if is_my else weed["name_en"]
    description = weed["description_my"] if is_my else weed["description_en"]
    h = weed["herbicide"].copy()

    return {
        "id": weed["id"],
        "name": name,
        "scientific": weed["scientific"],
        "family": weed.get("family", "Unknown"),
        "description": description,
        "herbicide": h,
        "is_global_standard": True,
        "species_verified": True,
    }
