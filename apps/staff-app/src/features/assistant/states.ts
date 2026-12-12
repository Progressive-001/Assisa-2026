// Nigeria's states, spelled as the states spell themselves. Listening often writes one as it sounds
// ("Oshun State", "Ocean State" for Osun): the bank's form must have the right spelling.
// Read by the server too (the words listening is told to expect), so this file imports nothing.

export const STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo',
  'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger',
  'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
] as const
type State = (typeof STATES)[number]

/** What a state is written as when it is misheard, where its sound alone doesn't give it away. */
const HEARD_AS: Partial<Record<State, readonly string[]>> = {
  'Akwa Ibom': ['aqua ibom', 'akwa ibum', 'aqua ibum', 'akwa ibm', 'aqua ibm'],
  Bayelsa: ['bielsa', 'balyesa'],
  Benue: ['benway', 'binue', 'benuwe', 'benwe'],
  Borno: ['bornu', 'bono'],
  'Cross River': ['cross rivers'],
  Ebonyi: ['ebony', 'eboni', 'eboyi'],
  Ekiti: ['akiti', 'ekity'],
  Enugu: ['enugwu', 'inugu'],
  Gombe: ['gombay', 'gombi'],
  Imo: ['emo'],
  Kogi: ['cogi', 'kogy'],
  Kwara: ['quara'],
  Lagos: ['legos'],
  Nasarawa: ['nasarrawa', 'nazarawa'],
  Ogun: ['ogum', 'ogoon'],
  Ondo: ['undo', 'ondor'],
  Osun: ['ocean', 'oson', 'oshon', 'oceon'],
  Oyo: ['oyoh'],
  Plateau: ['plato', 'platoe'],
  Rivers: ['river'],
  Sokoto: ['shokoto', 'socoto'],
}

/** A name by its sound: "Oshun" and "Osun", "Nassarawa" and "Nasarawa" are the same. */
const sound = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/sh/g, 's')
    .replace(/(.)\1+/g, '$1')

const BY_SOUND = new Map<string, State>()
for (const state of STATES) for (const name of [state, ...(HEARD_AS[state] ?? [])]) BY_SOUND.set(sound(name), state)

/** The state a name is, spelled right; nothing when it is not one. Kept in capitals if it was in capitals. */
function stateNamed(name: string): string | undefined {
  const state = BY_SOUND.get(sound(name))
  return state && name === name.toUpperCase() ? state.toUpperCase() : state
}

/** A box that asks for a state: "State of origin", "State", "Home state". Not "State your reason". */
export const asksForState = (label: string) =>
  /\bstate of (?:origin|residence|birth)\b|^\W*(?:(?:home|your|residential)\s+)?state\W*$|\bstate\s*\/|^\W*state\s*\(/i.test(label)

/** An answer to "Which state?" with the state spelled right: "oshun state" is "Osun State", "I'm from Ocean" is
 *  "Osun". Anything that is not a state (another country's, a town) stays as it was said. */
export function stateAnswer(text: string): string {
  const said = text
    .trim()
    .replace(/[\s.!]+$/, '')
    .replace(/^(?:(?:i'?m|i am|i come|i dey come|we are)\s+from|from|i live in|i stay in|na|it'?s|it is)\s+/i, '')
  const word = said.match(/\s+(state)$/i)?.[1]
  const state = stateNamed(word ? said.slice(0, -word.length) : said)
  return state ? `${state}${word ? (state === state.toUpperCase() ? ' STATE' : ' State') : ''}` : text
}

/** An address with "Oshun State" in it spelled "Osun State". Only a name followed by "State" is touched: a street
 *  may be named anything. */
export function statesInAddress(text: string): string {
  const right = (whole: string, name: string, gap: string, word: string) => {
    const state = stateNamed(name)
    return state ? `${state}${gap}${word}` : whole
  }
  const two = text.replace(/\b(Akwa|Aqua|Cross)\s+(\p{L}+)(\s+)(state)\b/giu, (whole, a: string, b: string, gap: string, word: string) => right(whole, `${a} ${b}`, gap, word))
  return two.replace(/(?<!\b(?:Akwa|Aqua|Cross)\s+)\b(\p{L}+)(\s+)(state)\b/giu, right)
}
