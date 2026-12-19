// The demo's address for an open form: /try?form=<id>. Only a form that can be built again from its ID
// alone gets one; every form gets a history entry. The rules are pure, so they run here in Node.
import { describe, expect, it } from 'vitest'
import {
  addressWithForm,
  EXAMPLE_FORM_ID,
  exampleFormDefinition,
  formInAddress,
  markOf,
  onLoad,
  onPopstate,
  REOPENS,
  reopens,
} from '../../src/features/guest/formAddress'

describe('the form in the address', () => {
  it('reads an ID that looks like one', () => {
    expect(formInAddress('?form=sample-account-opening-v1')).toBe('sample-account-opening-v1')
    expect(formInAddress('?x=1&form=a_b-9')).toBe('a_b-9')
  })

  it('refuses anything else', () => {
    expect(formInAddress('')).toBeUndefined()
    expect(formInAddress('?form=')).toBeUndefined()
    expect(formInAddress('?form=<script>')).toBeUndefined()
    expect(formInAddress('?form=a/b')).toBeUndefined()
    expect(formInAddress('?form=../etc')).toBeUndefined()
    expect(formInAddress(`?form=${'a'.repeat(81)}`)).toBeUndefined()
    expect(formInAddress(`?form=${'a'.repeat(80)}`)).toBe('a'.repeat(80))
  })

  it('sets and removes the form and keeps every other value and the prefix', () => {
    expect(addressWithForm('/try', '', 'abc')).toBe('/try?form=abc')
    expect(addressWithForm('/try', '?lang=pcm', 'abc')).toBe('/try?lang=pcm&form=abc')
    expect(addressWithForm('/try', '?lang=pcm&form=old', 'abc')).toBe('/try?lang=pcm&form=abc')
    expect(addressWithForm('/try', '?form=abc')).toBe('/try')
    expect(addressWithForm('/try', '?lang=pcm&form=abc')).toBe('/try?lang=pcm')
    expect(addressWithForm('/staff/try', '?form=abc')).toBe('/staff/try')
    expect(addressWithForm('/staff/try', '', 'abc')).toBe('/staff/try?form=abc')
  })
})

describe('which forms open again', () => {
  it('is the example only', () => {
    expect(Object.keys(REOPENS)).toEqual([EXAMPLE_FORM_ID])
    expect(reopens(EXAMPLE_FORM_ID)).toBe(true)
    for (const id of ['bank', 'txn-complaint', 'demo-form-abc123', 'constructor', '__proto__']) expect(reopens(id)).toBe(false)
  })

  it('builds the same form for the tile, a reload and Forward', () => {
    expect(JSON.stringify(REOPENS[EXAMPLE_FORM_ID]!())).toBe(JSON.stringify(exampleFormDefinition()))
  })
})

describe('what a history state says', () => {
  it('is read only when the demo wrote it', () => {
    expect(markOf(null)).toBeUndefined()
    expect(markOf('x')).toBeUndefined()
    expect(markOf({ assisaForm: '<b>' })).toBeUndefined()
    expect(markOf({ assisaForm: 'a', language: 'fr', reopens: true })).toMatchObject({ assisaForm: 'a', language: 'en', reopens: true })
    expect(markOf({ assisaForm: 'a', language: 'pcm', spent: true })).toMatchObject({ language: 'pcm', reopens: false, spent: true })
  })
})

describe('when the page loads', () => {
  const search = `?form=${EXAMPLE_FORM_ID}`

  it('opens nothing for an address with no form', () => {
    expect(onLoad({ search: '', state: null, demosLeft: 2 })).toEqual({ clean: false })
  })

  it('opens the example while a demo is left', () => {
    expect(onLoad({ search, state: null, demosLeft: 1 })).toEqual({ open: { formId: EXAMPLE_FORM_ID, language: 'en' }, clean: false })
  })

  it('does not open it with none left, and cleans the address', () => {
    expect(onLoad({ search, state: null, demosLeft: 0 })).toEqual({ clean: true })
    expect(onLoad({ search, state: { assisaForm: EXAMPLE_FORM_ID, reopens: true }, demosLeft: 0 })).toEqual({ clean: true })
  })

  it('opens it with none left when the page was reloaded on an entry already spent for that form (the same demo)', () => {
    const state = { assisaForm: EXAMPLE_FORM_ID, language: 'pcm', reopens: true, spent: true }
    expect(onLoad({ search, state, demosLeft: 0, reload: true })).toEqual({ open: { formId: EXAMPLE_FORM_ID, language: 'pcm' }, clean: false, sameDemo: true })
  })

  it('does not count a spent mark when the page was not reloaded (Back or Forward from another page is a new demo)', () => {
    const state = { assisaForm: EXAMPLE_FORM_ID, language: 'pcm', reopens: true, spent: true }
    expect(onLoad({ search, state, demosLeft: 0 })).toEqual({ clean: true })
    expect(onLoad({ search, state, demosLeft: 1 })).toEqual({ open: { formId: EXAMPLE_FORM_ID, language: 'pcm' }, clean: false })
  })

  it('a reload of an entry that is not spent (the form was finished, or never answered) needs a demo left', () => {
    const state = { assisaForm: EXAMPLE_FORM_ID, language: 'en', reopens: true }
    expect(onLoad({ search, state, demosLeft: 0, reload: true })).toEqual({ clean: true })
    expect(onLoad({ search, state, demosLeft: 1, reload: true })).toEqual({ open: { formId: EXAMPLE_FORM_ID, language: 'en' }, clean: false })
  })

  it('does not take a spent mark of another form', () => {
    expect(onLoad({ search, state: { assisaForm: 'other', spent: true }, demosLeft: 0, reload: true })).toEqual({ clean: true })
  })

  it('cleans an unknown ID and an upload-like ID', () => {
    expect(onLoad({ search: '?form=zzz', state: null, demosLeft: 2 })).toEqual({ clean: true })
    expect(onLoad({ search: '?form=demo-form-abc123', state: null, demosLeft: 2 })).toEqual({ clean: true })
    expect(onLoad({ search: '?form=txn-complaint', state: null, demosLeft: 2 })).toEqual({ clean: true })
  })

  it('takes the language from the state when it is English or Pidgin, else English', () => {
    expect(onLoad({ search, state: { assisaForm: EXAMPLE_FORM_ID, language: 'pcm' }, demosLeft: 2 }).open?.language).toBe('pcm')
    expect(onLoad({ search, state: { assisaForm: EXAMPLE_FORM_ID, language: 'en' }, demosLeft: 2 }).open?.language).toBe('en')
    expect(onLoad({ search, state: { assisaForm: EXAMPLE_FORM_ID, language: 'fr' }, demosLeft: 2 }).open?.language).toBe('en')
    expect(onLoad({ search, state: { assisaForm: EXAMPLE_FORM_ID, language: 7 }, demosLeft: 2 }).open?.language).toBe('en')
  })
})

describe('Back and Forward', () => {
  const example = `?form=${EXAMPLE_FORM_ID}`
  const exampleState = { assisaForm: EXAMPLE_FORM_ID, language: 'pcm', reopens: true }
  const complaintState = { assisaForm: 'txn-complaint', language: 'en', reopens: false }

  it('goes to the welcome when the address and the state name no form', () => {
    expect(onPopstate({ search: '', state: null, openForm: EXAMPLE_FORM_ID, demosLeft: 2 })).toEqual({ do: 'welcome', clean: false })
    expect(onPopstate({ search: '', state: null, openForm: null, demosLeft: 2 })).toEqual({ do: 'welcome', clean: false })
  })

  it('opens the example named in the address if it is not the one open, in the entry\'s language', () => {
    expect(onPopstate({ search: example, state: exampleState, openForm: null, demosLeft: 2 })).toEqual({ do: 'open', formId: EXAMPLE_FORM_ID, language: 'pcm' })
    expect(onPopstate({ search: example, state: exampleState, openForm: 'txn-complaint', demosLeft: 2 })).toEqual({ do: 'open', formId: EXAMPLE_FORM_ID, language: 'pcm' })
  })

  it('leaves the example alone when it is already the one open', () => {
    expect(onPopstate({ search: example, state: exampleState, openForm: EXAMPLE_FORM_ID, demosLeft: 0 })).toEqual({ do: 'nothing' })
  })

  it('shows the welcome, with a clean address, when the example is named but no demo is left', () => {
    expect(onPopstate({ search: example, state: exampleState, openForm: null, demosLeft: 0 })).toEqual({ do: 'welcome', clean: true })
    expect(onPopstate({ search: example, state: { ...exampleState, spent: true }, openForm: null, demosLeft: 0 })).toEqual({ do: 'welcome', clean: true })
  })

  it('forgets an entry for a form that cannot be built again when none is open (Forward after Back)', () => {
    expect(onPopstate({ search: '', state: complaintState, openForm: null, demosLeft: 2 })).toEqual({ do: 'forget' })
  })

  it('leaves that form alone when it is the one open, and shows the welcome when another is', () => {
    expect(onPopstate({ search: '', state: complaintState, openForm: 'txn-complaint', demosLeft: 2 })).toEqual({ do: 'nothing' })
    expect(onPopstate({ search: '', state: complaintState, openForm: EXAMPLE_FORM_ID, demosLeft: 2 })).toEqual({ do: 'welcome', clean: false })
  })

  it('cleans an address that names a form that does not open', () => {
    expect(onPopstate({ search: '?form=zzz', state: null, openForm: null, demosLeft: 2 })).toEqual({ do: 'welcome', clean: true })
  })

  it('does not count a spent mark on Forward: a form that was left is a new demo', () => {
    const spent = { assisaForm: 'sample-account-opening-v1', language: 'en', reopens: true, spent: true }
    const search = '?form=sample-account-opening-v1'
    // A reload of that entry is the same demo, and opens with none left.
    expect(onLoad({ search, state: spent, demosLeft: 0, reload: true }).open).toBeTruthy()
    // Forward to it, after leaving, does not.
    expect(onPopstate({ search, state: spent, openForm: null, demosLeft: 0 })).toEqual({ do: 'welcome', clean: true })
    expect(onPopstate({ search, state: spent, openForm: null, demosLeft: 1 })).toMatchObject({ do: 'open', formId: 'sample-account-opening-v1' })
  })
})
