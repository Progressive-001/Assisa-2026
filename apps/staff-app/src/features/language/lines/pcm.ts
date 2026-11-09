// Every line Assisa says to the customer, in Nigerian Pidgin: plain and respectful, the way a good
// bank officer would talk to a customer across the counter. The same meaning and the same safety
// rules as the English (en.ts); the values (names, amounts, dates, the form's own labels) are said as
// they are. To be checked by a native speaker before real customers hear it.
//
// How it is written (from a native speaker's corrections and research on how Pidgin is spoken; the
// full guide, with its sources, is kept privately in docs/private/Pidgin_Usage_Guide.md):
// - A feeling or state takes "dey": "I dey happy to meet you", never "I happy".
// - No English grammar words (do you, is, will, -ing): "You get the reference?", "I don write am",
//   "E go reach". A question keeps the order of a statement.
// - Name what really happened: "How much money dem comot for your account?", not "How much e be?".
// - "Please" by default, "abeg" now and then; no street words (oya, omo, how far); "una" never for one
//   person; "am" only after a verb; "never" means not yet.
// - The common spellings, which the voice reads well: dey, wey, wetin, comot, dem, make, say. Shared
//   words keep their English spelling (the, this, that, you), and no closing "o" (it can be read as a letter).

import type { EN } from './en'

export const PCM: typeof EN = {
  // ── Greeting ────────────────────────────────────────────────────────
  greeting: (v) =>
    `Good ${v.partOfDay}. My name na Assisa, the bank digital assistant. I dey here to help you, make everything easy for you. ${v.guest ? 'You wan talk or type?' : 'You wan talk, type, or make the staff help you?'}`,
  chooseHow: 'Please, you wan talk to me, type, or make the staff type for you?',
  chosePaper: 'No wahala. The staff go give you the paper form.',
  choseVoice: 'Okay, just talk to me. You fit talk anytime, even when I still dey talk. If you need small time, tap the microphone wey dey beside the typing box make e off, then tap am again when you dey ready.',
  choseText: 'Okay, type your answer, or tap one of the answers wey I put for down.',
  choseStaff: 'No problem. Just tell the staff, dem go type am for you.',
  demoNotice: 'This one na demo, so nothing go reach any bank, and we no go keep anything wey you type.',

  // ── Safety ──────────────────────────────────────────────────────────
  safety: 'Before we start, please no tell me your PIN, password, OTP, BVN or NIN at all. If the bank wan confirm who you be, the staff go do am the safe way.',
  sensitive: 'Please no tell me number like that. I don remove am, make your account dey safe.',
  offTopic: 'Sorry, that one no concern the form wey we dey fill. Please make we face the form.',
  offTopicStaff: 'If you need any other thing, the staff dey here to help you.',
  kindOfYou: 'Thank you, you dey kind.',
  misheardPhone: 'Sorry, that number no be like Nigerian phone number, so I leave am. Please talk am again slowly, or type am.',
  unclear: 'Sorry, I no hear you well. Please talk am again.',
  unclearOffer: (v) => `Noise dey here, so I fit no hear wetin you talk well. You fit type your answer for the box for down${v.guest ? '' : ', or the staff fit help you'}. Or talk am again, near the screen.`,

  // ── Name ────────────────────────────────────────────────────────────
  askName: 'Please, wetin be your name?',
  nameLabel: 'name',
  niceToMeet: (v) => `I dey happy to meet you${v.to}.`,
  nameNotCaught: 'Sorry, I no hear your name well. Please talk am again, or spell am for me.',
  nameWithLetters: (v) => `${v.name}, spelled ${v.letters}`,
  nameCheck: (v) => `Thank you. Make I confirm say I get your name well: ${v.name}. E correct? If e no correct, please spell am for me, or type am.`,
  nameHeardAgain: (v) => `Thank you. So your name na ${v.name}. E correct?`,
  nameHeardBox: (v) => `Thank you. I hear ${v.name}. E correct? If e no correct, please correct am for the box for down.`,
  nameTypedCorrected: (v) => `Thank you. I don change am to ${v.name}.`,
  spellName: 'Sorry for that one. Please spell your name for me, one letter at a time, or type am.',
  spellOrTypeName: 'Sorry for that one. Please spell your name for me, or type am.',
  nameInBox: 'Make we get am exactly right. I don put your name for the box for down. Please correct am there, then tap Send.',

  // ── Identity ────────────────────────────────────────────────────────
  identityCheck: 'The staff go quickly confirm your details for the bank system.',
  identityConfirming: 'The staff dey confirm your details. E no go take long.',
  identityBearWithMe: 'Please bear with me small. The staff dey confirm your details.',
  cantContinue: (v) => `I dey really sorry${v.to}, we no fit continue here today. The staff go help you the normal way.`,
  heldDetail: (v) => `I see your ${v.label} for the bank record. I go tell the staff make dem check am with you.`,
  heldName: 'The name wey dey the bank record no be the same. Since you don talk say e no correct, I go tell the staff make dem check am with you before we continue.',
  heldNameAgain: 'I understand. The staff go check your name with you.',
  fromRecords: (v) => `For the bank record, I see your ${v.label}${v.said ? `, ${v.said}` : ''}. E still correct?`,
  staffAddsRecords: (v) => `Thank you${v.to}. The staff go now add some details from the bank record.`,
  staffFilledIn: 'Thank you. The staff don fill that one.',
  reviewNameFirst: 'Before you confirm, the staff need to check your name with you. Please bear with dem small.',

  // ── The story (the complaint) ───────────────────────────────────────
  whatHelp: 'Wetin I fit help you with today?',
  thankYou: (v) => `Thank you${v.to}.`,
  thankYouWhatHelp: (v) => `Thank you${v.to}. Wetin I fit help you with today?`,
  tellWhatHappened: 'Now, tell me wetin happen.',
  tellInOwnWords: 'No problem. Just tell me wetin happen, the way you sabi talk am.',
  haveThat: 'Thank you, I don get am.',
  didntFollow: 'Sorry, I no too understand.',
  storyPrompt: 'Please tell me wetin happen to your money or your account. For example, “I send 20,000 naira, but e no enter.”',
  sorrySoFar: (v) => `Ah, sorry${v.to}. Wetin I don get so far na: ${v.parts}.`,
  onDate: (v) => `on ${v.date}`,
  sorryGoingThrough: (v) => `Sorry say this thing happen to you${v.to}. Make we sort am out together.`,
  means: {
    'Transfer not received': 'dem don comot the money for your account, but the person wey you send am to never receive am.',
    'Unrecognised debit': 'dem comot money for your account for something wey you no do and you no approve.',
    'Debited twice': 'dem charge you two times for one payment.',
    'ATM debited, no cash': 'dem comot the money for your account, but the ATM no pay you the cash.',
  },
  clarifyOutcome: 'Make I confirm say I understand: the money don comot for your account but e never reach the person, or e still dey your balance? Please pick the one wey fit am, or just tell me how e be.',

  // ── Asking ──────────────────────────────────────────────────────────
  formTitle: (v) => `${v.name} form`,
  letsFillIn: (v) => `Make we fill your ${v.form} together. I go ask you one question at a time.`,
  whatIsThe: (v) => `Wetin be the ${v.label}?`,
  thanks: 'Thank you.',
  okay: 'Okay.',
  thatsOkay: 'No wahala.',
  thatsOkayUnsure: (v) => `No wahala. ${v.question} If you no know am, the staff fit help you find am.`,
  didntGetThat: 'Sorry, I no hear that one well.',
  putAnotherWay: 'No problem, make I ask am another way.',
  troubleTap: 'Sorry, this one dey give me small wahala. You fit tap one of the answers for down, or the staff fit fill am for you.',
  troubleType: 'Sorry, this one dey give me small wahala. You fit type am, or the staff fit fill am for you.',
  yesOrNo: 'Sorry, na yes or no?',
  continueWithout: 'No wahala. We fit continue without am.',
  markNotKnown: 'No problem. I go mark am say we no know am for now.',
  tooLong: (v) =>
    `That one too long for the boxes for the form: na only ${v.room} letters and spaces e fit carry. ${v.address ? 'You fit give me the short version, maybe without the state?' : 'You fit give me the short version?'}`,
  staffShortens: 'Thank you. E too long for the boxes for the form, so the staff go help shorten am there.',
  sameAs: (v) => `Thank you. I don use your ${v.from} for the ${v.label}.`,
  writtenSmaller: 'E too long for the boxes for the form, so dem go write am small there.',
  staffAddsMissing: 'No wahala. The staff go help you with am before dem send the form.',
  whichWriteIn: (v) => `Which ${v.label} you want? Please tell me.`,
  whichWriteInAgain: (v) => `Sorry, I no hear that one well. Which ${v.label} you want?`,
  notedWriteIn: (v) => `Thank you. I don write ${v.detail}.`,
  staffWritesIn: 'No wahala. The staff fit write am.',

  // ── Checking what was heard ─────────────────────────────────────────
  spellEmailCheck: (v) => `Make I spell your email back to confirm: ${v.spelled}. E correct?`,
  dateHeardCheck: (v) => `Make I confirm: you talk “${v.heard}”. Na ${v.date} you mean?`,
  dateCheck: (v) => `Make I confirm: na ${v.date}?`,
  meansCheck: (v) => `Make I confirm say I understand: ${v.means} E correct?`,
  aboutCheck: (v) => `Make I confirm: na about ${v.what}?`,
  choiceCheck: (v) => `Make I confirm: na “${v.value}” you mean?`,
  endsInCheck: (v) => `Make I confirm: your ${v.label} end with ${v.digits}?`,
  onScreenCheck: (v) => `Make I confirm: the ${v.label} wey dey the screen correct?`,
  valueCheck: (v) => `Make I confirm: the ${v.label} na ${v.value}?`,
  emailChanged: 'Thank you, I don change your email address.',
  spellBack: (v) => `Make I spell am back, so you fit check: ${v.spelled}. E correct?${v.box ? ' If e no correct, please correct am for the box for down.' : ''}`,

  // ── Acknowledging an answer ─────────────────────────────────────────
  notedResolution: (v) => `${v.opener} I go write say you want make the bank ${v.shown}.`,
  notedField: (v) => `${v.opener} I don write your ${v.label}, ${v.shown}.`,
  notedFieldOnScreen: (v) => `${v.opener} I don write your ${v.label}.`,
  noted: (v) => `${v.opener} I don write ${v.shown}.`,

  // ── Examples (hints) ────────────────────────────────────────────────
  hintMoney: 'For example, “50,000 naira”.',
  hintDate: 'For example, “yesterday” or “3 October”.',
  hintPhone: 'For example, “0803 123 4567”.',
  hintAccount: 'Na your account number, e get 10 digits.',
  hintEmail: 'For example, “ada at gmail dot com”, or just talk say you no get email.',
  hintAddress: 'For example, “12 Allen Avenue, Ikeja, Lagos”.',
  hintReference: 'E dey your receipt or alert, for example “FT2345678”. Or just talk say you no get am.',
  hintName: 'For example, “Ada Eze”.',
  hintOptions: (v) => `You fit talk: ${v.options}.`,

  // ── Saying the choices aloud (the buttons under her question) ────────
  orList: (v) => {
    const gap = v.items.some((i) => i.includes(',')) ? '; ' : ', '
    return v.items.length < 2 ? (v.items[0] ?? '') : `${v.items.slice(0, -1).join(gap)}${gap}or ${v.items.at(-1)}`
  },
  choicesAre: (v) => `Na ${v.options}?`,

  // ── The live circle, in a spoken conversation ────────────────────────
  liveSpeaking: 'Assisa dey talk',
  liveListening: 'Na your turn: just talk',
  liveHearing: 'I dey listen',
  liveThinking: 'Wait small…',
  liveTapToTalk: 'Tap your picture make you talk',
  liveWaiting: 'Please wait small…',
  liveMuted: 'Microphone don off: tap the microphone icon make you talk again',
  liveResting: 'I don stop to listen: tap your picture make you talk',
  listeningRested: 'I go stop to listen for now, make I no hear other people wey dey near. Tap your picture when you dey ready to talk.',
  micTag: 'Mute',
  mute: 'Off the microphone: Assisa go stop to listen',
  unmute: 'On the microphone: Assisa go listen again',

  // ── Corrections ─────────────────────────────────────────────────────
  askYour: (v) => `No problem. Wetin be your ${v.label}?`,
  askCorrect: (v) => `No problem. Wetin be the correct ${v.label}?`,
  sorryAboutThat: 'Sorry for that one.',
  whatsTheRight: (v) => `Sorry for that one. Wetin be the correct ${v.label}?`,
  stillHave: (v) => `I still get ${v.value}. E correct?`,
  isOnScreenRight: (v) => `The ${v.label} wey dey the screen correct?`,
  tellRight: (v) => `If e no correct, please tell me the correct ${v.label}.`,
  sorryCorrectedTo: (v) => `Sorry for that one. I don correct am to ${v.value}.`,
  sorryCorrectedOnScreen: 'Sorry for that one. I don correct am. Please check am for the screen.',
  correctedThat: 'Thank you. I don correct that one.',
  correctedSeveral: (v) => `Okay. I don correct your ${v.labels}.`,
  yourDetail: (v) => `your ${v.label}`,
  alsoNoted: (v) => `I don also write ${v.what}${v.shown ? (v.masked ? `, ${v.shown}` : `: ${v.shown}`) : ''}.`,
  alsoCorrected: (v) => `I don also correct ${v.what}${v.shown ? (v.masked ? `, ${v.shown}` : ` to ${v.shown}`) : ''}.`,
  thankYouName: (v) => `Thank you, ${v.name}.`,
  notedYour: (v) => `Thank you. I don write ${v.what}${v.shown ? (v.masked ? `, ${v.shown}` : `: ${v.shown}`) : ''}.`,
  correctedName: (v) => `No problem. I don correct your name to ${v.name}.`,
  correctedThe: (v) => `No problem. I don correct the ${v.label}.`,
  correctedTheEndsIn: (v) => `No problem. I don correct the ${v.label}. Now e end with ${v.digits}.`,
  correctedTheTo: (v) => `No problem. I don correct the ${v.label} to ${v.value}.`,
  whichToCorrect: 'Which one you wan correct?',
  noProblemWhichToCorrect: 'No problem. Which one you wan correct?',
  ofCourseWhichToCorrect: 'No problem. Which one you wan correct?',
  whichToCorrectHow: 'No problem. Which one you wan correct? You fit tap am for down, or talk am, like “the email”.',
  reviewUpdated: 'I don update wetin dey your screen. Anything else wey you wan change?',
  aboutDetailIs: (v) => `The ${v.label} na ${v.value}.`,
  aboutDetailEndsIn: (v) => `The ${v.label} na the one ${v.said}.`,
  aboutDetailOnScreen: (v) => `Your ${v.label} dey the screen.`,
  anythingElseToChange: 'If e no correct, just tell me the correct one. Anything else wey you wan change?',

  // ── Read-back ───────────────────────────────────────────────────────
  thatsEverything: (v) => `Thank you${v.to}, we don reach the end. Make I read everything back to you.`,
  both: (v) => v.items.join(' and '),
  series: (v) => `${v.items.slice(0, -1).join(', ')} and ${v.items.at(-1)}`,
  readbackIs: (v) => `Your ${v.label} na ${v.value}.`,
  readbackEndsIn: (v) => `Your ${v.label} end with ${v.digits}.`,
  readbackAllAre: (v) => `Your ${v.labels}, all of dem na ${v.value}.`,
  readbackAllEndIn: (v) => `Your ${v.labels}, all of dem end with ${v.digits}.`,
  yourDetailIs: (v) => `your ${v.label} na ${v.value}`,
  yourDetailEndsIn: (v) => `your ${v.label} end with ${v.digits}`,
  endingIn: (v) => `wey end with ${v.digits}`,
  complaintReadback: (v) =>
    `${v.type}: ${v.amount}, on ${v.date}, ${v.channel}. You want make the bank ${v.resolution}. Your name na ${v.name}${v.about ? `, ${v.about}` : ''}.${v.checks ? ` ${v.checks}` : ''} Everything correct?`,
  checkOnScreen: (v) => `Please check ${v.details} for the screen.`,
  correctedItem: (v) => `the ${v.label}${v.said ? `, wey now ${v.said}` : ''}`,
  youCorrected: (v) => `You don correct ${v.details}. Please check say e correct too.`,
  isEverythingCorrect: 'Everything correct?',
  correctNow: (v) => `Thank you.${v.corrected ? ` You don correct ${v.corrected}.` : ''} Everything wey dey the screen correct now?`,
  justToConfirm: 'Make I confirm: everything wey dey the screen correct?',
  sayYesIfCorrect: 'Please talk yes if everything correct, or no if something need change.',
  confirmed: (v) => `Thank you say you confirm am${v.to}. ${v.guest ? 'For the real service, the staff go now send this one to the bank.' : 'The staff go now send this one to the bank for you.'}`,
  readAgainChanged: 'Dem change one detail, so make I read everything back again.',
  readAgainStaffChanged: 'The staff don change one detail, so make I read everything back again.',

  // ── Something else ──────────────────────────────────────────────────
  otherForm: (v) => `I understand say you wan ${v.what}${v.to}. Na only the ${v.form} I fit help with here, but the staff go help you with that one.`,
  otherComplaint: (v) => `I understand say you wan ${v.what}${v.to}. Na only transaction complaint I fit help with for now, but the staff go help you with that one.`,
  carryOnForm: (v) => `You wan continue with your ${v.form}?`,
  alsoComplaint: 'You still get complaint about any transaction?',
  haveComplaint: 'You get complaint about any transaction?',
  sayYesOrNo: 'Please talk yes or no.',
  carryOn: 'No problem. Make we continue.',
  staffHelpsOther: (v) => `No problem${v.to}. The staff go help you with that one now. Enjoy the rest of your day!`,
  bearWithMeStep: 'Please bear with me small. The staff dey finish one step.',

  // ── Sending and goodbye ─────────────────────────────────────────────
  complaint: 'complaint',
  received: (v) => `Good news${v.to}! The bank don receive your ${v.sent}. Your reference number na ${v.reference}, and the staff go write am down for you. ${v.goodbye}`,
  declined: (v) => `I dey really sorry${v.to}. The bank system no fit accept this complaint. But the staff go explain wetin go happen next.`,
  waitingForBank: (v) => `Okay, I don send am${v.to}. We dey wait make the bank confirm say dem don receive am.`,
  bankUnreachable: (v) => `I dey really sorry${v.to}, I no fit reach the bank system, so nothing don go. The staff go try again now.`,
  printing: (v) => `Your form dey print now${v.to}. Please check am well, then sign am.`,
  logged: (v) => `Thank you${v.to}. Dem don log your signed form, and your reference number na ${v.reference}. ${v.goodbye}`,
  goodbye: (v) => `Thank you well well for your patience${v.to}. Enjoy the rest of your day!`,

  // ── The branch kiosk: what Assisa says, and its screens ─────────────
  kioskHello: (v) => `Hello, my name na Assisa, the bank digital assistant. I go help you fill your ${v.form} for ${v.staff}.`,
  kioskAnyone: 'the next staff wey free',
  kioskConfirmed: (v) => `Thank you say you confirm am${v.to}. Your reference number dey the screen. Please carry am go the desk with your ID.`,
  kioskWelcome: 'You wan fill form?',
  kioskTap: 'Tap here make we start',
  kioskPromiseTalk: 'Talk or type',
  kioskPromiseLanguage: 'For your language',
  kioskPromiseCleared: 'E go clear when you finish',
  kioskLanguage: 'Choose your language',
  kioskLanguageSub: 'Assisa go talk and write am for that language.',
  kioskSoon: 'E dey come',
  kioskStaff: 'Who dey attend to you today?',
  kioskStaffSub: 'Your form go reach dem straight.',
  kioskAnyoneTitle: 'Anybody wey free',
  kioskAnyoneSub: 'The first staff wey free',
  kioskForm: 'Wetin you come do?',
  kioskFormSub: 'Choose one. You fit ask for any other thing for the desk.',
  kioskPreview: 'Na this form you go fill',
  kioskPreviewSub: 'Assisa go ask you each question and write your answers inside am. You fit watch am as e dey fill.',
  kioskFillThis: 'Fill this form',
  kioskChooseAnother: 'Choose another form',
  kioskChatTab: 'Chat',
  kioskFormTab: 'Your form',
  kioskHow: 'How you wan fill am?',
  kioskSpeak: 'Talk',
  kioskSpeakSub: 'Talk to Assisa',
  kioskType: 'Type',
  kioskTypeSub: 'You no want make people hear? Type am.',
  kioskBack: 'Back',
  kioskFor: 'For',
  kioskPrivate: 'Na only you fit see this one. E go clear as you finish.',
  kioskReference: 'Your reference number',
  kioskGoTo: 'Please go meet',
  kioskGoToDesk: 'Please go the customer service desk',
  kioskWithId: 'with your ID',
  kioskDone: 'I don finish',
  kioskClearing: (v) => `E go clear in ${v.seconds} s`,
  kioskAway: 'You still dey here?',
  kioskAwaySub: 'We don hide your form make e dey private.',
  kioskStillHere: 'I still dey here',
  kioskWiping: (v) => `E go clear in ${v.seconds} s`,
  kioskCleared: 'E don clear. E ready for the next customer.',

  complaintQuestions: {
    customerName: { question: 'Please, wetin be your name?', simpler: 'Wetin be your name?' },
    complaintType: { question: 'Okay, which one for these one be wetin happen?', simpler: 'Wetin go wrong? For example, dem comot money for your account but e no reach where e suppose go.' },
    amount: { question: 'How much money dem comot for your account?', simpler: 'How much money dem comot for your account? Talk am for naira.' },
    txnDate: { question: 'And when e happen?', simpler: 'Which day e happen? For example, yesterday, or last Monday.' },
    txnType: {
      question: 'Na transfer, card payment, ATM withdrawal, bill or airtime payment, or another thing?',
      simpler: 'Which kind transaction e be? Transfer, card payment, ATM withdrawal, bill or airtime payment, or another thing?',
    },
    channel: { question: 'Where you do the transaction?', simpler: 'You do am for mobile app, internet banking, USSD code, ATM, POS, or for branch?' },
    txnRef: {
      question: 'You get the transaction reference or session ID? If you no get am, no wahala.',
      simpler: 'You get receipt or alert wey get reference number? If yes, please read am for me. If no, just talk say no.',
      askFor: 'Okay. Please read am for me. E dey your receipt or alert, letters and numbers.',
    },
    resolution: { question: 'And wetin you want make the bank do for you?', simpler: 'Wetin you want make the bank do? Return your money, find out wetin happen, or block your card?' },
    phone: { question: 'Which phone number the bank fit use reach you, to give you update?', simpler: 'Which phone number the bank fit call you?' },
    email: {
      question: 'You get email address wey we fit use? If you no get, no wahala.',
      simpler: 'You get email? If yes, please tell me. If no, just talk say no.',
      askFor: 'Okay. Wetin be your email address?',
    },
    address: { question: 'And wetin be your house address?', simpler: 'Where you dey live? The house number, the street and the town.' },
    accountNumber: { question: 'Last one, wetin be your account number?', simpler: 'Wetin be your account number? E get 10 digits.' },
  },

  // ── Buttons the customer can tap (each is understood when tapped) ────
  tapSpeak: 'Make I talk',
  tapType: 'Make I type',
  tapStaff: 'Make the staff type for me',
  tapPaper: 'I go use the paper form',
  tapAllCorrect: 'Yes, e correct',
  tapSomethingWrong: 'No, something no correct',
  tapThatsAll: 'No, na only that',
  tapHaveComplaint: 'Yes, I get complaint',
  tapCarryOn: 'Yes, make we continue',
  tapYes: 'Yes',
  tapNo: 'No',
  tapNoneToGive: 'I no get am',
}
