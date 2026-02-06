export class Optional<T> {
  private readonly _value: T | null;

  private constructor(value: T | null) {
    this._value = value;
  }

  static of<T>(value: T | null | undefined): Optional<T> {
    return new Optional(value ?? null);
  }

  static empty<T>(): Optional<T> {
    return new Optional<T>(null);
  }

  get hasValue(): boolean {
    return this._value !== null;
  }

  get value(): T | null {
    return this._value;
  }

  unwrap(): T {
    if (this._value === null) throw new Error("Cannot unwrap empty Optional");
    return this._value;
  }

  orElse(defaultValue: T): T {
    return this._value ?? defaultValue;
  }

  map<U>(fn: (value: T) => U): Optional<U> {
    return this._value !== null ? Optional.of(fn(this._value)) : Optional.empty<U>();
  }

  orElseThrow(error?: Error | string): T {
    if (this._value === null) {
      throw error instanceof Error ? error : new Error(error || "Value is empty");
    }
    return this._value;
  }
}
