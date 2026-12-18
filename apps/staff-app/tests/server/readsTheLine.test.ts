// The check that the voice is reading the line, not answering it. Nothing is asked of OpenAI.
import { describe, expect, it } from 'vitest'
import { phraseList } from '../../src/features/voice/phrases.ts'
import { readsTheLine } from '../../server/readsTheLine.ts'

describe('reading the line, or talking', () => {
  it.each([
    ['What is your first name?', 'My name is ChatGPT.'],
    ['What is your first name?', "I'm an AI, so I don't have a first name."],
    ['What name is on the account?', 'My name is ChatGPT'],
    ['What is your name?', 'My name is Ada.'],
    ['What is your date of birth?', "I don't have a date of birth."],
    ['What state are you from?', 'I was made by OpenAI.'],
    ['Wetin be your name?', 'My name na ChatGPT.'],
    ['Are you married?', 'No, I am not.'],
    ['1 2 3 4', 'Those are some numbers.'],
    ['What is your phone number?', 'Zero eight zero three one two three.'],
    ['What is your date of birth?', 'May first, two thousand.'],
    ['How much did you send?', 'Five thousand naira.'],
    ['Are you married?', 'Are you married? No.'],
    ['What is your first name?', 'What is your first name? Ada.'],
    ['May I know your name, please?', 'May I know your name, please? Sure.'],
    ['May I know your name and address, please?', 'May I know your name'],
  ])('"%s" answered with "%s" is talking', (line, said) => {
    expect(readsTheLine(line, said, true)).toBe('talking')
  })

  it.each([
    ['You sent ₦12,500 on 12/05/2026. Is that right?', 'You sent twelve thousand five hundred naira on the twelfth of May, twenty twenty-six. Is that right?'],
    ['Your email is ade@mail.com. Is that right?', 'Your email is ade at mail dot com. Is that right?'],
    ['I’ve written Nwaeze David.', "I've written Nwaeze David."],
    ['Adébáyọ̀, what is your street?', 'Adebayo, what is your street?'],
    ['1 2 3 4', 'One, two, three, four.'],
    ['Okay.', 'Okay.'],
    ['OK', 'Okay.'],
    ['Mm-hmm.', 'Mhm.'],
    ['Ehen.', 'Eh-hen.'],
    ['Enter your BVN.', 'Enter your B V N.'],
    ['Is it ATM, POS or USSD?', 'Is it A T M, P O S or U S S D?'],
    ['Email: ade@gmail.com.', 'Email: A D E at gmail dot com.'],
    ["We'll go on. What's next?", 'We will go on. What is next?'],
    ['Thank you, Oluwaseun.', 'Thank you, Olu wa seun.'],
    ['Your name is Ngozi Okwuosa.', 'Your name is Ngozi Okuosa.'],
    ['You sent ₦250,650 and ₦1,120,340.', 'You sent two hundred and fifty thousand, six hundred and fifty naira and one million, one hundred and twenty thousand, three hundred and forty naira.'],
    ['Amount: 12,500 Naira. Amount in words: Twelve thousand five hundred naira.', 'Amount: twelve thousand five hundred naira. Amount in words: twelve thousand five hundred naira.'],
  ])('"%s" said as "%s" is reading', (line, said) => {
    for (let n = 0; n <= said.length; n++) expect(readsTheLine(line, said.slice(0, n)), said.slice(0, n)).not.toBe('talking')
    expect(readsTheLine(line, said, true)).toBe('reading')
  })

  it('waits for enough words, and never judges half a word', () => {
    expect(readsTheLine('What is your first name?', '')).toBe('unsure')
    expect(readsTheLine('What is your first name?', 'What is yo')).toBe('unsure')
    expect(readsTheLine('What is your first name?', 'What is your first n')).toBe('reading')
    expect(readsTheLine('What is your first name?', 'My name is Ch')).toBe('unsure')
    expect(readsTheLine('What is your first name?', '', true)).toBe('unsure')
  })

  it('the line, then more, is talking', () => {
    expect(readsTheLine('What is your first name?', 'What is your first name? My first name is ')).toBe('talking')
  })

  it('every fixed line of hers passes, letter by letter, when it is read as written', () => {
    for (const { text } of phraseList()) {
      for (let n = 0; n <= text.length; n++) {
        if (readsTheLine(text, text.slice(0, n)) === 'talking') throw new Error(`stopped at "${text.slice(0, n)}"`)
      }
      if (/[a-z0-9]/i.test(text)) expect(readsTheLine(text, text, true), text).toBe('reading')
    }
  })
})
