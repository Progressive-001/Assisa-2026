// The pretend bank and the demo's data never show a real bank, fintech, shop or biller: every name is
// invented, like "Sandbox Bank". A real name on a demo screen reads as a claim about that company.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createPretendBank } from '../../src/features/bank/pretendBank'
import { SCENARIOS } from '../../src/features/guest/scenarios'

const REAL = [
  'GTBank', 'GTCO', 'Guaranty Trust', 'Access Bank', 'Access', 'Zenith', 'First Bank', 'FirstBank', 'UBA', 'United Bank for Africa',
  'Fidelity', 'Union Bank', 'Sterling', 'Wema', 'ALAT', 'Ecobank', 'Stanbic', 'Polaris', 'Kuda', 'Opay', 'Moniepoint', 'PalmPay',
  'FCMB', 'Keystone', 'Providus', 'Jaiz', 'Heritage', 'Unity Bank', 'Globus', 'Titan Trust', 'Carbon', 'Paga', 'VFD', 'Standard Chartered',
  'Citibank', 'Chase', 'HSBC', 'Barclays', 'Paystack', 'Flutterwave', 'Interswitch', 'Remita',
  'Shoprite', 'Spar', 'Justrite', 'Bukka Hut', 'Chicken Republic', 'Ebeano', 'Hubmart', 'Jumia', 'Konga', 'MRS',
  'MTN', 'Airtel', 'Glo', '9mobile', 'DStv', 'GOtv', 'IKEDC', 'EKEDC', 'Ikeja Electric', 'Eko Electricity',
]
// Names that are also everyday words match only as written: "MRS" is the fuel company, "Mrs" is a title.
const AS_WRITTEN = ['MRS']
const realIn = (text: string) => REAL.filter((name) => new RegExp(`(^|[^A-Za-z])${name}([^A-Za-z]|$)`, AS_WRITTEN.includes(name) ? '' : 'i').test(text))

// The demo's data, as written: the pretend bank, the demo's situations and forms, the staff demo's cases.
const DATA = [
  'src/features/bank/pretendBank.ts',
  'src/features/bank/mockBank.ts',
  'src/features/guest/scenarios.ts',
  'src/features/guest/demoForms.ts',
  'src/features/guest/kioskDemo.ts',
  'src/data/seed.ts',
  'src/data/sampleForm.ts',
  'src/data/forms.ts',
]

describe('no real company names in the pretend bank', () => {
  it('catches a real name (the check itself works)', () => {
    expect(realIn("toBank: 'GTBank'")).toEqual(['GTBank'])
    expect(realIn('SHOPRITE LEKKI')).toEqual(['Shoprite'])
    expect(realIn('MRS FILLING STATION')).toEqual(['MRS'])
    expect(realIn('your title, like Mr, Mrs or Dr')).toEqual([])
    expect(realIn('Sandbox Bank · Lagoon Bank · Harmattan Bank')).toEqual([])
  })

  it.each(DATA)('%s names no real bank, fintech, shop or biller', (file) => {
    expect(realIn(readFileSync(join(__dirname, '../..', file), 'utf8'))).toEqual([])
  })

  it('no statement line, in any account the demo can open, names one', async () => {
    const accounts = [...SCENARIOS.flatMap((s) => s.details.filter((d) => d.label === 'Account').map((d) => d.value)), ...Array.from({ length: 60 }, (_, i) => String(1000000000 + i * 7919))]
    const story = { complaintType: 'Transfer not received', amount: 23_456, txnType: 'Transfer' }
    const now = new Date(2026, 10, 20, 12).getTime()
    const shown = new Set<string>()
    for (const number of accounts) {
      const bank = createPretendBank({ story, now: () => now })
      const account = await bank.account(number)
      if (account) shown.add(account.name)
      for (const line of await bank.statement(number, now - 40 * 86_400_000, now)) {
        if (line.to) shown.add(line.to)
        if (line.toBank) shown.add(line.toBank)
        if (line.atm) shown.add(line.atm)
      }
    }
    expect(shown.size).toBeGreaterThan(20)
    expect(realIn([...shown].join(' | '))).toEqual([])
  })
})
