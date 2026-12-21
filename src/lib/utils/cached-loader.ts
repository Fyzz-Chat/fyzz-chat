export function cachedLoader<T>(load: () => Promise<T>) {
  let value: T | null = null;
  let loading: Promise<T> | null = null;
  return {
    get: () => value,
    load(): Promise<T> {
      loading ??= load().then(
        (loaded) => {
          value = loaded;
          return loaded;
        },
        (error) => {
          loading = null;
          throw error;
        }
      );
      return loading;
    },
  };
}
