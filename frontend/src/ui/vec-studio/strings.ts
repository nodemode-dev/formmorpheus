import { vectorStrings } from '@formai/vector/i18n';
import { extraStrings } from '@formai/vector/extras/i18n';

/** The shared vector library's own strings for `code` (its tools, options and hints, and its extras), the table the
 *  Vector Studio falls back on after FormMorpheus's own. Languages the library has no rows for give an empty table. */
export async function sharedVectorStrings(code: string): Promise<Record<string, string>> {
  const [core, more] = await Promise.all([vectorStrings(code).catch(() => ({})), extraStrings(code).catch(() => ({}))]);
  return { ...core, ...more };
}
