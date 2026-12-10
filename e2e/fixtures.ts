// Test people for the local database. Each run signs up fresh accounts, so emails carry a run id.
export const TEST_PASSWORD = 'local-test-only-8x';

export const PEOPLE = {
  latin: 'Ana Ruiz',
  cyrillic: 'Олена Шевченко',
  oneWord: 'Mei',
  long: 'Maximiliana Wolfeschlegelsteinhausen-Bergdorff',
} as const;

let counter = 0;
export function testEmail(): string {
  counter += 1;
  return `person-${Date.now().toString(36)}-${counter}@meetsphere.test`;
}
