import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { aiUnavailable, isDailyLimit, withFallback, withoutReasoning } from "./ai";

// Fake models: these tests never call Groq.
type Model = Parameters<typeof withFallback>[0];
type Options = Parameters<Model["doGenerate"]>[0];

function model(modelId: string) {
  const doGenerate = mock();
  return { doGenerate, model: { modelId, doGenerate } as unknown as Model };
}

function apiError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode });
}
const daily = () =>
  apiError(429, "Rate limit reached for model `x` on requests per day (RPD): Limit 100, Used 100.");
const perMinute = () =>
  apiError(429, "Rate limit reached for model `x` on tokens per minute (TPM): Limit 8000.");

const options = { prompt: [] } as Options;

let warn: ReturnType<typeof spyOn>;
beforeEach(() => {
  warn = spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe("withFallback", () => {
  test("uses only the first model while it answers", async () => {
    const first = model("first");
    const second = model("second");
    first.doGenerate.mockResolvedValue("answer");

    expect(await withFallback(first.model, second.model).doGenerate(options)).toBe("answer" as never);
    expect(second.doGenerate).not.toHaveBeenCalled();
  });

  test.each([
    ["daily", daily],
    ["per-minute", perMinute],
  ])("sends the same call to the second model at the first one's %s limit", async (_, limit) => {
    const first = model("first");
    const second = model("second");
    first.doGenerate.mockRejectedValue(limit());
    second.doGenerate.mockResolvedValue("answer");

    expect(await withFallback(first.model, second.model).doGenerate(options)).toBe("answer" as never);
    expect(second.doGenerate).toHaveBeenCalledWith(options);
  });

  test("does not switch on other errors", async () => {
    const first = model("first");
    const second = model("second");
    const error = apiError(400, "Bad request");
    first.doGenerate.mockRejectedValue(error);

    const thrown = await Promise.resolve(
      withFallback(first.model, second.model).doGenerate(options),
    ).catch((e: unknown) => e);
    expect(thrown).toBe(error);
    expect(second.doGenerate).not.toHaveBeenCalled();
  });

  test.each([
    ["both daily: daily", daily, daily, true],
    ["daily, then per-minute: short wait", daily, perMinute, false],
    ["per-minute, then daily: short wait", perMinute, daily, false],
  ])("reports the limit that ends first (%s)", async (_, one, two, isDaily) => {
    const first = model("first");
    const second = model("second");
    first.doGenerate.mockRejectedValue(one());
    second.doGenerate.mockRejectedValue(two());

    const thrown = await Promise.resolve(
      withFallback(first.model, second.model).doGenerate(options),
    ).catch((e: unknown) => e);
    expect(isDailyLimit(thrown)).toBe(isDaily);
  });
});

describe("withFallback with three models", () => {
  // What the chain answers (or throws) when the models fail with these errors, in order; a model
  // without an error answers with its name.
  async function ask(...errors: (Error | undefined)[]) {
    const models = errors.map((error, index) => {
      const fake = model(`model ${index + 1}`);
      if (error) fake.doGenerate.mockRejectedValue(error);
      else fake.doGenerate.mockResolvedValue(`model ${index + 1}`);
      return fake;
    });
    const [first, ...others] = models.map((fake) => fake.model);
    const result: unknown = await Promise.resolve(
      withFallback(first!, ...others).doGenerate(options),
    ).catch((e: unknown) => e);
    return { result, calls: models.map((fake) => fake.doGenerate.mock.calls.length) };
  }
  const withdrawn = () => apiError(404, "The model does not exist.");

  test("the third answers when the first two are at their limit", async () => {
    expect(await ask(daily(), perMinute(), undefined)).toEqual({ result: "model 3", calls: [1, 1, 1] });
  });

  test("the third is not asked when the second answers", async () => {
    expect(await ask(daily(), undefined, undefined)).toEqual({ result: "model 2", calls: [1, 1, 0] });
  });

  test.each([498, 500, 503])("also switches when Groq is overloaded or failing (%p)", async (status) => {
    expect((await ask(apiError(status, "Over capacity"), undefined, undefined)).result).toBe("model 2");
  });

  test("skips a later model that was withdrawn", async () => {
    expect((await ask(daily(), withdrawn(), undefined)).result).toBe("model 3");
  });

  test("stops when the call was aborted (the timeout)", async () => {
    const aborted = new DOMException("The operation timed out.", "TimeoutError");
    expect(await ask(daily(), aborted, undefined)).toEqual({ result: aborted, calls: [1, 1, 0] });
  });

  test.each([
    ["all daily: daily", daily(), daily(), daily(), true],
    ["one short wait: busy", daily(), daily(), perMinute(), false],
    ["overloaded: busy", daily(), apiError(503, "Over capacity"), daily(), false],
    ["daily, the third withdrawn: daily", daily(), daily(), withdrawn(), true],
    ["short wait, the third withdrawn: busy", perMinute(), daily(), withdrawn(), false],
  ])("reports the limit that ends first (%s)", async (_, one, two, three, isDaily) => {
    const { result } = await ask(one, two, three);
    expect((result as { statusCode: number }).statusCode).not.toBe(404);
    expect(isDailyLimit(result)).toBe(isDaily);
  });
});

describe("withoutReasoning", () => {
  test("changes only the reasoning effort", async () => {
    const fake = model("qwen");
    const call = {
      prompt: [],
      maxOutputTokens: 5,
      providerOptions: { groq: { reasoningEffort: "low", user: "u" }, other: { a: 1 } },
    } as Options;
    await withoutReasoning(fake.model).doGenerate(call);

    expect(fake.doGenerate).toHaveBeenCalledWith({
      prompt: [],
      maxOutputTokens: 5,
      providerOptions: { groq: { reasoningEffort: "none", user: "u" }, other: { a: 1 } },
    });
    expect(call.providerOptions?.groq?.reasoningEffort).toBe("low");
  });
});

describe("aiUnavailable", () => {
  test("uses the daily message and code, also inside the SDK's RetryError", () => {
    for (const error of [daily(), Object.assign(new Error("Failed"), { lastError: daily() })]) {
      const result = aiUnavailable(error, "busy", "daily limit");
      expect(result.message).toBe("daily limit");
      expect(result.code).toBe("daily_limit");
    }
  });

  test("uses the busy message without a code for anything else", () => {
    for (const error of [perMinute(), apiError(500, "per day"), new Error("timeout"), undefined]) {
      const result = aiUnavailable(error, "busy", "daily limit");
      expect(result.message).toBe("busy");
      expect(result.code).toBeUndefined();
    }
  });
});
