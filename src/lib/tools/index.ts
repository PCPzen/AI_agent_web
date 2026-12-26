import { getCurrentTime } from './timeTool';
import { calculateExpression } from './calcTool';
import { saveNote, listNotes } from './noteTool';
import { getWeather } from './weatherTool';
import { analyzeText } from './textTool';
import { fetchWebPage } from './webTool';

export { getCurrentTime } from './timeTool';
export { calculateExpression, evaluateMathExpression } from './calcTool';
export { saveNote, listNotes, type StoredNote } from './noteTool';
export { getWeather } from './weatherTool';
export { analyzeText, inspectTextMetrics } from './textTool';
export { fetchWebPage } from './webTool';

export const agentTools = {
  getCurrentTime,
  calculateExpression,
  analyzeText,
  fetchWebPage,
  saveNote,
  listNotes,
  getWeather,
};
