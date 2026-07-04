// AG-80 Retro-Modern Calculator Core Script

// Operator Precedences for Shunting-Yard Parser
const OPERATORS = {
  '+': { precedence: 1, association: 'LEFT' },
  '-': { precedence: 1, association: 'LEFT' },
  '*': { precedence: 2, association: 'LEFT' },
  '/': { precedence: 2, association: 'LEFT' },
  'MOD': { precedence: 2, association: 'LEFT' },
  '^': { precedence: 3, association: 'RIGHT' },
  'u-': { precedence: 4, association: 'RIGHT' }, // Unary negation
  'u+': { precedence: 4, association: 'RIGHT' }  // Unary plus
};

// Application State Variables
let expression = "";
let currentInput = "0";
let isResultDisplayed = false;
let memory = 0;
let angleUnit = "rad"; // "rad" or "deg"
let soundEnabled = true;
let history = [];

// Audio Context for Mechanical Clicks
let audioCtx = null;

// DOM Elements Selection
const screenExpression = document.getElementById('screen-expression');
const screenInput = document.getElementById('screen-input');
const screenPreview = document.getElementById('screen-preview');
const indicatorMem = document.getElementById('indicator-mem');
const indicatorSci = document.getElementById('indicator-sci');
const indicatorSound = document.getElementById('indicator-sound');
const scientificKeys = document.getElementById('scientific-keys');

const themeCheckbox = document.getElementById('theme-checkbox');
const soundToggle = document.getElementById('sound-toggle');
const modeToggle = document.getElementById('mode-toggle');
const degRadBtn = document.getElementById('deg-rad-btn');
const historyList = document.getElementById('history-list');
const clearHistoryBtn = document.getElementById('clear-history-btn');

// --- Initialization ---
window.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  loadHistory();
  updateDisplay();
  setupEventListeners();
});

// Load Settings from LocalStorage
function loadSettings() {
  const savedTheme = localStorage.getItem('ag80_theme') || 'dark';
  if (savedTheme === 'light') {
    document.body.className = 'theme-light';
    themeCheckbox.checked = false;
  } else {
    document.body.className = 'theme-dark';
    themeCheckbox.checked = true;
  }

  const savedSound = localStorage.getItem('ag80_sound');
  soundEnabled = savedSound !== 'false'; // Defaults to true
  if (soundEnabled) {
    soundToggle.classList.add('active');
    indicatorSound.classList.add('active');
  } else {
    soundToggle.classList.remove('active');
    indicatorSound.classList.remove('active');
  }

  const savedAngle = localStorage.getItem('ag80_angle') || 'rad';
  angleUnit = savedAngle;
  indicatorSci.textContent = angleUnit.toUpperCase();

  const savedMemory = localStorage.getItem('ag80_memory');
  if (savedMemory) {
    memory = parseFloat(savedMemory);
    updateMemoryIndicator();
  }
}

// Setup Event Handlers
function setupEventListeners() {
  // Theme Switch
  themeCheckbox.addEventListener('change', (e) => {
    playClickSound();
    if (e.target.checked) {
      document.body.className = 'theme-dark';
      localStorage.setItem('ag80_theme', 'dark');
    } else {
      document.body.className = 'theme-light';
      localStorage.setItem('ag80_theme', 'light');
    }
  });

  // Sound Toggle
  soundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    playClickSound();
    if (soundEnabled) {
      soundToggle.classList.add('active');
      indicatorSound.classList.add('active');
    } else {
      soundToggle.classList.remove('active');
      indicatorSound.classList.remove('active');
    }
    localStorage.setItem('ag80_sound', soundEnabled);
  });

  // Scientific Mode Toggle
  modeToggle.addEventListener('click', () => {
    playClickSound();
    const isHidden = scientificKeys.classList.toggle('hidden');
    if (isHidden) {
      modeToggle.classList.remove('active');
    } else {
      modeToggle.classList.add('active');
    }
  });

  // Rad / Deg toggle within scientific keypad
  degRadBtn.addEventListener('click', () => {
    playClickSound();
    angleUnit = angleUnit === 'rad' ? 'deg' : 'rad';
    indicatorSci.textContent = angleUnit.toUpperCase();
    localStorage.setItem('ag80_angle', angleUnit);
    updateDisplay();
  });

  // Clear History
  clearHistoryBtn.addEventListener('click', () => {
    playClickSound();
    history = [];
    localStorage.removeItem('ag80_history');
    renderHistory();
  });

  // Button Keypad Click Listener
  document.querySelector('.keypad-container').addEventListener('click', (e) => {
    const btn = e.target.closest('.btn');
    if (!btn) return;
    
    playClickSound();
    handleButtonPress(btn);
  });

  // Keyboard Support
  window.addEventListener('keydown', handleKeyboardInput);
}

// --- Synthesize Tactile mechanical key click sound ---
function playClickSound() {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const now = audioCtx.currentTime;

    // Tactile bottom-out frequency drop
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(550, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.035);

    gainNode.gain.setValueAtTime(0.2, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    // Mechanical snap frequency spike
    const snapOsc = audioCtx.createOscillator();
    const snapGain = audioCtx.createGain();

    snapOsc.type = 'square';
    snapOsc.frequency.setValueAtTime(3200, now);

    snapGain.gain.setValueAtTime(0.04, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.004);

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    snapOsc.connect(snapGain);
    snapGain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + 0.04);

    snapOsc.start(now);
    snapOsc.stop(now + 0.005);
  } catch (err) {
    console.warn("AudioContext warning:", err);
  }
}

// --- Display Manager ---
function updateDisplay() {
  // Format current expression for viewing
  let displayValue = expression;
  if (!displayValue) {
    displayValue = isResultDisplayed ? currentInput : "0";
  }

  // Replace operator symbols with display-friendly variants
  displayValue = displayValue
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/PI/g, 'π')
    .replace(/MOD/g, 'mod');

  screenInput.textContent = displayValue;

  // Real-time expression evaluation preview
  if (!isResultDisplayed && expression.trim() !== "") {
    try {
      const parsedVal = calculate(expression);
      if (parsedVal !== null && !isNaN(parsedVal) && isFinite(parsedVal)) {
        screenPreview.textContent = "= " + formatResult(parsedVal);
      } else {
        screenPreview.textContent = "";
      }
    } catch (e) {
      screenPreview.textContent = ""; // Hide if invalid expression state
    }
  } else {
    screenPreview.textContent = "";
  }
}

// Memory Indicator Status check
function updateMemoryIndicator() {
  if (memory !== 0) {
    indicatorMem.classList.add('active');
  } else {
    indicatorMem.classList.remove('active');
  }
}

// --- Keypad Buttons Routing ---
function handleButtonPress(btn) {
  const val = btn.getAttribute('data-val');
  const op = btn.getAttribute('data-op');
  const action = btn.getAttribute('data-action');
  const mem = btn.getAttribute('data-mem');

  // Trigger brief active visual state for click aesthetics
  btn.classList.add('pressed');
  setTimeout(() => btn.classList.remove('pressed'), 80);

  if (val !== null) {
    inputVal(val);
  } else if (op !== null) {
    inputOp(op);
  } else if (action !== null) {
    handleAction(action);
  } else if (mem !== null) {
    handleMemory(mem);
  }
}

// Append digits and operators
function inputVal(value) {
  if (isResultDisplayed) {
    expression = "";
    isResultDisplayed = false;
  }

  // Prevent multiple consecutive decimal points in a single number
  if (value === '.') {
    const parts = expression.split(/[\+\-\*\/\(\)\^\s]/);
    const lastPart = parts[parts.length - 1];
    if (lastPart.includes('.')) return;
  }

  // Insert operators with clean spacing
  if (['+', '-', '*', '/'].includes(value)) {
    appendOperator(value);
  } else {
    expression += value;
  }
  updateDisplay();
}

function appendOperator(op) {
  if (isResultDisplayed) {
    expression = currentInput;
    isResultDisplayed = false;
  }

  expression = expression.trim();
  const lastChar = expression[expression.length - 1];
  const ops = ['+', '-', '*', '/'];

  if (ops.includes(lastChar)) {
    // Replace trailing operator
    expression = expression.substring(0, expression.length - 1).trim() + " " + op + " ";
  } else if (expression === "" && op === '-') {
    // Unary negative start
    expression += "-";
  } else if (expression !== "") {
    expression += " " + op + " ";
  }
}

// Append scientific operators / functions
function inputOp(op) {
  if (isResultDisplayed) {
    expression = currentInput;
    isResultDisplayed = false;
  }

  switch(op) {
    case 'sin':
    case 'cos':
    case 'tan':
    case 'asin':
    case 'acos':
    case 'atan':
    case 'ln':
    case 'log':
    case 'sqrt':
    case 'abs':
    case 'fact':
      expression += op + "(";
      break;
    case 'pow':
      expression += "^";
      break;
    case 'square':
      expression += "^2";
      break;
    case 'mod':
      expression += " MOD ";
      break;
    case 'exp':
      expression += "*10^";
      break;
  }
  updateDisplay();
}

// Actions like Equal, Clear, Backspace
function handleAction(action) {
  switch (action) {
    case 'all-clear':
      expression = "";
      currentInput = "0";
      isResultDisplayed = false;
      screenExpression.textContent = "";
      updateDisplay();
      break;
    
    case 'clear-entry':
      if (isResultDisplayed) {
        expression = "";
        currentInput = "0";
        isResultDisplayed = false;
      } else {
        // Clear last typed section
        expression = clearLastEntry(expression);
      }
      updateDisplay();
      break;

    case 'backspace':
      if (isResultDisplayed) {
        expression = "";
        currentInput = "0";
        isResultDisplayed = false;
      } else {
        expression = smartBackspace(expression);
      }
      updateDisplay();
      break;

    case 'negate':
      toggleNegate();
      break;

    case 'calculate':
      triggerCalculation();
      break;
  }
}

// Helper to clear the last numeric value or operator
function clearLastEntry(expr) {
  expr = expr.trim();
  if (expr === "") return "";
  
  // Find last space boundary
  const lastSpace = expr.lastIndexOf(" ");
  if (lastSpace !== -1) {
    return expr.substring(0, lastSpace).trim();
  }
  return "";
}

// Intelligent Backspace to clear complete functions
function smartBackspace(expr) {
  if (expr.length === 0) return "";

  const funcs = ['asin(', 'acos(', 'atan(', 'sqrt(', 'fact(', 'sin(', 'cos(', 'tan(', 'log(', 'abs(', 'pow(', 'ln('];
  for (const fn of funcs) {
    if (expr.endsWith(fn)) {
      return expr.substring(0, expr.length - fn.length);
    }
  }

  // Remove trailing space-operator-space
  if (expr.endsWith(" ")) {
    const trimmed = expr.trimEnd();
    const ops = ['+', '-', '*', '/'];
    if (ops.includes(trimmed[trimmed.length - 1])) {
      return trimmed.substring(0, trimmed.length - 1).trimEnd();
    }
  }

  return expr.substring(0, expr.length - 1);
}

// Unary negation toggling on the last number
function toggleNegate() {
  if (isResultDisplayed) {
    const val = parseFloat(currentInput);
    if (!isNaN(val)) {
      currentInput = formatResult(-val);
      expression = currentInput;
      updateDisplay();
    }
    return;
  }

  expression = expression.trim();
  
  // Matches (-123) or (-123.4) at the end
  const wrappedNegRegex = /\(-\d+(\.\d+)?\)$/;
  if (wrappedNegRegex.test(expression)) {
    expression = expression.replace(/\((-\d+(\.\d+)?)\)$/, (match, p1) => {
      return p1.substring(1); // strip parenthesis and minus
    });
    updateDisplay();
    return;
  }

  // Matches positive number at the end
  const posNumRegex = /\d+(\.\d+)?$/;
  if (posNumRegex.test(expression)) {
    expression = expression.replace(/(\d+(\.\d+)?)$/, '(-$1)');
    updateDisplay();
    return;
  }

  // If ends with open bracket or empty
  if (expression === "" || expression.endsWith("(")) {
    expression += "-";
  } else {
    expression += "(-";
  }
  updateDisplay();
}

// Memory Operations
function handleMemory(memOp) {
  let displayNum = 0;
  try {
    const calcVal = calculate(expression || currentInput);
    if (calcVal !== null && !isNaN(calcVal)) displayNum = calcVal;
  } catch (e) {}

  switch (memOp) {
    case 'mc':
      memory = 0;
      break;
    case 'mr':
      if (isResultDisplayed) {
        expression = "";
        isResultDisplayed = false;
      }
      expression += memory.toString();
      break;
    case 'mplus':
      memory += displayNum;
      break;
    case 'mminus':
      memory -= displayNum;
      break;
  }
  
  localStorage.setItem('ag80_memory', memory);
  updateMemoryIndicator();
  updateDisplay();
}

// Run expression parser and log result
function triggerCalculation() {
  if (expression.trim() === "") return;

  try {
    const resultVal = calculate(expression);
    if (resultVal === null) return;

    const formattedResult = formatResult(resultVal);

    // Save previous expression to screen top line
    let viewExpr = expression
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/PI/g, 'π')
      .replace(/MOD/g, 'mod');
      
    screenExpression.textContent = viewExpr + " =";
    
    // Add to history list
    addHistoryItem(viewExpr, formattedResult);

    // Update screen
    currentInput = formattedResult;
    expression = "";
    isResultDisplayed = true;
    updateDisplay();

  } catch (err) {
    screenExpression.textContent = expression;
    screenInput.textContent = "SYNTAX ERROR";
    isResultDisplayed = true;
    expression = "";
    console.error(err);
  }
}

// --- Mathematical Expression Parser (Tokenizer + Shunting-Yard RPN) ---

function calculate(exprString) {
  if (!exprString || exprString.trim() === "") return null;

  // Cleanup characters
  let cleaned = exprString
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'PI');

  // Parse token stream
  const tokens = tokenize(cleaned);
  const taggedTokens = tagUnaryOperators(tokens);
  const rpn = infixToRPN(taggedTokens);
  return evaluateRPN(rpn);
}

// Tokenize characters
function tokenize(str) {
  const tokens = [];
  let i = 0;

  while (i < str.length) {
    const char = str[i];

    if (/\s/.test(char)) {
      i++;
      continue;
    }

    // Number matching (supports floats and exponents)
    if (/\d/.test(char) || (char === '.' && /\d/.test(str[i + 1]))) {
      let numStr = '';
      while (i < str.length && (/\d/.test(str[i]) || str[i] === '.' || str[i] === 'e' || str[i] === 'E' || 
             ((str[i] === '+' || str[i] === '-') && (str[i-1] === 'e' || str[i-1] === 'E')))) {
        numStr += str[i];
        i++;
      }
      tokens.push({ type: 'NUMBER', value: parseFloat(numStr) });
      continue;
    }

    // Mathematical operators
    if (['+', '-', '*', '/', '^', '(', ')', ','].includes(char)) {
      tokens.push({ type: 'OPERATOR', value: char });
      i++;
      continue;
    }

    // Constants & Functions
    if (/[a-zA-Z_]/.test(char)) {
      let word = '';
      while (i < str.length && /[a-zA-Z0-9_]/.test(str[i])) {
        word += str[i];
        i++;
      }

      const upper = word.toUpperCase();
      if (upper === 'PI') {
        tokens.push({ type: 'NUMBER', value: Math.PI });
      } else if (upper === 'E') {
        tokens.push({ type: 'NUMBER', value: Math.E });
      } else if (['SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN', 'LN', 'LOG', 'SQRT', 'ABS', 'MOD', 'FACT'].includes(upper)) {
        tokens.push({ type: 'FUNCTION', value: upper });
      } else {
        throw new Error(`Unknown name: ${word}`);
      }
      continue;
    }

    throw new Error(`Unexpected symbol: ${char}`);
  }

  return tokens;
}

// Tag Unary operator signs
function tagUnaryOperators(tokens) {
  const tagged = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === 'OPERATOR' && (token.value === '-' || token.value === '+')) {
      const prev = i > 0 ? tokens[i - 1] : null;
      const isUnary = !prev || prev.type === 'FUNCTION' || (prev.type === 'OPERATOR' && prev.value !== ')');
      if (isUnary) {
        token.type = 'UNARY_OPERATOR';
        token.value = 'u' + token.value;
      }
    }
    tagged.push(token);
  }
  return tagged;
}

// Infix to RPN converter (Shunting-Yard)
function infixToRPN(tokens) {
  const queue = [];
  const stack = [];

  for (const token of tokens) {
    if (token.type === 'NUMBER') {
      queue.push(token);
    } else if (token.type === 'FUNCTION') {
      stack.push(token);
    } else if (token.type === 'OPERATOR' || token.type === 'UNARY_OPERATOR') {
      const op1 = token.value;
      let top = stack[stack.length - 1];

      while (
        top &&
        (top.type === 'OPERATOR' || top.type === 'UNARY_OPERATOR' || top.type === 'FUNCTION') &&
        (top.type === 'FUNCTION' ||
         (OPERATORS[top.value].precedence > OPERATORS[op1].precedence) ||
         (OPERATORS[top.value].precedence === OPERATORS[op1].precedence && OPERATORS[op1].association === 'LEFT'))
      ) {
        queue.push(stack.pop());
        top = stack[stack.length - 1];
      }
      stack.push(token);
    } else if (token.value === '(') {
      stack.push(token);
    } else if (token.value === ')') {
      let top = stack[stack.length - 1];
      while (top && top.value !== '(') {
        queue.push(stack.pop());
        top = stack[stack.length - 1];
      }
      if (!top) {
        throw new Error('Mismatched brackets');
      }
      stack.pop(); // Pop '('

      // Check if bracket belongs to a function call
      if (stack.length > 0 && stack[stack.length - 1].type === 'FUNCTION') {
        queue.push(stack.pop());
      }
    }
  }

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    if (top.value === '(' || top.value === ')') {
      throw new Error('Mismatched brackets');
    }
    queue.push(stack.pop());
  }

  return queue;
}

// Evaluate RPN Output
function evaluateRPN(rpnQueue) {
  const stack = [];

  for (const token of rpnQueue) {
    if (token.type === 'NUMBER') {
      stack.push(token.value);
    } else if (token.type === 'UNARY_OPERATOR') {
      if (stack.length < 1) throw new Error('Parsing error');
      const val = stack.pop();
      stack.push(token.value === 'u-' ? -val : val);
    } else if (token.type === 'OPERATOR') {
      if (stack.length < 2) throw new Error('Parsing error');
      const b = stack.pop();
      const a = stack.pop();

      switch (token.value) {
        case '+': stack.push(a + b); break;
        case '-': stack.push(a - b); break;
        case '*': stack.push(a * b); break;
        case '/':
          if (b === 0) throw new Error('Divide by zero');
          stack.push(a / b);
          break;
        case '^': stack.push(Math.pow(a, b)); break;
        case 'MOD': stack.push(a % b); break;
        default: throw new Error('Unknown operator');
      }
    } else if (token.type === 'FUNCTION') {
      if (stack.length < 1) throw new Error('Parsing error');
      const val = stack.pop();

      // Convert angles if in degree mode
      const toRad = (angle) => angleUnit === 'deg' ? (angle * Math.PI) / 180 : angle;
      const toDeg = (rad) => angleUnit === 'deg' ? (rad * 180) / Math.PI : rad;

      switch (token.value) {
        case 'SIN': stack.push(Math.sin(toRad(val))); break;
        case 'COS': stack.push(Math.cos(toRad(val))); break;
        case 'TAN': stack.push(Math.tan(toRad(val))); break;
        case 'ASIN': stack.push(toDeg(Math.asin(val))); break;
        case 'ACOS': stack.push(toDeg(Math.acos(val))); break;
        case 'ATAN': stack.push(toDeg(Math.atan(val))); break;
        case 'LN':
          if (val <= 0) throw new Error('Domain error');
          stack.push(Math.log(val));
          break;
        case 'LOG':
          if (val <= 0) throw new Error('Domain error');
          stack.push(Math.log10(val));
          break;
        case 'SQRT':
          if (val < 0) throw new Error('Complex number');
          stack.push(Math.sqrt(val));
          break;
        case 'ABS': stack.push(Math.abs(val)); break;
        case 'FACT':
          if (val < 0 || !Number.isInteger(val)) throw new Error('Domain error');
          if (val > 170) throw new Error('Overflow'); // Max value for standard float JS factorial
          stack.push(factorial(val));
          break;
        default: throw new Error('Unknown function');
      }
    }
  }

  if (stack.length !== 1) {
    throw new Error('Malformed expression');
  }

  return stack[0];
}

// Factorial Utility
function factorial(n) {
  if (n === 0 || n === 1) return 1;
  let res = 1;
  for (let i = 2; i <= n; i++) {
    res *= i;
  }
  return res;
}

// --- Format Numbers to Screen Limits ---
function formatResult(num) {
  if (typeof num !== 'number') return num;
  if (isNaN(num)) return 'NaN';
  if (!isFinite(num)) return 'Infinity';

  const maxDigits = 14;
  const rawStr = num.toString();

  if (Number.isInteger(num) && rawStr.length <= maxDigits) {
    return rawStr;
  }

  // Scientific notation fallback for extremely large / small values
  if (Math.abs(num) > 9.99999999e13 || (Math.abs(num) < 1e-8 && num !== 0)) {
    return num.toExponential(maxDigits - 6);
  }

  // Float numbers formatting
  let formatted = num.toPrecision(maxDigits - 2);
  if (formatted.indexOf('.') !== -1) {
    // Strip trailing zeros
    formatted = formatted.replace(/\.?0+$/, '');
  }
  return formatted;
}

// --- Keyboard Keydown Listener ---
function handleKeyboardInput(e) {
  const key = e.key;

  // Standard digit values
  if (/\d/.test(key) || key === '.') {
    e.preventDefault();
    triggerKeypressFeedback(key);
    inputVal(key);
    return;
  }

  // Operators
  if (['+', '-', '*', '/'].includes(key)) {
    e.preventDefault();
    triggerKeypressFeedback(key);
    inputVal(key);
    return;
  }

  // Brackets
  if (key === '(' || key === ')') {
    e.preventDefault();
    triggerKeypressFeedback(key);
    inputVal(key);
    return;
  }

  // Equals / Calculate
  if (key === 'Enter' || key === '=') {
    e.preventDefault();
    triggerKeypressFeedback('=');
    handleAction('calculate');
    return;
  }

  // Backspace
  if (key === 'Backspace') {
    e.preventDefault();
    triggerKeypressFeedback('⌫');
    handleAction('backspace');
    return;
  }

  // Escape (All Clear)
  if (key === 'Escape') {
    e.preventDefault();
    triggerKeypressFeedback('AC');
    handleAction('all-clear');
    return;
  }
}

// Highlighting screen buttons matching keyboard layout
function triggerKeypressFeedback(keyValue) {
  playClickSound();
  let query = "";

  if (/\d/.test(keyValue) || keyValue === '.') {
    query = `.btn-num[data-val="${keyValue}"]`;
  } else if (['+', '-', '*', '/'].includes(keyValue)) {
    query = `.btn-operator[data-val="${keyValue}"]`;
  } else if (keyValue === '(' || keyValue === ')') {
    query = `.btn-sci[data-val="${keyValue}"]`;
  } else if (keyValue === '=') {
    query = `.btn-equal`;
  } else if (keyValue === '⌫') {
    query = `.btn-action[data-action="backspace"]`;
  } else if (keyValue === 'AC') {
    query = `.btn-danger[data-action="all-clear"]`;
  }

  if (query) {
    const btn = document.querySelector(query);
    if (btn) {
      btn.classList.add('pressed');
      setTimeout(() => btn.classList.remove('pressed'), 80);
    }
  }
}

// --- History Log Persistence ---

function loadHistory() {
  const saved = localStorage.getItem('ag80_history');
  if (saved) {
    history = JSON.parse(saved);
  }
  renderHistory();
}

function addHistoryItem(expr, res) {
  // Push item to the front
  history.unshift({ expression: expr, result: res });
  
  // Limit to 20 items
  if (history.length > 20) {
    history.pop();
  }

  localStorage.setItem('ag80_history', JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";

  if (history.length === 0) {
    historyList.innerHTML = '<div class="no-history">NO RECORDS</div>';
    return;
  }

  history.forEach((item, index) => {
    const div = document.createElement('div');
    div.className = "history-item";
    div.innerHTML = `
      <div class="history-item-expr">${item.expression}</div>
      <div class="history-item-res">${item.result}</div>
    `;

    // Click on history item to paste it back
    div.addEventListener('click', () => {
      playClickSound();
      expression = item.expression.replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'PI').replace(/mod/g, 'MOD');
      
      // Remove trailing '=' from history expression if present
      if (expression.endsWith(" =")) {
        expression = expression.slice(0, -2).trim();
      }
      
      currentInput = item.result;
      isResultDisplayed = false;
      updateDisplay();
    });

    historyList.appendChild(div);
  });
}
