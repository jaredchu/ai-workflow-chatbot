import { ChatError } from './errors.mjs';

const exportAnswer = 'Open Settings → Export project, then choose CSV.';
const emptyAnswer = 'An empty project exports a CSV with column headers and no data rows.';
const clarification = 'Which feature are you asking about? Try asking how to export a project.';

export async function mockReply(messages, { attempt = 1 } = {}) {
  const userMessages = messages.filter(message => message.role === 'user');
  const latest = userMessages.at(-1)?.content ?? '';
  if (/\bempty\b/i.test(latest)) {
    const discussedExport = userMessages.slice(0, -1).some(({ content }) => /\bexport\b/i.test(content));
    if (!discussedExport) return clarification;
    if (attempt === 1) {
      throw new ChatError(429, 'Simulated provider rate limit. Retry this turn.', { retryable: true });
    }
    return emptyAnswer;
  }
  return /\bexport\b/i.test(latest) ? exportAnswer : clarification;
}

const liveProviders = {
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    keyName: 'OPENAI_API_KEY',
    options: { store: false, max_completion_tokens: 600 },
  },
  deepseek: {
    url: 'https://api.deepseek.com/chat/completions',
    keyName: 'DEEPSEEK_API_KEY',
    options: { thinking: { type: 'disabled' }, max_tokens: 600 },
  },
};

function tokenCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function usageCounts(provider, usage) {
  const inputTokens = tokenCount(usage?.prompt_tokens);
  const outputTokens = tokenCount(usage?.completion_tokens);
  if (provider === 'deepseek') {
    return {
      inputTokens, outputTokens,
      cacheHitTokens: tokenCount(usage?.prompt_cache_hit_tokens),
      cacheMissTokens: tokenCount(usage?.prompt_cache_miss_tokens),
    };
  }
  const cacheHitTokens = tokenCount(usage?.prompt_tokens_details?.cached_tokens);
  return {
    inputTokens, outputTokens, cacheHitTokens,
    cacheMissTokens: inputTokens === null || cacheHitTokens === null ? null : tokenCount(inputTokens - cacheHitTokens),
    cacheWriteTokens: tokenCount(usage?.prompt_tokens_details?.cache_write_tokens),
  };
}

// Shared by the Node demo and the Worker. An optional synchronous onUsage
// observer receives counts and timing once per live provider attempt.
export function selectProvider(env = process.env, fetchReply = fetch) {
  const name = env.CHAT_PROVIDER || 'mock';
  if (name === 'mock') return { name, complete: mockReply };
  const provider = Object.hasOwn(liveProviders, name) && liveProviders[name];
  if (!provider) throw new Error('CHAT_PROVIDER must be mock, openai, or deepseek.');
  const key = env[provider.keyName];
  const model = env.CHAT_MODEL;
  if (!key || !model) throw new Error(`Set ${provider.keyName} and CHAT_MODEL for ${name}.`);

  return {
    name,
    async complete(messages, { responseFormat, onUsage } = {}) {
      const format = responseFormat === 'json' ? { response_format: { type: 'json_object' } } : {};
      const startedAt = onUsage ? performance.now() : null;
      let usage;
      let outcome = 'error';
      try {
        const response = await fetchReply(provider.url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages, ...provider.options, ...format }),
          signal: AbortSignal.timeout(20_000),
        });
        if (response.status === 429 || response.status >= 500) {
          throw new ChatError(503, 'The provider is temporarily unavailable. Retry this turn.', { retryable: true });
        }
        if (!response.ok) throw new ChatError(502, 'The provider rejected this request. Check its server configuration.');
        const result = await response.json();
        usage = result.usage;
        const reply = result.choices?.[0]?.message?.content;
        if (typeof reply !== 'string' || !reply.trim()) {
          throw new ChatError(502, 'The provider returned no text. Retry this turn.', { retryable: true });
        }
        outcome = 'success';
        return reply;
      } catch (error) {
        if (error instanceof ChatError) throw error;
        throw new ChatError(503, 'The provider request failed. Retry this turn.', { retryable: true });
      } finally {
        if (onUsage) {
          try {
            onUsage({
              provider: name, model, outcome,
              durationMs: Math.round(performance.now() - startedAt),
              ...usageCounts(name, usage),
            });
          } catch {
            // A logging failure must not affect the reply or upstream error.
          }
        }
      }
    },
  };
}
