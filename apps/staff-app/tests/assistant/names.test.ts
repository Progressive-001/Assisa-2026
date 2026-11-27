// Names: however a customer says, spells or corrects their name, Assisa reads it right.
// From a real test: "Nwaeze David" (an Igbo surname) wasn't understood, and spelling it didn't help.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { applyTurn } from '../../src/features/request/requestOps'
import { callName, listeningHint, opening, respond } from '../../src/features/assistant/agent'
import { nameIn } from '../../src/features/assistant/understand'
import { likelyFullName, likelyName, mergeName, readName, spellOut, splitTitle, unspell } from '../../src/features/language/names'
import { nameFrom } from '../../src/features/assistant/answers'

function atName(): AssistedRequest {
  const blank = {
    id: 'AR-N', workflowId: 'txn-complaint', branch: 'Yaba', staffName: 'A. Johnson', createdAt: 0, status: 'draft', phase: 'greet', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as unknown as AssistedRequest
  const r = applyTurn(blank, opening())
  return applyTurn(r, respond(r, 'Speak'))
}
const said = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat.slice(i + 1).filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')
}
const voice = { spoken: true }

describe('the real test: Nwaeze David', () => {
  // Changed with the owner's brief of 27 Nov 2026 (§5, §6): a name is never "corrected" into a more
  // familiar one. Before, "Waeze" was silently made "Nwaeze"; now she keeps what was heard, shows it,
  // and asks for it spelled or typed. The customer's spelling then puts it right.
  it('heard as "Waeze David": kept as heard, shown, and she asks for it spelled or typed', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Waeze David', undefined, voice))
    expect(r.values.customerName?.value).toBe('Waeze David')
    expect(said(r)).toBe('I want to make sure I have your name correctly. Please spell it for me or type it on the screen.')
    expect(r.asking).toMatchObject({ key: 'customerName', mode: 'check', prefill: 'Waeze David' })
    r = applyTurn(r, respond(r, 'My surname is N, W, A, E, Z, E', undefined, voice))
    expect(r.values.customerName?.value).toBe('Nwaeze David')
    expect(said(r)).toMatch(/Nwaeze David, spelled N, W, A, E, Z, E/)
  })

  it('heard wrong, then spelled: only the wrong part changes, and it is said back', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Wise David', undefined, voice))
    r = applyTurn(r, respond(r, 'No', undefined, voice))
    expect(said(r)).toMatch(/spell your name for me, letter by letter, or type it/)
    expect(listeningHint(r).patient).toBe(true) // waits while the letters are spelled
    r = applyTurn(r, respond(r, 'My surname is N, W, A, E, Z, E', undefined, voice))
    expect(r.values.customerName?.value).toBe('Nwaeze David')
    expect(said(r)).toMatch(/So your name is Nwaeze David, spelled N, W, A, E, Z, E\. Is that right\?/)
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    expect(r.phase).toBe('identity')
  })

  it('a correction in the same breath as "no": "No, it’s N-W-A-E-Z-E"', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Waist David', undefined, voice))
    r = applyTurn(r, respond(r, 'No, it’s N-W-A-E-Z-E', undefined, voice))
    expect(r.values.customerName?.value).toBe('Nwaeze David')
    expect(r.asking).toMatchObject({ mode: 'check' })
  })
})

describe('nobody goes round in circles', () => {
  it('after two misses, the name goes in the typing box to correct', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Wise David', undefined, voice))
    r = applyTurn(r, respond(r, 'No', undefined, voice)) // miss 1: spell it
    r = applyTurn(r, respond(r, 'N W A I Z E', undefined, voice)) // misheard letter
    expect(r.values.customerName?.value).toBe('Nwaize David')
    r = applyTurn(r, respond(r, 'No', undefined, voice)) // miss 2: the box
    expect(said(r)).toMatch(/I’ve put your name in the box below/)
    expect(r.asking).toMatchObject({ key: 'customerName', prefill: 'Nwaize David' })
    // Corrected by typing: taken exactly, then on.
    r = applyTurn(r, respond(r, 'Nwaeze David'))
    expect(r.values.customerName?.value).toBe('Nwaeze David')
    expect(r.phase).toBe('identity')
  })

  it('a spoken correction after two misses is checked, with the box ready', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Wise David', undefined, voice))
    r = applyTurn(r, respond(r, 'No, my surname is Nwaize', undefined, voice)) // miss 1
    r = applyTurn(r, respond(r, 'No, N-W-A-E-Z-E', undefined, voice)) // miss 2
    expect(r.values.customerName?.value).toBe('Nwaeze David')
    expect(r.asking).toMatchObject({ mode: 'check', prefill: 'Nwaeze David' })
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    expect(r.phase).toBe('identity')
  })

  it('a typed name is taken as it is, without a check', () => {
    const r = atName()
    const t = respond(r, 'Nwaeze David')
    expect(t.values?.[0]?.value.value).toBe('Nwaeze David')
    expect(t.phase).toBe('identity')
  })
})

describe('a spelled name is read, however it is spelled', () => {
  const ways: [string, string][] = [
    ['N-W-A-E-Z-E', 'Nwaeze'],
    ['N W A E Z E', 'Nwaeze'],
    ['N, W, A, E, Z, E.', 'Nwaeze'],
    ['N. W. A. E. Z. E.', 'Nwaeze'],
    ['n w a e z e', 'Nwaeze'],
    ['N double U A E Z E', 'Nwaeze'],
    ['N, double-u, A, E, zed, E', 'Nwaeze'],
    ['N for Nigeria, W for water, A for apple, E for egg, Z for zebra, E for egg', 'Nwaeze'],
    ['N as in Nigeria W as in water A E Z E', 'Nwaeze'],
    ['N-W-A-E-Z-E D-A-V-I-D', 'Nwaeze David'],
    ['N W A E Z E, D A V I D', 'Nwaeze David'],
    ['N, W, A, E, Z, E. D, A, V, I, D.', 'Nwaeze David'],
    ['N W A E Z E space D A V I D', 'Nwaeze David'],
    ['N W A E Z E then D A V I D', 'Nwaeze David'],
    ['O-G-U-N-D-E-Y-I K-E-H-I-N-D-E', 'Ogundeyi Kehinde'],
    ['O G U N D E Y I, K E H I N D E', 'Ogundeyi Kehinde'],
  ]
  for (const [said, name] of ways) it(`"${said}" → ${name}`, () => expect(nameIn(said)).toBe(name))

  it('ordinary sentences are left alone', () => {
    expect(unspell('I sent a transfer to my brother').spelled).toEqual([])
    expect(unspell('I am at the ATM').spelled).toEqual([])
  })
})

describe('a name said in a sentence', () => {
  const ways: [string, string][] = [
    ['My name is Nwaeze David.', 'Nwaeze David'],
    ['my name is nwaeze david', 'Nwaeze David'],
    ['It is N W A E Z E, David', 'Nwaeze David'],
    ['Nwaeze, N-W-A-E-Z-E', 'Nwaeze'],
    ['Waeze, N-W-A-E-Z-E', 'Nwaeze'],
    ['Nwaeze. That’s N-W-A-E-Z-E.', 'Nwaeze'],
    ['My name is David Nwaeze. N-W-A-E-Z-E.', 'David Nwaeze'],
    ['My surname is Nwaeze and my first name is David', 'David Nwaeze'],
    ['My first name is David, my surname is Nwaeze', 'David Nwaeze'],
    ['First name David, middle name Chukwuemeka, surname Nwaeze', 'David Chukwuemeka Nwaeze'],
    ['I’m Oluwaseun Adébáyọ̀', 'Oluwaseun Adébáyọ̀'],
    ['Ogundeyi, Kehinde.', 'Ogundeyi Kehinde'],
  ]
  for (const [said, name] of ways) it(`"${said}" → ${name}`, () => expect(nameIn(said)).toBe(name))
})

describe('putting one part of the name right', () => {
  const fix = (now: string, said: string) => mergeName(now, readName(said)!)
  it('a spelled part replaces the part it sounds like', () => {
    expect(fix('Waeze David', 'N-W-A-E-Z-E')).toBe('Nwaeze David')
    expect(fix('David Waeze', 'N W A E Z E')).toBe('David Nwaeze')
  })
  it('"my surname is …" changes only the surname', () => {
    expect(fix('David Waeze', 'My surname is N-W-A-E-Z-E')).toBe('David Nwaeze')
    expect(fix('David', 'my surname is Nwaeze')).toBe('David Nwaeze')
  })
  it('"my first name is …" changes only the first name', () => {
    expect(fix('Dave Nwaeze', 'No, my first name is David')).toBe('David Nwaeze')
  })
  it('a whole new name replaces the old one', () => {
    expect(fix('Waeze David', 'Nwaeze David')).toBe('Nwaeze David')
  })
})

describe('a sound listening often drops is put back', () => {
  it('the "N" that starts many Igbo names', () => {
    expect(likelyName('Waeze')).toBe('Nwaeze')
    expect(likelyName('Gozi')).toBe('Ngozi')
    expect(likelyName('Wankwo')).toBe('Nwankwo')
  })
  it('one letter off in a long name', () => {
    expect(likelyName('Okonkwor')).toBe('Okonkwo')
  })
  it('names it doesn’t know are kept as heard', () => {
    expect(likelyName('Adams')).toBe('Adams')
    expect(likelyName('Daniels')).toBe('Daniels')
    expect(likelyName('Zikoranachidimma')).toBe('Zikoranachidimma')
  })
})

describe('the name is spelled back, so it can be checked by ear', () => {
  it('spells the parts that need it, never a common English name or a title', () => {
    expect(spellOut('Nwaeze David')).toBe('N, W, A, E, Z, E')
    expect(spellOut('Olamiposi Oyerinde')).toBe('O, L, A, M, I, P, O, S, I, then O, Y, E, R, I, N, D, E')
    expect(spellOut('Chief Okafor')).toBe('O, K, A, F, O, R')
    expect(spellOut('Mary John')).toBe('')
  })

  it('drops tone marks and says Hausa hooked letters as plain letters', () => {
    expect(spellOut('Ìkẹyìn')).toBe('I, K, E, Y, I, N')
    expect(spellOut('Ɗanjuma')).toBe('D, A, N, J, U, M, A')
  })

  it('a spoken name is said back with its letters; a plain English name without', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Olamiposi', undefined, voice))
    expect(said(r)).toMatch(/your name right: Olamiposi, spelled O, L, A, M, I, P, O, S, I\. Is that correct\?/)
    r = atName()
    r = applyTurn(r, respond(r, 'My name is Mary John', undefined, voice))
    expect(said(r)).toMatch(/your name right: Mary John\. Is that correct\?/)
  })

  it('a typed name is still taken as typed, with nothing said back', () => {
    const r = atName()
    const t = respond(r, 'Olamiposi')
    expect(t.values?.[0]?.value.value).toBe('Olamiposi')
    expect(t.say.join(' ')).not.toMatch(/spelled/)
  })
})

describe('how many tries the name took is recorded, never the name', () => {
  const recorded = (r: AssistedRequest) => r.audit.filter((e) => e.action === 'Name confirmed')

  it('right first time', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Nwaeze David', undefined, voice))
    expect(recorded(r)).toHaveLength(0) // not until the customer says yes
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    expect(recorded(r)).toMatchObject([{ actor: 'Assisa assistant', detail: 'Said back and confirmed first time' }])
  })

  it('right after one correction', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Wise David', undefined, voice))
    r = applyTurn(r, respond(r, 'No', undefined, voice))
    r = applyTurn(r, respond(r, 'My surname is N, W, A, E, Z, E', undefined, voice))
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    expect(recorded(r).map((e) => e.detail)).toEqual(['Confirmed after 1 correction'])
  })

  it('typed in the box after two misses', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Wise David', undefined, voice))
    r = applyTurn(r, respond(r, 'No', undefined, voice))
    r = applyTurn(r, respond(r, 'N W A I Z E', undefined, voice))
    r = applyTurn(r, respond(r, 'No', undefined, voice))
    r = applyTurn(r, respond(r, 'Nwaeze David'))
    expect(recorded(r).map((e) => e.detail)).toEqual(['Typed by the customer after 2 corrections'])
  })

  it('typed from the start', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Nwaeze David'))
    expect(recorded(r).map((e) => e.detail)).toEqual(['Typed by the customer'])
  })

  it('the record holds no part of the name', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Nwaeze David', undefined, voice))
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    const line = JSON.stringify(recorded(r))
    expect(line).not.toMatch(/nwaeze|david/i)
  })
})

describe('a title said with the name is kept apart from it', () => {
  it('takes the title off the front, and only when a name follows', () => {
    expect(splitTitle('Chief Nwaeze')).toEqual({ name: 'Nwaeze', title: 'Chief' })
    expect(splitTitle('Alhaji Musa Ibrahim')).toEqual({ name: 'Musa Ibrahim', title: 'Alhaji' })
    expect(splitTitle('Dr. Adebayo')).toEqual({ name: 'Adebayo', title: 'Dr' })
    expect(splitTitle('Chief')).toEqual({ name: 'Chief' })
  })

  it('Prince, Eze and Igwe are often the name itself, so they stay', () => {
    expect(splitTitle('Prince Adebayo')).toEqual({ name: 'Prince Adebayo' })
    expect(splitTitle('Eze Nwosu')).toEqual({ name: 'Eze Nwosu' })
    expect(splitTitle('Igwe Okafor')).toEqual({ name: 'Igwe Okafor' })
  })

  it('the form gets the name; Assisa still addresses the customer by the title', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Chief Emeka Okafor', undefined, voice))
    expect(r.values.customerName).toMatchObject({ value: 'Emeka Okafor', title: 'Chief' })
    expect(said(r)).toMatch(/your name right: Emeka Okafor, spelled E, M, E, K, A, then O, K, A, F, O, R\. Is that correct\?/)
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    expect(callName(r.values)).toBe('Chief Okafor')
  })

  it('a typed name loses the title from the name too, and keeps it to address them', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Mrs Ngozi Okeke'))
    expect(r.values.customerName).toMatchObject({ value: 'Ngozi Okeke', title: 'Mrs' })
    expect(callName(r.values)).toBe('Mrs Okeke')
  })
})

describe('a name heard as two words, or with a hyphen, is put back together', () => {
  it('joins the parts that make a known name', () => {
    expect(likelyFullName('Ade Bayo')).toBe('Adebayo')
    expect(likelyFullName('Ade Bayo Johnson')).toBe('Adebayo Johnson')
    expect(likelyFullName('Ola-Oluwa')).toBe('Olaoluwa')
    expect(likelyFullName('Chukwu Emeke')).toBe('Chukwuemeka') // and the slip at the end
  })

  it('two names that are each a name already stay two names', () => {
    expect(likelyFullName('Ada Eze')).toBe('Ada Eze')
    expect(likelyFullName('Emeka Eze')).toBe('Emeka Eze')
    expect(likelyFullName('Nwaeze David')).toBe('Nwaeze David')
  })

  // Changed with the owner's brief of 27 Nov 2026: a heard "Ade Bayo" is no longer joined into
  // "Adebayo" by itself; she asks for it spelled or typed. A typed name is taken as it is.
  it('a heard name that may be one name is kept as heard and asked about; a typed one is the customer’s own', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Ade Bayo', undefined, voice))
    expect(r.values.customerName?.value).toBe('Ade Bayo')
    expect(said(r)).toMatch(/Please spell it for me or type it on the screen/)
    r = atName()
    r = applyTurn(r, respond(r, 'Ade Bayo'))
    expect(r.values.customerName?.value).toBe('Ade Bayo')
  })
})

describe('a whole name spelled as one word replaces every part it covers', () => {
  const spell = (letters: string) => readName(letters)!

  it('heard as two words, spelled as one', () => {
    expect(mergeName('Ola Miposi', spell('O-L-A-M-I-P-O-S-I'))).toBe('Olamiposi')
    expect(mergeName('Ola Miposi David', spell('O-L-A-M-I-P-O-S-I'))).toBe('Olamiposi David')
  })

  it('a spelling of one part still puts right that part only', () => {
    expect(mergeName('Waeze Chukwu', spell('N-W-A-E-Z-E'))).toBe('Nwaeze Chukwu')
    expect(mergeName('Wise David', spell('N-W-A-E-Z-E'))).toBe('Nwaeze David')
    expect(mergeName('Wise Ada', spell('N-W-A-E-Z-E'))).toBe('Nwaeze Ada')
  })

  it('in the conversation: "No", then the whole name spelled', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'My name is Ola Miposi', undefined, voice))
    r = applyTurn(r, respond(r, 'No', undefined, voice))
    r = applyTurn(r, respond(r, 'O-L-A-M-I-P-O-S-I', undefined, voice))
    expect(r.values.customerName?.value).toBe('Olamiposi')
  })
})

describe('the capitals a name arrives in (a shout across the hall, a keyboard)', () => {
  // A name said aloud reaches Assisa in any case at all. The form, the read-back and her own voice
  // all want the name as it would be written on a card.
  it('a shouted or scrambled name is written properly, and said properly', () => {
    for (const [heard, name] of [
      ['ADAEZE OKAFOR', 'Adaeze Okafor'],
      ['adAEze oKAfor', 'Adaeze Okafor'],
      ['ADA EZE', 'Ada Eze'],
      ['adaeze', 'Adaeze'],
      ['ỌLÁYÍNKÁ ADÉYẸMÍ', 'Ọláyínká Adéyẹmí'],
      ["O'BRIEN KELECHI", "O'Brien Kelechi"],
      ['ADEBAYO-ESHO KEHINDE', 'Adebayo-Esho Kehinde'],
    ]) {
      expect(nameFrom(heard), heard).toBe(name)
    }
  })

  it('a name written its own way is kept exactly as it is', () => {
    for (const name of ['McDonald Obi', 'MacAulay Ada', 'deVere Eze', "O'Brien Kelechi", 'Ọláyínká Adéyẹmí', 'Adebayo-Esho Kehinde']) {
      expect(nameFrom(name), name).toBe(name)
    }
  })

  it('in the conversation: a shouted name is said back properly', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'ADAEZE OKAFOR', undefined, voice))
    expect(r.values.customerName?.value).toBe('Adaeze Okafor')
    expect(said(r)).toMatch(/Adaeze Okafor, spelled A, D, A, E, Z, E/)
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    expect(r.values.customerName?.value).toBe('Adaeze Okafor')
  })
})

describe('a part of the name they already have, said again', () => {
  // "My surname is Okafor" while checking "Adaeze Okafor" used to leave her with "Okafor" — the
  // first name gone — or with "Okafor Okafor".
  it('changes nothing, and drops no part of the name', () => {
    for (const again of ['My surname is Okafor', 'My name is Okafor', 'my name is Adaeze']) {
      let r = atName()
      r = applyTurn(r, respond(r, 'Adaeze Okafor', undefined, voice))
      r = applyTurn(r, respond(r, again, undefined, voice))
      expect(r.values.customerName?.value, again).toBe('Adaeze Okafor')
    }
  })

  it('a different surname puts right only the surname', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Adaeze Okafor', undefined, voice))
    r = applyTurn(r, respond(r, 'My surname is Nwosu', undefined, voice))
    expect(r.values.customerName?.value).toBe('Adaeze Nwosu')
  })

  // The demo's own path: the name confirmed, the conversation moved on, then a part of the name
  // put right. "My surname is Nwosu" used to give "Adaeze Okafor Nwosu", the old surname kept.
  it('a part put right after the name was confirmed replaces that part', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Adaeze Okafor', undefined, voice))
    r = applyTurn(r, respond(r, 'Yes', undefined, voice))
    const atStory = applyTurn(r, respond(r, 'I sent 5,000 naira and it did not arrive', undefined, voice))
    const changed = applyTurn(atStory, respond(atStory, 'My surname is Nwosu', undefined, voice))
    expect(changed.values.customerName?.value).toBe('Adaeze Nwosu')
    // Said again with the same surname there: nothing to change, and nothing dropped.
    const again = applyTurn(atStory, respond(atStory, 'My surname is Okafor', undefined, voice))
    expect(again.values.customerName?.value).toBe('Adaeze Okafor')
  })

  it('the whole name said again is still the same name', () => {
    let r = atName()
    r = applyTurn(r, respond(r, 'Adaeze Okafor', undefined, voice))
    r = applyTurn(r, respond(r, 'It is Adaeze Okafor', undefined, voice))
    expect(r.values.customerName?.value).toBe('Adaeze Okafor')
    expect(said(r)).toMatch(/I still have Adaeze Okafor/)
  })
})
