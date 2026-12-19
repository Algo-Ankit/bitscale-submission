const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$";
const VALUE = new Map([...ALPHABET].map((char, index) => [char, index]));
const BITS_PER_CHAR = 6;

class BitReader {
  private index = 1;
  private value: number;
  private position = 1 << (BITS_PER_CHAR - 1);

  constructor(private readonly values: number[]) {
    this.value = values[0];
  }

  get exhausted(): boolean {
    return this.index > this.values.length;
  }

  read(bitCount: number): number {
    let bits = 0;
    for (let power = 1; power !== 1 << bitCount; power <<= 1) {
      if (this.value & this.position) bits |= power;
      this.position >>= 1;
      if (this.position === 0) {
        this.position = 1 << (BITS_PER_CHAR - 1);
        this.value = this.values[this.index++] ?? 0;
      }
    }
    return bits;
  }
}

export function inflateShare(encoded: string, maxLength: number): string | null {
  const values: number[] = [];
  for (const char of encoded.replace(/ /g, "+")) {
    const value = VALUE.get(char);
    if (value === undefined) return null;
    values.push(value);
  }
  if (values.length === 0) return null;

  const reader = new BitReader(values);
  const dictionary: string[] = ["", "", ""];
  let enlargeIn = 4;
  let numBits = 3;
  let length = 0;
  const result: string[] = [];

  const literal = (kind: number): string | null =>
    kind === 0 ? String.fromCharCode(reader.read(8)) : kind === 1 ? String.fromCharCode(reader.read(16)) : null;

  const first = literal(reader.read(2));
  if (first === null) return null;
  dictionary.push(first);
  let previous = first;
  result.push(first);
  length = first.length;

  for (;;) {
    if (reader.exhausted) return null;
    let code = reader.read(numBits);
    if (code === 2) return result.join("");
    if (code === 0 || code === 1) {
      dictionary.push(literal(code) as string);
      code = dictionary.length - 1;
      if (--enlargeIn === 0) {
        enlargeIn = 1 << numBits;
        numBits += 1;
      }
    }

    let entry: string;
    if (code < dictionary.length && code > 2) entry = dictionary[code];
    else if (code === dictionary.length) entry = previous + previous.charAt(0);
    else return null;

    length += entry.length;
    if (length > maxLength) return null;
    result.push(entry);
    dictionary.push(previous + entry.charAt(0));
    previous = entry;
    if (--enlargeIn === 0) {
      enlargeIn = 1 << numBits;
      numBits += 1;
    }
  }
}
