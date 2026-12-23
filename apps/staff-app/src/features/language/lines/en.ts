// Every line Assisa says to the customer, in English. Fixed lines are strings; a line with values in
// it is a small function, so each language words the whole sentence its own way.
//
// `to`: how Assisa addresses the customer inside a line, with its comma (", Emmanuel"), or empty
// when the name isn't known yet. `label`: a detail's name as said in a sentence ("phone number").

export const EN = {
  // ── Greeting ────────────────────────────────────────────────────────
  greeting: (v: { partOfDay: 'morning' | 'afternoon' | 'evening'; guest: boolean }) =>
    `Good ${v.partOfDay}. I’m Assisa, the bank’s digital assistant, and I’m here to make this easier. ${v.guest ? 'Would you like to speak or type?' : 'Would you like to speak, type, or have a staff member help?'}`,
  chooseHow: 'Sorry, would you like to talk to me, type, or have the staff member type for you?',
  chosePaper: 'That’s alright. The staff member will give you the paper form.',
  choseVoice: 'Alright, just talk to me. You can cut in any time. If you need a moment, tap the microphone beside the typing box to mute it, and tap it again when you’re ready.',
  choseText: 'Okay, type your answers, or tap one I suggest.',
  choseStaff: 'No problem. Just tell the staff member, and they’ll type it.',
  /** The customer changed the language part-way (the kiosk's menu): said once, then the open question again in it. */
  languageNow: 'Alright, let’s continue in English.',
  demoNotice: 'This is a demo, so the bank I check is a pretend one, with made-up accounts. Nothing you typed is kept.',

  // ── Safety ──────────────────────────────────────────────────────────
  safety: 'Before we begin, never share your PIN, password, OTP, BVN or NIN with me. If the bank needs to confirm who you are, the staff member will do it securely.',
  sensitive: 'Please don’t share numbers like that with me. I’ve removed it to keep you safe.',
  // A PIN, an OTP, a card's security code or a password. Said once in a conversation.
  secretNeverNeeded: 'I’ve left that out to keep you safe. I never need your PIN, OTP, password or the security code on your card, so please keep them to yourself.',
  /** In the customer's own message, where a PIN or another secret was taken out: shown in square brackets. */
  removedForSafety: 'removed for your safety',
  /** Something with nothing to do with the form (romantic, sexual, rude…): never played along with. */
  offTopic: 'I’m sorry, that isn’t related to the form we’re filling in. Let’s please focus on it.',
  offTopicStaff: 'If you need anything else, the staff member is here to help.',
  /** Thanks or an ordinary kind word from the customer, answered politely. */
  kindOfYou: 'Thank you, that’s kind of you.',
  /** A greeting from the customer, greeted back before the question is asked again. */
  goodToSeeYou: 'Good to see you too.',
  blessingBack: 'Amen, and thank you.',
  /** A phone number misheard by a digit looks like a BVN or NIN: it was removed, so ask again. */
  misheardPhone: 'Sorry, that number didn’t sound like a Nigerian mobile number, so I left it out. Could you say it again slowly, or type it?',
  unclear: 'Sorry, I didn’t catch that clearly. Could you say it again, please?',
  /** No listening service will answer just now: said aloud, once, rather than left as a notice. */
  cantHear: (v: { guest: boolean }) => `I can’t hear you just now. Please type your answer below${v.guest ? '' : ', or the staff member can help you'}.`,
  unclearOffer: (v: { guest: boolean }) =>
    `It’s a little noisy here, so I may be missing what you say. You can type your answer below${v.guest ? '' : ', or the staff member can help you'}. Or try again, speaking close to the screen.`,

  // ── Name ────────────────────────────────────────────────────────────
  askName: 'May I know your name, please?',
  /** The customer's name as a detail inside a sentence ("your name", "the name"). */
  nameLabel: 'name',
  niceToMeet: (v: { to: string }) => `Nice to meet you${v.to}.`,
  nameNotCaught: 'Sorry, I didn’t quite catch your name. Could you say it again, or spell it for me?',
  /** A name said back with its letters: "Nwaeze David, spelled N, W, A, E, Z, E". */
  nameWithLetters: (v: { name: string; letters: string }) => `${v.name}, spelled ${v.letters}`,
  nameCheck: (v: { name: string }) => `Thank you. Just to be sure I got your name right: ${v.name}. Is that correct? If not, please spell it for me, or type it.`,
  /** A name she isn't sure she heard right (an unusual name, or one heard differently twice). */
  nameSpellOrType: 'I want to make sure I have your name correctly. Please spell it for me or type it on the screen.',
  nameHeardAgain: (v: { name: string }) => `Thank you. So your name is ${v.name}. Is that right?`,
  nameSpelledRight: (v: { name: string }) => `Thank you, that matches: ${v.name}.`,
  nameButFirst: (v: { story: string }) => `Thank you, I have that: “${v.story}”. I will come back to it in a moment.`,
  nameWhenever: () => `Whenever you are ready: what name should I put on the form?`,
  nameHeardBox: (v: { name: string }) => `Thank you. I have ${v.name}. Is that right? If not, please correct it in the box below.`,
  nameTypedCorrected: (v: { name: string }) => `Thank you. I’ve corrected it to ${v.name}.`,
  spellName: 'Sorry about that. Please spell your name for me, letter by letter, or type it.',
  spellOrTypeName: 'Sorry about that. Please spell your name for me, or type it.',
  nameInBox: 'Let’s get it exactly right. I’ve put your name in the box below. Please correct it there, then tap Send.',

  // ── Identity ────────────────────────────────────────────────────────
  identityCheck: 'The staff member will quickly confirm your details on the bank’s system.',
  identityConfirming: 'The staff member is just confirming your details.',
  identityBearWithMe: 'Please bear with me a moment. The staff member is just confirming your details.',
  cantContinue: (v: { to: string }) => `I’m so sorry${v.to}, we can’t continue here today. The staff member will help you the usual way.`,
  heldDetail: (v: { label: string }) => `I have your ${v.label} from the bank’s records. I’ll ask the staff member to review it with you.`,
  heldName: 'I have a different name on the bank’s record. Since you’ve said it isn’t correct, I’ll ask the staff member to review it before we continue.',
  heldNameAgain: 'I understand. The staff member will review your name with you.',
  fromRecords: (v: { label: string; said?: string }) => `From the bank’s records, I have your ${v.label}${v.said ? `, ${v.said}` : ''}. Is that still right?`,
  staffAddsRecords: (v: { to: string }) => `Thank you${v.to}. The staff member will now add a few details from the bank’s records.`,
  staffFilledIn: 'Thank you. The staff member has filled that in.',
  reviewNameFirst: 'Before you confirm, the staff member needs to review your name with you. Please bear with them for a moment.',

  // ── The story (the complaint) ───────────────────────────────────────
  whatHelp: 'What can I help you with today?',
  thankYou: (v: { to: string }) => `Thank you${v.to}.`,
  thankYouWhatHelp: (v: { to: string }) => `Thank you${v.to}. What can I help you with today?`,
  tellWhatHappened: 'Now, tell me what happened.',
  tellInOwnWords: 'Of course. Just tell me what happened, in your own words.',
  haveThat: 'Thank you, I have that.',
  didntFollow: 'Sorry, I didn’t quite follow.',
  storyPrompt: 'Please tell me what happened with your money or account. For example, “I sent 20,000 naira and it didn’t arrive.”',
  /** What she has from the story so far, said after she acknowledges it (natural.understood or empathy). */
  soFar: (v: { parts: string }) => `So far I have: ${v.parts}.`,
  /** A date among what Assisa has so far: "on 3 October". */
  onDate: (v: { date: string }) => `on ${v.date}`,
  /** What each complaint type means, in plain words, to check it with the customer. */
  means: {
    'Transfer not received': 'the money left your account, but the person you sent it to hasn’t received it.',
    'Unrecognised debit': 'money was taken from your account for something you didn’t do or approve.',
    'Debited twice': 'you were charged twice for one payment.',
    'ATM debited, no cash': 'the ATM took the money from your account but didn’t give you the cash.',
  } as Record<string, string>,
  /** Asked instead of guessing when what happened to the money is unclear. */
  clarifyOutcome: 'Just to make sure I understand: did the money leave your account but not reach the person, or is it still showing in your balance? Please pick the one that fits best, or tell me in your own words.',

  // ── Asking ──────────────────────────────────────────────────────────
  /** The form's name in a sentence: "account opening form". */
  formTitle: (v: { name: string }) => `${v.name} form`,
  letsFillIn: (v: { form: string }) => `Let’s fill in your ${v.form}, one question at a time.`,
  whatIsThe: (v: { label: string }) => `What is the ${v.label}?`,
  thanks: 'Thank you.',
  okay: 'Okay.',
  thatsOkay: 'That’s okay.',
  /** `kiosk`: nobody is beside the customer there; the staff are at the desk, afterwards. */
  thatsOkayUnsure: (v: { question: string; kiosk?: boolean }) => `That’s okay. ${v.question} If you don’t know it, ${v.kiosk ? 'the staff at the desk' : 'the staff member'} can help you find it.`,
  didntGetThat: 'Sorry, I didn’t quite get that.',
  putAnotherWay: 'Of course, let me put it another way.',
  troubleTap: 'I’m sorry, I’m having trouble with this one. You can tap one of the answers below, or the staff member can fill it in for you.',
  troubleType: 'I’m sorry, I’m having trouble with this one. You can type it, or the staff member can fill it in for you.',
  yesOrNo: 'Sorry, is that a yes or a no?',
  continueWithout: 'That’s alright. We can continue without it.',
  markNotKnown: 'No problem. I’ll mark it as not known for now.',
  tooLong: (v: { room: number; address: boolean }) =>
    `That’s a little long for the boxes on the form: there’s room for ${v.room} letters and spaces. ${v.address ? 'Could you give me a shorter version, maybe without the state?' : 'Could you give me a shorter version?'}`,
  staffShortens: 'Thank you. It’s longer than the boxes on the form, so the staff member will help shorten it there.',
  sameAs: (v: { from: string; label: string }) => `Thank you. I’ve used your ${v.from} for the ${v.label}.`,
  writtenSmaller: 'It’s a little long for the boxes on the form, so it will be written smaller there.',
  staffAddsMissing: 'That’s alright. The staff member will help you with it before the form is sent.',
  whichWriteIn: (v: { label: string }) => `Which ${v.label} would you like? Please tell me.`,
  whichWriteInAgain: (v: { label: string }) => `Sorry, I didn’t quite get that. Which ${v.label} would you like?`,
  notedWriteIn: (v: { detail: string }) => `Thank you. I’ve noted ${v.detail}.`,
  staffWritesIn: 'That’s alright. The staff member can write it in.',

  // ── Checking what was heard ─────────────────────────────────────────
  spellEmailCheck: (v: { spelled: string }) => `Just to be sure, let me spell your email back: ${v.spelled}. Is that right?`,
  dateHeardCheck: (v: { heard: string; date: string }) => `Just to be sure, you said “${v.heard}”. Do you mean ${v.date}?`,
  dateCheck: (v: { date: string }) => `Just to be sure, was it on ${v.date}?`,
  /** A date the calendar doesn't have ("31 February"); the question follows it. */
  dateNotReal: (v: { heard: string }) => `Sorry, there is no ${v.heard} on the calendar.`,
  /** "Last week", "last month", "a few days ago": a week is not a day, so she asks which one. */
  dateWhichDayLastWeek: 'Which day last week was it?',
  dateWhichDayLastMonth: 'What date last month was it?',
  dateWhichDay: 'Which day was it? Your best guess is fine.',
  /** An amount that could be read two ways ("twelve five"): asked, never guessed. */
  amountHeardCheck: (v: { heard: string; amount: string }) => `Just to be sure, you said “${v.heard}”. Do you mean ${v.amount}?`,
  meansCheck: (v: { means: string }) => `Just to make sure I understand: ${v.means} Is that right?`,
  aboutCheck: (v: { what: string }) => `Just to be sure, is this about ${v.what}?`,
  choiceCheck: (v: { value: string }) => `Just to be sure, did you mean “${v.value}”?`,
  /** They said they don't know, but suggested an answer ("I'm not sure, maybe the app"): a guess is
   *  never written as fact, so she asks before it goes on the form. */
  guessCheck: (v: { value: string }) => `Shall I put ${v.value}?`,
  endsInCheck: (v: { label: string; digits: string }) => `Just to be sure, does your ${v.label} end in ${v.digits}?`,
  onScreenCheck: (v: { label: string }) => `Just to be sure, is the ${v.label} on the screen right?`,
  valueCheck: (v: { label: string; value: string }) => `Just to be sure, is the ${v.label} ${v.value}?`,
  emailChanged: 'Thank you, I’ve changed your email address.',
  spellBack: (v: { spelled: string; box: boolean }) => `Let me spell it back, so you can check: ${v.spelled}. Is that right?${v.box ? ' If not, please correct it in the box below.' : ''}`,

  // ── Answers that don't fit together ─────────────────────────────────
  /** An answer as said in "You said it was …": "a transfer", "on the mobile app". */
  saidAs: {
    Transfer: 'a transfer',
    'Card payment': 'a card payment',
    'ATM withdrawal': 'an ATM withdrawal',
    'Bill or airtime payment': 'a bill or airtime payment',
    'Mobile app': 'on the mobile app',
    'Internet banking': 'on internet banking',
    USSD: 'with a USSD code',
    ATM: 'at an ATM',
    'POS terminal': 'at a POS terminal',
    Branch: 'at a branch',
    'Unrecognised debit': 'a debit you don’t recognise',
    'Debited twice': 'a double debit',
    'Transfer not received': 'a transfer that didn’t reach the person',
    'ATM debited, no cash': 'cash that an ATM didn’t pay out',
  } as Record<string, string>,
  /** What an answer is for, in "“ATM debited, no cash” is for …". */
  isFor: {
    'ATM debited, no cash': 'cash that an ATM didn’t pay out',
    'Transfer not received': 'a transfer that didn’t reach the person',
    'ATM withdrawal': 'taking out cash at an ATM',
  } as Record<string, string>,
  /** Two answers that can't both be right: say what doesn't fit, and ask which one is right. */
  clash: (v: { known: string; said: string; means?: string }) =>
    v.means ? `You said it was ${v.known}, but “${v.said}” is for ${v.means}. Which one is right?` : `You said it was ${v.known}, but that doesn’t fit with “${v.said}”. Which one is right?`,
  clashAgain: 'Sorry, which one is right? You can tap one of the two answers below, or tell me in your own words.',
  /** The customer chose: what it was, and whether the other detail was put right to match. */
  clashSettled: (v: { what: string; changed: boolean }) => `Thank you. So it was ${v.what}.${v.changed ? ' I’ve changed that on the form.' : ''}`,

  // ── Talking naturally (features/assistant/natural.ts) ────────────────
  // A few equivalent fixed wordings for each situation, so she doesn't say the same thing every time.
  // Every one is a whole fixed line: it can be recorded, and approved for the outside voice. Short,
  // plain and warm; contractions, as people speak. Never a promise she can't keep.
  natural: {
    /** Opening a noted answer: "… I've noted ₦50,000." */
    noted: ['Thank you.', 'Okay.', 'Got it.', 'Alright.', 'Right, thank you.'],
    /** Opening a corrected detail: "… I've corrected the amount to ₦5,000." */
    corrected: ['Of course.', 'Got it.', 'Sure.', 'Okay, thank you.'],
    /** The customer doesn't have a detail ("I don't have the reference"). */
    declined: ['That’s alright. We can continue without it.', 'No problem. We can carry on without it.', 'That’s fine. We’ll continue without it.'],
    /** The customer is upset or frightened: calm, caring, and nothing promised. */
    empathy: [
      'I’m sorry that happened. I know it’s worrying. Let’s go through it together, one step at a time.',
      'I’m sorry, that must be worrying. Let’s look at it together, step by step.',
      'That sounds stressful, and I’m sorry. Let’s go through it calmly, one step at a time.',
    ],
    /** The customer has explained what happened. */
    understood: ['Okay, I understand. Let’s look into that.', 'Right, I understand what happened. Let’s sort it out.', 'I see. I’m sorry about that. Let’s look into it.', 'Alright, I understand. Let’s get that sorted.'],
    /** She didn't get an answer; the question follows. */
    clarify: ['Sorry, I didn’t quite get that.', 'Sorry, I didn’t catch that.', 'Sorry, I missed that.'],
    /** Moving on to the customer's account of what happened. */
    transition: ['Now, tell me what happened.', 'Alright, tell me what happened.', 'So, tell me what happened.'],
    /** Bank Privacy Mode: said in place of a customer's detail (a name, number, amount or date), which
     *  is shown on the screen instead (features/voice/tts/oneVoice.ts). Varied, so it isn't the same
     *  words every turn. */
    onScreen: ['Your details are on the screen.', 'Please check the information on the screen.', 'It’s there on the screen for you to check.', 'You’ll see it on the screen.'],
    onScreenNoted: ['I’ve noted that. It’s on the screen.', 'Got it. It’s on the screen now.', 'Thank you, that’s on the screen.'],
    onScreenCheck: ['Please check the screen. Is that right?', 'Is what’s on the screen right?', 'Does that look right on the screen?'],
    onScreenName: ['Your name is on the screen.', 'I’ve put your name on the screen.'],
    /** Fillers, each only where it fits; about one turn in four, never on a check or a read-back. */
    fillers: {
      noted: ['Mm-hmm.', 'Right.', 'I see.'],
      understood: ['Mm-hmm.'],
      declined: ['Okay.', 'Mm-hmm.'],
      clarify: ['Hmm…'],
      transition: ['Okay.', 'Well…', 'Right.'],
    },
  },

  // ── Acknowledging an answer ─────────────────────────────────────────
  // `opener` is one of natural.noted (or a filler), for variation.
  notedResolution: (v: { opener: string; shown: string }) => `${v.opener} I’ll note that you’d like the bank to ${v.shown}.`,
  notedField: (v: { opener: string; label: string; shown: string }) => `${v.opener} I’ve noted your ${v.label}, ${v.shown}.`,
  notedFieldOnScreen: (v: { opener: string; label: string }) => `${v.opener} I’ve noted your ${v.label}.`,
  /** Bank Privacy Mode: a detail noted, said without its value (it's on the screen). */
  onScreenNotedYour: (v: { label: string }) => `I’ve noted your ${v.label}. It’s on the screen.`,
  /** A detail that is on the screen in full, not said aloud (an address): says where to check it. */
  notedAddressOnScreen: (v: { where: string }) => `I’ve put it on your form. You can read it back any time under “${v.where}”.`,
  noted: (v: { opener: string; shown: string }) => `${v.opener} I’ve noted ${v.shown}.`,

  // ── Examples (hints) ────────────────────────────────────────────────
  hintMoney: 'For example, “50,000 naira”.',
  hintDate: 'For example, “yesterday” or “3 October”.',
  hintPhone: 'For example, “0803 123 4567”.',
  hintAccount: 'It’s the 10-digit number for your account.',
  hintEmail: 'For example, “ada at gmail dot com”, or just say no.',
  hintAddress: 'For example, “12 Allen Avenue, Ikeja, Lagos”.',
  hintReference: 'It’s on your receipt or alert, for example “FT2345678”. Or just say you don’t have one.',
  hintName: 'For example, “Ada Eze”.',
  hintOptions: (v: { options: string }) => `You can say: ${v.options}.`,

  // ── Saying the choices aloud (the buttons under her question) ────────
  /** Choices said aloud: "A, B, or C"; semicolons between them when a choice has a comma of its own. */
  orList: (v: { items: string[] }) => {
    const gap = v.items.some((i) => i.includes(',')) ? '; ' : ', '
    return v.items.length < 2 ? (v.items[0] ?? '') : `${v.items.slice(0, -1).join(gap)}${gap}or ${v.items.at(-1)}`
  },
  /** After a question with choices to tap: "Is it unrecognised debit, debited twice, or something else?" */
  choicesAre: (v: { options: string }) => `Is it ${v.options}?`,

  // ── The live circle, in a spoken conversation ────────────────────────
  liveSpeaking: 'Assisa is speaking',
  liveListening: 'Your turn: just talk',
  liveHearing: 'I’m listening',
  liveThinking: 'One moment…',
  /** Her turn: the typing box waits for her to finish, and says so. */
  liveHerTurn: 'Assisa is talking…',
  liveTapToTalk: 'Tap your picture to talk',
  liveWaiting: 'Please wait…',
  liveMuted: 'Microphone off: tap the microphone icon to talk again',
  liveMicOff: 'The microphone is off here. Please type your answer.',
  /** Nobody spoke for a while: listening rests by itself (not muted by the customer). */
  liveResting: 'Listening paused: tap your picture to talk',
  listeningRested: 'I’ll stop listening for now, so I don’t pick up other people nearby. Tap your picture when you’re ready to talk.',
  /** Points at the microphone beside the typing box while Assisa explains it. */
  micTag: 'Mute',
  /** Over what she points at (features/assistant/pointAt.ts): the answers to tap, the typing box, their picture. */
  pointTapOne: 'Tap one',
  pointTypeHere: 'Type here',
  pointTapHere: 'Tap here',
  /** The microphone beside the typing box: its name on hover. */
  mute: 'Mute: Assisa stops listening',
  unmute: 'Unmute: Assisa listens again',

  // ── Corrections ─────────────────────────────────────────────────────
  askYour: (v: { label: string }) => `Of course. What’s your ${v.label}?`,
  askCorrect: (v: { label: string }) => `Of course. What’s the correct ${v.label}?`,
  sorryAboutThat: 'Sorry about that.',
  whatsTheRight: (v: { label: string }) => `Sorry about that. What’s the right ${v.label}?`,
  stillHave: (v: { value: string }) => `I still have ${v.value}. Is that right?`,
  isOnScreenRight: (v: { label: string }) => `Is the ${v.label} on the screen right?`,
  tellRight: (v: { label: string }) => `If not, please tell me the right ${v.label}.`,
  sorryCorrectedTo: (v: { value: string }) => `Sorry about that. I’ve corrected it to ${v.value}.`,
  sorryCorrectedOnScreen: 'Sorry about that. I’ve corrected it. Please check it on the screen.',
  correctedThat: 'Thank you. I’ve corrected that.',
  correctedSeveral: (v: { labels: string }) => `Got it. I’ve corrected your ${v.labels}.`,
  /** A detail in a sentence: "your phone number". */
  yourDetail: (v: { label: string }) => `your ${v.label}`,
  alsoNoted: (v: { what: string; shown?: string; masked: boolean }) => `I’ve also noted ${v.what}${v.shown ? (v.masked ? `, ${v.shown}` : `: ${v.shown}`) : ''}.`,
  alsoCorrected: (v: { what: string; shown?: string; masked: boolean }) => `I’ve also corrected ${v.what}${v.shown ? (v.masked ? `, ${v.shown}` : ` to ${v.shown}`) : ''}.`,
  thankYouName: (v: { name?: string }) => `Thank you, ${v.name}.`,
  notedYour: (v: { what: string; shown?: string; masked: boolean }) => `Thank you. I’ve noted ${v.what}${v.shown ? (v.masked ? `, ${v.shown}` : `: ${v.shown}`) : ''}.`,
  // `opener`: one of natural.corrected ("Of course.", "Got it.").
  correctedName: (v: { opener: string; name?: string }) => `${v.opener} I’ve corrected your name to ${v.name}.`,
  correctedThe: (v: { opener: string; label: string }) => `${v.opener} I’ve corrected the ${v.label}.`,
  correctedTheEndsIn: (v: { opener: string; label: string; digits: string }) => `${v.opener} I’ve corrected the ${v.label}. It now ends in ${v.digits}.`,
  correctedTheTo: (v: { opener: string; label: string; value: string }) => `${v.opener} I’ve corrected the ${v.label} to ${v.value}.`,
  whichToCorrect: 'Which detail would you like to correct?',
  noProblemWhichToCorrect: 'No problem. Which detail would you like to correct?',
  ofCourseWhichToCorrect: 'Of course. Which detail would you like to correct?',
  whichToCorrectHow: 'No problem. Which detail would you like to correct? You can tap it below, or say it, like “the email”.',
  reviewUpdated: 'The review on your screen has been updated. Is there anything else you’d like to change?',
  aboutDetailIs: (v: { label: string; value: string }) => `The ${v.label} is ${v.value}.`,
  aboutDetailEndsIn: (v: { label: string; said: string }) => `The ${v.label} is the one ${v.said}.`,
  aboutDetailOnScreen: (v: { label: string }) => `Your ${v.label} is on the screen.`,
  anythingElseToChange: 'If that’s not right, just tell me the right one. Is there anything else you’d like to change?',

  // ── Read-back ───────────────────────────────────────────────────────
  thatsEverything: (v: { to: string }) => `Thank you${v.to}, that’s everything. Let me read it back.`,
  /** Two or more items: "A and B". */
  both: (v: { items: string[] }) => v.items.join(' and '),
  /** Two or more items: "A, B and C". */
  series: (v: { items: string[] }) => `${v.items.slice(0, -1).join(', ')} and ${v.items.at(-1)}`,
  readbackIs: (v: { label: string; value: string }) => `Your ${v.label} is ${v.value}.`,
  readbackEndsIn: (v: { label: string; digits: string }) => `Your ${v.label} ends in ${v.digits}.`,
  readbackAllAre: (v: { labels: string; value: string }) => `Your ${v.labels} are all ${v.value}.`,
  readbackAllEndIn: (v: { labels: string; digits: string }) => `Your ${v.labels} all end in ${v.digits}.`,
  /** In the complaint's read-back: "your phone number is 0803…", "your account number ends in 4302". */
  yourDetailIs: (v: { label: string; value: string }) => `your ${v.label} is ${v.value}`,
  yourDetailEndsIn: (v: { label: string; digits: string }) => `your ${v.label} ends in ${v.digits}`,
  /** A masked number as said aloud: only its last four digits. */
  endingIn: (v: { digits: string }) => `ending in ${v.digits}`,
  complaintReadback: (v: { type: string; amount: string; date: string; channel: string; resolution: string; name: string; about: string; checks: string }) =>
    `${v.type}: ${v.amount}, on ${v.date}, ${v.channel}. You’d like the bank to ${v.resolution}. Your name is ${v.name}${v.about ? `, ${v.about}` : ''}.${v.checks ? ` ${v.checks}` : ''} Is everything correct?`,
  checkOnScreen: (v: { details: string }) => `Please check ${v.details} on the screen.`,
  /** A corrected detail named in the read-back: "the phone number, now ending in 5044". */
  correctedItem: (v: { label: string; said?: string }) => `the ${v.label}${v.said ? `, now ${v.said}` : ''}`,
  youCorrected: (v: { details: string }) => `You corrected ${v.details}. Please make sure that’s right too.`,
  isEverythingCorrect: 'Is everything correct?',
  // The read-back card on the screen, and the words around the typing box: in the conversation's own language.
  cardCheckComplaint: 'Please check your complaint',
  /** The two parts of the read-back card, as on the paper form. */
  cardYourDetails: 'Your details',
  cardWhatHappened: 'What happened',
  /** The complaint form's labels on the read-back card and "Your details", by field key (in English,
   *  the form's own). Another form's labels stay as the bank wrote them. Each reads after "the" too
   *  ("You corrected the amount"). */
  cardLabels: {
    customerName: 'Customer name',
    accountNumber: 'Account number',
    phone: 'Phone number',
    email: 'Email address',
    address: 'Home address',
    complaintType: 'What happened',
    txnDate: 'Transaction date',
    amount: 'Amount',
    txnType: 'Type of transaction',
    channel: 'Where it happened',
    txnRef: 'Transaction reference / session ID',
    description: "What happened, in the customer's words",
    resolution: 'What the customer wants',
  } as Record<string, string>,
  cardCheckDetails: 'Please check your details',
  cardIsCorrect: 'Is this correct?',
  cardAnythingElse: 'Anything else to change?',
  cardCorrectedTag: 'corrected',
  cardYouCorrected: (v: { labels: string }) => `You corrected the ${v.labels}. Please make sure that’s right too.`,
  cardAnd: 'and',
  typeYourAnswer: 'Type your answer',
  bubbleListening: 'Listening…',
  bubbleUnderstanding: 'Understanding…',
  micBlockedHelp: 'The microphone is blocked on this device. Allow it in the browser, or type your answers.',
  voiceNotCaught: 'Sorry, I didn’t catch that. Please try again, or type.',
  /** Bank Privacy Mode, on a tablet with no voice of its own: a customer's details are on the screen
   *  and not said aloud, so the staff are asked to read them (said once a visit: useVoice.ts). */
  staffReadsDetails: 'Your details are on the screen. If you’d like them read out, please ask a member of staff.',
  /** Bank Privacy Mode, where her recorded pieces are on this tablet (features/voice/readAloud): the
   *  first "on the screen" line of a visit says, once, that she can read the details out herself. */
  readItOffer: 'Your details are on the screen. If you’d like to hear them, just say “read it to me”.',
  /** The read-back card's speaker control: its name (tooltip and label), and while it plays. */
  readItToMe: 'Read it to me',
  readItStop: 'Stop reading',
  /** Listening can't work just now, or isn't ready yet: shown under the conversation (features/voice/trouble.ts). */
  voiceCouldntHear: 'I couldn’t hear that just now. Tap the microphone to try again, or type your answer.',
  voiceGettingReady: 'Listening is getting ready. Please type for now, or try the microphone again in a moment.',
  // At the kiosk, on the read-back card: private details are masked on a public screen, and the
  // customer can ask to see them for a short time (features/kiosk/reveal.ts).
  cardShowDetails: 'Show my details',
  cardHideDetails: 'Hide my details',
  cardDetailsHidden: 'Some details are hidden, because other people may see this screen.',
  cardDetailsShown: 'They hide again by themselves, in a few seconds.',
  correctNow: (v: { corrected: string }) => `Thank you.${v.corrected ? ` You corrected ${v.corrected}.` : ''} Is everything on the screen correct now?`,
  justToConfirm: 'Just to confirm: is everything on the screen correct?',
  sayYesIfCorrect: 'Please say yes if everything is correct, or no if something needs changing.',
  // "I'm not sure", "wait": nothing is confirmed, and there is no hurry.
  takeYourTimeCheck: 'That’s alright, take your time. Have a look at the details on the screen. Say yes when everything is correct, or tell me what to change.',
  /** `looking`: a complaint Assisa now looks into herself (features/resolve), so nobody "sends" it. */
  confirmed: (v: { to: string; guest: boolean; looking?: boolean }) =>
    `Thank you for confirming${v.to}.${v.guest || v.looking ? '' : ' The staff member will now send this to the bank for you.'}`,
  readAgainChanged: 'A detail was changed, so let me read it back to you again.',
  readAgainStaffChanged: 'The staff member changed a detail, so let me read it back again.',

  // ── Something else ──────────────────────────────────────────────────
  otherForm: (v: { what: string; to: string; form: string; kiosk?: boolean }) =>
    `I understand you’d like to ${v.what}${v.to}. I can only help with the ${v.form} here, but ${v.kiosk ? 'the staff at the desk' : 'the staff member'} will help you with that.`,
  otherComplaint: (v: { what: string; to: string; kiosk?: boolean }) =>
    `I understand you’d like to ${v.what}${v.to}. I can only help with transaction complaints for now, but ${v.kiosk ? 'the staff at the desk' : 'the staff member'} will help you with that.`,
  carryOnForm: (v: { form: string }) => `Would you like to carry on with your ${v.form}?`,
  alsoComplaint: 'Do you also have a complaint about a transaction?',
  haveComplaint: 'Do you have a complaint about a transaction?',
  sayYesOrNo: 'Please say yes or no.',
  carryOn: 'Of course. Let’s carry on.',
  staffHelpsOther: (v: { to: string }) => `No problem${v.to}. The staff member will help you with that now. Have a lovely day!`,
  bearWithMeStep: 'Please bear with me a moment. The staff member is just finishing a step.',

  // ── Sending and goodbye ─────────────────────────────────────────────
  /** What the bank received, for a complaint (another form is named by its title). */
  complaint: 'complaint',
  received: (v: { to: string; sent: string; reference: string; goodbye: string }) =>
    `Good news${v.to}! The bank has received your ${v.sent}. Your reference number is ${v.reference}, and the staff member will write it down for you. ${v.goodbye}`,
  declined: (v: { to: string }) => `I’m so sorry${v.to}. The bank’s system couldn’t accept this complaint. But the staff member will explain what happens next.`,
  waitingForBank: (v: { to: string }) => `Okay, I’ve sent it${v.to}. We’re just waiting for the bank to confirm they’ve received it.`,
  bankUnreachable: (v: { to: string }) => `I’m so sorry${v.to}, I couldn’t reach the bank’s system, so nothing was sent. The staff member will try again now.`,
  printing: (v: { to: string }) => `Your form is printing now${v.to}. Please check it carefully, then sign it.`,
  logged: (v: { to: string; reference: string; goodbye: string }) => `Thank you${v.to}. Your signed form has been logged, and your reference number is ${v.reference}. ${v.goodbye}`,
  goodbye: (v: { to: string }) => `Thank you so much for your patience${v.to}. Have a lovely day!`,

  // ── After the form: Assisa looks into the complaint, like a customer care representative ──
  // The case card in the conversation shows each check as it happens (features/case/).
  /** She starts, on the case card: the customer watches each check. */
  caseStart: 'Now let me look into this for you. You can watch what I’m checking.',
  /** At the kiosk: no promise of the desk here; her closing line says whether they need it. */
  caseStartKiosk: 'Now let me look into this for you.',
  caseTitle: 'Looking into your complaint',
  caseTitleDone: 'What I found, and what I did',
  caseSub: 'I’m checking the bank’s systems, one step at a time.',
  /** At the kiosk before the ID check: no account details, only that the work is under way, then
   *  that it is logged (the ticket under it). Where to go next is her closing line, said once. */
  caseKioskCalm: 'Checking the bank’s systems…',
  caseKioskLogged: 'Your complaint is logged',
  /** Each check, while it runs, once done, and when it found something wrong. */
  caseSteps: {
    account: { checking: 'Finding your account', done: 'Found your account', problem: 'Couldn’t find this account' },
    statement: { checking: 'Looking for the transaction on your statement', done: 'Found the transaction', problem: 'Couldn’t find it on your statement' },
    network: { checking: 'Asking the payment network (NIBSS) what happened', done: 'The payment network answered', problem: 'No clear answer from the payment network' },
    'atm-log': { checking: 'Checking the ATM’s own record', done: 'Checked the ATM’s record', problem: 'The ATM’s record says it gave out the cash' },
    duplicate: { checking: 'Checking for a double charge', done: 'Found the double charge', problem: 'Couldn’t see a second charge' },
    card: { checking: 'Blocking your card to keep your money safe', done: 'Your card is blocked', problem: 'Couldn’t block the card' },
    refund: { checking: 'Putting your money back', done: 'Your money is back', problem: 'The refund hasn’t gone through yet' },
    ticket: { checking: 'Logging your complaint', done: 'Complaint logged', problem: 'Couldn’t log it: the staff member will' },
  } as Record<string, { checking: string; done: string; problem: string }>,
  /** The payment network asked a second time: a dispute with the other bank. */
  caseStepDispute: { checking: 'Asking the other bank directly', done: 'Asked the other bank', problem: 'Couldn’t reach the other bank' },
  /** What the case found, on the card. */
  caseTxnTo: 'To',
  caseTxnAt: 'At',
  /** How it ends, on the card: a title and one plain sentence. */
  caseOutcomes: {
    'refund-ready': { title: 'Your refund is ready', body: 'Your money is ready to go back to your account. A staff member just needs to approve it.' },
    refunded: { title: 'Your money is back', body: 'It’s back in your account.' },
    'already-back': { title: 'It’s already back', body: 'The bank’s system gave it back to your account before you came in.' },
    'went-through': { title: 'It reached the other bank', body: 'The payment network confirms they received it. Their bank can find it with this session ID.' },
    'dispute-raised': { title: 'I’ve asked the other bank', body: 'They answer by the time below, and the bank will let you know.' },
    'card-blocked': { title: 'Your card is blocked', body: 'Nobody can use it now. The fraud team is looking into the debit.' },
    'not-found': { title: 'A staff member will help', body: 'I couldn’t find this transaction on your statement, so a staff member will go through it with you.' },
    'with-staff': { title: 'Your complaint is logged', body: 'A staff member at the bank will look into it.' },
  } as Record<string, { title: string; body: string }>,
  caseWaiting: 'Waiting for a staff member to approve it',
  caseApprovedBy: (v: { by: string }) => `Approved by ${v.by}`,
  caseByAssisa: 'Done by Assisa, as the bank’s rules allow',
  caseSessionId: 'Session ID, for their bank',
  caseCardEnding: (v: { card: string }) => `Card ending in ${v.card}`,
  caseYourTicket: 'Your ticket number',
  caseCopy: 'Copy the ticket number',
  caseCopied: 'Copied',
  caseBy: 'Expect it by',
  /** When: "today", "tomorrow, 3 pm", "Friday, 3 pm". */
  caseToday: 'today',
  caseTomorrow: 'tomorrow',
  caseYesterday: 'yesterday',
  caseDueAt: (v: { day: string; time: string }) => `${v.day}, ${v.time}`,
  /** Why a refund is ready, in one sentence, before saying so. */
  caseWhy: {
    failed: 'The payment network says your transfer didn’t go through.',
    'not-dispensed': 'The ATM’s own record shows it didn’t give out the cash.',
    duplicate: 'You were charged twice, and the shop only collected one of them.',
  } as Record<string, string>,
  // What she says once she knows, with the ticket and when to expect it, in plain words.
  caseSayRefundReady: (v: { to: string; why: string; amount: string; ticket: string; due: string }) =>
    `I’ve found it${v.to}. ${v.why} So I’ve prepared a refund of ${v.amount}, and a staff member is approving it now. Your ticket number is ${v.ticket}. The money should be back by ${v.due}.`,
  caseSayReversed: (v: { to: string; amount: string; ticket: string }) =>
    `Good news${v.to}. You were charged twice, so I’ve reversed the extra ${v.amount}. It’s back in your account already. Your ticket number is ${v.ticket}.`,
  caseSayAlreadyBack: (v: { to: string; amount: string; ticket: string }) =>
    `Good news${v.to}. The transfer didn’t go through, and the bank’s system has already put the ${v.amount} back in your account. Your ticket number is ${v.ticket}, in case you need it.`,
  caseSayWentThrough: (v: { to: string; amount: string; bank: string; ticket: string }) =>
    `I’ve checked${v.to}. The payment network says the ${v.amount} reached ${v.bank}. Please ask the person to check with their bank, using the session ID on your screen. Your ticket number is ${v.ticket}.`,
  caseSayDispute: (v: { to: string; amount: string; bank: string; ticket: string; due: string }) =>
    `I couldn’t get a clear answer yet${v.to}, so I’ve asked ${v.bank} directly what happened to your ${v.amount}. They’ll answer by ${v.due}, and the bank will let you know. Your ticket number is ${v.ticket}.`,
  caseSayCardBlocked: (v: { to: string; card: string; amount: string; ticket: string; due: string }) =>
    `To keep your money safe${v.to}, I’ve blocked your card ending in ${v.card}, so nobody can use it again. The fraud team will look into the ${v.amount}, and you’ll hear from them by ${v.due}. Your ticket number is ${v.ticket}.`,
  caseSayNotFound: (v: { to: string; ticket: string }) =>
    `I couldn’t find a matching transaction on your statement${v.to}, so the staff member will go through it with you. Your ticket number is ${v.ticket}.`,
  caseSayWithStaff: (v: { to: string; ticket: string }) => `I’ve logged your complaint${v.to}, and the staff member will take it from here. Your ticket number is ${v.ticket}.`,
  /** Nothing could be logged (the complaints system didn't answer, or the checks stopped). */
  caseSayStaffNoTicket: (v: { to: string }) => `The staff member will take it from here${v.to}, and log it for you.`,
  /** The staff member approved the refund she prepared. */
  caseSayApproved: (v: { to: string; amount: string }) => `Good news${v.to}. ${v.amount} is back in your account.`,
  /** The staff member chose to handle it themselves. */
  caseSayStaffTakes: (v: { to: string; ticket: string }) => `The staff member will take it from here${v.to}, and help you with it themselves. Your ticket number is ${v.ticket}.`,
  // At the kiosk, before the ID check: her one closing line, with the ticket on the card under it.
  // Nothing about the account, and no promise of an outcome or a time (features/case/caseRules.ts,
  // needsDesk: the desk only when the next step needs their ID).
  /** Money to move back, or a transaction to find with them: the ID at the desk, nothing more. */
  caseSayAtDesk: (v: { to: string }) => `One more step${v.to}: please show your ID at the desk.`,
  /** The card is still open: the desk now. */
  caseSayAtDeskNow: (v: { to: string }) => `Please go to the desk now with your ID${v.to}: a staff member needs to make your card safe straight away.`,
  /** She blocked the card herself: what she did, then the ID at the desk. */
  caseSaySafeNow: (v: { to: string }) => `I’ve blocked your card${v.to}, so nobody can use it. Please show your ID at the desk.`,
  /** Logged for the bank to look into, and nothing needs their ID: they may go, and how they will hear. */
  caseSayCanGoPhone: (v: { to: string }) => `You can go now${v.to}. The bank will contact you on the phone number you gave.`,
  caseSayCanGoEmail: (v: { to: string }) => `You can go now${v.to}. The bank will contact you on the email you gave.`,
  caseSayCanGoKeep: (v: { to: string }) => `You can go now${v.to}. Keep your ticket number, and give it to the bank when you ask about this.`,

  // ── The branch kiosk: what Assisa says, and its screens ─────────────
  /** The start at the kiosk: the customer chose the form on its screens. Short on purpose: a
   *  visitor is here for an answer, not a preamble — the form's name is already on the screen. */
  kioskHello: () => 'Just talk to me, and I’ll fill in your form.',
  /** The safety notice at the kiosk: nobody is beside the customer; their ID is checked at the desk.
   *  The one thing she must say, said in a breath. */
  kioskSafety: 'Never tell me your PIN, password, OTP, BVN or NIN. The desk will check your ID.',
  // At the kiosk nobody is beside the customer to fill anything in for them: what she can't read
  // is left for the staff at the desk, who go through the form with them afterwards.
  kioskTroubleTap: 'I’m sorry, I’m having trouble with this one. Please tap one of the answers below.',
  kioskTroubleType: 'I’m sorry, I’m having trouble with this one. Please type it in the box below.',
  kioskStaffAddsMissing: 'That’s alright. The staff at the desk will help you with it.',
  kioskStaffShortens: 'Thank you. It’s longer than the boxes on the form, so the staff at the desk will help shorten it.',
  kioskStaffWritesIn: 'That’s alright. The staff at the desk can write it in.',
  kioskStaffHelpsOther: (v: { to: string }) => `No problem${v.to}. Please ask at the desk, and the staff will help you with that. Have a lovely day!`,
  /** At the kiosk, from the third message off the form: help is at the desk, not beside them. */
  kioskOffTopicStaff: 'If you need anything else, please ask at the desk.',
  /** Confirmed: the form is sent to the staff now, and only once they have it does the kiosk say so
   *  (kioskReady) and show the reference. `guest`: the demo, where nothing is sent anywhere. */
  kioskConfirmed: (v: { to: string; guest?: boolean }) => `Thank you for confirming${v.to}. ${v.guest ? 'Your form is ready.' : 'I’m sending your form to the staff now.'}`,
  // While the confirmed form is on its way; and if it can't be sent (the tablet is offline, or it
  // was refused): said plainly, the answers kept, "Try again" and a staff member one tap away.
  kioskSending: 'Sending your form to the staff…',
  kioskNotSent: 'Your form could not be sent just now. Your answers are safe on this screen.',
  kioskNotSentSaid: 'I’m sorry, your form could not be sent just now. Your answers are safe here. You can tap Try again, or get a staff member to help.',
  kioskTryAgain: 'Try again',
  kioskTryingAgain: 'Trying again…',
  kioskGetStaff: 'Get a staff member',
  // "Get a staff member": the form is hidden while they fetch one, and kept for them.
  kioskHelpTitle: 'A staff member can help you',
  kioskHelpSub: 'Please ask at the customer service desk. Your answers are kept here, hidden, until you are back.',
  kioskHelpBack: 'Back to my form',
  kioskWelcome: 'Need to fill a form?',
  kioskPromiseTalk: 'Talk or type',
  kioskPromiseCleared: 'Cleared when you finish',
  kioskSoon: 'Coming soon',
  kioskStaff: 'Who is attending to you today?',
  kioskStaffSub: 'Your form goes straight to them.',
  kioskAnyoneTitle: 'Anyone available',
  kioskAnyoneSub: 'The first free staff member',
  kioskForm: 'What did you come for?',
  /** Said after it, in the demo: the drop box is easy to miss, so she names it herself. */
  demoOwnFormSaid: 'Or, if you have a form of your own, you can upload it here and I’ll fill it in with you.',
  demoOwnFormSaidShort: 'You can also upload your own form here.',
  kioskFormSub: 'Choose one. You can ask for anything else at the desk.',
  kioskReference: 'Your reference number',
  kioskGoTo: 'Please go to',
  kioskGoToDesk: 'Please go to the customer service desk',
  kioskWithId: 'with your ID',
  kioskDone: 'Done',
  kioskClearing: (v: { seconds: number }) => `Clearing in ${v.seconds} s`,
  kioskTakeTime: 'Take your time. Tap Done when you have your number.',
  kioskAway: 'Are you still there?',
  kioskAwaySub: 'Your form is hidden to keep it private.',
  kioskStillHere: 'I’m still here',
  wentWrong: 'Something went wrong.',
  wentWrongSub: 'Your form was not sent. Please start again.',
  wentWrongBack: 'Back to the start',
  wentWrongReload: 'Reload',
  kioskWiping: (v: { seconds: number }) => `Cleared in ${v.seconds} s`,
  kioskCleared: 'Cleared. Ready for the next customer.',
  /** Design B (one conversation): the welcome is Assisa's own greeting, and she asks each choice. */
  kioskGood: (v: { partOfDay: 'morning' | 'afternoon' | 'evening' }) => `Good ${v.partOfDay}.`,
  kioskIAm: 'I’m Assisa.',
  kioskFormHere: 'Here is your form.',
  kioskFormBeside: 'It’s beside us, so you can watch it fill in.',
  kioskFormTapToSee: 'Tap “Form” at the top any time to see it fill in.',
  kioskSeeForm: 'See the whole form',
  kioskFormButton: 'Form',
  kioskFormTip: 'See your form fill in as we talk',
  /** The three-dot menu, the customer's own: the sound, the language, a staff member, starting over.
   *  (Which voice service she uses and how she reads a message are the staff's, in the console.) */
  kioskMenuSound: 'Sound',
  kioskMenuHelp: 'Get help',
  kioskMenuSoundOnHint: 'She speaks what she says',
  kioskMenuSoundOffHint: 'She only writes it',
  kioskMenuLanguage: 'Language',
  kioskMenuNow: 'On now',
  kioskMenuBar: 'Menu',
  kioskMenuStartOverHint: 'Clear this and start again',
  kioskMenuBarTip: 'Sound, language, help, and starting over',
  kioskBackToChat: 'Back to Assisa',
  kioskYourForm: 'Your form',
  kioskYourFormLive: 'Your form, filling in as we talk',
  kioskChange: 'Change',
  kioskChangeTip: 'Tap to change this answer',
  kioskYourTurn: 'Your turn: tap an answer',
  kioskStartOver: 'Start over',
  /** Beside the conversation: what the form has so far, at any point. */
  yourDetails: 'Your details',
  yourDetailsSoFar: (v: { n: number }) => `${v.n} so far`,
  yourDetailsHint: 'This is what goes on your form. Tell me if anything is wrong.',
  kioskStartOverSure: 'Tap again to clear everything',
  // Said once the form has reached the staff (never before): what happens next, and nothing more.
  kioskReady: 'Thank you. The staff now have your form, and will go through it with you.',
  kioskHidden: 'Your answers are hidden now',
  /** The conversation's start in Design B: she already said who she is at the welcome. */
  /** The last screen, both designs: one tap. */
  kioskEasy: 'How easy was this?',
  kioskEasyYes: 'Easy',
  kioskEasyOkay: 'Okay',
  kioskEasyHard: 'Hard',
  kioskThanksRating: 'Thank you for telling us.',
  /** Fewer taps, and every screen read aloud (both designs). The welcome: one tap picks the language
   *  and starts, each button in its own language. */
  kioskStartIn: 'Start in English',
  /** Said once, in speaking mode: typing is always there too. */
  /** Before the last choice, said aloud: "…, or a debit card". */
  kioskOr: 'or',
  kioskSayIt: 'You can say your choice, or tap it.',
  kioskListening: 'Listening: say your choice, or tap it',
  kioskNotCaught: 'Sorry, I didn’t catch that. Please say it again, or tap your choice.',
  kioskStarting: 'Starting your form',
  /** The last screen, said aloud: never the reference itself, only where it is. */
  kioskRefSaid: (v: { staff: string }) => `Your reference number is on the screen. Please go to ${v.staff} with your ID.`,
  kioskRefSaidDesk: 'Your reference number is on the screen. Please go to the customer service desk with your ID.',
  /** The last screen, when Assisa looked into the complaint: the ticket, and the case is ready at the desk. */
  kioskTicket: 'Your ticket number',
  kioskCaseReady: 'Assisa has looked into it. Your case is ready at the desk.',
  kioskCaseSaid: (v: { staff: string }) => `Your ticket number is on the screen. I’ve looked into your complaint, and it’s ready for the staff member. Please go to ${v.staff} with your ID.`,
  kioskCaseSaidDesk: 'Your ticket number is on the screen. I’ve looked into your complaint, and it’s ready for the staff member. Please go to the customer service desk with your ID.',
  /** The last screen, when nothing needs their ID: she has already said they can go. */
  kioskCaseCanGo: 'Your complaint is logged. You don’t need to wait at the desk.',
  kioskCaseSaidCanGo: 'Your ticket number is on the screen.',
  /** The end of a form filled in on the form screen: one calm line, and never a trip back to a queue. */
  kioskLooking: 'We’re looking into it.',
  kioskAllSet: (v: { ref: string }) => `You’re all set. No need to queue: the bank has your form, and you’ll get updates by SMS. Your reference is ${v.ref}.`,
  kioskShowId: 'One last thing: show your ID to any staff member nearby. No need to join the queue; they’ll find your form by your reference.',
  kioskSoundOn: 'Sound on',
  kioskSoundOff: 'Sound off',
  kioskSoundOnTip: 'Assisa reads the screen aloud. Tap to turn the sound off.',
  kioskSoundOffTip: 'The sound is off. Tap to turn it back on.',

  // ── "Try the demo": the kiosk in demo mode, with made-up details ────
  // First what they came for (a money problem, or one of the bank's forms); then, for a money problem, which situation.
  demoMoneyTitle: 'A money problem',
  demoMoneySub: 'A transfer, a card or an ATM',
  demoPick: 'Which made-up situation would you like to play?',
  demoOwnTitle: 'Use my own words',
  demoOwnSub: 'Any money problem, with made-up details',
  demoOwnWords: ['own', 'words', 'myself', 'mine', 'else'],
  demoYourSituation: 'Here is your situation.',
  demoTapHint: 'Tap the made-up answers under our chat.',
  demoOwnSaid: 'Tell me about any money problem, in your own words. Please use made-up details only, never your real ones.',
  // The bank's own forms (the ones staff uploaded), beside the made-up situations.
  demoFormUploaded: (v: { questions: number }) => `The bank’s form · ${v.questions} questions`,
  demoFormExample: (v: { questions: number }) => `Example form · ${v.questions} questions`,
  /** The demo's upload box: a visitor tries their own document. */
  demoOwnFormTitle: 'Upload your own form',
  demoOwnFormChoose: 'Choose a file',
  demoOwnFormSlow: 'Up to a minute for a long form. You can stay here while it works.',
  /** The upload screen's own words (screen only, never spoken). */
  demoBack: 'Back',
  demoOwnFormHeading: 'Put your form on the page.',
  demoOwnFormLead: 'I’ll read it, find the boxes, and fill it with you as you talk.',
  demoOwnFormDrop: 'Drop your form here',
  demoOwnFormOr: 'or',
  demoOwnFormTypes: 'A PDF, a Word document, or photos of the pages. Up to 4 MB each.',
  demoOwnFormBlank: 'A blank form only, please: nothing with a person’s details already on it. One form a day in this demo.',
  demoOwnFormBusy: 'Reading your form.',
  demoOwnFormCancel: 'Cancel',
  demoOwnFormPage: (v: { page: number; pages: number }) => `Page ${v.page} of ${v.pages}`,
  demoOwnFormReady: 'Your form is ready.',
  demoOwnFormReadyLead: (v: { pages: number }) => `I found the boxes on ${v.pages === 2 ? 'both pages' : v.pages > 2 ? `all ${v.pages} pages` : 'your form'}. I’ll ask for one at a time, and you can check each answer.`,
  demoOwnFormStart: 'Start filling',
  demoOwnFormAnother: 'Choose another file',
  demoOwnFormChoosePhone: 'Choose your form',
  demoOwnFormPhotos: 'Take photos of the pages',
  demoOwnFormTypesShort: 'A PDF, a Word document or photos. Up to 4 MB each. Blank forms only.',
  demoOwnFormTooBig: 'Files up to 4 MB each: a PDF, a Word document, or photos of the pages.',
  demoOwnFormOrderTitle: (v: { pages: number }) => (v.pages === 1 ? 'One page. Shall I read it?' : `${['Two', 'Three', 'Four', 'Five', 'Six'][v.pages - 2] ?? v.pages} pages. Is this the right order?`),
  demoOwnFormOrderLead: 'I’ll read them from first to last. Use the arrows to move a page, or drag it.',
  demoOwnFormPageN: (v: { page: number }) => `Page ${v.page}`,
  demoOwnFormEarlier: (v: { page: number }) => `Move page ${v.page} earlier`,
  demoOwnFormLater: (v: { page: number }) => `Move page ${v.page} later`,
  demoOwnFormRemove: (v: { page: number }) => `Remove page ${v.page}`,
  demoOwnFormAddPage: 'Add a page',
  demoOwnFormReadMine: 'Read my form',
  demoOwnFormSix: 'I kept the first 6 photos. A form can have up to 6 pages here.',
  demoOwnFormOrderNote: 'Up to 4 MB each. Blank pages only, please: nothing with a person’s details already on it.',
  demoOwnFormDone: (v: { questions: number }) => `Your form · ${v.questions} questions`,
  demoOwnFormSpent: 'You’ve tried your own form today. Tomorrow you can try another, or use the example form now.',
  demoOwnFormBack: 'Use the example form instead',
  demoFormSaid: 'This is one of the bank’s own forms.',
  demoNoticeForm: 'This is a demo, so nothing you typed is kept.',
  // The demo's welcome, said aloud (a real kiosk says nothing until someone starts).
  demoWelcomeSaid: 'This is a demo of the kiosk in a bank branch. You get two demos. Tap Start to begin.',
  /** Both demos spent, on the welcome (in place of Start): when they are back, and the next step. */
  demoSpent: (v: { time: string }) => `Thank you for trying Assisa. Both demos are used for now${v.time ? `, and they’ll be ready again at ${v.time}` : ''}.`,
  demoSpentNext: 'Get started with Assisa',
  demoTypeHint: 'Type your answer. Made-up details only.',
  demoHear: 'Hear Assisa say hello',
  demoHearAgain: 'Hear it again',
  // The /try welcome (screen only, never spoken): the one line under the choices, and the privacy note.
  demoTapOne: 'Tap one, and I’ll start writing.',
  demoSayOrTap: 'I’m listening. Say it, or tap one.',
  demoComplaintPaper: 'Customer Complaint Form',
  demoPrivacy: 'Use made-up details only. Your words are sent out only to be understood. We don’t keep them.',
  demoDetails: 'Your made-up details',
  demoTapToSay: 'Tap to say it',
  demoAsking: 'Assisa is asking',
  demoTapToAnswer: 'Tap to answer',
  demoNeverReal: 'Made-up details only, never real ones.',
  /** After the case: the visitor plays the bank's staff member. */
  demoToBank: 'Now see what the bank sees',
  demoToBankWaiting: 'Your refund is waiting for a staff member. In this demo, that’s you.',
  demoToBankAlone: 'Assisa has done her checks. See them the way the bank’s staff see them.',
  demoToBankForm: 'Your form is waiting at the desk. In this demo, you’re the staff member.',
  demoToBankGo: 'See what the bank sees',
  // After a form filled in on the form screen: honest about where it went.
  demoNotSent: 'Your form is confirmed on this screen only. Nothing was sent: this demo could not make a request for the bank.',
  demoMadeUpBank: 'This is a made-up bank. Nothing you entered was sent to a real one.',
  demoPrintCopy: 'Print a copy',
  demoComplete: 'Demo complete',
  demoFeedbackMatters: 'Your feedback really matters. It helps us make Assisa better for everyone.',
  demoFeedbackSkip: 'Skip',
  demoNewForm: 'New form',
  demoTurning: (v: { seconds: number }) => `Turning in ${v.seconds} s`,
  demoFinishNow: 'Finish the demo',
  /** Back from the bank's side, when the desk printed the form (no case). */
  demoToldPrint: (v: { to: string }) => `Your ID is checked${v.to}, so the staff member is printing your form for you to sign.`,
  demoFinished: 'Demo finished',
  /** In the typing box once the demo's answers are spent. */
  demoEnded: 'The demo has ended',
  demoSeeResult: 'See your result',
  demoBackToBank: 'Back to the bank’s side',

  /** The complaint form's questions in this language, by field. English uses the form's own wording
   *  (data/workflow.ts); an uploaded form always keeps the bank's wording. */
  complaintQuestions: {} as Partial<Record<string, { question?: string; simpler?: string; askFor?: string }>>,

  // ── Buttons the customer can tap (each is understood when tapped) ────
  tapSpeak: 'Speak',
  tapType: 'Type',
  tapStaff: 'Staff will type for me',
  tapPaper: 'I’d rather use the paper form',
  tapAllCorrect: 'Yes, that’s correct',
  tapSomethingWrong: 'No, something is wrong',
  tapThatsAll: 'No, that’s all',
  tapHaveComplaint: 'Yes, I have a complaint',
  tapCarryOn: 'Yes, let’s carry on',
  tapYes: 'Yes',
  tapNo: 'No',
  tapNoneToGive: 'I don’t have one',

  // ── Her recorded pieces, for "Read it to me" (features/voice/readAloud) ─
  // In Bank Privacy Mode a customer who can't read hears her own details from these: short clips of
  // Assisa's voice, recorded once (npm run voice:record -- --pieces) and joined on the tablet, so
  // nothing of hers is sent anywhere to be said. The whole set is here, in one place (Pidgin mirrors
  // it in pcm.ts). No customer detail is in any of them. They are NOT lines the outside voice may
  // say (privacy/approvedLines.ts leaves this group out), so a number said as words is never sent.
  pieces: {
    // Numbers: digits, and the words of an amount or a year.
    n0: 'zero', n1: 'one', n2: 'two', n3: 'three', n4: 'four', n5: 'five', n6: 'six', n7: 'seven', n8: 'eight', n9: 'nine',
    n10: 'ten', n11: 'eleven', n12: 'twelve', n13: 'thirteen', n14: 'fourteen', n15: 'fifteen', n16: 'sixteen', n17: 'seventeen', n18: 'eighteen', n19: 'nineteen',
    n20: 'twenty', n30: 'thirty', n40: 'forty', n50: 'fifty', n60: 'sixty', n70: 'seventy', n80: 'eighty', n90: 'ninety',
    hundred: 'hundred', thousand: 'thousand', million: 'million', billion: 'billion', and: 'and', naira: 'naira', kobo: 'kobo', double: 'double', triple: 'triple',
    // A date: "Wednesday, the twenty-fifth of November".
    day0: 'Sunday', day1: 'Monday', day2: 'Tuesday', day3: 'Wednesday', day4: 'Thursday', day5: 'Friday', day6: 'Saturday',
    m1: 'of January', m2: 'of February', m3: 'of March', m4: 'of April', m5: 'of May', m6: 'of June', m7: 'of July', m8: 'of August', m9: 'of September', m10: 'of October', m11: 'of November', m12: 'of December',
    d1: 'the first', d2: 'the second', d3: 'the third', d4: 'the fourth', d5: 'the fifth', d6: 'the sixth', d7: 'the seventh', d8: 'the eighth',
    d9: 'the ninth', d10: 'the tenth', d11: 'the eleventh', d12: 'the twelfth', d13: 'the thirteenth', d14: 'the fourteenth', d15: 'the fifteenth', d16: 'the sixteenth',
    d17: 'the seventeenth', d18: 'the eighteenth', d19: 'the nineteenth', d20: 'the twentieth', d21: 'the twenty-first', d22: 'the twenty-second', d23: 'the twenty-third', d24: 'the twenty-fourth',
    d25: 'the twenty-fifth', d26: 'the twenty-sixth', d27: 'the twenty-seventh', d28: 'the twenty-eighth', d29: 'the twenty-ninth', d30: 'the thirtieth', d31: 'the thirty-first',
    // Letters, for spelling (said by their names: "A", "B", "zed").
    A: 'A', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', H: 'H', I: 'I', J: 'J', K: 'K', L: 'L', M: 'M',
    N: 'N', O: 'O', P: 'P', Q: 'Q', R: 'R', S: 'S', T: 'T', U: 'U', V: 'V', W: 'W', X: 'X', Y: 'Y', Z: 'zed',
    hyphen: 'hyphen', apostrophe: 'apostrophe', at: 'at', dot: 'dot', underscore: 'underscore', plus: 'plus',
    gmail: 'gmail', yahoo: 'yahoo', outlook: 'outlook', hotmail: 'hotmail', icloud: 'icloud', com: 'com',
    // What each detail is, before it.
    sayPhone: 'Your phone number ends in',
    sayAccount: 'Your account number ends in',
    sayReference: 'Your transaction reference ends in',
    sayBvn: 'Your BVN ends in',
    sayNin: 'Your NIN ends in',
    sayWholeBvn: 'Your BVN is',
    sayWholeNin: 'Your NIN is',
    sayAmount: 'The amount is',
    sayDate: 'The date is',
    sayName: 'Your name is spelled',
    sayEmail: 'Your email address starts with',
    emailEnds: 'and ends',
    sayAddress: 'For your home address, please ask a member of staff.',
    isRight: 'Is that right?',
  },
}
