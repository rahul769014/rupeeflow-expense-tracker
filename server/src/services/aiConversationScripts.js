export const AI_CONVERSATION_SCRIPTS = Object.freeze({
  'student-monthly-review': Object.freeze({
    title: 'Monthly review',
    description: 'Review the fictional student’s month and spending habits.',
    scenario: Object.freeze({ fictional: true, tool: 'spendingInsights', period: 'month_to_date',
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000, averageMonthlySurplusPaise: 1400000,
      previousIncomePaise: 4800000, previousExpensesPaise: 3100000,
      categoryBreakdown: Object.freeze([
        Object.freeze({ category: 'food', expensePaise: 1600000 }),
        Object.freeze({ category: 'housing', expensePaise: 1000000 }),
        Object.freeze({ category: 'transport', expensePaise: 600000 }),
      ]) }),
    turns: Object.freeze([
      Object.freeze({ id: 'opening', question: 'For this fictional student, which spending area is largest and worth reviewing first?',
        contextAfter: 'In the fictional example, the earlier response identified food as the largest recorded spending area.' }),
      Object.freeze({ id: 'followup', question: 'Why does that matter for the money left this month?' }),
    ]),
  }),
  'expense-reduction': Object.freeze({
    title: 'Reduce flexible expenses',
    description: 'Explore practical spending changes while protecting essentials.',
    scenario: Object.freeze({ fictional: true, tool: 'spendingInsights', period: 'month_to_date',
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
      previousIncomePaise: 4800000, previousExpensesPaise: 3100000,
      categoryBreakdown: Object.freeze([
        Object.freeze({ category: 'food', expensePaise: 1600000, previousExpensePaise: 1400000 }),
        Object.freeze({ category: 'housing', expensePaise: 1000000, previousExpensePaise: 1000000 }),
        Object.freeze({ category: 'transport', expensePaise: 600000, previousExpensePaise: 700000 }),
      ]) }),
    turns: Object.freeze([
      Object.freeze({ id: 'expense-reduction-review', question: 'For this fictional student, what are two practical ways to reduce flexible spending while protecting housing, food needs and transport? Use the recorded category pattern to suggest where to start. Do not calculate or state amounts.',
        contextAfter: 'The previous answer suggested practical, low-risk ways to review the fictional student’s flexible spending.' }),
      Object.freeze({ id: 'expense-reduction-followup', question: 'Based on your previous suggestions, which one small change would be easiest to try first, and how could the student tell next month whether it helped? Do not calculate or state amounts.' }),
    ]),
  }),
  'purchase-decisions': Object.freeze({
    title: 'Purchase decision',
    description: 'Think through a planned purchase and upcoming essential costs.',
    scenario: Object.freeze({ fictional: true, tool: 'purchaseAssistant', period: 'planned_purchase',
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
      upcomingExpensesPaise: 200000, plannedPurchasePaise: 1500000, whatIf: Object.freeze({ plannedPurchasePaise: 500000 }) }),
    turns: Object.freeze([
      Object.freeze({ id: 'purchase-decision-review', question: 'For this fictional student, what should they check before deciding whether to make the planned purchase? Consider the backend-calculated money left after upcoming recorded costs. Do not calculate or state amounts.',
        contextAfter: 'The previous answer reviewed the fictional planned purchase against the remaining amount and recorded upcoming costs.' }),
      Object.freeze({ id: 'purchase-decision-followup', question: 'Considering that advice, what is a sensible next step if the purchase would leave too little room for essentials? Keep the answer practical and do not state amounts.' }),
    ]),
  }),
  'savings-planning': Object.freeze({
    title: 'Savings plan',
    description: 'Plan a realistic savings goal using the fictional recorded pace.',
    scenario: Object.freeze({ fictional: true, tool: 'savingsPlanner', period: 'savings_goal',
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
      savingsTargetPaise: 5000000, months: 5, averageMonthlySurplusPaise: 1400000, whatIf: Object.freeze({ months: 7 }) }),
    turns: Object.freeze([
      Object.freeze({ id: 'savings-plan-review', question: 'For this fictional student, suggest a practical way to approach the savings goal using the backend-calculated monthly target and recent recorded pace. Mention how to protect essential costs. Do not calculate or state amounts.',
        contextAfter: 'The previous answer compared the fictional savings goal with its backend-calculated monthly target and recent pace.' }),
      Object.freeze({ id: 'savings-plan-followup', question: 'Based on your previous plan, what should the student adjust if their essential costs rise or the monthly target feels too difficult? Keep it realistic and do not state amounts.' }),
    ]),
  }),
  'budget-planning': Object.freeze({
    title: 'Budget planning',
    description: 'Compare a fictional monthly limit with recorded spending.',
    scenario: Object.freeze({ fictional: true, tool: 'budgetPlanner', period: 'month_to_date',
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
      monthlyLimitPaise: 4000000, whatIf: Object.freeze({ monthlyLimitPaise: 3500000 }) }),
    turns: Object.freeze([
      Object.freeze({ id: 'budget-plan-review', question: 'For this fictional student, how does recorded spending compare with the monthly limit, and what should they review first? Do not calculate or state amounts.',
        contextAfter: 'The previous answer compared the fictional monthly limit with recorded spending.' }),
      Object.freeze({ id: 'budget-plan-followup', question: 'Considering the earlier budget advice, what should the student check before choosing the lower limit? Do not calculate or state amounts.' }),
    ]),
  }),
  'monthly-summary': Object.freeze({
    title: 'Monthly financial review',
    description: 'Review the fictional month and compare the previous period.',
    scenario: Object.freeze({ fictional: true, tool: 'monthlyReview', period: 'month_to_date',
      incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
      previousIncomePaise: 4800000, previousExpensesPaise: 3100000 }),
    turns: Object.freeze([
      Object.freeze({ id: 'monthly-summary-review', question: 'For this fictional student, what does the monthly review show about income, spending and money left compared with the previous period? Do not calculate or state amounts.',
        contextAfter: 'The previous answer reviewed the fictional student’s monthly cash flow and the previous period.' }),
      Object.freeze({ id: 'monthly-summary-followup', question: 'Based on that review, which change should the student investigate first and what information would help explain it? Do not calculate or state amounts.' }),
    ]),
  }),
});
export const AI_CONVERSATION_SCRIPT_IDS = Object.freeze(Object.keys(AI_CONVERSATION_SCRIPTS));
export const AI_CONVERSATION_PROVIDER_SCENARIO = AI_CONVERSATION_SCRIPTS['student-monthly-review'].scenario;
// Fixed developer-authored fixture for the separately approved controlled Gemini verification.
// It is not accepted or selected by the public/internal chat API.
export const AI_CONVERSATION_VERIFICATION_SCRIPT = Object.freeze({
  scenario: Object.freeze({ fictional: true, tool: 'purchaseAssistant', period: 'planned_purchase',
    incomePaise: 5000000, expensesPaise: 3200000, remainingPaise: 1800000,
    upcomingExpensesPaise: 200000, plannedPurchasePaise: 500000,
    whatIf: Object.freeze({ plannedPurchasePaise: 1500000 }) }),
  turns: Object.freeze([
    Object.freeze({ question: 'For the fictional student, compare the ₹5,000 and ₹15,000 purchase options after the scheduled ₹2,000 bill. Which leaves a larger post-purchase amount, and what does that comparison imply?' }),
    Object.freeze({ question: 'Considering that comparison, how would the more expensive option affect the student’s cushion, and what should they check before deciding?' }),
  ]),
  contextAfter: 'The previous answer compared both fictional purchase options using the backend calculated post-bill amounts.',
});
export const CANONICAL_CONVERSATION_QUESTIONS = Object.freeze({
  purchaseAssistant: 'The fictional student asks whether a planned purchase fits the monthly financial picture.',
  spendingInsights: 'The fictional student asks what their recorded spending categories suggest.',
  monthlyReview: 'The fictional student asks for a simple review of the current month.',
  budgetPlanner: 'The fictional student asks how a monthly spending limit compares with recorded spending.',
  savingsPlanner: 'The fictional student asks whether a savings target and timeline are manageable.',
});
export const CANONICAL_FOLLOWUP_QUESTION =
  'The fictional student asks for a brief explanation of the previous money guidance.';
export const CANONICAL_ASSISTANT_CONTEXT = Object.freeze({
  purchaseAssistant: 'The previous turn reviewed a hypothetical purchase using the fictional student scenario.',
  spendingInsights: 'The previous turn reviewed the fictional student recorded spending categories.',
  monthlyReview: 'The previous turn reviewed the fictional student’s monthly cash flow.',
  budgetPlanner: 'The previous turn compared a fictional monthly limit with recorded spending.',
  savingsPlanner: 'The previous turn reviewed a fictional savings target and timeline.',
});
export const APPROVED_SCRIPTED_QUESTIONS = Object.freeze([
  ...Object.values(AI_CONVERSATION_SCRIPTS).flatMap(script => script.turns.map(turn => turn.question)),
  ...AI_CONVERSATION_VERIFICATION_SCRIPT.turns.map(turn => turn.question),
  ...Object.values(CANONICAL_CONVERSATION_QUESTIONS),
  CANONICAL_FOLLOWUP_QUESTION,
]);
export const APPROVED_SCRIPTED_ASSISTANT_CONTEXT = Object.freeze([
  ...Object.values(AI_CONVERSATION_SCRIPTS).flatMap(script => script.turns.map(turn => turn.contextAfter).filter(Boolean)),
  AI_CONVERSATION_VERIFICATION_SCRIPT.contextAfter,
  ...Object.values(CANONICAL_ASSISTANT_CONTEXT),
]);
