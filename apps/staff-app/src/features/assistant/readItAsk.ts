// Her rules for "Read it to me", said or typed: a customer asking to hear their details read out
// ("read it", "read it to me", "please read it out for me", "read am for me", "I can't read"), and,
// while she is reading, asking her to stop. Only the whole of what was said counts: "I read it on
// the receipt" or a reference read out ("Please read it out to me" is her own question for it) is
// an answer, never a request.

const clean = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\d' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Words around a request that change nothing ("please", "abeg", "Assisa", "can you"). */
const POLITE = String.raw`(?:please|pls|kindly|abeg|biko|assisa|madam|ma|sir|now|okay|ok|sorry|can you|could you|would you|will you|you fit|make you|help me)`
const AROUND = String.raw`(?:${POLITE} )*`
const AFTER = String.raw`(?: ${POLITE})*`

/** "read it (out) (to me)", "read them for me", "read my details", "read am for me". */
const READ = String.raw`read(?: it| them| that| this| am| em| 'em| everything| all| it all| my details| the details| what you wrote| wetin you write)?(?: out| aloud| out loud| again| back| one more time)*(?: (?:to|for|give) me)?(?: make i hear)?`
/** "I can't read", "I no fit read", "I no sabi read", "I don't know how to read". */
const CANT_READ = String.raw`i (?:can't|cannot|can not|couldn't|no fit|no sabi|no know how to|don't know how to|do not know how to) read(?: it| am| well| english)?`
/** "I want to hear it", "make I hear am". */
const HEAR = String.raw`(?:i (?:want to|wan|would like to|'d like to) hear (?:it|them|am|my details)|make i hear (?:it|am)|let me hear (?:it|them))`

const ASK = new RegExp(String.raw`^${AROUND}(?:${READ}|${CANT_READ}|${HEAR})${AFTER}$`)

/** The customer asked to hear their details read out. */
export const asksToHear = (text: string) => ASK.test(clean(text))

const STOP = new RegExp(String.raw`^${AROUND}(?:stop(?: it| am| reading| there| now)?|that's enough|that is enough|enough|e don do|i don hear|i've heard|i have heard|okay thank you|thank you|thanks|ok|okay)${AFTER}$`)

/** While she reads (or just after she was cut off), the customer asked her to stop. */
export const asksToStop = (text: string) => STOP.test(clean(text))
