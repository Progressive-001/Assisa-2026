// A simple one-page shop ORDER FORM (a free template, uploaded to /try on 27 Nov 2026), as the paid
// reading service describes it, made by hand to match what such a reading returns: every box in
// print order, its kind, and where the service *guessed* each box is. The guesses are a row or so
// off, as they were on the live site (the name's box over "Repeat customer", the city's over the
// email row), because the service's positions are only ever a guess. The page's own lines, boxes
// and printed words, as the browser finds them, are in orderForm.layout.json (found locally).
import type { RawForm } from '../../../src/features/forms/normalise'
import found from './orderForm.layout.json'
import type { Layout } from '../../../src/features/forms/layout'

const f = (label: string, printed: string, kind: RawForm['sections'][number]['fields'][number]['kind'], box: [number, number, number, number] | null, more: Partial<RawForm['sections'][number]['fields'][number]> = {}) => ({
  label,
  printed_text: printed,
  kind,
  who_fills: 'customer' as const,
  sensitive: 'none' as const,
  required: true,
  options: [],
  question: '',
  simpler: '',
  ask_for: null,
  only_if: null,
  page: 1,
  box: box && { x: box[0], y: box[1], w: box[2], h: box[3] },
  option_boxes: [],
  ...more,
})

export const ORDER_READING: RawForm = {
  form_name: 'ORDER FORM',
  institution: null,
  summary: 'A form to order items from a shop, with delivery and payment details.',
  readable: true,
  problems: [],
  identity_needed: false,
  identity_reason: null,
  sections: [
    {
      title: 'Customer details',
      fields: [
        f('Name', 'NAME:', 'name', [0.6, 0.06, 0.33, 0.034], { question: 'What is your full name?', simpler: 'What is your name?' }),
        f('Repeat customer', 'REPEAT CUSTOMER', 'yes_no', [0.62, 0.1, 0.05, 0.03], { question: 'Are you a repeat customer?', simpler: 'Have you ordered from us before?', option_boxes: [{ option: 'Yes', x: 0.63, y: 0.1, w: 0.03, h: 0.02 }] }),
        f('Address', 'ADDRESS:', 'address', [0.1, 0.136, 0.85, 0.034], { question: 'What is your address?', simpler: 'Where do you live?' }),
        f('City', 'CITY:', 'text', [0.08, 0.175, 0.28, 0.034], { question: 'What is your city?', simpler: 'Which city do you live in?' }),
        f('State', 'STATE:', 'text', [0.42, 0.175, 0.25, 0.034], { question: 'What is your state?', simpler: 'Which state do you live in?' }),
        f('Zip', 'ZIP:', 'text', [0.75, 0.175, 0.2, 0.034], { question: 'What is your zip code?', simpler: 'What is your postal code?', required: false }),
        f('Email or PayPal', 'EMAIL/PAYPAL:', 'email', [0.17, 0.215, 0.38, 0.034], { question: 'What is your email or PayPal address?', simpler: 'What email do you use?' }),
        f('Phone', 'PHONE:', 'phone', [0.62, 0.215, 0.34, 0.034], { question: 'What is your phone number?', simpler: 'What number can we call you on?' }),
      ],
    },
    {
      title: 'Order details',
      fields: [
        f('Order date', 'ORDER DATE:', 'date', [0.16, 0.29, 0.36, 0.034], { question: 'What is the order date?', simpler: 'What day are you ordering?' }),
        f('Ship by', 'SHIP BY:', 'date', [0.6, 0.29, 0.36, 0.034], { question: 'By what date should it be shipped?', simpler: 'When do you need it sent?' }),
        f('Order number', 'ORDER NUMBER:', 'reference', [0.19, 0.33, 0.6, 0.034], { question: 'What is the order number?', simpler: 'Do you have an order number?' }),
      ],
    },
    {
      title: 'Items',
      fields: [
        f('Item', 'ITEM', 'text', [0.04, 0.41, 0.53, 0.035], { question: 'What item would you like to order?', simpler: 'What are you buying?' }),
        f('Quantity', 'QTY', 'number', [0.58, 0.41, 0.12, 0.035], { question: 'How many do you want?', simpler: 'How many?' }),
        f('Price', 'PRICE', 'money', [0.71, 0.41, 0.12, 0.035], { question: 'What is the price?', simpler: 'How much does it cost?' }),
        f('Sub total', 'SUB TOTAL', 'money', [0.84, 0.41, 0.12, 0.035], { question: 'What is the sub total?', simpler: 'What is the total for this item?' }),
        f('Notes', 'NOTES:', 'longtext', [0.04, 0.63, 0.55, 0.08], { question: 'Any notes for your order? It’s fine to skip this.', simpler: 'Anything else we should know?', required: false }),
        f('Shipping', 'SHIPPING', 'money', [0.71, 0.63, 0.25, 0.034], { question: 'What is the shipping cost?', simpler: 'How much is delivery?' }),
        f('Discount', 'DISCOUNT', 'money', [0.71, 0.67, 0.25, 0.034], { question: 'Is there a discount?', simpler: 'How much discount?', required: false }),
        f('Tax', 'TAX', 'money', [0.71, 0.705, 0.25, 0.034], { question: 'What is the tax?', simpler: 'How much tax?' }),
        f('Payment method', 'PAYMENT METHOD:', 'choice', [0.34, 0.74, 0.6, 0.03], {
          options: ['CC', 'Cash', 'PayPal', 'Check', 'Other'],
          question: 'How will you pay: card, cash, PayPal, cheque or another way?',
          simpler: 'How will you pay?',
          option_boxes: [
            { option: 'CC', x: 0.35, y: 0.74, w: 0.03, h: 0.02 },
            { option: 'Cash', x: 0.47, y: 0.74, w: 0.03, h: 0.02 },
            { option: 'PayPal', x: 0.63, y: 0.74, w: 0.03, h: 0.02 },
            { option: 'Check', x: 0.81, y: 0.74, w: 0.03, h: 0.02 },
          ],
        }),
        f('Signature', 'SIGNATURE:', 'signature', [0.14, 0.8, 0.4, 0.03], { sensitive: 'signature' }),
        f('Total', 'TOTAL:', 'money', [0.8, 0.8, 0.15, 0.03], { question: 'What is the total?', simpler: 'How much in all?' }),
      ],
    },
    {
      title: 'For records',
      fields: [
        f('Order #', 'ORDER #:', 'reference', [0.12, 0.92, 0.35, 0.03], { who_fills: 'bank_only' }),
        f('Shipping method', 'SHIPPING METHOD:', 'text', [0.67, 0.92, 0.3, 0.03], { who_fills: 'bank_only' }),
        f('Date shipped', 'DATE SHIPPED:', 'date', [0.17, 0.955, 0.3, 0.03], { who_fills: 'bank_only' }),
        f('Shipping fee', 'SHIPPING FEE:', 'money', [0.63, 0.955, 0.3, 0.03], { who_fills: 'bank_only' }),
      ],
    },
  ],
}

/** The pages as the browser sends them: their size, and what it found on each. */
export const ORDER_PAGES = (found as { pages: { w: number; h: number; layout: Layout }[] }).pages
