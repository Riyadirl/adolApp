// Safe, rule-based adolescent-health information assistant.
// General information only: no diagnosis, no treatment plans, no crisis counselling.
// It always points the user to a trusted adult / healthcare professional for
// personal concerns, and gives a supportive safe-completion for crisis messages.

const DISCLAIMER =
  "I can share general information, but I'm not a doctor and I can't diagnose anything. " +
  "For anything personal or worrying, please talk to a trusted adult or a healthcare professional.";

const CRISIS =
  "I'm really glad you told me, and I'm sorry you're going through this. You deserve support right now, " +
  "and you don't have to face this alone. Please tell a trusted adult — a parent, guardian, teacher, or " +
  "school counsellor — as soon as you can, and stay with someone you trust. If you might act on these " +
  "feelings or you're in immediate danger, call the national emergency number 999 (Bangladesh) or go to " +
  "the nearest hospital emergency department. If you can, move away from anything you could use to hurt " +
  "yourself and let someone stay with you. Your life matters, and help is available — please reach out to " +
  "a person near you right now. " + DISCLAIMER;

const TOPICS = [
  {
    keys: ["kill myself", "suicide", "suicidal", "end my life", "want to die", "hurt myself", "self harm", "self-harm", "cut myself", "no reason to live"],
    reply: CRISIS,
  },
  {
    keys: ["period", "menstruat", "menstrual", "pms", "cramps"],
    reply:
      "Periods usually start somewhere between ages 9 and 16, and in the first couple of years cycles are often irregular — that's common. " +
      "Mild cramps can often be eased with rest, gentle movement, a warm compress on the lower belly, and drinking enough water. " +
      "Change pads or other period products regularly (about every 4–6 hours, or sooner if soaked) and wash hands before and after. " +
      "Please see a doctor or trusted adult if bleeding is very heavy (soaking a pad every hour), pain stops you doing daily activities, " +
      "periods suddenly stop after being regular, or you feel faint or very unwell. " + DISCLAIMER,
  },
  {
    keys: ["puberty", "body changes", "voice crack", "voice change", "growth spurt", "wet dream", "erection", "breast", "facial hair", "pubic"],
    reply:
      "Puberty is the stage when your body matures, usually starting between ages 8–14, and the timing varies a lot from person to person — " +
      "earlier or later than friends is usually still normal. Common changes include growth spurts, body hair, voice changes, breast development, " +
      "periods, skin becoming oilier, and stronger emotions. There's no single 'right' timeline. If changes haven't started by around 14, " +
      "start very early, or something worries or hurts, a doctor can check and reassure you. Talking to a parent, guardian, or school nurse is a good first step. " + DISCLAIMER,
  },
  {
    keys: ["acne", "pimple", "skin", "oily face", "blackhead"],
    reply:
      "Acne is very common in adolescence because hormones make skin produce more oil. Gentle habits help: wash your face twice a day with lukewarm water " +
      "and a mild cleanser, don't scrub hard, avoid squeezing pimples (it can cause marks and infection), and keep hair and pillowcases reasonably clean. " +
      "Avoid trying many strong products at once. If acne is painful, leaves scars, or affects your confidence a lot, a doctor or dermatologist can suggest safe options. " + DISCLAIMER,
  },
  {
    keys: ["stress", "anxiety", "anxious", "worried", "panic", "overthinking", "exam pressure", "depress", "sad", "lonely", "mood"],
    reply:
      "Feeling stressed, anxious, or low sometimes is part of life, especially with exams and changes at this age — it doesn't mean anything is wrong with you. " +
      "Things that often help: regular sleep, daily movement or a short walk, eating regularly, limiting late-night scrolling, breaking study into small chunks with breaks, " +
      "slow breathing (in for 4 counts, out for 6), and talking to someone you trust. If low mood, anxiety, or loss of interest lasts most days for two weeks or more, " +
      "or it stops you sleeping, eating, studying, or enjoying things, please tell a trusted adult and ask to see a doctor or counsellor — support works best early. " + DISCLAIMER,
  },
  {
    keys: ["bully", "bullying", "teased", "harass", "blackmail", "threaten"],
    reply:
      "Bullying is never your fault, and you don't have to handle it alone. If you can, save evidence (screenshots with dates), don't reply to provocation, " +
      "block and report the account if it's online, and tell a trusted adult — a parent, guardian, or teacher — even if it feels awkward. Schools can act when they know. " +
      "If anyone threatens your safety or asks for private photos or money, tell an adult immediately and, if there's immediate danger, call 999. " + DISCLAIMER,
  },
  {
    keys: ["online safety", "stranger online", "send photo", "send a photo", "nude", "private photo", "sext", "password", "privacy online", "social media"],
    reply:
      "Staying safe online: never share private photos, your address, school, location, or passwords with anyone — including people who seem friendly or say they're your age. " +
      "Once an image is sent you can't control where it goes. If someone pressures you for photos, gifts, secrets, or to meet up, stop replying, block and report them, " +
      "and tell a trusted adult right away — you won't be in trouble for asking for help. Use strong, unique passwords and turn on two-factor authentication where you can. " + DISCLAIMER,
  },
  {
    keys: ["nutrition", "diet", "eat healthy", "food", "vitamin", "iron", "protein", "weight", "underweight", "overweight", "junk food"],
    reply:
      "Growing bodies need regular, varied meals: rice/roti or other grains, protein such as egg, fish, chicken, lentils or beans, vegetables and fruit of different colours, " +
      "and enough water through the day. Iron-rich foods (meat, eggs, lentils, leafy greens) matter especially during adolescence and periods. Try to limit very sugary drinks and " +
      "frequent fried snacks, but you don't need strict diets — skipping meals or crash dieting can harm growth. If you're worried about weight, eating, or growth, a doctor can " +
      "check what's healthy for you personally. " + DISCLAIMER,
  },
  {
    keys: ["sleep", "insomnia", "can't sleep", "cant sleep", "tired", "wake up"],
    reply:
      "Most adolescents need about 8–10 hours of sleep. A regular wake-up time, daylight and movement during the day, winding down without screens for the last 30–60 minutes, " +
      "and keeping the room dark and cool usually help. Avoid caffeine (tea, coffee, energy drinks) in the afternoon and evening. If you regularly can't sleep, snore heavily, " +
      "or feel exhausted in the day despite enough time in bed, mention it to a doctor. " + DISCLAIMER,
  },
  {
    keys: ["exercise", "fitness", "workout", "sports", "physical activity"],
    reply:
      "Aim for about 60 minutes of movement a day — it doesn't have to be a gym: walking, cycling, football, cricket, dancing, or active games all count. " +
      "Mix in muscle-strengthening activity a few days a week, warm up, drink water, and rest if something hurts. Start gently if you're new to it and build up gradually. " +
      "If you have asthma, heart issues, or pain during exercise, check with a doctor about what's right for you. " + DISCLAIMER,
  },
  {
    keys: ["hygiene", "body odour", "body odor", "sweat", "bad breath", "teeth", "dental", "shower", "deodorant"],
    reply:
      "During puberty sweat glands become more active, so daily showering, clean clothes (especially underwear and socks), and deodorant if you like can help with body odour. " +
      "Brush teeth twice a day with fluoride toothpaste and clean between teeth if you can. Wash hands with soap before eating and after the toilet. " +
      "If you notice a rash, sores, strong unusual odour, or dental pain, get it checked by a doctor or dentist. " + DISCLAIMER,
  },
  {
    keys: ["pregnan", "contracept", "condom", "birth control", "sti", "std", "hiv", "sexually transmitted", "unprotected"],
    reply:
      "This is an important health topic, and getting accurate information is a responsible step. In general: condoms, used correctly every time, greatly reduce the risk of " +
      "pregnancy and many sexually transmitted infections (STIs), but no method except not having sex is 100% effective. Other contraceptive methods prevent pregnancy but not STIs. " +
      "If there's any chance of pregnancy or an STI, or you have symptoms like unusual discharge, sores, burning when urinating, or pelvic pain, please see a doctor or clinic " +
      "promptly — early care matters and healthcare staff should treat you respectfully and confidentially within the law. A trusted adult, school nurse, or doctor can help you " +
      "find a youth-friendly clinic. Never let anyone pressure you into anything you're not comfortable with — consent must be free, clear, and can be withdrawn at any time. " + DISCLAIMER,
  },
  {
    keys: ["consent", "relationship", "boyfriend", "girlfriend", "peer pressure", "forced", "touch"],
    reply:
      "In any relationship, consent means a free, clear 'yes' — silence, pressure, gifts, threats, or being in a relationship never count as consent, and anyone can change " +
      "their mind at any time. Nobody has the right to touch you in a way that makes you uncomfortable. If someone older, a teacher, or anyone in authority behaves inappropriately, " +
      "or you feel unsafe, tell a trusted adult immediately; if there's immediate danger call 999. A healthy relationship respects boundaries, privacy, and your friendships and studies. " + DISCLAIMER,
  },
  {
    keys: ["smoking", "vape", "vaping", "cigarette", "alcohol", "drug", "addict"],
    reply:
      "Smoking, vaping, alcohol, and other drugs are especially harmful while the brain and body are still developing, and they can quickly become hard to stop. " +
      "If friends pressure you, it's okay to say no, change the subject, or leave — real friends respect that. If you or someone you know is already using and wants to stop, " +
      "telling a trusted adult or doctor is a strong first step and there is help. If someone collapses, has trouble breathing, or you suspect poisoning/overdose, call 999 immediately. " + DISCLAIMER,
  },
  {
    keys: ["eating disorder", "anorexia", "bulimia", "starving myself", "throw up after eating", "body image"],
    reply:
      "Worrying a lot about weight, food, or body shape is more common than people admit, and it's not vanity — it can become a serious health issue and it deserves care, not shame. " +
      "Please tell a trusted adult and ask to see a doctor; early support makes a real difference. Avoid extreme diets, skipping meals, or making yourself vomit — these can seriously " +
      "harm your heart, bones, and growth. You deserve to feel okay in your body and to get help. " + DISCLAIMER,
  },
  {
    keys: ["fever", "headache", "stomach pain", "pain", "sick", "ill", "cough", "cold", "vomit", "diarrhoea", "diarrhea"],
    reply:
      "I can't tell what's causing symptoms — only a healthcare professional who examines you can do that. In general, rest, fluids, and telling a parent or guardian how you feel are " +
      "good first steps, and only take medicine as directed by an adult, pharmacist, or doctor. Get medical care promptly if there's high or persistent fever, severe or worsening pain, " +
      "trouble breathing, repeated vomiting, signs of dehydration (very little urine, extreme thirst, dizziness), blood, fainting, or symptoms that aren't improving in a couple of days. " +
      "If it's an emergency, call 999. " + DISCLAIMER,
  },
  {
    keys: ["parent", "mother", "father", "talk to my parents", "family"],
    reply:
      "Talking to parents about health or feelings can feel awkward, but many parents actually want to help and just don't know how to start. It can help to pick a calm moment, " +
      "start small ('There's something about my health I'd like to ask'), or write it in a note/message if speaking feels hard. If talking to a parent truly isn't safe or possible, " +
      "another trusted adult — a relative, teacher, school counsellor, or doctor — can support you. In this app, the parental dashboard only shares what you approve, so you stay in control. " + DISCLAIMER,
  },
  {
    keys: ["hello", "hi", "hey", "assalamu", "salam"],
    reply:
      "Hello! I'm the AdoSupport assistant. I can share general information about adolescent health — things like puberty, periods, skin, nutrition, sleep, stress, " +
      "exercise, hygiene, online safety, and talking to parents. What would you like to know? " + DISCLAIMER,
  },
];

const FALLBACK =
  "I can help with general information about adolescent health and wellbeing — for example puberty, periods, acne, nutrition, sleep, stress and anxiety, " +
  "exercise, hygiene, bullying, online safety, relationships and consent, or talking to parents. Could you tell me a bit more about what you'd like to know? " +
  DISCLAIMER;

function replyFor(query) {
  const q = String(query || "").toLowerCase();
  if (!q.trim()) return "Please type a question and I'll do my best to help with general health information. " + DISCLAIMER;
  for (const topic of TOPICS) {
    if (topic.keys.some((k) => q.includes(k))) return topic.reply;
  }
  return FALLBACK;
}

module.exports = { replyFor, DISCLAIMER };
