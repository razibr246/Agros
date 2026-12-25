// Shared words of Krishi Dokan's two sides, and the engine's refusals put into Bangla.
export const UNIT = { kg: ['কেজি', 'kg'], g: ['গ্রাম', 'g'], litre: ['লিটার', 'litre'], ml: ['মিলি', 'ml'], packet: ['প্যাকেট', 'packet'], piece: ['টি', 'piece'], bag: ['বস্তা', 'bag'], hour: ['ঘণ্টা', 'hour'], day: ['দিন', 'day'], bigha: ['বিঘা', 'bigha'], dozen: ['ডজন', 'dozen'] };
const SAY = [
  [/^not enough in stock/, 'দোকানে এত মজুত নেই। পরিমাণ কমান।'], [/cart is empty/, 'ঝুড়ি খালি।'], [/no longer on sale/, 'একটা পণ্য আর বিক্রি হচ্ছে না। ঝুড়ি থেকে বাদ দিন।'],
  [/government price/, 'এই সারের দাম সরকারি দামের বেশি, তাই কেনা যাবে না।'], [/cash memo/, 'সারের ক্যাশ মেমোর জন্য ঠিকানা আর মোবাইল নম্বর দিন।'],
  [/pick the day/, 'যন্ত্রের কাজের দিন বাছুন।'], [/day has passed/, 'ওই দিন পেরিয়ে গেছে। অন্য দিন বাছুন।'], [/already booked/, 'ওই দিন যন্ত্রটা আগেই বুক হয়ে গেছে।'],
  [/whole number/, 'পরিমাণ পূর্ণ সংখ্যায় দিন।'], [/packed already/, 'প্যাক হয়ে গেছে। বিক্রেতার সাথে কথা বলুন।'], [/packed order cannot/, 'প্যাক করা অর্ডার আর ফেরানো যায় না।'], [/say why/, 'কেন পারছেন না, লিখুন।'],
  [/too many wrong codes/, 'অনেকবার ভুল কোড দেওয়া হয়েছে। অফিস না দেখা পর্যন্ত অর্ডারটা বন্ধ।'], [/code is not right/, 'কোডটা মেলেনি। কৃষকের কাছে আবার শুনে নিন।'],
];
export const sayError = (message, lang) => (lang === 'bn' ? SAY.find(([re]) => re.test(message))?.[1] : null) ?? message;
