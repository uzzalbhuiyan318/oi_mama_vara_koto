/* English text is the key, so the code stays readable. A missing Bangla line falls back to English. */

export type Lang = 'en' | 'bn'
const KEY = 'vara-koto-lang'

const BN: Record<string, string> = {
  'Rickshaw': 'রিকশা', 'Bangla Tesla': 'বাংলা টেসলা', 'Vehicle': 'গাড়ি',
  'My trips': 'আমার যাত্রা', 'Start point': 'কোথা থেকে', 'Destination': 'কোথায় যাবেন', 'Change': 'বদলান',
  'Live location': 'লাইভ লোকেশন', 'Your live location': 'আপনার লাইভ লোকেশন', 'Accurate to about {d}': 'প্রায় {d} এদিক-ওদিক হতে পারে',
  'Finding you…': 'আপনাকে খুঁজছি…', 'Use my live location': 'আমার লাইভ লোকেশন নিন', 'Choose another start point': 'অন্য জায়গা থেকে শুরু',
  'Search, or tap the map': 'খুঁজুন, বা ম্যাপে চাপুন', 'Searching…': 'খুঁজছি…', 'Search did not answer.': 'সার্চ সাড়া দেয়নি।', 'Search again': 'আবার খুঁজুন',
  'or tap the map.': 'বা ম্যাপে চাপুন।', 'No place found. Try another spelling, or tap the map.': 'জায়গা পাওয়া যায়নি। অন্য বানানে লিখুন, বা ম্যাপে চাপুন।',
  'Agreed vara': 'ঠিক করা ভাড়া', 'optional': 'না দিলেও চলবে', 'Getting ready…': 'তৈরি হচ্ছে…', 'Start journey': 'যাত্রা শুরু', 'Try a demo ride': 'ডেমো দেখুন',
  'Pinned place': 'ম্যাপে বাছা জায়গা', 'Near {p}': '{p}-এর কাছে',
  'Turn left': 'বাঁয়ে', 'Turn right': 'ডানে', 'Brake or reverse': 'ব্রেক বা পিছনে', 'Go forward': 'সামনে', 'Drive': 'চালান',
  'Ring the bell': 'বেল বাজান', 'Sound the horn': 'হর্ন বাজান',
  'To {p}': '{p} যাচ্ছি', 'On the way': 'পথে আছি', 'On screen': 'স্ক্রিনে', 'Live GPS': 'লাইভ GPS', 'Journey': 'যাত্রা',
  'Travelled': 'গেছি', 'Time': 'সময়', 'Speed': 'গতি', 'Meter': 'মিটার', 'km/h': 'কিমি/ঘ',
  'From {p}': 'শুরু: {p}', 'route is about {d}': 'রাস্তা প্রায় {d}', 'agreed vara {t}': 'ঠিক করা ভাড়া {t}',
  'Auto drive on': 'অটো চলছে', 'Auto drive': 'অটো চালান', 'Drive on screen': 'স্ক্রিনে চালান', 'End journey': 'যাত্রা শেষ',
  'Hold ▲ to go, ◀ ▶ to steer, ▼ to brake or reverse. Arrow keys work too.': '▲ চেপে ধরলে চলবে, ◀ ▶ ঘোরাবে, ▼ ব্রেক বা পিছনে। কিবোর্ডের তীর চিহ্নেও চলে।',
  'The vehicle moves when you move. Keep this screen open.': 'আপনি চললে গাড়িও চলবে। স্ক্রিন খোলা রাখুন।',
  'You have arrived': 'পৌঁছে গেছেন', 'Journey ended': 'যাত্রা শেষ', '{d} in {t}': '{t} সময়ে {d}',
  'How much vara did you pay?': 'কত টাকা ভাড়া দিলেন?', 'Save vara': 'ভাড়া সেভ করুন', 'Keep riding': 'আরও যাব', 'Delete journey': 'মুছে দিন',
  'Delete this journey without saving it?': 'সেভ না করে এই যাত্রা মুছে দেবেন?', 'Delete this trip?': 'এই যাত্রা মুছে দেবেন?',
  'Start': 'শুরু', 'End': 'শেষ', 'Distance': 'দূরত্ব', 'Per km': 'প্রতি কিমি', 'New journey': 'নতুন যাত্রা', 'Delete trip': 'মুছে দিন',
  '{n} trips': '{n}টি যাত্রা', '1 trip': '১টি যাত্রা', '{t} paid': 'মোট ভাড়া {t}', '(on-screen rides not counted)': '(স্ক্রিনে চালানো যাত্রা ধরা হয়নি)',
  'No trips yet. Finish a journey and it will appear here.': 'এখনো কোনো যাত্রা নেই। একটা যাত্রা শেষ করলে এখানে দেখাবে।',
  'End point': 'শেষ জায়গা', 'Map': 'ম্যাপ', 'Map view': 'ম্যাপের ধরন', 'Street': 'রাস্তা', '3D map': '3D ম্যাপ', 'From above': 'উপর থেকে',
  'Vara koto?': 'ভাড়া কত?', 'Working out the vara…': 'ভাড়া হিসাব করছি…', '{d} by road': 'রাস্তায় {d}', 'about {d}': 'প্রায় {d}',
  'Government e-rickshaw rate for Dhaka': 'ঢাকায় ই-রিকশার সরকারি ভাড়া', 'Announced 23 December 2026': '২৩ ডিসেম্বর ২০২৬-এ ঘোষিত',
  'Pedal rickshaws have no fixed rate. Use this to compare.': 'পায়ে চালানো রিকশার নির্ধারিত ভাড়া নেই। তুলনার জন্য দেখুন।',
  'The government rate covers Dhaka city only.': 'সরকারি এই ভাড়া শুধু ঢাকা শহরের জন্য।',
  'You paid {t} on similar trips': 'এমন যাত্রায় আপনি দিয়েছেন {t}', 'Show to mama': 'মামাকে দেখান', 'Say it aloud': 'জোরে বলুন', 'Close': 'বন্ধ করুন',
  'Same as the government rate': 'সরকারি ভাড়ার সমান', '{t} more than the government rate': 'সরকারি ভাড়ার চেয়ে {t} বেশি', '{t} less than the government rate': 'সরকারি ভাড়ার চেয়ে {t} কম',
  'Government e-rickshaw rate: {t}': 'সরকারি ই-রিকশা ভাড়া: {t}',
  'People paid {t} between these areas': 'এই দুই এলাকায় মানুষ দিয়েছে {t}', 'People paid {t} for this distance': 'এই দূরত্বে মানুষ দিয়েছে {t}', '{n} trips shared': '{n}টি যাত্রার হিসাব',
  'No shared varas here yet. Share yours after the ride.': 'এখানে এখনো কেউ ভাড়া জানায়নি। যাত্রা শেষে আপনারটা জানান।',
  'Help the next rider': 'পরের যাত্রীকে সাহায্য করুন', 'Tell others you paid {t}. Only the area, distance, vehicle and month are sent, never your name or exact place.': 'আপনি {t} দিয়েছেন, সেটা অন্যদের জানান। শুধু এলাকা, দূরত্ব, গাড়ি আর মাস যাবে। নাম বা সঠিক ঠিকানা যাবে না।',
  'You found a lane that is not on the map!': 'আপনি এমন একটা গলি পেয়েছেন, যা ম্যাপে নেই!',
  'It is {d} long and is drawn as a green dashed line. Add it so other riders can use it. Only this lane is sent, not where you started or ended.': 'গলিটা {d} লম্বা, ম্যাপে সবুজ কাটা দাগে দেখানো আছে। যোগ করলে অন্যরাও ব্যবহার করতে পারবে। শুধু এই গলিটাই যাবে, আপনার শুরু বা শেষের জায়গা যাবে না।',
  'Add to the map': 'ম্যাপে যোগ করুন', 'Thank you! Everyone will see this lane once {n} trips agree.': 'ধন্যবাদ! {n}টি যাত্রায় মিললে সবাই এই গলি দেখতে পাবে।',
  'Shortcut found by riders: {d} shorter': 'যাত্রীদের পাওয়া শর্টকাট: {d} কম',
  'rickshaw': 'রিকশা', 'Day': 'দিন', 'Night': 'রাত', 'Rain': 'বৃষ্টি', '{n} min': '{n} মিনিট', 'usually {t}': 'সাধারণত {t}',
  'Home': 'বাসা', 'Work': 'কাজ', 'Clear': 'মুছুন', 'Save as Home': 'বাসা হিসেবে রাখুন', 'Save as Work': 'কাজ হিসেবে রাখুন', 'Saved as Home': 'বাসা রাখা হয়েছে', 'Saved as Work': 'কাজ রাখা হয়েছে',
  'Remove your saved and recent places from this phone?': 'এই ফোন থেকে রাখা ও সাম্প্রতিক জায়গাগুলো মুছে দেবেন?',
  'Install as an app': 'অ্যাপ হিসেবে ইনস্টল করুন', 'To keep this as an app: tap Share, then Add to Home Screen.': 'অ্যাপ হিসেবে রাখতে: Share চাপুন, তারপর Add to Home Screen।',
  '{d} left, about {t}': 'বাকি {d}, প্রায় {t}', 'Tell family where I am': 'পরিবারকে জানান আমি কোথায়', 'Emergency 999': 'জরুরি ৯৯৯', 'Call 999, emergency': 'জরুরি নম্বর ৯৯৯-এ কল করুন',
  'Waiting for your GPS position. Try again in a moment.': 'আপনার GPS অবস্থান এখনো পাইনি। একটু পরে আবার চাপুন।', 'Copied. Paste it in a message.': 'কপি হয়েছে। মেসেজে পেস্ট করুন।', 'It could not be shared on this device.': 'এই ডিভাইসে শেয়ার করা যায়নি।',
  'I am in a {v}, going to {p}.': 'আমি {v}য় আছি, {p} যাচ্ছি।', 'I am on the way in a {v}.': 'আমি {v}য় পথে আছি।', 'About {n} minutes left.': 'আর প্রায় {n} মিনিট লাগবে।', 'Where I am now:': 'এখন আমি এখানে:',
  'Split with friends': 'বন্ধুদের সাথে ভাগ', '{t} each': 'জনপ্রতি {t}', 'for {n} people': '({n} জন)', 'Month': 'মাস', 'Trips': 'যাত্রা', 'Vara': 'ভাড়া',
  'Vara range': 'ভাড়া কত হতে পারে', 'Vara range for this ride': 'এই যাত্রার ভাড়া হতে পারে', 'Choose your start point and destination to see the vara range.': 'কোথা থেকে কোথায় যাবেন দিন, ভাড়া কত হতে পারে দেখাব।',
  'From the Dhaka government e-rickshaw rate.': 'ঢাকার ই-রিকশার সরকারি ভাড়া থেকে।', 'An estimate from the Dhaka government rate. Vara here may be different.': 'ঢাকার সরকারি ভাড়া থেকে অনুমান। এখানে ভাড়া আলাদা হতে পারে।',
  'Share your journey': 'আপনার যাত্রা শেয়ার করুন', 'Share picture': 'ছবি শেয়ার করুন', 'Oi mama, vara koto?': 'ওই মামা, ভাড়া কত?', 'Show where I started and ended': 'কোথা থেকে কোথায় গেছি দেখান',
  'Choose {a} in the menu.': 'মেনু থেকে {a} বাছুন।', 'The picture was saved to your downloads. Open {a} and post it.': 'ছবিটি ডাউনলোডে সেভ হয়েছে। {a} খুলে পোস্ট করুন।',
  'suggested': 'আনুমানিক', 'suggested vara {t}': 'ভাড়া হতে পারে {t}', 'Government vara {t}.': 'সরকারি ভাড়া {t}।', 'Estimate from the Dhaka government vara {t}.': 'ঢাকার সরকারি ভাড়া থেকে অনুমান {t}।',
  'Earlier riders usually paid {t} ({n} trips).': 'আগের যাত্রীরা সাধারণত {t} দিয়েছেন ({n}টি যাত্রা)।', 'No earlier riders have shared their vara here yet.': 'এখানে আগের কোনো যাত্রী এখনো ভাড়া জানাননি।',
  'Change it if you agree another vara.': 'অন্য ভাড়া ঠিক হলে বদলে দিন।', 'Tap your place to choose it:': 'আপনার জায়গায় চাপ দিয়ে বাছুন:', 'Choose your destination from the list, or tap the map.': 'তালিকা থেকে গন্তব্য বাছুন, বা ম্যাপে চাপুন।',
  'Tell others': 'অন্যদের জানান', 'Sending…': 'পাঠাচ্ছি…', 'Thank you! Your vara will help other riders.': 'ধন্যবাদ! আপনার ভাড়া অন্য যাত্রীদের কাজে লাগবে।', 'It was not sent. Check your internet and try again.': 'পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।',
  'Share': 'শেয়ার করুন', 'Making the picture…': 'ছবি বানাচ্ছি…', 'The picture was saved to your downloads.': 'ছবিটি ডাউনলোডে সেভ হয়েছে।', 'The picture could not be made on this device.': 'এই ডিভাইসে ছবি বানানো যায়নি।',
  'Weak GPS signal. Go near open sky, or tap Drive on screen.': 'GPS দুর্বল। খোলা জায়গায় যান, বা স্ক্রিনে চালান চাপুন।', 'Finding your GPS position…': 'আপনার GPS খুঁজছি…',
  'Your start and destination are the same place. Choose another destination.': 'শুরু আর শেষ একই জায়গা। অন্য জায়গা বাছুন।',
  'No road route found, so the line to your destination is straight.': 'রাস্তার পথ পাওয়া যায়নি, তাই সোজা দাগ দেখানো হচ্ছে।',
  'This trip could not be saved. Check that your browser allows storage and is not in private mode.': 'যাত্রাটি সেভ করা যায়নি। ব্রাউজারের প্রাইভেট মোড বন্ধ আছে কি না দেখুন।',
  'The map could not load. Check your internet connection. Ride tracking still works.': 'ম্যাপ আসেনি। ইন্টারনেট দেখুন। যাত্রার হিসাব চলবে।',
  'Location is blocked. Allow location for this site in your browser settings, or choose your start point yourself.': 'লোকেশন বন্ধ আছে। ব্রাউজারের সেটিংসে চালু করুন, বা নিজে শুরুর জায়গা বাছুন।',
  'Your phone could not find its position. Turn on location and move near open sky, or choose your start point yourself.': 'ফোন লোকেশন পায়নি। লোকেশন চালু করে খোলা জায়গায় যান, বা নিজে শুরুর জায়গা বাছুন।',
}

function saved(): Lang {
  try {
    const s = localStorage.getItem(KEY)
    if (s === 'en' || s === 'bn') return s
  } catch {
    // storage blocked
  }
  return globalThis.navigator?.language?.startsWith('bn') ? 'bn' : 'en'
}

export let lang: Lang = saved()
export function setLang(l: Lang) {
  lang = l
  document.documentElement.lang = l
  try {
    localStorage.setItem(KEY, l)
  } catch {
    // only lasts until the page closes
  }
}

export const bnDigits = (s: string | number) => String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
export const num = (s: string | number) => (lang === 'bn' ? bnDigits(s) : String(s))

/** A saved place name, in the language now in use. */
export function placeText(name: string): string {
  const near = /^Near (.+)$/.exec(name)?.[1] ?? /^(.+)-এর কাছে$/.exec(name)?.[1]
  return near ? tr('Near {p}', { p: near }) : tr(name)
}

export function tr(text: string, values: Record<string, string | number> = {}): string {
  const line = lang === 'bn' ? (BN[text] ?? text) : text
  return line.replace(/\{(\w+)\}/g, (_, k) => num(values[k]))
}
