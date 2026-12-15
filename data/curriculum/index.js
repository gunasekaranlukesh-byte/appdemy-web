// Registry of course packs that admins can import from Admin → Course Library.
// Each entry is lazily imported so it's bundled with the server function.
// To add a unit: drop the validated JSON into data/curriculum/class10/<subject>/chNN.json and list it here.
export const COURSE_PACKS = [
  {
    key: 'class10/maths/ch01',
    standard: 10,
    subject: { code: 'MATH_10', name_en: 'Mathematics', name_ta: 'கணிதம்', icon: '📐', sort_order: 1 },
    load: () => import('./class10/maths/ch01.json'),
  },
]

export const FREE_CHAPTERS = 2 // first N chapters of each subject are free

export function findPack(key) {
  return COURSE_PACKS.find((p) => p.key === key)
}
