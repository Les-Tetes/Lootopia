// Runs at most `max` tasks at once; at most `maxWaiting` next ones wait, in their order of arrival,
// and a task beyond them is refused at once with the error given by `whenFull`.
export function limitConcurrency(
  max: number,
  maxWaiting: number,
  whenFull: () => Error,
): <T>(task: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running < max) {
      running += 1;
    } else if (waiting.length >= maxWaiting) {
      throw whenFull();
    } else {
      // The slot is handed over by the task that ends, without being released in between.
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
      });
    }
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next === undefined) {
        running -= 1;
      } else {
        next();
      }
    }
  };
}
