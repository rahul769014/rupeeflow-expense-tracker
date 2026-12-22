import { rupeesToPaise } from '../utils/money.js';

const INTENT_PATTERNS = Object.freeze({
  purchaseAssistant: [/\bafford(?:able|ability)?\b/i, /\b(?:buy|buying|purchase)\b/i,
    /\bcan\s+i\s+spend\b.*\bon\b/i],
  spendingInsights: [/\b(?:spend|spent|spending|expenses?|expense\s+category|category\s+spending)\b/i],
  monthlyReview: [/\bmonthly\s+(?:review|summary|overview)\b/i, /\breview\s+(?:my\s+)?(?:month|this\s+month)\b/i,
    /\bhow\s+did\s+i\s+do\s+(?:this\s+month)?\b/i],
  budgetPlanner: [/\b(?:budget|spending\s+limit|monthly\s+limit|spending\s+cap)\b/i],
  savingsPlanner: [/\b(?:save|saving|savings|savings\s+goal)\b/i],
  monthlyRemaining: [/\b(?:money\s+(?:(?:is|do\s+i\s+have)\s+)?left|left\s+over|left|remaining|remain|balance|available\s+money)\b/i],
});

const AMOUNT_TOKEN = /(?:(₹|rs\.?|inr)\s*)?([-+]?\d[\d,]*(?:\.\d+)?)(?:\s*(rupees?|inr)\b)?/gi;
const CONTEXTUAL_AMOUNT = /(?:for|worth|cost(?:s)?|price|priced|budget(?:\s+(?:of|at|is|to|should\s+be))?|limit(?:\s+(?:of|is|to|should\s+be))?|save|saving|goal(?:\s+(?:of|is|to))?|target(?:\s+(?:of|is|to))?|spend(?:ing)?|buy|purchase)\s*$/i;
const MONTH_COUNT = /\b(?:in|within|over|for)\s+(\d{1,3})\s+months?\b/i;
const NON_AMOUNT_SUFFIX = /^\s*months?\b/i;
const UNSUPPORTED_AMOUNT_SUFFIX = /^\s*(?:k|l|lakhs?|crores?)\b/i;
const PURCHASE_COMPARISON = /\b(?:compare|comparison|versus|vs\.?|alternative|options?)\b/i;

function groupingIsValid(integer) {
  if (!integer.includes(',')) return /^\d+$/.test(integer);
  return /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/.test(integer);
}

function parseAmountText(value) {
  const unsigned = value.replace(/^[+-]/, '');
  const [integer, fraction] = unsigned.split('.');
  if (!groupingIsValid(integer) || (fraction !== undefined && (fraction.length < 1 || fraction.length > 2)) || /^[+-]/.test(value)) {
    return { valid: false };
  }
  try { return { valid: true, amountPaise: rupeesToPaise(value.replaceAll(',', '')) }; }
  catch { return { valid: false }; }
}

function extractAmounts(question) {
  const found = [];
  for (const match of question.matchAll(AMOUNT_TOKEN)) {
    const [token, prefix, amountText, suffix] = match;
    const start = match.index ?? 0;
    const end = start + token.length;
    const after = question.slice(end);
    if (!prefix && !suffix) {
      if (NON_AMOUNT_SUFFIX.test(after)) continue;
      if (!CONTEXTUAL_AMOUNT.test(question.slice(Math.max(0, start - 40), start))) continue;
    }
    if (UNSUPPORTED_AMOUNT_SUFFIX.test(after) || /^[\d,.]/.test(after)) { found.push({ valid: false }); continue; }
    found.push(parseAmountText(amountText));
  }
  return found;
}

function clarification(reason, question) {
  return { status: 'clarification', reason, clarifyingQuestion: question };
}

export function detectMoneyGuideIntent(question) {
  if (typeof question !== 'string' || !question.trim()) return clarification('unsupported_question',
    'Ask about spending, money left, a monthly review, a budget, savings, or whether a purchase fits.');
  const cleanQuestion = question.trim();
  if (/\b(?:last|previous)\s+month\b|\blast year\b/i.test(cleanQuestion)) {
    return clarification('unsupported_period', 'This question flow checks the current month. Use Spending Reports for another period.');
  }

  let matchedIntents = Object.entries(INTENT_PATTERNS).filter(([, patterns]) => patterns.some(pattern => pattern.test(cleanQuestion)))
    .map(([intent]) => intent);
  const amounts = extractAmounts(cleanQuestion);
  if (PURCHASE_COMPARISON.test(cleanQuestion) && amounts.length === 2 && matchedIntents.length === 0) {
    matchedIntents = ['purchaseAssistant'];
  }
  const amountOptionsWithOr = amounts.length === 2 && /\bor\b/i.test(cleanQuestion) &&
    matchedIntents.every(intent => ['purchaseAssistant', 'monthlyRemaining', 'spendingInsights'].includes(intent));
  const purchaseComparisonPhrase = PURCHASE_COMPARISON.test(cleanQuestion) || amountOptionsWithOr;
  if (matchedIntents.includes('purchaseAssistant') && purchaseComparisonPhrase) {
    matchedIntents = matchedIntents.filter(intent => ['purchaseAssistant', 'monthlyRemaining', 'spendingInsights'].includes(intent));
  }
  if (matchedIntents.length !== 1) return clarification(matchedIntents.length ? 'ambiguous_intent' : 'unsupported_question',
    matchedIntents.length
      ? 'I found more than one kind of question. Ask about one topic at a time: a purchase, spending, money left, a budget, savings, or a monthly review.'
      : 'I can help with purchase affordability, recorded spending, money left, a monthly budget, savings goals, or a monthly review. Which would you like?');

  const intent = matchedIntents[0];
  const tool = intent === 'monthlyRemaining' ? 'monthlyReview' : intent;
  if (amounts.some(amount => !amount.valid)) return clarification('invalid_amount',
    'I could not read that amount safely. Enter one positive amount, for example ₹1,50,000 or ₹1,50,000.50.');
  const hasPurchaseComparison = tool === 'purchaseAssistant' && purchaseComparisonPhrase;
  if (hasPurchaseComparison && amounts.length < 2) return clarification('missing_comparison_amount',
    'Please enter both purchase prices so I can compare the estimated amount left after each option.');
  if (amounts.length > 1 && (!hasPurchaseComparison || amounts.length !== 2)) return clarification('ambiguous_amount',
    'I found more than one amount. For a purchase comparison, include exactly two different prices and ask which option fits better.');
  if (hasPurchaseComparison && amounts.length === 2 && amounts[0].amountPaise === amounts[1].amountPaise) return clarification('same_comparison_amount',
    'Those prices are the same. Enter two different purchase amounts to compare them.');

  const needsAmount = ['purchaseAssistant', 'budgetPlanner', 'savingsPlanner'].includes(tool);
  const amountPaise = amounts[0]?.amountPaise;
  const comparisonAmountPaise = hasPurchaseComparison && amounts.length === 2 ? amounts[1].amountPaise : undefined;
  if (needsAmount && amountPaise === undefined) {
    const prompts = {
      purchaseAssistant: 'What is the purchase price? Include one amount, for example ₹1,50,000.',
      budgetPlanner: 'What monthly spending limit should I check? For example, ₹25,000.',
      savingsPlanner: 'What total savings goal should I check? Include one amount, for example ₹50,000.',
    };
    return clarification('missing_amount', prompts[tool]);
  }

  let months;
  if (tool === 'savingsPlanner') {
    const match = cleanQuestion.match(MONTH_COUNT);
    months = match ? Number(match[1]) : undefined;
    if (!Number.isInteger(months) || months < 1 || months > 120) return clarification('missing_or_invalid_timeline',
      'How many months do you want to use? Choose a whole number from 1 to 120.');
  }
  if (!needsAmount && amountPaise !== undefined) return clarification('unexpected_amount',
    'This question type does not need an amount. Ask about your recorded totals, or choose Budget Planner or Purchase Assistant to check an amount.');

  return { status: 'recognized', intent, tool, ...(amountPaise === undefined ? {} : { amountPaise }),
    ...(comparisonAmountPaise === undefined ? {} : { comparisonAmountPaise }),
    ...(months === undefined ? {} : { months }) };
}
