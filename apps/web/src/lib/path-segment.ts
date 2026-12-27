/**
 * One part of an API path from the address of a request. Next decodes it, so a value such as
 * "..%2Fx" would climb to another route when it is put in a path as it is. Dots alone survive the
 * encoding and are replaced by something that no item is called.
 */
export const pathSegment = (value: string) => (/^\.{1,2}$/.test(value) ? "-" : encodeURIComponent(value));
