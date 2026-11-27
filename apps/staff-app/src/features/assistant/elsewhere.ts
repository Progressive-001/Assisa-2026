// Words that are not an answer to her question, though they may hold a number or a day: someone in
// the branch directing people ("Please go to counter three", "Next customer, window two", "Come this
// way"). Heard while she asks the amount, "three" is not ₦3. Such words are never taken as a value:
// she asks again, kindly (agent.ts, respondNaturally). The customer can always type.

const NUMBER = String.raw`(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`
const PLACE = String.raw`(counter|desk|window|cubicle|booth|room|floor|queue|line|table|gate|bay|point|till|teller|cashier|station)`

const DIRECTIONS = [
  // "(at) counter three", "window number two", "desk 4"
  new RegExp(String.raw`\b(at\s+|to\s+)?(the\s+)?${PLACE}\s+(number\s+|no\.?\s*)?${NUMBER}\b`, 'gi'),
  // "go to …", "proceed to …", "come this way", "next customer", "next please", "please wait"
  /\b(please\s+)?(go|proceed|move|head|walk)\s+(to|over to)\b/gi,
  /\bcome this way\b|\bnext (customer|person|one|please)\b|\bplease (wait|hold on|have a seat|sit down)\b|\bwho is next\b/gi,
]

/** Does this sound like someone directing people in the branch, rather than an answer? */
export function directsElsewhere(text: string): boolean {
  return DIRECTIONS.some((re) => {
    re.lastIndex = 0
    return re.test(text)
  })
}

/** The words with every direction taken out ("I paid ₦5,000 at counter three" → "I paid ₦5,000"):
 *  what is left may still answer her question. */
export function withoutDirections(text: string): string {
  let out = text
  for (const re of DIRECTIONS) out = out.replace(re, ' ')
  return out.replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,.]+|[\s,]+$/g, '').trim()
}
