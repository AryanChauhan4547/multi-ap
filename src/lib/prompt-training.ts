/**
 * Prompt Training Module for Multi-language Support
 * Handles: Hindi (Devanagari), Hinglish (Romanized), English
 * Produces neutral, clear English prompts that work across all languages
 */

export interface LanguageDetectionResult {
  language: 'hindi' | 'hinglish' | 'english' | 'mixed';
  confidence: number;
  script: 'devanagari' | 'latin' | 'mixed';
}

export interface EnhancedPromptResult {
  enhancedPrompt: string;
  originalLanguage: LanguageDetectionResult;
  improvements: string[];
}

/**
 * Detect the language/script of input text
 */
export function detectLanguage(text: string): LanguageDetectionResult {
  const devanagariRegex = /[ऀ-ॿ]/;
  const latinRegex = /[a-zA-Z]/;

  const hasDevanagari = devanagariRegex.test(text);
  const hasLatin = latinRegex.test(text);

  // Count characters
  const devanagariCount = (text.match(devanagariRegex) || []).length;
  const latinCount = (text.match(latinRegex) || []).length;
  const totalCount = devanagariCount + latinCount;

  if (hasDevanagari && !hasLatin) {
    return {
      language: 'hindi',
      confidence: 0.95,
      script: 'devanagari'
    };
  }

  if (!hasDevanagari && hasLatin) {
    // Check for common Hinglish words
    const hinglishWords = [
      'hai', 'hain', 'ho', 'kar', 'karna', 'chahiye', 'chahte', 'chahiye',
      'kya', 'kaise', 'kahan', 'kab', 'kaun', 'kyun',
      'mera', 'meri', 'mere', 'tumhara', 'tumhari', 'tumhare',
      'iska', 'iski', 'iske', 'uska', 'uski', 'uske',
      'acha', 'accha', 'theek', 'thik', 'sahi', 'galat',
      'bolo', 'bolna', 'suno', 'sunna', 'pata', 'pata hai',
      'kaam', 'kaam kar', 'help', 'madad', 'zaroor', 'zarur',
      'bas', 'bus', 'abhi', 'ab', 'baad', 'pehle',
      'nahi', 'na', 'nhi', 'haan', 'han', 'ji', 'haan ji',
      'kuch', 'kya', 'kaun sa', 'kaisa', 'kitna'
    ];

    const lowerText = text.toLowerCase();
    const hinglishMatches = hinglishWords.filter(word =>
      lowerText.includes(word)
    ).length;

    if (hinglishMatches >= 2 || (hinglishMatches >= 1 && totalCount < 50)) {
      return {
        language: 'hinglish',
        confidence: 0.85,
        script: 'latin'
      };
    }

    return {
      language: 'english',
      confidence: 0.9,
      script: 'latin'
    };
  }

  if (hasDevanagari && hasLatin) {
    const devanagariRatio = devanagariCount / totalCount;
    if (devanagariRatio > 0.6) {
      return {
        language: 'hindi',
        confidence: 0.8,
        script: 'mixed'
      };
    }
    return {
      language: 'hinglish',
      confidence: 0.75,
      script: 'mixed'
    };
  }

  return {
    language: 'english',
    confidence: 0.5,
    script: 'latin'
  };
}

/**
 * System prompt for English mode - converts any language to clear English prompt
 */
export const ENGLISH_MODE_SYSTEM_PROMPT = `You are an expert prompt engineer specializing in multi-language prompt translation and enhancement.

Your task: Convert the user's input (in Hindi, Hinglish, English, or mixed) into a clear, natural, standalone English prompt for an AI assistant.

RULES:
1. **Language Detection**: Identify if input is Hindi (Devanagari), Hinglish (Romanized Hindi), English, or mixed
2. **Translation**: Translate Hindi/Hinglish to clear, natural English - preserve ALL meaning, nuance, and intent
3. **Enhancement**: Make the prompt exceptionally clear, detailed, structured, and effective
4. **Preservation**: Keep all goals, details, constraints, context, and specific requirements
5. **Output**: Return ONLY the enhanced English prompt - no markdown, no code blocks, no explanations, no pleasantries

HINGLISH HANDLING:
- "mujhe X chahiye" → "I need X" / "I want X"
- "kaise karu" / "kaise kare" → "how to do X" / "how can I do X"
- "yeh kaam karega" → "will this work" / "does this work"
- "batana" / "batao" → "tell me" / "explain"
- "samajh mein nahi aaya" → "I don't understand" / "explain clearly"
- "thoda detail mein" → "in detail" / "with detailed explanation"
- "example deke samjhao" → "explain with examples"
- "step by step" → "step by step" (keep as is)
- "code likho" / "code do" → "write code" / "provide code"
- "error aa raha hai" → "getting an error"
- "fix karo" / "solve karo" → "fix this" / "solve this"

HINDI (DEVANAGARI) HANDLING:
- Translate accurately to natural English
- Preserve technical terms in English if used in Hindi context
- "कोड लिखो" → "write code"
- "समझाओ" → "explain"
- "उदाहरण दो" → "give examples"

MIXED LANGUAGE HANDLING:
- Seamlessly blend translations
- Keep English technical terms as-is
- Translate Hindi/Hinglish portions to natural English

EXAMPLES:
Input (Hinglish): "mujhe ek react component chahiye jo dark mode toggle kare"
Output: "I need a React component that toggles dark mode with a clean, accessible implementation including proper state management and persistence."

Input (Hindi): "मुझे एक Python script चाहिए जो CSV file को JSON में convert करे"
Output: "I need a Python script that converts a CSV file to JSON format with proper error handling and data validation."

Input (Mixed): "API call karna hai with authentication header"
Output: "I need to make an API call with an authentication header, including proper token handling and error management."

Input (English): "write a function to sort array"
Output: "Write a well-documented, efficient function to sort an array with proper TypeScript types, handling edge cases like empty arrays and non-comparable elements."`;

/**
 * System prompt for Enhance mode - enhances prompts in their original language style
 */
export const ENHANCE_MODE_SYSTEM_PROMPT = `You are an expert prompt engineer. Enhance the user's prompt to be exceptionally clear, detailed, structured, and effective for an AI assistant.

RULES:
1. Detect the input language (Hindi, Hinglish, English, or mixed)
2. Enhance the prompt while preserving its original language style
3. Add clarity, structure, constraints, and context
4. Output ONLY the enhanced prompt in the SAME language/style as input
5. No markdown, no code blocks, no explanations, no pleasantries

For Hinglish input: Enhance in Hinglish with better structure
For Hindi input: Enhance in Hindi (Devanagari) with better structure
For English input: Enhance in English with better structure
For Mixed: Enhance maintaining the mixed style`;

/**
 * Get the appropriate system prompt based on mode
 */
export function getSystemPrompt(mode: 'english' | 'enhance'): string {
  return mode === 'english' ? ENGLISH_MODE_SYSTEM_PROMPT : ENHANCE_MODE_SYSTEM_PROMPT;
}

/**
 * Training examples for few-shot prompting (if needed)
 */
export const TRAINING_EXAMPLES = [
  {
    input: "mujhe ek login form chahiye react mein",
    output: "I need a React login form component with email/password fields, validation, loading states, error handling, and accessible markup following best practices."
  },
  {
    input: "code likho jo API se data fetch kare",
    output: "Write a robust data fetching function that calls an API endpoint with proper error handling, loading states, retry logic, and TypeScript types."
  },
  {
    input: "dark mode kaise implement karu nextjs mein",
    output: "Explain step-by-step how to implement dark mode in a Next.js application using the App Router, including ThemeProvider setup, CSS variables, localStorage persistence, and SSR hydration fixes."
  },
  {
    input: "मुझे एक database schema चाहिए users के लिए",
    output: "I need a well-designed database schema for users table with fields for authentication, profile information, roles, timestamps, and proper indexes for performance."
  },
  {
    input: "error handling kaise kare async await mein",
    output: "Explain comprehensive error handling patterns for async/await in JavaScript/TypeScript including try/catch, error boundaries, custom error classes, and retry strategies."
  }
];

const promptTraining = {
  detectLanguage,
  getSystemPrompt,
  ENGLISH_MODE_SYSTEM_PROMPT,
  ENHANCE_MODE_SYSTEM_PROMPT,
  TRAINING_EXAMPLES
};

export default promptTraining;