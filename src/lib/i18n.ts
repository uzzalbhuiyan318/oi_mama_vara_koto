/* English text is the key, so the code stays readable. A missing Bangla line falls back to English. */

export type Lang = 'en' | 'bn'
const KEY = 'vara-koto-lang'

export const BN: Record<string, string> = {
  'Rickshaw': 'রিকশা', 'Bangla Tesla': 'বাংলা টেসলা', 'Vehicle': 'বাহন',
  'My trips': 'আমার যাত্রা', 'Start point': 'কোথা থেকে', 'Destination': 'কোথায় যাবেন', 'Change': 'বদলান',
  'Live location': 'লাইভ লোকেশন', 'Your live location': 'আপনার লাইভ লোকেশন', 'Accurate to about {d}': 'প্রায় {d} এদিক-ওদিক হতে পারে',
  'Finding your location…': 'আপনাকে খুঁজছি…', 'Use my live location': 'আমার লাইভ লোকেশন নিন', 'Choose another start point': 'অন্য জায়গা থেকে শুরু',
  'Name or Google Maps link': 'নাম বা গুগল ম্যাপ লিংক', 'Searching…': 'খুঁজছি…', 'Search is not responding.': 'খোঁজার সার্ভার সাড়া দিচ্ছে না।', 'Search again': 'আবার খুঁজুন',
  'or tap the map.': 'বা ম্যাপে চাপুন।', 'Not in the list. You can start anyway, or': 'তালিকায় নেই। তবু যাত্রা শুরু করতে পারেন, অথবা', 'find it in Google Maps': 'গুগল ম্যাপে খুঁজুন', ', then paste its Share link here.': ', তারপর শেয়ার লিংকটা এখানে পেস্ট করুন।',
  '“{q}” is not on the map. Going to the closest match: {p}.': '“{q}” ম্যাপে নেই। কাছাকাছি নামের জায়গায় যাচ্ছি: {p}।', '“{q}” is not on the map, so there is no route line. Your vara is counted by the km you travel.': '“{q}” ম্যাপে নেই, তাই রাস্তার দাগ দেখানো যাচ্ছে না। যত কিমি যাবেন, সেই হিসাবে ভাড়া দেখাব।',
  'Your start point was not found. Tap it on the map, or use your live location.': 'শুরুর জায়গা পাওয়া যায়নি। ম্যাপে চাপুন, বা লাইভ লোকেশন নিন।',
  'Add it to the average vara for other riders': 'অন্য যাত্রীদের গড় ভাড়ার হিসাবে যোগ করুন', 'Only the area, distance, vehicle and month are sent, never your name or exact place.': 'শুধু এলাকা, দূরত্ব, বাহন আর মাস যাবে। নাম বা সঠিক ঠিকানা যাবে না।',
  'Average vara': 'গড় ভাড়া', 'Your vara': 'আপনার ভাড়া', 'optional': 'না দিলেও চলবে', 'Getting ready…': 'তৈরি হচ্ছে…', 'Start journey': 'যাত্রা শুরু', 'Try a demo ride': 'ডেমো দেখুন',
  'Pinned place': 'ম্যাপে বাছাই করা জায়গা', 'Near {p}': '{p}-এর কাছে',
  'Turn left': 'বাঁয়ে', 'Turn right': 'ডানে', 'Brake or reverse': 'ব্রেক বা পেছনে', 'Go forward': 'সামনে', 'Drive': 'চালান',
  'Ring the bell': 'বেল বাজান', 'Sound the horn': 'হর্ন বাজান',
  'To {p}': '{p} যাচ্ছি', 'On the way': 'পথে আছি', 'On screen': 'স্ক্রিনে', 'Live GPS': 'লাইভ GPS', 'Journey': 'যাত্রা',
  'Travelled': 'অতিক্রান্ত', 'Time': 'সময়', 'Speed': 'গতি', 'Meter': 'মিটার', 'km/h': 'কিমি/ঘণ্টা',
  'From {p}': 'শুরু: {p}', 'route is about {d}': 'রাস্তা প্রায় {d}', 'average vara {t}': 'গড় ভাড়া {t}', 'your vara {t}': 'আপনার ভাড়া {t}',
  'Auto drive on': 'অটো চলছে', 'Auto drive': 'অটো চালান', 'Drive on screen': 'স্ক্রিনে চালান', 'End journey': 'যাত্রা শেষ',
  'Hold ▲ to go, ◀ ▶ to steer, ▼ to brake or reverse. Arrow keys work too.': '▲ চেপে ধরলে চলবে, ◀ ▶ ঘোরাবে, ▼ ব্রেক বা পেছনে। কিবোর্ডের তীর চিহ্নেও চলে।',
  'The vehicle moves when you move. Keep this screen open.': 'আপনি চললে বাহনও চলবে। স্ক্রিন খোলা রাখুন।',
  'You have arrived': 'পৌঁছে গেছেন', 'Journey ended': 'যাত্রা শেষ', '{d} in {t}': '{t} সময়ে {d}',
  'How much vara did you pay?': 'কত টাকা ভাড়া দিলেন?', 'Save vara': 'ভাড়া সেভ করুন', 'Keep riding': 'যাত্রা চালিয়ে যান', 'Delete journey': 'মুছে দিন',
  'Delete this journey without saving it?': 'সেভ না করে এই যাত্রা মুছে দেবেন?', 'Delete this trip?': 'এই যাত্রা মুছে দেবেন?',
  'Start': 'শুরু', 'End': 'শেষ', 'Distance': 'দূরত্ব', 'Per km': 'প্রতি কিমি', 'New journey': 'নতুন যাত্রা', 'Delete trip': 'মুছে দিন',
  '{n} trips': '{n}টি যাত্রা', '1 trip': '১টি যাত্রা', '{t} paid': 'মোট ভাড়া {t}', '(on-screen rides not counted)': '(স্ক্রিনে চালানো যাত্রা ধরা হয়নি)',
  'No trips yet. Finish a journey and it will appear here.': 'এখনো কোনো যাত্রা নেই। একটা যাত্রা শেষ করলে এখানে দেখাবে।',
  'End point': 'শেষ জায়গা', 'Map': 'ম্যাপ', 'Map view': 'ম্যাপের ধরন', 'Street': 'রাস্তা', '3D map': 'থ্রিডি ম্যাপ', 'From above': 'ওপর থেকে',
  'Vara koto?': 'ভাড়া কত?', 'Calculating the vara…': 'ভাড়া হিসাব করছি…', '{d} by road': 'রাস্তা ধরে {d}', 'about {d}': 'প্রায় {d}',
  'Government e-rickshaw rate for Dhaka': 'ঢাকায় ই-রিকশার সরকারি ভাড়া', 'Announced 23 December 2026': '২৩ ডিসেম্বর ২০২৬-এ ঘোষিত',
  'Pedal rickshaws have no fixed rate. Use this to compare.': 'পায়ে চালানো রিকশার নির্ধারিত ভাড়া নেই। তুলনার জন্য দেখুন।',
  'You paid {t} for similar trips': 'এমন যাত্রায় আপনি দিয়েছেন {t}', 'Show to mama': 'মামাকে দেখান', 'Say it aloud': 'শব্দ করে শোনান', 'Close': 'বন্ধ করুন',
  'Same as the government rate': 'সরকারি ভাড়ার সমান', '{t} more than the government rate': 'সরকারি ভাড়ার চেয়ে {t} বেশি', '{t} less than the government rate': 'সরকারি ভাড়ার চেয়ে {t} কম',
  'People paid {t} between these areas': 'এই দুই এলাকার মধ্যে যাত্রীরা দিয়েছেন {t}', 'People paid {t} for this distance': 'এই দূরত্বে যাত্রীরা দিয়েছেন {t}', '{n} trips shared': '{n}টি যাত্রার হিসাব',
  'No shared varas here yet. Share yours after the ride.': 'এখানে এখনো কেউ ভাড়া জানাননি। যাত্রা শেষে আপনারটা জানান।',
  'Help the next rider': 'পরের যাত্রীকে সাহায্য করুন', 'Tell others you paid {t}. Only the area, distance, vehicle and month are sent, never your name or exact place.': 'আপনি {t} দিয়েছেন, সেটা অন্যদের জানান। শুধু এলাকা, দূরত্ব, বাহন আর মাস যাবে। নাম বা সঠিক ঠিকানা যাবে না।',
  'You found a lane that is not on the map!': 'আপনি এমন একটা গলি পেয়েছেন, যা ম্যাপে নেই!',
  'It is {d} long and is drawn as a green dashed line. Add it so other riders can use it. Only this lane is sent, not where you started or ended.': 'গলিটা {d} লম্বা, ম্যাপে সবুজ কাটা দাগে দেখানো আছে। যোগ করলে অন্যরাও ব্যবহার করতে পারবেন। শুধু এই গলিটাই যাবে, আপনার শুরু বা শেষের জায়গা যাবে না।',
  'Add to the map': 'ম্যাপে যোগ করুন', 'Thank you! Everyone will see this lane once {n} riders agree.': 'ধন্যবাদ! {n} জন যাত্রীর সঙ্গে মিললে সবাই এই গলি দেখতে পাবেন।',
  'Shortcut found by riders: {d} shorter': 'যাত্রীদের পাওয়া শর্টকাট: {d} কম',
  'rickshaw': 'রিকশা', 'Day': 'দিন', 'Night': 'রাত', 'Cloudy': 'মেঘলা', 'Rain': 'বৃষ্টি', '{n} min': '{n} মিনিট', 'usually {t}': 'সাধারণত {t}',
  'Home': 'বাসা', 'Work': 'অফিস', 'Clear': 'মুছুন', 'Save as Home': 'বাসা হিসেবে রাখুন', 'Save as Work': 'অফিস হিসেবে রাখুন', 'Saved as Home': 'বাসা রাখা হয়েছে', 'Saved as Work': 'অফিস রাখা হয়েছে',
  'Remove your saved and recent places from this phone?': 'এই ফোন থেকে রাখা ও সাম্প্রতিক জায়গাগুলো মুছে দেবেন?',
  'Install as an app': 'অ্যাপ হিসেবে ইনস্টল করুন', 'To keep this as an app: tap Share, then Add to Home Screen.': 'অ্যাপ হিসেবে রাখতে: Share চাপুন, তারপর Add to Home Screen।',
  '{d} left, about {t}': 'বাকি {d}, প্রায় {t}', 'Emergency 999': 'জরুরি ৯৯৯', 'Call 999, emergency': 'জরুরি নম্বর ৯৯৯-এ কল করুন',
  'Waiting for your GPS position. Try again in a moment.': 'আপনার GPS অবস্থান এখনো পাইনি। একটু পরে আবার চাপুন।',
  'I am in a {v}, going to {p}.': 'আমি {v}য় আছি, {p} যাচ্ছি।', 'I am on the way in a {v}.': 'আমি {v}য় পথে আছি।', 'Follow my live location:': 'আমার লাইভ লোকেশন দেখুন:', 'Follow my on-screen journey live:': 'স্ক্রিনে আমার যাত্রা লাইভ দেখুন:',
  'Split with friends': 'বন্ধুদের সঙ্গে ভাগ', '{t} each': 'জনপ্রতি {t}', 'for {n} people': '({n} জন)', 'Month': 'মাস', 'Trips': 'যাত্রা', 'Vara': 'ভাড়া',
  'Vara range': 'ভাড়া কত হতে পারে', 'Vara range for this ride': 'এই যাত্রার ভাড়া হতে পারে', 'Choose your start point and destination to see the vara range.': 'কোথা থেকে কোথায় যাবেন দিন, ভাড়া কত হতে পারে দেখাব।',
  'From the Dhaka government e-rickshaw rate.': 'ঢাকার ই-রিকশার সরকারি ভাড়া থেকে।', 'An estimate from the Dhaka government rate. Vara here may be different.': 'ঢাকার সরকারি ভাড়া থেকে অনুমান। এখানে ভাড়া আলাদা হতে পারে।',
  'Share your journey': 'আপনার যাত্রা শেয়ার করুন', 'Share picture': 'ছবি শেয়ার করুন', 'Oi mama, vara koto?': 'ওই মামা, ভাড়া কত?', 'Show where I started and ended': 'কোথা থেকে কোথায় গিয়েছি, তা দেখান',
  'Choose {a} in the menu.': 'মেনু থেকে {a} বাছুন।', 'The picture was saved to your downloads. Open {a} and post it.': 'ছবিটি ডাউনলোডে সেভ হয়েছে। {a} খুলে পোস্ট করুন।',
  'estimate': 'আনুমানিক', 'Government vara {t}.': 'সরকারি ভাড়া {t}।', 'Estimate from the Dhaka government vara {t}.': 'ঢাকার সরকারি ভাড়া থেকে অনুমান {t}।',
  'Earlier riders usually paid {t} ({n} trips).': 'আগের যাত্রীরা সাধারণত {t} দিয়েছেন ({n}টি যাত্রা)।', 'No earlier riders have shared their vara here yet.': 'এখানে আগের কোনো যাত্রী এখনো ভাড়া জানাননি।',
  'If you settle on a different vara, type it here.': 'অন্য ভাড়া ঠিক হলে এখানে লিখুন।', 'Tap your place to choose it:': 'আপনার জায়গায় চাপ দিয়ে বাছুন:',
  'Sharing live': 'লাইভ শেয়ার চলছে', 'Stop sharing': 'শেয়ার বন্ধ করুন', 'Share your live location': 'আপনার লাইভ লোকেশন শেয়ার করুন', 'Share this journey live': 'এই যাত্রা লাইভ শেয়ার করুন',
  'Anyone with the link can see where you are until the journey ends. Send it only to people you trust.': 'যাত্রা শেষ হওয়া পর্যন্ত লিংক পাওয়া যে কেউ আপনার অবস্থান দেখতে পারবেন। শুধু বিশ্বস্ত মানুষকে পাঠান।',
  'Anyone with the link can follow this on-screen journey until it ends.': 'যাত্রা শেষ হওয়া পর্যন্ত লিংক পাওয়া যে কেউ স্ক্রিনের এই যাত্রা দেখতে পারবেন।',
  'People with the link can follow this journey until it ends.': 'লিংক পাওয়া মানুষেরা যাত্রা শেষ হওয়া পর্যন্ত দেখতে পারবেন।', 'Your position is not going out. Check your internet.': 'আপনার অবস্থান পাঠানো যাচ্ছে না। ইন্টারনেট সংযোগ দেখুন।',
  'More': 'আরও', 'Copy link': 'লিংক কপি', 'The link was copied.': 'লিংক কপি হয়েছে।', 'The link was copied. Open {a} and paste it.': 'লিংক কপি হয়েছে। {a} খুলে পেস্ট করুন।',
  'Live journey': 'লাইভ যাত্রা', 'Going to {p}': '{p} যাচ্ছেন', 'Finding the journey…': 'যাত্রা খুঁজছি…', 'This link does not work': 'এই লিংক কাজ করছে না', 'Ask the rider to send the link again.': 'যাত্রীকে আবার লিংক পাঠাতে বলুন।',
  'This journey is driven on screen. It is not a real location.': 'এই যাত্রা স্ক্রিনে চালানো হচ্ছে। এটি আসল লোকেশন নয়।', 'No connection. Trying again…': 'সংযোগ নেই। আবার চেষ্টা করছি…', 'Updated {n} seconds ago': '{n} সেকেন্ড আগের অবস্থান',
  'No new position for {n} minutes. The rider may have locked the phone, opened another app or lost internet.': '{n} মিনিট ধরে নতুন অবস্থান আসেনি। যাত্রীর ফোন লক, অন্য অ্যাপ খোলা বা ইন্টারনেট বন্ধ থাকতে পারে।',
  'Open in Google Maps': 'গুগল ম্যাপে খুলুন', 'The rider ended this journey or stopped sharing. Their location is no longer shown.': 'যাত্রা শেষ হয়েছে, অথবা যাত্রী শেয়ার বন্ধ করেছেন। লোকেশন আর দেখানো হচ্ছে না।',
  'Check the vara for your own ride': 'নিজের যাত্রার ভাড়া দেখুন',
  'Tell others': 'অন্যদের জানান', 'Sending…': 'পাঠাচ্ছি…', 'Thank you! Your vara will help other riders.': 'ধন্যবাদ! আপনার ভাড়া অন্য যাত্রীদের কাজে লাগবে।', 'It was not sent. Check your internet and try again.': 'পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।',
  'Share': 'শেয়ার করুন', 'Making the picture…': 'ছবি বানাচ্ছি…', 'The picture was saved to your downloads.': 'ছবিটি ডাউনলোডে সেভ হয়েছে।', 'The picture could not be made on this device.': 'এই ডিভাইসে ছবি বানানো যায়নি।',
  'Weak GPS signal. Move to an open area, or tap Drive on screen.': 'GPS সিগন্যাল দুর্বল। খোলা জায়গায় যান, বা ‘স্ক্রিনে চালান’ চাপুন।', 'Finding your GPS position…': 'আপনার GPS খুঁজছি…',
  'Your start and destination are the same place. Choose another destination.': 'শুরু আর শেষ একই জায়গা। অন্য জায়গা বাছুন।',
  'No road route found, so the line to your destination is straight.': 'রাস্তার পথ পাওয়া যায়নি, তাই সোজা দাগ দেখানো হচ্ছে।',
  'This trip could not be saved. Check that your browser allows storage and is not in private mode.': 'যাত্রাটি সেভ করা যায়নি। ব্রাউজারে স্টোরেজ চালু আর প্রাইভেট মোড বন্ধ আছে কি না দেখুন।',
  'The map could not load. Check your internet connection. Ride tracking still works.': 'ম্যাপ লোড হয়নি। ইন্টারনেট সংযোগ দেখুন। যাত্রার হিসাব চলবে।',
  'Location access is blocked. Allow location for this site in your browser settings, or choose your start point yourself.': 'লোকেশন বন্ধ আছে। ব্রাউজারের সেটিংসে চালু করুন, বা নিজে শুরুর জায়গা বাছুন।',
  'Your phone could not find your location. Turn on location and move to an open area, or choose your start point yourself.': 'আপনার ফোন লোকেশন খুঁজে পায়নি। লোকেশন চালু করে খোলা জায়গায় যান, বা নিজে শুরুর জায়গা বাছুন।',
  'How it works': 'কীভাবে ব্যবহার করবেন',
  'Report a problem': 'সমস্যা জানান',
  'Privacy': 'গোপনীয়তা',
  'Help': 'সাহায্য',
  'Skip': 'বাদ দিন',
  'Back': 'পেছনে',
  'Next': 'পরেরটা',
  'Got it': 'বুঝেছি',
  'Send': 'পাঠান',
  'Welcome!': 'স্বাগতম!',
  'Know the vara before you get in, and watch your ride on a 3D street. This guide takes half a minute.': 'ওঠার আগেই ভাড়া জানুন, আর থ্রিডি রাস্তায় নিজের যাত্রা দেখুন। এই গাইড দেখতে আধা মিনিট লাগবে।',
  '1. Choose your ride': '১. বাহন বাছুন',
  'Tap Rickshaw or Bangla Tesla.': 'রিকশা বা বাংলা টেসলায় চাপুন।',
  '2. Where are you?': '২. আপনি কোথায়?',
  'Tap “Use my live location”. When your phone asks for permission, tap Allow. You can also choose another start point.': '“আমার লাইভ লোকেশন নিন” চাপুন। ফোন অনুমতি চাইলে Allow চাপুন। চাইলে অন্য জায়গা থেকেও শুরু করতে পারেন।',
  '3. Where are you going?': '৩. কোথায় যাবেন?',
  'Type the name of the place, tap it on the map, or paste a Google Maps link.': 'জায়গার নাম লিখুন, ম্যাপে চাপুন, বা গুগল ম্যাপের লিংক পেস্ট করুন।',
  '4. See the vara and start': '৪. ভাড়া দেখে শুরু করুন',
  'The usual vara shows here before you ride. Agree with mama, then tap “Start journey”.': 'ওঠার আগেই এখানে ভাড়ার ধারণা পাবেন। মামার সঙ্গে ভাড়া ঠিক করে “যাত্রা শুরু” চাপুন।',
  '5. During the ride': '৫. যাত্রার সময়',
  'Keep this screen open so that GPS works. “Share” lets family follow you, and “Emergency 999” calls for help. At the end, type the vara you paid.': 'GPS চালু রাখতে এই স্ক্রিন খোলা রাখুন। “শেয়ার করুন” চাপলে পরিবার আপনাকে ম্যাপে দেখতে পাবে, আর “জরুরি ৯৯৯” চাপলে সাহায্যের জন্য কল যাবে। শেষে কত ভাড়া দিলেন লিখুন।',
  'What went wrong?': 'কী সমস্যা হয়েছে?',
  'Place not found': 'জায়গা পাওয়া যায়নি',
  'Wrong vara': 'ভাড়া ভুল',
  'Map or road is wrong': 'ম্যাপ বা রাস্তা ভুল',
  'GPS or location': 'GPS বা লোকেশন',
  'App is slow or stuck': 'অ্যাপ ধীর বা আটকে গেছে',
  'Something else': 'অন্য কিছু',
  'Tell us what happened': 'কী হয়েছে লিখুন',
  'For example: I typed “Mirpur 11 bazar” and it was not found.': 'যেমন: “মিরপুর ১১ বাজার” লিখেছি, কিন্তু পাওয়া যায়নি।',
  'We also get the app version, your phone or browser type and your language. Your location and trips are not sent. Please do not write phone numbers or other private details.': 'সঙ্গে অ্যাপের ভার্সন, ফোন বা ব্রাউজারের ধরন আর ভাষা যাবে। আপনার লোকেশন বা যাত্রা যাবে না। ফোন নম্বর বা ব্যক্তিগত তথ্য লিখবেন না।',
  'Too many reports at the moment. Please try again later.': 'এখন অনেক রিপোর্ট আসছে। একটু পরে আবার চেষ্টা করুন।',
  'Thank you!': 'ধন্যবাদ!',
  'Your report was sent. It helps us make the app better for every rider.': 'আপনার রিপোর্ট পৌঁছেছে। এতে সব যাত্রীর জন্য অ্যাপটা আরও ভালো হবে।',
  'No account, no ads and no tracking. Your trips stay on your phone unless you share them.': 'অ্যাকাউন্ট, বিজ্ঞাপন বা নজরদারি নেই। আপনি শেয়ার না করলে আপনার যাত্রা আপনার ফোনেই থাকে।',
  'Kept only on your phone': 'যা শুধু আপনার ফোনে থাকে',
  'Your trips: the way you went, the time and the vara.': 'আপনার যাত্রা: কোন পথে গেছেন, সময় আর ভাড়া।',
  'Your Home, Work and recent places, and your choices such as language.': 'আপনার বাসা, অফিস, সাম্প্রতিক জায়গা, আর ভাষার মতো পছন্দ।',
  'Your location': 'আপনার লোকেশন',
  'The app uses GPS only after you allow it. It finds your start point and follows your ride while this screen is open. You can take the permission back in your browser settings.': 'আপনি অনুমতি দিলেই কেবল অ্যাপ GPS ব্যবহার করে। এটি শুরুর জায়গা খুঁজে নেয় আর স্ক্রিন খোলা থাকলে আপনার যাত্রা অনুসরণ করে। ব্রাউজারের সেটিংস থেকে অনুমতি ফিরিয়ে নিতে পারবেন।',
  'What the map services see': 'ম্যাপের সার্ভিসগুলো যা দেখে',
  'Place search (Photon and OpenStreetMap Nominatim): the words you type and roughly where you are, and the exact point when the app looks up the name of a place.': 'জায়গা খোঁজা (Photon ও OpenStreetMap Nominatim): আপনি যা লেখেন আর মোটামুটি কোথায় আছেন। কোনো জায়গার নাম বের করার সময় ঠিক সেই বিন্দুটিও যায়।',
  'Route (FOSSGIS and OSRM): your start point and destination.': 'রাস্তা (FOSSGIS ও OSRM): আপনার শুরু আর গন্তব্য।',
  'Map (OpenFreeMap): the part of the map you look at.': 'ম্যাপ (OpenFreeMap): ম্যাপের যে অংশ দেখছেন।',
  'Google: only if you open Google Maps from the app. If you paste a short Google Maps link, our server opens it to read the place.': 'গুগল: শুধু আপনি অ্যাপ থেকে গুগল ম্যাপ খুললে। গুগল ম্যাপের ছোট লিংক পেস্ট করলে জায়গাটা জানতে আমাদের সার্ভার লিংকটি খোলে।',
  'Like every website, these services and Netlify, which hosts this app, can see your internet (IP) address. They follow their own privacy rules.': 'সব ওয়েবসাইটের মতোই এই সার্ভিসগুলো আর Netlify (যেখানে অ্যাপটি রাখা আছে) আপনার ইন্টারনেট (IP) ঠিকানা দেখতে পায়। তারা নিজেদের গোপনীয়তার নিয়ম মেনে চলে।',
  'What you can share': 'আপনি যা শেয়ার করতে পারেন',
  ': the vehicle, distance, vara, month and the two areas of about 1 km. No name and no exact place. You can turn it off with the tick box before you save.': ': বাহন, দূরত্ব, ভাড়া, মাস আর প্রায় ১ কিমি আকারের দুটি এলাকা। নাম বা সঠিক ঠিকানা যায় না। সেভ করার আগে টিক তুলে দিয়ে এটা বন্ধ করতে পারবেন।',
  'A new lane': 'নতুন গলি',
  ': only the path of that lane, and only if you tap “Add to the map”.': ': শুধু ওই গলির পথ, তাও আপনি “ম্যাপে যোগ করুন” চাপলে।',
  ': starts only when you tap Share and pick an app. Anyone with the link can see where you are and where you are going. It ends when you stop sharing or end the journey, or two hours after the last update.': ': আপনি শেয়ার চেপে কোনো অ্যাপ বাছলেই কেবল শুরু হয়। যার কাছে লিংক আছে, সে-ই দেখতে পাবে আপনি কোথায় আছেন আর কোথায় যাচ্ছেন। শেয়ার বন্ধ করলে, যাত্রা শেষ করলে, বা শেষ আপডেটের দুই ঘণ্টা পর এটি বন্ধ হয়।',
  'A trip on social media': 'সোশ্যাল মিডিয়ায় যাত্রা',
  ': the link holds the vara and distance, and the place names if you choose to show them.': ': লিংকে ভাড়া আর দূরত্ব থাকে। আপনি চাইলে জায়গার নামও থাকে।',
  'A problem report': 'সমস্যার রিপোর্ট',
  ': what you write, the app version, your phone or browser type and your language. Reports older than about six months are erased.': ': আপনি যা লেখেন, অ্যাপের ভার্সন, ফোন বা ব্রাউজারের ধরন আর ভাষা। প্রায় ছয় মাসের পুরোনো রিপোর্ট মুছে ফেলা হয়।',
  'Shared varas, lanes and reports carry no name. Each gets a secret code made from your internet address, only so that one person cannot send many fake ones. The key to these codes changes every month and the old one is erased. So we cannot tell which ones are yours, and cannot remove just yours later.': 'শেয়ার করা ভাড়া, গলি আর রিপোর্টে কোনো নাম থাকে না। একজন যেন অনেক ভুয়া তথ্য পাঠাতে না পারে, শুধু সেজন্য আপনার ইন্টারনেট ঠিকানা থেকে একটা গোপন কোড বানানো হয়। এই কোডের চাবি প্রতি মাসে বদলায়, আর পুরোনো চাবি মুছে ফেলা হয়। তাই কোনটা আপনার তা আমরা জানি না, আর পরে শুধু আপনারটা মুছতেও পারব না।',
  'Erase your data': 'আপনার তথ্য মুছুন',
  'This removes your trips, saved places and choices from this phone. It cannot be undone.': 'এতে এই ফোন থেকে আপনার যাত্রা, সেভ করা জায়গা আর পছন্দগুলো মুছে যাবে। পরে আর ফেরানো যাবে না।',
  'Erase all your trips and saved places from this phone?': 'এই ফোন থেকে আপনার সব যাত্রা আর সেভ করা জায়গা মুছে দেবেন?',
  'Erase everything on this phone': 'এই ফোনের সব মুছে দিন',
  'Questions about privacy?': 'গোপনীয়তা নিয়ে প্রশ্ন আছে?',
  'Write to us': 'আমাদের লিখুন',
  'Last changed: 29 December 2026': 'শেষ পরিবর্তন: ২৯ ডিসেম্বর ২০২৬',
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
  return line.replace(/\{(\w+)\}/g, (_, k) => (/[a-z]/i.test(String(values[k])) ? String(values[k]) : num(values[k]))) // “Sector 10” stays as it is
}
