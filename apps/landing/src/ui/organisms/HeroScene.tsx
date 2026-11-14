import { Avatar, Badge, Field, Stage, type Act } from './stageshow/kit'
import { useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  FileText,
  Globe2,
  LockKeyhole,
  LogOut,
  Mic,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  ShieldCheck,
  Sun,
  UserRound,
  Volume2,
} from 'lucide-react'

type Screen = 'welcome' | 'reason' | 'situation' | 'conversation' | 'form' | 'review' | 'handoff' | 'staff' | 'feedback' | 'result'
type Language = 'English' | 'Pidgin'
type FieldKey = 'customerName' | 'amount' | 'transactionDate' | 'transcript'
type Layout = 'wide' | 'compact'

type Scene = {
  screen: Screen
  language: Language
  moneyProblem: boolean
  scenarioSelected: boolean
  customerName: string
  amount: string
  transactionDate: string
  transcript: string
  complaintType: string
  transactionType: string
  channel: string
  resolution: string
  focused: FieldKey | null
  confirmed: boolean
  refundApproved: boolean
}

const INITIAL: Scene = {
  screen: 'welcome',
  language: 'Pidgin',
  moneyProblem: false,
  scenarioSelected: false,
  customerName: '',
  amount: '',
  transactionDate: '',
  transcript: '',
  complaintType: '',
  transactionType: '',
  channel: '',
  resolution: '',
  focused: null,
  confirmed: false,
  refundApproved: false,
}

const POSTER: Scene = {
  ...INITIAL,
  screen: 'result',
  language: 'Pidgin',
  moneyProblem: true,
  scenarioSelected: true,
  customerName: 'Adaeze Okafor',
  amount: '₦18,500',
  transactionDate: 'Monday',
  transcript: 'I pay 18,500 naira for supermarket on Monday, and dem charge me two times.',
  complaintType: 'Debited twice',
  transactionType: 'Card payment',
  channel: 'POS terminal',
  resolution: 'Investigate and explain',
  confirmed: true,
  refundApproved: true,
}

const SCENARIOS = [
  { id: 'transfer', amount: '₦250,000', en: 'My transfer didn’t arrive', pcm: 'My transfer no reach' },
  { id: 'twice', amount: '₦18,500', en: 'I was charged twice', pcm: 'Dem charge me two times' },
  { id: 'atm', amount: '₦20,000', en: 'The ATM didn’t give me cash', pcm: 'ATM no give me money' },
  { id: 'unknown', amount: '₦45,000', en: 'Money I don’t recognise', pcm: 'Money comot for my account' },
]

const COMPLAINT_OPTIONS = [
  'Unrecognised debit',
  'Debited twice',
  'Transfer not received',
  'ATM debited, no cash',
  'Something else',
]
const TRANSACTION_OPTIONS = ['Transfer', 'Card payment', 'ATM withdrawal', 'Bill or airtime payment', 'Other']
const CHANNEL_OPTIONS = ['Mobile app', 'Internet banking', 'USSD', 'ATM', 'POS terminal', 'Branch', 'Not sure']
const RESOLUTION_OPTIONS = ['Refund or reverse it', 'Investigate and explain', 'Block my card and investigate']
const COMPLAINT_LINE = 'I pay 18,500 naira for supermarket on Monday, and dem charge me two times.'

async function typeField(act: Act<Scene>, key: FieldKey, target: string, value: string) {
  await act.set({ focused: key })
  await act.move(target, { duration: 340 })
  await act.click()
  await act.type(key, value, { interval: 19 })
  await act.set({ focused: null })
}

async function playDemo(act: Act<Scene>) {
  act.mark('welcome')
  await act.wait(420)
  await act.move('language-pcm', { duration: 420 })
  await act.click()
  await act.set({ language: 'Pidgin' })
  await act.wait(260)
  await act.move('start-pcm', { duration: 380 })
  await act.click()
  await act.set({ screen: 'reason' })

  act.mark('choose-complaint')
  await act.wait(650)
  await act.move('money-problem', { duration: 430 })
  await act.click()
  await act.set({ screen: 'situation', moneyProblem: true })

  act.mark('choose-situation')
  await act.wait(620)
  await act.move('scenario-twice', { duration: 420 })
  await act.click()
  await act.set({ scenarioSelected: true })
  act.mark('scenario-selected')
  await act.wait(950)

  await act.set({ screen: 'conversation' })
  act.mark('voice-conversation')
  await act.wait(460)
  if (act.layout === 'compact') {
    await act.move('open-form', { duration: 360 })
    await act.click()
    await act.set({ screen: 'form' })
  }

  await typeField(act, 'customerName', 'field-name', 'Adaeze Okafor')
  await act.set({ complaintType: 'Debited twice', transactionType: 'Card payment', channel: 'POS terminal', resolution: 'Investigate and explain' })
  if (act.layout === 'compact') {
    await act.move('back-to-chat', { duration: 360 })
    await act.click()
    await act.set({ screen: 'conversation' })
  }
  await typeField(act, 'transcript', 'speech-line', COMPLAINT_LINE)
  if (act.layout === 'compact') {
    await act.move('open-form', { duration: 360 })
    await act.click()
    await act.set({ screen: 'form' })
  } else {
    await act.set({ screen: 'form' })
  }
  act.mark('whole-form')
  await act.wait(1500)
  await act.scroll('form-scroll', 'field-amount', { duration: 360, offset: 28 })
  await typeField(act, 'amount', 'field-amount', '₦18,500')
  await typeField(act, 'transactionDate', 'field-date', 'Monday')
  await act.scroll('form-scroll', 0, { duration: 360 })
  act.mark('form-filling')
  await act.wait(1200)

  await act.move('back-to-chat', { duration: 360 })
  await act.click()
  await act.set({ screen: 'conversation' })

  await act.set({ screen: 'review' })
  act.mark('read-back')
  await act.wait(900)
  await act.move('confirm-yes', { duration: 420 })
  await act.click()
  await act.set({ confirmed: true, screen: 'handoff' })
  act.mark('customer-confirmed')
  await act.wait(800)
  await act.move('bank-go', { duration: 420 })
  await act.click()
  await act.set({ screen: 'staff' })
  act.mark('bank-staff')
  await act.wait(850)
  await act.move('approve-refund', { duration: 440 })
  await act.click()
  await act.set({ refundApproved: true })
  act.mark('refund-approved')
  await act.wait(650)
  await act.move('back-to-customer', { duration: 420 })
  await act.click()
  await act.set({ screen: 'feedback' })
  act.mark('customer-result')
  await act.wait(700)
  await act.move('skip-result', { duration: 400 })
  await act.click()
  await act.set({ screen: 'result' })
  act.mark('demo-complete')
  await act.wait(2200)
  await act.move('start-again', { duration: 380 })
  await act.click()
  await act.set(INITIAL)
  await act.move('cursor-rest', { duration: 380 })
  act.mark('loop-reset')
  await act.wait(420)
}

function TopBar({ scene, compact }: { scene: Scene; compact: boolean }) {
  const welcome = scene.screen === 'welcome'
  return (
    <header className="as-topbar">
      <div className="as-brand">
        <span className="as-brand-mark">A</span>
        <span className="as-brand-name"><strong>Sandbox Bank</strong><small>Assisa</small></span>
        <Badge className="as-demo-pill" tone="neutral">Demo</Badge>
      </div>
      {welcome ? (
        <div className="as-top-actions">
          <span className="as-time">Sat 14 Nov · 19:37</span>
          <span className="as-tool"><LogOut size={14} /><span>Exit</span></span>
        </div>
      ) : (
        <div className="as-top-actions">
          <span className="as-language">{scene.language}</span>
          <span className="as-tool"><Volume2 size={14} /><span>{compact ? 'Sound' : 'Sound on'}</span></span>
          <span className="as-tool"><RotateCcw size={13} /><span>{compact ? 'Restart' : 'Start over'}</span></span>
          <span className="as-tool"><LogOut size={14} /><span>Exit</span></span>
        </div>
      )}
    </header>
  )
}

function FlowPill() {
  return (
    <p className="as-flow-pill">
      <span><b>1</b>Be the customer</span>
      <ArrowRight size={14} aria-hidden="true" />
      <span><b>2</b>Then the bank’s staff</span>
    </p>
  )
}

function Wave({ small = false, count = 13 }: { small?: boolean; count?: number }) {
  return (
    <span className={`as-wave${small ? ' is-small' : ''}`} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <i key={index} style={{ animationDelay: `${index * -67}ms` }} />)}
    </span>
  )
}

function Welcome({ scene }: { scene: Scene }) {
  const isPidgin = scene.language === 'Pidgin'
  return (
    <div className="as-welcome">
      <div className="as-welcome-grid">
        <div className="as-welcome-copy">
          <FlowPill />
          <h1 data-target="welcome-heading">
            <span className="as-greeting">Good evening.</span>
            <br />
            {isPidgin ? 'My name na ' : 'I’m '}
            <mark>Assisa</mark>.
            <br />
            {isPidgin ? 'You wan fill form?' : 'Need to fill a form?'}
          </h1>
          <div className="as-welcome-voice">
            <span className="as-voice-mark">A</span>
            <span className="as-voice-dots" aria-hidden="true">
              {Array.from({ length: 7 }, (_, index) => <i key={index} />)}
            </span>
            <span className="as-welcome-avatar" aria-hidden="true"><UserRound size={20} /></span>
            <span className="as-welcome-sound"><Volume2 size={16} aria-hidden="true" /></span>
          </div>
          <div className="as-start-row">
            <span className="as-start-button" data-target="start-pcm">
              {isPidgin ? 'Make we start for Pidgin' : 'Start in English'}
              <ArrowRight size={20} aria-hidden="true" />
            </span>
          </div>
          <div className="as-language-row">
            <div className="as-language-options">
              <span className={`as-language-choice${!isPidgin ? ' is-selected' : ''}`} data-target="language-en">English</span>
              <span className={`as-language-choice${isPidgin ? ' is-selected' : ''}`} data-target="language-pcm">Pidgin</span>
            </div>
            <span className="as-coming-languages">
              <Globe2 size={13} aria-hidden="true" />
              Yoruba · Igbo · Hausa
              <small>E DEY COME</small>
            </span>
          </div>
          <ul className="as-promises">
            <li><Mic size={15} aria-hidden="true" />Talk or type</li>
          </ul>
          <p className="as-privacy">Use made-up details only. We don’t save your conversation, but what you say is sent to OpenAI to be understood.</p>
        </div>
        <div className="as-welcome-art">
          <div className="as-art-sheet as-art-back" />
          <div className="as-art-said">
            <span className="as-art-avatar" aria-hidden="true"><UserRound size={17} /></span>
            <strong>Savings</strong>
          </div>
          <div className="as-art-sheet">
            <div className="as-art-heading"><span /><div><i /><i /></div></div>
            <div className="as-art-field"><small>Full name</small><span>Kehinde Ogundeyi</span></div>
            <div className="as-art-grid">
              <div className="as-art-field"><small>Phone number</small><span>0803 123 4567</span></div>
              <div className="as-art-field"><small>Date of birth</small><span>12/03/1990</span></div>
            </div>
            <div className="as-art-field">
              <small>Type of account</small>
              <div className="as-art-choices">
                <span><i>✓</i>Savings</span>
                <span><i />Current</span>
              </div>
            </div>
            <div className="as-art-lines"><i /><i /><i /></div>
          </div>
          <div className="as-art-assisa">
            <span>A</span>
            <Wave small count={5} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Prompt({ children, active = false }: { children: ReactNode; active?: boolean }) {
  return (
    <div className={`as-prompt${active ? ' is-active' : ''}`}>
      <span className="as-rail-avatar">A</span>
      <span>{children}</span>
    </div>
  )
}

function ScenarioPicker({ scene }: { scene: Scene }) {
  if (!scene.moneyProblem) {
    return (
      <div className="as-thread as-reason-thread">
        <div className="as-timeline-line" aria-hidden="true" />
        <Prompt active>Wetin you come do?</Prompt>
        <div className="as-reason-choice" data-target="money-problem">
          <span className="as-choice-icon"><FileText size={17} /></span>
          <span><strong>Money wahala</strong><small>Transfer, card or ATM</small></span>
          <ArrowRight size={16} aria-hidden="true" />
        </div>
        <div className="as-other-choice">
          <span className="as-choice-icon is-muted"><FileText size={17} /></span>
          <span><strong>One of the bank’s forms</strong><small>Example form · made-up details</small></span>
        </div>
      </div>
    )
  }

  if (scene.scenarioSelected) {
    return (
      <div className="as-thread as-selected-thread">
        <div className="as-timeline-line" aria-hidden="true" />
        <Prompt>Wetin you come do?</Prompt>
        <div className="as-answer-pill"><FileText size={14} />Money wahala<span><Pencil size={11} />Change</span></div>
        <Prompt>Which situation wey we make up you wan play?</Prompt>
        <div className="as-answer-pill"><FileText size={14} />Dem charge me two times<span><Pencil size={11} />Change</span></div>
        <div className="as-situation-card">
          <div className="as-card-amount">₦18,500</div>
          <p>For Monday you pay ₦18,500 for supermarket with your card, and dem remove the money two times.</p>
          <small>Use the made-up details below as Assisa asks.</small>
        </div>
        <div className="as-form-intro">
          <Prompt>This na your form. I go fill am with you as we dey talk.</Prompt>
        </div>
      </div>
    )
  }

  return (
    <div className="as-thread as-scenario-thread">
      <div className="as-timeline-line" aria-hidden="true" />
      <Prompt>Wetin you come do?</Prompt>
      <div className="as-answer-pill"><FileText size={14} />Money wahala<span><Pencil size={11} />Change</span></div>
      <Prompt active>Which situation wey we make up you wan play?</Prompt>
      <div className="as-scenarios">
        {SCENARIOS.map((scenario) => (
          <div
            key={scenario.id}
            className="as-scenario"
            data-target={scenario.id === 'twice' ? 'scenario-twice' : undefined}
          >
            <span className="as-amount">{scenario.amount}</span>
            <strong>{scene.language === 'Pidgin' ? scenario.pcm : scenario.en}</strong>
          </div>
        ))}
      </div>
      <div className="as-own-words">
        <span className="as-own-icon"><Pencil size={15} /></span>
        <span><strong>Make I talk am my own way</strong><small>Any money problem, with made-up details</small></span>
      </div>
    </div>
  )
}

function ChoiceList({ values, selected }: { values: string[]; selected: string }) {
  return (
    <div className="as-choice-list">
      {values.map((value) => (
        <span className={`as-choice${selected === value ? ' is-selected' : ''}`} key={value}>
          <i aria-hidden="true">{selected === value && <Check size={8} />}</i>
          {value}
        </span>
      ))}
    </div>
  )
}

function FormSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="as-form-section">
      <h3>{label}</h3>
      {children}
    </section>
  )
}

function BankForm({ scene, formOnly }: { scene: Scene; formOnly: boolean }) {
  const privateValuesAvailable = !!scene.customerName
  const field = (label: string, value: string, target?: string, key?: FieldKey, wide = false, tall = false) => (
    <Field
      className={`as-paper-field${wide ? ' as-paper-field-wide' : ''}${tall ? ' is-tall' : ''}`}
      label={label}
      value={value}
      focused={key !== undefined && scene.focused === key}
      typing={key !== undefined && scene.focused === key}
      box={target ? { 'data-target': target } : undefined}
    />
  )
  return (
    <div className={`as-form-side${formOnly ? ' is-form-only' : ''}`}>
      {formOnly ? (
        <div className="as-form-screen-head">
          <span className="as-form-label"><FileText size={13} />YOUR FORM · FILLING IN AS WE TALK</span>
          <span className="as-back-button" data-target="back-to-chat"><ChevronLeft size={14} />Back to Assisa</span>
        </div>
      ) : (
        <div className="as-form-label"><FileText size={13} />YOUR FORM</div>
      )}
      <div className="as-form-scroll ss-scroll" data-target="form-scroll">
        <div className={`as-form-paper${formOnly ? ' is-form-only' : ''}`}>
          <header className="as-paper-head">
            <div>
              <p><strong>Sandbox Bank Plc</strong> <span>(synthetic)</span></p>
              <h2>Customer complaint form</h2>
              <small>Transaction complaint · Demo</small>
            </div>
            <div className="as-bank-reference"><span>Bank reference</span><small>For bank use</small><b /></div>
          </header>
          <FormSection label="A. Customer details">
            <div className="as-field-grid">
              {field('Customer name', scene.customerName, 'field-name', 'customerName', true)}
              {field('Account number', privateValuesAvailable ? '•••• •••• 7891' : '')}
              {field('Phone number', privateValuesAvailable ? '•••• •••• 0142' : '')}
              {field('Email address (optional)', '', undefined, undefined, true)}
              {field('Home address', privateValuesAvailable ? '••••••••••' : '', undefined, undefined, true)}
            </div>
          </FormSection>
          <FormSection label="B. Complaint details">
            <div className="as-form-question">
              <span>What happened</span>
              <ChoiceList values={COMPLAINT_OPTIONS} selected={scene.complaintType} />
            </div>
            <div className="as-field-grid as-detail-fields">
              {field('Transaction date', scene.transactionDate, 'field-date', 'transactionDate')}
              {field('Amount', scene.amount, 'field-amount', 'amount')}
            </div>
            <div className="as-form-question">
              <span>Type of transaction</span>
              <ChoiceList values={TRANSACTION_OPTIONS} selected={scene.transactionType} />
            </div>
            <div className="as-form-question">
              <span>Where it happened</span>
              <ChoiceList values={CHANNEL_OPTIONS} selected={scene.channel} />
            </div>
            <div className="as-field-grid">
              {field('Transaction reference / session ID (optional)', '', undefined, undefined, true)}
              {field("What happened, in the customer's words", scene.transcript, undefined, undefined, true, true)}
            </div>
          </FormSection>
          <FormSection label="C. What the customer would like">
            <div className="as-form-question">
              <span>What the customer wants</span>
              <ChoiceList values={RESOLUTION_OPTIONS} selected={scene.resolution} />
            </div>
          </FormSection>
          <FormSection label="D. Declaration">
            <p className="as-declaration-text">I confirm that the information above is correct.</p>
            <p className={`as-declaration-status${scene.confirmed ? ' is-confirmed' : ''}`}>
              {scene.confirmed ? '✓ Confirmed by the customer on screen' : 'Not yet confirmed by the customer'}
            </p>
          </FormSection>
          <FormSection label="For bank use">
            <div className="as-field-grid as-bank-use-grid">
              {field('Received by', 'Guest demo')}
              {field('Identity check', scene.refundApproved ? 'Verified' : '')}
            </div>
          </FormSection>
          <footer className="as-form-foot">
            <span>Prepared with Assisa · {scene.confirmed ? 'confirmed by customer on screen' : 'not yet confirmed'} · Draft ID DEMO-001</span>
            <small>PROTOTYPE · synthetic data · not a real bank form.</small>
          </footer>
        </div>
      </div>
    </div>
  )
}

function VoiceStatus({ label = 'Assisa is listening' }: { label?: string }) {
  return (
    <div className="as-voice-status" data-speaking="true">
      <span className="as-voice-mark">A</span>
      <Wave small />
      <Avatar className="as-customer-avatar" name="Adaeze Okafor" tone="ios" size={30} />
      <span className="as-speaking-label">{label}</span>
    </div>
  )
}

function FormPreview({ scene }: { scene: Scene }) {
  return (
    <div className="as-form-preview">
      <span className="as-preview-paper">
        <i />
        <b>{scene.customerName || 'Customer complaint form'}</b>
        <i />
        <i className="is-short" />
      </span>
      <span className="as-preview-text">Your form, filling in as we talk</span>
      <span className="as-preview-action" data-target="open-form"><FileText size={13} />See the whole form</span>
    </div>
  )
}

function Conversation({ scene, compact }: { scene: Scene; compact: boolean }) {
  if (scene.screen === 'review') {
    return (
      <div className="as-conversation-content as-review-content">
        <div className="as-chat-head"><span className="as-chat-avatar">A</span><span><b>Assisa assistant</b><small>Speaking in Pidgin</small></span></div>
        <div className="as-review-card">
          <p className="as-review-title">Please check your complaint well</p>
          <dl>
            <div><dt>What happened</dt><dd>Debited twice</dd></div>
            <div><dt>Amount</dt><dd>₦18,500</dd></div>
            <div><dt>Transaction date</dt><dd>Monday</dd></div>
            <div><dt>Type of transaction</dt><dd>Card payment</dd></div>
            <div><dt>Where it happened</dt><dd>POS terminal</dd></div>
            <div><dt>Phone number</dt><dd>•••• •••• 0142</dd></div>
          </dl>
          <p className="as-review-check">E correct?</p>
        </div>
        <div className="as-customer-reply" data-target="confirm-yes"><Check size={15} />Yes, everything is correct</div>
        <VoiceStatus label="Your turn to answer" />
      </div>
    )
  }

  if (scene.screen === 'handoff') {
    return (
      <div className="as-conversation-content as-handoff-content">
        <div className="as-chat-head"><span className="as-chat-avatar">A</span><span><b>Assisa assistant</b><small>Complaint confirmed</small></span></div>
        <div className="as-case-status"><span className="as-status-icon"><ShieldCheck size={17} /></span><span><b>Complaint confirmed</b><small>Assisa has prepared a refund for the staff member to approve.</small></span></div>
        <div className="as-handoff-card">
          <p>Now see wetin the bank dey see</p>
          <span>Your refund dey wait for staff. For this demo, na you be the staff.</span>
          <span className="as-primary-action" data-target="bank-go">See wetin the bank dey see<ArrowRight size={15} /></span>
        </div>
        <VoiceStatus label="Your form is ready" />
      </div>
    )
  }

  return (
    <div className="as-conversation-content">
      <div className="as-chat-head"><span className="as-chat-avatar">A</span><span><b>Assisa assistant</b><small>{scene.transcript ? 'Listening…' : 'Speaking…'}</small></span></div>
      <div className="as-chat-thread">
        <div className="as-message as-assistant-message"><span className="as-message-avatar">A</span><span>Abeg, tell me your name.</span></div>
        {scene.customerName && <div className="as-message as-customer-message"><span>My name na {scene.customerName}.</span></div>}
        <div className="as-message as-assistant-message"><span className="as-message-avatar">A</span><span>Wetin happen with the money?</span></div>
        <div className="as-message as-customer-message as-transcript" data-target="speech-line">
          <span>{scene.transcript || 'Tap to hear the made-up complaint…'}</span>
          <small><Mic size={11} /> Pidgin · synthetic voice</small>
        </div>
      </div>
      {compact && <FormPreview scene={scene} />}
      <div className="as-demo-details">
        <span className="as-details-icon"><LockKeyhole size={13} /></span>
        <span><b>Made-up details</b><small>Private details stay masked on this screen</small></span>
        <span className="as-details-button">Details</span>
      </div>
      <VoiceStatus label={scene.transcript ? 'Assisa is understanding' : 'Assisa is listening'} />
    </div>
  )
}

function ConversationWorkspace({ scene, layout }: { scene: Scene; layout: Layout }) {
  const isFormOnly = scene.screen === 'form'
  const hasForm = layout === 'wide' && (scene.screen === 'situation' || scene.screen === 'conversation' || scene.screen === 'review' || scene.screen === 'handoff')
  if (scene.screen === 'reason' || scene.screen === 'situation') {
    return (
      <div className={`as-workspace${hasForm ? ' has-form' : ''}${layout === 'compact' ? ' is-compact' : ''}`}>
        <section className="as-conversation">
          <ScenarioPicker key={`${scene.screen}-${scene.scenarioSelected}`} scene={scene} />
          <VoiceStatus label={scene.screen === 'reason' ? 'Your turn to choose' : 'Choose a made-up situation'} />
        </section>
        {hasForm && <BankForm scene={scene} formOnly={false} />}
        {layout === 'compact' && scene.screen === 'situation' && <FormPreview scene={scene} />}
      </div>
    )
  }

  return (
    <div className={`as-workspace${hasForm ? ' has-form' : ''}${layout === 'compact' ? ' is-compact' : ''}${isFormOnly ? ' form-only' : ''}`}>
      {!isFormOnly && (
        <section className="as-conversation">
          <Conversation scene={scene} compact={layout === 'compact'} />
        </section>
      )}
      {(hasForm || isFormOnly) && <BankForm scene={scene} formOnly={isFormOnly} />}
    </div>
  )
}

function StaffView({ scene }: { scene: Scene }) {
  return (
    <section className="as-staff-view">
      <div className="as-staff-bar">
        <span className="as-staff-mark">A</span>
        <span className="as-staff-brand"><b>Staff view</b><small>Sandbox Bank · the desk</small></span>
        <span className="as-staff-role"><i />You’re the staff member</span>
        <span className="as-staff-tools">
          <span><Sun size={13} aria-hidden="true" /></span>
          <span><RotateCcw size={13} aria-hidden="true" /></span>
        </span>
      </div>
      <div className="as-staff-scroll">
        <div className="as-staff-content">
          <div className="as-staff-hero">
            <p>NOW SEE WHAT THE BANK SEES</p>
            <h1>You’re the bank’s staff member now</h1>
            <span>Adaeze filled in a complaint at the kiosk, and has walked over to your desk.</span>
            <div className="as-staff-assisa"><span>A</span><span><b>Assisa</b>The ID is checked. Approve the refund I prepared, or choose “I’ll handle it”. Either way, I’ll tell Adaeze.</span></div>
          </div>
          <ol className="as-staff-steps">
            <li className="is-done">
              <span className="as-step-number"><Check size={14} /></span>
              <div><h2>Check Adaeze’s ID</h2><p className="as-step-done"><Check size={13} />Verified by the bank’s check</p></div>
            </li>
            <li className={scene.refundApproved ? 'is-done' : 'is-current'}>
              <span className="as-step-number">{scene.refundApproved ? <Check size={14} /> : '2'}</span>
              <div>
                <h2>Approve the refund Assisa prepared</h2>
                <div className="as-case-card">
                  <div className="as-case-card-head"><span>What Assisa checked, and found</span><Badge tone={scene.refundApproved ? 'success' : 'neutral'}>{scene.refundApproved ? 'Approved' : 'Needs your approval'}</Badge></div>
                  <p><b>Debited twice</b><span>₦18,500 · Card payment · Monday</span></p>
                  <ul><li><Check size={12} />Account checked</li><li><Check size={12} />Statement checked</li><li><Check size={12} />Duplicate debit found</li></ul>
                  {scene.refundApproved ? (
                    <p className="as-approved-message"><Check size={14} />Refund approved at the desk</p>
                  ) : (
                    <span className="as-approve-button" data-target="approve-refund">Approve refund (example)<ArrowRight size={14} /></span>
                  )}
                </div>
              </div>
            </li>
            <li className={scene.refundApproved ? 'is-current' : ''}>
              <span className="as-step-number">3</span>
              <div><h2>Back to Adaeze</h2><p className="as-step-note">{scene.refundApproved ? 'Assisa tells her what happened, aloud, on the kiosk.' : 'Once you’ve checked the ID and approved the refund.'}</p>
                {scene.refundApproved && <span className="as-back-customer" data-target="back-to-customer"><ChevronLeft size={14} />Back to the customer</span>}
              </div>
            </li>
          </ol>
          <p className="as-audit">The audit trail · 4 entries <span>›</span></p>
        </div>
      </div>
    </section>
  )
}

function EndOverlay({ feedback }: { feedback: boolean }) {
  if (feedback) {
    return (
      <div className="as-overlay">
        <div className="as-end-card as-feedback-card">
          <p className="as-end-step">STEP 1 OF 2</p>
          <Badge tone="success">Demo complete</Badge>
          <h2>Done! One quick question first.</h2>
          <p>It helps us make Assisa better. Your result is next.</p>
          <div className="as-ratings"><span>Easy</span><span>Okay</span><span>Hard</span></div>
          <span className="as-skip-result" data-target="skip-result">Skip to your result<ArrowRight size={14} /></span>
        </div>
      </div>
    )
  }
  return (
    <div className="as-overlay">
      <div className="as-end-card as-result-card">
        <span className="as-result-avatar"><Check size={28} /></span>
        <Badge tone="success">Demo complete</Badge>
        <h2>Your money is back.</h2>
        <p>At the kiosk, you explained the double charge in Pidgin. Assisa filled the form and checked it with you. At the desk, you checked the ID and approved the ₦18,500 refund.</p>
        <div className="as-result-ticket"><span>Example result</span><b>Refund approved · ₦18,500</b><small>From a pretend bank, with made-up accounts</small></div>
        <p className="as-result-cta">Now picture it in your banking halls, with your own forms, staff and customers.</p>
        <span className="as-get-started" data-target="get-started">Get started with Assisa<ArrowRight size={16} /></span>
        <span className="as-back-demo" data-target="start-again">Back to the kiosk · Start again</span>
      </div>
    </div>
  )
}

function ScreenContent({ scene, layout }: { scene: Scene; layout: Layout }) {
  if (scene.screen === 'welcome') return <Welcome scene={scene} />
  if (scene.screen === 'staff') return <StaffView scene={scene} />
  if (scene.screen === 'feedback' || scene.screen === 'result') {
    return (
      <div className="as-end-background">
        <div className="as-muted-conversation"><span>A</span><i /><i /><i /></div>
        <EndOverlay feedback={scene.screen === 'feedback'} />
      </div>
    )
  }
  return <ConversationWorkspace key={scene.screen} scene={scene} layout={layout} />
}

export default function HeroScene() {
  const [paused, setPaused] = useState(false)
  return (
    <figure
      className="assisa-demo"
      role="group"
      aria-label="Stageshow walkthrough of Assisa’s customer-to-bank complaint flow."
    >
      <Stage
        width={1120}
        height={640}
        compact={{ below: 600, width: 358, height: 760 }}
        theme="light"
        initial={INITIAL}
        poster={POSTER}
        script={playDemo}
        play="loop"
        paused={paused}
        cursor={{ at: 'cursor-rest', idle: 800, ripple: true }}
        accent="#d8f000"
        className="as-demo-stage"
      >
        {(scene, _rect, layout) => (
          <div className={`as-kiosk${scene.screen === 'staff' ? ' is-staff' : ''}`} data-screen={scene.screen}>
            {scene.screen === 'welcome' && <span className="as-cursor-rest" data-target="cursor-rest" aria-hidden="true" />}
            {scene.screen !== 'staff' && <TopBar scene={scene} compact={layout === 'compact'} />}
            <ScreenContent scene={scene} layout={layout} />
          </div>
        )}
      </Stage>
      <div className="as-demo-controls">
        <button type="button" aria-pressed={paused} onClick={() => setPaused((value) => !value)}>
          {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          {paused ? 'Resume demo' : 'Pause demo'}
        </button>
      </div>
      <figcaption className="as-alt">A scripted, synthetic walkthrough of Assisa’s customer-to-bank complaint flow. No real bank or customer data is used.</figcaption>
    </figure>
  )
}
