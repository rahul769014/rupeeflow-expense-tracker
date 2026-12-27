const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const defaultReport = path.join(root, 'CODEX_REPORTS', 'archive', 'original-reports', '41_GEMINI_CONVERSATIONAL_VERIFICATION.md');
const topKeys = new Set(['scenario', 'model', 'attempts', 'turns', 'calculationAccurate', 'contextualUnderstanding', 'completedAt']);
const turnKeys = new Set(['httpStatus', 'latencyMs', 'promptTokens', 'candidateTokens', 'pointwiseValid', 'fallback']);
function requireExactKeys(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !keys.has(key))) throw new TypeError('Invalid ' + label + ' fields');
}
function optionalBoolean(value) { return value === null || typeof value === 'boolean'; }
function formatGeminiTestResult(result) {
  requireExactKeys(result, topKeys, 'result');
  if (result.scenario !== 'server-owned-fictional' || result.model !== 'gemini-3.5-flash-lite' ||
      !Number.isInteger(result.attempts) || result.attempts < 0 || result.attempts > 2 ||
      !Array.isArray(result.turns) || result.turns.length > 2 ||
      !optionalBoolean(result.calculationAccurate) || !optionalBoolean(result.contextualUnderstanding))
    throw new TypeError('Invalid Gemini test summary');
  const at = result.completedAt ? new Date(result.completedAt) : new Date();
  if (!Number.isFinite(at.getTime())) throw new TypeError('Invalid completion time');
  const turns = result.turns.map((turn, index) => {
    requireExactKeys(turn, turnKeys, 'turn ' + (index + 1));
    if (!(turn.httpStatus === null || (Number.isInteger(turn.httpStatus) && turn.httpStatus >= 100 && turn.httpStatus <= 599)) ||
        !(turn.latencyMs === null || (Number.isFinite(turn.latencyMs) && turn.latencyMs >= 0)) ||
        !['promptTokens', 'candidateTokens'].every(key => turn[key] === null || (Number.isInteger(turn[key]) && turn[key] >= 0)) ||
        typeof turn.pointwiseValid !== 'boolean' || typeof turn.fallback !== 'boolean')
      throw new TypeError('Invalid Gemini turn ' + (index + 1));
    return '- Turn ' + (index + 1) + ': HTTP ' + (turn.httpStatus ?? 'status not captured') + '; ' +
      (turn.latencyMs === null ? 'latency not captured' : Math.round(turn.latencyMs) + ' ms') + '; ' +
      (turn.promptTokens === null || turn.candidateTokens === null ? 'token usage not captured' :
        turn.promptTokens + ' prompt + ' + turn.candidateTokens + ' candidate tokens') +
      '; pointwise validation ' + (turn.pointwiseValid ? 'passed' : 'failed') +
      '; fallback ' + (turn.fallback ? 'used' : 'not used') + '.';
  });
  return '\n\n## Recorded fictional verification — ' + at.toISOString() + '\n\n' +
    '- Model: ' + result.model + '; provider attempts: ' + result.attempts + '.\n' +
    '- Backend calculation accuracy: ' + (result.calculationAccurate === null ? 'not verified' : result.calculationAccurate ? 'verified' : 'failed') + '.\n' +
    '- Contextual understanding: ' + (result.contextualUnderstanding === null ? 'not verified' : result.contextualUnderstanding ? 'verified' : 'failed') + '.\n' +
    (turns.length ? turns.join('\n') + '\n' : '- No provider turn was completed.\n') +
    '- This entry contains sanitized test metrics only; no prompts, answers, user records or credentials are stored.\n';
}
function appendGeminiTestResult(result, reportPath = defaultReport) {
  fs.appendFileSync(reportPath, formatGeminiTestResult(result), { encoding: 'utf8' });
  return true;
}
module.exports = { formatGeminiTestResult, appendGeminiTestResult };
