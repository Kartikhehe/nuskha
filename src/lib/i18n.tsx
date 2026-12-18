"use client";
import { usePrefs } from "./prefs";

/**
 * Interface strings in English and Hindi. The Hindi is written to sound like
 * a family member talking, not a literal translation.
 */
const strings = {
  "nav.how": ["How it works", "कैसे काम करता है"],
  "nav.about": ["About", "हमारे बारे में"],
  "nav.shelf": ["Rasoi shelf", "रसोई की अलमारी"],
  "nav.privacy": ["Privacy", "निजता"],
  "footer.tag": ["A family recipe notebook", "परिवार की नुस्खों वाली कॉपी"],
  "pref.lang": ["Language", "भाषा"],
  "pref.theme": ["Theme", "रंग"],
  "pref.system": ["Auto", "अपने आप"],
  "pref.dhoop": ["Dhoop", "धूप"],
  "pref.angithi": ["Angithi", "अंगीठी"],
  "pref.dadi": ["Dadi mode", "दादी मोड"],
  "pref.dadiHint": ["Bigger text and buttons", "बड़े अक्षर और बड़े बटन"],
  "session.private": ["Private family notebook", "परिवार की निजी कॉपी"],
  "session.family": ["Parivaar", "परिवार"],
  "session.account": ["Account", "खाता"],
  "session.signOut": ["Sign out", "साइन आउट"],
  "hero.eyebrow": ["A FAMILY RECIPE NOTEBOOK", "परिवार के नुस्खों की कॉपी"],
  "hero.lede": [
    "Turn a family cooking video into a recipe you can follow. Keep Dadi’s words, the measure in her hands, and the moment she knows it’s ready.",
    "घर के खाना बनाने वाले वीडियो से ऐसी रेसिपी बनाइए जिसे कोई भी बना सके। दादी के शब्द, उनके हाथ का अंदाज़ और वह पल, जब उन्हें पता चल जाता है कि अब तैयार है।",
  ],
  "hero.cta": ["Preserve a recipe", "नुस्खा सहेजिए"],
  "hero.sample": ["See the sample recipe", "नमूना रेसिपी देखिए"],
  "reader.cook": ["Start Cook Mode", "पकाना शुरू करें"],
  "reader.ingredients": ["Ingredients", "सामग्री"],
  "reader.stove": ["At the stove", "चूल्हे पर"],
  "reader.recording": ["The recording", "रिकॉर्डिंग"],
  "reader.why": ["Why?", "क्यों?"],
  "reader.play": ["Play the clip", "क्लिप चलाइए"],
  "reader.lookFor": ["What to look for", "किस बात पर ध्यान दें"],
  "reader.notYet": ["Not yet", "अभी नहीं"],
  "reader.ready": ["Ready", "तैयार"],
  "reader.estimate": ["est.", "अंदाज़न"],
  "reader.learned": ["learned", "सीखा हुआ"],
  "reader.confirmed": ["confirmed", "पक्का"],
  "reader.saidBy": ["said by", "बताया"],
  "reader.questions": ["Family questions", "परिवार के सवाल"],
  "reader.scaleNote": [
    "Bigger batches take longer. Watch for the cook’s cue, not the clock.",
    "ज़्यादा मात्रा में समय ज़्यादा लगता है। घड़ी नहीं, निशानी देखिए।",
  ],
  "reader.servings": ["servings", "लोगों के लिए"],
  "cook.title": ["Cook Mode", "पकाने का मोड"],
  "cook.step": ["Step", "कदम"],
  "cook.of": ["of", "में से"],
  "cook.close": ["Close", "बंद करें"],
  "cook.prev": ["Previous", "पिछला"],
  "cook.next": ["Next step", "अगला कदम"],
  "cook.finish": ["Finish", "पूरा हुआ"],
  "cook.read": ["Read aloud", "पढ़कर सुनाइए"],
  "cook.hear": ["Hear it in her voice", "उनकी आवाज़ में सुनिए"],
  "cook.timer": ["min timer", "मिनट का टाइमर"],
  "cook.stopTimer": ["Stop timer", "टाइमर रोकें"],
  "cook.timerDone": ["Timer finished.", "टाइमर पूरा हुआ।"],
  "cook.listen": [
    "Hands-free: say “agla” or “next”",
    "बिना हाथ लगाए: “अगला” या “पीछे” बोलिए",
  ],
  "cook.save": ["Save for the kitchen", "रसोई के लिए सहेजें"],
  "cook.saved": ["Saved for offline cooking", "बिना इंटरनेट के लिए सहेजा गया"],
  "pucho.heading": ["Pucho", "पूछो"],
  "pucho.record": ["Tap and answer", "दबाइए और बोलिए"],
  "pucho.stop": ["Done, send", "बस, भेज दो"],
  "pucho.skip": ["Skip", "छोड़िए"],
  "pucho.upload": ["Send a voice note instead", "वॉइस नोट भेजिए"],
  "pucho.listen": ["Hear the question", "सवाल सुनिए"],
  "pucho.thanks": [
    "Thank you! Your answer is saved.",
    "धन्यवाद! आपका जवाब सहेज लिया गया।",
  ],
  "pucho.done": [
    "That’s every question. Thank you for teaching us.",
    "सारे सवाल हो गए। सिखाने के लिए धन्यवाद।",
  ],
  "pucho.sending": ["Sending your answer…", "आपका जवाब भेज रहे हैं…"],
  "pucho.heard": ["We heard", "हमने सुना"],
  "pucho.again": ["Record again", "फिर से बोलिए"],
  "upload.title": ["Bring her kitchen in.", "उनकी रसोई यहाँ लाइए।"],
  "shelf.answered": ["New voice answer", "नया आवाज़ वाला जवाब"],
} as const satisfies Record<string, readonly [string, string]>;
export type Key = keyof typeof strings;

export function useT() {
  const { lang } = usePrefs();
  return (key: Key) => strings[key][lang === "hi" ? 1 : 0];
}
/** A translatable string for server-rendered pages; English until hydrated. */
export function T({ k }: { k: Key }) {
  const t = useT();
  return <>{t(k)}</>;
}
